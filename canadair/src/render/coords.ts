import * as THREE from 'three';
import { tuning } from '../config/tuning';

// Passage du plan de jeu (px, y vers le bas) au monde 3D (mètres, y vers le haut, sol à y = 0).

let groundYPx = 620;

/** Ordonnée du sol du niveau courant (px). */
export function setGroundY(value: number): void {
  groundYPx = value;
}

export function toWorldX(xPx: number): number {
  return xPx * tuning.render.metersPerPx;
}

export function toWorldY(yPx: number): number {
  return (groundYPx - yPx) * tuning.render.metersPerPx;
}

export function toWorld(xPx: number, yPx: number, z = 0, target = new THREE.Vector3()): THREE.Vector3 {
  return target.set(toWorldX(xPx), toWorldY(yPx), z);
}
