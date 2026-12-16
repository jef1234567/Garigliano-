import { defineConfig, devices } from '@playwright/test';

// Chromium pré-installé (environnement cloud) si indiqué, sinon celui de Playwright.
const executablePath = process.env.PW_CHROMIUM_PATH;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:4173',
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      // WebGL logiciel dans les environnements sans carte graphique.
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    },
  },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
  projects: [{ name: 'android-paysage', use: { ...devices['Pixel 7 landscape'] } }],
});
