// Éphémérides simplifiées : hauteur du Soleil et de la Lune, phase lunaire.
// Module pur (utilisable dans le Web Worker).

/** π / 180 [lt]. */
export const RAD = Math.PI / 180;

/**
 * Jours depuis J2000 pour un instant en millisecondes [qo].
 * @param {number} ms
 * @returns {number}
 */
export const joursJ2000 = (ms) => ms / 864e5 - 0.5 + 2440588 - 2451545;

/** Obliquité de l'écliptique (rad) [VE]. */
export const OBLIQUITE = 23.4397 * RAD;

/**
 * Ascension droite depuis longitude et latitude écliptiques (rad) [Zc].
 * @param {number} l
 * @param {number} b
 * @returns {number}
 */
export const ascensionDroite = (l, b) =>
  Math.atan2(Math.sin(l) * Math.cos(OBLIQUITE) - Math.tan(b) * Math.sin(OBLIQUITE), Math.cos(l));

/**
 * Déclinaison depuis longitude et latitude écliptiques (rad) [Lc].
 * @param {number} l
 * @param {number} b
 * @returns {number}
 */
export const declinaison = (l, b) =>
  Math.asin(Math.sin(b) * Math.cos(OBLIQUITE) + Math.cos(b) * Math.sin(OBLIQUITE) * Math.sin(l));

/**
 * Coordonnées équatoriales du Soleil { d, a } [zc].
 * @param {number} j jours depuis J2000
 * @returns {{d: number, a: number}}
 */
export const coordSoleil = (j) => {
  const anomalie = RAD * (357.5291 + 0.98560028 * j);
  const longitude =
    anomalie +
    RAD * (1.9148 * Math.sin(anomalie) + 0.02 * Math.sin(2 * anomalie) + 3e-4 * Math.sin(3 * anomalie)) +
    RAD * 102.9372 +
    Math.PI;
  return { d: declinaison(longitude, 0), a: ascensionDroite(longitude, 0) };
};

/**
 * Coordonnées équatoriales de la Lune { a, d, k } (k : distance en km) [NU].
 * @param {number} j jours depuis J2000
 * @returns {{a: number, d: number, k: number}}
 */
export const coordLune = (j) => {
  const longMoy = RAD * (218.316 + 13.176396 * j);
  const anomalie = RAD * (134.963 + 13.064993 * j);
  const argLat = RAD * (93.272 + 13.22935 * j);
  const l = longMoy + RAD * 6.289 * Math.sin(anomalie);
  const b = RAD * 5.128 * Math.sin(argLat);
  return { a: ascensionDroite(l, b), d: declinaison(l, b), k: 385001 - 20905 * Math.cos(anomalie) };
};

/**
 * Hauteur (°) d'un astre au-dessus de l'horizon [YU].
 * @param {{a: number, d: number}} astre coordonnées équatoriales
 * @param {number} j jours depuis J2000
 * @param {number} la latitude (°)
 * @param {number} lo longitude (°)
 * @returns {number}
 */
export const hauteurAstre = (astre, j, la, lo) => {
  const angleHoraire = RAD * (280.16 + 360.9856235 * j) + lo * RAD - astre.a;
  const phi = la * RAD;
  return (
    Math.asin(Math.sin(phi) * Math.sin(astre.d) + Math.cos(phi) * Math.cos(astre.d) * Math.cos(angleHoraire)) / RAD
  );
};

/**
 * Hauteur du Soleil (°) à l'instant ms [ia].
 * @param {number} ms
 * @param {number} la latitude (°)
 * @param {number} lo longitude (°)
 * @returns {number}
 */
export const hauteurSoleil = (ms, la, lo) => hauteurAstre(coordSoleil(joursJ2000(ms)), joursJ2000(ms), la, lo);

/**
 * Hauteur de la Lune (°) corrigée de la parallaxe [LU].
 * @param {number} ms
 * @param {number} la latitude (°)
 * @param {number} lo longitude (°)
 * @returns {number}
 */
export const hauteurLune = (ms, la, lo) => {
  const h = hauteurAstre(coordLune(joursJ2000(ms)), joursJ2000(ms), la, lo);
  return h - 0.95 * Math.cos(h * RAD);
};

/**
 * Fraction éclairée de la Lune (0 à 1) [Wc].
 * @param {number} ms
 * @returns {number}
 */
export function fractionEclairee(ms) {
  const j = joursJ2000(ms);
  const soleil = coordSoleil(j);
  const lune = coordLune(j);
  // Élongation, puis angle de phase
  const elongation = Math.acos(
    Math.sin(soleil.d) * Math.sin(lune.d) + Math.cos(soleil.d) * Math.cos(lune.d) * Math.cos(soleil.a - lune.a),
  );
  const phase = Math.atan2(149598e3 * Math.sin(elongation), lune.k - 149598e3 * Math.cos(elongation));
  return (1 + Math.cos(phase)) / 2;
}

/**
 * Libellé de lumière selon la hauteur du Soleil (°) [zU].
 * @param {number} h
 * @returns {string}
 */
export const lumiereDuJour = (h) =>
  h > -0.833 ? "jour" : h > -6 ? "crépuscule civil" : h > -12 ? "crépuscule nautique" : "nuit noire";
