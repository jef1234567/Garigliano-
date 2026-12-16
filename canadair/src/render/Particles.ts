import * as THREE from 'three';

// Réserve de particules recyclées (aucune création pendant le jeu) affichées en points à bords doux.
// Chaque particule : position, vitesse, gravité, frottement, durée de vie, taille et opacité qui évoluent.

export interface ParticleSpec {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Durée de vie (s). */
  life: number;
  sizeStart: number;
  sizeEnd: number;
  alphaStart: number;
  alphaEnd: number;
  color: THREE.Color;
  /** Accélération verticale (m/s², négatif = chute). */
  gravity?: number;
  /** Frottement de l'air (fraction de vitesse perdue par seconde). */
  drag?: number;
  /** Vent horizontal (m/s²) appliqué à cette particule. */
  wind?: number;
}

const VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  uniform float uScale;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / max(-mv.z, 0.001);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float soft = smoothstep(1.0, 0.0, d);
    if (soft * vAlpha < 0.01) discard;
    gl_FragColor = vec4(vColor, soft * vAlpha);
    #include <colorspace_fragment>
  }
`;

export class ParticleSystem {
  readonly points: THREE.Points;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly color: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly sizeRange: Float32Array;
  private readonly alphaRange: Float32Array;
  private readonly physics: Float32Array;
  private next = 0;
  private readonly geometry = new THREE.BufferGeometry();

  constructor(private readonly capacity: number, blending: THREE.Blending) {
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.color = new Float32Array(capacity * 3);
    this.age = new Float32Array(capacity).fill(1);
    this.life = new Float32Array(capacity).fill(1);
    this.sizeRange = new Float32Array(capacity * 2);
    this.alphaRange = new Float32Array(capacity * 2);
    this.physics = new Float32Array(capacity * 3);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.color, 3).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new THREE.Points(this.geometry, material);
    this.points.frustumCulled = false;
  }

  /** Échelle des tailles selon la hauteur de l'écran (en pixels). */
  setViewportHeight(pixels: number, fovDeg: number): void {
    (this.points.material as THREE.ShaderMaterial).uniforms['uScale']!.value = pixels / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  emit(p: ParticleSpec): void {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([p.vx, p.vy, p.vz], i * 3);
    this.color.set([p.color.r, p.color.g, p.color.b], i * 3);
    this.age[i] = 0;
    this.life[i] = p.life;
    this.sizeRange.set([p.sizeStart, p.sizeEnd], i * 2);
    this.alphaRange.set([p.alphaStart, p.alphaEnd], i * 2);
    this.physics.set([p.gravity ?? 0, p.drag ?? 0, p.wind ?? 0], i * 3);
    this.size[i] = p.sizeStart;
    this.alpha[i] = p.alphaStart;
  }

  update(dt: number): void {
    for (let i = 0; i < this.capacity; i++) {
      const life = this.life[i] ?? 1;
      let age = this.age[i] ?? 1;
      if (age >= life) {
        this.alpha[i] = 0;
        continue;
      }
      age += dt;
      this.age[i] = age;
      const t = Math.min(1, age / life);
      const k = i * 3;
      const gravity = this.physics[k] ?? 0;
      const drag = Math.max(0, 1 - (this.physics[k + 1] ?? 0) * dt);
      const wind = this.physics[k + 2] ?? 0;
      const vx = ((this.vel[k] ?? 0) + wind * dt) * drag;
      const vy = ((this.vel[k + 1] ?? 0) + gravity * dt) * drag;
      const vz = (this.vel[k + 2] ?? 0) * drag;
      this.vel[k] = vx;
      this.vel[k + 1] = vy;
      this.vel[k + 2] = vz;
      this.pos[k] = (this.pos[k] ?? 0) + vx * dt;
      this.pos[k + 1] = (this.pos[k + 1] ?? 0) + vy * dt;
      this.pos[k + 2] = (this.pos[k + 2] ?? 0) + vz * dt;
      const s0 = this.sizeRange[i * 2] ?? 0;
      const s1 = this.sizeRange[i * 2 + 1] ?? 0;
      const a0 = this.alphaRange[i * 2] ?? 0;
      const a1 = this.alphaRange[i * 2 + 1] ?? 0;
      this.size[i] = s0 + (s1 - s0) * t;
      // Apparition rapide puis évolution vers l'opacité finale.
      const fadeIn = Math.min(1, age / Math.min(0.15, life * 0.2));
      this.alpha[i] = (a0 + (a1 - a0) * t) * fadeIn;
    }
    for (const name of ['position', 'aSize', 'aAlpha', 'aColor']) this.geometry.getAttribute(name).needsUpdate = true;
  }

  /** Particules encore visibles (pour les tests). */
  get alive(): number {
    let n = 0;
    for (let i = 0; i < this.capacity; i++) if ((this.age[i] ?? 1) < (this.life[i] ?? 1)) n++;
    return n;
  }
}
