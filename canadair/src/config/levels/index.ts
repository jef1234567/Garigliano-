import type { LevelData } from '../level';
import foret1 from './foret-1.json';
import collines1 from './collines-1.json';
import cote1 from './cote-1.json';

// Liste des niveaux, dans l'ordre de la carte des mondes.
export const LEVELS: readonly LevelData[] = [foret1 as LevelData, collines1 as LevelData, cote1 as LevelData];

export function levelById(id: string | undefined): LevelData {
  return LEVELS.find((l) => l.id === id) ?? (LEVELS[0] as LevelData);
}
