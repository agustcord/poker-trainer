// Sonda de invariantes de la mesa Kicker (`npm run game:probe`).
// Corre `src/game/probe.ts` (500 manos × 20 semillas = 10.000 manos por defecto) y verifica:
//   - conservación de fichas, stacks >= 0 y acciones legales (héroe y NPC)
//   - decisiones del héroe evaluadas con sello y fuga válidos
//   - determinismo: hash de traza repetible entre 2 corridas (con caché de equidad vaciada)
//   - anti-resulting: invertir el resultado de la mano no cambia veredicto, fuga ni estrellas
// Escribe `benchmarks/probe-kicker.json` (reporte determinista: sin fecha, hora ni duración, de modo que
// dos corridas producen el mismo archivo byte a byte). El tiempo transcurrido se informa por consola.
// Exit 0 si `violations === 0`, `totalHands === 10000` (salvo overrides explícitos de CLI) y todos los checks OK.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tsImport } from 'tsx/esm/api';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const OUT_PATH = join(ROOT, 'benchmarks', 'probe-kicker.json');

function parseArgs(argv) {
  const opts = {};
  for (const arg of argv) {
    const m = /^--(hands|seeds|seed-base)=(\d+)$/.exec(arg);
    if (!m) continue;
    const v = Number(m[2]);
    if (m[1] === 'hands') opts.handsPerSeed = v;
    else if (m[1] === 'seeds') opts.seeds = v;
    else opts.seedBase = v >>> 0;
  }
  return opts;
}

const cli = parseArgs(process.argv.slice(2));
const probeModule = await tsImport(
  pathToFileURL(join(ROOT, 'src', 'game', 'probe.ts')).href,
  import.meta.url,
);

const t0 = Date.now();
const report = probeModule.runProbe(cli);
const durationMs = Date.now() - t0;

// Invariantes del propio reporte de la sonda.
const problems = [];
const expectedHands = report.handsPerSeed * report.seeds;
if (report.violations !== 0) problems.push(`violations=${report.violations}`);
if (report.totalHands !== expectedHands) problems.push(`totalHands=${report.totalHands} != ${expectedHands}`);
if (report.heroDecisions <= 0 || report.npcActions <= 0) {
  problems.push(`conteos nulos: heroDecisions=${report.heroDecisions}, npcActions=${report.npcActions}`);
}
for (const [k, ok] of Object.entries(report.checks)) {
  if (!ok) problems.push(`check ${k} en false`);
}
if (!report.determinism.equal || report.determinism.traceHashA !== report.determinism.traceHashB) {
  problems.push('hash de determinismo A/B no coincide');
}

// Sin overrides de CLI el volumen exigido por R4 §4.3 es exactamente 10.000 manos (500 × 20).
const defaultVolume = Object.keys(cli).length === 0;
if (defaultVolume && report.totalHands !== 10_000) {
  problems.push(`volumen por defecto != 10.000 manos (${report.totalHands})`);
}

mkdirSync(dirname(OUT_PATH), { recursive: true });
const serialized = `${JSON.stringify(report, null, 2)}\n`;
writeFileSync(OUT_PATH, serialized, 'utf8');
// Comprobación real de efecto: releer el archivo escrito y verificar que parsea y conserva violations/totalHands.
const reread = JSON.parse(readFileSync(OUT_PATH, 'utf8'));
if (reread.violations !== report.violations || reread.traceHash !== report.traceHash) {
  problems.push('el JSON releído no coincide con el reporte emitido');
}

console.log('=== game:probe — sonda de invariantes Kicker ===');
console.log(
  `manos=${report.totalHands} (${report.handsPerSeed}×${report.seeds}) | heroDecisions=${report.heroDecisions} | npcActions=${report.npcActions} | violations=${report.violations} | tiempo=${durationMs} ms`,
);
console.log(`checks=${JSON.stringify(report.checks)}`);
console.log(
  `determinism: A=${report.determinism.traceHashA} B=${report.determinism.traceHashB} equal=${report.determinism.equal} | traceHash=${report.traceHash}`,
);
console.log(`salida: ${OUT_PATH}`);

if (problems.length > 0) {
  console.error(`FAIL game:probe: ${problems.join(' | ')}`);
  if (report.violationSamples.length > 0) {
    console.error(`muestras: ${JSON.stringify(report.violationSamples.slice(0, 5))}`);
  }
  process.exit(1);
}
console.log('PASS game:probe: violaciones 0 y checks OK');
process.exit(0);
