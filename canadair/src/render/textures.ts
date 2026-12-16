import * as THREE from 'three';
import { createRng } from '../utils/rng';

// Textures fabriquées par le code (aucun fichier à charger).

/** Carte de normales pour l'eau : vaguelettes répétables, tirées d'un relief de sinus superposés. */
export function waterNormalTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  const img = ctx.createImageData(size, size);
  const rng = createRng(7);
  const waves = Array.from({ length: 6 }, () => ({
    kx: Math.round(1 + rng() * 5),
    ky: Math.round(1 + rng() * 5),
    phase: rng() * Math.PI * 2,
    amp: 0.3 + rng() * 0.7,
  }));
  const height = (x: number, y: number): number =>
    waves.reduce((h, w) => h + w.amp * Math.sin(((x * w.kx + y * w.ky) / size) * Math.PI * 2 + w.phase), 0);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = height(x + 1, y) - height(x - 1, y);
      const dy = height(x, y + 1) - height(x, y - 1);
      const n = new THREE.Vector3(-dx * 2, -dy * 2, 1).normalize();
      const i = (y * size + x) * 4;
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Rond flou (particules : fumée, vapeur, gouttes). */
export function softDotTexture(size = 64): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
