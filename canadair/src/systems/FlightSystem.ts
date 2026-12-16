import { tuning } from '../config/tuning';
import type { SurfaceKind, Terrain } from './Terrain';

// Vol de l'avion, sans affichage : défilement automatique, altitude au doigt avec lissage,
// montée plus lente chargé, inclinaison, demi-tour automatique, rebond sur arbres et sol.

export type Direction = 1 | -1;

export interface FlightInput {
  /** Hauteur visée (ordonnée du doigt), ou null si aucun doigt : l'avion garde son altitude. */
  targetY: number | null;
  /** Charge d'eau de 0 (vide) à 1 (plein). */
  loadRatio: number;
  /** Vitesse horizontale visée ; par défaut la vitesse de croisière. */
  speedTarget?: number;
}

export type FlightEvent =
  | { type: 'hit'; surface: Exclude<SurfaceKind, 'water'> }
  | { type: 'turnStart' }
  | { type: 'turnEnd'; direction: Direction };

type FlightConfig = typeof tuning.flight;

export class FlightSystem {
  x: number;
  y: number;
  /** Vitesse verticale (px/s, positive vers le bas). */
  vy = 0;
  /** Vitesse horizontale (valeur absolue, px/s). */
  speed: number;
  direction: Direction = 1;
  /** Inclinaison en degrés, positive quand le nez monte. */
  tiltDeg = 0;
  turning = false;
  private turnElapsedS = 0;
  private controlLockS = 0;
  private hitCooldownS = 0;

  constructor(
    private readonly terrain: Terrain,
    startX: number,
    startY: number,
    private readonly cfg: FlightConfig = tuning.flight,
  ) {
    this.x = startX;
    this.y = startY;
    this.speed = cfg.scrollSpeed;
  }

  /** Avancement du demi-tour de 0 à 1 (0 hors demi-tour). */
  get turnProgress(): number {
    return this.turning ? Math.min(this.turnElapsedS / this.cfg.turnDurationS, 1) : 0;
  }

  /** Vitesse horizontale signée. */
  get vx(): number {
    return this.speed * this.direction * Math.cos(Math.PI * this.turnProgress);
  }

  /** Cap visuel en radians : 0 vers la droite, π vers la gauche (le demi-tour tourne en continu). */
  get heading(): number {
    const start = this.direction === 1 ? 0 : Math.PI;
    return start + Math.PI * this.turnProgress;
  }

  update(dtS: number, input: FlightInput): FlightEvent[] {
    const cfg = this.cfg;
    const dt = Math.min(dtS, cfg.maxStepS);
    const events: FlightEvent[] = [];
    if (dt <= 0) return events;
    this.hitCooldownS = Math.max(0, this.hitCooldownS - dt);
    this.updateHorizontal(dt, input, events);
    this.updateVertical(dt, input);
    this.resolveCollision(events);
    this.updateTilt(dt);
    return events;
  }

  private updateHorizontal(dt: number, input: FlightInput, events: FlightEvent[]): void {
    const cfg = this.cfg;
    const target = input.speedTarget ?? cfg.scrollSpeed;
    const step = cfg.speedChangeRate * dt;
    this.speed += Math.max(-step, Math.min(step, target - this.speed));

    if (this.turning) {
      this.turnElapsedS += dt;
      if (this.turnElapsedS >= cfg.turnDurationS) {
        this.turning = false;
        this.turnElapsedS = 0;
        this.direction = this.direction === 1 ? -1 : 1;
        events.push({ type: 'turnEnd', direction: this.direction });
      }
    } else {
      const atEnd =
        (this.direction === 1 && this.x >= this.terrain.length - cfg.turnMarginPx) ||
        (this.direction === -1 && this.x <= cfg.turnMarginPx);
      if (atEnd) {
        this.turning = true;
        this.turnElapsedS = 0;
        events.push({ type: 'turnStart' });
      }
    }
    // Pendant le demi-tour, la vitesse suit un cosinus : l'avion ralentit, s'arrête puis repart.
    this.x += this.vx * dt;
  }

  private updateVertical(dt: number, input: FlightInput): void {
    const cfg = this.cfg;
    if (this.controlLockS > 0) {
      // Rebond : l'avion remonte puis se stabilise, sans contrôle.
      this.controlLockS -= dt;
      const brake = cfg.bounceDecel * dt;
      this.vy = this.vy < 0 ? Math.min(0, this.vy + brake) : Math.max(0, this.vy - brake);
      this.y += this.vy * dt;
    } else if (input.targetY === null || this.turning) {
      this.vy = 0;
    } else {
      const alpha = 1 - Math.pow(1 - cfg.followSmoothing, dt * cfg.referenceFps);
      const load = Math.max(0, Math.min(1, input.loadRatio));
      const maxClimb = cfg.maxClimbRateEmpty + (cfg.maxClimbRateFull - cfg.maxClimbRateEmpty) * load;
      let dy = (input.targetY - this.y) * alpha;
      dy = Math.max(-maxClimb * dt, Math.min(cfg.maxDescentRate * dt, dy));
      this.vy = dy / dt;
      this.y += dy;
    }
    if (this.y < cfg.ceilingY) {
      this.y = cfg.ceilingY;
      this.vy = Math.max(0, this.vy);
    }
  }

  private resolveCollision(events: FlightEvent[]): void {
    const cfg = this.cfg;
    const surface = this.terrain.surfaceAt(this.x);
    const limitY = surface.topY - cfg.hitboxHalfHeight;
    if (this.y <= limitY) return;
    this.y = limitY;
    if (surface.kind === 'water') {
      // Sur l'eau, l'avion glisse à la surface (écopage), sans rebond.
      this.vy = Math.min(0, this.vy);
      return;
    }
    // Arbres ou sol : rebond doux vers le haut, jamais de crash.
    this.vy = -cfg.bounceSpeed;
    this.controlLockS = cfg.bounceLockS;
    if (this.hitCooldownS <= 0) {
      this.hitCooldownS = cfg.hitCooldownS;
      events.push({ type: 'hit', surface: surface.kind });
    }
  }

  private updateTilt(dt: number): void {
    const cfg = this.cfg;
    const target = Math.max(-cfg.maxTiltDeg, Math.min(cfg.maxTiltDeg, -this.vy * cfg.tiltPerSpeed));
    const alpha = 1 - Math.pow(1 - cfg.tiltSmoothing, dt * cfg.referenceFps);
    this.tiltDeg += (target - this.tiltDeg) * alpha;
  }
}

/** Vitesse visée : lente pendant l'écopage, rapide quand on repart vers le lac, croisière sinon. */
export function speedTargetFor(scooping: boolean, headingToLake: boolean, overWater: boolean): number {
  if (scooping) return tuning.flight.scoopSpeed;
  if (headingToLake && !overWater) return tuning.flight.returnSpeed;
  return tuning.flight.scrollSpeed;
}

/** Vrai si le lac est devant l'avion. */
export function isHeadingToLake(x: number, direction: Direction, lake: { start: number; end: number }): boolean {
  const center = (lake.start + lake.end) / 2;
  return (center - x) * direction > 0;
}
