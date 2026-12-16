// Réglages intégrés à la planification : #g déplacé dans #pp, panneaux de réglages
// ouverts selon l'onglet, onglets Zone et Largage, crochet appelé après chaque rendu
// d'onglet (X.tab d'ext.js).

import { $, echapper } from "../../ui/outils.js";
import { synchroniserNuit, texteLumiere } from "../../ui/app.js";
import { dessinerParking, normes } from "../cabines.js";

/** Panneaux de #g (indices des details) ouverts par onglet : zone, météo, largage, au sol [DET]. */
export const PANNEAUX_PAR_ONGLET = { zone: [0], meteo: [2], largage: [1, 3, 4], sol: [5] };

/** Déplace #g dans #pp et crée #park (dessin des cabines) dans #v [ext.js]. */
export function integrerReglages() {
  $("#pp").appendChild($("#g"));
  const park = document.createElement("div");
  park.id = "park";
  $("#v").append(park);
}

/** Onglet Zone : phrase jour ou nuit, puis réglages de zone intégrés. */
export const ongletZone = {
  id: "zone",
  titre: "Zone",
  besoinCalcul: false,
  rendu: () => '<p class="h" id="jn"></p>',
};

/** Onglet Largage : phrase jour ou nuit, normes, puis réglages de largage intégrés. */
export const ongletLargage = {
  id: "largage",
  titre: "Largage",
  besoinCalcul: false,
  rendu: () => '<p class="h" id="jn"></p>',
};

/**
 * Crochet appelé par rendre() après chaque rendu d'onglet [X.tab] : panneaux de réglages,
 * parking, jour ou nuit selon l'heure H, normes de l'onglet Largage.
 * @param {string} id onglet affiché
 */
export function apresRenduOnglet(id) {
  const pp = $("#pp"),
    g = $("#g");
  const panneaux = PANNEAUX_PAR_ONGLET[id];
  if (panneaux) {
    pp.dataset.gt = id;
    const details = g.querySelectorAll("details");
    panneaux.forEach((i) => details[i] && (details[i].open = true));
  } else delete pp.dataset.gt;
  $("#v").classList.toggle("park", id == "aer");
  if (id == "aer" || !document.querySelector("#app.jeu")) dessinerParking();
  synchroniserNuit();
  const jn = $("#jn");
  if (jn) jn.textContent = texteLumiere();
  if (id == "largage" && jn)
    jn.insertAdjacentHTML(
      "afterend",
      normes()
        .map((x) => `<p class="al">${echapper(x)}</p>`)
        .join(""),
    );
}
