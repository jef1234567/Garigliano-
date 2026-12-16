import * as THREE from 'three';
import type { LevelData } from '../config/level';
import { tuning } from '../config/tuning';
import type { FirefighterStep } from '../systems/Firefighters';
import { createRng } from '../utils/rng';
import { toWorldX } from './coords';
import { ParticleSystem } from './Particles';

// Camions de pompiers devant la zone de feu, avec lance et jet d'eau en arc vers le feu arrosé.

const TRUCK_Z = 7;

export class FirefightersRender {
  readonly group = new THREE.Group();
  private readonly jets = new ParticleSystem(1200, THREE.NormalBlending);
  private readonly nozzles: THREE.Vector3[] = [];
  private readonly beacons: THREE.Mesh[] = [];
  private readonly rng = createRng(17);
  private readonly color = new THREE.Color(0xe8f6ff);
  private readonly cellCenters: (cell: number) => number;

  constructor(level: LevelData) {
    const origin = toWorldX(level.fireZone.start);
    const size = tuning.fire.cellSize * tuning.render.metersPerPx;
    this.cellCenters = (cell) => origin + (cell + 0.5) * size;
    const red = new THREE.MeshStandardMaterial({ color: 0xc8231c, roughness: 0.45, metalness: 0.2 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.3, metalness: 0.8 });
    const tyre = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x23394a, roughness: 0.1, metalness: 0.5 });
    for (const { cell } of level.firefighters) {
      const truck = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(6, 2.4, 2.4), red);
      body.position.set(-0.6, 1.7, 0);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2, 2.2, 2.4), red);
      cab.position.set(3.2, 1.6, 0);
      const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 2.1), glass);
      windscreen.position.set(4.22, 2.1, 0);
      const ladder = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.25, 0.8), chrome);
      ladder.position.set(-0.6, 3.05, 0);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), new THREE.MeshStandardMaterial({ color: 0x2a7bff, emissive: 0x2a7bff, emissiveIntensity: 2 }));
      beacon.position.set(3.4, 2.85, 0);
      for (const [wx, wz] of [[-2.6, 1.2], [-2.6, -1.2], [2.9, 1.2], [2.9, -1.2]] as const) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 14).rotateX(Math.PI / 2), tyre);
        wheel.position.set(wx, 0.55, wz);
        truck.add(wheel);
      }
      truck.add(body, cab, windscreen, ladder, beacon);
      truck.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = true;
      });
      const x = this.cellCenters(cell);
      truck.position.set(x, 0, TRUCK_Z);
      this.group.add(truck);
      this.nozzles.push(new THREE.Vector3(x, 3.4, TRUCK_Z - 0.5));
      this.beacons.push(beacon);
    }
    this.group.add(this.jets.points);
  }

  update(dt: number, timeS: number, step: FirefighterStep): void {
    // Jet en arc : gouttes lancées sur une trajectoire balistique qui retombe sur le feu arrosé.
    const g = -22;
    for (const jet of step.jets) {
      const from = this.nozzles[jet.truck];
      if (!from) continue;
      const toX = this.cellCenters(jet.cell);
      const T = 0.9;
      for (let k = 0; k < 4; k++) {
        const tx = toX + (this.rng() - 0.5) * 2;
        this.jets.emit({
          x: from.x, y: from.y, z: from.z,
          vx: (tx - from.x) / T, vy: (2 - from.y - 0.5 * g * T * T) / T, vz: (1 - from.z) / T,
          life: T, sizeStart: 0.3, sizeEnd: 0.7, alphaStart: 0.85, alphaEnd: 0.4, color: this.color, gravity: g,
        });
      }
    }
    // Gyrophares qui clignotent.
    this.beacons.forEach((b, k) => {
      (b.material as THREE.MeshStandardMaterial).emissiveIntensity = Math.sin(timeS * 9 + k) > 0 ? 3 : 0.3;
    });
    this.jets.update(dt);
  }

  setViewportHeight(pixels: number, fov: number): void {
    this.jets.setViewportHeight(pixels, fov);
  }
}
