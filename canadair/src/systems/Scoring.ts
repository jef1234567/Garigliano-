// Étoiles et fin de partie.

export type Outcome = 'playing' | 'won' | 'lost';

export interface ScoreInput {
  extinguished: boolean;
  housesDamaged: number;
  sorties: number;
  targetSorties: number;
}

/** ★ feu éteint ; ★★ et aucune maison abîmée ; ★★★ et sorties ≤ objectif. */
export function computeStars(input: ScoreInput): number {
  if (!input.extinguished) return 0;
  if (input.housesDamaged > 0) return 1;
  if (input.sorties > input.targetSorties) return 2;
  return 3;
}

/** Victoire : feu éteint. Défaite : trop de maisons brûlées. */
export function outcomeOf(extinguished: boolean, housesLost: number, maxHousesLost: number): Outcome {
  if (housesLost >= maxHousesLost) return 'lost';
  if (extinguished) return 'won';
  return 'playing';
}
