import type { LevelData } from '../config/level';
import { tuning } from '../config/tuning';
import { computeImpact, distributeWater, type CellWater, type DropInput, type Impact, type ReleaseSlice, WaterRelease, WingmanEcho } from './DropSystem';
import { FireModel, parseCells } from './FireModel';
import { Firefighters, type FirefighterStep } from './Firefighters';
import { type FlightEvent, FlightSystem, isHeadingToLake, speedTargetFor } from './FlightSystem';
import { checkLevel } from './levelCheck';
import { type ScoopEvent, ScoopSystem, shouldWarnPullUp } from './ScoopSystem';
import { computeStars, type Outcome, outcomeOf } from './Scoring';
import { Terrain } from './Terrain';
import { Wind } from './Wind';

// Une partie, sans affichage : enchaîne vol, écopage, largage (joueur et ailier), feu, pompiers, vent et score.
// Le jeu 3D et la simulation « joueur parfait » utilisent exactement la même session.

export interface DroppedSlice {
  slice: ReleaseSlice;
  by: 'player' | 'wingman';
}

export interface StepResult {
  flight: FlightEvent[];
  scoop: ScoopEvent[];
  /** Tranches d'eau parties pendant ce pas (pour les particules). */
  dropped: DroppedSlice[];
  firefighters: FirefighterStep;
  /** Cellules dont les flammes viennent de s'éteindre (vapeur, son). */
  extinguishedCells: number[];
  /** Alerte « Remonte ! » qui vient d'apparaître. */
  pullUpStarted: boolean;
  /** Fin de partie survenue pendant ce pas. */
  ended: Outcome | null;
}

export class GameSession {
  readonly terrain: Terrain;
  readonly flight: FlightSystem;
  readonly scoop = new ScoopSystem();
  readonly fire: FireModel;
  readonly firefighters: Firefighters;
  readonly wind: Wind;
  readonly release = new WaterRelease();
  readonly wingmanEcho = new WingmanEcho();
  readonly levelErrors: string[];
  /** Temps de jeu écoulé (s). */
  clockS = 0;
  /** La première sortie compte dès le départ ; chaque demi-tour côté feu en commence une nouvelle. */
  sorties = 1;
  outcome: Outcome = 'playing';
  /** Hauteur visée par le doigt (null : altitude conservée). */
  targetY: number | null = null;
  warningPullUp = false;
  drops = 0;
  private readonly pendingWater: { atS: number; cells: CellWater[] }[] = [];

  constructor(readonly level: LevelData) {
    this.levelErrors = checkLevel(level);
    this.terrain = new Terrain(level);
    this.flight = new FlightSystem(this.terrain, tuning.flight.turnMarginPx * 2, level.groundY - tuning.flight.hitboxHalfHeight * 4);
    this.fire = new FireModel(parseCells(level.fire.cells), { seed: level.fire.seed, housesCanBurn: true });
    level.fire.ignite.forEach((i) => this.fire.ignite(i, level.fire.igniteIntensity));
    this.firefighters = new Firefighters(level.firefighters.map((f) => f.cell));
    this.wind = new Wind(level.wind);
    this.fire.wind = this.wind.value;
  }

  get stars(): number {
    return computeStars({
      extinguished: this.fire.isExtinguished,
      housesDamaged: this.fire.housesDamaged,
      sorties: this.sorties,
      targetSorties: this.level.targetSorties,
    });
  }

  get planeBottomY(): number {
    return this.flight.y + tuning.flight.hitboxHalfHeight;
  }

  get overWater(): boolean {
    return this.terrain.surfaceAt(this.flight.x).kind === 'water';
  }

  dropInput(): DropInput {
    return { x: this.flight.x, vx: this.flight.vx, bottomY: this.planeBottomY, groundY: this.level.groundY, wind: this.fire.wind };
  }

  /** Point d'impact si l'on larguait maintenant. */
  currentImpact(): Impact {
    return computeImpact(this.dropInput());
  }

  /** Vrai à l'approche du feu (aide à la visée). */
  get approachingFire(): boolean {
    const zone = this.level.fireZone;
    const distance = Math.max(0, zone.start - this.flight.x, this.flight.x - zone.end);
    return distance <= tuning.drop.approachDistance;
  }

  /** Un appui = une soute. Refusé pendant un écoulement ou soutes vides. */
  requestDrop(): boolean {
    if (this.release.active || this.outcome !== 'playing') return false;
    const amount = this.scoop.releaseTank();
    if (amount <= 0) return false;
    this.drops++;
    return this.release.start(amount);
  }

  step(dtS: number): StepResult {
    const dt = Math.min(dtS, tuning.flight.maxStepS);
    const result: StepResult = {
      flight: [],
      scoop: [],
      dropped: [],
      firefighters: { jets: [], extinguished: [] },
      extinguishedCells: [],
      pullUpStarted: false,
      ended: null,
    };
    if (dt <= 0) return result;
    this.clockS += dt;
    const { flight, scoop, fire } = this;

    // Vol.
    const speedTarget = speedTargetFor(scoop.scooping, isHeadingToLake(flight.x, flight.direction, this.level.lake), this.overWater);
    result.flight = flight.update(dt, { targetY: this.targetY, loadRatio: scoop.loadRatio, speedTarget });
    for (const event of result.flight) {
      if (event.type === 'hit') scoop.loseWater(tuning.scoop.treeHitWaterLossT);
      if (event.type === 'turnStart' && flight.x > this.level.length / 2) this.sorties++;
    }

    // Écopage et alerte « Remonte ! ».
    result.scoop = scoop.update(dt, scoop.isInBand(this.overWater, this.planeBottomY, this.level.groundY));
    const warn = shouldWarnPullUp(this.terrain, flight.x, this.planeBottomY, flight.direction);
    result.pullUpStarted = warn && !this.warningPullUp;
    this.warningPullUp = warn;

    // Largage du joueur, puis de l'ailier (même eau, même endroit, plus tard).
    for (const slice of this.release.update(dt, this.dropInput())) {
      this.scheduleWater(slice);
      result.dropped.push({ slice, by: 'player' });
      if (tuning.wingman.enabled && tuning.wingman.drops) this.wingmanEcho.push(this.clockS, tuning.wingman.delayS, slice);
    }
    for (const slice of this.wingmanEcho.due(this.clockS)) {
      this.scheduleWater(slice);
      result.dropped.push({ slice, by: 'wingman' });
    }

    // L'eau touche le feu à la fin de sa chute.
    const before = fire.cells.map((c) => c.intensity);
    for (let i = this.pendingWater.length - 1; i >= 0; i--) {
      const pending = this.pendingWater[i];
      if (pending && pending.atS <= this.clockS) {
        pending.cells.forEach((c) => fire.applyWater(c.index, c.amountT));
        this.pendingWater.splice(i, 1);
      }
    }

    // Feu, vent, pompiers.
    fire.wind = this.wind.update(dt);
    fire.update(dt);
    result.firefighters = this.firefighters.update(dt, fire);
    fire.cells.forEach((c, i) => {
      if ((before[i] ?? 0) > 0 && c.intensity <= 0) result.extinguishedCells.push(i);
    });

    // Fin de partie.
    if (this.outcome === 'playing') {
      this.outcome = outcomeOf(fire.isExtinguished, fire.housesLost, this.level.maxHousesLost);
      if (this.outcome !== 'playing') result.ended = this.outcome;
    }
    return result;
  }

  private scheduleWater(slice: ReleaseSlice): void {
    const cells = distributeWater(slice.impact, slice.amountT, this.level.fireZone.start, tuning.fire.cellSize, this.fire.cells.length);
    this.pendingWater.push({ atS: this.clockS + slice.impact.fallTimeS, cells });
  }
}
