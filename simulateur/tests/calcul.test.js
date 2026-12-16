// Vérifie que le moteur reconstruit donne exactement les mêmes nombres que le code
// d'origine (app1_raw.js chargé dans un contexte vm). Lancer : node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

import { calculerBilan } from "../src/calcul/bilan.js";
import { REGLAGES_BASE, GRAINE } from "../src/etat.js";

const SOURCE = "/tmp/claude-0/s/533588691670/re/app1_raw.js";

/** Charge les fonctions d'origine (sans DOM) dans un contexte isolé. */
function chargerOrigine() {
  const code = fs.readFileSync(SOURCE, "utf8").replace(/__DATA\d+__/g, '""');
  const ctx = { console, Math, Float32Array, Float64Array, Int32Array, Uint8Array, Map, Set, JSON, Array, Object, Number, Infinity, NaN, isFinite, isNaN, Date };
  vm.createContext(ctx);
  vm.runInContext(code + "\n;globalThis.__o = { kc, bU, VU, qU, JU, vp, fU, Tc, PU, dc, Nc, fc, Pc };", ctx);
  return ctx.__o;
}

const origine = fs.existsSync(SOURCE) ? chargerOrigine() : null;

/** Quatre jeux de réglages variés (alt posé comme Xt : terrain école → 0). */
const JEUX = {
  ecole: { ...REGLAGES_BASE },
  couche: {
    ...REGLAGES_BASE,
    couche: true,
    cBas: 80,
    cHaut: 220,
    cDir: 200,
    cVit: 10,
    rafale: 25,
    contre: true,
    vise: "centre",
    comp: "tout",
    prPos: "debut",
    prCote: "axe",
  },
  quatreAvions: {
    ...REGLAGES_BASE,
    avions: 4,
    paras: 40,
    portes: 1,
    gaine: false,
    comp: "non",
    espac: 45,
    prPos: "fin",
    prCote: "droite",
    ventSol: 6,
    ventDir: 20,
  },
  erreurFeuVert: {
    ...REGLAGES_BASE,
    errT: 2,
    errC: 30,
    haut: 400,
    masse: 160,
    niveau: 1,
    nuit: true,
    prLibre: true,
    prX: 100,
    prC: -200,
    vit: 130,
    zL: 1800,
    zW: 450,
    axe: 210,
  },
};
for (const p of Object.values(JEUX)) p.alt = 0;

const CHAMPS = ["N", "nOk", "need", "needW", "maxN", "tOut", "tLand", "t50", "t80", "t100", "vImp", "hO"];

/** Compare deux résultats de bilan champ par champ (égalité stricte). */
function comparerBilans(attendu, obtenu, nom) {
  for (const k of CHAMPS) assert.ok(Object.is(obtenu[k], attendu[k]), `${nom} : ${k} ${obtenu[k]} ≠ ${attendu[k]}`);
  for (const k of ["nArb", "pres", "dmin", "vz", "der", "pass", "xV", "cAx", "Ls", "V"])
    assert.ok(Object.is(obtenu[k], attendu[k]), `${nom} : ${k} ${obtenu[k]} ≠ ${attendu[k]}`);
  assert.deepEqual({ ...obtenu.lim }, { ...attendu.lim }, `${nom} : lim`);
  for (let i = 0; i < 5; i++) {
    assert.ok(Object.is(obtenu.J[i].x, attendu.J[i].x), `${nom} : J[${i}].x`);
    assert.ok(Object.is(obtenu.J[i].c, attendu.J[i].c), `${nom} : J[${i}].c`);
  }
  for (let i = 0; i < attendu.J.length; i++) {
    assert.ok(Object.is(obtenu.J[i].tr, attendu.J[i].tr), `${nom} : J[${i}].tr`);
    assert.equal(obtenu.J[i].rec.length, attendu.J[i].rec.length, `${nom} : J[${i}].rec`);
  }
}

/** Le moteur dépend des volets terrain et calcul-plan : import tenté, test sauté sinon. */
async function importerMoteur() {
  try {
    return await import("../src/calcul/moteur.js");
  } catch (e) {
    return { erreur: e };
  }
}

for (const [nom, params] of Object.entries(JEUX)) {
  test(`calculerBilan = kc d'origine (${nom})`, { skip: !origine && "source d'origine absente" }, () => {
    const terrain = origine.bU(params, null);
    const attendu = origine.kc({ ...params }, GRAINE, null, terrain.bois, null);
    const obtenu = calculerBilan({ ...params }, GRAINE, null, terrain.bois, null);
    comparerBilans(attendu, obtenu, nom);
  });

  test(`calculer() = kc d'origine (${nom})`, async (t) => {
    if (!origine) return t.skip("source d'origine absente");
    const moteur = await importerMoteur();
    if (moteur.erreur) return t.skip("moteur non importable : " + moteur.erreur.message);
    const terrain = origine.bU(params, null);
    const attendu = origine.kc({ ...params }, GRAINE, null, terrain.bois, null);
    const { res, planCalc } = moteur.calculer({ params: { ...params }, graine: GRAINE, zone: null, plan: null, tirages: 24 });
    assert.equal(planCalc, null);
    comparerBilans(attendu, res, nom);
  });
}

/** Enchaînement d'origine avec plan (Xt + avant/crochet/apres de eC), terrain école. */
function origineAvecPlan(BA, B) {
  const o = origine;
  const U = () => B.ordre.filter((u) => B.L.some((p) => p.u == u));
  const I = (u) => B.L.filter((p) => !u || p.u == u).length;
  const P = { ...BA, avions: B.av.length, paras: Math.max(2, ...B.av.map((a) => a.length)) };
  const JB = o.bU(P, null);
  P.alt = JB.ref;
  let i = {};
  const crochet = (m) => {
    m = o.fU(m, B);
    i = o.Tc(m, B, P, U());
    for (const d of m) o.PU(d, i[d.p.u], P);
    return m;
  };
  const R = o.kc(P, GRAINE, null, JB.bois, crochet);
  const g = R.N ? o.dc(P, B, i, U(), null, JB.bois, GRAINE) : [];
  const V = B.obj;
  const a = o.fc(V, JB.ter, JB.bois, () => true, P.marche, P.nuit);
  const n = {};
  for (const T of U())
    if (i[T]) {
      const r = a(i[T].x, i[T].c),
        pret = o.Nc(g, T, B.seuil / 100, I(T));
      n[T] = { ...(r || { t: Infinity, d: 0, mont: 0, L: [] }), pret, arr: pret + (r ? r.t : Infinity) };
    }
  const Q = o.Pc(R.J, B, P, R.V, i);
  return { res: R, PR: i, arrivees: n, colis: Q, tirages: g };
}

/** Plan par défaut de l'original (A de eC), objectif résolu comme h(). */
function planOrigine(params, modif = {}) {
  const o = origine;
  const m = o.VU(),
    d = o.qU(m);
  const B = {
    L: m, Lall: m, actifs: null, nAv: 2, mode: "equilibre", ordre: d,
    av: o.JU(m, 2, "equilibre", d, 2), abs: [], cote: "gauche", main: {}, bl: 2, eg: 3,
    colis: o.vp.map((v) => ({ ...v })), obj: null, T: 15, pa: 400, pi: 200, seuil: 80,
    tenu: null, vol: 45, emb: 60, asl: 30, ...modif,
  };
  B.obj = { x: params.zL / 2 + 700, c: -params.zW / 2 - 900, z: params.zone };
  return JSON.parse(JSON.stringify(B));
}

for (const [nom, params, modif] of [
  ["plan par défaut", JEUX.ecole, {}],
  ["plan, regroupement au centre, avion manquant", JEUX.couche, { cote: "centre", abs: [1], seuil: 60 }],
]) {
  test(`calculer() avec plan = enchaînement d'origine (${nom})`, async (t) => {
    if (!origine) return t.skip("source d'origine absente");
    const moteur = await importerMoteur();
    if (moteur.erreur) return t.skip("moteur non importable : " + moteur.erreur.message);
    const B = planOrigine(params, modif);
    const attendu = origineAvecPlan({ ...params }, JSON.parse(JSON.stringify(B)));
    const { res, planCalc } = moteur.calculer({ params: { ...params }, graine: GRAINE, zone: null, plan: structuredClone(B), tirages: 24 });
    comparerBilans(attendu.res, res, nom);
    assert.deepEqual(JSON.parse(JSON.stringify(planCalc.PR)), JSON.parse(JSON.stringify(attendu.PR)), "PR");
    for (const u of Object.keys(attendu.arrivees)) {
      const a = attendu.arrivees[u],
        b = planCalc.arrivees[u];
      for (const k of ["t", "d", "mont", "pret", "arr"]) assert.ok(Object.is(b[k], a[k]), `arrivees.${u}.${k} ${b[k]} ≠ ${a[k]}`);
      assert.equal(b.L.length, a.L.length, `arrivees.${u}.L`);
    }
    assert.deepEqual(Object.keys(planCalc.arrivees), Object.keys(attendu.arrivees));
    assert.equal(JSON.stringify(planCalc.colis), JSON.stringify(attendu.colis), "colis");
    const compacts = attendu.tirages.map((ts) => ts.map((s) => ({ id: s.p.id, u: s.p.u, perdu: s.perdu, tr: s.tr })));
    assert.equal(JSON.stringify(planCalc.tirages), JSON.stringify(compacts), "tirages");

    // Les 6 premiers tirages d'un calcul à 24 = ceux d'un calcul à 6.
    const rapide = moteur.calculer({ params: { ...params }, graine: GRAINE, zone: null, plan: structuredClone(B), tirages: 6 });
    assert.equal(JSON.stringify(rapide.planCalc.tirages), JSON.stringify(planCalc.tirages.slice(0, 6)));
  });
}
