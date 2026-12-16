import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { FireModel, parseCells } from '../../src/systems/FireModel';
import { Firefighters } from '../../src/systems/Firefighters';
import { createRng } from '../../src/utils/rng';

const tickS = tuning.fire.fireTickMs / 1000;
const opts = { seed: 1, housesCanBurn: true };

function run(model: FireModel, seconds: number): void {
  const steps = Math.round(seconds / tickS);
  for (let i = 0; i < steps; i++) model.update(tickS);
}

describe('FireModel', () => {
  it('générateur à graine reproductible', () => {
    const a = createRng(42);
    const b = createRng(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("une cellule grandit, consomme son combustible, puis s'éteint", () => {
    const model = new FireModel(parseCells('rtr'), opts);
    model.ignite(1);
    run(model, 3);
    expect(model.level(1)).toBe(3);
    run(model, (tuning.fire.fuel.tree / tuning.fire.fuelBurnPerTick) * tickS + 10);
    expect(model.cells[1]!.burnt).toBe(true);
    expect(model.isExtinguished).toBe(true);
  });

  it('la route arrête le feu', () => {
    const model = new FireModel(parseCells('tttrttt'), opts);
    model.ignite(0, 3);
    run(model, 300);
    expect(model.cells[4]!.burnt).toBe(false);
  });

  it('se propage plus souvent sous le vent', () => {
    let downwind = 0;
    let upwind = 0;
    for (let seed = 0; seed < 300; seed++) {
      const model = new FireModel(parseCells('ttttttttttt'), { seed, housesCanBurn: true });
      model.wind = 1;
      model.ignite(5, 3);
      run(model, tickS);
      if (model.cells[6]!.intensity > 0) downwind++;
      if (model.cells[4]!.intensity > 0) upwind++;
    }
    expect(downwind).toBeGreaterThan(upwind * 2);
  });

  it("l'eau éteint une flamme touchée en bande verte et mouille la cellule (coupe-feu)", () => {
    const model = new FireModel(parseCells('tt'), opts);
    model.ignite(0, 3);
    model.applyWater(0, 0.3);
    expect(model.cells[0]!.intensity).toBe(0);
    expect(model.cells[0]!.wetness).toBeCloseTo(0.6, 6);
    model.cells[1]!.wetness = 1;
    model.ignite(0, 3);
    expect(model.spreadProbability(model.cells[0]!, model.cells[1]!, 1)).toBe(0);
  });

  it('une maison exposée assez longtemps prend feu', () => {
    const model = new FireModel(parseCells('thr'), opts);
    model.ignite(0, 3);
    run(model, tuning.fire.houseDamageDelay - tickS);
    expect(model.housesDamaged).toBe(0);
    run(model, 1 / tuning.fire.houseDamagePerS + 3);
    expect(model.housesLost).toBe(1);
  });
});

describe('pompiers', () => {
  it('éteignent les petites flammes et arrosent les gros feux', () => {
    const fire = new FireModel(parseCells('ttttttttttt'), opts);
    fire.ignite(6, 1);
    fire.ignite(3, 3);
    const crew = new Firefighters([5]);
    expect(crew.update(0.01, fire).extinguished).toEqual([{ truck: 0, cell: 6 }]);
    const step = crew.update(1, fire);
    expect(step.jets).toEqual([{ truck: 0, cell: 3 }]);
    expect(fire.cells[3]!.intensity).toBeCloseTo(3 - tuning.firefighters.sprayPerS * 1, 6);
  });

  it('ne touchent pas les feux hors de portée', () => {
    const fire = new FireModel(parseCells('t'.repeat(20)), opts);
    fire.ignite(5 + tuning.firefighters.reach + 1, 1);
    expect(new Firefighters([5]).update(1, fire)).toEqual({ jets: [], extinguished: [] });
  });
});
