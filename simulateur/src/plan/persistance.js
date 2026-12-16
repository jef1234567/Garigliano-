// Persistance dans localStorage : réglages, plan de saut, et clés partagées.
// Les clés sont celles de l'original, pour retrouver les plans et réglages existants.

import { etat, REGLAGES_BASE } from "../etat.js";
import { compagnieExemple } from "../donnees/unites.js";
import { unitesTriees } from "../calcul/plan/effectif.js";
import { repartirAvions } from "../calcul/plan/repartition.js";
import { COLIS_DEFAUT } from "../calcul/plan/materiel.js";

/** Clé du plan de saut [tC]. */
export const CLE_PLAN = "largage-a400m-plan";
/** Clé des réglages [Hp]. */
export const CLE_REGLAGES = "largage-a400m-2";
/** Clé de la bibliothèque de modèles (et CLE_MODELES + "-sup" pour les modèles supprimés) [LK]. */
export const CLE_MODELES = "largage-a400m-modeles";
/** Clé de la dernière prévision météo [MK]. */
export const CLE_METEO = "largage-a400m-meteo";

/**
 * Lit une clé localStorage en JSON.
 * @param {string} cle
 * @param {*} defaut valeur si la clé est absente ou illisible
 */
export function lireJSON(cle, defaut) {
  try {
    const v = JSON.parse(localStorage.getItem(cle) || "null");
    return v ?? defaut;
  } catch {
    return defaut;
  }
}

/**
 * Écrit une clé localStorage en JSON (erreurs ignorées).
 * @param {string} cle
 * @param {*} valeur
 */
export function ecrireJSON(cle, valeur) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
  } catch {}
}

/**
 * Réglages enregistrés fusionnés sur REGLAGES_BASE ; une zone « libre » est ramenée à « ecole ».
 * @returns {object}
 */
export function chargerReglages() {
  try {
    const e = JSON.parse(localStorage.getItem(CLE_REGLAGES) || "null");
    if (e) return { ...REGLAGES_BASE, ...e, ...(e.zone == "libre" ? { zone: "ecole" } : {}) };
  } catch {}
  return { ...REGLAGES_BASE };
}

/** Enregistre les réglages ; si le plan est actif, avec le nombre d'avions et de paras hors plan [fin de Xt]. */
export function sauverReglages() {
  const r = etat.reglages;
  const horsPlan = etat.planActif && etat.reglagesHorsPlan;
  try {
    localStorage.setItem(
      CLE_REGLAGES,
      JSON.stringify(horsPlan ? { ...r, avions: horsPlan[0], paras: horsPlan[1] } : r),
    );
  } catch {}
}

/**
 * Plan par défaut : compagnie exemple, 2 avions croisés, colis, seuils et durées [A].
 * @returns {object}
 */
export function planDefaut() {
  const L = compagnieExemple();
  const ordre = unitesTriees(L);
  return {
    L,
    Lall: L,
    actifs: null,
    nAv: 2,
    mode: "equilibre",
    ordre,
    av: repartirAvions(L, 2, "equilibre", ordre, 2),
    abs: [],
    cote: "gauche",
    main: {},
    bl: 2,
    eg: 3,
    colis: COLIS_DEFAUT.map((c) => ({ ...c })),
    obj: null,
    T: 15,
    pa: 400,
    pi: 200,
    seuil: 80,
    tenu: null,
    vol: 45,
    emb: 60,
    asl: 30,
  };
}

/**
 * Plan enregistré (s'il a un effectif et des avions) fusionné sur le plan par défaut,
 * sinon le plan par défaut.
 * @returns {object}
 */
export function chargerPlan() {
  let plan = null;
  try {
    const m = JSON.parse(localStorage.getItem(CLE_PLAN) || "null");
    if (m?.L?.length && m.av) plan = { ...planDefaut(), ...m, Lall: m.Lall || m.L };
  } catch {}
  return plan ?? planDefaut();
}

/**
 * Enregistre un plan (erreurs ignorées) [p].
 * @param {object} plan
 */
export function sauverPlan(plan) {
  try {
    localStorage.setItem(CLE_PLAN, JSON.stringify(plan));
  } catch {}
}

/**
 * Lit un fichier plan_de_saut.json : au plus 8 avions, 116 paras par avion, 928 paras.
 * Lève une exception si le fichier n'est pas un plan de cet outil.
 * @param {string} texte
 * @returns {object} nouveau plan
 */
export function lirePlanFichier(texte) {
  const T = JSON.parse(texte);
  const pl = T.pl;
  const ids = new Set(pl.L.map((p) => p.id));
  if (
    T.type != "plan-a400m" ||
    !Array.isArray(pl.av) ||
    !pl.av.length ||
    pl.av.length > 8 ||
    !pl.av.every((a) => a.length <= 116 && a.every((id) => ids.has(id))) ||
    pl.L.length > 928
  )
    throw new Error("Plan illisible");
  return {
    ...planDefaut(),
    ...pl,
    Lall: pl.Lall || pl.L,
    actifs: pl.actifs || null,
    ordre: pl.ordre.filter((u) => pl.L.some((p) => p.u == u)),
  };
}
