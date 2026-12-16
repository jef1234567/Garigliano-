import type { ThemeId } from './themes';

// Description d'un niveau en JSON. Coordonnées du plan de jeu en px, y vers le bas.

export interface Span {
  start: number;
  end: number;
}

export interface TreeSpan extends Span {
  /** Hauteur des arbres au-dessus du sol (obstacle). */
  height: number;
}

export interface LevelData {
  id: string;
  /** Nom affiché sur la carte des mondes. */
  name: string;
  theme: ThemeId;
  /** Courte phrase de mission affichée avant le vol. */
  briefing: string;
  /** Longueur du monde (px). */
  length: number;
  /** Ordonnée du sol et de la surface de l'eau. */
  groundY: number;
  lake: Span;
  trees: TreeSpan[];
  fireZone: Span;
  /** Feu : cellules à partir du début de la zone de feu (codes g, t, h, r, w), foyers, graine. */
  fire: {
    cells: string;
    ignite: number[];
    igniteIntensity: number;
    seed: number;
  };
  /** Vent signé (-1 à 1, positif vers la droite) : valeur de base, variation et période (s). */
  wind: {
    base: number;
    variation: number;
    periodS: number;
  };
  firefighters: { cell: number }[];
  /** Objectif de sorties pour la 3e étoile. */
  targetSorties: number;
  /** Nombre de maisons brûlées qui fait perdre. */
  maxHousesLost: number;
}
