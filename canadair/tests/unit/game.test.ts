import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/config/levels';
import { tuning } from '../../src/config/tuning';
import { GameSession } from '../../src/systems/GameSession';
import { checkLevel } from '../../src/systems/levelCheck';
import { computeStars, outcomeOf } from '../../src/systems/Scoring';
import { simulateLevel } from '../../src/systems/simulation';
import { Wind } from '../../src/systems/Wind';
import { testLevel } from './helpers';

describe('étoiles et fin de partie', () => {
  const base = { extinguished: true, housesDamaged: 0, sorties: 2, targetSorties: 3 };
  it('attribue 0 à 3 étoiles', () => {
    expect(computeStars({ ...base, extinguished: false })).toBe(0);
    expect(computeStars({ ...base, housesDamaged: 1 })).toBe(1);
    expect(computeStars({ ...base, sorties: 4 })).toBe(2);
    expect(computeStars(base)).toBe(3);
  });
  it('perdu si trop de maisons brûlent, gagné si le feu est éteint', () => {
    expect(outcomeOf(false, 1, 1)).toBe('lost');
    expect(outcomeOf(true, 0, 1)).toBe('won');
    expect(outcomeOf(false, 0, 1)).toBe('playing');
  });
});

describe('vent', () => {
  it('varie et peut changer de sens, sans dépasser ±1', () => {
    const wind = new Wind({ base: 0.5, variation: 0.8, periodS: 20 });
    const values = Array.from({ length: 40 }, () => wind.update(0.5));
    expect(Math.max(...values)).toBeCloseTo(1, 6);
    expect(Math.min(...values)).toBeLessThan(0);
  });
});

describe('session de jeu', () => {
  it("un largage part en tranches, puis l'ailier largue la même eau plus tard", () => {
    const session = new GameSession(testLevel({ fire: { cells: 'tttttttt', ignite: [3], igniteIntensity: 3, seed: 1 } }));
    session.scoop.tanks[0] = 3;
    session.flight.x = 2800;
    session.flight.y = 470;
    expect(session.requestDrop()).toBe(true);
    expect(session.requestDrop()).toBe(false); // écoulement en cours
    const dropped: string[] = [];
    for (let i = 0; i < 4 * 60; i++) dropped.push(...session.step(1 / 60).dropped.map((d) => d.by));
    expect(dropped.filter((b) => b === 'player')).toHaveLength(tuning.drop.releaseSlices);
    expect(dropped.filter((b) => b === 'wingman')).toHaveLength(tuning.drop.releaseSlices);
  });

  it("annonce les flammes éteintes et la victoire quand il n'en reste plus", () => {
    const session = new GameSession(testLevel());
    session.fire.cells.forEach((c) => (c.intensity = 0));
    session.fire.cells[1]!.intensity = 0.01;
    session.fire.applyWater(1, 1);
    const step = session.step(1 / 60);
    expect(step.ended).toBe('won');
  });
});

describe('niveaux', () => {
  for (const level of LEVELS) {
    it(`${level.name} : valide et gagnable par le « joueur parfait » en 2 à 4 minutes au plus`, () => {
      expect(checkLevel(level)).toEqual([]);
      const result = simulateLevel(level);
      expect(result.outcome).toBe('won');
      expect(result.sorties).toBeLessThanOrEqual(level.targetSorties);
      expect(result.durationS).toBeLessThanOrEqual(240);
    });
  }
});
