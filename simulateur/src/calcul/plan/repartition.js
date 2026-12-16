// Répartition des paras dans les avions et indicateurs associés.
// Module pur (utilisable dans le Web Worker).

import { ROLES_CLES } from "../../donnees/unites.js";
import { groupesSautant } from "./effectif.js";

/**
 * Ordre de saut dans un avion : binômes ensemble, chef titulaire (s == 1)
 * au milieu de son unité, unités dans l'ordre donné [Jp].
 * @param {object[]} paras paras de l'avion
 * @param {string[]} unites ordre des unités
 * @param {number} portes nombre de portes (non utilisé, gardé pour la signature d'origine)
 * @returns {number[]} identifiants dans l'ordre de saut
 */
export function ordonnerAvion(paras, unites, portes) {
  const ordre = [];
  for (const u of unites) {
    const groupes = groupesSautant(paras.filter((p) => p.u == u));
    const binomes = groupes.filter((g) => g.length > 1);
    const seuls = groupes.filter((g) => g.length == 1).map((g) => g[0]);
    const paires = [];
    // Binômes découpés par paires ; un reste impair rejoint les isolés
    for (const g of binomes)
      for (let k = 0; k < g.length; k += 2) g[k + 1] ? paires.push([g[k], g[k + 1]]) : seuls.push(g[k]);
    // Comparateur d'origine (jamais 0) conservé tel quel
    seuls.sort((a, b) => (a.g > b.g ? 1 : -1));
    const isole = seuls.length % 2 ? seuls.pop() : null;
    for (let k = 0; k < seuls.length; k += 2) paires.push([seuls[k], seuls[k + 1]]);
    paires.sort((a, b) => (a[0].g < b[0].g ? -1 : a[0].g > b[0].g ? 1 : 0));
    // Chef titulaire au milieu de son unité
    const iChef = paires.findIndex((paire) => paire.some((p) => p.r == "chef" && p.s == 1));
    if (iChef >= 0) {
      const [paire] = paires.splice(iChef, 1);
      paires.splice(paires.length >> 1, 0, paire);
    }
    // Para isolé : en tête si l'ordre est impair, sinon seul en fin d'unité
    if (isole) ordre.length % 2 ? ordre.push(isole) : paires.push([isole]);
    for (const paire of paires) ordre.push(...paire);
  }
  return ordre.map((p) => p.id);
}

/**
 * Répartit l'effectif dans nAv avions puis ordonne chaque avion [JU].
 * @param {object[]} L paras
 * @param {number} nAv nombre d'avions
 * @param {string} mode "bloc" (unités à la suite) ou autre (équilibré)
 * @param {string[]} ordre ordre des unités
 * @param {number} portes nombre de portes
 * @param {number} [cap=116] capacité d'un avion
 * @returns {number[][]} identifiants par avion
 */
export function repartirAvions(L, nAv, mode, ordre, portes, cap = 116) {
  const avions = Array.from({ length: nAv }, () => []);
  if (mode == "bloc") {
    const groupes = [];
    for (const u of ordre) groupes.push(...groupesSautant(L.filter((p) => p.u == u)));
    const plein = Math.min(cap, Math.ceil(L.length / nAv));
    let k = 0;
    for (const g of groupes) {
      while (k < nAv - 1 && avions[k].length + g.length > plein) k++;
      avions[k].push(...g);
    }
  } else
    for (const u of ordre) {
      const groupes = groupesSautant(L.filter((p) => p.u == u));
      // Priorité : groupes avec un chef, puis avec un rôle clé, puis les autres
      const poids = (g) => (g.some((p) => p.r == "chef") ? 3 : g.some((p) => p.r != "para") ? 2 : 1);
      groupes.sort((a, b) => poids(b) - poids(a));
      for (const g of groupes) {
        let meilleur = 0;
        let coutMin = 1e9;
        for (let k = 0; k < nAv; k++) {
          if (avions[k].length + g.length > cap) continue;
          let cout = avions[k].filter((p) => p.u == u).length * 2 + avions[k].length * 0.6;
          for (const p of g)
            if (p.r != "para")
              cout +=
                avions[k].filter((q) => q.r == p.r && q.u == u).length * 9 +
                avions[k].filter((q) => q.r == p.r).length * 2.5;
          if (cout < coutMin) {
            coutMin = cout;
            meilleur = k;
          }
        }
        avions[meilleur].push(...g);
      }
    }
  return avions.map((av) => ordonnerAvion(av, ordre, portes));
}

/**
 * Index id -> [avion, place] d'une répartition (places vides ignorées) [JE].
 * @param {Array<Array<number|null>>} av
 * @returns {Map<number, [number, number]>}
 */
export const indexPlaces = (av) => {
  const index = new Map();
  av.forEach((liste, k) => liste.forEach((id, i) => id && index.set(id, [k, i])));
  return index;
};

/**
 * Associe à chaque saut simulé le para du plan (champ p), en sautant les
 * avions manquants ; renvoie les seuls sauts affectés [fU].
 * @param {object[]} J sauts (k = avion, i = place) ; mutés (champ p)
 * @param {{L: object[], av: Array<Array<number|null>>, abs: number[]}} plan
 * @returns {object[]}
 */
export function affecterParas(J, plan) {
  const parId = new Map(plan.L.map((p) => [p.id, p]));
  const affectes = [];
  for (const s of J) {
    const id = plan.av[s.k]?.[s.i];
    if (id && !plan.abs.includes(s.k)) {
      s.p = parId.get(id);
      if (s.p) affectes.push(s);
    }
  }
  return affectes;
}

/**
 * Pour chaque rôle clé : nombre par avion, total et plus forte part [Yc].
 * @param {{L: object[], av: Array<Array<number|null>>}} plan
 * @returns {{r: string, c: number[], tot: number, max: number}[]}
 */
export function partsParRole(plan) {
  const nAv = plan.av.length;
  const parts = [];
  for (const r in ROLES_CLES) {
    const paras = plan.L.filter((p) => p.r == r);
    const index = indexPlaces(plan.av);
    const c = Array(nAv).fill(0);
    let horsAvion = 0; // compté mais non utilisé, comme l'original
    for (const p of paras) {
      const place = index.get(p.id);
      place ? c[place[0]]++ : horsAvion++;
    }
    parts.push({ r, c, tot: paras.length, max: paras.length ? Math.max(...c) / paras.length : 0 });
  }
  return parts;
}

/**
 * Pour chaque unité : titulaire du commandement, présent, relève ou personne [ZU].
 * @param {{L: object[]}} plan
 * @param {{p: object}[]} sauts sauts affectés (présents au sol)
 * @param {string[]} unites
 * @returns {{u: string, titulaire: object, present: boolean, releve: object|null, vide: boolean}[]}
 */
export function commandement(plan, sauts, unites) {
  const presents = new Set(sauts.map((s) => s.p.id));
  return unites.map((u) => {
    const chaine = plan.L.filter((p) => p.u == u && p.s > 0).sort((a, b) => a.s - b.s);
    const k = chaine.findIndex((p) => presents.has(p.id));
    return { u, titulaire: chaine[0], present: k == 0, releve: k > 0 ? chaine[k] : null, vide: k < 0 };
  });
}

/**
 * Écarts au poser entre le premier membre d'un binôme et chacun des autres,
 * triés par écart décroissant [Vc].
 * @param {object[]} J sauts affectés
 * @returns {{a: object, b: object, d: number}[]}
 */
export function ecartsBinomes(J) {
  const binomes = {};
  for (const s of J) if (s.p.b) (binomes[s.p.u + "|" + s.p.b] ??= []).push(s);
  const ecarts = [];
  for (const cle in binomes) {
    const membres = binomes[cle];
    for (let k = 1; k < membres.length; k++)
      ecarts.push({
        a: membres[0],
        b: membres[k],
        d: Math.hypot(membres[0].x - membres[k].x, membres[0].c - membres[k].c),
      });
  }
  return ecarts.sort((a, b) => b.d - a.d);
}
