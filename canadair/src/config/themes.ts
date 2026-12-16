// Paysages : forêt, collines, côte. Couleurs pour l'éclairage 3D et style de végétation.

export type TreeStyle = 'pine' | 'olive' | 'cypress' | 'umbrella' | 'palm';
export type ThemeId = 'foret' | 'collines' | 'cote';

export interface Theme {
  id: ThemeId;
  name: string;
  /** Ciel : haut, horizon ; brume (couleur et distance de départ/fin, m). */
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  sunColor: number;
  sunIntensity: number;
  /** Direction du soleil : hauteur (degrés) et azimut (degrés). */
  sunElevation: number;
  sunAzimuth: number;
  hemiSky: number;
  hemiGround: number;
  /** Sol, herbe, rivage, eau. */
  ground: number;
  grass: number;
  shore: number;
  water: number;
  waterDeep: number;
  /** Relief lointain : couleur des montagnes/collines et forme. */
  farColor: number;
  farHeight: number;
  /** Mer jusqu'à l'horizon (côte). */
  seaHorizon: boolean;
  trees: TreeStyle[];
  foliage: number;
  foliageAlt: number;
  trunk: number;
  houseWall: number;
  houseRoof: number;
  lighthouse: boolean;
}

export const THEMES: Record<ThemeId, Theme> = {
  foret: {
    id: 'foret',
    name: 'La forêt',
    skyTop: 0x3f8fd8,
    skyHorizon: 0xcfe9f7,
    fogColor: 0xbcdcef,
    fogNear: 180,
    fogFar: 900,
    sunColor: 0xfff1d6,
    sunIntensity: 2.6,
    sunElevation: 48,
    sunAzimuth: 35,
    hemiSky: 0xc8e4ff,
    hemiGround: 0x4f6b35,
    ground: 0x5e8c39,
    grass: 0x78a843,
    shore: 0xd6c48e,
    water: 0x2b86c8,
    waterDeep: 0x134e7d,
    farColor: 0x6f9a86,
    farHeight: 70,
    seaHorizon: false,
    trees: ['pine'],
    foliage: 0x2c6b3f,
    foliageAlt: 0x3d8550,
    trunk: 0x5d4330,
    houseWall: 0xf2e3c6,
    houseRoof: 0xc4523a,
    lighthouse: false,
  },
  collines: {
    id: 'collines',
    name: 'Les collines',
    // Fin de journée en Provence : lumière dorée, montagnes violettes, garrigue ocre.
    skyTop: 0x4f6fb8,
    skyHorizon: 0xffc98f,
    fogColor: 0xf0c49a,
    fogNear: 160,
    fogFar: 850,
    sunColor: 0xffc27a,
    sunIntensity: 2.8,
    sunElevation: 16,
    sunAzimuth: -40,
    hemiSky: 0xffd9b0,
    hemiGround: 0x7a5c33,
    ground: 0x9a7f45,
    grass: 0xb19c54,
    shore: 0xd9c38a,
    water: 0x3a9bc4,
    waterDeep: 0x1d5f7c,
    farColor: 0x8c7fb8,
    farHeight: 140,
    seaHorizon: false,
    trees: ['olive', 'cypress', 'olive'],
    foliage: 0x5d6f33,
    foliageAlt: 0x7f9148,
    trunk: 0x6b5238,
    houseWall: 0xe6cfa3,
    houseRoof: 0xb9533a,
    lighthouse: false,
  },
  cote: {
    id: 'cote',
    name: 'La côte',
    // Méditerranée : ciel très bleu, mer turquoise, plage, pins parasols et palmiers, village blanc.
    skyTop: 0x1f7fd6,
    skyHorizon: 0xd6f2ff,
    fogColor: 0xc9ecfb,
    fogNear: 220,
    fogFar: 1100,
    sunColor: 0xfff6dc,
    sunIntensity: 3,
    sunElevation: 60,
    sunAzimuth: 20,
    hemiSky: 0xd0f0ff,
    hemiGround: 0x6f8f45,
    ground: 0x7fa346,
    grass: 0x95b956,
    shore: 0xf0dca4,
    water: 0x1d9ad8,
    waterDeep: 0x0b5a94,
    farColor: 0x5f9a74,
    farHeight: 45,
    seaHorizon: true,
    trees: ['umbrella', 'palm', 'umbrella'],
    foliage: 0x2f7a45,
    foliageAlt: 0x46985a,
    trunk: 0x8c6a45,
    houseWall: 0xfbf8f1,
    houseRoof: 0x3f7fc0,
    lighthouse: true,
  },
};
