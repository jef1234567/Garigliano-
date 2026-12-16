// Effectif : unités, binômes, couleurs, lecture et écriture du tableau d'effectif.
// Module pur (utilisable dans le Web Worker).

import { ORDRE_UNITES, COULEURS_UNITES, ROLES_CLES } from "../../donnees/unites.js";

/**
 * Unités présentes dans une liste de paras, triées selon ORDRE_UNITES
 * (unités inconnues ensuite, dans leur ordre d'apparition) [qU].
 * @param {object[]} L paras
 * @returns {string[]}
 */
export const unitesTriees = (L) =>
  [...new Set(L.map((p) => p.u))].sort((a, b) => {
    const ia = ORDRE_UNITES.indexOf(a);
    const ib = ORDRE_UNITES.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });

/**
 * Regroupe les paras par binôme (clé unité|binôme), les autres seuls ;
 * ordre d'apparition conservé [TU].
 * @param {object[]} L paras
 * @returns {object[][]}
 */
export const groupesSautant = (L) => {
  const groupes = new Map();
  for (const p of L) {
    const cle = p.b ? p.u + "|" + p.b : "#" + p.id;
    if (groupes.has(cle)) groupes.get(cle).push(p);
    else groupes.set(cle, [p]);
  }
  return [...groupes.values()];
};

/**
 * Couleur d'une unité selon son rang dans une liste d'unités (#ccc si absente) [ui].
 * @param {string[]} unites
 * @param {string} u
 * @returns {string}
 */
export const couleurUnite = (unites, u) => COULEURS_UNITES[unites.indexOf(u) % COULEURS_UNITES.length] || "#ccc";

/**
 * Lit un tableau d'effectif collé (séparateur tabulation ou point-virgule) :
 * fonction ; unité ; groupe ; rôle ; binôme ; rang de commandement [HA].
 * @param {string} texte
 * @returns {[object[], string[]]} paras lus et lignes illisibles
 */
export function lireTableauEffectif(texte) {
  const paras = [];
  const illisibles = [];
  let id = 0;
  for (const ligne of texte.split(/\r?\n/)) {
    if (!ligne.trim()) continue;
    const cases = ligne.split(ligne.includes("\t") ? "\t" : ";").map((c) => c.trim());
    // Ligne d'en-tête
    if (/^fonction$/i.test(cases[0])) continue;
    if (!cases[0] || !cases[1]) {
      illisibles.push(ligne);
      continue;
    }
    // Rôle sans accents ni majuscules
    const role = (cases[3] || "para").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    paras.push({
      id: ++id,
      f: cases[0].slice(0, 60),
      u: cases[1].slice(0, 20),
      g: (cases[2] || "").slice(0, 30),
      r: ROLES_CLES[role] ? role : "para",
      b: (cases[4] || "").slice(0, 20),
      s: +cases[5] || 0,
    });
  }
  return [paras, illisibles];
}

/**
 * Tableau d'effectif (texte, séparateur point-virgule, avec en-tête) [f de eC].
 * @param {object[]} L paras
 * @returns {string}
 */
export const tableauEffectif = (L) =>
  [
    "fonction;unite;groupe;role;binome;rang_cdt",
    ...L.map((p) => [p.f, p.u, p.g, p.r, p.b, p.s || ""].map((v) => String(v).replace(/;/g, ",")).join(";")),
  ].join("\n");
