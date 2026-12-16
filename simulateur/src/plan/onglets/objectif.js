// Onglet « Objectif » : itinéraires des unités vers l'objectif [u.obj de eC].

import { etat } from "../../etat.js";
import { echapper, nombre, minutesOuJamais, heurePlusH } from "../../ui/outils.js";
import { demanderPlacement, recalculer } from "../../ui/app.js";
import { cleZone } from "../../terrain/cadre.js";
import { alerte, nomUnite, objectifCourant, pastilleUnite, sauverPlanCourant, unitesEngagees } from "../plan.js";

/** Onglet Objectif. */
export const onglet = {
  id: "obj",
  titre: "Objectif",
  besoinCalcul: true,

  rendu() {
    objectifCourant();
    const arrivees = etat.planCalc?.arrivees || {};
    const unites = unitesEngagees().filter((u) => arrivees[u]);
    const dernier = Math.max(...unites.map((u) => arrivees[u].arr));
    return (
      `<p class="f"><button class="bt" id="po">Placer l'objectif sur le terrain</button></p><table><tr><th>Unité</th><th>Prête</th><th>Distance</th><th>Montée</th><th>Sur l'objectif</th></tr>${unites.map((u) => `<tr><td>${pastilleUnite(u)}${echapper(nomUnite(u))}</td><td>${minutesOuJamais(arrivees[u].pret)}</td><td>${nombre(arrivees[u].d)} m</td><td>${nombre(arrivees[u].mont)} m</td><td><b>${isFinite(arrivees[u].arr) ? heurePlusH(arrivees[u].arr) : "jamais"}</b></td></tr>`).join("")}</table>` +
      (isFinite(dernier)
        ? alerte(`Dernière unité sur l'objectif à ${heurePlusH(dernier)}.`, 1)
        : alerte("Une unité au moins n'atteint pas le seuil ou n'a pas d'itinéraire.")) +
      `<p class="h">Chemin le plus rapide selon la pente et les bois${etat.terrain?.z ? ", relief et bois IGN" : " (terrain école, plat)"}. Dans les bois, la marche est ralentie à 55 %${etat.reglages.nuit ? ", et à 80 % de nuit" : ""} : hypothèses à valider. Rivières, clôtures, ennemi et vues ne sont pas pris en compte. Vitesse de marche réglable dans « Regroupement ».</p>`
    );
  },

  clic(bouton) {
    if (bouton.id != "po") return false;
    // Placer l'objectif : enregistré puis recalcul des itinéraires (F d'origine)
    demanderPlacement(
      {
        mode: "rappel",
        rappel(x, c) {
          etat.plan.obj = { x, c, z: cleZone(etat.reglages, etat.zone) };
          sauverPlanCourant();
          recalculer();
        },
      },
      "Touche le terrain pour placer l'objectif",
    );
    return true;
  },
};
