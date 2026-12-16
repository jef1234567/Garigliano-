import * as THREE from 'three';
import { tuning } from '../config/tuning';
import type { Impact } from '../systems/DropSystem';
import { createRng } from '../utils/rng';
import { toWorldX } from './coords';
import { ParticleSystem } from './Particles';

// Eau visible : rideau du largage (qui tombe exactement sur la zone calculée), éclaboussures,
// gerbe d'écopage et ombre de visée au sol.

export class WaterFx {
  readonly group = new THREE.Group();
  readonly drops = new ParticleSystem(2400, THREE.NormalBlending);
  readonly spray = new ParticleSystem(900, THREE.NormalBlending);
  private readonly shadow: THREE.Mesh;
  private readonly rng = createRng(3);
  private readonly white = new THREE.Color(0xf3fbff);
  private readonly blue = new THREE.Color(0xa9dcf5);

  constructor() {
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x3ba6ff, transparent: true, opacity: 0.35, depthWrite: false });
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32).rotateX(-Math.PI / 2), shadowMat);
    this.shadow.visible = false;
    this.group.add(this.shadow, this.drops.points, this.spray.points);
  }

  /**
   * Une tranche d'eau : des gouttes partent du ventre de l'avion et atterrissent dans la zone d'impact,
   * au moment exact où la logique applique l'eau au feu (fin de la chute).
   */
  release(from: THREE.Vector3, impact: Impact, count: number): void {
    const m = tuning.render.metersPerPx;
    const T = Math.max(impact.fallTimeS, 0.05);
    const height = Math.max(from.y, 0.1);
    const gravity = (-2 * height) / (T * T);
    for (let k = 0; k < count; k++) {
      const landX = toWorldX(impact.centerX) + (this.rng() - 0.5) * impact.width * m;
      const startX = from.x + (this.rng() - 0.5) * 3;
      const startZ = from.z + (this.rng() - 0.5) * 2;
      // Départ légèrement étalé dans le temps : on décale la position de départ le long de la trajectoire.
      this.drops.emit({
        x: startX, y: from.y, z: startZ,
        vx: (landX - startX) / T, vy: 0, vz: (this.rng() - 0.5) * 3,
        life: T, sizeStart: 0.35 + this.rng() * 0.3, sizeEnd: 0.8 + this.rng() * 0.7,
        alphaStart: 0.85, alphaEnd: 0.5, color: this.rng() < 0.5 ? this.white : this.blue, gravity,
      });
    }
  }

  /** Éclaboussures au sol à la fin d'une tranche. */
  splash(impact: Impact): void {
    const m = tuning.render.metersPerPx;
    for (let k = 0; k < tuning.effects.splashCount * 3; k++) {
      this.spray.emit({
        x: toWorldX(impact.centerX) + (this.rng() - 0.5) * impact.width * m, y: 0.3, z: (this.rng() - 0.5) * 4,
        vx: (this.rng() - 0.5) * 6, vy: 4 + this.rng() * 6, vz: (this.rng() - 0.5) * 4,
        life: 0.8 + this.rng() * 0.5, sizeStart: 0.6, sizeEnd: 1.6, alphaStart: 0.75, alphaEnd: 0, color: this.white, gravity: -18,
      });
    }
  }

  /** Gerbe derrière l'avion qui écope. */
  scoopSpray(dt: number, at: THREE.Vector3, direction: 1 | -1): void {
    const n = Math.floor(tuning.effects.sprayPerS * dt + this.rng());
    for (let k = 0; k < n; k++) {
      this.spray.emit({
        x: at.x, y: 0.2, z: at.z + (this.rng() - 0.5) * 2,
        vx: -direction * (4 + this.rng() * 8), vy: 3 + this.rng() * 6, vz: (this.rng() - 0.5) * 5,
        life: 0.7 + this.rng() * 0.4, sizeStart: 0.5, sizeEnd: 1.4, alphaStart: 0.8, alphaEnd: 0, color: this.white, gravity: -20,
      });
    }
  }

  /** Ombre de visée : ellipse bleue là où tomberait l'eau. */
  aim(visible: boolean, impact: Impact | null): void {
    this.shadow.visible = visible && impact !== null;
    if (!impact || !visible) return;
    const m = tuning.render.metersPerPx;
    this.shadow.position.set(toWorldX(impact.centerX), 0.06, 0);
    this.shadow.scale.set(impact.width * m, 1, 8);
  }

  update(dt: number): void {
    this.drops.update(dt);
    this.spray.update(dt);
  }

  setViewportHeight(pixels: number, fov: number): void {
    this.drops.setViewportHeight(pixels, fov);
    this.spray.setViewportHeight(pixels, fov);
  }
}
