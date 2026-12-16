import { tuning } from '../config/tuning';

// Largage : calcul du point d'impact, écoulement en tranches et répartition de l'eau sur les cellules du feu.
// Résultat identique à chaque fois, donc testable. Les particules ne font que suivre ce calcul.

export type DropBand = 'green' | 'yellow' | 'grey';

export interface DropInput {
  /** Position horizontale de l'avion et vitesse horizontale signée (px/s). */
  x: number;
  vx: number;
  /** Ordonnée du bas de l'avion et du sol. */
  bottomY: number;
  groundY: number;
  /** Vent signé de -1 à 1. */
  wind: number;
}

export interface Impact {
  centerX: number;
  width: number;
  heightPx: number;
  fallTimeS: number;
  band: DropBand;
  efficiency: number;
}

type DropConfig = typeof tuning.drop;

export function bandForHeight(heightPx: number, cfg: DropConfig = tuning.drop): DropBand {
  if (heightPx <= cfg.greenMax) return 'green';
  if (heightPx <= cfg.yellowMax) return 'yellow';
  return 'grey';
}

export function efficiencyForBand(band: DropBand, cfg: DropConfig = tuning.drop): number {
  if (band === 'green') return cfg.efficiencyGreen;
  if (band === 'yellow') return cfg.efficiencyYellow;
  return cfg.efficiencyGrey;
}

/** Centre = position + avance liée à la vitesse et à la hauteur (chute libre) + dérive due au vent. */
export function computeImpact(input: DropInput, cfg: DropConfig = tuning.drop): Impact {
  const heightPx = Math.max(0, input.groundY - input.bottomY);
  const fallTimeS = Math.sqrt((2 * heightPx) / cfg.gravity);
  const centerX = input.x + input.vx * fallTimeS + input.wind * cfg.windDriftSpeed * fallTimeS;
  const width = Math.max(cfg.minWidth, heightPx * cfg.widthPerHeight);
  const band = bandForHeight(heightPx, cfg);
  return { centerX, width, heightPx, fallTimeS, band, efficiency: efficiencyForBand(band, cfg) };
}

export interface CellWater {
  index: number;
  amountT: number;
}

/**
 * Répartit l'eau utile (tonnes × efficacité) sur les cellules couvertes, au prorata de la longueur couverte.
 * L'eau tombée hors des cellules est perdue.
 */
export function distributeWater(impact: Impact, amountT: number, originX: number, cellSize: number, cellCount: number): CellWater[] {
  const useful = amountT * impact.efficiency;
  const left = impact.centerX - impact.width / 2;
  const right = impact.centerX + impact.width / 2;
  const first = Math.max(0, Math.floor((left - originX) / cellSize));
  const last = Math.min(cellCount - 1, Math.floor((right - originX) / cellSize));
  const result: CellWater[] = [];
  for (let i = first; i <= last; i++) {
    const cellLeft = originX + i * cellSize;
    const overlap = Math.min(right, cellLeft + cellSize) - Math.max(left, cellLeft);
    if (overlap > 0) result.push({ index: i, amountT: (useful * overlap) / impact.width });
  }
  return result;
}

export interface ReleaseSlice {
  impact: Impact;
  amountT: number;
}

/**
 * Écoulement d'une soute : l'eau part en `releaseSlices` tranches réparties sur `releaseDurationS`.
 * Chaque tranche a son propre point d'impact, calculé à l'instant où elle part.
 */
export class WaterRelease {
  private remainingSlices = 0;
  private sliceT = 0;
  private elapsedS = 0;
  private emitted = 0;

  constructor(private readonly cfg: DropConfig = tuning.drop) {}

  get active(): boolean {
    return this.remainingSlices > 0;
  }

  /** Commence l'écoulement ; refusé si un écoulement est déjà en cours. */
  start(amountT: number): boolean {
    if (this.active || amountT <= 0) return false;
    const slices = Math.max(1, Math.round(this.cfg.releaseSlices));
    this.remainingSlices = slices;
    this.sliceT = amountT / slices;
    this.elapsedS = 0;
    this.emitted = 0;
    return true;
  }

  /** Renvoie les tranches qui partent pendant ce pas de temps (la première part tout de suite). */
  update(dtS: number, input: DropInput): ReleaseSlice[] {
    if (!this.active) return [];
    const total = this.emitted + this.remainingSlices;
    const interval = this.cfg.releaseDurationS / total;
    const due = Math.min(total, Math.floor(this.elapsedS / Math.max(interval, Number.EPSILON)) + 1);
    this.elapsedS += Math.max(0, dtS);
    const slices: ReleaseSlice[] = [];
    while (this.emitted < due) {
      slices.push({ impact: computeImpact(input, this.cfg), amountT: this.sliceT });
      this.emitted++;
      this.remainingSlices--;
    }
    return slices;
  }
}

/** Largage de l'ailier : chaque tranche du joueur est rejouée `delayS` plus tard, au même point d'impact. */
export class WingmanEcho {
  private readonly queue: { atS: number; slice: ReleaseSlice }[] = [];

  push(nowS: number, delayS: number, slice: ReleaseSlice): void {
    this.queue.push({ atS: nowS + delayS, slice });
  }

  /** Tranches dont c'est le moment, dans l'ordre d'arrivée. */
  due(nowS: number): ReleaseSlice[] {
    const ready: ReleaseSlice[] = [];
    while (this.queue.length > 0 && (this.queue[0]?.atS ?? Infinity) <= nowS) {
      const next = this.queue.shift();
      if (next) ready.push(next.slice);
    }
    return ready;
  }

  get pending(): number {
    return this.queue.length;
  }
}
