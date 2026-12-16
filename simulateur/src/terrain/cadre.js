// Repère géographique des zones : conversions degrés <-> mètres et repère de la ZMT.
// Pur (ni DOM ni Three.js) : importé par le Web Worker via echantillon.js.

/**
 * Mètres par degré de latitude (Lp d'origine).
 * @param {number} latRad latitude en radians
 * @returns {number}
 */
export const metresParDegreLat = (latRad) =>
  111132.95 - 559.85 * Math.cos(2 * latRad) + 1.175 * Math.cos(4 * latRad);

/**
 * Mètres par degré de longitude (_c d'origine).
 * @param {number} latRad latitude en radians
 * @returns {number}
 */
export const metresParDegreLon = (latRad) => 111412.88 * Math.cos(latRad) - 93.5 * Math.cos(3 * latRad);

/**
 * Complète une zone (mutation) avec mla, mlo (mètres par degré) et hx, hy
 * (demi-côtés en mètres), puis la renvoie (LE d'origine).
 * @param {object} zone zone avec la, hla, hlo
 * @returns {object} la même zone
 */
export function completerZone(zone) {
  const latRad = (zone.la * Math.PI) / 180;
  zone.mla = metresParDegreLat(latRad);
  zone.mlo = metresParDegreLon(latRad);
  zone.hx = zone.hlo * zone.mlo;
  zone.hy = zone.hla * zone.mla;
  return zone;
}

/**
 * Latitude, longitude -> [E, N] en mètres autour du centre de la zone ($c d'origine).
 * @param {object} zone
 * @param {number} la
 * @param {number} lo
 * @returns {[number, number]}
 */
export const versLocal = (zone, la, lo) => [(lo - zone.lo) * zone.mlo, (la - zone.la) * zone.mla];

/**
 * [E, N] en mètres -> [latitude, longitude] (AC d'origine).
 * @param {object} zone
 * @param {number} E
 * @param {number} N
 * @returns {[number, number]}
 */
export const versGeo = (zone, E, N) => [zone.la + N / zone.mla, zone.lo + E / zone.mlo];

/**
 * Repère de la ZMT (zp d'origine) : en(x, c) -> [E, N] et loc(E, N) -> [x, c],
 * selon l'axe (degrés) et le centre (cE, cN) des réglages.
 * @param {{axe: number, cE?: number, cN?: number}} params réglages
 * @returns {{en: (x: number, c: number) => [number, number], loc: (E: number, N: number) => [number, number]}}
 */
export function repereZone(params) {
  const angle = (params.axe * Math.PI) / 180;
  const s = Math.sin(angle);
  const co = Math.cos(angle);
  const cE = params.cE || 0;
  const cN = params.cN || 0;
  return {
    en: (x, c) => [cE + x * s + c * co, cN + x * co - c * s],
    loc: (E, N) => {
      const dE = E - cE;
      const dN = N - cN;
      return [dE * s + dN * co, dE * co - dN * s];
    },
  };
}

/**
 * Clé de zone (e.cle() d'origine) : nom de zone des réglages suivi du centre de la zone réelle.
 * @param {{zone: string}} params réglages
 * @param {object|null} zone zone réelle ou null
 * @returns {string}
 */
export const cleZone = (params, zone) => params.zone + (zone ? zone.la + "," + zone.lo : "");
