// Propriétés de l'air et de la voile EPC.
// Pur : tourne aussi dans le Web Worker.

/**
 * Masse volumique de l'air (kg/m³) selon l'altitude en m (atmosphère standard, Dc d'origine).
 * @param {number} alt
 * @returns {number}
 */
export const densiteAir = (alt) => 1.225 * Math.pow(Math.max(0.2, 1 - 225577e-10 * alt), 4.2559);

/** Coefficient de vitesse de descente EPC : moyenne de 5,3/√130 et 5,9/√165 (BEA-É) [OU]. */
export const K_VOILE = (5.3 / Math.sqrt(130) + 5.9 / Math.sqrt(165)) / 2;

/**
 * Vitesse de descente stabilisée (m/s) pour une masse (kg) et une altitude (m) [hc].
 * @param {number} masse
 * @param {number} [alt]
 * @returns {number}
 */
export const vitesseDescente = (masse, alt = 0) => K_VOILE * Math.sqrt((masse * 1.225) / densiteAir(alt));

/** Rayon équivalent de la voile : √(460/π) [lc]. */
export const RAYON_VOILE = Math.sqrt(460 / Math.PI);

/** Rayon du volume d'air entraîné par la voile [Tp]. */
export const RAYON_AIR_ENTRAINE = (0.66 * RAYON_VOILE) / 2;

/** Demi-sphère d'air entraîné (masse ajoutée = densité × volume) [dp]. */
export const VOLUME_AIR_ENTRAINE = ((0.5 * 4) / 3) * Math.PI * RAYON_AIR_ENTRAINE ** 3;
