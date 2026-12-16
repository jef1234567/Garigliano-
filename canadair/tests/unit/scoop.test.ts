import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { ScoopSystem, shouldWarnPullUp, type ScoopEvent } from '../../src/systems/ScoopSystem';
import { Terrain } from '../../src/systems/Terrain';
import { testLevel } from './helpers';

const dt = 1 / 60;
const full = tuning.scoop.scoopTimeFullS;

function scoopFor(scoop: ScoopSystem, seconds: number, inBand = true): ScoopEvent[] {
  const events: ScoopEvent[] = [];
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) events.push(...scoop.update(dt, inBand));
  return events;
}

describe('ScoopSystem', () => {
  it('remplit 6 t dans le temps réglé, soute après soute', () => {
    const scoop = new ScoopSystem();
    scoopFor(scoop, full / 2);
    expect(scoop.tanks[0]).toBeCloseTo(3, 5);
    expect(scoop.tanks[1]).toBeCloseTo(0, 5);
    scoopFor(scoop, full / 2);
    expect(scoop.isFull).toBe(true);
  });

  it('annonce chaque soute pleine puis les soutes pleines', () => {
    const events = scoopFor(new ScoopSystem(), full + 1).filter((e) => e.type !== 'scoopStart' && e.type !== 'scoopStop');
    expect(events).toEqual([{ type: 'tankFull', index: 0 }, { type: 'tankFull', index: 1 }, { type: 'allFull' }]);
  });

  it('sortir de la bande met en pause sans remettre à zéro', () => {
    const scoop = new ScoopSystem();
    scoopFor(scoop, full / 3);
    const before = scoop.totalT;
    expect(scoopFor(scoop, 3, false)).toEqual([{ type: 'scoopStop' }]);
    expect(scoop.totalT).toBe(before);
  });

  it('la bande commence juste au-dessus de la surface', () => {
    const scoop = new ScoopSystem(40);
    expect(scoop.isInBand(true, 600, 600)).toBe(true);
    expect(scoop.isInBand(true, 560, 600)).toBe(true);
    expect(scoop.isInBand(true, 559, 600)).toBe(false);
    expect(scoop.isInBand(false, 600, 600)).toBe(false);
  });

  it('un appui = une soute ; un choc retire 1 t de la dernière soute remplie', () => {
    const scoop = new ScoopSystem();
    scoop.tanks[0] = 3;
    scoop.tanks[1] = 1.5;
    expect(scoop.loseWater(1)).toBeCloseTo(1, 6);
    expect(scoop.tanks[1]).toBeCloseTo(0.5, 6);
    expect(scoop.releaseTank()).toBe(3);
    expect(scoop.releaseTank()).toBeCloseTo(0.5, 6);
    expect(scoop.releaseTank()).toBe(0);
  });
});

describe('alerte « Remonte ! »', () => {
  const terrain = new Terrain(testLevel({ length: 5000, lake: { start: 0, end: 2200 }, trees: [{ start: 2200, end: 2600, height: 110 }] }));
  it("s'affiche près de la rive, avion bas, en allant vers les arbres", () => {
    expect(shouldWarnPullUp(terrain, 1900, 620, 1)).toBe(true);
    expect(shouldWarnPullUp(terrain, 1500, 620, 1)).toBe(false);
    expect(shouldWarnPullUp(terrain, 1900, 400, 1)).toBe(false);
    expect(shouldWarnPullUp(terrain, 100, 620, -1)).toBe(false);
  });
});
