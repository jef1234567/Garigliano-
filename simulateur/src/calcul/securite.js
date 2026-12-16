// Normes de vent au sol pour le saut à ouverture automatique (EPC).
// Pur : tourne aussi dans le Web Worker.

/**
 * Vents sol maximaux (m/s) par niveau : [hauteur min, hauteur max, jour, nuit] ;
 * nuit null = saut de nuit interdit [NE].
 */
export const NORMES_VENT_EPC = {
  1: [
    [300, 600, 7, null],
    [400, 600, 6, 6],
  ],
  2: [[300, 600, 8, 7]],
  3: [
    [200, 300, 7, 6],
    [300, 600, 9, 7],
  ],
  4: [
    [200, 300, 9, 7],
    [300, 600, 10, 8],
  ],
};

/**
 * Limite de vent sol applicable (qp d'origine).
 * @param {object} params réglages (niveau, haut, nuit)
 * @returns {{v: number} | {n: true} | {h: true, min: number}}
 *   v limite en m/s ; n saut de nuit interdit ; h hauteur hors tableau (min = hauteur minimale)
 */
export function limiteVentSol(params) {
  const normes = NORMES_VENT_EPC[params.niveau];
  const lignes = normes.filter((l) => params.haut >= l[0] && params.haut <= l[1]);
  if (!lignes.length) return { h: true, min: Math.min(...normes.map((l) => l[0])) };
  const v = Math.max(...lignes.map((l) => l[params.nuit ? 3 : 2] ?? -1));
  return v < 0 ? { n: true } : { v };
}
