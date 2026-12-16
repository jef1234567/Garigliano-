import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import type { Theme } from '../config/themes';
import { tuning } from '../config/tuning';

// Scène 3D : rendu, caméra de profil, ciel physique avec nuages, soleil, brume, reflets d'environnement.
// La caméra regarde le plan de jeu (z = 0) exactement de face : la hauteur à l'écran correspond
// linéairement à la hauteur dans le jeu, ce qui permet de piloter au doigt sans décalage.

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  private readonly sky = new Sky();
  private readonly hemi: THREE.HemisphereLight;
  private pixelRatio: number;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, tuning.render.maxPixelRatio);
    this.renderer.setPixelRatio(this.pixelRatio);

    this.camera = new THREE.PerspectiveCamera(tuning.render.cameraFov, 16 / 9, 1, 4000);
    this.sky.scale.setScalar(3500);
    this.scene.add(this.sky);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.1);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(tuning.render.shadowMapSize, tuning.render.shadowMapSize);
    // Ombre sur une zone autour de l'avion (la cible du soleil suit l'avion).
    const s = this.sun.shadow.camera;
    s.left = -60;
    s.right = 60;
    s.top = 60;
    s.bottom = -60;
    s.near = 1;
    s.far = 400;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun, this.sun.target);
    this.resize();
  }

  /** Distance de la caméra au plan de jeu pour voir exactement la hauteur du monde logique. */
  get cameraDistance(): number {
    const halfHeight = (tuning.world.height * tuning.render.metersPerPx) / 2;
    return halfHeight / Math.tan(THREE.MathUtils.degToRad(tuning.render.cameraFov / 2));
  }

  applyTheme(theme: Theme): void {
    const u = this.sky.material.uniforms;
    const elevation = THREE.MathUtils.degToRad(theme.sunElevation);
    const azimuth = THREE.MathUtils.degToRad(theme.sunAzimuth);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2 - elevation, azimuth);
    // Soleil devant la caméra (vers le fond), légèrement de côté : la scène est éclairée de trois quarts.
    sunDir.z = -Math.abs(sunDir.z) - 0.2;
    sunDir.normalize();
    u['sunPosition']!.value.copy(sunDir);
    u['turbidity']!.value = theme.id === 'collines' ? 6 : 3;
    u['rayleigh']!.value = theme.id === 'collines' ? 2.4 : 1.2;
    u['mieCoefficient']!.value = 0.005;
    u['mieDirectionalG']!.value = 0.85;
    u['cloudCoverage']!.value = theme.id === 'cote' ? 0.25 : 0.4;
    u['cloudElevation']!.value = 0.35;
    this.sunDirection.copy(sunDir);
    this.sun.color.setHex(theme.sunColor);
    this.sun.intensity = theme.sunIntensity;
    this.hemi.color.setHex(theme.hemiSky);
    this.hemi.groundColor.setHex(theme.hemiGround);
    this.scene.fog = new THREE.Fog(theme.fogColor, theme.fogNear, theme.fogFar);
    // Reflets d'environnement (carrosserie, eau) calculés une fois à partir du ciel.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const skyCopy = new Sky();
    skyCopy.scale.setScalar(3500);
    for (const key of Object.keys(u)) skyCopy.material.uniforms[key]!.value = u[key]!.value;
    envScene.add(skyCopy);
    this.scene.environment = pmrem.fromScene(envScene).texture;
    this.scene.environmentIntensity = 0.6;
    pmrem.dispose();
  }

  readonly sunDirection = new THREE.Vector3(0, 1, -1);

  /** Place la caméra face au point (x, y) du monde 3D, et la lumière autour de lui. */
  frame(worldX: number, worldY: number, timeS: number): void {
    this.camera.position.set(worldX, worldY, this.cameraDistance);
    this.camera.lookAt(worldX, worldY, 0);
    this.sky.position.copy(this.camera.position);
    this.sky.material.uniforms['time']!.value = timeS;
    this.sun.position.set(worldX, 0, 0).addScaledVector(this.sunDirection, 200);
    this.sun.target.position.set(worldX, 0, -20);
  }

  resize(): void {
    const parent = this.canvas.parentElement;
    const width = parent?.clientWidth ?? window.innerWidth;
    const height = parent?.clientHeight ?? window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  /** Mode économie : densité de pixels réduite quand l'appareil peine. */
  lowerQuality(): void {
    if (this.pixelRatio <= 1) return;
    this.pixelRatio = 1;
    this.renderer.setPixelRatio(1);
    this.resize();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}
