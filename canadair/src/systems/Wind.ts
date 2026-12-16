import type { LevelData } from '../config/level';

// Vent variable : il peut changer de sens au cours de la partie.
export class Wind {
  private elapsedS = 0;

  constructor(private readonly spec: LevelData['wind']) {}

  update(dtS: number): number {
    this.elapsedS += dtS;
    return this.value;
  }

  /** Vent signé, de -1 à 1. */
  get value(): number {
    const { base, variation, periodS } = this.spec;
    const v = base + variation * Math.sin((2 * Math.PI * this.elapsedS) / Math.max(periodS, Number.EPSILON));
    return Math.max(-1, Math.min(1, v));
  }
}
