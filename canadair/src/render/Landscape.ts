import * as THREE from 'three';
import type { LevelData } from '../config/level';
import type { Theme, TreeStyle } from '../config/themes';
import { tuning } from '../config/tuning';
import { createRng } from '../utils/rng';
import { waterNormalTexture } from './textures';
import { toWorldX } from './coords';

// Paysage d'un niveau : sol, eau, relief lointain, forêts, buissons, phare.
// Les arbres-obstacles sont sur le plan de jeu (z ≈ 0) ; le décor s'étend en profondeur (z < 0) et devant (z > 0).

const FRONT_DEPTH = 45;

/** Géométries d'arbres partagées par style : couronne et tronc (hauteur 1, base à y = 0). */
function treeParts(style: TreeStyle): { crown: THREE.BufferGeometry; trunk: THREE.BufferGeometry } {
  const trunk = new THREE.CylinderGeometry(0.06, 0.09, 1, 6).translate(0, 0.5, 0);
  switch (style) {
    case 'pine':
      return { crown: new THREE.ConeGeometry(0.32, 0.82, 7).translate(0, 0.59, 0), trunk: trunk.scale(1, 0.25, 1) };
    case 'cypress':
      return { crown: new THREE.SphereGeometry(0.16, 7, 8).scale(1, 3.2, 1).translate(0, 0.55, 0), trunk: trunk.scale(1, 0.12, 1) };
    case 'olive':
      return { crown: new THREE.IcosahedronGeometry(0.42, 1).scale(1.15, 0.7, 1.15).translate(0, 0.62, 0), trunk: trunk.scale(1.4, 0.4, 1.4) };
    case 'umbrella':
      return { crown: new THREE.SphereGeometry(0.5, 9, 6).scale(1.3, 0.38, 1.3).translate(0, 0.86, 0), trunk: trunk.scale(0.8, 0.8, 0.8) };
    case 'palm':
      return { crown: new THREE.ConeGeometry(0.55, 0.25, 7, 1, true).rotateX(Math.PI).translate(0, 0.92, 0), trunk: trunk.scale(0.7, 0.92, 0.7) };
  }
}

/** Forêt instanciée : un maillage pour les couronnes, un pour les troncs, par style. */
class Forest {
  readonly group = new THREE.Group();
  private readonly crowns: THREE.InstancedMesh[] = [];
  private readonly trunks: THREE.InstancedMesh[] = [];
  private readonly counts: number[] = [];

  constructor(private readonly theme: Theme, capacityPerStyle: number) {
    const crownMat = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
    const trunkMat = new THREE.MeshStandardMaterial({ color: theme.trunk, roughness: 1 });
    theme.trees.forEach((style) => {
      const { crown, trunk } = treeParts(style);
      const c = new THREE.InstancedMesh(crown, crownMat, capacityPerStyle);
      const t = new THREE.InstancedMesh(trunk, trunkMat, capacityPerStyle);
      c.castShadow = t.castShadow = true;
      c.count = t.count = 0;
      this.crowns.push(c);
      this.trunks.push(t);
      this.counts.push(0);
      this.group.add(c, t);
    });
  }

  add(x: number, z: number, height: number, styleIndex: number, colorJitter: number): void {
    const k = styleIndex % this.crowns.length;
    const crown = this.crowns[k];
    const trunk = this.trunks[k];
    const n = this.counts[k] ?? 0;
    if (!crown || !trunk || n >= crown.instanceMatrix.count) return;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, 0, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), colorJitter * 7),
      new THREE.Vector3(height, height, height),
    );
    crown.setMatrixAt(n, m);
    trunk.setMatrixAt(n, m);
    const color = new THREE.Color(colorJitter > 0.5 ? this.theme.foliage : this.theme.foliageAlt).offsetHSL(0, 0, (colorJitter - 0.5) * 0.08);
    crown.setColorAt(n, color);
    this.counts[k] = n + 1;
    crown.count = trunk.count = n + 1;
  }

  finish(): void {
    for (const m of [...this.crowns, ...this.trunks]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }
}

export class Landscape {
  readonly group = new THREE.Group();
  private readonly waterNormal: THREE.Texture;
  private readonly water: THREE.Mesh;

  constructor(level: LevelData, theme: Theme) {
    const m = tuning.render.metersPerPx;
    const length = level.length * m;
    const back = tuning.render.backDepth;
    const rng = createRng(level.length + level.fire.seed);

    // Sol : grand plan herbeux devant et derrière le plan de jeu, au-delà du monde aussi.
    const groundGeo = new THREE.PlaneGeometry(length + 2000, back + FRONT_DEPTH + 800).rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: theme.grass, roughness: 1 }));
    ground.position.set(length / 2, -0.02, (FRONT_DEPTH - back - 800) / 2);
    ground.receiveShadow = true;
    this.group.add(ground);

    // Eau : lac (ou mer jusqu'à l'horizon pour la côte), avec plage côté terre.
    this.waterNormal = waterNormalTexture();
    this.waterNormal.repeat.set(40, 40);
    const lakeStart = toWorldX(level.lake.start) - (level.lake.start <= 0 ? 1000 : 0);
    const lakeEnd = toWorldX(level.lake.end);
    const lakeDepth = theme.seaHorizon ? 3000 : back + FRONT_DEPTH + 40;
    const waterGeo = new THREE.PlaneGeometry(lakeEnd - lakeStart, lakeDepth).rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(
      waterGeo,
      new THREE.MeshStandardMaterial({ color: theme.water, roughness: 0.08, metalness: 0.1, normalMap: this.waterNormal, normalScale: new THREE.Vector2(0.35, 0.35) }),
    );
    this.water.position.set((lakeStart + lakeEnd) / 2, 0.02, FRONT_DEPTH - lakeDepth / 2);
    this.water.receiveShadow = true;
    this.group.add(this.water);
    const beachWidth = theme.seaHorizon ? 22 : 8;
    const beach = new THREE.Mesh(
      new THREE.PlaneGeometry(beachWidth, lakeDepth).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: theme.shore, roughness: 1 }),
    );
    beach.position.set(lakeEnd + beachWidth / 2, 0, FRONT_DEPTH - lakeDepth / 2);
    beach.receiveShadow = true;
    this.group.add(beach);
    if (theme.seaHorizon) {
      // Mer aussi derrière toute la côte : la terre est une bande devant elle.
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(length + 4000, 2500).rotateX(-Math.PI / 2), this.water.material);
      sea.position.set(length / 2, 0.01, -back - 60 - 1250);
      this.group.add(sea);
    }

    // Relief lointain : crêtes dentelées dans la brume (sauf sur la côte : la mer va jusqu'à l'horizon).
    if (!theme.seaHorizon) this.group.add(this.ridge(length, back + 220, theme.farHeight, theme.farColor, rng));
    this.group.add(this.ridge(length, back + 40, theme.farHeight * 0.45, new THREE.Color(theme.farColor).lerp(new THREE.Color(theme.grass), 0.5).getHex(), rng));

    // Forêts de décor (en profondeur et devant), arbres-obstacles sur le plan de jeu.
    const forest = new Forest(theme, 4000);
    const isLake = (x: number): boolean => x >= lakeStart - 4 && x <= lakeEnd + beachWidth;
    const fireStart = toWorldX(level.fireZone.start);
    const fireEnd = toWorldX(level.fireZone.end);
    const density = tuning.render.decorTreesPer100m / 100;
    for (let x = -200; x < length + 200; x += 1 / density) {
      const jitter = rng();
      const px = x + (rng() - 0.5) * 3;
      if (isLake(px)) continue;
      // Profondeur : surtout en arrière-plan ; quelques arbres au premier plan.
      const front = rng() < 0.12;
      const z = front ? 14 + rng() * 22 : -12 - Math.pow(rng(), 0.7) * (back - 20);
      // On garde une trouée autour de la zone de feu au premier plan pour bien voir les flammes.
      if (front && px > fireStart - 10 && px < fireEnd + 10) continue;
      const h = 7 + rng() * 7;
      forest.add(px, z, h, Math.floor(jitter * 10), jitter);
    }
    // Arbres-obstacles : sur le plan de jeu, hauteur = hauteur de collision du niveau.
    for (const span of level.trees) {
      for (let x = toWorldX(span.start) + 1.5; x < toWorldX(span.end); x += 2.6 + rng() * 1.2) {
        const jitter = rng();
        forest.add(x, (rng() - 0.5) * 6, span.height * m * (0.88 + jitter * 0.12), Math.floor(jitter * 10), jitter);
      }
    }
    forest.finish();
    this.group.add(forest.group);

    if (theme.lighthouse) this.group.add(this.lighthouse(lakeEnd + beachWidth * 0.6, -30));
  }

  /** Crête lointaine : bande de relief avec sommets aléatoires. */
  private ridge(length: number, distance: number, height: number, color: number, rng: () => number): THREE.Mesh {
    const width = length + 3000;
    const segments = 120;
    const geo = new THREE.PlaneGeometry(width, height * 2, segments, 1);
    const pos = geo.getAttribute('position');
    for (let i = 0; i <= segments; i++) {
      // Sommet de la colonne i (ligne du haut) : hauteur variable.
      const top = height * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(i * 0.31 + rng() * 0.8)) * (0.6 + 0.4 * rng()));
      pos.setY(i, top);
      pos.setY(i + segments + 1, -height * 0.2);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }));
    mesh.position.set(length / 2, 0, -distance);
    return mesh;
  }

  private lighthouse(x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xf7f7f2, roughness: 0.6 });
    const red = new THREE.MeshStandardMaterial({ color: 0xd8342c, roughness: 0.6 });
    for (let k = 0; k < 5; k++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(1.6 - k * 0.18, 1.8 - k * 0.18, 3.2, 14), k % 2 ? red : white);
      seg.position.y = 1.6 + k * 3.2;
      seg.castShadow = true;
      g.add(seg);
    }
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.6, 12), new THREE.MeshStandardMaterial({ color: 0xfff3a0, emissive: 0xffd34d, emissiveIntensity: 1.5 }));
    lamp.position.y = 17;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.6, 12), red);
    roof.position.y = 18.6;
    g.add(lamp, roof);
    g.position.set(x, 0, z);
    return g;
  }

  update(timeS: number): void {
    // Vaguelettes qui glissent lentement.
    this.waterNormal.offset.set(timeS * 0.01, timeS * 0.006);
  }
}
