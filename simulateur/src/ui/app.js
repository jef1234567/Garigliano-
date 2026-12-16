// Orchestrateur de l'interface : recalcul (demande au Web Worker puis application du
// résultat), zones, jour et nuit, panneaux, phases Préparer / Jouer, placements sur le
// terrain. Remplace l'enchaînement Xt d'origine et les fonctions globales qui l'entourent.

import { etat, emettre, ecouter, T_DEBUT, REGLAGES_BASE } from "../etat.js";
import { $, dateCourte, nombre } from "./outils.js";
import { demanderCalcul } from "../calcul/client.js";
import { profilVent } from "../calcul/vent.js";
import { hauteurSoleil } from "../calcul/ephemerides.js";
import { interfaceTerrain, zonePourCalcul } from "../terrain/echantillon.js";
import { versLocal } from "../terrain/cadre.js";
import { ZONES } from "../terrain/zones.js";
import { preparerZone } from "../terrain/chargement.js";
import { sauverReglages } from "../plan/persistance.js";
import {
  activerPlan,
  appliquerResultatsPlan,
  coordonnees,
  couleurPara,
  dessiner,
  heureH,
  preparerCalcul,
  rendre,
} from "../plan/plan.js";
import { dessinerParking, typeAvion } from "../plan/cabines.js";
import { AERONEFS, MAX_AVIONS } from "../donnees/aeronefs.js";
import { choisirCamera, majBoutonsCamera } from "../scene/cameras.js";
import { synchroniserReglages } from "./reglages.js";
import { afficherBilan, dessinerMontee, dessinerPosers } from "./bilan.js";
import { afficherMarqueurs, definirLecture, friseDepuisTemps, tempsDepuisFrise } from "./chronologie.js";

/* ---------- recalcul ---------- */

// Numéro du dernier appel de recalculer() : seul le dernier met fin à l'indicateur
let dernierCalcul = 0;

/**
 * Relance le calcul (enchaînement Xt d'origine) : prépare le plan et le terrain, envoie
 * l'entrée au fil de calcul, puis applique le résultat (rapide puis complet si le plan
 * est actif). La préparation est synchrone ; l'application arrive plus tard.
 * @param {{reinit?: boolean}} [options] reinit : remet la lecture au début (argument e de Xt)
 * @returns {Promise<void>}
 */
export function recalculer(options = {}) {
  const reinit = options.reinit;
  const fraction = etat.tSol === undefined || etat.t < etat.tSol ? null : friseDepuisTemps(etat.t);
  const avecPlan = etat.planActif;
  if (avecPlan) {
    etat.reglagesHorsPlan ??= [etat.reglages.avions, etat.reglages.paras];
    preparerCalcul();
  }
  etat.terrain = interfaceTerrain(etat.reglages, etat.zone);
  etat.reglages.alt = etat.terrain.ref;
  const entree = {
    params: { ...etat.reglages },
    graine: etat.graine,
    zone: zonePourCalcul(etat.zone),
    plan: avecPlan ? structuredClone(etat.plan) : null,
    tirages: 24,
  };
  const numero = ++dernierCalcul;
  etat.calculEnCours = true;
  emettre("calcul", { enCours: true });

  let premiere = true;
  // Suite de Xt : résultat, temps, scène, frise, bilan, réglages, plan, caméras
  const appliquer = (sortie, partiel) => {
    const res = sortie.res;
    etat.res = res;
    etat.planCalc = sortie.planCalc;
    etat.ventAnim = profilVent(etat.reglages);
    etat.tSol = res.tLand + 6;
    etat.tFin = res.t100 + 20;
    const remiseAZero = premiere && !!reinit;
    if (remiseAZero) {
      etat.t = T_DEBUT;
      etat.camAuto = true;
      etat.camMode = null;
      etat.paraSuivi = 0;
    } else if (premiere || !reinit) {
      etat.t = fraction !== null ? tempsDepuisFrise(Math.min(1, fraction)) : Math.min(etat.t, etat.tSol);
    }
    premiere = false;
    etat.paraSuivi %= res.N;
    if (remiseAZero) definirLecture(true);
    const scene = etat.scene;
    if (scene) {
      const R = etat.reglages,
        zone = etat.zone;
      const cle = [R.zL, R.zW, R.zone, zone?.la, zone?.lo, ...(zone ? [R.axe, R.cE, R.cN] : [])].join();
      if (cle != etat.cleScene) {
        scene.reconstruire();
        etat.cleScene = cle;
      }
      scene.majDonnees(avecPlan ? couleurPara : null);
    }
    afficherMarqueurs();
    afficherBilan();
    synchroniserReglages();
    if (avecPlan) appliquerResultatsPlan();
    majBoutonsCamera();
    sauverReglages();
    emettre("resultats", { partiel });
  };

  return demanderCalcul(entree, { progressif: avecPlan, surPartiel: (s) => appliquer(s, true) })
    .then(
      (s) => appliquer(s, false),
      (e) => {
        if (e?.perime) return;
        console.error(e);
        afficherMessage("Erreur de calcul");
      },
    )
    .finally(() => {
      if (numero != dernierCalcul) return;
      etat.calculEnCours = false;
      emettre("calcul", { enCours: false });
    });
}

/* ---------- jour et nuit ---------- */

/**
 * Saut de jour ou de nuit : réglages, scène, puis recalcul [setNuit].
 * @param {boolean} b
 */
export function definirNuit(b) {
  if (b == etat.nuit) return;
  etat.nuit = b;
  etat.reglages.nuit = b;
  etat.scene?.nuit(b);
  synchroniserReglages();
  recalculer();
  emettre("nuit", { nuit: b });
}

// Bascules automatiques de suite, pour éviter un va-et-vient sans fin [flips]
let basculesNuit = 0;

/**
 * Phrase « Heure H prévue … saut de jour/nuit » pour #jn ; null tant que le plan n'est pas calculé [lumiere].
 * @returns {string|null}
 */
export function texteLumiere() {
  if (!etat.planCalc) return null;
  const H = heureH();
  if (!H) return "Jour ou nuit : impossible de caler l'heure H.";
  const [la, lo] = coordonnees(),
    hauteur = hauteurSoleil(+H, la, lo);
  return `Heure H prévue : ${dateCourte(H)}. Soleil à ${nombre(hauteur)}°, donc saut ${etat.nuit ? "de nuit" : "de jour"} (onglet Horaire pour changer l'heure).`;
}

/** Déduit la nuit de l'heure H (soleil sous -6°) et l'applique ; trois bascules de suite au plus [syncNuit]. */
export function synchroniserNuit() {
  const H = heureH();
  if (!H) return;
  const [la, lo] = coordonnees(),
    nuit = hauteurSoleil(+H, la, lo) < -6;
  if (nuit === etat.nuit) {
    basculesNuit = 0;
    return;
  }
  if (basculesNuit > 2) return;
  basculesNuit++;
  definirNuit(nuit);
}

/* ---------- panneaux et messages ---------- */

/**
 * Panneau visible sur mobile : "v" (vue 3D), "g" (réglages), "d" (bilan) ou "p" (plan) [mi].
 * @param {string} id
 */
export function afficherPanneau(id) {
  for (const p of "gd") $("#" + p).classList.toggle("on", p == id);
  $("#pp").classList.toggle("on", id == "p");
  document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.t == id));
  if (id == "d") {
    dessinerPosers();
    dessinerMontee();
  }
  if (id == "p") rendre();
}

/**
 * Message dans #msg ; vide ou absent pour l'effacer [Rt].
 * @param {string} [texte]
 */
export const afficherMessage = (texte) => ($("#msg").innerHTML = texte ? `<span>${texte}</span>` : "");

/* ---------- zones ---------- */

/**
 * Change de zone selon reglages.zone (école, libre, Ger-Azet, Wright), puis recalcule [SU].
 * @param {true|"garde"} [mode] true : garder les dimensions de la ZMT ; "garde" : ne pas
 *   recentrer la zone ni remettre la lecture au début
 * @returns {Promise<void>}
 */
export async function changerZone(mode) {
  const cible = etat.reglages.zone;
  if (cible == "ecole") {
    etat.zone = null;
    const R = etat.reglages;
    if (!mode) {
      R.zL = REGLAGES_BASE.zL;
      R.zW = REGLAGES_BASE.zW;
      R.axe = REGLAGES_BASE.axe;
    }
    R.cE = R.cN = 0;
  } else if (cible == "libre") {
    etat.zone = etat.zoneLibre;
    if (!etat.zone) {
      synchroniserReglages();
      return;
    }
    await preparerZone(etat.zone);
  } else {
    const zone = ZONES[cible];
    afficherMessage("Chargement de la zone…");
    try {
      await preparerZone(zone);
    } catch {
      afficherMessage("Photo de la zone illisible sur ce navigateur");
      return;
    }
    afficherMessage("");
    if (etat.reglages.zone != cible) return;
    etat.zone = zone;
    if (mode !== "garde") {
      const R = etat.reglages,
        [E, N] = versLocal(zone, ...zone.c);
      R.cE = Math.round(E);
      R.cN = Math.round(N);
      R.zL = zone.L;
      R.zW = zone.W;
      R.axe = zone.axe;
    }
  }
  etat.reglages.prLibre = false;
  recalculer({ reinit: mode !== "garde" });
  emettre("zone", { zone: etat.zone });
}

/* ---------- planification et phases ---------- */

/** Active ou désactive la planification (classes, #pp, #tp, avions et paras hors plan restaurés), puis recalcule [Bpl]. */
export function basculerPlan() {
  const actif = !etat.planActif;
  activerPlan(actif);
  $("#app").classList.toggle("plan", actif);
  $("#pp").hidden = !actif;
  $("#tp").hidden = !actif;
  if (!actif && etat.reglagesHorsPlan) {
    [etat.reglages.avions, etat.reglages.paras] = etat.reglagesHorsPlan;
    etat.reglagesHorsPlan = null;
  }
  etat.paraSuivi = 0;
  recalculer();
  if (etat.mobile || innerWidth <= 900) afficherPanneau(actif ? "p" : "v");
  if (actif && etat.camAuto == false && etat.camMode == "yeux") choisirCamera("zone", false);
}

// Affichage mobile ou tactile, relu à chaque appel [mob]
const estMobileLarge = () => innerWidth <= 900 || matchMedia("(pointer:coarse)").matches;

/**
 * Phase « Préparer » (animation figée, parking des cabines) ou « Jouer le plan » (3D, maquettes) [phase].
 * @param {boolean} jouer
 * @param {boolean} [garde] ne pas remettre la lecture au début
 */
export function changerPhase(jouer, garde = false) {
  $("#app").classList.toggle("jeu", jouer);
  $("#bprep").setAttribute("aria-pressed", !jouer);
  $("#bjeu").setAttribute("aria-pressed", jouer);
  etat.figee = !jouer;
  etat.phase = jouer ? "jouer" : "preparer";
  if (jouer) {
    // Maquettes C-130 / C-160 construites seulement pour jouer le plan
    etat.scene?.appliquerMaquettes(Array.from({ length: MAX_AVIONS }, (_, k) => AERONEFS[typeAvion(k)].m3d ?? null));
    if (!garde) {
      etat.t = T_DEBUT;
      definirLecture(true);
    }
    afficherPanneau("v");
  } else {
    afficherPanneau(estMobileLarge() ? "p" : "v");
    dessinerParking();
  }
  emettre("phase", { phase: etat.phase });
}

/* ---------- placements sur le terrain ---------- */

// Début de la vue 3D temporaire et surveillance du placement [t3d, vue3d.iv]
let debutVue3D = 0;
let surveillance = null;

/** Affiche la 3D le temps d'un placement sur le terrain (au moins 600 ms), puis revient au plan [vue3d]. */
export function vueTemporaire3D() {
  $("#app").classList.add("vue3d");
  etat.figee = false;
  debutVue3D = Date.now();
  clearInterval(surveillance);
  surveillance = setInterval(() => {
    if (Date.now() - debutVue3D < 600 || (etat.scene && etat.placement)) return;
    clearInterval(surveillance);
    $("#app").classList.remove("vue3d");
    if (!$("#app").classList.contains("jeu")) etat.figee = true;
  }, 300);
}

/**
 * Attend une touche sur le terrain : caméra « zone », vue 3D, message [e.placer, #zpl, #place].
 * @param {{mode: "rappel", rappel: (x: number, c: number) => void}|{mode: "zone"}|{mode: "regroupement"}} placement
 * @param {string} message consigne affichée
 */
export function demanderPlacement(placement, message) {
  if (!etat.scene) {
    if (placement.mode == "rappel") afficherMessage("Cette action demande l'affichage 3D.");
    return;
  }
  etat.placement = placement;
  etat.camAuto = false;
  choisirCamera("zone", true);
  afficherPanneau("v");
  afficherMessage(message);
}

// Applique une touche du terrain selon le placement en attente (bornes d'origine)
function toucheTerrain({ x, c }) {
  const p = etat.placement;
  if (!p) return;
  const R = etat.reglages;
  if (p.mode == "rappel") {
    etat.placement = null;
    afficherMessage("");
    if (Math.abs(x) < 2500 && Math.abs(c) < 2500) {
      p.rappel(Math.round(x), Math.round(c));
      if (etat.mobile) afficherPanneau("p");
    }
    return;
  }
  if (p.mode == "zone") {
    if (!etat.terrain?.F) return;
    const [E, N] = etat.terrain.F.en(x, c);
    etat.placement = null;
    afficherMessage("");
    if (Math.abs(E) < 1900 && Math.abs(N) < 1900) {
      R.cE = Math.round(E);
      R.cN = Math.round(N);
      R.prLibre = false;
      synchroniserReglages();
      recalculer();
    }
    return;
  }
  if (Math.abs(x) < 5500 && Math.abs(c) < 5500) {
    R.prLibre = true;
    R.prX = Math.round(x);
    R.prC = Math.round(c);
    etat.placement = null;
    afficherMessage("");
    synchroniserReglages();
    recalculer();
  }
}

/**
 * Vit le saut du para i : caméra « yeux », 6 s avant sa sortie, lecture [e.yeux].
 * @param {number} i indice du saut dans etat.res.J
 */
export function vivreSaut(i) {
  etat.paraSuivi = i;
  etat.t = etat.res.J[i].te - 6;
  etat.camAuto = false;
  choisirCamera("yeux", false);
  definirLecture(true);
  afficherPanneau("v");
}

/* ---------- écouteurs ---------- */

/**
 * Branche les écouteurs de l'interface : onglets mobiles, phases, touche du terrain,
 * indicateur « Calcul en cours », redimensionnement, clics de placement (phase de capture).
 */
export function brancherInterface() {
  $("#tabs").onclick = (e) => {
    const b = e.target.closest("button");
    b && afficherPanneau(b.dataset.t);
  };
  $("#bprep").onclick = () => changerPhase(false);
  $("#bjeu").onclick = () => changerPhase(true);

  ecouter("terrainTouche", toucheTerrain);

  // Indicateur « Calcul en cours »
  const indicateur = document.createElement("span");
  indicateur.id = "calc";
  indicateur.className = "h";
  indicateur.hidden = true;
  indicateur.textContent = "Calcul en cours…";
  $("header .r").prepend(indicateur);
  ecouter("calcul", ({ enCours }) => (indicateur.hidden = !enCours));

  addEventListener("resize", () => {
    dessinerPosers();
    dessinerMontee();
    dessiner();
  });

  // Placement sur le terrain : vue 3D temporaire ; « vivre le saut » : phase Jouer
  document.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest?.("button");
      if (!b) return;
      if (b.dataset.pr || b.id == "po" || b.id == "zpl" || b.id == "place") setTimeout(vueTemporaire3D, 0);
      if (b.id == "oeil") setTimeout(() => changerPhase(true, true), 0);
    },
    true,
  );
}
