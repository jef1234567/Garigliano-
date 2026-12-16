// Tests de fidélité du volet terrain : compare bU, ZE, zp (et LE, $c, AC, Lp, _c)
// d'origine, exécutés dans un contexte vm, avec les versions réécrites.
// Lancer : node --test tests/terrain.test.js

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

import {
  metresParDegreLat,
  metresParDegreLon,
  completerZone,
  versLocal,
  versGeo,
  repereZone,
  cleZone,
} from "../src/terrain/cadre.js";
import { altitudeZone, interfaceTerrain, zonePourCalcul } from "../src/terrain/echantillon.js";

const SOURCE = "/tmp/claude-0/s/533588691670/re/app1_raw.js";
const disponible = fs.existsSync(SOURCE);

/** Charge le code d'origine dans un contexte vm et renvoie ses fonctions. */
function chargerOrigine() {
  const src = fs.readFileSync(SOURCE, "utf8").replace(/__DATA\d+__/g, '""');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src + ";this.__o={bU,ZE,zp,LE,Lp,_c,$c,AC,PE}", ctx);
  return ctx.__o;
}

/** Zone factice avec altitudes (grille 9 × 9 irrégulière) et masque de bois. */
function zoneFactice() {
  const la = 44.1, lo = 1.3, hla = 0.0225, hlo = 0.0313;
  const lats = [], lons = [];
  for (let k = 0; k < 9; k++) {
    lats.push(la + hla * (1 - (2 * k) / 8));
    lons.push(lo - hlo * (1 - (2 * k) / 8));
  }
  const z = lats.map((_, i) => lons.map((_, j) => 200 + 13 * Math.sin(i * 1.7 + j) + 4 * i - 2.5 * j));
  const bits = new Uint8Array(250000);
  for (let k = 0; k < 250000; k++) bits[k] = (k * 2654435761) % 7 < 3 ? 1 : 0;
  return { nom: "Factice", la, lo, hla, hlo, z, lats, lons, bits };
}

const PARAMS = [
  { zone: "ecole", zL: 1800, zW: 400, axe: 0 },
  { zone: "ecole", zL: 1200, zW: 300, axe: 37, cE: 120, cN: -80 },
  { zone: "libre", zL: 2200, zW: 500, axe: 173, cE: -340, cN: 410 },
];

/** Points d'essai (x, c) en mètres. */
const points = [];
for (let x = -6000; x <= 6000; x += 173) for (let c = -6000; c <= 6000; c += 191) points.push([x, c]);

test("conversions et zones de démonstration identiques", { skip: !disponible }, () => {
  const o = chargerOrigine();
  for (const lat of [0, 0.3, 0.75, 1.2]) {
    assert.equal(metresParDegreLat(lat), o.Lp(lat));
    assert.equal(metresParDegreLon(lat), o._c(lat));
  }
  for (const cle of ["ger", "wright"]) {
    const ref = o.PE[cle];
    const z = completerZone({ la: ref.la, hla: ref.hla, hlo: ref.hlo });
    for (const k of ["mla", "mlo", "hx", "hy"]) assert.equal(z[k], ref[k]);
    for (const [E, N] of [[0, 0], [1200, -800], [-2400, 2100]]) {
      assert.deepEqual(versGeo(ref, E, N), [...o.AC(ref, E, N)]);
      const [la, lo] = versGeo(ref, E, N);
      assert.deepEqual(versLocal(ref, la, lo), [...o.$c(ref, la, lo)]);
    }
  }
});

test("repereZone = zp", { skip: !disponible }, () => {
  const o = chargerOrigine();
  for (const p of PARAMS) {
    const a = repereZone(p), b = o.zp(p);
    for (const [x, c] of points.slice(0, 400)) {
      assert.deepEqual(a.en(x, c), [...b.en(x, c)]);
      assert.deepEqual(a.loc(x, c), [...b.loc(x, c)]);
    }
  }
});

test("altitudeZone = ZE (zone factice et zones de démonstration)", { skip: !disponible }, () => {
  const o = chargerOrigine();
  const zones = [completerZone(zoneFactice()), o.PE.ger, o.PE.wright];
  for (const zone of zones)
    for (const [E, N] of points) assert.equal(altitudeZone(zone, E, N), o.ZE(zone, E, N));
});

test("interfaceTerrain = bU : terrain école", { skip: !disponible }, () => {
  const o = chargerOrigine();
  for (const p of PARAMS) {
    const a = interfaceTerrain(p, null), b = o.bU(p, null);
    assert.equal(a.z, null);
    assert.equal(a.ref, b.ref);
    assert.deepEqual(JSON.parse(JSON.stringify(a.blobs)), JSON.parse(JSON.stringify(b.blobs)));
    assert.deepEqual(JSON.parse(JSON.stringify(a.strips)), JSON.parse(JSON.stringify(b.strips)));
    let nBois = 0;
    for (const [x, c] of points) {
      assert.equal(a.ter(x, c), b.ter(x, c));
      const v = a.bois(x, c);
      assert.equal(v, b.bois(x, c));
      if (v) nBois++;
    }
    assert.ok(nBois > 0);
  }
});

test("interfaceTerrain = bU : zone factice avec altitudes", { skip: !disponible }, () => {
  const o = chargerOrigine();
  const zone = completerZone(zoneFactice());
  const sansBois = { ...zone, bits: undefined };
  for (const p of PARAMS)
    for (const z of [zone, sansBois, zonePourCalcul(zone), structuredClone(zonePourCalcul(zone))]) {
      const a = interfaceTerrain(p, z), b = o.bU(p, z);
      assert.equal(a.ref, b.ref);
      for (const [x, c] of points) {
        assert.equal(a.ter(x, c), b.ter(x, c));
        assert.equal(a.bois(x, c), b.bois(x, c));
        assert.deepEqual(a.F.en(x, c), [...b.F.en(x, c)]);
      }
    }
});

test("zonePourCalcul et cleZone", () => {
  assert.equal(zonePourCalcul(null), null);
  const zone = completerZone({ ...zoneFactice(), img: "data:", mask: "data:", im: {} });
  const c = zonePourCalcul(zone);
  assert.deepEqual(Object.keys(c).sort(), ["bits", "hla", "hlo", "hx", "hy", "la", "lats", "lo", "lons", "mla", "mlo", "nom", "z"]);
  assert.ok(!("bits" in zonePourCalcul({ ...zone, bits: undefined })));
  assert.equal(cleZone({ zone: "ecole" }, null), "ecole");
  assert.equal(cleZone({ zone: "libre" }, zone), "libre44.1,1.3");
});
