// Chronologie : frise du temps (#tl) cassée à « tous au sol », lecture et pause,
// marqueurs sous la frise et affichage tête haute (#h1, #h2).

import { etat, T_DEBUT } from "../etat.js";
import { $, duree } from "./outils.js";

/** Part de la frise réservée au saut, avant la cassure à « tous au sol » [Di]. */
export const PART_AVANT_SOL = 0.55;

/**
 * Position 0..1 de la frise → temps (s après le feu vert) [xp].
 * @param {number} f
 * @returns {number}
 */
export const tempsDepuisFrise = (f) =>
  f < PART_AVANT_SOL
    ? T_DEBUT + ((etat.tSol - T_DEBUT) * f) / PART_AVANT_SOL
    : etat.tSol + ((etat.tFin - etat.tSol) * (f - PART_AVANT_SOL)) / (1 - PART_AVANT_SOL);

/**
 * Temps → position 0..1 de la frise [Cc].
 * @param {number} t
 * @returns {number}
 */
export const friseDepuisTemps = (t) =>
  t < etat.tSol
    ? (PART_AVANT_SOL * (t - T_DEBUT)) / (etat.tSol - T_DEBUT)
    : PART_AVANT_SOL + ((1 - PART_AVANT_SOL) * (t - etat.tSol)) / (etat.tFin - etat.tSol);

/**
 * Lecture ou pause ; libellé du bouton : Pause, Rejouer ou Lecture [ea].
 * @param {boolean} b
 */
export function definirLecture(b) {
  etat.lecture = b;
  $("#play").textContent = b ? "Pause" : etat.t >= etat.tFin ? "Rejouer" : "Lecture";
}

/** Branche la frise #tl, le bouton #play et la barre d'espace. */
export function construireChronologie() {
  const frise = $("#tl");
  frise.oninput = () => {
    etat.t = tempsDepuisFrise(frise.value / 1e3);
    definirLecture(false);
  };
  $("#play").onclick = () => {
    if (!etat.lecture && etat.t >= etat.tFin) etat.t = T_DEBUT;
    definirLecture(!etat.lecture);
  };
  addEventListener("keydown", (e) => {
    if (e.code == "Space" && !/INPUT|BUTTON|SELECT|SUMMARY/.test(e.target.tagName)) {
      e.preventDefault();
      $("#play").click();
    }
  });
}

/** Marqueurs sous la frise : Feu vert, Tous au sol, 80 % regroupés [by]. */
export function afficherMarqueurs() {
  const res = etat.res;
  if (!res) return;
  const marques = [
    [0, "Feu vert"],
    [res.tLand, innerWidth < 600 ? "Au sol" : "Tous au sol"],
    [res.t80, etat.mobile && innerWidth < 600 ? "80 %" : "80 % regroupés"],
  ];
  $("#mk").innerHTML = marques
    .map(([t, texte]) => `<span style="left:calc(8px + (100% - 16px)*${friseDepuisTemps(t)})">${texte}</span>`)
    .join("");
}

/** Affichage tête haute (#h1, #h2) et position de la frise ; appelé à chaque image [fin de Qc]. */
export function majHud() {
  const res = etat.res,
    t = etat.t,
    R = etat.reglages;
  if (!res) return;
  const enLAir = res.J.filter((s) => t >= s.te && t < s.tl).length,
    poses = res.J.filter((s) => t >= s.tl).length,
    regroupes = res.J.filter((s) => t >= s.tr).length;
  $("#h1").innerHTML =
    `<i id="feu" style="background:${t >= 0 && t <= res.tOut + 1 ? "#3ddc84" : "#e5383b"}"></i>${t < 0 ? "Feu vert dans " + Math.ceil(-t) + " s" : duree(t)}`;
  $("#h2").textContent =
    t < 0
      ? `${R.haut} m, ${R.vit} kt, ${R.paras} paras par avion`
      : `${enLAir} en l'air, ${poses} posés, ${regroupes} regroupés`;
  $("#tl").value = Math.round(friseDepuisTemps(t) * 1e3);
}
