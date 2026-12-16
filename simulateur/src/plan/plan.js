// Module de planification : état du plan (etat.plan), onglets, rendu, événements.
// Remplace la fonction eC et l'objet At d'origine. Les calculs (tirages au sol,
// itinéraires, colis) sont faits par le moteur (Worker) : les onglets lisent etat.planCalc.

import { etat, emettre } from "../etat.js";
import { $ } from "../ui/outils.js";
import { recalculer } from "../ui/app.js";
import { COULEURS_UNITES } from "../donnees/unites.js";
import { couleurUnite } from "../calcul/plan/effectif.js";
import { repartirAvions } from "../calcul/plan/repartition.js";
import { unitesTriees } from "../calcul/plan/effectif.js";
import { cleZone } from "../terrain/cadre.js";
import { chargerPlan, sauverPlan } from "./persistance.js";
import { capaciteMax, capaciteType, placerDansSieges } from "./cabines.js";
import { apresRenduOnglet, ongletZone, ongletLargage } from "./onglets/reglagesIntegres.js";
import { onglet as ongletEffectifs } from "./onglets/effectifs.js";
import { onglet as ongletAeronefs } from "./onglets/aeronefs.js";
import { onglet as ongletMeteo } from "./onglets/meteo.js";
import { onglet as ongletOrdre } from "./onglets/ordre.js";
import { onglet as ongletRepartition } from "./onglets/repartition.js";
import { onglet as ongletSol } from "./onglets/sol.js";
import { onglet as ongletObjectif } from "./onglets/objectif.js";
import { onglet as ongletMateriel } from "./onglets/materiel.js";
import { onglet as ongletHoraire } from "./onglets/horaire.js";
import { onglet as ongletEchanges } from "./onglets/echanges.js";
import { heureTenue } from "./onglets/horaire.js";

/**
 * Onglets de planification, dans l'ordre affiché : [id, titre, module()].
 * Le troisième élément est une fonction qui renvoie l'objet onglet du module
 * (évaluation différée : sûre malgré les imports circulaires).
 */
export const ONGLETS = [
  ["eff", "Effectifs", () => ongletEffectifs],
  ["aer", "Aéronefs", () => ongletAeronefs],
  ["ordre", "Ordre de saut", () => ongletOrdre],
  ["avions", "Répartition", () => ongletRepartition],
  ["zone", "Zone", () => ongletZone],
  ["heure", "Horaire", () => ongletHoraire],
  ["meteo", "Météo", () => ongletMeteo],
  ["largage", "Largage", () => ongletLargage],
  ["sol", "Au sol", () => ongletSol],
  ["obj", "Objectif", () => ongletObjectif],
  ["mat", "Matériel", () => ongletMateriel],
  ["exp", "Échanger", () => ongletEchanges],
];

// Objet onglet courant (premier onglet si l'identifiant est inconnu)
const ongletCourant = () => (ONGLETS.find(([id]) => id == etat.onglet) || ONGLETS[0])[2]();

// Un curseur du plan est en cours de manipulation : ne pas redessiner l'onglet [eA]
let curseurEnCours = false;
// Minuterie de fin de manipulation d'un curseur [C.t]
let minuterieCurseur = null;

/* ---------- accès au plan ---------- */

/** Unités de plan.ordre ayant au moins un para engagé [U]. */
export const unitesEngagees = () => {
  const plan = etat.plan;
  return plan.ordre.filter((u) => plan.L.some((p) => p.u == u));
};

/**
 * Nom affiché d'une unité [s, nomU].
 * @param {string} u
 */
export const nomUnite = (u) => etat.nomsUnites[u] || u;

/** Recopie plan.noms dans etat.nomsUnites (les anciens noms ne sont jamais effacés) [noms d'ext]. */
export function appliquerNomsUnites() {
  const noms = etat.plan?.noms || {};
  for (const u in noms) etat.nomsUnites[u] = noms[u];
}

/**
 * Nombre de paras engagés d'une unité, ou de tous si u est vide [I].
 * @param {string} [u]
 */
export const effectifUnite = (u) => etat.plan.L.filter((p) => !u || p.u == u).length;

/**
 * HTML de la pastille de couleur d'une unité [H].
 * @param {string} u
 */
export const pastilleUnite = (u) => `<i class="pu" style="background:${couleurUnite(unitesEngagees(), u)}"></i>`;

/**
 * Couleur d'une section pour Effectifs et cabines : rang dans l'ordre des unités engagées,
 * #6b7778 si la section n'est pas engagée [coulU].
 * @param {string} u
 */
export function couleurSection(u) {
  const plan = etat.plan;
  const k = plan.ordre.filter((x) => plan.L.some((p) => p.u == x)).indexOf(u);
  return k < 0 ? "#6b7778" : COULEURS_UNITES[k % 8];
}

/**
 * Couleur d'un saut selon l'unité de son para [couleur].
 * @param {{p?: {u: string}}} saut
 */
export const couleurPara = (saut) => couleurUnite(unitesEngagees(), saut.p?.u);

/* ---------- petits éléments HTML ---------- */

/**
 * Groupe de boutons data-s lié à une clé du plan [w].
 * @param {string} cle
 * @param {string} titre
 * @param {Object<string, string>} valeurs valeur → libellé
 */
export const segment = (cle, titre, valeurs) =>
  `<div class="f"><span>${titre}</span><div class="sg">${Object.entries(valeurs)
    .map(([v, t]) => `<button data-s="${cle}" data-v="${v}" aria-pressed="${etat.plan[cle] == v}">${t}</button>`)
    .join("")}</div></div>`;

/**
 * Curseur data-r lié à une clé du plan [M].
 * @param {string} cle
 * @param {string} titre
 * @param {number} min
 * @param {number} max
 * @param {number} pas
 * @param {(v: number) => string} format
 */
export const curseur = (cle, titre, min, max, pas, format) =>
  `<div class="f"><label><span class="n"><span>${titre}</span><output>${format(etat.plan[cle])}</output></span><input type="range" data-r="${cle}" min="${min}" max="${max}" step="${pas}" value="${etat.plan[cle]}"></label></div>`;

/**
 * Paragraphe d'alerte [y].
 * @param {string} texte
 * @param {boolean} [ok] alerte positive (classe ok)
 */
export const alerte = (texte, ok) => `<p class="al${ok ? " ok" : ""}">${texte}</p>`;

/* ---------- modifications du plan ---------- */

/** Enregistre le plan sans recalculer [p, At.sauver]. */
export function sauverPlanCourant() {
  sauverPlan(etat.plan);
  emettre("planModifie", {});
}

/** Enregistre le plan, redessine l'onglet puis relance le calcul [K, At.recalc]. */
export function recalculerPlan() {
  sauverPlanCourant();
  rendre();
  recalculer();
}

/** Répartit l'effectif dans les avions, place dans les sièges, nettoie les avions manquants [r]. */
export function repartirAuto() {
  const plan = etat.plan;
  plan.av = repartirAvions(plan.L, plan.nAv, plan.mode, plan.ordre, etat.reglages.portes, capaciteMax() || 116);
  placerDansSieges();
  plan.abs = plan.abs.filter((k) => k < plan.nAv);
  etat.selectionOrdre = null;
}

/** Répartit puis recalcule [At.maj]. */
export function majPlan() {
  repartirAuto();
  recalculerPlan();
}

/**
 * Remplace tout l'effectif (compagnie exemple ou tableau collé), puis répartit et recalcule [b].
 * @param {object[]} L paras
 */
export function remplacerEffectif(L) {
  const plan = etat.plan;
  const n = L.length;
  plan.L = L;
  plan.Lall = L;
  plan.actifs = null;
  plan.ordre = unitesTriees(L);
  // Capacité 116 codée en dur, comme l'original
  plan.nAv = Math.max(Math.ceil(n / 116), Math.min(8, plan.nAv));
  plan.main = {};
  plan.colis.forEach((c) => {
    plan.ordre.includes(c.u) || (c.u = plan.ordre[0]);
    c.av = Math.min(c.av, plan.nAv - 1);
  });
  repartirAuto();
  recalculerPlan();
}

/** Objectif du plan ; recréé (fin de zone + 700 m, gauche - 900 m) s'il manque ou date d'une autre zone [h]. */
export function objectifCourant() {
  const plan = etat.plan;
  const cle = cleZone(etat.reglages, etat.zone);
  if (!plan.obj || plan.obj.z != cle) {
    const r = etat.reglages;
    plan.obj = { x: r.zL / 2 + 700, c: -r.zW / 2 - 900, z: cle };
  }
  return plan.obj;
}

/** Avant un calcul : avions et paras tirés du plan, regroupements imposés oubliés si la zone change, objectif résolu [R + h]. */
export function preparerCalcul() {
  const plan = etat.plan;
  const r = etat.reglages;
  r.avions = plan.av.length;
  r.paras = Math.max(2, ...plan.av.map((a) => a.length));
  const cle = cleZone(r, etat.zone);
  if (plan.cleMain != cle) {
    plan.main = {};
    plan.cleMain = cle;
  }
  objectifCourant();
}

/** Après un calcul : regroupements, itinéraires, objectif et colis dans la scène, puis rendu de l'onglet [F, partie affichage]. */
export function appliquerResultatsPlan() {
  if (!etat.planActif) return;
  const pc = etat.planCalc;
  if (pc) {
    const unites = unitesEngagees();
    etat.scene?.afficherPlan(
      pc.PR,
      pc.arrivees,
      objectifCourant(),
      unites,
      (u) => couleurUnite(unitesEngagees(), u),
      nomUnite,
      pc.colis,
    );
  }
  rendre();
}

/**
 * Active ou désactive la planification [At.set].
 * @param {boolean} b
 */
export function activerPlan(b) {
  etat.planActif = b;
  etat.selectionOrdre = null;
  if (!b) etat.scene?.afficherPlan(null);
}

/* ---------- valeurs dérivées ---------- */

/** Heure H (feu vert du premier avion), ou null si une unité n'atteint pas l'objectif [At.H]. */
export function heureH() {
  const arrivees = etat.planCalc?.arrivees;
  if (!arrivees) return null;
  const tenu = heureTenue();
  const dernier = Math.max(
    ...unitesEngagees()
      .filter((u) => arrivees[u])
      .map((u) => arrivees[u].arr),
  );
  return isFinite(dernier) && !isNaN(tenu) ? new Date(tenu - (dernier + etat.plan.asl * 60) * 1e3) : null;
}

/** [latitude, longitude] de la zone réelle, ou région de Toulouse [l, At.coord]. */
export const coordonnees = () => (etat.zone ? [etat.zone.la, etat.zone.lo] : [43.6, 1.44]);

/** Paras par avion et par passage acceptés par la ZMT [At.maxN]. */
export const capaciteZone = () => etat.res?.maxN;

/** Vrai si une zone réelle est affichée [At.zoneReelle]. */
export const zoneReelle = () => !!etat.zone;

/* ---------- rendu ---------- */

/** Redessine l'onglet courant dans #pc (sauf curseur en cours ou zone de texte active) [L, At.rendre]. */
export function rendre() {
  if (!etat.planActif) return;
  const pp = $("#pp");
  const pc = $("#pc");
  if (!pp || !pc) return;
  const actif = document.activeElement;
  document.querySelectorAll("#pt button").forEach((b) => b.setAttribute("aria-selected", b.dataset.t == etat.onglet));
  if (
    pc.contains(actif) &&
    ((actif.type == "range" && pc.dataset.t == etat.onglet && curseurEnCours) || actif.tagName == "TEXTAREA")
  )
    return;
  appliquerNomsUnites();
  const cleCurseur = actif?.dataset?.r;
  const defilement = pp.scrollTop;
  const o = ongletCourant();
  pc.innerHTML = o.besoinCalcul && !etat.planCalc ? '<p class="h">Calcul en cours…</p>' : o.rendu();
  pc.dataset.t = etat.onglet;
  pp.scrollTop = defilement;
  if (cleCurseur) pc.querySelector(`[data-r=${cleCurseur}]`)?.focus({ preventScroll: true });
  o.apresRendu?.();
  dessiner();
  apresRenduOnglet(etat.onglet);
}

/** Dessine les canevas de l'onglet courant [W, At.dessin]. */
export function dessiner() {
  if (!etat.planActif) return;
  const o = ongletCourant();
  if (o.besoinCalcul && !etat.planCalc) return;
  o.dessiner?.();
}

/* ---------- initialisation et événements ---------- */

// Vrai si l'événement vient des réglages intégrés (#g, gérés par ui/reglages.js)
const depuisReglages = (cible) => !!$("#g")?.contains(cible);

/** Charge le plan, crée la barre d'onglets dans #pp et branche les événements délégués [eC]. */
export function initialiserPlan() {
  etat.plan = chargerPlan();
  const pp = $("#pp");
  pp.innerHTML = `<div id="pt" role="tablist">${ONGLETS.map(([id, titre]) => `<button role="tab" data-t="${id}">${titre}</button>`).join("")}</div><div id="pc"></div>`;

  // Curseurs du plan (data-r), sinon saisie propre à l'onglet
  pp.addEventListener("input", (evt) => {
    const cible = evt.target;
    if (depuisReglages(cible)) return;
    const cle = cible.dataset.r;
    if (!cle) {
      ongletCourant().saisie?.(cible);
      return;
    }
    const plan = etat.plan;
    plan[cle] = +cible.value;
    curseurEnCours = true;
    const sortie = cible.closest(".f")?.querySelector("output");
    clearTimeout(minuterieCurseur);
    minuterieCurseur = setTimeout(() => {
      curseurEnCours = false;
      sauverPlanCourant();
      recalculer();
    }, 140);
    if (sortie)
      sortie.textContent = !["seuil", "bl", "eg"].includes(cle)
        ? sortie.textContent.replace(/\d+/, plan[cle])
        : plan[cle] + " %";
  });

  pp.addEventListener("change", (evt) => {
    if (depuisReglages(evt.target)) return;
    ongletCourant().changement?.(evt.target);
  });

  pp.addEventListener("keydown", (evt) => {
    if (depuisReglages(evt.target)) return;
    ongletCourant().touche?.(evt);
  });

  pp.addEventListener("click", (evt) => {
    const bouton = evt.target.closest("button");
    if (!bouton || depuisReglages(bouton)) return;
    const d = bouton.dataset;
    if (d.t) {
      // Changement d'onglet
      etat.onglet = d.t;
      etat.selectionOrdre = null;
      pp.scrollTop = 0;
      rendre();
    } else if (d.s) {
      // Segment lié à une clé du plan
      const plan = etat.plan;
      plan[d.s] = isNaN(d.v) ? d.v : +d.v;
      if (d.s == "cote") plan.main = {};
      else {
        const cap = capaciteType() || 116;
        if (plan.nAv * cap < plan.L.length) plan.nAv = Math.ceil(plan.L.length / cap);
        repartirAuto();
        plan.colis.forEach((c) => (c.av = Math.min(c.av, plan.nAv - 1)));
      }
      recalculerPlan();
    } else ongletCourant().clic?.(bouton, evt);
  });
}
