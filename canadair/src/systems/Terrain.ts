import type { LevelData } from '../config/level';

// Relief d'un niveau : ce que l'avion survole à une abscisse donnée.

export type SurfaceKind = 'water' | 'trees' | 'ground';

export interface Surface {
  kind: SurfaceKind;
  /** Ordonnée du haut de l'obstacle (surface de l'eau, cime des arbres ou sol). */
  topY: number;
}

export class Terrain {
  constructor(readonly level: LevelData) {}

  get length(): number {
    return this.level.length;
  }

  surfaceAt(x: number): Surface {
    const { lake, trees, groundY } = this.level;
    if (x >= lake.start && x < lake.end) return { kind: 'water', topY: groundY };
    for (const span of trees) {
      if (x >= span.start && x < span.end) return { kind: 'trees', topY: groundY - span.height };
    }
    return { kind: 'ground', topY: groundY };
  }
}
