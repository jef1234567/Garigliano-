import { tuning } from '../config/tuning';
import { createRng, type Rng } from '../utils/rng';

// Modèle du feu, logique pure sans affichage. Le sol de la zone de feu est une rangée de cellules.

export type CellType = 'grass' | 'tree' | 'house' | 'road' | 'water';

/** Lettre utilisée dans les niveaux JSON pour chaque type de cellule. */
export const CELL_CODES: Record<string, CellType> = { g: 'grass', t: 'tree', h: 'house', r: 'road', w: 'water' };

export interface FireCell {
  type: CellType;
  /** Combustible restant, de 0 à 1. */
  fuel: number;
  /** De 0 (éteint) à 3 (gros feu). Valeur continue ; le niveau affiché est son arrondi supérieur. */
  intensity: number;
  /** Humidité, de 0 à 1. */
  wetness: number;
  /** Vrai si la cellule a brûlé jusqu'au bout. */
  burnt: boolean;
  /** Maisons : protection de 1 (intacte) à 0, et temps d'exposition à un feu voisin. */
  protection: number;
  exposureS: number;
}

export interface FireModelOptions {
  seed: number;
  /** Une maison sans protection prend feu (sinon elle noircit seulement). */
  housesCanBurn: boolean;
}

type FireConfig = typeof tuning.fire;

export function parseCells(codes: string): CellType[] {
  return [...codes].map((code) => {
    const type = CELL_CODES[code];
    if (!type) throw new Error(`Code de cellule inconnu : « ${code} »`);
    return type;
  });
}

export class FireModel {
  readonly cells: FireCell[];
  /** Vent signé de -1 à 1 : positif, il souffle vers les x croissants. */
  wind = 0;
  private readonly rng: Rng;
  private tickAccumulatorMs = 0;

  constructor(
    types: readonly CellType[],
    private readonly options: FireModelOptions,
    private readonly cfg: FireConfig = tuning.fire,
  ) {
    this.rng = createRng(options.seed);
    this.cells = types.map((type) => ({ type, fuel: cfg.fuel[type], intensity: 0, wetness: 0, burnt: false, protection: 1, exposureS: 0 }));
  }

  ignite(index: number, intensity = 1): void {
    const cell = this.cells[index];
    if (cell && cell.fuel > 0) cell.intensity = Math.min(this.cfg.maxIntensity, intensity);
  }

  /** Niveau affiché : 0, 1, 2 ou 3. */
  level(index: number): number {
    return Math.ceil(this.cells[index]?.intensity ?? 0);
  }

  get burningCount(): number {
    return this.cells.filter((c) => c.intensity > 0).length;
  }

  /** Victoire : toutes les cellules sont à intensité 0. */
  get isExtinguished(): boolean {
    return this.burningCount === 0;
  }

  get housesLost(): number {
    return this.cells.filter((c) => c.type === 'house' && c.protection <= 0).length;
  }

  get housesDamaged(): number {
    return this.cells.filter((c) => c.type === 'house' && c.protection < 1).length;
  }

  /** Avance le temps : séchage et dégâts des maisons en continu, propagation par ticks. */
  update(dtS: number): void {
    if (dtS <= 0) return;
    for (const cell of this.cells) cell.wetness = Math.max(0, cell.wetness - this.cfg.wetDecayPerS * dtS);
    this.updateHouses(dtS);
    this.tickAccumulatorMs += dtS * 1000;
    while (this.tickAccumulatorMs >= this.cfg.fireTickMs) {
      this.tickAccumulatorMs -= this.cfg.fireTickMs;
      this.tick();
    }
  }

  tick(): void {
    const cfg = this.cfg;
    // Allumages décidés sur l'état de début de tick, appliqués ensuite.
    const toIgnite: number[] = [];
    this.cells.forEach((cell, i) => {
      if (cell.intensity <= 0) return;
      for (const side of [-1, 1] as const) {
        const j = i + side;
        const neighbour = this.cells[j];
        if (!neighbour || !this.canIgnite(neighbour)) continue;
        if (this.rng() < this.spreadProbability(cell, neighbour, side)) toIgnite.push(j);
      }
    });
    for (const cell of this.cells) {
      if (cell.intensity <= 0) continue;
      if (cell.fuel > 0) {
        cell.intensity = Math.min(cfg.maxIntensity, cell.intensity + cfg.growthPerTick);
        cell.fuel = Math.max(0, cell.fuel - (cfg.fuelBurnPerTick * cell.intensity) / cfg.maxIntensity);
      } else {
        cell.intensity = Math.max(0, cell.intensity - cfg.burnoutPerTick);
        if (cell.intensity === 0) cell.burnt = true;
      }
    }
    for (const j of toIgnite) {
      const cell = this.cells[j];
      if (cell && cell.intensity <= 0) cell.intensity = 1;
    }
  }

  /** Reçoit de l'eau (tonnes) : baisse d'intensité et humidité. */
  applyWater(index: number, amountT: number): void {
    const cell = this.cells[index];
    if (!cell || amountT <= 0) return;
    cell.intensity = Math.max(0, cell.intensity - amountT * this.cfg.waterIntensityPerT);
    cell.wetness = Math.min(1, cell.wetness + amountT * this.cfg.waterWetnessPerT);
  }

  private canIgnite(cell: FireCell): boolean {
    return cell.intensity <= 0 && cell.fuel > 0 && this.cfg.flammability[cell.type] > 0 && cell.wetness < this.cfg.wetBlockThreshold;
  }

  /** Probabilité qu'une cellule en feu allume sa voisine du côté `side` (-1 gauche, +1 droite). */
  spreadProbability(source: FireCell, target: FireCell, side: -1 | 1): number {
    const cfg = this.cfg;
    const strength = Math.abs(this.wind);
    const downwind = this.wind !== 0 && Math.sign(this.wind) === side;
    let p = cfg.spreadBase;
    if (downwind) p += cfg.spreadWindBonus * strength;
    else if (this.wind !== 0) p -= cfg.spreadBase * cfg.spreadUpwindPenalty * strength;
    p *= source.intensity / cfg.maxIntensity;
    p *= cfg.flammability[target.type];
    p *= 1 - target.wetness / cfg.wetBlockThreshold;
    return Math.max(0, Math.min(1, p));
  }

  private updateHouses(dtS: number): void {
    const cfg = this.cfg;
    this.cells.forEach((cell, i) => {
      if (cell.type !== 'house' || cell.intensity > 0) return;
      const exposed = [this.cells[i - 1], this.cells[i + 1]].some((n) => n !== undefined && n.intensity >= cfg.houseDamageIntensity);
      if (!exposed) {
        cell.exposureS = 0;
        return;
      }
      cell.exposureS += dtS;
      if (cell.exposureS < cfg.houseDamageDelay || cell.protection <= 0) return;
      cell.protection = Math.max(0, cell.protection - cfg.houseDamagePerS * dtS);
      if (cell.protection === 0 && this.options.housesCanBurn) cell.intensity = 1;
    });
  }
}
