import * as THREE from 'three';
import type { LevelData } from '../config/level';
import { THEMES } from '../config/themes';
import { tuning } from '../config/tuning';
import { sfx } from '../audio/SfxSynth';
import { GameSession, type StepResult } from '../systems/GameSession';
import { createRng } from '../utils/rng';
import { setGroundY, toWorld, toWorldX, toWorldY } from './coords';
import { FireRender } from './FireRender';
import { FirefightersRender } from './FirefightersRender';
import { Landscape } from './Landscape';
import { PlaneVisual } from './PlaneModel';
import type { Stage } from './Stage';
import { WaterFx } from './WaterFx';

// Une partie affichée : session de jeu + rendu 3D (paysage, feu, eau, pompiers, avion, ailier, caméra).
// En mode démo (écran titre), un pilote automatique tient le manche.

interface PlaneSample {
  clockS: number;
  x: number;
  y: number;
  heading: number;
  pitch: number;
  turn: number;
}

export class GameView {
  readonly session: GameSession;
  private readonly root = new THREE.Group();
  private readonly landscape: Landscape;
  private readonly fireRender: FireRender;
  private readonly ffRender: FirefightersRender;
  private readonly water = new WaterFx();
  private readonly plane: PlaneVisual;
  private readonly wingman: PlaneVisual;
  private readonly history: PlaneSample[] = [];
  private readonly rng = createRng(1);
  private cameraX: number;
  private elapsedS = 0;
  private readonly turnRadius = 30;

  constructor(
    private readonly stage: Stage,
    readonly level: LevelData,
    model: THREE.Object3D,
    readonly demo = false,
  ) {
    setGroundY(level.groundY);
    const theme = THEMES[level.theme];
    this.session = new GameSession(level);
    stage.applyTheme(theme);
    this.landscape = new Landscape(level, theme);
    this.fireRender = new FireRender(level, theme, this.session.fire);
    this.ffRender = new FirefightersRender(level);
    this.plane = new PlaneVisual(model);
    this.wingman = new PlaneVisual(model.clone());
    this.root.add(this.landscape.group, this.fireRender.group, this.ffRender.group, this.water.group, this.plane.root, this.wingman.root);
    stage.scene.add(this.root);
    this.cameraX = toWorldX(this.session.flight.x);
    this.resize();
    if (!demo) {
      sfx.startEngine();
      for (const e of this.session.levelErrors) console.error(e);
    }
  }

  /** Hauteur visée depuis la position verticale du doigt sur l'écran (0 = haut, 1 = bas). */
  setFinger(fraction: number | null): void {
    this.session.targetY = fraction === null ? null : fraction * tuning.world.height;
  }

  drop(): boolean {
    const ok = this.session.requestDrop();
    if (ok && !this.demo) sfx.drop(tuning.drop.releaseDurationS);
    return ok;
  }

  update(dtS: number): StepResult {
    const dt = Math.min(dtS, tuning.flight.maxStepS);
    this.elapsedS += dt;
    if (this.demo) this.autopilot();
    const result = this.session.step(dt);
    const { flight, scoop } = this.session;

    // Avion et ailier.
    const pos = toWorld(flight.x, flight.y);
    this.plane.set(pos, flight.heading, flight.tiltDeg, flight.turnProgress, this.turnRadius);
    this.history.push({ clockS: this.session.clockS, x: flight.x, y: flight.y, heading: flight.heading, pitch: flight.tiltDeg, turn: flight.turnProgress });
    this.updateWingman();

    // Eau : tranches du joueur et de l'ailier, éclaboussures à l'arrivée.
    for (const d of result.dropped) {
      const from = d.by === 'player' ? pos.clone().setY(pos.y - 1.5) : this.wingman.root.position.clone().setY(this.wingman.root.position.y - 1.5);
      this.water.release(from, d.slice.impact, Math.ceil(tuning.drop.particleCount / tuning.drop.releaseSlices));
      const impact = d.slice.impact;
      window.setTimeout(() => this.water.splash(impact), impact.fallTimeS * 1000);
    }
    if (scoop.scooping) this.water.scoopSpray(dt, new THREE.Vector3(pos.x - flight.direction * 6, 0, pos.z), flight.direction);
    // Aide à la visée : seulement à l'approche du feu, avec de l'eau à bord.
    const showAim = scoop.totalT > 0 && !flight.turning && this.session.approachingFire && !this.demo;
    this.water.aim(showAim, showAim ? this.session.currentImpact() : null);

    this.fireRender.update(dt, this.elapsedS, this.session.fire, result.extinguishedCells);
    this.ffRender.update(dt, this.elapsedS, result.firefighters);
    this.water.update(dt);
    this.landscape.update(this.elapsedS);

    // Caméra : suit l'avion en montrant l'espace devant lui.
    const leadM = this.viewWidthMeters() * tuning.render.cameraLead * Math.cos(flight.heading);
    const targetX = pos.x + leadM;
    const alpha = 1 - Math.pow(1 - tuning.render.cameraFollowLerp, dt * tuning.flight.referenceFps);
    this.cameraX += (targetX - this.cameraX) * alpha;
    this.stage.frame(this.cameraX, toWorldY(tuning.render.cameraTargetY), this.elapsedS);

    if (!this.demo) this.playSounds(result, dt);
    return result;
  }

  private playSounds(result: StepResult, dt: number): void {
    const { flight, scoop } = this.session;
    sfx.updateEngine(flight.speed / tuning.flight.scrollSpeed, scoop.loadRatio);
    sfx.setScooping(scoop.scooping);
    sfx.crackle(dt, this.visibleHeat());
    if (result.flight.some((e) => e.type === 'hit')) sfx.thump();
    if (result.scoop.some((e) => e.type === 'allFull')) sfx.full();
    if (result.pullUpStarted) sfx.warning();
    if (result.extinguishedCells.length > 0) sfx.hiss(this.session.clockS * 1000);
  }

  /** Chaleur du feu visible à l'écran, pour le volume du crépitement. */
  private visibleHeat(): number {
    const half = this.viewWidthMeters() / 2;
    const size = tuning.fire.cellSize * tuning.render.metersPerPx;
    const origin = toWorldX(this.level.fireZone.start);
    return this.session.fire.cells.reduce((sum, c, i) => {
      const x = origin + (i + 0.5) * size;
      return c.intensity > 0 && Math.abs(x - this.cameraX) < half ? sum + c.intensity : sum;
    }, 0);
  }

  private updateWingman(): void {
    const cfg = tuning.wingman;
    this.wingman.root.visible = cfg.enabled;
    const target = this.session.clockS - cfg.delayS;
    while (this.history.length > 2 && (this.history[1]?.clockS ?? Infinity) <= target) this.history.shift();
    const a = this.history[0];
    const b = this.history[1] ?? a;
    if (!a || !b) return;
    // Avant d'avoir assez d'historique, l'ailier vole en ligne droite derrière.
    const early = target < a.clockS;
    const span = b.clockS - a.clockS;
    const t = early ? 0 : span > 0 ? Math.min(1, (target - a.clockS) / span) : 0;
    const lerp = (u: number, v: number): number => u + (v - u) * t;
    const lagPx = early ? (a.clockS - target) * tuning.flight.scrollSpeed : 0;
    const pos = toWorld(lerp(a.x, b.x) - lagPx, lerp(a.y, b.y) + cfg.offsetY, tuning.render.wingmanDepth);
    this.wingman.set(pos, lerp(a.heading, b.heading), lerp(a.pitch, b.pitch), lerp(a.turn, b.turn), this.turnRadius);
  }

  /** Pilote automatique de l'écran titre : écope, survole le feu, largue. */
  private autopilot(): void {
    const s = this.session;
    const { flight, scoop, fire } = s;
    const level = this.level;
    const wantsWater = s.overWater && !scoop.isFull && !s.warningPullUp && Math.abs(level.lake.end - flight.x) > tuning.scoop.pullUpWarningDistance;
    s.targetY = wantsWater ? level.groundY : level.groundY - tuning.simulation.cruiseHeight - tuning.flight.hitboxHalfHeight;
    if (scoop.totalT > 0 && !flight.turning && !s.release.active) {
      const impact = s.currentImpact();
      const index = Math.floor((impact.centerX - level.fireZone.start) / tuning.fire.cellSize);
      if ((fire.cells[index]?.intensity ?? 0) > 0 && this.rng() < 0.05) s.requestDrop();
    }
    // En démo, le feu ne s'éteint jamais complètement : on rallume un foyer de temps en temps.
    if (fire.burningCount < 3) fire.ignite(Math.floor(this.rng() * fire.cells.length), 2);
  }

  private viewWidthMeters(): number {
    const cam = this.stage.camera;
    return 2 * this.stage.cameraDistance * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect;
  }

  resize(): void {
    this.stage.resize();
    const h = this.stage.renderer.domElement.height;
    const fov = this.stage.camera.fov;
    this.fireRender.setViewportHeight(h, fov);
    this.ffRender.setViewportHeight(h, fov);
    this.water.setViewportHeight(h, fov);
  }

  dispose(): void {
    if (!this.demo) sfx.stopEngine();
    this.stage.scene.remove(this.root);
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.InstancedMesh) {
        // Le modèle de l'avion est partagé entre les parties : on ne libère que le décor.
        if (o.userData['shared']) return;
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => m.dispose());
      }
    });
  }
}
