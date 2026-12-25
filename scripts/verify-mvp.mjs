// T8 (ani-devops) — Pipeline único de verificación del MVP (§5 T8 micro-paso 5, G20; R4 §4.3 K3).
// Ejecuta 10 pasos en orden estricto, aborta en el primer fallo y persiste el resultado en
// benchmarks/verify-report.json. Verifica además la sonda (probe-kicker.json: violations === 0 y
// totalHands >= 10000) y el JSON de resultados de Playwright:
// stats.skipped === 0, stats.unexpected === 0, stats.expected >= 10, stats.flaky === 0.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const REPORT_PATH = join(ROOT, 'benchmarks', 'verify-report.json');
const PLAYWRIGHT_RESULTS_PATH = join(ROOT, 'benchmarks', 'playwright-results.json');
const PROBE_REPORT_PATH = join(ROOT, 'benchmarks', 'probe-kicker.json');
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const NPX = process.platform === 'win32' ? 'npx.cmd' : 'npx';

const steps = [
  { name: 'typecheck', command: NPM, args: ['run', 'typecheck'] },
  { name: 'lint', command: NPM, args: ['run', 'lint'] },
  { name: 'content:validate', command: NPM, args: ['run', 'content:validate'] },
  { name: 'game:validate', command: NPM, args: ['run', 'game:validate'] },
  {
    name: 'audit-rfi',
    command: NPX,
    // Ruta absoluta entre comillas: ROOT puede contener espacios.
    args: ['tsx', `"${resolve(ROOT, 'scripts', 'audit-rfi.ts')}"`],
  },
  { name: 'test', command: NPM, args: ['test'] },
  { name: 'game:probe', command: NPM, args: ['run', 'game:probe'] },
  { name: 'build', command: NPM, args: ['run', 'build'] },
  {
    name: 'check-offline-assets',
    command: 'node',
    args: [`"${resolve(ROOT, 'scripts', 'check-offline-assets.mjs')}"`],
  },
  { name: 'playwright', command: NPX, args: ['playwright', 'test'] },
];

function writeReport(report) {
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
}

function detectBrowser() {
  try {
    // @playwright/test se resuelve desde ROOT para obtener el binario real; la versión se lee de
    // browsers.json (evita lanzar chrome.exe --version, que en Windows abre proceso GUI).
    const req = createRequire(join(ROOT, 'package.json'));
    const { chromium } = req('@playwright/test');
    const executablePath = chromium.executablePath();
    const browsersJson = JSON.parse(
      readFileSync(join(ROOT, 'node_modules', 'playwright-core', 'browsers.json'), 'utf8'),
    );
    const entry = browsersJson.browsers.find((b) => b.name === 'chromium');
    return {
      name: 'chromium',
      executablePath,
      revision: entry?.revision ?? null,
      version: entry?.browserVersion ?? null,
      channel: 'playwright-bundled',
    };
  } catch (error) {
    return {
      name: 'chromium',
      executablePath: null,
      revision: null,
      version: null,
      channel: 'playwright-bundled',
      detectionError: error instanceof Error ? error.message : String(error),
    };
  }
}

/** Check estático G8: cero «GTO aproximada» en curriculum.json y chunks JS de dist. */
function checkNoGtoLabel() {
  const forbidden = /GTO\s*(aproximada|aprox\.?)|ΔEV\s*exacto|EV\s*exacto/i;
  const curriculum = join(ROOT, 'src', 'content', 'generated', 'curriculum.json');
  const targets = [curriculum];
  const assetsDir = join(ROOT, 'dist', 'assets');
  if (existsSync(assetsDir)) {
    for (const entry of readdirSync(assetsDir)) {
      if (entry.endsWith('.js') || entry.endsWith('.css')) targets.push(join(assetsDir, entry));
    }
  }
  const hits = [];
  for (const file of targets) {
    if (!existsSync(file) || !statSync(file).isFile()) continue;
    const text = readFileSync(file, 'utf8');
    const match = forbidden.exec(text);
    if (match) hits.push(`${relative(ROOT, file)}: ${match[0]}`);
  }
  return hits;
}

const report = {
  passed: false,
  steps: [],
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  platform: process.platform,
  browser: detectBrowser(),
  failedStep: null,
};

// Evita que un JSON viejo enmascare un fallo de Playwright.
if (existsSync(PLAYWRIGHT_RESULTS_PATH)) rmSync(PLAYWRIGHT_RESULTS_PATH);

for (const step of steps) {
  const start = Date.now();
  console.log(`\n=== verify [${report.steps.length + 1}/${steps.length}] ${step.name} ===`);
  const env = step.name === 'playwright' ? { ...process.env, CI: '1' } : process.env;
  const result = spawnSync(step.command, step.args, {
    cwd: ROOT,
    shell: true,
    stdio: 'inherit',
    env,
  });
  const durationMs = Date.now() - start;
  const exitCode = result.status ?? 1;
  report.steps.push({ name: step.name, exitCode, durationMs });
  if (exitCode !== 0) {
    report.failedStep = step.name;
    writeReport(report);
    console.error(`\nFAIL verify: paso "${step.name}" terminó con exit ${exitCode}`);
    process.exit(1);
  }
  if (step.name === 'game:probe') {
    try {
      if (!existsSync(PROBE_REPORT_PATH)) throw new Error(`falta ${PROBE_REPORT_PATH}`);
      const probe = JSON.parse(readFileSync(PROBE_REPORT_PATH, 'utf8'));
      report.probeStats = { totalHands: probe.totalHands, violations: probe.violations };
      if (probe.violations !== 0 || !(probe.totalHands >= 10000)) {
        throw new Error(`sonda inválida: totalHands=${probe.totalHands}, violations=${probe.violations}`);
      }
    } catch (error) {
      report.failedStep = 'game:probe-report';
      writeReport(report);
      console.error(
        `\nFAIL verify: reporte de sonda inválido: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exit(1);
    }
  }
}

const gtoHits = checkNoGtoLabel();
if (gtoHits.length > 0) {
  report.failedStep = 'static-gto-check';
  report.staticGtoHits = gtoHits;
  writeReport(report);
  console.error(`\nFAIL verify: etiqueta prohibida en UI/currículo: ${gtoHits.join(' | ')}`);
  process.exit(1);
}

if (!existsSync(PLAYWRIGHT_RESULTS_PATH)) {
  report.failedStep = 'playwright-results-missing';
  writeReport(report);
  console.error(`\nFAIL verify: falta ${PLAYWRIGHT_RESULTS_PATH}`);
  process.exit(1);
}

let pwResults;
try {
  pwResults = JSON.parse(readFileSync(PLAYWRIGHT_RESULTS_PATH, 'utf8'));
} catch (error) {
  report.failedStep = 'playwright-results-invalid';
  writeReport(report);
  console.error(`\nFAIL verify: JSON de Playwright inválido: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

const stats = pwResults.stats ?? {};
const expected = stats.expected ?? 0;
const unexpected = stats.unexpected ?? 0;
const skipped = stats.skipped ?? 0;
const flaky = stats.flaky ?? 0;
report.playwrightStats = { expected, unexpected, skipped, flaky };
report.browser = detectBrowser();

if (skipped !== 0 || unexpected !== 0 || expected < 10 || flaky !== 0) {
  report.failedStep = 'playwright-results-check';
  writeReport(report);
  console.error(
    `\nFAIL verify: resultados Playwright inválidos (expected=${expected}, unexpected=${unexpected}, skipped=${skipped}, flaky=${flaky})`,
  );
  process.exit(1);
}

if (report.steps.length !== 10) {
  report.failedStep = 'steps-count-check';
  writeReport(report);
  console.error(`\nFAIL verify: se esperaban 10 pasos ejecutados y hubo ${report.steps.length}`);
  process.exit(1);
}

report.passed = true;
report.failedStep = null;
writeReport(report);
console.log(
  `\nPASS verify: 10/10 pasos en verde | Playwright expected=${expected} unexpected=${unexpected} skipped=${skipped} flaky=${flaky} | sonda totalHands=${report.probeStats?.totalHands} violations=${report.probeStats?.violations} | navegador=${report.browser.name} ${report.browser.version ?? ''}`,
);
