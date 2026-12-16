// Onglet « Au sol » : montée en puissance, seuils, points de regroupement, couverture
// de la zone [u.sol de eC et courbe #pg de W].

import { etat } from "../../etat.js";
import { echapper, nombre, heurePlusH, preparerCanvas } from "../../ui/outils.js";
import { demanderPlacement } from "../../ui/app.js";
import { moyenne } from "../../calcul/aleatoire.js";
import { couleurUnite } from "../../calcul/plan/effectif.js";
import { couverture, croisements, regroupesAvant } from "../../calcul/plan/sol.js";
import {
  alerte,
  curseur,
  effectifUnite,
  nomUnite,
  pastilleUnite,
  recalculerPlan,
  segment,
  unitesEngagees,
} from "../plan.js";

/** Onglet Au sol. */
export const onglet = {
  id: "sol",
  titre: "Au sol",
  besoinCalcul: true,

  rendu() {
    const plan = etat.plan;
    const P = etat.reglages;
    const J = (etat.res?.J || []).filter((s) => s.p);
    const tirages = etat.planCalc?.tirages || [];
    const arrivees = etat.planCalc?.arrivees || {};
    const PR = etat.planCalc?.PR || {};
    const secteurs = couverture(J, P, plan.T * 60, plan.pa, plan.pi);
    const jalons = [10, 20, 30, 45];
    const vides = secteurs.filter((s) => !s.e).length;
    // Chef de l'unité de commandement (ou premier rang 1)
    const chef = plan.L.find((p) => p.u == "CDT" && p.s == 1) || plan.L.find((p) => p.s == 1);
    const partChef = chef
      ? moyenne(
          tirages.map((tir) => {
            const o = tir.find((x) => x.id == chef.id);
            return o && !o.perdu && o.tr <= 1800 ? 1 : 0;
          }),
        )
      : 0;
    return (
      `<h3>Montée en puissance</h3><table><tr><th>Regroupés</th>${jalons.map((m) => `<th>H+${m}</th>`).join("")}<th>${plan.seuil} % à</th></tr>${unitesEngagees()
        .map(
          (u) =>
            `<tr><td>${pastilleUnite(u)}${echapper(nomUnite(u))}</td>${jalons.map((m) => `<td>${nombre(regroupesAvant(tirages, u, m * 60))}</td>`).join("")}<td><b>${isFinite(arrivees[u]?.pret) ? heurePlusH(arrivees[u].pret) : "jamais"}</b></td></tr>`,
        )
        .join(
          "",
        )}<tr><td>Total sur ${effectifUnite()}</td>${jalons.map((m) => `<td><b>${nombre(regroupesAvant(tirages, 0, m * 60))}</b></td>`).join("")}<td></td></tr></table><canvas id="pg"></canvas><p class="h f">Moyenne de 24 tirages. H est le feu vert du premier avion. ${chef ? `Le ${echapper(chef.f.toLowerCase())} est au regroupement à H+30 dans ${nombre(partChef * 100)} % des cas.` : ""}</p>` +
      curseur("seuil", "Unité prête à partir de", 50, 100, 5, (v) => v + " %") +
      curseur("bl", "Blessés au saut", 0, 20, 1, (v) => v + " %") +
      curseur("eg", "Égarés (30 min de retard)", 0, 20, 1, (v) => v + " %") +
      "<h3>Points de regroupement</h3>" +
      segment("cote", "Placement automatique", {
        gauche: "Lisière gauche",
        median: "Au plus court",
        droite: "Lisière droite",
      }) +
      `<div class="row f">${unitesEngagees()
        .map(
          (u) =>
            `<button class="bt" data-pr="${echapper(u)}">${pastilleUnite(u)}${echapper(nomUnite(u))}${PR[u]?.main ? " ✓" : ""}</button>`,
        )
        .join(
          "",
        )}${Object.keys(plan.main).length ? '<button class="bt" id="pr0">Tout remettre en automatique</button>' : ""}</div><p class="h f">Touche une unité puis le terrain pour imposer son point. Marche moyenne ${nombre(moyenne(J.map((s) => s.dist)))} m, ${croisements(J)} croisements entre unités.</p><h3>Couverture de la zone</h3>` +
      curseur("T", "À l'instant", 3, 45, 1, (v) => "H+" + v + " min") +
      (vides
        ? alerte(`${vides} secteur${vides > 1 ? "s" : ""} sans personne à portée.`)
        : alerte("Tous les secteurs ont quelqu'un à portée.", 1)) +
      `<table><tr><th>Secteur</th><th>Armes coll.</th><th>Autres</th><th></th></tr>${secteurs.map((s) => `<tr><td>${s.n}</td><td>${s.a}</td><td>${s.i}</td><td class="${["ko", "", ""][s.e]}">${["vide", "partiel", "couvert"][s.e]}</td></tr>`).join("")}</table>` +
      curseur("pa", "Portée retenue, armes collectives", 200, 800, 50, (v) => v + " m") +
      curseur("pi", "Portée retenue, autres paras", 50, 400, 50, (v) => v + " m") +
      '<p class="h">Couvert : une arme collective et trois paras à portée. Distances à plat, sans lignes de vue.</p>'
    );
  },

  /** Courbe de montée en puissance par unité (#pg), de H à H+60 min. */
  dessiner() {
    const canevas = document.querySelector("#pg");
    if (!canevas) return;
    const tirages = etat.planCalc?.tirages || [];
    const [ctx, l, h] = preparerCanvas(canevas, 170);
    const marge = 30;
    const unites = unitesEngagees();
    const max = Math.max(...unites.map((u) => effectifUnite(u)));
    ctx.strokeStyle = "#33444a";
    ctx.fillStyle = "#a3b1b1";
    // Graduations toutes les 10 min
    for (let m = 0; m <= 60; m += 10) {
      const x = marge + ((l - marge - 12) * m) / 60;
      ctx.textAlign = "center";
      ctx.fillText(m || "H", x, h - 5);
      ctx.beginPath();
      ctx.moveTo(x, 8);
      ctx.lineTo(x, h - 20);
      ctx.stroke();
    }
    ctx.textAlign = "right";
    ctx.fillText(max, marge - 5, 14);
    ctx.fillText("0", marge - 5, h - 20);
    // Une courbe par unité, minute par minute
    for (const u of unites) {
      ctx.strokeStyle = couleurUnite(unites, u);
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let m = 0; m <= 60; m++) {
        const n = regroupesAvant(tirages, u, m * 60);
        ctx[m ? "lineTo" : "moveTo"](marge + ((l - marge - 12) * m) / 60, h - 20 - ((h - 30) * n) / max);
      }
      ctx.stroke();
    }
  },

  clic(bouton) {
    const d = bouton.dataset;
    if (d.pr) {
      // Imposer le point de regroupement d'une unité
      const u = d.pr;
      demanderPlacement(
        {
          mode: "rappel",
          rappel(x, c) {
            etat.plan.main[u] = { x, c };
            recalculerPlan();
          },
        },
        "Touche le terrain pour placer " + nomUnite(u),
      );
      return true;
    }
    if (bouton.id == "pr0") {
      etat.plan.main = {};
      recalculerPlan();
      return true;
    }
    return false;
  },
};
