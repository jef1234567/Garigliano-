import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { bandForHeight, computeImpact, distributeWater, WaterRelease, WingmanEcho, type DropInput } from '../../src/systems/DropSystem';

const base: DropInput = { x: 1000, vx: 220, bottomY: 470, groundY: 620, wind: 0 };

describe("point d'impact", () => {
  it('chute libre : avance = vx × √(2h/g), déviée par le vent, plus large en hauteur', () => {
    const t = Math.sqrt((2 * 150) / tuning.drop.gravity);
    const impact = computeImpact(base);
    expect(impact.fallTimeS).toBeCloseTo(t, 6);
    expect(impact.centerX).toBeCloseTo(base.x + base.vx * t, 6);
    expect(computeImpact({ ...base, wind: 1 }).centerX).toBeGreaterThan(impact.centerX);
    expect(computeImpact({ ...base, vx: -220 }).centerX).toBeLessThan(base.x);
    expect(computeImpact({ ...base, bottomY: 610 }).width).toBe(tuning.drop.minWidth);
    expect(computeImpact({ ...base, bottomY: 320 }).width).toBeGreaterThan(impact.width);
  });

  it('efficacité par bande : verte 100 %, jaune 70 %, grise 30 %', () => {
    expect(bandForHeight(tuning.drop.greenMax)).toBe('green');
    expect(bandForHeight(tuning.drop.greenMax + 1)).toBe('yellow');
    expect(bandForHeight(tuning.drop.yellowMax + 1)).toBe('grey');
    expect(computeImpact({ ...base, bottomY: 620 - 400 }).efficiency).toBe(0.3);
  });

  it('répartit au prorata de la longueur couverte', () => {
    const impact = { centerX: 64, width: 64, heightPx: 100, fallTimeS: 0.5, band: 'green' as const, efficiency: 1 };
    expect(distributeWater(impact, 3, 0, 32, 10)).toEqual([
      { index: 1, amountT: 1.5 },
      { index: 2, amountT: 1.5 },
    ]);
  });
});

describe("écoulement et ailier", () => {
  it("répartit toute l'eau en tranches qui suivent l'avion", () => {
    const release = new WaterRelease();
    expect(release.start(3)).toBe(true);
    expect(release.start(3)).toBe(false);
    const dt = 1 / 60;
    let x = base.x;
    const slices: { amountT: number; centerX: number; t: number }[] = [];
    for (let i = 0; i < 200 && release.active; i++) {
      for (const s of release.update(dt, { ...base, x })) slices.push({ amountT: s.amountT, centerX: s.impact.centerX, t: i * dt });
      x += base.vx * dt;
    }
    expect(slices).toHaveLength(tuning.drop.releaseSlices);
    expect(slices.reduce((sum, s) => sum + s.amountT, 0)).toBeCloseTo(3, 9);
    expect(slices[0]!.t).toBe(0);
    expect(slices.at(-1)!.t).toBeLessThanOrEqual(tuning.drop.releaseDurationS);
    expect(slices.at(-1)!.centerX - slices[0]!.centerX).toBeGreaterThan(base.vx * tuning.drop.releaseDurationS * 0.8);
  });

  it("l'ailier rejoue chaque tranche au même point, avec le retard réglé", () => {
    const echo = new WingmanEcho();
    const slice = { impact: computeImpact(base), amountT: 0.5 };
    echo.push(10, 1.4, slice);
    expect(echo.due(11)).toEqual([]);
    expect(echo.due(11.4)).toEqual([slice]);
    expect(echo.pending).toBe(0);
  });
});
