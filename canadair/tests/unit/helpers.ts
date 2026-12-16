import type { LevelData } from '../../src/config/level';

/** Niveau minimal pour les tests. */
export function testLevel(overrides: Partial<LevelData> = {}): LevelData {
  return {
    id: 'test',
    name: 'Test',
    theme: 'foret',
    briefing: '',
    length: 4000,
    groundY: 620,
    lake: { start: 0, end: 1400 },
    trees: [{ start: 1400, end: 1800, height: 100 }],
    fireZone: { start: 3000, end: 3800 },
    fire: { cells: 'ttt', ignite: [1], igniteIntensity: 1, seed: 1 },
    wind: { base: 0, variation: 0, periodS: 10 },
    firefighters: [],
    targetSorties: 3,
    maxHousesLost: 1,
    ...overrides,
  };
}
