import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { tuning } from '../config/tuning';

// Modèle du Canadair : le CL-215 en glTF s'il est présent (non publié dans le dépôt public),
// sinon un avion de remplacement construit avec des formes simples. Nez vers +X, haut vers +Y.

export const MODEL_URL = './assets/models/canadair-cl215.glb';

/** Longueur visée et position du bas de la coque (bas de la boîte de collision), en mètres. */
function targetLength(): number {
  return tuning.render.planeLengthPx * tuning.render.metersPerPx;
}
function hullBottom(): number {
  return -tuning.flight.hitboxHalfHeight * tuning.render.metersPerPx;
}

/** Met le modèle à l'échelle et le centre : longueur visée, bas de la coque au bas de la boîte de collision. */
function normalize(object: THREE.Object3D): THREE.Object3D {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const scale = targetLength() / size.x;
  object.scale.multiplyScalar(scale);
  const scaled = new THREE.Box3().setFromObject(object);
  const center = scaled.getCenter(new THREE.Vector3());
  object.position.sub(new THREE.Vector3(center.x, scaled.min.y - hullBottom(), center.z));
  const wrapper = new THREE.Group();
  wrapper.add(object);
  return wrapper;
}

/** Charge le modèle glTF ; renvoie null s'il est absent ou illisible. */
export async function loadCanadair(): Promise<THREE.Object3D | null> {
  try {
    const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
    const model = gltf.scene;
    // Dans le fichier, le nez pointe vers +Z : on le tourne vers +X.
    model.rotation.y = Math.PI / 2;
    model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return normalize(model);
  } catch {
    return null;
  }
}

/** Canadair de remplacement : coque de bateau, aile haute, deux moteurs, dérive haute, flotteurs. */
export function buildFallbackCanadair(): THREE.Object3D {
  const g = new THREE.Group();
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf2bd1d, roughness: 0.45, metalness: 0.1 });
  const red = new THREE.MeshStandardMaterial({ color: 0xd1302a, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d2a36, roughness: 0.2, metalness: 0.4 });
  const L = 19.8;
  // Coque : profil de révolution, nez arrondi, queue effilée.
  const profile = [
    [0, 0],
    [0.9, 0.4],
    [1.35, 1.8],
    [1.4, 5],
    [1.25, 11],
    [0.8, 16],
    [0.35, L],
  ].map(([r, y]) => new THREE.Vector2(r ?? 0, y ?? 0));
  const hull = new THREE.Mesh(new THREE.LatheGeometry(profile, 20).rotateZ(-Math.PI / 2).translate(L / 2, 0, 0), yellow);
  hull.scale.set(1, 1.15, 0.85);
  // Ventre rouge (bas de la coque) et vitres du cockpit.
  const belly = new THREE.Mesh(new THREE.BoxGeometry(L * 0.62, 0.5, 2.2), red);
  belly.position.set(L * 0.12, -1.35, 0);
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 2.2), dark);
  cockpit.position.set(L * 0.36, 0.9, 0);
  cockpit.rotation.z = -0.35;
  // Aile haute et bouts d'aile rouges.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 28.6), yellow);
  wing.position.set(1.5, 1.9, 0);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.36, 2.2), red);
    tip.position.set(1.5, 1.9, side * 13.3);
    // Moteur : nacelle et cône rouge.
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.7, 5, 12).rotateZ(Math.PI / 2), yellow);
    nacelle.position.set(2.6, 1.7, side * 4.4);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1, 12).rotateZ(-Math.PI / 2), red);
    spinner.position.set(5.6, 1.7, side * 4.4);
    // Flotteur sous le bout d'aile.
    const float = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 2.4, 4, 8).rotateZ(Math.PI / 2), yellow);
    float.position.set(1.6, -0.2, side * 11.8);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2, 0.2), dark);
    strut.position.set(1.6, 0.85, side * 11.8);
    g.add(tip, nacelle, spinner, float, strut);
  }
  // Dérive haute et plan horizontal.
  const fin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 5.5, 0.3), yellow);
  fin.position.set(-8.2, 3.2, 0);
  fin.rotation.z = 0.35;
  const stab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 10), red);
  stab.position.set(-8.8, 1.4, 0);
  g.add(hull, belly, cockpit, wing, fin, stab);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return normalize(g);
}

/**
 * Avion affiché : position, cap (le demi-tour passe dans la profondeur), cabré selon la vitesse verticale,
 * roulis pendant le virage. Le modèle est partagé (le clone de l'ailier réutilise ses géométries).
 */
export class PlaneVisual {
  readonly root = new THREE.Group();
  private readonly attitude = new THREE.Group();

  constructor(model: THREE.Object3D) {
    this.attitude.add(model);
    this.root.add(this.attitude);
  }

  /**
   * @param heading cap en radians (0 vers +X, π vers -X), tourné vers le fond pendant le demi-tour.
   * @param pitchDeg cabré en degrés (positif = nez en haut).
   * @param turnProgress avancement du demi-tour (0 à 1) : roulis et écart en profondeur.
   */
  set(position: THREE.Vector3, heading: number, pitchDeg: number, turnProgress: number, turnRadius: number): void {
    const swing = Math.sin(Math.PI * turnProgress);
    this.root.position.set(position.x, position.y, position.z - swing * turnRadius);
    this.root.rotation.set(0, heading, 0);
    this.attitude.rotation.set(-swing * 0.6, 0, THREE.MathUtils.degToRad(pitchDeg));
  }
}
