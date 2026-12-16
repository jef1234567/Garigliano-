import { expect, test, type Page } from '@playwright/test';

// Tests de fumée : démarrage, enchaînement des écrans, vol, écopage, largage, captures.

type Debug = { state: string; hasRealModel: boolean; view: { session: Record<string, unknown> } | null };

async function debug(page: Page): Promise<Debug> {
  return page.evaluate(() => {
    const app = (window as unknown as { __canadair: { debug: Debug } }).__canadair;
    const d = app.debug;
    return { state: d.state, hasRealModel: d.hasRealModel, view: d.view ? { session: {} } : null };
  });
}

test('titre → missions → briefing → vol, sans erreur', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(async () => (await debug(page)).state, { timeout: 20000 }).toBe('title');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/01-titre.png' });
  await page.locator('[data-act="play"]').dispatchEvent('pointerup');
  await expect.poll(async () => (await debug(page)).state).toBe('map');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/02-missions.png' });
  await page.locator('[data-level="foret-1"]').dispatchEvent('pointerup');
  await expect.poll(async () => (await debug(page)).state).toBe('briefing');
  await page.screenshot({ path: 'test-results/03-briefing.png' });
  await page.locator('[data-act="go"]').dispatchEvent('pointerup');
  await expect.poll(async () => (await debug(page)).state).toBe('playing');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'test-results/04-vol.png' });
  expect(errors).toEqual([]);
});

for (const levelId of ['foret-1', 'collines-1', 'cote-1']) {
  test(`${levelId} : écopage, largage sur le feu, captures`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await expect.poll(async () => (await debug(page)).state, { timeout: 20000 }).toBe('title');
    // Démarre directement la mission.
    await page.evaluate((id) => {
      const app = window as unknown as { __canadair: Record<string, (l: unknown) => void> & { debug: unknown } };
      const levels = (app.__canadair as unknown as { level: { id: string } }).level;
      void levels;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const a = app.__canadair as any;
      const level = a.constructor && (window as any).__levels ? (window as any).__levels.find((l: { id: string }) => l.id === id) : null;
      a.play(level ?? a.level);
    }, levelId);
    await expect.poll(async () => (await debug(page)).state).toBe('playing');
    // Écopage : on rase l'eau.
    await page.evaluate(() => (window as any).__canadair.view.setFinger(1));
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `test-results/${levelId}-ecopage.png` });
    // Soutes pleines, avion placé avant le feu à bonne hauteur, largage.
    await page.evaluate(() => {
      const v = (window as any).__canadair.view;
      const s = v.session;
      s.scoop.tanks[0] = 3;
      s.scoop.tanks[1] = 3;
      s.flight.x = s.level.fireZone.start - 150;
      s.flight.y = s.level.groundY - 150;
      v.setFinger(null);
      v.drop();
    });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `test-results/${levelId}-largage.png` });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/${levelId}-feu.png` });
    expect(errors).toEqual([]);
  });
}
