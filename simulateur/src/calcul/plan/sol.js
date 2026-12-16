// Regroupement au sol : points de regroupement, mise en ordre, marche,
// tirages aléatoires (blessés, égarés) et indicateurs.
// Module pur (utilisable dans le Web Worker).

import { creerAleatoire, mediane, moyenne } from "../aleatoire.js";
import { simulerLargage } from "../saut.js";
import { affecterParas } from "./repartition.js";

/**
 * Points de regroupement par unité : médiane des posers en x, côté choisi
 * (plan.cote), écartement minimal de 110 m, bornés à la zone ± 100 m ;
 * les points imposés (plan.main) l'emportent [Tc].
 * @param {object[]} J sauts affectés (champ p)
 * @param {{cote: string, main: object}} plan
 * @param {{zL: number, zW: number}} params
 * @param {string[]} unites
 * @returns {Object<string, {x: number, c: number, main?: boolean}>}
 */
export function pointsRegroupement(J, plan, params, unites) {
  const PR = {};
  const points = [];
  for (const u of unites) {
    const sauts = J.filter((s) => s.p.u == u);
    if (sauts.length)
      points.push({
        u,
        x: mediane(sauts.map((s) => s.x)),
        c:
          plan.cote == "gauche"
            ? -params.zW / 2 - 15
            : plan.cote == "droite"
              ? params.zW / 2 + 15
              : plan.cote == "axe"
                ? 0
                : mediane(sauts.map((s) => s.c)),
      });
  }
  points.sort((a, b) => a.x - b.x);
  // Écartement : 60 passes de relaxation entre voisins
  const ecart = 110;
  for (let passe = 0; passe < 60; passe++)
    for (let k = 1; k < points.length; k++) {
      const manque = ecart - (points[k].x - points[k - 1].x);
      if (manque > 0) {
        points[k].x += manque / 2;
        points[k - 1].x -= manque / 2;
      }
    }
  for (const pt of points)
    PR[pt.u] = { x: Math.max(-params.zL / 2 - 100, Math.min(params.zL / 2 + 100, pt.x)), c: pt.c };
  for (const u in plan.main) if (PR[u]) PR[u] = { ...plan.main[u], main: true };
  return PR;
}

/**
 * Calcule pour un saut : R (regroupement), dist, prep (mise en ordre),
 * tm (fin de mise en ordre) et tr (arrivée au regroupement) [PU]. Mute le saut.
 * @param {object} s saut (x, c, tl, u1, u2, ok, arb)
 * @param {{x: number, c: number}} R point de regroupement
 * @param {{prep: number, marche: number}} params
 */
export function rejoindre(s, R, params) {
  s.R = R;
  s.dist = Math.hypot(s.x - R.x, s.c - R.c);
  s.prep = params.prep * 60 * (0.7 + 0.6 * s.u1) + (s.arb ? 900 : 0);
  s.tm = s.tl + s.prep;
  s.tr = s.tm + (s.dist * 1.15) / ((params.marche / 3.6) * (0.85 + 0.3 * s.u2) * (s.ok ? 1 : 0.7));
}

/**
 * Tirages du regroupement au sol [dc] : n largages simulés (graines
 * graine × 17 + q × 131 + 3), puis pour chaque para un tirage du générateur
 * graine + 99 : perdu (blessé) ou égaré (+ 30 min).
 * @param {object} params réglages
 * @param {{L: object[], av: any[], abs: number[], bl: number, eg: number}} plan
 * @param {Object<string, {x: number, c: number}>} PR points de regroupement
 * @param {string[]} unites (non utilisé, gardé pour la signature d'origine)
 * @param {Function|null} sol altitude du terrain (x, c) ou null
 * @param {(x: number, c: number) => boolean} bois présence de bois
 * @param {number} graine
 * @param {number} [n=24] nombre de tirages
 * @returns {object[][]} sauts complets par tirage
 */
export function tiragesRegroupement(params, plan, PR, unites, sol, bois, graine, n = 24) {
  const tirages = [];
  const alea = creerAleatoire(graine + 99);
  for (let q = 0; q < n; q++) {
    const sauts = affecterParas(simulerLargage(params, graine * 17 + q * 131 + 3, false, sol).J, plan);
    for (const s of sauts) {
      s.arb = bois(s.x, s.c);
      rejoindre(s, PR[s.p.u], params);
      const tirage = alea();
      s.perdu = tirage < plan.bl / 100;
      if (!s.perdu && tirage < (plan.bl + plan.eg) / 100) s.tr += 1800;
    }
    tirages.push(sauts);
  }
  return tirages;
}

/**
 * Nombre moyen de paras regroupés avant t, pour une unité ou toutes (u vide) [fE].
 * Travaille sur la forme compacte des tirages : [[{ id, u, perdu, tr }]].
 * @param {{u: string, perdu: boolean, tr: number}[][]} tirages
 * @param {string} [u]
 * @param {number} t
 * @returns {number}
 */
export const regroupesAvant = (tirages, u, t) =>
  moyenne(tirages.map((tir) => tir.filter((o) => (!u || o.u == u) && !o.perdu && o.tr <= t).length));

/**
 * Médiane sur les tirages de l'instant où une unité atteint le seuil
 * (fraction de son effectif) ; Infinity si jamais atteint [Nc]. Forme compacte.
 * @param {{u: string, perdu: boolean, tr: number}[][]} tirages
 * @param {string} u
 * @param {number} seuil fraction 0..1
 * @param {number} effectif nombre de paras de l'unité
 * @returns {number}
 */
export function tempsPret(tirages, u, seuil, effectif) {
  return mediane(
    tirages.map((tir) => {
      const arrivees = tir
        .filter((o) => o.u == u && !o.perdu)
        .map((o) => o.tr)
        .sort((a, b) => a - b);
      const k = Math.ceil(seuil * effectif) - 1;
      return k < arrivees.length && k >= 0 ? arrivees[k] : Infinity;
    }),
  );
}

/**
 * Nombre de croisements d'itinéraires (poser -> regroupement) entre paras
 * d'unités différentes [qc].
 * @param {object[]} J sauts affectés, avec R
 * @returns {number}
 */
export function croisements(J) {
  const segments = J.map((s) => [s.x, s.c, s.R.x, s.R.c, s.p.u]);
  let n = 0;
  // Produit vectoriel (orientation du point (x3, y3) par rapport au segment)
  const orient = (x1, y1, x2, y2, x3, y3) => (x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1);
  for (let i = 0; i < segments.length; i++)
    for (let j = i + 1; j < segments.length; j++) {
      const a = segments[i];
      const b = segments[j];
      if (
        a[4] != b[4] &&
        orient(a[0], a[1], a[2], a[3], b[0], b[1]) * orient(a[0], a[1], a[2], a[3], b[2], b[3]) < 0 &&
        orient(b[0], b[1], b[2], b[3], a[0], a[1]) * orient(b[0], b[1], b[2], b[3], a[2], a[3]) < 0
      )
        n++;
    }
  return n;
}

/**
 * Position [x, c] d'un para à l'instant t sur sa marche vers son regroupement [fp].
 * @param {{x: number, c: number, tm: number, tr: number, R: {x: number, c: number}}} s
 * @param {number} t
 * @returns {[number, number]}
 */
export const positionEnMarche = (s, t) => {
  if (t < s.tm) return [s.x, s.c];
  const f = Math.min(1, (t - s.tm) / Math.max(1, s.tr - s.tm));
  return [s.x + (s.R.x - s.x) * f, s.c + (s.R.c - s.c) * f];
};

/**
 * Couverture des 8 secteurs de la zone à l'instant t : armes collectives
 * (rôle appui) et autres paras à portée ; e = 2 (couvert), 1 (partiel), 0 [Jc].
 * @param {object[]} J sauts affectés
 * @param {{zL: number, zW: number}} params
 * @param {number} t
 * @param {number} porteeArmes portée des armes collectives (m)
 * @param {number} porteeAutres portée des autres paras (m)
 * @returns {{n: string, x: number, c: number, a: number, i: number, e: number}[]}
 */
export function couverture(J, params, t, porteeArmes, porteeAutres) {
  const demiL = params.zL / 2;
  const demiW = params.zW / 2;
  const secteurs = [
    ["Entrée", -demiL, 0],
    ["Gauche, début", -demiL * 0.67, -demiW],
    ["Gauche, milieu", 0, -demiW],
    ["Gauche, fin", demiL * 0.67, -demiW],
    ["Fin de zone", demiL, 0],
    ["Droite, fin", demiL * 0.67, demiW],
    ["Droite, milieu", 0, demiW],
    ["Droite, début", -demiL * 0.67, demiW],
  ];
  const positions = J.filter((s) => s.tm <= t).map((s) => [...positionEnMarche(s, t), s.p.r == "appui"]);
  return secteurs.map(([n, x, c]) => {
    let armes = 0;
    let autres = 0;
    for (const pos of positions) {
      const d = Math.hypot(pos[0] - x, pos[1] - c);
      if (pos[2] && d <= porteeArmes) armes++;
      else if (d <= porteeAutres) autres++;
    }
    return { n, x, c, a: armes, i: autres, e: armes > 0 && autres >= 3 ? 2 : armes > 0 || autres >= 3 ? 1 : 0 };
  });
}
