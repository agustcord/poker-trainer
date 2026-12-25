import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium, type Browser } from '@playwright/test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BENCH_DIR = path.join(ROOT, 'benchmarks');
const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

interface SpikeJsonFromPage {
  userAgent: string;
  count: number;
  meanMs: number;
  p95Ms: number;
  maxMs: number;
  p95PostflopMs: number;
  preflopMcMeanMs: number;
  maxFrameGapMs: number;
  offlineOk: boolean;
  perSpotMs: number[];
  modeRecommendation: string;
}

async function waitForServer(url: string, timeoutMs = 30_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // reintentar mientras arranca vite preview
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`vite preview no respondió en ${url} tras ${timeoutMs} ms`);
}

async function launchBrowser(): Promise<{ browser: Browser; mode: string }> {
  const forceChrome = process.argv.includes('--channel=chrome');
  if (!forceChrome) {
    try {
      const browser = await chromium.launch({ headless: true });
      return { browser, mode: 'playwright-chromium' };
    } catch (err) {
      console.warn('Intento 1 Chromium Playwright falló; Circuit Breaker R4 -> channel chrome. Detalle:', (err as Error).message.slice(0, 300));
    }
  }
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  if (!existsSync(chromePath)) {
    throw new Error(`Circuit Breaker R4 falló: no existe Chrome en ${chromePath}`);
  }
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  return { browser, mode: 'channel:chrome (Circuit Breaker R4)' };
}

async function main(): Promise<void> {
  mkdirSync(BENCH_DIR, { recursive: true });

  console.log('Compilando build de producción…');
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  execFileSync(process.execPath, [viteBin, 'build'], { cwd: ROOT, stdio: 'inherit' });

  console.log(`Levantando vite preview en ${BASE_URL} (bind 127.0.0.1, solo durante el benchmark)…`);
  const preview: ChildProcess = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  preview.stdout?.on('data', (d) => process.stdout.write(`[preview] ${d}`));
  preview.stderr?.on('data', (d) => process.stderr.write(`[preview:err] ${d}`));

  let browser: Browser | null = null;
  try {
    await waitForServer(`${BASE_URL}/`);
    const launched = await launchBrowser();
    browser = launched.browser;
    console.log(`Navegador lanzado en modo: ${launched.mode}`);

    const context = await browser.newContext({ serviceWorkers: 'allow' });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') pageErrors.push(msg.text());
    });

    await page.goto(`${BASE_URL}/?spike=1`, { waitUntil: 'load' });
    // Esperar activación del Service Worker y control de página (precaché completo)
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      await reg.update();
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => {
          navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
        });
      }
    });
    await page.waitForLoadState('networkidle');

    // Verificación offline real desde el Service Worker (precaché de navegación + assets)
    await context.setOffline(true);
    const offlineResp = await page.goto(`${BASE_URL}/?spike=1`, { waitUntil: 'domcontentloaded' });
    const offlineStatus = offlineResp ? offlineResp.status() : 0;
    const offlineBtnCount = await page.locator('[data-testid="run-spike"]').count();
    await context.setOffline(false);
    const offlineSwVerified = offlineStatus === 200 && offlineBtnCount === 1;
    if (!offlineSwVerified) {
      throw new Error(`Offline SW falló: status=${offlineStatus}, botón=${offlineBtnCount}`);
    }
    console.log(`Offline SW verificado en ${BASE_URL} (status=${offlineStatus}, fromSW=${offlineResp?.fromServiceWorker()})`);

    await page.locator('[data-testid="run-spike"]').click();
    await page.waitForSelector('[data-testid="spike-result"]', { timeout: 180_000 });
    const rawText = await page.locator('[data-testid="spike-result"]').innerText();
    const spike = JSON.parse(rawText) as SpikeJsonFromPage;

    if (spike.count !== 30 || spike.perSpotMs.length !== 30) {
      throw new Error(`Spike devolvió count=${spike.count} o perSpotMs.length=${spike.perSpotMs.length} (esperado 30).`);
    }
    if (!Number.isFinite(spike.p95Ms) || !Number.isFinite(spike.maxFrameGapMs)) {
      throw new Error('p95Ms o maxFrameGapMs no son finitos.');
    }
    const workerRuntimeErrors = pageErrors.filter((e) => !e.includes('favicon'));
    if (workerRuntimeErrors.length > 0) {
      throw new Error(`Errores de página/consola durante el Spike: ${workerRuntimeErrors.join(' | ')}`);
    }

    spike.offlineOk = spike.offlineOk && offlineSwVerified;
    const spikeOut = { ...spike, offlineSwVerified, browserMode: launched.mode };
    writeFileSync(path.join(BENCH_DIR, 'spike-desktop.json'), JSON.stringify(spikeOut, null, 2) + '\n', 'utf8');

    const desktopPass = spike.p95PostflopMs < 200 && spike.maxFrameGapMs < 100;
    const preflopMcRequiresPrecomputed = spike.preflopMcMeanMs > 200;
    const circuitBreaker = {
      desktopP95Ms: spike.p95PostflopMs,
      desktopOverallP95Ms: spike.p95Ms,
      desktopMaxFrameGapMs: spike.maxFrameGapMs,
      desktopPass,
      workerModeApprovedDesktop: desktopPass,
      preflopMcMeanMs: spike.preflopMcMeanMs,
      preflopMcRequiresPrecomputed,
      equityModeConfigured: 'precomputed',
      browserMode: launched.mode,
      offlineSwVerified,
      notes:
        'Criterio desktopPass: p95 postflop < 200 ms (10 flop + 5 turn + 5 river) y maxFrameGapMs < 100 ms. ' +
        `p95 postflop=${spike.p95PostflopMs.toFixed(2)} ms, p95 global=${spike.p95Ms.toFixed(2)} ms, maxFrameGapMs=${spike.maxFrameGapMs.toFixed(2)} ms, preflopMcMeanMs=${spike.preflopMcMeanMs.toFixed(2)} ms. ` +
        'Por contrato R2 (plan §7.2) equityMode queda fijado en "precomputed" por seguridad para producción (snapshot de build para los 408 spots); workerModeApprovedDesktop indica solo si el Worker quedó aprobado en desktop para uso opcional de recálculo en vivo. ' +
        'Android pendiente de medición real por el Capitán según SPIKE_RUNBOOK.md (no bloquea T2).',
    };
    writeFileSync(path.join(BENCH_DIR, 'circuit-breaker.json'), JSON.stringify(circuitBreaker, null, 2) + '\n', 'utf8');

    console.log('Benchmark guardado:', JSON.stringify(circuitBreaker, null, 2));
    await context.close();
  } finally {
    if (browser) await browser.close();
    preview.kill('SIGTERM');
    // En Windows SIGTERM de Node termina el proceso hijo; asegurar salida limpia
    await new Promise((r) => setTimeout(r, 500));
    if (preview.exitCode === null) preview.kill();
  }
}

main().catch((err: unknown) => {
  console.error('run-spike-desktop ERROR:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
