import type { LevelData } from '../config/level';
import { tuning } from '../config/tuning';

// Vérifications automatiques d'un niveau au chargement.

/** Longueur de lac minimale : écopage complet à la vitesse d'écopage, plus une marge. */
export function minLakeLength(): number {
  return tuning.flight.scoopSpeed * tuning.scoop.scoopTimeFullS + tuning.scoop.lakeMarginPx;
}

export function checkLevel(level: LevelData): string[] {
  const errors: string[] = [];
  const lakeLength = level.lake.end - level.lake.start;
  const required = minLakeLength();
  if (lakeLength < required) errors.push(`Niveau ${level.id} : lac trop court (${lakeLength} px, il faut au moins ${required} px).`);
  if (level.lake.start < 0 || level.lake.end > level.length) errors.push(`Niveau ${level.id} : le lac dépasse du monde.`);
  const fireLength = level.fire.cells.length * tuning.fire.cellSize;
  if (fireLength > level.fireZone.end - level.fireZone.start) errors.push(`Niveau ${level.id} : les cellules du feu (${fireLength} px) dépassent la zone de feu.`);
  if (level.fire.ignite.some((i) => i < 0 || i >= level.fire.cells.length)) errors.push(`Niveau ${level.id} : un foyer de départ est hors des cellules.`);
  if (level.firefighters.some((f) => f.cell < 0 || f.cell >= level.fire.cells.length)) errors.push(`Niveau ${level.id} : un camion de pompiers est hors des cellules.`);
  if (level.fireZone.end > level.length) errors.push(`Niveau ${level.id} : la zone de feu dépasse du monde.`);
  return errors;
}
