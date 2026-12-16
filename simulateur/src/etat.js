// État partagé de l'interface (fil principal uniquement) et petit bus d'événements.
// Remplace les variables globales du bundle d'origine (BA, cA, NB, JB, TA, MB…)
// et les passerelles window.__A400 / window.__S.
//
// Règles :
// - ne jamais garder de référence locale durable à etat.reglages, etat.plan ou
//   etat.res : ces objets sont REMPLACÉS en bloc (situation de départ, ouverture
//   d'un plan, nouveau résultat de calcul). Toujours relire etat.xxx.
// - aucun module de src/calcul/ ni src/terrain/echantillon.js n'importe ce fichier
//   (ils tournent dans le Web Worker).

/**
 * Réglages de base (objet hi d'origine). Copié pour former etat.reglages.
 * Les clés sont celles attendues par le moteur de calcul (params).
 */
export const REGLAGES_BASE = Object.freeze({
  zone: "ecole",
  cE: 0,
  cN: 0,
  avions: 1,
  paras: 60,
  portes: 2,
  inter: 1.1,
  delai: 1,
  vit: 120,
  haut: 300,
  espac: 30,
  ventSol: 4,
  ventHaut: 7,
  ventDir: 310,
  ventDirH: 320,
  couche: false,
  cBas: 50,
  cHaut: 250,
  cDir: 60,
  cVit: 9,
  rafale: 15,
  masse: 130,
  gaine: true,
  contre: false,
  niveau: 3,
  zL: 2500,
  zW: 600,
  axe: 90,
  vise: "entree",
  marge: 200,
  comp: "mesure",
  errT: 0,
  errC: 0,
  prPos: "centre",
  prCote: "gauche",
  prLibre: false,
  prX: 0,
  prC: 0,
  prep: 5,
  marche: 3.5,
});

/** Début de la chronologie, en secondes avant le feu vert (Si d'origine). */
export const T_DEBUT = -12;

/** Graine des tirages aléatoires (yU d'origine). */
export const GRAINE = 7;

/**
 * État partagé. Valeurs initiales = celles du bundle d'origine.
 * Entre crochets : nom d'origine.
 */
export const etat = {
  // ---------- réglages et terrain ----------
  /** Réglages courants [BA]. Remplacé en bloc ; chargé au démarrage par chargerReglages(). Contient aussi alt (altitude de l'entrée de zone, posée avant chaque calcul) et nuit. */
  reglages: { ...REGLAGES_BASE },
  /** [avions, paras] des réglages avant que le plan ne les impose ; restaurés à l'enregistrement [At.sv]. */
  reglagesHorsPlan: null,
  /** Saut de nuit [Mi] ; toujours false au démarrage (même si reglages.nuit a été enregistré). */
  nuit: false,
  /** Zone réelle affichée (Ger-Azet, Wright ou zone libre), avec im (Image) et bits (Uint8Array) ; null = terrain école [NB]. */
  zone: null,
  /** Dernière zone libre chargée (IGN ou fichier) [Oo]. */
  zoneLibre: null,
  /** Interface terrain du fil principal, résultat de interfaceTerrain(reglages, zone) : { z, F, ref, ter, bois, blobs?, strips? } [JB]. */
  terrain: null,
  /** Graine des tirages [yU]. */
  graine: GRAINE,

  // ---------- résultats du calcul (Web Worker) ----------
  /** Résultat du bilan (objet cA d'origine : J, N, nOk, need, maxN, tl, tr, tOut, tLand, t50, t80, t100, V, xV, cAx, R, nom, lim…) [cA]. null avant le premier calcul. */
  res: null,
  /** Résultats calculés du plan : { PR, arrivees, colis, tirages } ou null [i, n, Q, g de eC]. */
  planCalc: null,
  /** true pendant qu'un calcul est demandé et non revenu (indicateur « Calcul en cours »). */
  calculEnCours: false,
  /** Profil de vent pour l'animation (fumigènes, orientation des voiles) : profilVent(reglages) [Uc]. */
  ventAnim: null,

  // ---------- chronologie ----------
  /** Temps courant de la lecture, en s après le feu vert [TA]. */
  t: T_DEBUT,
  /** Lecture en cours [kE]. */
  lecture: true,
  /** Instant « tous au sol » + 6 s : cassure de la frise [ht]. */
  tSol: undefined,
  /** Fin de la frise : t100 + 20 s [ki]. */
  tFin: undefined,
  /** Animation suspendue (phase Préparer) [sc, window.__S.hold]. */
  figee: false,

  // ---------- caméra ----------
  /** Caméra automatique [Jt]. */
  camAuto: true,
  /** Mode de caméra courant : null, "avion", "porte", "para", "zone", "yeux", "sol" [MB]. */
  camMode: null,
  /** Avancement de la transition de caméra, 0 à 1 [re]. */
  camTransition: 1,
  /** Départ de la transition { p, q } relatif à la cible, ou null [SE]. */
  camDepart: null,
  /** Indice du para suivi (modulo res.N) [qt]. */
  paraSuivi: 0,
  /** Décalage de regard en lacet, vue « yeux du para » [MU]. */
  regardLacet: 0,
  /** Décalage de regard en tangage, vue « yeux du para » [DU]. */
  regardTangage: 0,

  // ---------- scène 3D ----------
  /** API de la scène renvoyée par creerScene(), ou null si WebGL indisponible [QB]. */
  scene: null,
  /** Clé de reconstruction de la scène (zone, dimensions, axe) [Ip]. */
  cleScene: "",
  /**
   * Placement en attente d'une touche sur le terrain, ou null [QB.cb, QB.pz, QB.placing].
   * { mode: "rappel", rappel(x, c) }  : point demandé par le plan (regroupement imposé, objectif)
   * { mode: "zone" }                  : déplacer le centre de la zone réelle
   * { mode: "regroupement" }          : point de regroupement des réglages (prLibre)
   */
  placement: null,
  /** Affichage mobile ou tactile, calculé une fois au démarrage par main.js [uo]. */
  mobile: false,

  // ---------- planification ----------
  /** Données du plan, enregistrées dans localStorage (objet B de eC) ; voir docs/contrat.md § Plan. */
  plan: null,
  /** Planification active [t de eC, At.on] ; vraie dès le démarrage. */
  planActif: false,
  /** Onglet de planification affiché : "eff", "aer", "ordre", "avions", "zone", "heure", "meteo", "largage", "sol", "obj", "mat", "exp" [o de eC]. */
  onglet: "eff",
  /** Place sélectionnée pour un échange dans l'onglet Ordre de saut : [avion, indice] ou null [E de eC]. */
  selectionOrdre: null,
  /** Noms affichés des unités ; copie modifiable de NOMS_UNITES complétée par plan.noms [Oc, muté par ext.js]. */
  nomsUnites: {},
  /** Dernière prévision Open-Meteo enregistrée (objet M d'ext.js) ou null. */
  meteo: null,
  /** Phase de l'application : "preparer" ou "jouer" (classe #app.jeu). */
  phase: "preparer",
};

/**
 * Événements du bus (nom → charge utile, émetteur → écouteurs) :
 * - "calcul"      { enCours: bool }           ui/app.js → indicateur « Calcul en cours »
 * - "resultats"   { partiel: bool }           ui/app.js, après application d'un résultat (etat.res à jour) → libre (tests, extensions)
 * - "nuit"        { nuit: bool }              ui/app.js (definirNuit) → onglets qui affichent le jour/la nuit
 * - "phase"       { phase: "preparer"|"jouer" } ui/app.js (changerPhase)
 * - "tempsLent"   {}                          scene/animation.js, toutes les 400 ms → ui/bilan.js (redessine la courbe #gr)
 * - "zone"        { zone }                    ui/app.js (changerZone) après changement de zone
 * - "terrainTouche" { x, c }                  scene/scene.js, touche du terrain pendant un placement → ui/app.js
 * - "planModifie" {}                          src/plan/plan.js après sauvegarde du plan (persistance, synchronisations)
 */
export const EVENEMENTS = Object.freeze([
  "calcul",
  "resultats",
  "nuit",
  "phase",
  "tempsLent",
  "zone",
  "terrainTouche",
  "planModifie",
]);

const ecouteurs = new Map();

/**
 * Abonne une fonction à un événement du bus.
 * @param {string} nom nom de l'événement (voir EVENEMENTS)
 * @param {(charge: any) => void} fn
 * @returns {() => void} fonction de désabonnement
 */
export function ecouter(nom, fn) {
  if (!ecouteurs.has(nom)) ecouteurs.set(nom, new Set());
  ecouteurs.get(nom).add(fn);
  return () => ecouteurs.get(nom)?.delete(fn);
}

/**
 * Émet un événement : appelle les écouteurs dans l'ordre d'abonnement, de façon synchrone.
 * @param {string} nom
 * @param {any} [charge]
 */
export function emettre(nom, charge) {
  for (const fn of [...(ecouteurs.get(nom) || [])]) fn(charge);
}
