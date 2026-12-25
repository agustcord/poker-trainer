import { defineConfig } from '@playwright/test';

// T8 (ani-devops) — Configuración heredada de T1 y ajustada para el build de producción servido
// en 127.0.0.1:4173. `retries: 0` es deliberado: auditoría determinista sin maquillar flakiness.
// Chromium de Playwright (build v1148) verificado en disco; R4 documentado: si falla, usar
// `channel: 'chrome'` (C:\Program Files\Google\Chrome\Application\chrome.exe).
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'benchmarks/playwright-results.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 390, height: 844 },
    headless: true,
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
