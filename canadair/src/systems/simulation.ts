import type { LevelData } from '../config/level';
import { tuning } from '../config/tuning';
import { GameSession } from './GameSession';
import type { Outcome } from './Scoring';

// Simulation « joueur parfait » : un pilote automatique joue le niveau avec la vraie session de jeu,
// sans affichage. Sert à vérifier qu'un niveau est gagnable en un nombre raisonnable de sorties.

export interface SimulationResult {
  outcome: Outcome;
  sorties: number;
  durationS: number;
  stars: number;
  housesLost: number;
  drops: number;
}

export function simulateLevel(level: LevelData): SimulationResult {
  const sim = tuning.simulation;
  const session = new GameSession(level);
  const { flight, scoop, fire } = session;
  const cellSize = tuning.fire.cellSize;
  const cruiseY = level.groundY - sim.cruiseHeight - tuning.flight.hitboxHalfHeight;
  const lastTargeted = new Map<number, number>();

  while (session.clockS < sim.maxDurationS && session.outcome === 'playing') {
    // Altitude : raser l'eau tant que les soutes ne sont pas pleines (loin de la rive), sinon croisière.
    const nearShore = session.overWater && distanceToShore(level, flight.x, flight.direction) < tuning.scoop.pullUpWarningDistance;
    const wantsWater = session.overWater && !scoop.isFull && !nearShore && !session.warningPullUp;
    session.targetY = wantsWater ? level.groundY : cruiseY;

    // Largage : quand le point d'impact tombe sur une cellule en feu pas visée récemment.
    if (scoop.totalT > 0 && !flight.turning && !session.release.active) {
      const impact = session.currentImpact();
      const index = Math.floor((impact.centerX - level.fireZone.start) / cellSize);
      const cell = fire.cells[index];
      const recent = (lastTargeted.get(index) ?? -Infinity) > session.clockS - sim.retargetDelayS;
      if (cell && cell.intensity > 0 && !recent && session.requestDrop()) {
        const covered = Math.ceil(impact.width / cellSize / 2);
        for (let k = index - covered; k <= index + covered; k++) lastTargeted.set(k, session.clockS);
      }
    }
    session.step(sim.stepS);
  }
  return {
    outcome: session.outcome,
    sorties: session.sorties,
    durationS: session.clockS,
    stars: session.stars,
    housesLost: fire.housesLost,
    drops: session.drops,
  };
}

function distanceToShore(level: LevelData, x: number, direction: 1 | -1): number {
  if (direction === -1 && level.lake.start <= 0) return Infinity;
  const shore = direction === 1 ? level.lake.end : level.lake.start;
  return (shore - x) * direction;
}
