// Géométries des parachutistes (au sol, en marche) et de leur voile.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { colorer, placer } from "./outils.js";

/** Capsule colorée placée (membres) [Bo]. */
const capsule = (rayon, longueur, x, y, z, couleur, rx = 0, rz = 0) =>
  colorer(placer(new THREE.CapsuleGeometry(rayon, longueur, 3, 7), x, y, z, rx, 0, rz), couleur);

/** Boîte colorée placée [to]. */
const boite = (l, h, p, x, y, z, couleur, rx = 0) =>
  colorer(placer(new THREE.BoxGeometry(l, h, p), x, y, z, rx), couleur);

/**
 * Géométrie fusionnée d'un parachutiste au sol (false) ou en marche (true) (ec d'origine).
 * @param {boolean} enMarche
 * @returns {THREE.BufferGeometry}
 */
export function geometriePara(enMarche) {
  const tenue = "#7d8459";
  const veste = "#68704a";
  const bottes = "#3a3d36";
  const peau = "#b98a6c";
  const parts = [];
  parts.push(
    capsule(0.2, 0.36, 0, 1.2, 0, tenue),
    boite(0.3, 0.5, 0.42, -0.02, 1.2, 0, veste),
    colorer(placer(new THREE.SphereGeometry(0.115, 10, 8), 0.02, 1.63, 0), peau),
    colorer(placer(new THREE.SphereGeometry(0.15, 10, 7, 0, 7, 0, 1.75), 0, 1.67, 0), veste),
  );
  if (enMarche)
    parts.push(
      capsule(0.085, 0.62, 0.12, 0.48, -0.11, tenue, 0, 0.3),
      capsule(0.085, 0.62, -0.12, 0.48, 0.11, tenue, 0, -0.3),
      boite(0.3, 0.1, 0.11, 0.27, 0.06, -0.11, bottes),
      boite(0.3, 0.1, 0.11, -0.2, 0.06, 0.11, bottes),
      boite(0.34, 0.62, 0.46, -0.36, 1.28, 0, "#6c7450"),
      capsule(0.06, 0.36, 0.12, 1.2, -0.27, tenue, 0, 0.7),
      capsule(0.06, 0.36, 0.12, 1.2, 0.27, tenue, 0, 0.7),
      boite(0.75, 0.07, 0.06, 0.3, 1.15, 0, bottes),
    );
  else
    parts.push(
      capsule(0.085, 0.62, 0.07, 0.48, -0.09, tenue, 0, 0.12),
      capsule(0.085, 0.62, 0.1, 0.48, 0.09, tenue, 0, 0.2),
      boite(0.28, 0.1, 0.11, 0.16, 0.05, -0.09, bottes),
      boite(0.28, 0.1, 0.11, 0.2, 0.05, 0.09, bottes),
      boite(0.2, 0.28, 0.38, 0.26, 1.12, 0, "#8a8f64"),
      boite(0.2, 0.5, 0.4, -0.24, 1.28, 0, "#5f6743"),
      capsule(0.055, 0.5, 0.04, 1.68, -0.27, tenue, 0.12),
      capsule(0.055, 0.5, 0.04, 1.68, 0.27, tenue, -0.12),
    );
  const geom = mergeGeometries(parts);
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Géométrie fusionnée de la voile hémisphérique à fuseaux alternés, avec ses
 * suspentes (ap d'origine). Allégée (moins de fuseaux et de suspentes) si `leger`.
 * @param {boolean} leger
 * @returns {THREE.BufferGeometry}
 */
export function geometrieVoile(leger) {
  const fuseaux = leger ? 18 : 30;
  const rayon = 4.1;
  const calotte = new THREE.SphereGeometry(rayon, fuseaux, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const pos = calotte.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const angle = Math.atan2(pos.getZ(i), pos.getX(i));
    const bas = 1 - y / rayon;
    // Gonflement des fuseaux, plus marqué vers le bord.
    const f = 1 + 0.035 * Math.cos((angle * fuseaux) / 2) * bas;
    pos.setXYZ(i, pos.getX(i) * f, y * 0.78 + 7.2 - (bas > 0.97 ? 0.25 : 0), pos.getZ(i) * f);
  }
  calotte.computeVertexNormals();

  // Couleurs alternées par fuseau (triangle par triangle).
  const voile = calotte.toNonIndexed();
  const p = voile.attributes.position;
  const couleurs = new Float32Array(p.count * 3);
  const clair = new THREE.Color("#6f7752");
  const fonce = new THREE.Color("#626a48");
  for (let i = 0; i < p.count; i += 3) {
    const a = Math.atan2(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), p.getX(i) + p.getX(i + 1) + p.getX(i + 2));
    const c = Math.floor(((a + Math.PI) / (2 * Math.PI)) * fuseaux) % 2 ? clair : fonce;
    for (let k = 0; k < 3; k++) c.toArray(couleurs, (i + k) * 3);
  }
  voile.setAttribute("color", new THREE.BufferAttribute(couleurs, 3));
  voile.deleteAttribute("uv");

  // Suspentes : triangles fins des épaules au bord de la voile.
  const sommets = [];
  const n = leger ? 8 : 15;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rayon;
    const z = Math.sin(a) * rayon;
    const cote = Math.sign(z) || 1;
    const e = 0.018;
    sommets.push(0, 1.1, cote * 0.22, x - e * Math.sin(a), 7.1, z + e * Math.cos(a), x + e * Math.sin(a), 7.1, z - e * Math.cos(a));
  }
  const suspentes = new THREE.BufferGeometry();
  suspentes.setAttribute("position", new THREE.Float32BufferAttribute(sommets, 3));
  suspentes.computeVertexNormals();
  return mergeGeometries([voile, colorer(suspentes, "#c9ccbd")]);
}
