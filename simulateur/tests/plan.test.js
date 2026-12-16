// Tests de fidélité du volet calcul-plan : compare les fonctions réécrites
// avec celles du bundle d'origine, exécuté dans un contexte vm.
// Lancer : node --test tests/plan.test.js

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

import { compagnieExemple, ORDRE_UNITES, NOMS_UNITES, ROLES_CLES, COULEURS_UNITES } from "../src/donnees/unites.js";
import {
  unitesTriees,
  groupesSautant,
  couleurUnite,
  lireTableauEffectif,
  tableauEffectif,
} from "../src/calcul/plan/effectif.js";
import {
  repartirAvions,
  ordonnerAvion,
  indexPlaces,
  affecterParas,
  partsParRole,
  commandement,
  ecartsBinomes,
} from "../src/calcul/plan/repartition.js";
import {
  pointsRegroupement,
  rejoindre,
  tiragesRegroupement,
  regroupesAvant,
  tempsPret,
  croisements,
  positionEnMarche,
  couverture,
} from "../src/calcul/plan/sol.js";
import { carteItineraires } from "../src/calcul/plan/objectif.js";
import { COLIS_DEFAUT, recupererColis } from "../src/calcul/plan/materiel.js";
import * as eph from "../src/calcul/ephemerides.js";
import { simulerLargage } from "../src/calcul/saut.js";

const SOURCE = "/tmp/claude-0/s/533588691670/re/app1_raw.js";
const disponible = fs.existsSync(SOURCE);

/** Charge le code d'origine dans un contexte vm et renvoie ses fonctions. */
function chargerOrigine() {
  const src = fs.readFileSync(SOURCE, "utf8").replace(/__DATA\d+__/g, '""');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(
    src +
      ";this.__o={mc,Oc,qE,uc,ui,VU,qU,TU,Jp,JU,JE,fU,Tc,PU,dc,fE,Nc,Yc,ZU,Vc,qc,fp,Jc,fc,Pc,vp,dE,Ge,ia,LU,Wc,zU,qo,zc,NU,YU,Zc,Lc,VE,lt}",
    ctx,
  );
  return ctx.__o;
}

/** Forme comparable (indépendante du contexte vm) : Infinity, NaN, tableaux typés. */
const forme = (v) =>
  JSON.parse(
    JSON.stringify(v, (k, x) => {
      if (typeof x == "number" && !Number.isFinite(x)) return "#" + String(x);
      if (ArrayBuffer.isView(x)) return Array.from(x);
      return x;
    }),
  );
const egal = (a, b, msg) => assert.deepStrictEqual(forme(a), forme(b), msg);

const O = disponible ? chargerOrigine() : null;
const passer = disponible ? false : "source d'origine absente";

/** Réglages de base (objet hi d'origine) + alt et nuit. */
const PARAMS = {
  zone: "ecole", cE: 0, cN: 0, avions: 1, paras: 60, portes: 2, inter: 1.1, delai: 1, vit: 120, haut: 300,
  espac: 30, ventSol: 4, ventHaut: 7, ventDir: 310, ventDirH: 320, couche: false, cBas: 50, cHaut: 250,
  cDir: 60, cVit: 9, rafale: 15, masse: 130, gaine: true, contre: false, niveau: 3, zL: 2500, zW: 600,
  axe: 90, vise: "entree", marge: 200, comp: "mesure", errT: 0, errC: 0, prPos: "centre",
  prCote: "gauche", prLibre: false, prX: 0, prC: 0, prep: 5, marche: 3.5, alt: 0, nuit: false,
};

/** Plan de test (objet B d'origine), construit avec les fonctions d'origine. */
function planTest(nAv = 2, mode = "equilibre", cote = "gauche") {
  const L = O.VU();
  const ordre = O.qU(L);
  return {
    L, Lall: L, actifs: null, nAv, mode, ordre,
    av: O.JU(L, nAv, mode, ordre, 2),
    abs: [], cote, main: {}, bl: 2, eg: 3,
    colis: O.vp.map((c) => ({ ...c })),
    obj: null, T: 15, pa: 400, pi: 200, seuil: 80, tenu: null, vol: 45, emb: 60, asl: 30,
  };
}
const paramsPlan = (plan, p = PARAMS) => ({
  ...p,
  avions: plan.av.length,
  paras: Math.max(2, ...plan.av.map((a) => a.length)),
});
const bois = (x, c) => Math.sin(x / 170) * Math.cos(c / 130) > 0.55;
const ter = (x, c) => 200 + 30 * Math.sin(x / 400) + 20 * Math.cos(c / 300) + 0.01 * x;

test("unités, couleurs et compagnie exemple", { skip: passer }, () => {
  egal(ORDRE_UNITES, O.mc);
  egal(NOMS_UNITES, O.Oc);
  egal(ROLES_CLES, O.qE);
  egal(COULEURS_UNITES, O.uc);
  egal(compagnieExemple(), O.VU());
  const L = compagnieExemple();
  egal(unitesTriees(L), O.qU(L));
  const L2 = [...L].reverse().map((p, k) => (k % 7 ? p : { ...p, u: "X" + (k % 3) }));
  egal(unitesTriees(L2), O.qU(L2));
  egal(groupesSautant(L2), O.TU(L2));
  for (const u of ["S1", "APP", "X", "S3"]) assert.equal(couleurUnite(O.qU(L2), u), O.ui(O.qU(L2), u));
  egal(COLIS_DEFAUT, O.vp);
});

test("lecture et écriture du tableau d'effectif", { skip: passer }, () => {
  const L = compagnieExemple();
  const [lus, illisibles] = lireTableauEffectif(tableauEffectif(L));
  egal(lus, L.map((p) => ({ ...p })));
  assert.equal(illisibles.length, 0);
  const [l2, i2] = lireTableauEffectif("Fonction\tunite\nChef\tA\tG\tSANTÉ\tb1\t2\n;\nx;y;;Appui");
  egal(l2, [
    { id: 1, f: "Chef", u: "A", g: "G", r: "sante", b: "b1", s: 2 },
    { id: 2, f: "x", u: "y", g: "", r: "appui", b: "", s: 0 },
  ]);
  egal(i2, [";"]);
});

test("repartirAvions (JU) : équilibré et bloc, 1 à 4 avions", { skip: passer }, () => {
  const L = compagnieExemple();
  const ordres = [O.qU(L), ["APP", "S3", "CDT", "S2", "S1"]];
  // Sous-effectif sans la section 2 et avec un rôle déplacé
  const Lb = L.filter((p) => p.u != "S2").map((p, k) => (k % 11 ? p : { ...p, r: "radio" }));
  for (const liste of [L, Lb])
    for (const ordre of ordres)
      for (const mode of ["equilibre", "bloc"])
        for (let nAv = 1; nAv <= 4; nAv++)
          for (const portes of [1, 2])
            for (const cap of [undefined, 116, 40]) {
              const o = cap === undefined ? O.JU(liste, nAv, mode, ordre, portes) : O.JU(liste, nAv, mode, ordre, portes, cap);
              const n = cap === undefined ? repartirAvions(liste, nAv, mode, ordre, portes) : repartirAvions(liste, nAv, mode, ordre, portes, cap);
              egal(n, o, `${mode} ${nAv} avions, cap ${cap}`);
            }
  egal(ordonnerAvion(Lb, ordres[1], 2), O.Jp(Lb, ordres[1], 2));
  const av = O.JU(L, 3, "equilibre", ordres[0], 2);
  av[1][4] = null;
  egal([...indexPlaces(av)], [...O.JE(av)]);
});

test("affectation, parts par rôle, commandement, binômes", { skip: passer }, () => {
  for (const nAv of [1, 2, 3]) {
    const plan = planTest(nAv);
    plan.abs = nAv > 1 ? [1] : [];
    plan.av[0][3] = null;
    const P = paramsPlan(plan);
    const Jo = O.fU(O.dE(P, 7, false, null).J, plan);
    const Jn = affecterParas(O.dE(P, 7, false, null).J, plan);
    egal(Jn, Jo);
    egal(partsParRole(plan), O.Yc(plan));
    const unites = plan.ordre;
    egal(commandement(plan, Jn.slice(5), unites), O.ZU(plan, Jo.slice(5), unites));
    egal(ecartsBinomes(Jn), O.Vc(Jo));
  }
});

test("pointsRegroupement (Tc), rejoindre, croisements, couverture", { skip: passer }, () => {
  for (const cote of ["gauche", "droite", "axe", "libre"])
    for (const nAv of [1, 2, 4]) {
      const plan = planTest(nAv, "equilibre", cote);
      if (nAv == 4) plan.main = { S1: { x: 100, c: -50 }, ZZ: { x: 0, c: 0 } };
      const P = paramsPlan(plan, { ...PARAMS, zL: nAv == 4 ? 300 : 2500 });
      const unites = plan.ordre.filter((u) => plan.L.some((p) => p.u == u));
      const Jo = O.fU(O.dE(P, 7, false, null).J, plan);
      const Jn = affecterParas(O.dE(P, 7, false, null).J, plan);
      const PRo = O.Tc(Jo, plan, P, unites);
      const PRn = pointsRegroupement(Jn, plan, P, unites);
      egal(PRn, PRo, cote + " " + nAv);
      for (const s of Jo) O.PU(s, PRo[s.p.u], P);
      for (const s of Jn) rejoindre(s, PRn[s.p.u], P);
      egal(Jn, Jo);
      assert.equal(croisements(Jn), O.qc(Jo));
      for (const t of [0, 60, 400, 900]) {
        egal(couverture(Jn, P, t, 300, 150), O.Jc(Jo, P, t, 300, 150));
        egal(positionEnMarche(Jn[3], t), O.fp(Jo[3], t));
      }
    }
});

test("tiragesRegroupement (dc), regroupesAvant, tempsPret : graine fixe", { skip: passer }, () => {
  for (const [nAv, graine, n] of [[2, 7, 24], [3, 11, 6], [1, 7, 6]]) {
    const plan = planTest(nAv);
    const P = paramsPlan(plan);
    const unites = plan.ordre.filter((u) => plan.L.some((p) => p.u == u));
    const J = O.fU(O.dE(P, graine, false, null).J, plan);
    const PR = O.Tc(J, plan, P, unites);
    const so = n == 24 ? O.dc(P, plan, PR, unites, null, bois, graine) : O.dc(P, plan, PR, unites, null, bois, graine, n);
    const sn = n == 24 ? tiragesRegroupement(P, plan, PR, unites, null, bois, graine) : tiragesRegroupement(P, plan, PR, unites, null, bois, graine, n);
    egal(sn, so, `dc ${nAv} avions, graine ${graine}`);
    // Forme compacte (planCalc.tirages)
    const compact = sn.map((tir) => tir.map((s) => ({ id: s.p.id, u: s.p.u, perdu: s.perdu, tr: s.tr })));
    for (const t of [300, 600, 1200, 3000]) {
      assert.equal(regroupesAvant(compact, null, t), O.fE(so, null, t));
      for (const u of unites) assert.equal(regroupesAvant(compact, u, t), O.fE(so, u, t));
    }
    for (const u of [...unites, "ZZ"]) {
      const eff = plan.L.filter((p) => p.u == u).length;
      for (const seuil of [0.5, 0.8, 1]) assert.equal(tempsPret(compact, u, seuil, eff), O.Nc(so, u, seuil, eff));
    }
  }
});

test("carteItineraires (fc)", { skip: passer }, () => {
  const dansCarte = (x, c) => Math.abs(x) < 2450 && Math.abs(c) < 2000 && !(x > 300 && x < 500 && c > -800);
  for (const [dep, marche, nuit, demi, pas] of [
    [{ x: 900, c: -400 }, 3.5, false, undefined, undefined],
    [{ x: -1200, c: 700 }, 4, true, 1500, 50],
  ]) {
    const fo = demi ? O.fc(dep, ter, bois, dansCarte, marche, nuit, demi, pas) : O.fc(dep, ter, bois, dansCarte, marche, nuit);
    const fn = demi ? carteItineraires(dep, ter, bois, dansCarte, marche, nuit, demi, pas) : carteItineraires(dep, ter, bois, dansCarte, marche, nuit);
    for (let x = -2600; x <= 2600; x += 433)
      for (let c = -2600; c <= 2600; c += 371) egal(fn(x, c), fo(x, c), `${x}, ${c}`);
  }
});

test("recupererColis (Pc)", { skip: passer }, () => {
  for (const nAv of [1, 2, 3]) {
    const plan = planTest(nAv);
    plan.colis.push({ n: "Lourd", av: 0, pos: "apres", kg: 2000, u: "S2" }, { n: "Absent", av: 5, pos: "avant", kg: 50, u: "S1" }, { n: "Sans PR", av: 0, pos: "avant", kg: 50, u: "ZZ" });
    const P = paramsPlan(plan);
    const unites = plan.ordre.filter((u) => plan.L.some((p) => p.u == u));
    const sim = O.dE(P, 7, false, null);
    const J = O.fU(sim.J, plan);
    const PR = O.Tc(J, plan, P, unites);
    for (const s of J) O.PU(s, PR[s.p.u], P);
    egal(recupererColis(J, plan, P, sim.V, PR), O.Pc(J, plan, P, sim.V, PR));
  }
});

test("le saut réécrit donne les mêmes sauts que l'origine (dE)", { skip: passer }, () => {
  const plan = planTest(2);
  const P = paramsPlan(plan);
  egal(simulerLargage(P, 7 * 17 + 3, false, null).J, O.dE(P, 7 * 17 + 3, false, null).J);
});

test("éphémérides", { skip: passer }, () => {
  egal([eph.RAD, eph.OBLIQUITE], [O.lt, O.VE]);
  for (let ms = Date.UTC(2026, 0, 1); ms < Date.UTC(2027, 0, 1); ms += 86400000 * 7.3 + 3600000 * 5) {
    const j = eph.joursJ2000(ms);
    assert.equal(j, O.qo(ms));
    egal(eph.coordSoleil(j), O.zc(j));
    egal(eph.coordLune(j), O.NU(j));
    assert.equal(eph.hauteurSoleil(ms, 43.2, -0.07), O.ia(ms, 43.2, -0.07));
    assert.equal(eph.hauteurLune(ms, 43.2, -0.07), O.LU(ms, 43.2, -0.07));
    assert.equal(eph.fractionEclairee(ms), O.Wc(ms));
  }
  for (const h of [5, -0.833, -0.5, -3, -6, -9, -12, -20]) assert.equal(eph.lumiereDuJour(h), O.zU(h));
});
