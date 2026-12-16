// Onglet Aéronefs : appareil de la colonne, nombre d'avions, appareil et configuration
// avion par avion, cabines (sièges, câbles, cadences, normes), chargement automatique,
// glisser-déposer et plan de chargement. Regroupe l'ancien onglet Cabines et la partie
// avions de l'ancien onglet Effectifs (renderEff et renderCab d'ext.js).

import { etat } from "../../etat.js";
import { $, echapper } from "../../ui/outils.js";
import { changerReglage } from "../../ui/reglages.js";
import { AERONEFS, MAX_AVIONS, CAPACITE_A400M, CADENCES, estC130, cabineA400MOrigine } from "../../donnees/aeronefs.js";
import {
  apresConfig,
  capaciteMax,
  carteSieges,
  configA400M,
  configurerA400M,
  dessinerParking,
  echangerPlaces,
  etatCabines,
  exporterPlanChargement,
  modeAvion,
  normes,
  places,
  placerDansSieges,
  sansSiege,
  typeAvion,
  typeColonne,
} from "../cabines.js";
import { capaciteZone, couleurSection, majPlan, nomUnite, recalculerPlan, rendre, sauverPlanCourant } from "../plan.js";

/**
 * Change l'appareil de toute la colonne : types et configurations remis à zéro,
 * vitesse et cadence du type, nombre d'avions suffisant, puis nouvelle répartition [changerAvion].
 * @param {string} type identifiant dans AERONEFS
 */
export function changerAppareil(type) {
  const plan = etat.plan;
  if (!AERONEFS[type]) return;
  plan.typeAv = type;
  plan.avType = Array(MAX_AVIONS).fill(type);
  plan.avMode = Array(MAX_AVIONS).fill("eq");
  plan.cabOff = {};
  if (type == "A400M") plan.cab = cabineA400MOrigine();
  changerReglage("vit", AERONEFS[type].vit);
  changerReglage("inter", AERONEFS[type].inter);
  const cap = places(0);
  plan.nAv = Math.min(MAX_AVIONS, Math.max(plan.nAv, Math.ceil(plan.L.length / Math.max(1, cap))));
  majPlan();
}

/**
 * Change l'appareil ou la configuration (« eq » / « neq ») de l'avion k, replace les paras et recalcule [changerAvionK].
 * @param {number} k
 * @param {string|null} type
 * @param {string} [mode]
 */
export function changerAppareilAvion(k, type, mode) {
  const plan = etat.plan;
  plan.avType ??= Array(MAX_AVIONS).fill(typeColonne());
  plan.avMode ??= Array(MAX_AVIONS).fill("eq");
  if (type) plan.avType[k] = type;
  if (mode) plan.avMode[k] = mode;
  if (plan.cabOff) delete plan.cabOff[k];
  placerDansSieges();
  recalculerPlan();
}

// Partie avions de l'ancien onglet Effectifs : appareil, nombre d'avions, capacité
function contenuColonne() {
  const plan = etat.plan,
    n = plan.L.length,
    na = plan.nAv,
    moy = Math.round(n / na),
    mx = capaciteZone(),
    ty = typeColonne();
  return (
    `<h3>Appareil de la colonne</h3><div class="sg">${Object.entries(AERONEFS)
      .map(([k, a]) => `<button data-avt="${k}" aria-pressed="${k == ty}">${a.court}</button>`)
      .join("")}</div>` +
    `<h3>Avions <small>nombre d'avions dans la colonne</small></h3><div class="sg">${Array.from(
      { length: MAX_AVIONS },
      (_, i) => `<button data-s="nAv" data-v="${i + 1}" aria-pressed="${na == i + 1}">${i + 1}</button>`,
    ).join("")}</div>
  <table style="margin-top:10px"><tr><td>Paras engagés</td><td>${n} sur ${plan.Lall.length}</td></tr><tr><td>Paras par avion (moyenne)</td><td>${moy}</td></tr><tr><td>Capacité d'un avion</td><td>${capaciteMax() || CAPACITE_A400M} sièges actifs</td></tr></table>` +
    (mx && plan.av.some((a) => a.filter(Boolean).length > mx)
      ? `<p class="al">La ZMT accepte ${mx} paras par avion et par passage : un avion en porte davantage.</p>`
      : "") +
    (na > 1 && moy < 8 ? `<p class="al">Très peu de paras par avion : réduis le nombre d'avions.</p>` : "") +
    `<p class="h f">Le nombre d'avions agit sur toute la planification.</p>`
  );
}

// Ancien onglet Cabines [renderCab]
function contenuCabines() {
  const plan = etat.plan,
    cf = configA400M(),
    pm = new Map(plan.L.map((p) => [p.id, p])),
    us = plan.ordre.filter((u) => plan.L.some((p) => p.u == u)),
    na = sansSiege(),
    a4 = plan.av.some((_, k) => typeAvion(k) == "A400M"),
    tot = cf.cables.reduce((a, x) => a + x.n, 0),
    nr = normes(),
    { sel, mode, message } = etatCabines;
  let selTxt = "";
  if (sel) {
    const id = plan.av[sel.k]?.[sel.i] || null,
      p = id && pm.get(id),
      s = carteSieges(sel.k).r.get(sel.i);
    selTxt = `<p class="al ok">${p ? `<b>${echapper(p.f)}</b>, ${echapper(nomUnite(p.u))}` : "Place libre"} — avion ${sel.k + 1}${s ? `, câble ${s.c}, siège ${s.n}` : ", sans siège"}. Touche une autre place pour échanger. <button class="bt" id="csx" style="min-height:28px;padding:2px 8px">Annuler</button></p>`;
  }
  const types = [...new Set(plan.av.map((_, k) => typeAvion(k)))];
  return `<h3>Cabines <small>vue de dessus, porte vers le bas</small></h3>
  ${types.map((t) => `<p class="h f"><b>${echapper(AERONEFS[t].nom)}</b> : ${echapper(AERONEFS[t].src)}</p>`).join("")}
  <h3>Appareil de chaque avion</h3><div class="mp avs"><b>Avion</b><b>Appareil</b><b>Configuration</b><b>Places</b>${plan.av
    .map((_, k) => {
      const t = typeAvion(k);
      return `<span>${k + 1}</span><select class="tx" data-avk="${k}" aria-label="Appareil de l'avion ${k + 1}">${Object.entries(
        AERONEFS,
      )
        .map(([id, a]) => `<option value="${id}"${id == t ? " selected" : ""}>${a.court}</option>`)
        .join("")}</select>${
        estC130(t)
          ? `<select class="tx" data-avm="${k}" aria-label="Configuration de l'avion ${k + 1}"><option value="eq"${modeAvion(k) == "eq" ? " selected" : ""}>OA équipés</option><option value="neq"${modeAvion(k) == "neq" ? " selected" : ""}>OA/OR non équipés</option></select>`
          : "<span class='h'>—</span>"
      }<span>${places(k)}</span>`;
    })
    .join("")}</div>
  <p class="h f">Un changement d'appareil garde la vitesse et la cadence de la colonne (une seule vitesse pour tous les avions).</p>
  ${!a4 ? "" : `<div class="f"><span>A400M : configuration de la cabine</span><div class="sg"><button data-ct="tap" aria-pressed="${cf.cables.every((x) => x.n == (x.c ? 30 : 28))}">Parachutage complet (116)</button><button data-ct="mixte" aria-pressed="${cf.cables.every((x) => x.n == (x.c ? 0 : 28))}">Sans rangées centrales (56)</button></div></div>`}
  <div class="f"><span>Cadence de sortie (normes ETAP)</span><div class="sg">${CADENCES.map(([v, l]) => `<button data-cad="${v}" aria-pressed="${etat.reglages.inter == v}">${l}</button>`).join("")}</div></div>
  ${nr.map((x) => `<p class="al">${echapper(x)}</p>`).join("")}
  <div class="f"><span>Action sur les sièges</span><div class="sg"><button data-cm="move" aria-pressed="${mode == "move"}">Déplacer les paras</button><button data-cm="seat" aria-pressed="${mode == "seat"}">Activer ou désactiver</button></div></div>
  ${selTxt}${message ? `<p class="al">${echapper(message)}</p>` : ""}
  <div class="row f"><button class="bt" id="cauto">Chargement automatique</button><button class="bt" id="cexp">Plan de chargement (Excel)</button></div>
  <div id="cabmap"></div>
  <h3>Remplissage par section</h3><table><tr><th>Section</th>${plan.av.map((_, k) => `<th>Av. ${k + 1}</th>`).join("")}</tr>${us
    .map(
      (u) =>
        `<tr><td><i class="pu" style="background:${couleurSection(u)}"></i>${echapper(nomUnite(u))}</td>${plan.av.map((a) => `<td>${a.filter((id) => pm.get(id)?.u == u).length || ""}</td>`).join("")}</tr>`,
    )
    .join(
      "",
    )}<tr><td>Sièges libres</td>${plan.av.map((a, k) => `<td>${places(k) - a.filter((id, i) => id && carteSieges(k).r.has(i)).length}</td>`).join("")}</tr></table>
  ${
    na.length
      ? `<h3>Sans siège <small>${na.length}</small></h3><div class="row">${na
          .map((x) => {
            const p = pm.get(x.id);
            return `<button class="bt" data-uns="${x.k}|${x.i}" aria-pressed="${!!sel && sel.k == x.k && sel.i == x.i}">${echapper(p?.f || "?")} · av. ${x.k + 1}</button>`;
          })
          .join("")}</div>`
      : ""
  }
  ${
    !a4
      ? ""
      : `<h3>Câbles de l'A400M <small>${tot} places par avion${tot > 116 ? " — au-delà des 116 certifiés" : ""}</small></h3>
  <div class="mp cbl"><b>Câble</b><b>Nom</b><b>Porte</b><b>Sièges</b>${cf.cables
    .map(
      (x, i) =>
        `<span>${echapper(x.id)}</span><input class="tx" data-cc="${i},nom" value="${echapper(x.nom)}" maxlength="24" aria-label="Nom du câble ${echapper(x.id)}"><select class="tx" data-cc="${i},porte" aria-label="Porte du câble ${echapper(x.id)}"><option value="0"${x.porte == 0 ? " selected" : ""}>Gauche</option><option value="1"${x.porte == 1 ? " selected" : ""}>Droite</option></select><input class="tx" type="number" min="0" max="60" data-cc="${i},n" value="${x.n}" aria-label="Sièges du câble ${echapper(x.id)}">`,
    )
    .join("")}</div>`
  }
  <div class="f"><span>Ordre de sortie à chaque porte</span><div class="sg"><button data-cs="suite" aria-pressed="${cf.seq != "alterne"}">Un câble après l'autre</button><button data-cs="alterne" aria-pressed="${cf.seq == "alterne"}">Les câbles en alternance</button></div></div>
  <p class="h">${etat.reglages.portes == 1 ? "Une seule porte utilisée (onglet Largage) : tous les câbles sortent par la même porte." : "Deux portes : la sortie alterne gauche et droite, comme dans la simulation."} En mode « Activer ou désactiver », touche un siège ou le nom d'un câble. Le chargement automatique remplace les déplacements faits à la main. Sur C-130, le dessin suit les plans de soute ETAP : jaune, lot de bord ; croix, place condamnée.</p>`;
}

// Contenu complet de #aerx
const contenu = () => contenuColonne() + contenuCabines();

/** Redessine #aerx (appareils, cabines, câbles) puis le parking [renderCab]. */
export function rafraichirAeronefs() {
  const c = $("#aerx");
  if (!c) return;
  c.innerHTML = contenu();
  dessinerParking();
}

// Champs de l'onglet : appareil et configuration par avion, câbles de l'A400M [cabChange]
function changementCabines(t) {
  if (t.dataset.avk) {
    changerAppareilAvion(+t.dataset.avk, t.value);
    return;
  }
  if (t.dataset.avm) {
    changerAppareilAvion(+t.dataset.avm, null, t.value);
    return;
  }
  if (!t.dataset.cc) return;
  const [i, k] = t.dataset.cc.split(","),
    x = configA400M().cables[+i];
  if (!x) return;
  if (k == "n") x.n = Math.max(0, Math.min(60, parseInt(t.value) || 0));
  else if (k == "porte") x.porte = +t.value;
  else x.nom = t.value.trim().slice(0, 24) || x.id;
  // Un nom de câble ne change pas le chargement : simple enregistrement
  if (k == "nom") {
    sauverPlanCourant();
    return;
  }
  apresConfig();
}

/** Onglet Aéronefs. */
export const onglet = {
  id: "aer",
  titre: "Aéronefs",
  besoinCalcul: false,

  // Le parking est dessiné ensuite par apresRenduOnglet("aer")
  rendu() {
    return `<div id="aerx">${contenu()}</div>`;
  },

  // Boutons de l'onglet [libClic (data-avt), cabBouton]
  clic(b) {
    const d = b.dataset;
    if (d.avt) {
      changerAppareil(d.avt);
      return true;
    }
    if (d.cm) {
      etatCabines.mode = d.cm;
      etatCabines.sel = null;
      etatCabines.message = "";
      rafraichirAeronefs();
      return true;
    }
    if (d.cs) {
      configA400M().seq = d.cs;
      apresConfig();
      return true;
    }
    if (d.cad) {
      changerReglage("inter", +d.cad);
      setTimeout(() => rendre(), 200);
      return true;
    }
    if (d.ct) {
      configurerA400M(d.ct);
      return true;
    }
    if (d.uns) {
      const [k, i] = d.uns.split("|").map(Number);
      const sel = etatCabines.sel;
      if (sel && !(sel.k == k && sel.i == i)) {
        echangerPlaces(sel, { k, i });
        return true;
      }
      etatCabines.sel = sel ? null : { k, i };
      rafraichirAeronefs();
      return true;
    }
    if (b.id == "csx") {
      etatCabines.sel = null;
      rafraichirAeronefs();
      return true;
    }
    if (b.id == "cauto") {
      etatCabines.sel = null;
      etatCabines.message = "";
      majPlan();
      return true;
    }
    if (b.id == "cexp") {
      exporterPlanChargement();
      return true;
    }
    return false;
  },

  // Traitement différé, comme l'original (setTimeout dans l'écouteur change)
  changement(cible) {
    setTimeout(() => changementCabines(cible), 0);
  },
};
