import { tuning } from '../config/tuning';
import type { FireModel } from './FireModel';

// Pompiers au sol : chaque camion arrose en continu le feu le plus proche à sa portée,
// ce qui l'affaiblit, et éteint d'un coup les petites flammes.

export interface Extinguish {
  truck: number;
  cell: number;
}

export interface FirefighterStep {
  /** Jets actifs pendant ce pas de temps (un par camion au plus). */
  jets: Extinguish[];
  /** Cellules éteintes pendant ce pas de temps. */
  extinguished: Extinguish[];
}

type FirefighterConfig = typeof tuning.firefighters;

export class Firefighters {
  private readonly cooldowns: number[];

  constructor(
    readonly cells: readonly number[],
    private readonly cfg: FirefighterConfig = tuning.firefighters,
  ) {
    this.cooldowns = cells.map(() => 0);
  }

  update(dtS: number, fire: FireModel): FirefighterStep {
    const step: FirefighterStep = { jets: [], extinguished: [] };
    this.cells.forEach((home, truck) => {
      this.cooldowns[truck] = Math.max(0, (this.cooldowns[truck] ?? 0) - dtS);
      const target = this.nearestFire(home, fire);
      if (target === null) return;
      const cell = fire.cells[target];
      if (!cell) return;
      step.jets.push({ truck, cell: target });
      cell.wetness = Math.max(cell.wetness, this.cfg.wetness);
      if (cell.intensity <= this.cfg.maxIntensity && (this.cooldowns[truck] ?? 0) <= 0) {
        cell.intensity = 0;
        this.cooldowns[truck] = this.cfg.intervalS;
        step.extinguished.push({ truck, cell: target });
      } else {
        cell.intensity = Math.max(0, cell.intensity - this.cfg.sprayPerS * dtS);
        if (cell.intensity === 0) step.extinguished.push({ truck, cell: target });
      }
    });
    return step;
  }

  private nearestFire(home: number, fire: FireModel): number | null {
    for (let d = 0; d <= this.cfg.reach; d++) {
      for (const i of d === 0 ? [home] : [home - d, home + d]) {
        const cell = fire.cells[i];
        if (cell && cell.intensity > 0) return i;
      }
    }
    return null;
  }
}
