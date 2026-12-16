// Onglet « Horaire » : heure « objectif tenu », délais, tableau des heures et lumière,
// courbes du soleil et de la lune (#pn) [u.heure, O, J et dessin #pn de eC].

import { etat } from "../../etat.js";
import { nombre, dateCourte, versDatetimeLocal, preparerCanvas } from "../../ui/outils.js";
import { hauteurSoleil, hauteurLune, fractionEclairee, lumiereDuJour } from "../../calcul/ephemerides.js";
import { alerte, coordonnees, curseur, rendre, sauverPlanCourant, unitesEngagees } from "../plan.js";

/**
 * Heure « objectif tenu au plus tard » : plan.tenu, ou demain à 06:00 [O].
 * @returns {Date}
 */
export function heureTenue() {
  const plan = etat.plan;
  if (plan.tenu) return new Date(plan.tenu);
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(6, 0, 0, 0);
  return d;
}

/**
 * Texte « À H : jour/nuit, lune … » pour un instant et un lieu [J].
 * @param {Date} h
 * @param {number} la
 * @param {number} lo
 * @returns {string}
 */
export function texteLumiereH(h, la, lo) {
  const soleil = hauteurSoleil(+h, la, lo);
  const lune = hauteurLune(+h, la, lo);
  return `À H : ${lumiereDuJour(soleil)}, lune ${lune > 0 ? `levée, éclairée à ${nombre(fractionEclairee(+h) * 100)} %` : "couchée"}.`;
}

// Arrivée de la dernière unité sur l'objectif (s après H), -Infinity si aucune
const derniereArrivee = (arrivees) =>
  Math.max(
    ...unitesEngagees()
      .filter((u) => arrivees[u])
      .map((u) => arrivees[u].arr),
  );

/** Onglet Horaire (identifiant « heure »). */
export const onglet = {
  id: "heure",
  titre: "Horaire",
  besoinCalcul: true,

  rendu() {
    const plan = etat.plan;
    const arrivees = etat.planCalc?.arrivees || {};
    const [la, lo] = coordonnees();
    const tenu = heureTenue();
    const dernier = derniereArrivee(arrivees);
    const calable = isFinite(dernier) && !isNaN(tenu);
    const H = new Date(tenu - (dernier + plan.asl * 60) * 1e3);
    const decollage = new Date(H - plan.vol * 6e4);
    const embarquement = new Date(decollage - plan.emb * 6e4);
    return (
      `<div class="f"><label for="ht">Objectif tenu au plus tard</label><input class="tx" type="datetime-local" id="ht" value="${isNaN(tenu) ? "" : versDatetimeLocal(tenu)}"></div>` +
      curseur("asl", "Délai de saisie de l'objectif", 0, 180, 5, (v) => v + " min") +
      curseur("vol", "Vol jusqu'à la zone", 10, 240, 5, (v) => v + " min") +
      curseur("emb", "Embarquement avant décollage", 15, 180, 5, (v) => v + " min") +
      (calable
        ? `<table><tr><th>Étape</th><th>Heure</th><th>Lumière</th></tr>${[
            ["Embarquement", embarquement],
            ["Décollage", decollage],
            ["<b>H, feu vert</b>", H],
            ["Dernier para au sol", new Date(+H + etat.res?.tLand * 1e3)],
            [
              "Dernière unité en marche",
              new Date(
                +H +
                  Math.max(
                    ...unitesEngagees()
                      .filter((u) => arrivees[u])
                      .map((u) => arrivees[u].pret),
                  ) *
                    1e3,
              ),
            ],
            ["Dernière unité sur l'objectif", new Date(+H + dernier * 1e3)],
            ["Objectif tenu", tenu],
          ]
            .map(([etape, d]) => `<tr><td>${etape}</td><td>${dateCourte(d)}</td><td>${lumiereDuJour(hauteurSoleil(+d, la, lo))}</td></tr>`)
            .join("")}</table>`
        : alerte("Impossible de caler l'heure : une unité n'atteint pas l'objectif.")) +
      `<canvas id="pn"></canvas><p class="h">${calable ? texteLumiereH(H, la, lo) : ""} Heures de cet appareil, éphémérides calculées pour ${nombre(la, 2)}, ${nombre(lo, 2)}${etat.terrain?.z ? "" : " (région de Toulouse, terrain école)"}, sans relief ni nuages.</p>`
    );
  },

  /** Jour, crépuscules et nuit de H-15 h à H+3 h autour de l'heure tenue, hauteurs du soleil et de la lune (#pn). */
  dessiner() {
    const canevas = document.querySelector("#pn");
    if (!canevas) return;
    const [ctx, l, h] = preparerCanvas(canevas, 150);
    const [la, lo] = coordonnees();
    const tenu = +heureTenue();
    const debut = tenu - 15 * 36e5;
    const fin = tenu + 3 * 36e5;
    const yHauteur = (a) => h / 2 + 6 - (Math.max(-60, Math.min(60, a)) * (h / 2 - 24)) / 60;
    const xTemps = (t) => ((t - debut) / (fin - debut)) * l;
    if (isNaN(tenu)) return;
    // Fond : jour, crépuscules civil, nautique, nuit
    for (let x = 0; x < l; x++) {
      const s = hauteurSoleil(debut + ((fin - debut) * x) / l, la, lo);
      ctx.fillStyle = s > -0.8 ? "#7fa9bd" : s > -6 ? "#4c6a7d" : s > -12 ? "#2b4152" : "#111d28";
      ctx.fillRect(x, 0, 1, h);
    }
    // Courbes du soleil et de la lune
    for (const [hauteur, couleur] of [
      [hauteurSoleil, "#ffd166"],
      [hauteurLune, "#eef3f5"],
    ]) {
      ctx.strokeStyle = couleur;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= l; x += 3) ctx[x ? "lineTo" : "moveTo"](x, yHauteur(hauteur(debut + ((fin - debut) * x) / l, la, lo)));
      ctx.stroke();
    }
    // Horizon
    ctx.strokeStyle = "#ffffff55";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, yHauteur(0));
    ctx.lineTo(l, yHauteur(0));
    ctx.stroke();
    // Repères H et « Tenu »
    const dernier = derniereArrivee(etat.planCalc?.arrivees || {});
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    for (const [t, texte] of [
      [tenu - (dernier + etat.plan.asl * 60) * 1e3, "H"],
      [tenu, "Tenu"],
    ])
      if (isFinite(t)) {
        ctx.fillStyle = "#d8486b";
        ctx.fillRect(xTemps(t) - 1, 16, 2, h - 32);
        ctx.fillStyle = "#fff";
        ctx.fillText(texte, xTemps(t), 12);
      }
    // Heures toutes les 3 h
    ctx.fillStyle = "#fff";
    for (let t = Math.ceil(debut / 108e5) * 108e5; t < fin; t += 108e5) ctx.fillText(new Date(t).getHours() + " h", xTemps(t), h - 5);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("soleil", 5, 12);
    ctx.fillStyle = "#eef3f5";
    ctx.fillText("lune", 45, 12);
  },

  changement(cible) {
    if (cible.id != "ht") return;
    // Heure tenue : enregistrée et redessinée, sans calcul (comme l'original)
    etat.plan.tenu = cible.value;
    sauverPlanCourant();
    rendre();
  },
};
