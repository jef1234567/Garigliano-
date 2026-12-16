import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { FlightSystem, isHeadingToLake, speedTargetFor, type FlightEvent, type FlightInput } from '../../src/systems/FlightSystem';
import { Terrain } from '../../src/systems/Terrain';
import { testLevel } from './helpers';

const level = testLevel({ lake: { start: 0, end: 1000 }, trees: [{ start: 1000, end: 1400, height: 100 }] });
const terrain = new Terrain(level);
const dt = 1 / 60;

function fly(flight: FlightSystem, seconds: number, input: FlightInput): FlightEvent[] {
  const events: FlightEvent[] = [];
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) events.push(...flight.update(dt, input));
  return events;
}

describe('FlightSystem', () => {
  it('avance tout seul à la vitesse de croisière', () => {
    const flight = new FlightSystem(terrain, 200, 300);
    fly(flight, 1, { targetY: null, loadRatio: 0 });
    expect(flight.x).toBeCloseTo(200 + tuning.flight.scrollSpeed, -1);
  });

  it('rejoint la hauteur du doigt, et la garde quand le doigt est levé', () => {
    const flight = new FlightSystem(terrain, 200, 300);
    fly(flight, 3, { targetY: 450, loadRatio: 0 });
    expect(flight.y).toBeCloseTo(450, 0);
    const y = flight.y;
    fly(flight, 1, { targetY: null, loadRatio: 0 });
    expect(flight.y).toBe(y);
  });

  it('monte plus lentement quand il est chargé, sans dépasser le plafond', () => {
    const empty = new FlightSystem(terrain, 200, 500);
    const full = new FlightSystem(terrain, 200, 500);
    fly(empty, 0.5, { targetY: 150, loadRatio: 0 });
    fly(full, 0.5, { targetY: 150, loadRatio: 1 });
    expect(500 - full.y).toBeLessThan(500 - empty.y);
    expect(500 - full.y).toBeLessThanOrEqual(tuning.flight.maxClimbRateFull * 0.5 + 1);
    fly(empty, 3, { targetY: 0, loadRatio: 0 });
    expect(empty.y).toBe(tuning.flight.ceilingY);
  });

  it("s'incline nez en haut en montée, nez en bas en descente", () => {
    const up = new FlightSystem(terrain, 200, 500);
    fly(up, 0.3, { targetY: 150, loadRatio: 0 });
    expect(up.tiltDeg).toBeGreaterThan(0);
    const down = new FlightSystem(terrain, 200, 200);
    fly(down, 0.3, { targetY: 550, loadRatio: 0 });
    expect(down.tiltDeg).toBeLessThan(0);
  });

  it("glisse sur l'eau sans rebondir", () => {
    const flight = new FlightSystem(terrain, 200, 500);
    const events = fly(flight, 1.5, { targetY: 700, loadRatio: 0 });
    expect(flight.y).toBe(level.groundY - tuning.flight.hitboxHalfHeight);
    expect(events.filter((e) => e.type === 'hit')).toHaveLength(0);
  });

  it('rebondit sur les arbres, une seule fois par délai de choc', () => {
    const flight = new FlightSystem(terrain, 1050, 560);
    const hits = fly(flight, 0.2, { targetY: 700, loadRatio: 0 }).filter((e) => e.type === 'hit');
    expect(hits).toEqual([{ type: 'hit', surface: 'trees' }]);
  });

  it('fait demi-tour au bout du monde sans en sortir ; le cap tourne de 0 à π', () => {
    const flight = new FlightSystem(terrain, 3500, 300);
    let maxX = 0;
    let midHeading = 0;
    const events: FlightEvent[] = [];
    for (let i = 0; i < 8 * 60; i++) {
      events.push(...flight.update(dt, { targetY: null, loadRatio: 0 }));
      maxX = Math.max(maxX, flight.x);
      if (flight.turning && flight.turnProgress > 0.45 && flight.turnProgress < 0.55) midHeading = flight.heading;
    }
    expect(events.map((e) => e.type)).toEqual(['turnStart', 'turnEnd']);
    expect(maxX).toBeLessThan(level.length);
    expect(flight.direction).toBe(-1);
    expect(flight.heading).toBeCloseTo(Math.PI, 6);
    expect(midHeading).toBeCloseTo(Math.PI / 2, 0);
  });

  it('vitesse : lente en écopage, rapide au retour vers le lac, croisière sinon', () => {
    expect(speedTargetFor(true, true, true)).toBe(tuning.flight.scoopSpeed);
    expect(speedTargetFor(false, true, false)).toBe(tuning.flight.returnSpeed);
    expect(speedTargetFor(false, true, true)).toBe(tuning.flight.scrollSpeed);
    expect(speedTargetFor(false, false, false)).toBe(tuning.flight.scrollSpeed);
    expect(isHeadingToLake(3000, -1, level.lake)).toBe(true);
    expect(isHeadingToLake(3000, 1, level.lake)).toBe(false);
  });
});
