import * as THREE from 'three';
import type { LevelData } from '../config/level';
import type { Theme } from '../config/themes';
import { tuning } from '../config/tuning';
import type { FireModel } from '../systems/FireModel';
import { createRng } from '../utils/rng';
import { toWorldX } from './coords';
import { ParticleSystem } from './Particles';

// Rendu du feu : végétation et maisons des cellules, flammes animées (shader), lueur, fumée, braises, vapeur.

const TONGUES_PER_CELL = 3;

const FLAME_VERTEX = /* glsl */ `
  attribute float aSeed;
  varying vec2 vUv;
  varying float vSeed;
  void main() {
    vUv = uv;
    vSeed = aSeed;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const FLAME_FRAGMENT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vSeed;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
  void main() {
    float t = uTime * 1.7 + vSeed * 13.0;
    float y = vUv.y;
    float n = fbm(vec2(vUv.x * 3.0 + vSeed * 5.0, y * 2.6 - t));
    float x = (vUv.x - 0.5) * 2.0 + (n - 0.5) * 0.7 * y;
    // Langue de feu : large et ronde en bas, effilée en haut, bord déchiqueté par le bruit.
    float width = mix(0.95, 0.06, pow(y, 0.8));
    float body = 1.0 - smoothstep(width * 0.55, width, abs(x));
    float top = 1.0 - smoothstep(0.55, 1.0, y + (n - 0.5) * 0.55);
    float base = smoothstep(0.0, 0.1, y);
    float a = body * top * base;
    float heat = clamp(1.15 - y * 1.25 + (n - 0.5) * 0.5 - abs(x) * 0.5, 0.0, 1.0);
    vec3 col = mix(vec3(0.85, 0.12, 0.02), vec3(1.0, 0.55, 0.08), smoothstep(0.0, 0.5, heat));
    col = mix(col, vec3(1.0, 0.92, 0.55), smoothstep(0.55, 1.0, heat));
    gl_FragColor = vec4(col * 1.8 * a, a);
  }
`;

interface CellVisual {
  group: THREE.Group;
  crown?: THREE.Mesh;
  trunk?: THREE.Mesh;
  walls?: THREE.MeshStandardMaterial;
  roof?: THREE.MeshStandardMaterial;
  scorch: THREE.Mesh;
  wasBurnt: boolean;
}

export class FireRender {
  readonly group = new THREE.Group();
  readonly smoke = new ParticleSystem(1400, THREE.NormalBlending);
  readonly embers = new ParticleSystem(500, THREE.AdditiveBlending);
  readonly steam = new ParticleSystem(500, THREE.NormalBlending);
  private readonly flames: THREE.InstancedMesh;
  private readonly flameMaterial: THREE.ShaderMaterial;
  private readonly lights: THREE.PointLight[] = [];
  private readonly cells: CellVisual[] = [];
  private readonly origin: number;
  private readonly cellSize: number;
  private readonly offsets: number[] = [];
  private readonly rng = createRng(99);
  private readonly smokeColor = new THREE.Color(0x6a6662);
  private readonly steamColor = new THREE.Color(0xf4f7f9);
  private readonly emberColor = new THREE.Color(0xffa23a);
  private readonly burntColor = new THREE.Color(0x231c17);
  private readonly tmp = new THREE.Matrix4();

  constructor(level: LevelData, private readonly theme: Theme, fire: FireModel) {
    const m = tuning.render.metersPerPx;
    this.origin = toWorldX(level.fireZone.start);
    this.cellSize = tuning.fire.cellSize * m;
    const rng = createRng(level.fire.seed + 5);

    const trunkMat = new THREE.MeshStandardMaterial({ color: theme.trunk, roughness: 1 });
    const scorchGeo = new THREE.PlaneGeometry(this.cellSize * 1.3, 9).rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x6e6a66, roughness: 0.95 });
    fire.cells.forEach((cell, i) => {
      const group = new THREE.Group();
      group.position.set(this.origin + (i + 0.5) * this.cellSize, 0, 0);
      const scorch = new THREE.Mesh(scorchGeo, new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 1, transparent: true, opacity: 0 }));
      scorch.position.y = 0.04;
      scorch.receiveShadow = true;
      group.add(scorch);
      const visual: CellVisual = { group, scorch, wasBurnt: false };
      if (cell.type === 'tree') {
        // Deux arbres par cellule, légèrement décalés en profondeur.
        const style = theme.trees[i % theme.trees.length] ?? 'pine';
        const crownGeo = treeCrown(style);
        const h = 7.5 + rng() * 2;
        const crown = new THREE.Mesh(crownGeo, new THREE.MeshStandardMaterial({ color: theme.foliage, roughness: 0.9, flatShading: true }));
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1, 6).translate(0, 0.5, 0), trunkMat.clone());
        crown.scale.setScalar(h);
        trunk.scale.set(h, h * 0.35, h);
        crown.castShadow = trunk.castShadow = true;
        const tree = new THREE.Group();
        tree.add(crown, trunk);
        tree.position.z = (rng() - 0.5) * 4;
        group.add(tree);
        visual.crown = crown;
        visual.trunk = trunk;
      } else if (cell.type === 'house') {
        const walls = new THREE.MeshStandardMaterial({ color: theme.houseWall, roughness: 0.8 });
        const roof = new THREE.MeshStandardMaterial({ color: theme.houseRoof, roughness: 0.7 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(this.cellSize * 0.9, 3.2, 4.5), walls);
        body.position.y = 1.6;
        const top = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2, 4).rotateY(Math.PI / 4), roof);
        top.scale.set(this.cellSize * 0.32, 1, 0.75);
        top.position.y = 4.2;
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.1), new THREE.MeshStandardMaterial({ color: 0x5b3a26 }));
        door.position.set(0, 0.8, 2.27);
        body.castShadow = top.castShadow = true;
        body.receiveShadow = true;
        group.add(body, top, door);
        visual.walls = walls;
        visual.roof = roof;
      } else if (cell.type === 'road') {
        const road = new THREE.Mesh(new THREE.PlaneGeometry(this.cellSize, 30).rotateX(-Math.PI / 2), roadMat);
        road.position.set(0, 0.03, -2);
        road.receiveShadow = true;
        group.add(road);
      }
      this.group.add(group);
      this.cells.push(visual);
      for (let k = 0; k < TONGUES_PER_CELL; k++) this.offsets.push(rng());
    });

    // Flammes : un quadrilatère par langue, face à la caméra (qui ne tourne jamais).
    this.flameMaterial = new THREE.ShaderMaterial({
      vertexShader: FLAME_VERTEX,
      fragmentShader: FLAME_FRAGMENT,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const count = fire.cells.length * TONGUES_PER_CELL;
    const flameGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    flameGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(this.offsets), 1));
    this.flames = new THREE.InstancedMesh(flameGeo, this.flameMaterial, count);
    this.flames.frustumCulled = false;
    this.group.add(this.flames);

    // Lueur du feu : deux lumières qui suivent les foyers.
    for (let k = 0; k < 2; k++) {
      const light = new THREE.PointLight(0xff7a2a, 0, 70, 1.6);
      this.lights.push(light);
      this.group.add(light);
    }
    this.group.add(this.smoke.points, this.embers.points, this.steam.points);
  }

  update(dt: number, timeS: number, fire: FireModel, extinguished: readonly number[]): void {
    this.flameMaterial.uniforms['uTime']!.value = timeS;
    const fx = tuning.effects;
    const max = tuning.fire.maxIntensity;
    const heat = [0, 0];
    const centroid = [0, 0];
    const half = fire.cells.length / 2;

    fire.cells.forEach((cell, i) => {
      const visual = this.cells[i];
      if (!visual) return;
      const x = visual.group.position.x;
      const strength = cell.intensity / max;
      // Langues de feu : nombre et taille selon l'intensité, respiration dans le temps.
      for (let k = 0; k < TONGUES_PER_CELL; k++) {
        const idx = i * TONGUES_PER_CELL + k;
        const seed = this.offsets[idx] ?? 0;
        const active = strength > 0 && k < Math.ceil(cell.intensity);
        const breathe = 1 + Math.sin(timeS * fx.flameFlickerSpeed * (0.6 + seed) + seed * 20) * 0.12;
        const h = active ? (4 + 7 * strength) * (k === 0 ? 1 : 0.75) * breathe : 0;
        const w = active ? (3 + 2.5 * strength) * (k === 0 ? 1 : 0.8) : 0;
        const dx = (k - 1) * this.cellSize * 0.35 + (seed - 0.5) * 0.8;
        const dz = 1.5 + (seed - 0.5) * 3 + k * 0.4;
        this.tmp.compose(new THREE.Vector3(x + dx, 0, dz), new THREE.Quaternion(), new THREE.Vector3(Math.max(w, 0.0001), Math.max(h, 0.0001), 1));
        this.flames.setMatrixAt(idx, this.tmp);
      }
      if (strength > 0) {
        const side = i < half ? 0 : 1;
        heat[side] = (heat[side] ?? 0) + strength;
        centroid[side] = (centroid[side] ?? 0) + strength * x;
        // Fumée et braises.
        if (this.rng() < fx.smokePerS * strength * dt * 2) {
          this.smoke.emit({
            x: x + (this.rng() - 0.5) * 3, y: 4 + 6 * strength, z: (this.rng() - 0.5) * 4,
            vx: (this.rng() - 0.5) * 1.5, vy: 4 + this.rng() * 3, vz: (this.rng() - 0.5) * 1.5,
            life: 4 + this.rng() * 2.5, sizeStart: 1.5 + 1.5 * strength, sizeEnd: 6 + 4 * strength,
            alphaStart: 0.28, alphaEnd: 0, color: this.smokeColor, drag: 0.15, wind: fire.wind * 3,
          });
        }
        if (cell.intensity > 1 && this.rng() < fx.embersPerS * strength * dt) {
          this.embers.emit({
            x: x + (this.rng() - 0.5) * 3, y: 2 + this.rng() * 4, z: 2,
            vx: (this.rng() - 0.5) * 3, vy: 6 + this.rng() * 6, vz: (this.rng() - 0.5) * 2,
            life: 0.8 + this.rng() * 0.8, sizeStart: 0.5, sizeEnd: 0.1, alphaStart: 1, alphaEnd: 0,
            color: this.emberColor, drag: 0.4, wind: fire.wind * 4,
          });
        }
      }
      this.updateCell(visual, cell.burnt, cell.intensity, cell.protection);
    });
    this.flames.instanceMatrix.needsUpdate = true;

    this.lights.forEach((light, k) => {
      const h = heat[k] ?? 0;
      light.intensity = h > 0 ? Math.min(900, 120 * h) * (0.85 + 0.15 * Math.sin(timeS * 13 + k)) : 0;
      if (h > 0) light.position.set((centroid[k] ?? 0) / h, 5, 6);
    });

    // Vapeur sur les flammes qui viennent de s'éteindre.
    for (const i of extinguished) {
      const visual = this.cells[i];
      if (!visual) continue;
      for (let k = 0; k < tuning.effects.steamCount; k++) {
        this.steam.emit({
          x: visual.group.position.x + (this.rng() - 0.5) * 3, y: 1 + this.rng() * 2, z: 1 + this.rng() * 2,
          vx: (this.rng() - 0.5) * 2, vy: 3 + this.rng() * 4, vz: (this.rng() - 0.5) * 2,
          life: 1.6 + this.rng(), sizeStart: 1.2, sizeEnd: 4.5, alphaStart: 0.6, alphaEnd: 0, color: this.steamColor, drag: 0.6,
        });
      }
    }
    this.smoke.update(dt);
    this.embers.update(dt);
    this.steam.update(dt);
  }

  private updateCell(visual: CellVisual, burnt: boolean, intensity: number, protection: number): void {
    // Sol brûlé sous les flammes et après le passage du feu.
    const scorchMat = visual.scorch.material as THREE.MeshStandardMaterial;
    const target = burnt ? 0.95 : intensity > 0 ? 0.6 : scorchMat.opacity;
    scorchMat.opacity = Math.max(scorchMat.opacity, target);
    if (burnt && !visual.wasBurnt) {
      visual.wasBurnt = true;
      // Arbre calciné : couronne réduite et noire, tronc noir.
      if (visual.crown) {
        (visual.crown.material as THREE.MeshStandardMaterial).color.copy(this.burntColor);
        visual.crown.scale.multiplyScalar(0.55);
      }
      if (visual.trunk) (visual.trunk.material as THREE.MeshStandardMaterial).color.copy(this.burntColor);
    }
    if (visual.crown && !burnt && intensity > 0) {
      // Arbre qui brûle : feuillage qui fonce.
      (visual.crown.material as THREE.MeshStandardMaterial).color.setHex(this.theme.foliage).lerp(this.burntColor, Math.min(1, intensity / 3) * 0.6);
    }
    if (visual.walls && visual.roof) {
      const damage = 1 - protection;
      visual.walls.color.setHex(this.theme.houseWall).lerp(this.burntColor, damage * 0.85);
      visual.roof.color.setHex(this.theme.houseRoof).lerp(this.burntColor, damage * 0.85);
    }
  }

  setViewportHeight(pixels: number, fov: number): void {
    this.smoke.setViewportHeight(pixels, fov);
    this.embers.setViewportHeight(pixels, fov);
    this.steam.setViewportHeight(pixels, fov);
  }
}

/** Couronne d'arbre selon le style (hauteur 1, base à y = 0). */
function treeCrown(style: string): THREE.BufferGeometry {
  switch (style) {
    case 'cypress':
      return new THREE.SphereGeometry(0.16, 7, 8).scale(1, 3.2, 1).translate(0, 0.55, 0);
    case 'olive':
      return new THREE.IcosahedronGeometry(0.42, 1).scale(1.15, 0.7, 1.15).translate(0, 0.62, 0);
    case 'umbrella':
      return new THREE.SphereGeometry(0.5, 9, 6).scale(1.3, 0.38, 1.3).translate(0, 0.86, 0);
    case 'palm':
      return new THREE.ConeGeometry(0.55, 0.25, 7, 1, true).rotateX(Math.PI).translate(0, 0.92, 0);
    default:
      return new THREE.ConeGeometry(0.32, 0.82, 7).translate(0, 0.59, 0);
  }
}
