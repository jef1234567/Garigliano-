// Onglet « Répartition » : parts par rôle et par unité dans chaque avion, avion manquant,
// commandement [u.avions de eC].

import { etat } from "../../etat.js";
import { echapper, nombre } from "../../ui/outils.js";
import { ROLES_CLES } from "../../donnees/unites.js";
import { commandement, indexPlaces, partsParRole } from "../../calcul/plan/repartition.js";
import { alerte, effectifUnite, nomUnite, pastilleUnite, recalculerPlan, unitesEngagees } from "../plan.js";

/** Onglet Répartition (identifiant « avions »). */
export const onglet = {
  id: "avions",
  titre: "Répartition",
  besoinCalcul: true,

  rendu() {
    const plan = etat.plan;
    const res = etat.res;
    const J = (res?.J || []).filter((s) => s.p);
    const parts = partsParRole(plan);
    const nAv = plan.av.length;
    const cdt = commandement(plan, J, unitesEngagees());
    const presents = new Set(J.map((s) => s.p.id));
    const lignesUnites = unitesEngagees()
      .map((u) => {
        const index = indexPlaces(plan.av);
        const c = Array(nAv).fill(0);
        plan.L.filter((p) => p.u == u).forEach((p) => {
          const pl = index.get(p.id);
          pl && c[pl[0]]++;
        });
        const max = Math.max(...c) / effectifUnite(u);
        return `<tr><td>${pastilleUnite(u)}${echapper(nomUnite(u))}</td>${c.map((n) => `<td>${n}</td>`).join("")}<td class="${nAv > 1 && max > 0.67 ? "ko" : ""}">${nombre(max * 100)} %</td></tr>`;
      })
      .join("");
    return (
      `<h3>Tous les œufs dans le même avion ?</h3><table><tr><th></th>${plan.av.map((_, k) => `<th>Avion ${k + 1}</th>`).join("")}<th>Plus forte part</th></tr>${parts.map((r) => `<tr><td>${ROLES_CLES[r.r]}</td>${r.c.map((n) => `<td>${n}</td>`).join("")}<td class="${nAv > 1 && r.max > 0.67 ? "ko" : ""}">${nombre(r.max * 100)} %</td></tr>`).join("")}${lignesUnites}</table>` +
      (nAv > 1 && parts.some((r) => r.max > 0.67)
        ? alerte("En orange : plus des deux tiers d'une fonction ou d'une unité dans un seul avion.")
        : "") +
      `<h3>Et si un avion ne vient pas ?</h3><div class="sg">${plan.av.map((_, k) => `<button data-abs="${k}" aria-pressed="${plan.abs.includes(k)}">Avion ${k + 1} ${plan.abs.includes(k) ? "manquant" : "présent"}</button>`).join("")}</div>` +
      (plan.abs.length
        ? alerte(
            `Il reste ${res?.N} paras sur ${effectifUnite()}, ${J.filter((s) => s.p.r == "appui").length} armes collectives sur ${plan.L.filter((p) => p.r == "appui").length}.`,
          )
        : "") +
      `<table><tr><th>Unité</th><th>Effectif</th><th>Qui commande</th></tr>${cdt.map((c) => `<tr><td>${pastilleUnite(c.u)}${echapper(nomUnite(c.u))}</td><td>${plan.L.filter((p) => p.u == c.u && presents.has(p.id)).length}/${effectifUnite(c.u)}</td><td class="${c.present ? "" : "ko"}">${c.present ? echapper(c.titulaire?.f) : c.releve ? echapper(c.releve.f) : "personne"}</td></tr>`).join("")}</table>`
    );
  },

  clic(bouton) {
    const d = bouton.dataset;
    if (!d.abs) return false;
    // Avion manquant ou présent (au moins un avion reste présent)
    const plan = etat.plan;
    const k = +d.abs;
    plan.abs = plan.abs.includes(k)
      ? plan.abs.filter((x) => x != k)
      : plan.abs.length < plan.av.length - 1
        ? [...plan.abs, k]
        : plan.abs;
    recalculerPlan();
    return true;
  },
};
