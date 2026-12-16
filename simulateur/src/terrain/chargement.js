// Chargement des zones dans le fil principal : décodage des images (canvas),
// zone libre depuis la Géoplateforme IGN, fichiers de zone enregistrés.

import { completerZone, metresParDegreLon } from "./cadre.js";

/**
 * Charge une image (data URL ou adresse) (vc d'origine).
 * @param {string} src
 * @returns {Promise<HTMLImageElement>}
 */
export const chargerImage = (src) =>
  new Promise((resoudre, rejeter) => {
    const image = new Image();
    image.onload = () => resoudre(image);
    image.onerror = () => rejeter(new Error("image"));
    image.src = src;
  });

/**
 * Décode la photo (im) et le masque des bois (bits, 500 × 500) d'une zone ;
 * idempotent, mute et renvoie la zone (ga d'origine).
 * @param {object} zone
 * @returns {Promise<object>}
 */
export async function preparerZone(zone) {
  if (!zone.im) zone.im = await chargerImage(zone.img);
  if (!zone.bits && zone.mask) {
    const masque = await chargerImage(zone.mask);
    const toile = document.createElement("canvas");
    toile.width = toile.height = 500;
    const ctx = toile.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(masque, 0, 0, 500, 500);
    const px = ctx.getImageData(0, 0, 500, 500).data;
    const bits = new Uint8Array(250000);
    for (let k = 0; k < 250000; k++) {
      const r = px[k * 4];
      const v = px[k * 4 + 1];
      const b = px[k * 4 + 2];
      const max = Math.max(r, v, b);
      const min = Math.min(r, v, b);
      // Masque brut IGN : pixel opaque et coloré (hors beige du fond) ; sinon masque noir et blanc.
      bits[k] = zone.brut ? (px[k * 4 + 3] > 100 && max - min > 40 && !(r > 245 && v > 215) ? 1 : 0) : r > 127 ? 1 : 0;
    }
    zone.bits = bits;
  }
  return zone;
}

/** Préfixe des requêtes WMS de la Géoplateforme IGN (WU d'origine). */
export const URL_WMS_IGN =
  "https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&CRS=EPSG:4326&STYLES=";

/**
 * Blob -> data URL (Xc d'origine).
 * @param {Blob} blob
 * @returns {Promise<string>}
 */
export const lireCommeDataURL = (blob) =>
  new Promise((resoudre, rejeter) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resoudre(lecteur.result);
    lecteur.onerror = rejeter;
    lecteur.readAsDataURL(blob);
  });

/**
 * Construit une zone libre (5 km × 5 km) depuis l'IGN : photo aérienne, relief
 * (grille BIL 65 × 65, sinon 9 × 9 points d'altimétrie) et carte des bois (BC d'origine).
 * La zone n'est pas encore décodée (appeler preparerZone).
 * @param {number} la latitude du centre
 * @param {number} lo longitude du centre
 * @param {number} taille côté de la photo en pixels
 * @param {(texte: string) => void} progres message d'avancement
 * @returns {Promise<object>}
 */
export async function zoneDepuisIGN(la, lo, taille, progres) {
  const hlo = +(2500 / metresParDegreLon((la * Math.PI) / 180)).toFixed(5);
  const bbox = [la - 0.0225, lo - hlo, la + 0.0225, lo + hlo].map((v) => v.toFixed(6)).join(",");
  const zone = completerZone({ nom: "Zone libre", la, lo, hla: 0.0225, hlo, brut: true });
  const lire = async (url, binaire) => {
    const rep = await fetch(url);
    if (!rep.ok) throw new Error("IGN " + rep.status);
    return binaire ? rep.arrayBuffer() : rep.blob();
  };

  progres("Photo aérienne…");
  const photo = await lire(
    `${URL_WMS_IGN}&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&FORMAT=image/jpeg&BBOX=${bbox}&WIDTH=${taille}&HEIGHT=${taille}`,
  );
  if (!/image/.test(photo.type)) throw new Error("photo absente");
  zone.img = await lireCommeDataURL(photo);

  progres("Relief…");
  const n = 65;
  try {
    const tampon = await lire(
      `${URL_WMS_IGN}&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&FORMAT=image/x-bil;bits=32&BBOX=${bbox}&WIDTH=${n}&HEIGHT=${n}`,
      true,
    );
    if (tampon.byteLength != n * n * 4) throw 0;
    const alt = new Float32Array(tampon);
    zone.z = [];
    for (let i = 0; i < n; i++)
      zone.z.push([...alt.slice(i * n, i * n + n)].map((h) => (h < -500 || h > 9000 ? 0 : Math.round(h * 100) / 100)));
    const pas = 2 / n;
    zone.lats = zone.z.map((_, i) => la + 0.0225 * (1 - (i + 0.5) * pas));
    zone.lons = zone.z.map((_, i) => lo - hlo * (1 - (i + 0.5) * pas));
  } catch {
    // Repli : service d'altimétrie, grille 9 × 9.
    zone.lats = [];
    zone.lons = [];
    for (let k = 0; k < 9; k++) {
      zone.lats.push(la + 0.0225 * (1 - (2 * k) / 8));
      zone.lons.push(lo - hlo * (1 - (2 * k) / 8));
    }
    const listeLat = [];
    const listeLon = [];
    for (const a of zone.lats)
      for (const o of zone.lons) {
        listeLat.push(a.toFixed(5));
        listeLon.push(o.toFixed(5));
      }
    const altitudes = (
      await (
        await fetch(
          `https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?resource=ign_rge_alti_wld&zonly=true&delimiter=|&lon=${listeLon.join("|")}&lat=${listeLat.join("|")}`,
        )
      ).json()
    ).elevations;
    zone.z = zone.lats.map((_, i) => altitudes.slice(i * 9, i * 9 + 9).map((h) => (h < -500 ? 0 : h)));
  }

  progres("Bois…");
  try {
    const bois = await lire(`${URL_WMS_IGN}&LAYERS=LANDCOVER.FORESTINVENTORY.V2&FORMAT=image/png&BBOX=${bbox}&WIDTH=500&HEIGHT=500`);
    zone.mask = await lireCommeDataURL(bois);
  } catch {
    zone.sansBois = true;
  }
  return zone;
}

/**
 * Prépare l'enregistrement d'une zone (contenu de #zsv d'origine) : JSON de type
 * « zmt-a400m » sans im ni bits, avec les réglages de la ZMT.
 * @param {object} zone zone affichée
 * @param {object} reglages réglages courants (cE, cN, zL, zW, axe)
 * @returns {{nom: string, texte: string}} nom de fichier ZMT_….json et texte JSON
 */
export function zonePourFichier(zone, reglages) {
  const { im, bits, ...reste } = zone;
  const texte = JSON.stringify({
    type: "zmt-a400m",
    v: 1,
    zone: reste,
    reg: { cE: reglages.cE, cN: reglages.cN, zL: reglages.zL, zW: reglages.zW, axe: reglages.axe },
  });
  const nom =
    "ZMT_" +
    reste.nom
      .normalize("NFD")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/_$/, "") +
    ".json";
  return { nom, texte };
}

/**
 * Lit et valide un fichier de zone (validations de #zfi d'origine). Lève une erreur
 * si le fichier n'est pas une zone enregistrée par le simulateur.
 * @param {string} texte contenu du fichier
 * @returns {{zone: object, reg: object}} zone complétée (non décodée) ; reg ne garde
 *   que les réglages cE, cN, zL, zW, axe numériques et finis
 */
export function lireFichierZone(texte) {
  const donnees = JSON.parse(texte);
  const zone = donnees.zone;
  const nombre = (v) => typeof v == "number" && isFinite(v);
  if (
    donnees.type != "zmt-a400m" ||
    !/^data:image\/(jpeg|png);/.test(zone.img) ||
    !(nombre(zone.la) && nombre(zone.lo) && nombre(zone.hla) && nombre(zone.hlo)) ||
    !zone.z.every((ligne) => ligne.every(nombre) && ligne.length == zone.lons.length) ||
    zone.z.length != zone.lats.length
  )
    throw new Error("zone invalide");
  const reg = {};
  for (const cle of ["cE", "cN", "zL", "zW", "axe"]) if (nombre(donnees.reg?.[cle])) reg[cle] = donnees.reg[cle];
  return { zone: completerZone(zone), reg };
}
