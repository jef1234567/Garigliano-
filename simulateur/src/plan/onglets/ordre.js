// Onglet « Ordre de saut » : mode de chargement, ordre des unités, échange de places,
// vivre le saut d'un para [u.ordre de eC].

import { etat } from "../../etat.js";
import { echapper, nombre } from "../../ui/outils.js";
import { vivreSaut } from "../../ui/app.js";
import { moyenne } from "../../calcul/aleatoire.js";
import { couleurUnite } from "../../calcul/plan/effectif.js";
import { ecartsBinomes, indexPlaces } from "../../calcul/plan/repartition.js";
import {
  alerte,
  nomUnite,
  pastilleUnite,
  recalculerPlan,
  rendre,
  repartirAuto,
  segment,
  unitesEngagees,
} from "../plan.js";

// HTML d'une place de la cabine
function place(p, k, i) {
  const sel = etat.selectionOrdre;
  return p
    ? `<button class="pl${p.r != "para" ? " cle" : ""}" style="--u:${couleurUnite(unitesEngagees(), p.u)}" data-p="${k},${i}" aria-pressed="${!!sel && sel[0] == k && sel[1] == i}"><b>${echapper(p.f)}</b><small>${echapper(nomUnite(p.u))}${p.g && p.g != "Cmd" ? ", " + echapper(p.g) : ""}</small></button>`
    : "<span></span>";
}

/** Onglet Ordre de saut. */
export const onglet = {
  id: "ordre",
  titre: "Ordre de saut",
  besoinCalcul: true,

  rendu() {
    const plan = etat.plan;
    const J = (etat.res?.J || []).filter((s) => s.p);
    const parId = new Map(plan.L.map((p) => [p.id, p]));
    const ecarts = ecartsBinomes(J);
    const portes = etat.reglages.portes;
    const index = indexPlaces(plan.av);
    const sansPlace = plan.L.filter((p) => !index.has(p.id));
    const loin = ecarts.filter((e) => e.d > 100).length;
    const maxN = etat.res?.maxN;
    const tropPlein = plan.av.some((a) => a.length > maxN);
    const sel = etat.selectionOrdre;
    return (
      segment("mode", "Chargement", { equilibre: "Croisé entre avions", bloc: "Unité par unité" }) +
      `<p class="h f">${plan.av.length} avion${plan.av.length > 1 ? "s" : ""}, ${plan.L.length} paras. <button class="bt" data-t="eff">Modifier les effectifs</button></p>` +
      `<div class="f"><span>Ordre des unités dans la zone, de l'entrée vers la fin</span><div class="row" style="margin-top:6px">${unitesEngagees()
        .map(
          (u, k) =>
            `<span class="ch">${pastilleUnite(u)}${echapper(nomUnite(u))}${k ? `<button data-up="${k}" aria-label="Avancer ${echapper(nomUnite(u))}">◀</button>` : ""}</span>`,
        )
        .join("")}</div></div>` +
      (tropPlein ? alerte(`La ZMT accepte ${maxN} paras par avion et par passage : un avion en porte davantage.`) : "") +
      (sansPlace.length ? alerte(`${sansPlace.length} paras sans place.`) : "") +
      `<p class="h f">Binômes : ${nombre(moyenne(ecarts.map((e) => e.d)))} m d'écart moyen au poser, ${loin} au-delà de 100 m. ${sel ? "<b>Touche une deuxième place pour échanger.</b>" : "Touche deux places pour les échanger."}</p>` +
      plan.av
        .map(
          (a, k) =>
            `<h3>Avion ${k + 1} <small>${a.filter(Boolean).length} paras${plan.abs.includes(k) ? ", manquant" : ""}</small></h3><div class="cab"><div class="rg"><b>Rang</b>${portes == 2 ? "<b>Gauche</b><b>Droite</b>" : "<b>Porte</b>"}</div>${Array.from(
              { length: Math.ceil(a.length / portes) },
              (_, rang) =>
                `<div class="rg"><span>${rang + 1}</span>${Array.from({ length: portes }, (_, porte) => {
                  const i = rang * portes + porte;
                  return place(parId.get(a[i]), k, i);
                }).join("")}</div>`,
            ).join("")}</div>`,
        )
        .join("") +
      (sel
        ? '<div class="fix"><button class="bt" id="oeil">Vivre le saut de ce para</button><button class="bt" id="des">Annuler</button></div>'
        : "")
    );
  },

  clic(bouton) {
    const plan = etat.plan;
    const d = bouton.dataset;
    if (d.up) {
      // Avancer une unité dans l'ordre de largage
      const k = +d.up;
      const ordre = unitesEngagees();
      [ordre[k - 1], ordre[k]] = [ordre[k], ordre[k - 1]];
      plan.ordre = ordre;
      repartirAuto();
      recalculerPlan();
      return true;
    }
    if (d.p) {
      // Première place choisie, puis échange avec la seconde
      const [k, i] = d.p.split(",").map(Number);
      const sel = etat.selectionOrdre;
      if (!sel) etat.selectionOrdre = [k, i];
      else {
        const [k0, i0] = sel;
        if (k0 != k || i0 != i) {
          const id = plan.av[k0][i0];
          plan.av[k0][i0] = plan.av[k][i];
          plan.av[k][i] = id;
          etat.selectionOrdre = null;
          recalculerPlan();
          return true;
        }
        etat.selectionOrdre = null;
      }
      rendre();
      return true;
    }
    if (bouton.id == "des") {
      etat.selectionOrdre = null;
      rendre();
      return true;
    }
    if (bouton.id == "oeil") {
      const sel = etat.selectionOrdre;
      if (!sel) return true;
      const id = plan.av[sel[0]][sel[1]];
      const i = (etat.res?.J || []).findIndex((s) => s.p?.id == id);
      if (i >= 0) vivreSaut(i);
      return true;
    }
    return false;
  },
};
