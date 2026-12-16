import { tuning } from '../config/tuning';
import type { Direction } from './FlightSystem';
import type { Terrain } from './Terrain';

// Écopage et perte d'eau sur les arbres, sans affichage.
// Les soutes se remplissent l'une après l'autre ; sortir de la bande met en pause sans remise à zéro.

export type ScoopEvent =
  | { type: 'scoopStart' }
  | { type: 'scoopStop' }
  | { type: 'tankFull'; index: number }
  | { type: 'allFull' };

type ScoopConfig = typeof tuning.scoop;

/** Tolérance d'arrondi : une soute à moins d'un microgramme près est pleine. */
const EPSILON_T = 1e-9;

export class ScoopSystem {
  /** Contenu de chaque soute, en tonnes. */
  readonly tanks: number[];
  scooping = false;

  constructor(
    private readonly bandHeight: number = tuning.scoop.scoopBandHeight,
    private readonly cfg: ScoopConfig = tuning.scoop,
  ) {
    this.tanks = new Array<number>(cfg.tankCount).fill(0);
  }

  get capacityT(): number {
    return this.cfg.tankCount * this.cfg.tankCapacityT;
  }

  get totalT(): number {
    return this.tanks.reduce((sum, t) => sum + t, 0);
  }

  get isFull(): boolean {
    return this.totalT >= this.capacityT - EPSILON_T;
  }

  /** Charge de 0 (vide) à 1 (plein). */
  get loadRatio(): number {
    return this.totalT / this.capacityT;
  }

  /** Vrai si le bas de l'avion est dans la bande d'écopage au-dessus de l'eau. */
  isInBand(overWater: boolean, planeBottomY: number, waterY: number): boolean {
    return overWater && planeBottomY >= waterY - this.bandHeight;
  }

  update(dtS: number, inBand: boolean): ScoopEvent[] {
    const events: ScoopEvent[] = [];
    const scooping = inBand && !this.isFull;
    if (scooping !== this.scooping) {
      this.scooping = scooping;
      events.push({ type: scooping ? 'scoopStart' : 'scoopStop' });
    }
    if (!scooping || dtS <= 0) return events;

    let water = (this.capacityT / this.cfg.scoopTimeFullS) * dtS;
    for (let i = 0; i < this.tanks.length && water > 0; i++) {
      const current = this.tanks[i] ?? 0;
      const room = this.cfg.tankCapacityT - current;
      if (room <= EPSILON_T) continue;
      const added = Math.min(room, water);
      water -= added;
      if (room - added <= EPSILON_T) {
        this.tanks[i] = this.cfg.tankCapacityT;
        events.push({ type: 'tankFull', index: i });
      } else {
        this.tanks[i] = current + added;
      }
    }
    if (this.isFull) {
      this.scooping = false;
      events.push({ type: 'allFull' }, { type: 'scoopStop' });
    }
    return events;
  }

  /** Largage : vide entièrement la soute la plus remplie (un appui = une soute). Renvoie les tonnes larguées. */
  releaseTank(): number {
    let best = -1;
    this.tanks.forEach((t, i) => {
      if (t > EPSILON_T && (best < 0 || t > (this.tanks[best] ?? 0))) best = i;
    });
    if (best < 0) return 0;
    const amount = this.tanks[best] ?? 0;
    this.tanks[best] = 0;
    return amount;
  }

  /** Retire de l'eau (choc sur les arbres), en commençant par la dernière soute remplie. Renvoie la quantité perdue. */
  loseWater(amountT: number): number {
    let remaining = amountT;
    for (let i = this.tanks.length - 1; i >= 0 && remaining > 0; i--) {
      const current = this.tanks[i] ?? 0;
      const removed = Math.min(current, remaining);
      this.tanks[i] = current - removed;
      remaining -= removed;
    }
    return amountT - remaining;
  }
}

/**
 * Alerte « Remonte ! » : au-dessus de l'eau, à moins de `pullUpWarningDistance` de la rive
 * dans le sens du vol, s'il y a un obstacle après la rive et que l'avion est plus bas que sa cime.
 */
export function shouldWarnPullUp(
  terrain: Terrain,
  x: number,
  planeBottomY: number,
  direction: Direction,
  cfg: ScoopConfig = tuning.scoop,
): boolean {
  if (terrain.surfaceAt(x).kind !== 'water') return false;
  const { lake } = terrain.level;
  const shoreX = direction === 1 ? lake.end : lake.start;
  const distance = (shoreX - x) * direction;
  if (distance > cfg.pullUpWarningDistance) return false;
  const beyondX = direction === 1 ? shoreX : shoreX - 1;
  if (beyondX < 0 || beyondX >= terrain.length) return false;
  const beyond = terrain.surfaceAt(beyondX);
  return planeBottomY > beyond.topY - cfg.pullUpClearance;
}
