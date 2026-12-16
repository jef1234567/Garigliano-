// Petits outils de géométrie et de texture pour la scène 3D.
import * as THREE from "three";
import { gunzipSync } from "fflate";

/**
 * Convertit une chaîne base64 en ArrayBuffer (Zy d'origine).
 * @param {string} b64
 * @returns {ArrayBuffer}
 */
export function base64VersTampon(b64) {
  const binaire = atob(b64);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets.buffer;
}

/**
 * Décode une chaîne base64 de données compressées en gzip (sans perte) en ArrayBuffer.
 * @param {string} b64
 * @returns {ArrayBuffer}
 */
export function base64GzVersTampon(b64) {
  const brut = gunzipSync(new Uint8Array(base64VersTampon(b64)));
  return brut.buffer.slice(brut.byteOffset, brut.byteOffset + brut.byteLength);
}

/**
 * Texture de canevas dessinée par une fonction (Aa d'origine) : espace sRGB, anisotropie 8.
 * @param {number} largeur
 * @param {number} hauteur
 * @param {(ctx: CanvasRenderingContext2D, l: number, h: number) => void} dessin
 * @returns {THREE.CanvasTexture}
 */
export function textureCanvas(largeur, hauteur, dessin) {
  const canevas = document.createElement("canvas");
  canevas.width = largeur;
  canevas.height = hauteur;
  dessin(canevas.getContext("2d"), largeur, hauteur);
  const texture = new THREE.CanvasTexture(canevas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * Rend une géométrie non indexée, lui ajoute un attribut `color` uniforme et retire ses uv (eo d'origine).
 * @param {THREE.BufferGeometry} geom
 * @param {THREE.ColorRepresentation} couleur
 * @returns {THREE.BufferGeometry} la géométrie (éventuellement nouvelle si elle était indexée)
 */
export function colorer(geom, couleur) {
  geom = geom.index ? geom.toNonIndexed() : geom;
  const n = geom.attributes.position.count;
  const couleurs = new Float32Array(n * 3);
  const c = new THREE.Color(couleur);
  for (let i = 0; i < n; i++) c.toArray(couleurs, i * 3);
  geom.setAttribute("color", new THREE.BufferAttribute(couleurs, 3));
  geom.deleteAttribute("uv");
  return geom;
}

/**
 * Applique à une géométrie une translation puis une rotation d'Euler (So d'origine).
 * @param {THREE.BufferGeometry} geom
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} [rx]
 * @param {number} [ry]
 * @param {number} [rz]
 * @returns {THREE.BufferGeometry} la même géométrie
 */
export function placer(geom, x, y, z, rx = 0, ry = 0, rz = 0) {
  geom.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  return geom;
}
