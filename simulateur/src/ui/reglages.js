// Panneau des réglages (#g) : situations de départ, six panneaux de réglages,
// trajectoires, retour aux réglages de base, et actions sur la zone (IGN,
// enregistrement, ouverture, déplacement, point de regroupement).

import { etat, REGLAGES_BASE } from "../etat.js";
import { $, nombreBrut, formatCap, formatVent, telecharger } from "./outils.js";
import { vitesseDescente } from "../calcul/air.js";
import { NORMES_VENT_EPC } from "../calcul/securite.js";
import { preparerZone, zoneDepuisIGN, zonePourFichier, lireFichierZone } from "../terrain/chargement.js";
import { afficherMessage, changerZone, demanderPlacement, recalculer } from "./app.js";
import { couleurPara } from "../plan/plan.js";

/** Situations du menu « Situation de départ » : réglages qui remplacent ceux de base [Rp]. */
export const SITUATIONS_DEPART = {
  "École : 60 paras": {},
  "École : avion plein, 116 paras": { paras: 116 },
  "École : quatre avions en colonne": { avions: 4, paras: 60 },
  "École : feu vert en retard de 10 s": { errT: 10 },
  "École : couche de vent non détectée": {
    couche: true,
    ventSol: 2,
    ventHaut: 2,
    cBas: 50,
    cHaut: 260,
    cDir: 20,
    cVit: 9,
    zW: 400,
  },
  "École : basse hauteur, 200 m": { haut: 200 },
  "Ger-Azet : 22 paras": { zone: "ger", paras: 22, haut: 400, niveau: 2, ventDir: 210, ventDirH: 230 },
  "Wright : 60 paras": { zone: "wright", paras: 60, haut: 400, niveau: 2, ventDir: 270, ventDirH: 280 },
};

// Réglages de couche affichés seulement si une couche est demandée [jU]
const coucheActive = () => etat.reglages.couche;

/**
 * Les six panneaux de réglages [pp] : [titre, lignes]. Une ligne est
 * [clé, libellé, min, max, pas, format, visible?] (curseur), [clé, libellé, {valeur: texte}]
 * (boutons), [clé, libellé] (case à cocher) ou [BLOC] (bloc particulier, voir BLOCS_SPECIAUX).
 */
export const PANNEAUX = [
  [
    "Zone de mise à terre",
    [
      ["zone", "", { ecole: "École", ger: "Ger-Azet", wright: "Wright", libre: "Autre" }],
      ["ZONE"],
      ["zL", "Longueur", 400, 5e3, 50, (v) => nombreBrut(v) + " m"],
      ["zW", "Largeur", 200, 1200, 10, (v) => nombreBrut(v) + " m"],
      ["axe", "Axe de largage (cap vrai)", 0, 359, 1, formatCap],
      ["MVT"],
    ],
  ],
  [
    "Largage",
    [
      ["avions", "Avions en colonne", 1, 8, 1, (v) => v],
      ["espac", "Écart entre avions", 15, 180, 5, (v) => v + " s", () => etat.reglages.avions > 1],
      ["paras", "Paras par avion", 2, 116, 2, (v) => v],
      ["portes", "Portes utilisées", { 1: "Une", 2: "Deux" }],
      ["inter", "Intervalle entre paras, par porte", 0.5, 2, 0.1, (v) => nombreBrut(v, 1) + " s"],
      ["vit", "Vitesse sol", 110, 150, 1, (v) => v + " kt (" + nombreBrut(v * 1.852) + " km/h)"],
      ["haut", "Hauteur de largage", 100, 600, 10, (v) => v + " m"],
    ],
  ],
  [
    "Vent",
    [
      ["ventDir", "Au sol, venant du", 0, 350, 10, formatCap],
      ["ventSol", "Force au sol", 0, 14, 0.5, formatVent],
      ["ventDirH", "À la hauteur de largage, venant du", 0, 350, 10, formatCap],
      ["ventHaut", "Force à la hauteur de largage", 0, 20, 0.5, formatVent],
      ["couche", "Couche de vent différente entre les deux"],
      ["cBas", "Bas de la couche", 20, 400, 10, (v) => v + " m", coucheActive],
      ["cHaut", "Haut de la couche", 40, 600, 10, (v) => v + " m", coucheActive],
      ["cDir", "Couche, venant du", 0, 350, 10, formatCap, coucheActive],
      ["cVit", "Force dans la couche", 0, 20, 0.5, formatVent, coucheActive],
      ["rafale", "Rafales", 0, 40, 5, (v) => "±" + v + " %"],
    ],
  ],
  [
    "Voile et sécurité",
    [
      ["niveau", "Niveau de sécurité", { 1: "1", 2: "2", 3: "3", 4: "4" }],
      ["NIV"],
      [
        "masse",
        "Masse totale équipée",
        80,
        165,
        5,
        (v) => v + " kg (" + nombreBrut(vitesseDescente(v, etat.reglages.alt), 1) + " m/s)",
      ],
      ["gaine", "Gaine délestée (25 kg)"],
      ["contre", "Les paras contrent le vent (2,35 m/s au plus)"],
    ],
  ],
  [
    "Calcul de l'équipage",
    [
      ["comp", "Vent pris en compte", { non: "Aucun", mesure: "Sol et avion", tout: "Tout le profil" }],
      ["vise", "Point visé", { entree: "Entrée + marge", centre: "Centre" }],
      ["marge", "Marge après l'entrée", 0, 600, 10, (v) => v + " m", () => etat.reglages.vise == "entree"],
      ["delai", "Délai entre feu vert et premier para", 0, 3, 0.5, (v) => nombreBrut(v, 1) + " s"],
      [
        "errT",
        "Erreur de feu vert",
        -10,
        10,
        0.5,
        (v) => (v == 0 ? "aucune" : v > 0 ? nombreBrut(v, 1) + " s de retard" : nombreBrut(-v, 1) + " s d'avance"),
      ],
      [
        "errC",
        "Écart latéral",
        -400,
        400,
        10,
        (v) => (v == 0 ? "aucun" : nombreBrut(Math.abs(v)) + " m à " + (v > 0 ? "droite" : "gauche")),
      ],
    ],
  ],
  [
    "Regroupement",
    [
      ["prPos", "Point de regroupement", { debut: "Début", centre: "Centre", fin: "Fin" }],
      ["prCote", "Côté de la zone", { gauche: "Gauche", axe: "Axe", droite: "Droite" }],
      ["PLACE"],
      ["prep", "Dégrèvement et mise en ordre", 1, 20, 1, (v) => v + " min"],
      ["marche", "Vitesse de marche chargé", 1.5, 7, 0.5, (v) => nombreBrut(v, 1) + " km/h"],
    ],
  ],
];

/** Blocs HTML particuliers des panneaux : PLACE, NIV, ZONE, MVT [ac]. */
export const BLOCS_SPECIAUX = {
  PLACE: '<p class="f"><button class="bt" id="place">Placer le point sur le terrain</button></p>',
  NIV: '<p class="h f" id="nivt"></p>',
  ZONE: `<p class="h f" id="znote"></p><div class="f" id="zlib" hidden><label for="zco">Latitude, longitude du centre</label><input class="tx" id="zco" inputmode="text" placeholder="43.5397, 1.2522"><div class="row"><button class="bt" id="zign">Charger depuis l'IGN</button></div></div>`,
  MVT: '<div class="row f" id="zmv"><button class="bt" id="zpl">Déplacer la zone</button><button class="bt" id="zsv">Enregistrer la zone</button></div><div class="row f"><button class="bt" id="zop">Ouvrir une zone enregistrée</button><input type="file" id="zfi" accept=".json,application/json" hidden></div>',
};

// HTML d'une ligne de réglage
const ligneReglage = ([cle, libelle, min, max, pas]) =>
  BLOCS_SPECIAUX[cle]
    ? BLOCS_SPECIAUX[cle]
    : min === undefined
      ? `<label class="ck"><input type="checkbox" data-k="${cle}"><span>${libelle}</span></label>`
      : typeof min == "object"
        ? `<div class="f" data-f="${cle}">${libelle ? `<span>${libelle}</span>` : ""}<div class="sg">${Object.entries(
            min,
          )
            .map(([v, t]) => `<button data-k="${cle}" data-v="${v}">${t}</button>`)
            .join("")}</div></div>`
        : `<div class="f" data-f="${cle}"><label><span class="n"><span>${libelle}</span><output></output></span><input type="range" data-k="${cle}" min="${min}" max="${max}" step="${pas}"></label></div>`;

// Minuterie du recalcul différé de 90 ms [np]
let minuterie = null;

/**
 * Change une clé de réglage : la zone passe par changerZone ; sinon point de regroupement
 * libre oublié si besoin, synchronisation, recalcul différé de 90 ms [Ic].
 * @param {string} cle
 * @param {*} valeur
 */
export function changerReglage(cle, valeur) {
  etat.reglages[cle] = valeur;
  if (cle == "zone") {
    $("#pre").value = "";
    changerZone();
    return;
  }
  if (cle == "prPos" || cle == "prCote") etat.reglages.prLibre = false;
  $("#pre").value = "";
  synchroniserReglages();
  clearTimeout(minuterie);
  minuterie = setTimeout(() => recalculer(), 90);
}

/** Recopie etat.reglages dans les contrôles de #g, la note de zone et les normes du niveau [ta]. */
export function synchroniserReglages() {
  const g = $("#g"),
    R = etat.reglages;
  for (const [, lignes] of PANNEAUX)
    for (const [cle, , min, , , format, visible] of lignes) {
      if (BLOCS_SPECIAUX[cle]) continue;
      const f = g.querySelector(`[data-f=${cle}]`);
      if (min === undefined) g.querySelector(`input[data-k=${cle}]`).checked = R[cle];
      else if (typeof min == "object")
        f.querySelectorAll("button").forEach((b) =>
          b.setAttribute("aria-pressed", !(R.prLibre && cle.startsWith("pr")) && b.dataset.v == R[cle]),
        );
      else {
        f.querySelector("input").value = R[cle];
        f.querySelector("output").textContent = format(R[cle]);
        f.hidden = !!visible && !visible();
      }
    }
  const zone = etat.zone;
  $("#znote").textContent = zone
    ? `${zone.note || ""} Altitude de l'entrée : ${nombreBrut(etat.terrain?.ref || 0)} m. Photo et relief © IGN.`
    : R.zone == "libre"
      ? ""
      : "Terrain plat fictif, pour apprendre et comparer.";
  $("#zlib").hidden = R.zone != "libre";
  $("#zmv").hidden = !zone;
  const limites = NORMES_VENT_EPC[R.niveau]
    .map((n) => `${n[0]} à ${n[1]} m : ${n[R.nuit ? 3 : 2] ?? "interdit"}${n[R.nuit ? 3 : 2] ? " m/s" : ""}`)
    .join(" ; ");
  $("#nivt").textContent =
    {
      1: "Formation (6e saut)",
      2: "Entretien et progression",
      3: "Préparation opérationnelle",
      4: "Mise en place opérationnelle",
    }[R.niveau] + `. Vent sol maximal, rafales comprises, ${R.nuit ? "de nuit" : "de jour"} : ${limites}.`;
}

/* ---------- actions sur la zone ---------- */

// Charge une zone libre depuis l'IGN autour des coordonnées saisies [#zign]
async function chargerDepuisIGN() {
  const m = $("#zco")
    .value.replace(/[°NnEe]/g, " ")
    .match(/(-?\d+[.,]\d+)\s*[,;\s]\s*(-?\d+[.,]\d+)/);
  if (!m) {
    afficherMessage("Écris par exemple : 43.5397, 1.2522");
    return;
  }
  const la = +m[1].replace(",", "."),
    lo = +m[2].replace(",", ".");
  if (!(Math.abs(la) < 75 && Math.abs(lo) < 180)) {
    afficherMessage("Coordonnées hors limites");
    return;
  }
  try {
    etat.zoneLibre = await zoneDepuisIGN(la, lo, etat.mobile ? 2048 : 4e3, afficherMessage);
    await preparerZone(etat.zoneLibre);
    const zone = etat.zoneLibre;
    zone.note =
      `Zone libre, centre ${la.toFixed(4)}, ${lo.toFixed(4)}.` + (zone.sansBois ? " Carte des bois indisponible." : "");
    const R = etat.reglages;
    R.zone = "libre";
    etat.zone = zone;
    R.cE = R.cN = 0;
    R.zL = 1800;
    R.zW = 400;
    afficherMessage("");
    recalculer({ reinit: true });
  } catch {
    afficherMessage(
      "L'IGN ne répond pas ici. Dans la version en ligne, ce chargement est bloqué : ouvre le fichier HTML sur un PC connecté à Internet.",
    );
  }
}

// Enregistre la zone affichée dans un fichier ZMT_….json [#zsv]
async function enregistrerZone() {
  const { nom, texte } = zonePourFichier(etat.zone, etat.reglages);
  try {
    await telecharger(nom, texte, "application/json");
  } catch {
    afficherMessage("Enregistrement refusé");
    setTimeout(afficherMessage, 2500);
  }
}

// Ouvre un fichier de zone enregistré [#zfi]
async function ouvrirZone(e) {
  const fichier = e.target.files[0];
  e.target.value = "";
  if (!fichier) return;
  try {
    const { zone, reg } = lireFichierZone(await fichier.text());
    etat.zoneLibre = await preparerZone(zone);
    etat.reglages.zone = "libre";
    etat.zone = etat.zoneLibre;
    Object.assign(etat.reglages, reg);
    afficherMessage("");
    recalculer({ reinit: true });
  } catch {
    afficherMessage("Ce fichier n'est pas une zone enregistrée par ce simulateur");
    setTimeout(afficherMessage, 3500);
  }
}

/** Construit #g (situations, panneaux, trajectoires, retour aux réglages de base) et branche ses événements [li]. */
export function construireReglages() {
  const g = $("#g");
  g.innerHTML =
    '<div class="sc"><label for="pre">Situation de départ</label><select id="pre"><option value="">Réglages personnels</option>' +
    Object.keys(SITUATIONS_DEPART)
      .map((s) => `<option>${s}</option>`)
      .join("") +
    "</select></div>" +
    PANNEAUX.map(
      ([titre, lignes], i) =>
        `<details ${i == 0 ? "open" : ""}><summary>${titre}</summary><div class="in">` +
        lignes.map(ligneReglage).join("") +
        "</div></details>",
    ).join("") +
    '<div class="sc"><label class="ck"><input type="checkbox" id="traj"><span>Afficher les trajectoires</span></label><button class="bt" id="raz">Revenir aux réglages de base</button></div>';

  // Hors planification, un seul panneau ouvert à la fois
  g.querySelectorAll("details").forEach((d) =>
    d.addEventListener("toggle", () => {
      d.open &&
        !document.querySelector("#app.plan") &&
        g.querySelectorAll("details").forEach((autre) => {
          autre != d && (autre.open = false);
        });
    }),
  );

  g.addEventListener("input", (e) => {
    const cle = e.target.dataset.k;
    cle && changerReglage(cle, e.target.type == "checkbox" ? e.target.checked : +e.target.value);
  });
  g.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-k]");
    b && changerReglage(b.dataset.k, isNaN(b.dataset.v) ? b.dataset.v : +b.dataset.v);
  });

  $("#pre").onchange = (e) => {
    if (!e.target.value) return;
    etat.reglages = { ...REGLAGES_BASE, nuit: etat.nuit, ...SITUATIONS_DEPART[e.target.value] };
    changerZone(true);
  };
  $("#raz").onclick = () => {
    etat.reglages = { ...REGLAGES_BASE, nuit: etat.nuit };
    $("#pre").value = "";
    changerZone(true);
  };
  $("#traj").onchange = (e) => {
    const scene = etat.scene;
    if (!scene) return;
    scene.afficherTrajectoires = e.target.checked;
    if (etat.res) scene.majDonnees(etat.planActif ? couleurPara : null);
  };
  $("#place").onclick = () =>
    demanderPlacement({ mode: "regroupement" }, "Touche le terrain pour placer le regroupement");
  $("#zign").onclick = chargerDepuisIGN;
  $("#zsv").onclick = enregistrerZone;
  $("#zop").onclick = () => $("#zfi").click();
  $("#zfi").onchange = ouvrirZone;
  $("#zpl").onclick = () => demanderPlacement({ mode: "zone" }, "Touche le terrain pour placer le centre de la zone");
}
