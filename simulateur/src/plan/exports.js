// Exports de l'onglet Échanger : plan JSON, ordre de saut (plan de chargement Excel),
// calque GeoJSON, fiche de saut HTML [gA de eC].

import { etat } from "../etat.js";
import { echapper, nombre, heurePlusH, telecharger } from "../ui/outils.js";
import { versGeo } from "../terrain/cadre.js";
import { commandement } from "../calcul/plan/repartition.js";
import { effectifUnite, nomUnite, objectifCourant, unitesEngagees } from "./plan.js";
import { exporterPlanChargement } from "./cabines.js";

// Message sous les boutons d'export (#xm)
function message(texte) {
  const xm = document.querySelector("#xm");
  if (xm) xm.textContent = texte;
}

// Enregistre un fichier ; en cas de refus, message dans #xm [z]
async function enregistrer(nom, donnees, type) {
  try {
    await telecharger(nom, donnees, type);
  } catch {
    message("L'enregistrement n'a pas été accepté ici. Utilise le fichier HTML hors ligne.");
  }
}

/** Enregistre le plan complet (plan_de_saut.json). */
export function exporterPlan() {
  return enregistrer("plan_de_saut.json", JSON.stringify({ type: "plan-a400m", v: 1, pl: etat.plan }), "application/json");
}

/**
 * Bouton « Ordre de saut (Excel) » : plan de chargement des cabines
 * (comportement réel d'origine, window.__A400.csv étant toujours défini).
 */
export function exporterOrdreDeSaut() {
  return exporterPlanChargement();
}

/** Calque GeoJSON : ZMT, axe, objectif, regroupements, itinéraires et colis (zone réelle exigée). */
export function exporterGeoJSON() {
  const T = etat.terrain;
  if (!T?.z) {
    message("Choisis d'abord une vraie zone dans les réglages.");
    return;
  }
  const plan = etat.plan;
  const P = etat.reglages;
  const PR = etat.planCalc?.PR || {};
  const arrivees = etat.planCalc?.arrivees || {};
  // Coordonnées locales (x le long de l'axe, c en travers) vers [lon, lat] WGS84
  const geo = (x, c) => {
    const [la, lo] = versGeo(T.z, ...T.F.en(x, c));
    return [+lo.toFixed(6), +la.toFixed(6)];
  };
  const L = P.zL / 2;
  const W = P.zW / 2;
  const objet = (type, coordinates, properties) => ({ type: "Feature", properties, geometry: { type, coordinates } });
  const obj = objectifCourant();
  const objets = [
    objet(
      "Polygon",
      [
        [
          [-L, -W],
          [L, -W],
          [L, W],
          [-L, W],
          [-L, -W],
        ].map((p) => geo(...p)),
      ],
      { name: "ZMT", axe: P.axe },
    ),
    objet("LineString", [geo(-L - 600, etat.res?.cAx), geo(L, etat.res?.cAx)], { name: "Axe de largage" }),
    objet("Point", geo(obj.x, obj.c), { name: "Objectif" }),
  ];
  for (const u of unitesEngagees())
    if (PR[u]) {
      objets.push(objet("Point", geo(PR[u].x, PR[u].c), { name: "Regroupement " + nomUnite(u), unite: u }));
      if (arrivees[u]?.L.length)
        objets.push(
          objet(
            "LineString",
            arrivees[u].L.map((p) => geo(...p)),
            { name: "Itinéraire " + nomUnite(u), unite: u, arrivee_min: Math.round(arrivees[u].arr / 60) },
          ),
        );
    }
  // Colis récupérables (n = taille de l'équipe, comme l'original)
  for (const c of etat.planCalc?.colis || []) c.absent || objets.push(objet("Point", geo(c.x, c.c2), { name: "Colis " + c.n }));
  return enregistrer(
    "calque_saut.geojson",
    JSON.stringify({ type: "FeatureCollection", features: objets }),
    "application/json",
  );
}

/** Fiche de saut imprimable (fiche_de_saut.html) : unités, colis, avion manquant, ordre de saut par avion. */
export function exporterFiche() {
  const plan = etat.plan;
  const P = etat.reglages;
  const unites = unitesEngagees();
  const arrivees = etat.planCalc?.arrivees || {};
  const colis = etat.planCalc?.colis || [];
  const tableau = (entetes, lignes) =>
    `<table><tr>${entetes.map((e) => `<th>${e}</th>`).join("")}</tr>${lignes.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;
  const parId = new Map(plan.L.map((p) => [p.id, p]));
  return enregistrer(
    "fiche_de_saut.html",
    `<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>Fiche de saut</title><style>body{font:11pt/1.35 "Segoe UI",Arial,sans-serif;max-width:190mm;margin:10mm auto;color:#111}h1{font-size:17pt;margin:0}h2{font-size:12pt;margin:5mm 0 1mm}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:1mm 2mm;text-align:left;font-size:10pt}.s{break-before:page}@page{size:A4;margin:12mm}</style><h1>Fiche de saut</h1><p>Étude pédagogique, ne remplace ni le calcul de l'équipage ni les ordres. ${etat.zone ? echapper(etat.zone.nom) : "Terrain école"}, ${P.zL} × ${P.zW} m, axe ${P.axe}°. ${P.vit} kt, ${P.haut} m, intervalle ${nombre(P.inter, 1)} s. Vent sol ${P.ventDir}° à ${nombre(P.ventSol, 1)} m/s, à la hauteur de largage ${P.ventDirH}° à ${nombre(P.ventHaut, 1)} m/s.</p><h2>Unités</h2>${tableau(
      ["Unité", "Effectif", "Regroupée à " + plan.seuil + " %", "Marche vers l'objectif", "Sur l'objectif"],
      unites.map((u) => [
        echapper(nomUnite(u)),
        effectifUnite(u),
        isFinite(arrivees[u]?.pret) ? heurePlusH(arrivees[u].pret) : "jamais",
        nombre(arrivees[u]?.d) + " m",
        isFinite(arrivees[u]?.arr) ? heurePlusH(arrivees[u].arr) : "jamais",
      ]),
    )}<h2>Colis</h2>${tableau(
      ["Colis", "Avion", "Position", "Unité", "Au regroupement"],
      plan.colis.map((c, k) => [
        echapper(c.n),
        c.av + 1,
        c.pos == "avant" ? "avant les paras" : "après les paras",
        echapper(nomUnite(c.u)),
        !colis[k] || colis[k].absent ? "non récupéré" : heurePlusH(colis[k].rendu),
      ]),
    )}<h2>Si un avion manque</h2>${tableau(
      ["Avion", "Commandement par unité"],
      plan.av.map((_, k) => {
        // Paras présents si l'avion k manque
        const presents = plan.L.filter((p) => !plan.av[k].includes(p.id)).map((p) => ({ p }));
        return [
          k + 1,
          commandement(plan, presents, unites)
            .map((c) => echapper(nomUnite(c.u)) + " : " + echapper(c.present ? c.titulaire?.f : c.releve?.f || "personne"))
            .join(" ; "),
        ];
      }),
    )}${plan.av
      .map(
        (a, k) =>
          `<h2 class="s">Avion ${k + 1} : ordre de saut</h2>${tableau(
            ["Rang", ...(P.portes == 2 ? ["Porte gauche", "Porte droite"] : ["Porte"])],
            Array.from({ length: Math.ceil(a.length / P.portes) }, (_, rang) => [
              rang + 1,
              ...Array.from({ length: P.portes }, (_, porte) => {
                const p = parId.get(a[rang * P.portes + porte]);
                return p ? echapper(p.f) + " (" + echapper(p.u) + ")" : "";
              }),
            ]),
          )}`,
      )
      .join("")}</html>`,
    "text/html",
  );
}

/** Exports de l'onglet Échanger, par valeur de data-x [gA]. */
export const EXPORTS = {
  plan: exporterPlan,
  csv: exporterOrdreDeSaut,
  geo: exporterGeoJSON,
  fiche: exporterFiche,
};
