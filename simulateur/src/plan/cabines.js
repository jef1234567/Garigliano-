// Cabines des avions : appareils de la colonne, sièges et câbles, placement des paras
// dans les sièges, glisser-déposer, dessin du parking, normes ETAP et plan de chargement.
// Repris du module lisible ajouté à l'original (ext.js, parties « types d'avions » et « cabines »).

import { etat } from "../etat.js";
import { $, echapper, telechargerSimple } from "../ui/outils.js";
import { AERONEFS, CAPACITE_A400M, plage, estC130, cabineA400MOrigine } from "../donnees/aeronefs.js";
import { ROLES } from "../donnees/modeles.js";
import { couleurSection, nomUnite, recalculerPlan, rendre } from "./plan.js";
import { rafraichirAeronefs } from "./onglets/aeronefs.js";

/**
 * État de l'onglet Aéronefs partagé avec le dessin : mode d'action sur les sièges
 * ("move" ou "seat"), place sélectionnée {k, i} ou null, message [cabMode, sel, cabMsg].
 */
export const etatCabines = { mode: "move", sel: null, message: "" };

/* ---------- appareils ---------- */

/** Appareil de la colonne : plan.typeAv s'il est connu, sinon "A400M" [typeAv]. */
export function typeColonne() {
  const t = etat.plan.typeAv;
  return AERONEFS[t] ? t : "A400M";
}

/**
 * Appareil de l'avion k [typeK].
 * @param {number} k
 */
export function typeAvion(k) {
  const t = etat.plan.avType?.[k];
  return AERONEFS[t] ? t : typeColonne();
}

/**
 * Configuration de l'avion k : "eq" (équipés) ou "neq" (non équipés) ; toujours "neq" hors C-130 [modeK].
 * @param {number} k
 */
export function modeAvion(k) {
  if (!estC130(typeAvion(k))) return "neq";
  return etat.plan.avMode?.[k] == "neq" ? "neq" : "eq";
}

/** Capacité retenue pour le nombre minimal d'avions (116 au moins si la colonne est en A400M) [X.capType]. */
export const capaciteType = () =>
  Math.max(
    1,
    ...Array.from({ length: etat.plan.nAv || 1 }, (_, k) => places(k)),
    typeColonne() == "A400M" ? CAPACITE_A400M : 0,
  ) || CAPACITE_A400M;

/** Plus grand nombre de sièges actifs d'un avion de la colonne [X.cap]. */
export const capaciteMax = () => Math.max(1, ...Array.from({ length: etat.plan.nAv || 1 }, (_, k) => places(k)));

/* ---------- cabine de l'A400M ---------- */

/** Configuration de cabine A400M du plan, créée ou migrée (v2 : 28 / 30 / 30 / 28) si besoin [cfg]. */
export function configA400M() {
  const plan = etat.plan;
  if (!plan.cab || !Array.isArray(plan.cab.cables) || (plan.cab.type && plan.cab.type != "A400M"))
    plan.cab = cabineA400MOrigine();
  if (!plan.cab.v) {
    if (plan.cab.cables.every((x) => x.n == 29)) plan.cab.cables.forEach((x) => (x.n = /2$/.test(x.id) ? 30 : 28));
    plan.cab.cables.forEach((x) => (x.c ??= /2$/.test(x.id) ? 1 : 0));
    plan.cab.v = 2;
  }
  plan.cabOff ??= {};
  return plan.cab;
}

/**
 * Parachutage complet (« tap », 116) ou sans rangées centrales (« mixte », 56) [configType].
 * @param {string} type
 */
export function configurerA400M(type) {
  configA400M().cables.forEach((x) => (x.n = x.c ? (type == "mixte" ? 0 : 30) : 28));
  apresConfig();
}

// Sièges désactivés de l'avion k : « câble-n » ou « câble-* » [offK]
const siegesInactifs = (k) => new Set(etat.plan.cabOff?.[k] || []);

// 1 ou 2 portes selon les réglages [portes]
const nombrePortes = () => (etat.reglages.portes == 1 ? 1 : 2);

/**
 * Disposition des câbles et sièges de l'avion k : { edit?, seq, lot, x, cables: [{id, nom, porte, col, rows}] } [lay].
 * @param {number} k
 */
export function disposition(k) {
  const T = AERONEFS[typeAvion(k)];
  if (!T.lay) {
    const c = configA400M();
    return {
      edit: 1,
      seq: c.seq,
      lot: {},
      x: {},
      cables: c.cables.map((x, ci) => ({
        id: x.id,
        nom: x.nom,
        porte: x.porte,
        col: x.col ?? ci % 4,
        rows: plage(0, x.n - 1),
      })),
    };
  }
  const L = T.lay[modeAvion(k)] || T.lay.neq,
    ids = Object.keys(T.lay.neq),
    deux = ids.length == 2;
  return {
    seq: etat.plan.cab?.seq || "suite",
    lot: T.lot || {},
    x: T.x || {},
    cables: ids.map((id, ci) => ({
      id,
      nom: deux ? (ci ? "Câble droit" : "Câble gauche") : "Câble " + id,
      porte: deux ? ci : ci < 2 ? 0 : 1,
      col: deux ? (ci ? 3 : 0) : ci,
      rows: L[id] || [],
    })),
  };
}

/**
 * Ordre des sièges actifs par porte : une liste par porte de {c: câble, n: siège} [seqs].
 * @param {number} k
 * @returns {{c: string, n: number}[][]}
 */
export function sequences(k) {
  const c = disposition(k),
    off = siegesInactifs(k);
  const actifs = (cb) =>
    off.has(cb.id + "-*")
      ? []
      : cb.rows
          .map((_, i) => i + 1)
          .filter((n) => !off.has(cb.id + "-" + n))
          .map((n) => ({ c: cb.id, n }));
  const porte = (liste) => {
    const L = liste.map(actifs);
    if (c.seq != "alterne") return L.flat();
    // Câbles en alternance : un siège de chaque câble à tour de rôle
    const o = [];
    for (let i = 0; L.some((x) => i < x.length); i++) L.forEach((x) => x[i] && o.push(x[i]));
    return o;
  };
  return nombrePortes() == 1
    ? [porte(c.cables)]
    : [porte(c.cables.filter((x) => x.porte == 0)), porte(c.cables.filter((x) => x.porte == 1))];
}

/**
 * Correspondance siège ↔ indice dans plan.av[k] [carte].
 * @param {number} k
 * @returns {{S: object[][], m: Map<string, number>, r: Map<number, object>, Pn: number}}
 *   m : « câble-n » → indice ; r : indice → {c, n, d (porte), p (rang à la porte)}
 */
export function carteSieges(k) {
  const S = sequences(k),
    Pn = S.length,
    m = new Map(),
    r = new Map();
  S.forEach((s, d) =>
    s.forEach((x, p) => {
      const i = Pn == 1 ? p : 2 * p + d;
      m.set(x.c + "-" + x.n, i);
      r.set(i, { ...x, d, p });
    }),
  );
  return { S, m, r, Pn };
}

/**
 * Nombre de sièges actifs de l'avion k [places].
 * @param {number} k
 */
export const places = (k) => sequences(k).reduce((a, s) => a + s.length, 0);

/* ---------- placement dans les sièges ---------- */

// Reconstruit l'ordre d'un avion à partir des files par porte (alternance gauche, droite) [bati]
function entrelacer(Q, Pn) {
  if (Pn == 1) return Q[0].slice();
  const n = Math.max(Q[0].length, Q[1].length),
    a = [];
  for (let p = 0; p < n; p++) for (const d of [0, 1]) a[2 * p + d] = Q[d][p] ?? null;
  while (a.length && a[a.length - 1] == null) a.pop();
  return a;
}

// Place les paras de l'avion k (et le surplus reçu) dans ses sièges ; renvoie le surplus.
// garder : met le surplus dans la file la plus courte au lieu de le renvoyer [tasser]
function tasser(k, extra = [], garder = false) {
  const plan = etat.plan,
    { S, Pn } = carteSieges(k),
    av = plan.av[k] || [];
  const Q = Pn == 1 ? [av.filter(Boolean)] : [0, 1].map((d) => av.filter((x, i) => x && i % 2 == d));
  const surplus = [];
  Q.forEach((q, d) => {
    if (q.length > S[d].length) surplus.push(...q.splice(S[d].length));
  });
  surplus.push(...extra);
  Q.forEach((q, d) => {
    while (surplus.length && q.length < S[d].length) q.push(surplus.shift());
  });
  let reste = surplus;
  if (garder && reste.length) {
    Q[Q.length > 1 && Q[1].length < Q[0].length ? 1 : 0].push(...reste);
    reste = [];
  }
  plan.av[k] = entrelacer(Q, Pn);
  return reste;
}

/** Après une répartition automatique : tasse chaque avion dans ses sièges et reporte le surplus [X.apresAuto]. */
export function placerDansSieges() {
  const plan = etat.plan;
  if (!plan.av) return;
  let surplus = [];
  plan.av.forEach((_, k) => (surplus = tasser(k, surplus)));
  if (surplus.length) plan.av.forEach((_, k) => (surplus = tasser(k, surplus)));
  if (surplus.length) tasser(plan.av.length - 1, surplus, true);
}

// Occupant d'une place [occ]
const occupant = (k, i) => etat.plan.av[k]?.[i] || null;

// Écrit une place, en allongeant ou raccourcissant la liste [poser]
function poser(k, i, v) {
  const a = etat.plan.av[k];
  while (a.length <= i) a.push(null);
  a[i] = v;
  while (a.length && a[a.length - 1] == null) a.pop();
}

/**
 * Paras placés hors des sièges actifs [nonAssis].
 * @returns {{k: number, i: number, id: number}[]}
 */
export function sansSiege() {
  const out = [];
  etat.plan.av.forEach((a, k) => {
    const { r } = carteSieges(k);
    a.forEach((id, i) => {
      id && !r.has(i) && out.push({ k, i, id });
    });
  });
  return out;
}

/**
 * Échange deux places {k, i}, puis enregistre et recalcule [echanger].
 * @param {{k: number, i: number}} a
 * @param {{k: number, i: number}} b
 */
export function echangerPlaces(a, b) {
  if (a.k == b.k && a.i == b.i) return;
  const va = occupant(a.k, a.i),
    vb = occupant(b.k, b.i);
  if (!va && !vb) return;
  poser(a.k, a.i, vb);
  poser(b.k, b.i, va);
  etatCabines.sel = null;
  etatCabines.message = "";
  recalculerPlan();
}

/**
 * Active ou désactive un siège (« câble-n ») ou un câble entier (« câble-* ») de l'avion k ;
 * refusé (message) si des paras n'ont plus de siège [basculer].
 * @param {number} k
 * @param {string} cle
 */
export function basculerSiege(k, cle) {
  const plan = etat.plan,
    o = siegesInactifs(k);
  o.has(cle) ? o.delete(cle) : o.add(cle);
  plan.cabOff ??= {};
  const avant = plan.cabOff[k];
  plan.cabOff[k] = [...o];
  const copie = (plan.av[k] || []).slice(),
    surplus = tasser(k);
  if (surplus.length) {
    plan.cabOff[k] = avant;
    plan.av[k] = copie;
    etatCabines.message = `Avion ${k + 1} : plus de siège libre pour ${surplus.length} para${surplus.length > 1 ? "s" : ""}. Déplace-les d'abord vers un autre avion.`;
    return rendre();
  }
  etatCabines.message = "";
  recalculerPlan();
}

/** Après un changement de configuration des cabines : replace les paras puis recalcule [cfgChange]. */
export function apresConfig() {
  placerDansSieges();
  recalculerPlan();
}

// Paras engagés par identifiant [PERS]
const parasParId = () => new Map(etat.plan.L.map((p) => [p.id, p]));

/* ---------- plan de chargement (CSV) ---------- */

/** Télécharge plan_de_chargement.csv : détail par para et récapitulatif pour le chef largueur [exporter, X.csv]. */
export function exporterPlanChargement() {
  const plan = etat.plan,
    pm = parasParId(),
    lignes = [
      [
        "Avion",
        "Appareil",
        "Porte",
        "Câble",
        "Siège",
        "Appel dans le câble",
        "Ordre de sortie à la porte",
        "Fonction",
        "Section",
        "Groupe",
        "Rôle",
      ],
    ],
    // Neutralise les formules dans le tableur
    v = (s) => (/^[=+\-@]/.test(s) ? "'" + s : s);
  let c, nomCable;
  plan.av.forEach((a, k) => {
    c = disposition(k);
    nomCable = (id) => c.cables.find((x) => x.id == id)?.nom || id;
    const { r, Pn } = carteSieges(k),
      appel = {};
    const lig = [];
    a.forEach((id, i) => {
      const p = pm.get(id);
      if (!p) return;
      const s = r.get(i);
      lig.push({ s, p, i });
    });
    lig.sort(
      (x, y) =>
        !x.s - !y.s ||
        (x.s && y.s
          ? c.cables.findIndex((q) => q.id == x.s.c) - c.cables.findIndex((q) => q.id == y.s.c) || x.s.n - y.s.n
          : x.i - y.i),
    );
    lig.forEach(({ s, p, i }) => {
      const porte = Pn == 1 ? "Unique" : s ? (s.d ? "Droite" : "Gauche") : i % 2 ? "Droite" : "Gauche";
      const ap = s ? (appel[s.c] = (appel[s.c] || 0) + 1) : "";
      lignes.push([
        k + 1,
        AERONEFS[typeAvion(k)].court,
        porte,
        s ? nomCable(s.c) + " (" + s.c + ")" : "sans siège",
        s ? s.n : "",
        ap,
        s ? s.p + 1 : "",
        p.f,
        nomUnite(p.u),
        p.g,
        ROLES[p.r] || p.r,
      ]);
    });
  });
  lignes.push(
    [],
    ["Récapitulatif pour le chef largueur"],
    ["Avion", "Appareil", "Porte", "Câble", "Paras", "Sièges actifs"],
  );
  plan.av.forEach((a, k) => {
    c = disposition(k);
    nomCable = (id) => c.cables.find((x) => x.id == id)?.nom || id;
    const ty = AERONEFS[typeAvion(k)].court,
      { r, S, Pn } = carteSieges(k),
      off = siegesInactifs(k),
      par = {},
      tp = {};
    a.forEach((id, i) => {
      const s = r.get(i);
      if (id && pm.get(id) && s) {
        par[s.c] = (par[s.c] || 0) + 1;
        tp[s.d] = (tp[s.d] || 0) + 1;
      }
    });
    c.cables.forEach((cb) => {
      const act = off.has(cb.id + "-*")
        ? 0
        : cb.rows.map((_, j) => j + 1).filter((n) => !off.has(cb.id + "-" + n)).length;
      if (cb.rows.length)
        lignes.push([
          k + 1,
          ty,
          Pn == 1 ? "Unique" : cb.porte ? "Droite" : "Gauche",
          nomCable(cb.id) + " (" + cb.id + ")",
          par[cb.id] || 0,
          act,
        ]);
    });
    S.forEach((s, d) =>
      lignes.push([k + 1, ty, Pn == 1 ? "Unique" : d ? "Droite" : "Gauche", "Total porte", tp[d] || 0, s.length]),
    );
  });
  const texte = "﻿" + lignes.map((l) => l.map((x) => v(String(x ?? "").replace(/;/g, ","))).join(";")).join("\r\n");
  telechargerSimple("plan_de_chargement.csv", texte, "text/csv");
}

/* ---------- dessin du parking ---------- */

// Dimensions du dessin : siège, pas entre rangs, colonnes des câbles, fuselage, espacement des avions
const SW = 22,
  SH = 13,
  PI = 15,
  COLX = [13, 51, 76, 114],
  BW = 150,
  NEZ = 78,
  QUEUE = 74,
  ESP = 320;

// Nombre de rangs de l'avion k, de la colonne [nRang, nRangs]
const nombreRangs = (k) => {
  const c = disposition(k);
  return Math.max(
    1,
    ...c.cables.flatMap((x) => x.rows.map((r) => r + 1)),
    ...Object.values(c.lot)
      .flat()
      .map((r) => r + 1),
  );
};
const rangsColonne = () => Math.max(1, ...etat.plan.av.map((_, k) => nombreRangs(k)));

// SVG d'un avion vu de dessus, à l'abscisse x0 [svgAvion]
function svgAvion(k, x0) {
  const plan = etat.plan,
    c = disposition(k),
    { m } = carteSieges(k),
    off = siegesInactifs(k),
    pm = parasParId(),
    nmax = rangsColonne(),
    y0 = 40,
    yP = y0 + NEZ + nmax * PI,
    H = NEZ + nmax * PI + QUEUE,
    cx = x0 + BW / 2;
  const sel = etatCabines.sel;
  const nb = (plan.av[k] || []).filter(Boolean).length,
    pl = places(k);
  let s =
    `<g data-av="${k}"><path d="M${cx - 110},${y0 + NEZ + nmax * PI * 0.38} L${x0 - 4},${y0 + NEZ + nmax * PI * 0.3} L${x0 + BW + 4},${y0 + NEZ + nmax * PI * 0.3} L${cx + 110},${y0 + NEZ + nmax * PI * 0.38} L${cx + 110},${y0 + NEZ + nmax * PI * 0.5} L${cx - 110},${y0 + NEZ + nmax * PI * 0.5}Z" class="aile"/>` +
    `<path d="M${x0},${y0 + NEZ} C${x0},${y0 + 20} ${cx - 30},${y0} ${cx},${y0} C${cx + 30},${y0} ${x0 + BW},${y0 + 20} ${x0 + BW},${y0 + NEZ} L${x0 + BW},${y0 + H - 30} L${cx + 20},${y0 + H} L${cx - 20},${y0 + H} L${x0},${y0 + H - 30} Z" class="fus"/>` +
    `<text x="${cx}" y="${y0 - 14}" class="tav">Avion ${k + 1}</text><text x="${cx}" y="${y0 + 34}" class="tnb">${nb} / ${pl}</text>` +
    `<rect x="${x0 - 6}" y="${yP - 2}" width="7" height="22" class="porte"/><rect x="${x0 + BW - 1}" y="${yP - 2}" width="7" height="22" class="porte"/><text x="${x0 - 30}" y="${yP + 14}" class="tp">${nombrePortes() == 1 ? "porte" : "porte G"}</text><text x="${x0 + BW + 30}" y="${yP + 14}" class="tp">${nombrePortes() == 1 ? "" : "porte D"}</text>` +
    `<text x="${cx}" y="${y0 + H - 12}" class="tnb">rampe</text><text x="${cx}" y="${y0 + 50}" class="tnb">${AERONEFS[typeAvion(k)].court}</text>${estC130(typeAvion(k)) ? `<text x="${cx}" y="${y0 + 64}" class="tnb">${modeAvion(k) == "eq" ? "équipés" : "non équipés"}</text>` : ""}`;
  // Lots de bord et places condamnées
  c.cables.forEach((cb, ci) => {
    const x = x0 + COLX[cb.col ?? ci % 4];
    (c.lot[cb.id] || []).forEach(
      (r) => (s += `<rect x="${x}" y="${yP - (r + 1) * PI + 2}" width="${SW}" height="${SH}" rx="2" class="lot"/>`),
    );
    if (c.lot[cb.id]?.length) {
      const r = Math.max(...c.lot[cb.id]);
      s += `<text x="${x + SW / 2}" y="${yP - (r + 1) * PI + 11}" class="tl">lot</text>`;
    }
    (c.x[cb.id] || []).forEach((r) => {
      const y = yP - (r + 1) * PI + 2;
      s += `<rect x="${x}" y="${y}" width="${SW}" height="${SH}" class="xc"/><path d="M${x},${y}l${SW},${SH}m0,-${SH}l-${SW},${SH}" class="xl"/>`;
    });
  });
  // Sièges
  c.cables.forEach((cb, ci) => {
    const x = x0 + COLX[cb.col ?? ci % 4],
      tout = off.has(cb.id + "-*");
    let a = 0;
    s += `<text x="${x + SW / 2}" y="${yP - nmax * PI - 6}" class="tc${tout ? " tco" : ""}" data-cab="${k}|${cb.id}">${cb.id}</text>`;
    for (let n = 1; n <= cb.rows.length; n++) {
      const key = cb.id + "-" + n,
        y = yP - (cb.rows[n - 1] + 1) * PI + 2,
        i = m.get(key),
        dis = tout || off.has(key),
        id = i != null ? occupant(k, i) : null,
        p = id && pm.get(id);
      if (p) a++;
      const cl = dis ? "st off" : p ? "st oc" : "st",
        sl = sel && sel.k == k && i != null && sel.i == i;
      s += `<g class="${cl}${sl ? " sel" : ""}${p && p.r == "chef" ? " chef" : ""}" data-seat="${k}|${cb.id}|${n}"><title>${p ? `${echapper(p.f)}, ${echapper(nomUnite(p.u))}${p.g ? " " + echapper(p.g) : ""} — ` : ""}Avion ${k + 1}, câble ${cb.id}, siège ${n}${dis ? " (désactivé)" : p ? "" : " (libre)"}</title><rect x="${x}" y="${y}" width="${SW}" height="${SH}" rx="3" style="${p ? `fill:${couleurSection(p.u)}` : ""}"/>${dis ? `<path d="M${x + 6},${y + 3}l10,7m0,-7l-10,7" class="x"/>` : p ? `<text x="${x + SW / 2}" y="${y + 10}">${a}</text>` : ""}</g>`;
    }
  });
  return s + "</g>";
}

/** Dessine les avions de la colonne dans #park (bureau) ou #cabmap (mobile) [renderPark]. */
export function dessinerParking() {
  const zone = $("#park"),
    mobile = innerWidth <= 900,
    hote = mobile ? $("#cabmap") : zone;
  if (!hote) return;
  const plan = etat.plan,
    nmax = rangsColonne(),
    H = 40 + NEZ + nmax * PI + QUEUE + 30,
    W = Math.max(1, plan.av.length) * ESP + 40;
  hote.innerHTML = `<svg class="parkg" viewBox="0 0 ${W} ${H}" style="width:${W}px;max-width:none;height:auto" role="img" aria-label="Plan de cabine des avions">${Array.from(
    { length: plan.av.length },
    (_, k) =>
      `<line x1="${30 + k * ESP + ESP / 2 - 110}" x2="${30 + k * ESP + ESP / 2 + 110}" y1="${H - 12}" y2="${H - 12}" class="park"/>` +
      svgAvion(k, 30 + k * ESP + (ESP - BW) / 2),
  ).join("")}</svg>`;
}

/* ---------- normes ETAP ---------- */

// Paras par câble et par porte de l'avion k [soaParCable]
function soaParCable(k) {
  const { r } = carteSieges(k),
    par = {},
    pd = {};
  (etat.plan.av[k] || []).forEach((id, i) => {
    const s = r.get(i);
    if (id && s) {
      par[s.c] = (par[s.c] || 0) + 1;
      pd[s.d] = (pd[s.d] || 0) + 1;
    }
  });
  return { par, pd };
}

/**
 * Alertes de normes ETAP : SOA par câble et par porte, porte unique sous 300 m, largeur de ZMT [normes].
 * @returns {string[]}
 */
export function normes() {
  const plan = etat.plan,
    R = etat.reglages,
    out = [];
  plan.av.forEach((_, k) => {
    const T = AERONEFS[typeAvion(k)],
      { par, pd } = soaParCable(k);
    if (T.soaCable)
      for (const c in par)
        if (par[c] > T.soaCable)
          out.push(
            `Avion ${k + 1} (${T.court}) : ${par[c]} SOA sur le câble ${c}, au-delà de ${T.soaCable} par câble.`,
          );
    if (T.soaPorte && nombrePortes() == 2)
      for (const d in pd)
        if (pd[d] > T.soaPorte)
          out.push(
            `Avion ${k + 1} (${T.court}) : ${pd[d]} SOA à la porte ${+d ? "droite" : "gauche"}, au-delà de ${T.soaPorte} par porte.`,
          );
  });
  if (R.haut < 300 && R.portes == 2)
    out.push("Sous 300 m de hauteur, le largage se fait par une seule porte pour tous les aéronefs (normes ETAP).");
  const lmin = Math.max(300, R.haut);
  if (R.zW < lmin)
    out.push(
      `ZMT de ${R.zW} m de large : la largeur minimale est de ${lmin} m (hauteur de largage + 50 m par avion de front supplémentaire, 300 m au moins en ARV).`,
    );
  return out;
}

/* ---------- touches dans le dessin ---------- */

// Touche d'un siège ou d'un nom de câble dans le dessin [cabClic]
function clicCabine(cible) {
  const sg = cible.closest("[data-seat]"),
    cb = cible.closest("[data-cab]");
  if (etatCabines.mode == "seat") {
    if (sg) {
      const [k, c, n] = sg.dataset.seat.split("|");
      basculerSiege(+k, c + "-" + n);
    } else if (cb) {
      const [k, c] = cb.dataset.cab.split("|");
      basculerSiege(+k, c + "-*");
    }
    return;
  }
  if (!sg) return;
  const [k, c, n] = sg.dataset.seat.split("|"),
    i = carteSieges(+k).m.get(c + "-" + n);
  if (i == null) {
    etatCabines.message = "Ce siège est désactivé.";
    return rendre();
  }
  const place = { k: +k, i };
  if (!etatCabines.sel) {
    if (!occupant(place.k, i)) return;
    etatCabines.sel = place;
    rafraichirAeronefs();
    return;
  }
  echangerPlaces(etatCabines.sel, place);
}

// Glisser-déposer en cours (siège de départ) et instant du dernier dépôt [drag, justDrag]
let glisse = null;
let instantDepot = 0;

/** Branche le glisser-déposer et les touches sur les dessins de cabines (.parkg), sur le document [ext.js]. */
export function brancherCabines() {
  document.addEventListener("pointerdown", (e) => {
    const sg = e.target.closest?.("[data-seat]");
    glisse = sg && etatCabines.mode == "move" && e.target.closest(".parkg") ? sg : null;
  });
  document.addEventListener("pointerup", (e) => {
    if (!glisse) return;
    const a = glisse;
    glisse = null;
    const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("[data-seat]");
    if (!b || b == a) return;
    const ka = a.dataset.seat.split("|"),
      kb = b.dataset.seat.split("|"),
      ia = carteSieges(+ka[0]).m.get(ka[1] + "-" + ka[2]),
      ib = carteSieges(+kb[0]).m.get(kb[1] + "-" + kb[2]);
    if (ia == null || ib == null || !occupant(+ka[0], ia)) return;
    e.preventDefault();
    instantDepot = Date.now();
    echangerPlaces({ k: +ka[0], i: ia }, { k: +kb[0], i: ib });
  });
  document.addEventListener("click", (e) => {
    const hote = e.target.closest?.(".parkg");
    if (!hote) return;
    // Le clic qui suit un dépôt n'est pas une touche
    if (Date.now() - instantDepot < 400) return;
    clicCabine(e.target);
  });
}
