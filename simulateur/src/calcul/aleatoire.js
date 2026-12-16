// Tirages pseudo-aléatoires déterministes et petites statistiques.
// Pur : tourne aussi dans le Web Worker.

/**
 * Générateur pseudo-aléatoire déterministe (Ge d'origine).
 * @param {number} graine entier
 * @returns {() => number} fonction renvoyant un nombre dans [0, 1)
 */
export function creerAleatoire(graine) {
  return () => {
    graine |= 0;
    graine = (graine + 1831565813) | 0;
    let a = Math.imul(graine ^ (graine >>> 15), 1 | graine);
    a = (a + Math.imul(a ^ (a >>> 7), 61 | a)) ^ a;
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tirage approximativement normal : somme de 6 tirages, (s - 3) / √½ (OE d'origine,
 * formule conservée telle quelle).
 * @param {() => number} alea
 * @returns {number}
 */
export function tirageNormal(alea) {
  let s = 0;
  for (let k = 0; k < 6; k++) s += alea();
  return (s - 3) / Math.SQRT1_2;
}

/**
 * Valeur au rang p (0..1) d'un tableau trié, indice arrondi et borné (TE d'origine).
 * @param {number[]} tab tableau trié
 * @param {number} p
 * @returns {number}
 */
export const quantileTrie = (tab, p) =>
  tab[Math.min(tab.length - 1, Math.max(0, Math.round(p * (tab.length - 1))))];

/**
 * Médiane d'un tableau de nombres, 0 si vide (dU d'origine).
 * @param {number[]} tab
 * @returns {number}
 */
export function mediane(tab) {
  if (!tab.length) return 0;
  const trie = [...tab].sort((a, b) => a - b);
  const milieu = trie.length >> 1;
  return trie.length % 2 ? trie[milieu] : (trie[milieu - 1] + trie[milieu]) / 2;
}

/**
 * Moyenne d'un tableau de nombres, 0 si vide (go d'origine).
 * @param {number[]} tab
 * @returns {number}
 */
export const moyenne = (tab) => (tab.length ? tab.reduce((s, v) => s + v, 0) / tab.length : 0);
