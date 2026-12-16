// Échantillonnage du terrain : altitude et bois, terrain école ou zone réelle.
// Pur (ni DOM ni Three.js) : tourne dans le Web Worker. Reçoit des zones déjà
// décodées (altitudes z, lats, lons ; masque des bois bits en Uint8Array).

import { creerAleatoire } from "../calcul/aleatoire.js";
import { repereZone } from "./cadre.js";

/**
 * Altitude interpolée (bilinéaire) de la grille de relief d'une zone en (E, N) mètres (ZE d'origine).
 * @param {object} zone zone complétée (la, lo, mla, mlo, z, lats, lons)
 * @param {number} E
 * @param {number} N
 * @returns {number} altitude en mètres
 */
export function altitudeZone(zone, E, N) {
  const la = zone.la + N / zone.mla;
  const lo = zone.lo + E / zone.mlo;
  const lats = zone.lats;
  const lons = zone.lons;
  let i = 0;
  let j = 0;
  // Les latitudes décroissent, les longitudes croissent.
  while (i < lats.length - 2 && la < lats[i + 1]) i++;
  while (j < lons.length - 2 && lo > lons[j + 1]) j++;
  const fy = Math.max(0, Math.min(1, (la - lats[i]) / (lats[i + 1] - lats[i])));
  const fx = Math.max(0, Math.min(1, (lo - lons[j]) / (lons[j + 1] - lons[j])));
  const z = zone.z;
  return (z[i][j] * (1 - fx) + z[i][j + 1] * fx) * (1 - fy) + (z[i + 1][j] * (1 - fx) + z[i + 1][j + 1] * fx) * fy;
}

/**
 * Interface terrain (bU d'origine) : { z, F, ref, ter(x, c), bois(x, c) } pour une zone
 * réelle ; { z: null, blobs, strips, ref: 0, ter, bois } pour le terrain école
 * (bois tirés avec la graine 77).
 * @param {object} params réglages (zL, zW, axe, cE, cN)
 * @param {object|null} zone zone réelle décodée, ou null
 * @returns {object}
 */
export function interfaceTerrain(params, zone) {
  if (zone) {
    const F = repereZone(params);
    const [E0, N0] = F.en(-params.zL / 2, 0);
    // Référence : altitude de l'entrée de la ZMT.
    const ref = altitudeZone(zone, E0, N0);
    return {
      z: zone,
      F,
      ref,
      ter: (x, c) => {
        const p = F.en(x, c);
        return altitudeZone(zone, p[0], p[1]) - ref;
      },
      bois: (x, c) => {
        if (!zone.bits) return false;
        const p = F.en(x, c);
        const col = Math.floor((p[0] / zone.hx + 1) * 250);
        const lig = Math.floor((1 - p[1] / zone.hy) * 250);
        return col >= 0 && lig >= 0 && col < 500 && lig < 500 && !!zone.bits[lig * 500 + col];
      },
    };
  }

  // Terrain école : plat, taches de bois (blobs) et lisières le long de la ZMT (strips).
  const alea = creerAleatoire(77);
  const L = params.zL;
  const W = params.zW;
  const blobs = [];
  const strips = [];
  for (let k = 0; k < 54; k++) {
    const angle = alea() * 6.283;
    const dist = 800 + alea() * 4600;
    blobs.push([Math.cos(angle) * dist * 1.25, Math.sin(angle) * dist, 70 + alea() * 170, alea() * 6]);
  }
  for (const cote of [-1, 1]) {
    for (let x = -L / 2 - 120; x < L / 2 + 120; ) {
      const long = 140 + alea() * 260;
      if (alea() < 0.72) strips.push([x, cote * (W / 2 + 45), long, (50 + alea() * 130) * cote]);
      x += long + 20 + alea() * 80;
    }
  }
  return {
    z: null,
    blobs,
    strips,
    ref: 0,
    ter: () => 0,
    bois: (x, c) => {
      if (Math.abs(x) < L / 2 + 25 && Math.abs(c) < W / 2 + 25) return false;
      for (const [x0, c0, long, prof] of strips)
        if (x > x0 && x < x0 + long && (prof > 0 ? c > c0 && c < c0 + prof : c < c0 && c > c0 + prof)) return true;
      for (const [x0, c0, r, phase] of blobs) {
        const dx = x - x0;
        const dc = c - c0;
        const d = Math.hypot(dx, dc);
        if (d < r * 1.35) {
          const a = Math.atan2(dc, dx);
          if (d < r * (1 + 0.22 * Math.sin(a * 3 + phase) + 0.1 * Math.sin(a * 5 + 2 * phase))) return true;
        }
      }
      return false;
    },
  };
}

/**
 * Copie sérialisable d'une zone pour le Worker (sans im, img, mask) ; null si zone nulle.
 * @param {object|null} zone
 * @returns {object|null} { nom, la, lo, mla, mlo, hla, hlo, hx, hy, z, lats, lons, bits? }
 */
export function zonePourCalcul(zone) {
  if (!zone) return null;
  const { nom, la, lo, mla, mlo, hla, hlo, hx, hy, z, lats, lons, bits } = zone;
  const copie = { nom, la, lo, mla, mlo, hla, hlo, hx, hy, z, lats, lons };
  if (bits) copie.bits = bits;
  return copie;
}
