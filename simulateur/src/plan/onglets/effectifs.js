// Onglet Effectifs : unités seulement (situations types, sections et leur détail,
// bibliothèque de modèles). Tout ce qui concerne les avions est dans l'onglet Aéronefs.
// Repris de renderEff, renderLib, libClic, libChange et des fonctions de sections d'ext.js,
// et de la bascule d'unité engagée (ap) de l'original.

import { etat } from "../../etat.js";
import { $, echapper } from "../../ui/outils.js";
import { unitesTriees } from "../../calcul/plan/effectif.js";
import { MAX_AVIONS, CAPACITE_A400M } from "../../donnees/aeronefs.js";
import {
  ARMES,
  PREFIXES,
  ROLES,
  SITUATIONS_TYPES,
  ajouterModele,
  bibliotheque,
  dupliquerModele,
  modele,
  modelesOrigine,
  poste,
  resumeRoles,
  retablirModeles,
  sauverBibliotheque,
  supprimerModele,
} from "../../donnees/modeles.js";
import { capaciteType } from "../cabines.js";
import { appliquerNomsUnites, couleurSection, majPlan, nomUnite, rendre, sauverPlanCourant } from "../plan.js";

// État propre à l'onglet : sections dépliées, message, vue bibliothèque, modèle sélectionné
// [ouvert, msgEff, vueLib, modSel]
const ouvert = new Set();
let message = "";
let vueBibliotheque = false;
let modeleChoisi = null;

// Modèle sélectionné par défaut : le deuxième de la bibliothèque, sinon le premier
const choixModele = () => (modeleChoisi ??= bibliotheque()[1]?.id || bibliotheque()[0].id);

// Toutes les unités de l'effectif complet [unites]
const unitesToutes = () => unitesTriees(etat.plan.Lall);

/**
 * Modèle d'une section (plan.types créé avec CDT, S1 à S3 et APP par défaut) [typeU].
 * @param {string} u
 * @returns {string|undefined} identifiant du modèle
 */
export function modeleDeSection(u) {
  const plan = etat.plan;
  plan.types ??= { CDT: "inf-cdt", S1: "inf-cbt", S2: "inf-cbt", S3: "inf-cbt", APP: "inf-app" };
  return plan.types[u];
}

// <optgroup> des modèles par arme [optModeles]
const optionsModeles = (choisi) =>
  Object.entries(ARMES)
    .map(([a, n]) => {
      const ms = bibliotheque().filter((m) => m.arme == a);
      return ms.length
        ? `<optgroup label="${n}">${ms.map((m) => `<option value="${echapper(m.id)}"${m.id == choisi ? " selected" : ""}>${echapper(m.nom)} (${m.postes.length})</option>`).join("")}</optgroup>`
        : "";
    })
    .join("");

/* ---------- modifications de l'effectif ---------- */

/**
 * Après une modification de plan.Lall : unités engagées, paras engagés, ordre, nombre d'avions,
 * regroupements imposés, avions manquants et colis, puis nouvelle répartition [sync].
 */
export function synchroniserEffectif() {
  const plan = etat.plan,
    us = unitesToutes();
  if (plan.actifs) {
    plan.actifs = plan.actifs.filter((u) => us.includes(u));
    if (!plan.actifs.length || plan.actifs.length == us.length) plan.actifs = null;
  }
  plan.L = plan.Lall.filter((p) => !plan.actifs || plan.actifs.includes(p.u));
  plan.ordre = plan.ordre.filter((u) => us.includes(u)).concat(us.filter((u) => !plan.ordre.includes(u)));
  plan.nAv = Math.min(MAX_AVIONS, Math.max(Math.ceil(plan.L.length / capaciteType()), plan.nAv));
  plan.main = {};
  plan.abs = [];
  const presentes = plan.ordre.filter((u) => plan.L.some((p) => p.u == u));
  plan.colis.forEach((c) => {
    presentes.includes(c.u) || (c.u = presentes[0]);
    c.av = Math.min(c.av, plan.nAv - 1);
  });
  majPlan();
}

/**
 * Engage ou désengage une unité (bouton data-un) ; au moins une unité reste engagée [ap].
 * @param {string} u
 */
export function basculerUnite(u) {
  const plan = etat.plan,
    toutes = unitesTriees(plan.Lall),
    engagees = new Set(plan.actifs || toutes);
  if (engagees.has(u)) {
    if (engagees.size < 2) return;
    engagees.delete(u);
  } else engagees.add(u);
  const actifs = toutes.filter((x) => engagees.has(x));
  plan.actifs = actifs.length == toutes.length ? null : actifs;
  plan.L = plan.Lall.filter((p) => engagees.has(p.u));
  plan.ordre = plan.ordre.concat(toutes.filter((x) => !plan.ordre.includes(x)));
  // Capacité 116 codée en dur, comme l'original
  plan.nAv = Math.max(Math.ceil(plan.L.length / 116), plan.nAv);
  plan.main = {};
  plan.abs = [];
  const presentes = () => plan.ordre.filter((x) => plan.L.some((p) => p.u == x));
  plan.colis.forEach((c) => {
    presentes().includes(c.u) || (c.u = presentes()[0]);
    c.av = Math.min(c.av, plan.nAv - 1);
  });
  majPlan();
}

// Paras d'une section construite depuis un modèle, identifiants à partir de id + 1
const parasDuModele = (m, u, id) => {
  const bas = u.toLowerCase();
  return m.postes.map((q) => ({
    id: ++id.v,
    f: q.f,
    u,
    g: q.g || "",
    r: ROLES[q.r] ? q.r : "para",
    b: q.b ? bas + q.b : "",
    s: +q.s || 0,
  }));
};

/**
 * Ajoute une section depuis un modèle de la bibliothèque [ajouterSection].
 * @param {string} idModele
 * @param {string} [nom] nom affiché (sinon nom court du modèle et numéro)
 */
export function ajouterSection(idModele, nom) {
  const plan = etat.plan,
    m = modele(idModele);
  if (!m) return;
  const us = unitesToutes(),
    pre = PREFIXES[m.arme] || "U";
  let n = 1;
  while (us.includes(pre + n)) n++;
  const u = pre + n;
  if (!m.postes.length) {
    message = "Ce modèle ne contient aucun poste.";
    return rendre();
  }
  if (plan.Lall.length + m.postes.length > MAX_AVIONS * CAPACITE_A400M) {
    message = `Impossible : plus de ${MAX_AVIONS * CAPACITE_A400M} paras.`;
    return rendre();
  }
  const L = parasDuModele(m, u, { v: Math.max(0, ...plan.Lall.map((p) => p.id)) });
  modeleDeSection(u);
  const k = Object.values(plan.types).filter((t) => t == idModele).length + 1;
  plan.Lall = plan.Lall.concat(L);
  plan.types[u] = idModele;
  plan.noms = { ...(plan.noms || {}), [u]: nom || m.court + " " + k };
  if (plan.actifs) plan.actifs.push(u);
  message = "";
  appliquerNomsUnites();
  synchroniserEffectif();
}

/**
 * Supprime une section après confirmation ; au moins une section engagée doit rester [retirerSection].
 * @param {string} u
 */
export function retirerSection(u) {
  const plan = etat.plan,
    reste = plan.Lall.filter((p) => p.u != u);
  if (!reste.length || !reste.some((p) => !plan.actifs || plan.actifs.includes(p.u))) {
    message = "Il faut garder au moins une section engagée.";
    return rendre();
  }
  if (!confirm(`Supprimer ${nomUnite(u)} et ses ${plan.Lall.length - reste.length} paras ?`)) return;
  plan.Lall = reste;
  message = "";
  synchroniserEffectif();
}

/**
 * Retire un para ; au moins deux paras doivent rester engagés [retirerPara].
 * @param {number} id
 */
export function retirerPara(id) {
  const plan = etat.plan,
    p = plan.Lall.find((x) => x.id == id);
  if (!p) return;
  if (plan.L.length <= 2 && plan.L.includes(p)) {
    message = "Il faut au moins deux paras engagés.";
    return rendre();
  }
  plan.Lall = plan.Lall.filter((x) => x.id != id);
  message = "";
  synchroniserEffectif();
}

/**
 * Ajoute un para à la fin d'une section [ajouterPara].
 * @param {string} u unité
 * @param {string} f fonction
 * @param {string} r rôle
 * @param {string} g groupe
 */
export function ajouterPara(u, f, r, g) {
  const plan = etat.plan;
  f = f.trim().slice(0, 60);
  if (!f) {
    message = "Indique la fonction du para.";
    return rendre();
  }
  if (plan.Lall.length >= MAX_AVIONS * CAPACITE_A400M) {
    message = `Impossible : plus de ${MAX_AVIONS * CAPACITE_A400M} paras.`;
    return rendre();
  }
  const id = Math.max(0, ...plan.Lall.map((p) => p.id)) + 1,
    i = plan.Lall.map((p) => p.u).lastIndexOf(u);
  plan.Lall = plan.Lall.slice(0, i + 1).concat(
    [{ id, f, u, g: (g || "").trim().slice(0, 30), r: ROLES[r] ? r : "para", b: "", s: 0 }],
    plan.Lall.slice(i + 1),
  );
  message = "";
  synchroniserEffectif();
}

/**
 * Remplace tout l'effectif par une situation type, après confirmation [composer].
 * @param {string} cle c120, c139 ou enu
 */
export function composerSituation(cle) {
  const plan = etat.plan,
    spec = SITUATIONS_TYPES[cle],
    origine = modelesOrigine();
  if (!spec || !confirm("Remplacer tout l'effectif actuel par cette situation ?")) return;
  const compteur = { v: 0 },
    L = [],
    types = {},
    noms = {},
    parPrefixe = {};
  for (const [idModele, n, nom] of spec) {
    const m = modele(idModele) || origine.find((x) => x.id == idModele);
    if (!m) continue;
    for (let j = 1; j <= n; j++) {
      const pre = PREFIXES[m.arme] || "U";
      parPrefixe[pre] = (parPrefixe[pre] || 0) + 1;
      const u = pre + parPrefixe[pre];
      L.push(...parasDuModele(m, u, compteur));
      types[u] = idModele;
      noms[u] = n > 1 ? `${nom} ${j}` : nom;
    }
  }
  plan.Lall = L;
  plan.L = L;
  plan.actifs = null;
  plan.types = types;
  plan.noms = noms;
  plan.ordre = unitesTriees(L);
  plan.main = {};
  plan.abs = [];
  plan.nAv = Math.min(MAX_AVIONS, Math.max(1, Math.ceil(L.length / capaciteType())));
  const us = plan.ordre;
  plan.colis.forEach((c) => {
    us.includes(c.u) || (c.u = us[0]);
    c.av = Math.min(c.av, plan.nAv - 1);
  });
  for (const u in noms) etat.nomsUnites[u] = noms[u];
  ouvert.clear();
  message = `${L.length} paras, ${us.length} éléments, ${plan.nAv} avion${plan.nAv > 1 ? "s" : ""}.`;
  majPlan();
}

/* ---------- rendu ---------- */

// HTML de la bibliothèque de modèles [renderLib]
function renduBibliotheque() {
  const lib = bibliotheque(),
    m = modele(choixModele()) || lib[0];
  modeleChoisi = m.id;
  return `<h3>Bibliothèque de modèles <small>${lib.length} modèles</small></h3><p class="h f">Modèles génériques, à valider et à corriger : les organisations détaillées des régiments ne sont pas publiques. Une modification sert aux sections ajoutées ensuite ; les sections déjà créées ne changent pas.</p>
  <div class="row"><select id="mls" aria-label="Modèle à modifier">${optionsModeles(m.id)}</select></div>
  <div class="row"><button class="bt" id="mln">Nouveau</button><button class="bt" id="mld">Dupliquer</button><button class="bt" id="mlx">Supprimer</button></div>
  <div class="co"><div class="row"><input class="tx" data-mm="nom" value="${echapper(m.nom)}" maxlength="60" aria-label="Nom du modèle"></div>
  <div class="row"><input class="tx" data-mm="court" value="${echapper(m.court)}" maxlength="24" aria-label="Nom court" placeholder="Nom court" style="flex:1 1 120px"><select data-mm="arme" aria-label="Arme" style="flex:1 1 120px">${Object.entries(
    ARMES,
  )
    .map(([a, n]) => `<option value="${a}"${a == m.arme ? " selected" : ""}>${n}</option>`)
    .join("")}</select></div>
  <div class="row"><input class="tx" data-mm="desc" value="${echapper(m.desc)}" maxlength="120" aria-label="Description" placeholder="Description"></div>
  <p class="h">${m.postes.length} postes : ${resumeRoles(m.postes)}</p></div>
  <div class="mp"><b>Fonction</b><b>Groupe</b><b>Rôle</b><b>Binôme</b><b>Rang</b><b></b>${m.postes
    .map(
      (q, i) =>
        `<input class="tx" data-mp="${i},f" value="${echapper(q.f)}" maxlength="60" aria-label="Fonction"><input class="tx" data-mp="${i},g" value="${echapper(q.g)}" maxlength="30" aria-label="Groupe"><select class="tx" data-mp="${i},r" aria-label="Rôle">${Object.entries(
          ROLES,
        )
          .map(([k, v]) => `<option value="${k}"${k == q.r ? " selected" : ""}>${v}</option>`)
          .join(
            "",
          )}</select><input class="tx" data-mp="${i},b" value="${echapper(q.b)}" maxlength="12" aria-label="Binôme" title="Même code = sautent ensemble"><input class="tx" data-mp="${i},s" value="${q.s || ""}" inputmode="numeric" maxlength="2" aria-label="Rang de commandement" title="1 = titulaire, 2 = son remplaçant…"><button class="bt" data-mpd="${i}" aria-label="Retirer ${echapper(q.f)}">✕</button>`,
    )
    .join("")}</div>
  <div class="row f"><button class="bt" id="mpa">Ajouter un poste</button></div>
  <div class="row f"><button class="bt" id="mlo">Revenir aux effectifs</button><button class="bt" id="mlr">Rétablir les modèles d'origine</button></div>`;
}

// HTML d'une section : nom, résumé, boutons, détail éventuel
function renduSection(u, actives) {
  const plan = etat.plan,
    L = plan.Lall.filter((p) => p.u == u),
    on = actives.includes(u),
    op = ouvert.has(u),
    m = modele(modeleDeSection(u)),
    groupes = [...new Set(L.map((p) => p.g).filter(Boolean))];
  return (
    `<div class="co"><div class="row" style="align-items:center"><i class="pu" style="background:${couleurSection(u)}"></i><input class="tx" data-ren="${echapper(u)}" value="${echapper(nomUnite(u))}" maxlength="30" aria-label="Nom de la section"><span style="white-space:nowrap">${L.length} paras</span></div>
    <p class="h" style="margin:0 0 8px">${m ? `${ARMES[m.arme]} · ${echapper(m.nom)}` : "Type libre"}<br>${resumeRoles(L)}${groupes.length ? ` · ${groupes.length} élément${groupes.length > 1 ? "s" : ""} : ${echapper(groupes.join(", "))}` : ""}</p>
    <div class="row"><button class="bt" data-un="${echapper(u)}" aria-pressed="${on}">${on ? "Engagée" : "Non engagée"}</button><button class="bt" data-det="${echapper(u)}" aria-expanded="${op}">${op ? "Masquer le détail" : "Détail"}</button><button class="bt" data-del="${echapper(u)}">Supprimer</button></div>` +
    (op
      ? `<table><tr><th>Fonction</th><th>Groupe</th><th>Rôle</th><th></th></tr>${L.map((p) => `<tr><td>${echapper(p.f)}</td><td>${echapper(p.g)}</td><td>${ROLES[p.r] || p.r}</td><td><button class="bt" data-rm="${p.id}" aria-label="Retirer ${echapper(p.f)}" style="min-height:28px;padding:2px 8px">✕</button></td></tr>`).join("")}</table>
      <div class="row"><input class="tx" id="nf-${echapper(u)}" placeholder="Fonction du para" maxlength="60" aria-label="Fonction du nouveau para"><input class="tx" id="ng-${echapper(u)}" placeholder="Groupe" maxlength="30" aria-label="Groupe" style="flex:0 1 90px"><select id="nr-${echapper(u)}" aria-label="Rôle">${Object.entries(
        ROLES,
      )
        .map(([k, v]) => `<option value="${k}"${k == "para" ? " selected" : ""}>${v}</option>`)
        .join("")}</select><button class="bt" data-add="${echapper(u)}">Ajouter le para</button></div>`
      : "") +
    `</div>`
  );
}

// Contenu de #effx : bibliothèque, ou effectif, situations types et sections
function contenu() {
  if (vueBibliotheque) return renduBibliotheque();
  const plan = etat.plan,
    us = unitesToutes(),
    actives = plan.actifs || us;
  return (
    `<table style="margin-top:10px"><tr><td>Paras engagés</td><td>${plan.L.length} sur ${plan.Lall.length}</td></tr></table>` +
    `<h3>Situations types <small>remplacent tout l'effectif</small></h3><div class="row"><button class="bt" data-pre="c120">Compagnie (120)</button><button class="bt" data-pre="c139">Compagnie « Au contact » (133)</button><button class="bt" data-pre="enu">GTIA ENU TAP (≈ 720, 7 avions)</button></div><p class="h f">Compositions génériques construites avec la bibliothèque, à titre d'illustration : ce ne sont pas des organisations officielles.</p>` +
    `<h3>Sections <small>${us.length} section${us.length > 1 ? "s" : ""}</small></h3>` +
    us.map((u) => renduSection(u, actives)).join("") +
    `<h3>Ajouter une section</h3><div class="row"><select id="nst" aria-label="Modèle de la section">${optionsModeles(choixModele())}</select></div><div class="row"><input class="tx" id="nsn" placeholder="Nom (facultatif)" maxlength="30" aria-label="Nom de la nouvelle section" style="flex:1 1 140px"><button class="bt" id="nsa">Ajouter</button><button class="bt" id="mlo">Bibliothèque de modèles</button></div>` +
    (message ? `<p class="al">${echapper(message)}</p>` : "") +
    `<p class="h f">Un effectif complet peut aussi se coller dans l'onglet Échanger.</p>`
  );
}

/** Redessine #effx (unités de l'effectif, ou bibliothèque de modèles) [renderEff]. */
export function rafraichirEffectifs() {
  const c = $("#effx");
  if (c) c.innerHTML = contenu();
}

// Boutons de la bibliothèque et des situations types [libClic]
function clicBibliotheque(b) {
  if (b.dataset.pre) {
    composerSituation(b.dataset.pre);
    return true;
  }
  const lib = bibliotheque(),
    m = lib.find((x) => x.id == choixModele());
  if (b.id == "mlo") {
    vueBibliotheque = !vueBibliotheque;
    rafraichirEffectifs();
    return true;
  }
  if (b.id == "mln") modeleChoisi = ajouterModele();
  else if (b.id == "mld") modeleChoisi = dupliquerModele(m.id);
  else if (b.id == "mlx") {
    if (lib.length < 2 || !confirm(`Supprimer le modèle « ${m.nom} » ?`)) return true;
    modeleChoisi = supprimerModele(m.id);
  } else if (b.id == "mlr") {
    if (!confirm("Remplacer toute la bibliothèque par les modèles d'origine ?")) return true;
    modeleChoisi = retablirModeles();
  } else if (b.id == "mpa") m.postes.push(poste("", "Nouveau poste"));
  else if (b.dataset.mpd != null) m.postes.splice(+b.dataset.mpd, 1);
  else return false;
  sauverBibliotheque();
  rafraichirEffectifs();
  return true;
}

// Champs de la bibliothèque et choix du modèle d'une nouvelle section [libChange]
function changementBibliotheque(t) {
  const m = modele(choixModele());
  if (t.id == "mls") {
    modeleChoisi = t.value;
    rafraichirEffectifs();
    return true;
  }
  if (t.id == "nst") {
    modeleChoisi = t.value;
    return true;
  }
  if (t.dataset.mm) {
    m[t.dataset.mm] = t.value.trim() || m[t.dataset.mm];
    sauverBibliotheque();
    if (t.dataset.mm != "desc") rafraichirEffectifs();
    return true;
  }
  if (t.dataset.mp) {
    const [i, k] = t.dataset.mp.split(","),
      q = m.postes[+i];
    if (!q) return true;
    q[k] = k == "s" ? Math.max(0, Math.min(99, parseInt(t.value) || 0)) : t.value.trim();
    sauverBibliotheque();
    if (k == "r" || k == "s") rafraichirEffectifs();
    return true;
  }
  return false;
}

// Renomme une section (plan.noms et noms affichés) [chg, data-ren]
function renommerSection(t) {
  const plan = etat.plan,
    v = t.value.trim().slice(0, 30) || t.dataset.ren;
  plan.noms = { ...(plan.noms || {}), [t.dataset.ren]: v };
  etat.nomsUnites[t.dataset.ren] = v;
  sauverPlanCourant();
  rendre();
}

/** Onglet Effectifs (unités seulement). */
export const onglet = {
  id: "eff",
  titre: "Effectifs",
  besoinCalcul: false,

  rendu() {
    return `<div id="effx">${contenu()}</div>`;
  },

  clic(b) {
    const d = b.dataset;
    if (clicBibliotheque(b)) return true;
    if (d.un) basculerUnite(d.un);
    else if (d.det) {
      ouvert.has(d.det) ? ouvert.delete(d.det) : ouvert.add(d.det);
      rafraichirEffectifs();
    } else if (d.del) retirerSection(d.del);
    else if (d.rm) retirerPara(+d.rm);
    else if (d.add) {
      const u = d.add;
      ajouterPara(u, $("#nf-" + CSS.escape(u)).value, $("#nr-" + CSS.escape(u)).value, $("#ng-" + CSS.escape(u)).value);
    } else if (b.id == "nsa") ajouterSection($("#nst").value, $("#nsn").value.trim().slice(0, 30));
    else return false;
    return true;
  },

  // Traitement différé, comme l'original (setTimeout dans l'écouteur change)
  changement(cible) {
    setTimeout(() => {
      if (changementBibliotheque(cible)) return;
      if (cible.dataset.ren) renommerSection(cible);
    }, 0);
  },

  // Entrée dans « Fonction du para » : ajoute le para
  touche(evt) {
    if (evt.key == "Enter" && evt.target.id?.startsWith("nf-"))
      $("#pp")
        .querySelector(`[data-add="${CSS.escape(evt.target.id.slice(3))}"]`)
        ?.click();
  },
};
