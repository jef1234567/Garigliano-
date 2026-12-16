// Matériel : colis largués et leur récupération au sol.
// Module pur (utilisable dans le Web Worker).

import { moyenne } from "../aleatoire.js";

/** Colis par défaut du plan [vp] (à copier avant usage). */
export const COLIS_DEFAUT = Object.freeze([
  Object.freeze({ n: "Munitions", av: 0, pos: "avant", kg: 120, u: "S1" }),
  Object.freeze({ n: "Mortier et obus", av: 0, pos: "apres", kg: 160, u: "APP" }),
  Object.freeze({ n: "Lot santé", av: 1, pos: "avant", kg: 80, u: "CDT" }),
]);

/**
 * Position, équipe, heure de prise et de remise au regroupement de chaque colis [Pc].
 * Le colis tombe avec les 4 premiers (avant) ou 4 derniers (après) paras de son avion,
 * 2 s avant ou après eux ; il est pris par max(2, ⌈kg / 40⌉) paras de son unité.
 * @param {object[]} J sauts affectés (k, te, x, c, tl, tm, p)
 * @param {{colis: object[]}} plan
 * @param {{marche: number}} params
 * @param {number} V vitesse de l'avion (m/s)
 * @param {Object<string, {x: number, c: number}>} PR points de regroupement
 * @returns {object[]}
 */
export function recupererColis(J, plan, params, V, PR) {
  return plan.colis.map((colis) => {
    const sauts = J.filter((s) => s.k == colis.av);
    if (!sauts.length) return { ...colis, absent: true };
    sauts.sort((a, b) => a.te - b.te);
    const avant = colis.pos == "avant";
    const voisins = avant ? sauts.slice(0, 4) : sauts.slice(-4);
    const decalage = 2 * (avant ? -1 : 1);
    const tRef = avant ? sauts[0].te : sauts[sauts.length - 1].te;
    // Point de chute : moyenne des voisins ramenée à tRef, décalée de 2 s de vol
    const x = moyenne(voisins.map((s) => s.x - (s.te - tRef) * V)) + decalage * V;
    const c2 = moyenne(voisins.map((s) => s.c));
    const tl = moyenne(voisins.map((s) => s.tl - s.te)) + tRef + decalage;
    // Arrivée des paras de l'unité au colis, triée
    const arrivees = J.filter((s) => s.p.u == colis.u)
      .map((s) => s.tm + (Math.hypot(s.x - x, s.c - c2) * 1.15) / (params.marche / 3.6))
      .sort((a, b) => a - b);
    const n = Math.max(2, Math.ceil(colis.kg / 40));
    const R = PR[colis.u];
    if (!R || arrivees.length < n) return { ...colis, x, c2, absent: true };
    const pris = arrivees[n - 1] + 300;
    const d = Math.hypot(R.x - x, R.c - c2);
    return {
      ...colis,
      x,
      c2,
      tl,
      n,
      pris,
      d,
      rendu: pris + (d * 1.15) / ((params.marche / 3.6) * 0.6),
    };
  });
}
