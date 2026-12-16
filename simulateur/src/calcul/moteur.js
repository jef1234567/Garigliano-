// Moteur de calcul : point d'entrée pur et synchrone, appelé par le Web Worker
// (ou directement en repli). Reprend l'enchaînement Xt d'origine et la partie
// calculatoire du module de planification (avant, crochet, apres).

import { calculerBilan } from "./bilan.js";
import { affecterParas } from "./plan/repartition.js";
import { pointsRegroupement, rejoindre, tiragesRegroupement, tempsPret } from "./plan/sol.js";
import { carteItineraires } from "./plan/objectif.js";
import { recupererColis } from "./plan/materiel.js";
import { interfaceTerrain } from "../terrain/echantillon.js";
import { cleZone } from "../terrain/cadre.js";

// Cache des itinéraires vers l'objectif [a et G de eC] : mémo pur et déterministe.
let cleItineraires = "";
let itineraires = null;

/**
 * Copie des réglages avec le nombre d'avions et de paras imposés par le plan (R d'origine).
 * @param {object} params réglages
 * @param {object} plan état du plan (av : ids par avion)
 * @returns {object} nouvel objet de réglages
 */
export function appliquerAvant(params, plan) {
  return {
    ...params,
    avions: plan.av.length,
    paras: Math.max(2, ...plan.av.map((a) => a.length)),
  };
}

/**
 * Calcul complet, pur et synchrone.
 * @param {{params: object, graine: number, zone: object|null, plan: object|null, tirages?: number}} entree
 * @returns {{res: object, planCalc: null | {PR: object, arrivees: object, colis: object[], tirages: object[][]}}}
 */
export function calculer(entree) {
  const { params, graine, zone = null, plan = null, tirages = 24 } = entree;
  const P = plan ? appliquerAvant(params, plan) : { ...params };
  const T = interfaceTerrain(P, zone);
  // Altitude de référence posée avant le bilan, comme Xt (BA.alt = JB.ref).
  P.alt = T.ref;
  const sol = T.z ? T.ter : null;
  // Unités engagées, dans l'ordre du plan [U].
  const unites = plan ? plan.ordre.filter((u) => plan.L.some((p) => p.u == u)) : [];

  // Crochet du bilan [j] : affectation des paras et points de regroupement.
  let PR = {};
  const crochet = plan
    ? (J) => {
        J = affecterParas(J, plan);
        PR = pointsRegroupement(J, plan, P, unites);
        for (const s of J) rejoindre(s, PR[s.p.u], P);
        return J;
      }
    : null;

  const res = calculerBilan(P, graine, sol, T.bois, crochet);
  if (!plan) return { res, planCalc: null };

  // Partie calculatoire de « apres » [F].
  const tir = res.N ? tiragesRegroupement(P, plan, PR, unites, sol, T.bois, graine, tirages) : [];
  const tirCompacts = tir.map((sauts) => sauts.map((s) => ({ id: s.p.id, u: s.p.u, perdu: s.perdu, tr: s.tr })));

  // Objectif normalement déjà résolu par l'interface (objectifCourant) ; repli identique à h().
  const obj = plan.obj || { x: P.zL / 2 + 700, c: -P.zW / 2 - 900, z: cleZone(P, zone) };
  const cle = [obj.x, obj.c, cleZone(P, zone), P.axe, P.zL, P.zW, P.marche, P.nuit, P.cE, P.cN].join();
  if (cle != cleItineraires || !itineraires) {
    itineraires = carteItineraires(
      obj,
      T.ter,
      T.bois,
      (x, c) => {
        if (!T.F) return true;
        const [E, N] = T.F.en(x, c);
        return Math.abs(E) < 2450 && Math.abs(N) < 2450;
      },
      P.marche,
      P.nuit,
    );
    cleItineraires = cle;
  }

  const effectif = (u) => plan.L.filter((p) => p.u == u).length;
  const arrivees = {};
  for (const u of unites)
    if (PR[u]) {
      const r = itineraires(PR[u].x, PR[u].c),
        pret = tempsPret(tirCompacts, u, plan.seuil / 100, effectif(u));
      arrivees[u] = { ...(r || { t: Infinity, d: 0, mont: 0, L: [] }), pret, arr: pret + (r ? r.t : Infinity) };
    }

  const colis = recupererColis(res.J, plan, P, res.V, PR);
  return { res, planCalc: { PR, arrivees, colis, tirages: tirCompacts } };
}
