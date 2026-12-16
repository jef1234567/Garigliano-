// Types d'avions, plans de soute (ETAP 2024 pour le C-130), cadences de sortie
// et configuration d'origine de la cabine de l'A400M.

/** Nombre maximal d'avions dans la colonne [MAXA]. */
export const MAX_AVIONS = 8;

/** Paras dans un A400M en parachutage complet [CAP]. */
export const CAPACITE_A400M = 116;

/**
 * Entiers de a à b inclus [rg].
 * @param {number} a
 * @param {number} b
 * @returns {number[]}
 */
export const plage = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// Mention des plans ETAP fournis par l'utilisateur [ETAP]
const SOURCE_ETAP = "Plans de soute et fiches de largage ETAP (2024) fournis par l'utilisateur.";

/**
 * Types d'avions [AVT]. Pour chaque type : nom, court, vit (kt), inter (s), m3d (maquette
 * 3D, absente = A400M), soaCable, soaPorte, src (sources), lay (sièges par câble, par
 * configuration « eq » équipés / « neq » non équipés), lot (lot de bord), x (places condamnées).
 */
export const AERONEFS = {
  A400M: {
    nom: "A400M Atlas",
    court: "A400M",
    vit: 120,
    inter: 1.1,
    src: "116 paras, 58 par porte (Airbus, certification 2020) ; sièges 28 + 30 + 30 + 28 (FlightGlobal) ; quatre câbles (BEA-É). Affectation de deux câbles par porte et ordre de sortie : hypothèses.",
  },
  C130J30: {
    nom: "C-130J-30",
    court: "C-130J-30",
    vit: 130,
    inter: 1,
    m3d: "c130",
    soaCable: 25,
    src:
      SOURCE_ETAP +
      " 88 paras non équipés, 52 équipés ; câbles A et B porte gauche, C et D porte droite ; 25 SOA par câble. Maquette 3D : Francis (fuselage court).",
    lay: {
      neq: {
        A: [...plage(0, 3), ...plage(11, 24)],
        B: plage(0, 25),
        C: plage(0, 23),
        D: [...plage(0, 3), ...plage(10, 25)],
      },
      eq: { A: [], B: plage(0, 25), C: plage(0, 23), D: plage(0, 1) },
    },
    lot: { C: [24, 25] },
    x: { A: [10] },
  },
  KC130J: {
    nom: "C-130J / KC-130J",
    court: "KC-130J",
    vit: 130,
    inter: 1,
    m3d: "c130",
    soaCable: 25,
    src: SOURCE_ETAP + " 68 paras non équipés, 48 équipés ; 25 SOA par câble. Maquette 3D : Francis.",
    lay: {
      neq: { A: plage(14, 23), B: plage(0, 23), C: plage(0, 21), D: [5, ...plage(13, 23)] },
      eq: { A: [], B: plage(0, 23), C: plage(0, 21), D: [5, 13] },
    },
    lot: { C: [22, 23] },
    x: { A: [13] },
  },
  C130H: {
    nom: "C-130H",
    court: "C-130H",
    vit: 130,
    inter: 1,
    m3d: "c130",
    soaCable: 25,
    soaPorte: 40,
    src:
      SOURCE_ETAP +
      " 72 paras non équipés, 48 équipés ; 25 SOA par câble, 40 par porte. Maquette 3D du C-130J (Francis).",
    lay: {
      neq: { A: [4, ...plage(14, 23)], B: plage(0, 23), C: plage(0, 23), D: [3, 4, ...plage(13, 23)] },
      eq: { A: [], B: plage(0, 23), C: plage(0, 23), D: [] },
    },
    x: { A: [2, 3, 13], D: [2] },
  },
  C130H30: {
    nom: "C-130H-30",
    court: "C-130H-30",
    vit: 130,
    inter: 1,
    m3d: "c130",
    soaCable: 25,
    soaPorte: 40,
    src:
      SOURCE_ETAP +
      " 93 paras non équipés, 56 équipés (totaux par câble de la fiche) ; position des sièges A et D estimée, faute de plan. Maquette 3D du C-130J (Francis).",
    lay: {
      neq: { A: [4, ...plage(11, 27)], B: plage(0, 27), C: plage(0, 27), D: [3, 4, ...plage(11, 27)] },
      eq: { A: [], B: plage(0, 27), C: plage(0, 27), D: [] },
    },
  },
  C160: {
    nom: "C-160 Transall (retiré en 2022)",
    court: "C-160",
    vit: 120,
    inter: 1,
    m3d: "c160",
    src: "88 paras au plus (sources ouvertes) ; deux portes latérales. Retiré du service en 2022 : référence historique. Câbles, vitesse et cadence non trouvés : hypothèses. Maquette 3D : Francis.",
    lay: { neq: { G: plage(0, 43), D: plage(0, 43) } },
  },
};

/**
 * Vrai si le type a une configuration équipés / non équipés (C-130) [C130].
 * @param {string} type
 * @returns {boolean}
 */
export const estC130 = (type) => !!AERONEFS[type]?.lay?.eq;

/** Cadences de sortie des normes ETAP : [intervalle en s, libellé] [CAD]. */
export const CADENCES = [
  [1, "Au numéro : 1 para / s"],
  [2, "En position : 1 para / 2 s"],
  [1.5, "EPC > 130 kg : 2 paras / 3 s"],
];

/**
 * Configuration d'origine de la cabine de l'A400M : quatre câbles 28 / 30 / 30 / 28 [CFG0].
 * @returns {{v: number, type: string, cables: object[], seq: string}}
 */
export const cabineA400MOrigine = () => ({
  v: 2,
  type: "A400M",
  cables: [
    { id: "G1", nom: "Gauche flanc", porte: 0, n: 28, c: 0 },
    { id: "G2", nom: "Gauche centre", porte: 0, n: 30, c: 1 },
    { id: "D2", nom: "Droite centre", porte: 1, n: 30, c: 1 },
    { id: "D1", nom: "Droite flanc", porte: 1, n: 28, c: 0 },
  ],
  seq: "suite",
});
