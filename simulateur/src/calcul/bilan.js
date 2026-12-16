// Bilan d'un largage : posés, ZMT nécessaire, capacité, passages proches, regroupement.
// Pur : tourne aussi dans le Web Worker.

import { quantileTrie } from "./aleatoire.js";
import { simulerLargage } from "./saut.js";
import { limiteVentSol } from "./securite.js";

/**
 * Point de regroupement des réglages : position prPos/prCote, ou point libre prX/prC (Vp d'origine).
 * @param {object} params réglages
 * @returns {{x: number, c: number}}
 */
export function pointRegroupementReglages(params) {
  return params.prLibre
    ? { x: params.prX, c: params.prC }
    : {
        x: { debut: -params.zL / 2 + 60, centre: 0, fin: params.zL / 2 - 60 }[params.prPos],
        c: { axe: 0, gauche: -params.zW / 2 - 15, droite: params.zW / 2 + 15 }[params.prCote],
      };
}

/**
 * Bilan complet d'un largage (kc d'origine).
 * @param {object} params réglages (avec alt)
 * @param {number} graine
 * @param {((x: number, c: number) => number) | null} sol hauteur du terrain, null = plat
 * @param {((x: number, c: number) => boolean) | null} bois vrai si le point est en bois
 * @param {((J: object[], simulation: object) => object[]) | null} crochet crochet du plan
 *   (affecte les paras et leurs points de regroupement), null hors plan
 * @returns {object} res : simulation (J, V, np, Ls, nom, xV, cAx) + R, N, nOk, nArb, need, needW,
 *   maxN, pass, tl, tr, pres, dmin, tOut, tLand, t50, t80, t100, vz, vImp, hO, der, lim
 */
export function calculerBilan(params, graine, sol, bois, crochet) {
  const sim = simulerLargage(params, graine, true, sol),
    R = pointRegroupementReglages(params);
  for (const s of sim.J) s.arb = bois ? bois(s.x, s.c) : false;
  if (crochet) sim.J = crochet(sim.J, sim);
  const N = sim.J.length;
  // Temps de regroupement (sauts non déjà traités par le crochet).
  for (const s of sim.J)
    if (!s.R) {
      s.R = R;
      s.prep = params.prep * 60 * (0.7 + 0.6 * s.u1) + (s.arb ? 900 : 0);
      s.dist = Math.hypot(s.x - R.x, s.c - R.c);
      s.tm = s.tl + s.prep;
      s.tr = s.tm + (s.dist * 1.15) / ((params.marche / 3.6) * (0.85 + 0.3 * s.u2) * (s.ok ? 1 : 0.7));
    }

  // Dispersion : simulations d'un seul avion, pas grossier.
  const xs = [],
    cs = [],
    unAvion = { ...params, avions: 1 },
    nSim = Math.max(8, Math.ceil(600 / params.paras));
  for (let w = 0; w < nSim; w++)
    for (const s of simulerLargage(unAvion, graine * 31 + w * 977 + 5, false, sol).J) {
      xs.push(s.x);
      cs.push(s.c);
    }
  xs.sort((a, b) => a - b);
  cs.sort((a, b) => a - b);
  const etalement = Math.max(60, quantileTrie(xs, 0.995) - quantileTrie(xs, 0.005) - sim.Ls * 0.98),
    auCentre = params.vise == "centre",
    longueurNecessaire = auCentre
      ? sim.Ls + etalement
      : Math.max(params.marge, etalement / 2) + sim.Ls + etalement / 2,
    arrondi50 = (v) => Math.ceil(v / 50) * 50,
    longueurUtile = auCentre ? params.zL - etalement : params.zL - Math.max(params.marge, etalement / 2) - etalement / 2,
    maxN =
      longueurUtile < 0
        ? 0
        : Math.min(116, params.portes * (Math.floor(longueurUtile / (params.inter * sim.V)) + 1));

  // Passages proches entre voisins d'un même avion (trajectoires enregistrées).
  let pres = 0,
    dmin = 1e9;
  const J = sim.J;
  for (let a = 0; a < N; a++)
    for (let b = a + 1; b < Math.min(N, a + 9); b++) {
      const s1 = J[a],
        s2 = J[b];
      if (s1.k != s2.k) break;
      let d2 = 1e9;
      const debut = Math.max(s1.to, s2.to),
        fin = Math.min(s1.tl, s2.tl);
      for (let t = debut; t < fin; t += 0.6) {
        const i1 = Math.round((t - s1.te) / 0.2) * 3,
          i2 = Math.round((t - s2.te) / 0.2) * 3;
        if (i1 + 2 >= s1.rec.length || i2 + 2 >= s2.rec.length) break;
        const e =
          (s1.rec[i1] - s2.rec[i2]) ** 2 + (s1.rec[i1 + 1] - s2.rec[i2 + 1]) ** 2 + (s1.rec[i1 + 2] - s2.rec[i2 + 2]) ** 2;
        if (e < d2) d2 = e;
      }
      d2 = Math.sqrt(d2);
      if (d2 < dmin) dmin = d2;
      if (d2 < 10) pres++;
    }

  const tl = J.map((s) => s.tl).sort((a, b) => a - b),
    tr = J.map((s) => s.tr).sort((a, b) => a - b),
    rangTr = (p) => tr[Math.ceil(p * N) - 1],
    moyenneSauts = (f) => J.reduce((s, saut) => s + f(saut), 0) / N;
  return {
    ...sim,
    R,
    N,
    nOk: J.filter((s) => s.ok).length,
    nArb: J.filter((s) => s.arb).length,
    need: arrondi50(longueurNecessaire),
    needW: arrondi50(quantileTrie(cs, 0.995) - quantileTrie(cs, 0.005)),
    maxN,
    pass: maxN ? Math.ceil(params.paras / maxN) : 0,
    tl,
    tr,
    pres,
    dmin,
    tOut: Math.max(...J.map((s) => s.te)),
    tLand: tl[N - 1],
    t50: rangTr(0.5),
    t80: rangTr(0.8),
    t100: tr[N - 1],
    vz: moyenneSauts((s) => s.vz),
    vImp: moyenneSauts((s) => Math.hypot(s.vz, s.vs)),
    hO: moyenneSauts((s) => s.hO),
    der: moyenneSauts((s) => s.c) - sim.cAx,
    lim: limiteVentSol(params),
  };
}
