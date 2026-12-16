// Onglet « Matériel » : colis largués et leur récupération [u.mat de eC].

import { etat } from "../../etat.js";
import { echapper, nombre, heurePlusH } from "../../ui/outils.js";
import { recalculer } from "../../ui/app.js";
import { nomUnite, sauverPlanCourant, unitesEngagees } from "../plan.js";

// HTML d'un colis : nom, avion, position, unité, masse, résultat calculé
function colis(c, k) {
  const plan = etat.plan;
  // Résultat du moteur (n = taille de l'équipe) ; peut manquer si le calcul est en retard
  const r = etat.planCalc?.colis?.[k];
  return `<div class="co"><div class="row"><input class="tx" data-c="${k},n" value="${echapper(c.n)}" aria-label="Nom du colis" maxlength="40"><button class="bt" data-cd="${k}" aria-label="Supprimer">Supprimer</button></div><div class="row"><select data-c="${k},av" aria-label="Avion">${plan.av.map((_, a) => `<option value="${a}" ${c.av == a ? "selected" : ""}>Avion ${a + 1}</option>`).join("")}</select><select data-c="${k},pos" aria-label="Position"><option value="avant" ${c.pos == "avant" ? "selected" : ""}>Avant les paras</option><option value="apres" ${c.pos != "avant" ? "selected" : ""}>Après les paras</option></select><select data-c="${k},u" aria-label="Unité">${unitesEngagees()
    .map((u) => `<option ${c.u == u ? "selected" : ""} value="${echapper(u)}">${echapper(nomUnite(u))}</option>`)
    .join("")}</select><select data-c="${k},kg" aria-label="Masse">${[...new Set([40, 80, 120, 160, 200, c.kg])]
    .sort((a, b) => a - b)
    .map((kg) => `<option value="${kg}" ${c.kg == kg ? "selected" : ""}>${kg} kg</option>`)
    .join(
      "",
    )}</select></div><p class="h">${!r ? "Calcul en cours…" : r.absent ? "Non récupérable : avion manquant ou équipe trop petite." : `Équipe de ${r.n}. Colis pris à ${heurePlusH(r.pris)}, au regroupement (${nombre(r.d)} m) à <b>${heurePlusH(r.rendu)}</b>.`}</p></div>`;
}

/** Onglet Matériel. */
export const onglet = {
  id: "mat",
  titre: "Matériel",
  besoinCalcul: true,

  rendu() {
    return `<p class="h f">Colis largués par les portes, juste avant le premier para ou juste après le dernier. Équipe : un para pour 40 kg, deux au minimum.</p>${etat.plan.colis
      .map(colis)
      .join(
        "",
      )}<p><button class="bt" id="ca">Ajouter un colis</button></p><p class="h">Position estimée à partir des paras voisins, avec la même dérive. 5 min pour ouvrir et conditionner, marche à 60 % de la vitesse. Les charges lourdes par la rampe ne sont pas simulées.</p>`;
  },

  clic(bouton) {
    const plan = etat.plan;
    if (bouton.dataset.cd) {
      plan.colis.splice(+bouton.dataset.cd, 1);
      sauverPlanCourant();
      recalculer();
      return true;
    }
    if (bouton.id == "ca") {
      if (plan.colis.length < 8)
        plan.colis.push({ n: "Colis " + (plan.colis.length + 1), av: 0, pos: "apres", kg: 80, u: unitesEngagees()[0] });
      sauverPlanCourant();
      recalculer();
      return true;
    }
    return false;
  },

  changement(cible) {
    if (!cible.dataset.c) return;
    const [k, cle] = cible.dataset.c.split(",");
    etat.plan.colis[k][cle] = cle == "av" || cle == "kg" ? +cible.value : cible.value;
    sauverPlanCourant();
    cible.blur();
    recalculer();
  },
};
