// Maquettes 3D du C-130 et du C-160, chargées à la demande (étape « Jouer » du plan),
// et rotation de leurs hélices.
import * as THREE from "three";
import { base64VersTampon, base64GzVersTampon } from "./outils.js";

/** Imports dynamiques des maquettes (JSON en texte, 6 Mo et 5 Mo). */
const IMPORTS = {
  c130: () => import("../donnees/maquette_c130.json?raw"),
  c160: () => import("../donnees/maquette_c160.json?raw"),
};

/** Maquettes construites : id -> { proto, env } ou null [M3D]. */
const cache = {};
/** Textes JSON chargés : id -> chaîne. */
const textes = {};
/** Chargements en cours ou terminés : id -> Promise. */
const chargements = {};
/** Dernier appel d'appliquerMaquettes, rejoué quand une maquette finit de se charger. */
let derniereDemande = null;

/** Lance (une fois) le chargement du texte d'une maquette, puis réapplique la dernière demande. */
function charger(id) {
  return (chargements[id] ??= IMPORTS[id]()
    .then((module) => {
      textes[id] = module.default;
    })
    .catch(() => {
      cache[id] = null;
    })
    .then(() => {
      if (derniereDemande) appliquerMaquettes(derniereDemande.avions, derniereDemande.ids);
    }));
}

/** Découpe la porte latérale (fragments proches du plan de symétrie, hors cabine). */
function couperPorte(materiau) {
  materiau.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvP=position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vP;")
      .replace(
        "#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\nif(abs(vP.x)<.55&&abs(vP.y)<1.&&abs(vP.z)>.9)discard;",
      );
  };
}

/**
 * Construit la maquette « c130 » ou « c160 » (construire() d'ext.js), mise en cache.
 * Le JSON est importé dynamiquement à la première demande : tant qu'il n'est pas
 * arrivé, renvoie null (sans mettre null en cache) ; appliquerMaquettes est
 * rejouée à son arrivée.
 * @param {string} id
 * @returns {{proto: THREE.Group, env: number} | null} env = demi-envergure pour les feux de navigation
 */
export function construireMaquette(id) {
  if (cache[id] !== undefined) return cache[id];
  if (!IMPORTS[id]) {
    cache[id] = null;
    return null;
  }
  if (textes[id] === undefined) {
    charger(id);
    return null;
  }
  const d = JSON.parse(textes[id]);
  delete textes[id];
  const tampon = d.gz ? base64GzVersTampon(d.b64) : base64VersTampon(d.b64);
  const groupe = new THREE.Group();
  const chargeur = new THREE.TextureLoader();
  const textures = {};
  for (const m of d.meta) {
    const geom = new THREE.BufferGeometry();
    const p16 = new Int16Array(tampon, m.p, m.nv * 3);
    const positions = new Float32Array(m.nv * 3);
    for (let i = 0; i < positions.length; i++) positions[i] = p16[i] / d.Q;
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(tampon, m.nn, m.nv * 3), 3, true));
    const u16 = new Int16Array(tampon, m.u, m.nv * 2);
    const uv = new Float32Array(m.nv * 2);
    for (let i = 0; i < uv.length; i++) uv[i] = u16[i] / d.UVQ;
    geom.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geom.setIndex(
      new THREE.BufferAttribute(m.i32 ? new Uint32Array(tampon, m.i, m.ni) : new Uint16Array(tampon, m.i, m.ni), 1),
    );
    let map = null;
    if (m.tex && d.tex[m.tex])
      map = textures[m.tex] ??= (() => {
        const t = chargeur.load(d.tex[m.tex]);
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 4;
        return t;
      })();
    const materiau = new THREE.MeshStandardMaterial({
      map,
      color: map ? 0xffffff : m.c,
      roughness: 0.68,
      metalness: 0.12,
      side: THREE.DoubleSide,
      transparent: !!(m.tr || m.al),
      opacity: m.tr ? 0.35 : 1,
      alphaTest: m.al ? 0.3 : 0,
    });
    if (!m.piv) couperPorte(materiau);
    const maillage = new THREE.Mesh(geom, materiau);
    maillage.castShadow = !m.tr;
    maillage.receiveShadow = true;
    if (m.piv) {
      // Hélice : groupe pivot marqué pour tournerHelices.
      const helice = new THREE.Group();
      helice.position.set(...m.piv);
      helice.add(maillage);
      helice.userData.helice = 1;
      groupe.add(helice);
    } else groupe.add(maillage);
  }
  groupe.name = "alt-" + id;
  cache[id] = { proto: groupe, env: id == "c130" ? 20.2 : 20 };
  return cache[id];
}

/**
 * Affiche, pour chaque avion de la scène, l'A400M (`ids[k]` nul) ou la maquette
 * demandée (maquette() d'ext.js) ; recale les feux de navigation (enfants nommés
 * « nav ») en bout d'aile.
 * @param {{groupe: THREE.Group, corps: THREE.Object3D}[]} avions avions de la scène
 * @param {(string|null)[]} ids identifiant de maquette par avion, ou null pour l'A400M
 */
export function appliquerMaquettes(avions, ids) {
  if (!avions) return;
  derniereDemande = { avions, ids };
  avions.forEach(({ groupe, corps }, k) => {
    const id = ids?.[k] ?? null;
    const maquette = id ? construireMaquette(id) : null;
    if (maquette && !groupe.children.some((c) => c.name == "alt-" + id)) groupe.add(maquette.proto.clone());
    groupe.children.filter((c) => c.name?.startsWith("alt-")).forEach((c) => (c.visible = c.name == "alt-" + id));
    if (corps) corps.visible = !maquette;
    groupe.children
      .filter((c) => c.name == "nav")
      .forEach((n) => (n.position.z = Math.sign(n.position.z) * (maquette ? maquette.env : 21.2)));
  });
}

/**
 * Fait tourner les hélices des maquettes visibles à 21 rad/s (boucle tourne() d'ext.js).
 * À appeler à chaque image.
 * @param {{groupe: THREE.Group}[]} avions avions de la scène
 * @param {number} dt pas de temps réel en secondes (borné à 0,1 s)
 */
export function tournerHelices(avions, dt) {
  if (!avions) return;
  dt = Math.min(0.1, dt);
  for (const { groupe } of avions) {
    if (!groupe.visible) continue;
    for (const c of groupe.children)
      if (c.visible && c.name?.startsWith("alt-"))
        for (const h of c.children) if (h.userData.helice) h.rotation.x += dt * 21;
  }
}
