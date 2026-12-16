// Test de bout en bout du moteur : calculer() avec un plan (effectif par défaut, 2 avions)
// doit reproduire la chaîne d'origine (avant -> kc avec crochet -> dc, fc, Nc, Pc),
// exécutée dans un contexte vm sur app1_raw.js, sur le terrain école et sur une zone
// réelle (relief et masque de bois). Lancer : node --test tests/moteur.test.js

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

import { calculer } from "../src/calcul/moteur.js";
import { completerZone, cleZone } from "../src/terrain/cadre.js";
import { zonePourCalcul } from "../src/terrain/echantillon.js";
import { REGLAGES_BASE, GRAINE } from "../src/etat.js";

const SOURCE = "/tmp/claude-0/s/533588691670/re/app1_raw.js";
const disponible = fs.existsSync(SOURCE);
const passer = disponible ? false : "source d'origine absente";

/** Charge les fonctions d'origine dans un contexte vm isolé. */
function chargerOrigine() {
  const src = fs.readFileSync(SOURCE, "utf8").replace(/__DATA\d+__/g, '""');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src + ";this.__o={kc,bU,VU,qU,JU,vp,fU,Tc,PU,dc,Nc,fc,Pc,PE}", ctx);
  return ctx.__o;
}
const O = disponible ? chargerOrigine() : null;

/** Forme comparable entre contextes : Infinity, NaN, tableaux typés. */
const forme = (v) =>
  JSON.parse(
    JSON.stringify(v, (k, x) => {
      if (typeof x == "number" && !Number.isFinite(x)) return "#" + String(x);
      if (ArrayBuffer.isView(x)) return Array.from(x);
      return x;
    }),
  );

/** Zone factice avec relief marqué et masque de bois (comme une zone IGN décodée). */
function zoneFactice() {
  const la = 43.05, lo = 0.42, hla = 0.0225, hlo = 0.0313;
  const lats = [], lons = [];
  for (let k = 0; k < 13; k++) {
    lats.push(la + hla * (1 - (2 * k) / 12));
    lons.push(lo - hlo * (1 - (2 * k) / 12));
  }
  const z = lats.map((_, i) => lons.map((_, j) => 600 + 40 * Math.sin(i * 0.9 + j * 0.4) + 9 * i - 6 * j));
  const bits = new Uint8Array(250000);
  for (let l = 0; l < 500; l++)
    for (let c = 0; c < 500; c++) bits[l * 500 + c] = Math.sin(c / 23) * Math.cos(l / 31) > 0.45 ? 1 : 0;
  return completerZone({ nom: "Factice", la, lo, hla, hlo, z, lats, lons, bits });
}

/** Plan par défaut d'origine (A de eC) ; objectif résolu comme h(). */
function planDefaut(P, cle, modif = {}) {
  const L = O.VU(),
    ordre = O.qU(L);
  const B = {
    L, Lall: L, actifs: null, nAv: 2, mode: "equilibre", ordre,
    av: O.JU(L, 2, "equilibre", ordre, 2), abs: [], cote: "gauche", main: {}, bl: 2, eg: 3,
    colis: O.vp.map((c) => ({ ...c })), obj: null, T: 15, pa: 400, pi: 200, seuil: 80,
    tenu: null, vol: 45, emb: 60, asl: 30, ...modif,
  };
  B.obj = { x: P.zL / 2 + 700, c: -P.zW / 2 - 900, z: cle };
  return JSON.parse(JSON.stringify(B));
}

/** Chaîne d'origine : Xt (avant, bU, alt, kc + crochet) puis apres (dc, fc, Nc, Pc). */
function chaineOrigine(BA, B, NB, graine, nTirages = 24) {
  const U = () => B.ordre.filter((u) => B.L.some((p) => p.u == u));
  const I = (u) => B.L.filter((p) => !u || p.u == u).length;
  // avant (R)
  BA.avions = B.av.length;
  BA.paras = Math.max(2, ...B.av.map((a) => a.length));
  const JB = O.bU(BA, NB);
  BA.alt = JB.ref;
  let i = {};
  const crochet = (m) => {
    m = O.fU(m, B);
    i = O.Tc(m, B, BA, U());
    for (const d of m) O.PU(d, i[d.p.u], BA);
    return m;
  };
  const R = O.kc(BA, graine, JB.z ? JB.ter : null, JB.bois, crochet);
  // apres (F)
  const g = R.N ? O.dc(BA, B, i, U(), JB.z ? JB.ter : null, JB.bois, graine, nTirages) : [];
  const V = B.obj;
  const a = O.fc(
    V,
    JB.ter,
    JB.bois,
    (T, aA) => {
      if (!JB.F) return true;
      const [AA, CA] = JB.F.en(T, aA);
      return Math.abs(AA) < 2450 && Math.abs(CA) < 2450;
    },
    BA.marche,
    BA.nuit,
  );
  const n = {};
  for (const T of U())
    if (i[T]) {
      const r = a(i[T].x, i[T].c),
        pret = O.Nc(g, T, B.seuil / 100, I(T));
      n[T] = { ...(r || { t: 1 / 0, d: 0, mont: 0, L: [] }), pret, arr: pret + (r ? r.t : 1 / 0) };
    }
  const Q = O.Pc(R.J, B, BA, R.V, i);
  return { res: R, PR: i, arrivees: n, colis: Q, tirages: g };
}

const CHAMPS = ["N", "nOk", "nArb", "need", "needW", "maxN", "pass", "tOut", "tLand", "t50", "t80", "t100",
  "vz", "vImp", "hO", "der", "pres", "dmin", "xV", "cAx", "Ls", "V"];

/** Compare la sortie du moteur à la chaîne d'origine (égalité stricte). */
function comparer(sortie, attendu, nom) {
  const { res, planCalc } = sortie;
  for (const k of CHAMPS) assert.ok(Object.is(res[k], attendu.res[k]), `${nom} : ${k} ${res[k]} ≠ ${attendu.res[k]}`);
  assert.deepEqual(forme(res.nom), forme(attendu.res.nom), `${nom} : nom`);
  assert.deepEqual(forme(res.lim), forme(attendu.res.lim), `${nom} : lim`);
  assert.deepEqual(forme(res.R), forme(attendu.res.R), `${nom} : R`);
  assert.deepEqual(forme(res.tl), forme(attendu.res.tl), `${nom} : tl`);
  assert.deepEqual(forme(res.tr), forme(attendu.res.tr), `${nom} : tr`);
  // Sauts complets (trajectoires, affectation, regroupement)
  assert.deepEqual(forme(res.J), forme(attendu.res.J), `${nom} : J`);
  assert.deepEqual(forme(planCalc.PR), forme(attendu.PR), `${nom} : PR`);
  assert.deepEqual(forme(planCalc.arrivees), forme(attendu.arrivees), `${nom} : arrivées`);
  assert.deepEqual(forme(planCalc.colis), forme(attendu.colis), `${nom} : colis`);
  const compacts = attendu.tirages.map((t) => t.map((s) => ({ id: s.p.id, u: s.p.u, perdu: s.perdu, tr: s.tr })));
  assert.deepEqual(forme(planCalc.tirages), forme(compacts), `${nom} : tirages`);
}

const CAS = [
  ["école, plan par défaut", "ecole", {}, {}, GRAINE],
  ["école, couche de vent, avion manquant", "ecole", { couche: true, cVit: 10, cDir: 200, vise: "centre" }, { abs: [1], seuil: 60, cote: "droite" }, 13],
  ["zone réelle (relief + bois), plan par défaut", "zone", { zone: "libre", axe: 37, cE: 150, cN: -220 }, {}, GRAINE],
  ["zone réelle, nuit, regroupement sur l'axe", "zone", { zone: "libre", axe: 250, nuit: true, marche: 3 }, { cote: "axe", seuil: 100 }, 29],
];

for (const [nom, terrain, reglages, modif, graine] of CAS) {
  test(`calculer() avec plan = chaîne d'origine : ${nom}`, { skip: passer }, () => {
    const zone = terrain == "zone" ? zoneFactice() : null;
    // alt laissé à 0 : le moteur doit le poser lui-même (BA.alt = JB.ref de Xt).
    const params = { ...REGLAGES_BASE, ...reglages, alt: 0, nuit: !!reglages.nuit };
    const B = planDefaut(params, cleZone(params, zone), modif);
    const attendu = chaineOrigine({ ...params }, structuredClone(B), zone, graine);
    const sortie = calculer({ params: { ...params }, graine, zone: zonePourCalcul(zone), plan: structuredClone(B), tirages: 24 });
    comparer(sortie, attendu, nom);
    if (zone) assert.ok(attendu.res.nArb > 0 && attendu.res.R && sortie.res.nArb == attendu.res.nArb, "bois présents");

    // Calcul rapide (6 tirages) : mêmes tirages que l'origine avec a = 6.
    const rapide = calculer({ params: { ...params }, graine, zone: zonePourCalcul(zone), plan: structuredClone(B), tirages: 6 });
    const attendu6 = chaineOrigine({ ...params }, structuredClone(B), zone, graine, 6);
    comparer(rapide, attendu6, nom + " (6 tirages)");
  });
}

test("calculer() : le plan et les réglages transmis ne sont pas modifiés", { skip: passer }, () => {
  const params = { ...REGLAGES_BASE, alt: 0, nuit: false };
  const B = planDefaut(params, cleZone(params, null));
  const p0 = JSON.stringify(params),
    b0 = JSON.stringify(B);
  calculer({ params, graine: GRAINE, zone: null, plan: B, tirages: 6 });
  assert.equal(JSON.stringify(params), p0);
  assert.equal(JSON.stringify(B), b0);
});
