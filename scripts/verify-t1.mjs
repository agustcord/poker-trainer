import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const readJson = (rel) => JSON.parse(readFileSync(`${root}${rel}`, 'utf8'));

for (const p of ['dist/index.html', 'dist/manifest.webmanifest', 'dist/sw.js', 'src/content/vendor/PROVENANCE.json', 'src/content/vendor/LICENSE']) {
  if (!existsSync(`${root}${p}`)) throw new Error(`missing ${p}`);
  console.log(`exists ${p} (${statSync(`${root}${p}`).size} bytes)`);
}

const manifest = readJson('dist/manifest.webmanifest');
console.log(`manifest: name="${manifest.name}" short_name="${manifest.short_name}" lang=${manifest.lang} display=${manifest.display} sizes=${manifest.icons[0].sizes}`);

const s = readJson('benchmarks/spike-desktop.json');
if (s.count !== 30 || s.perSpotMs.length !== 30 || !Number.isFinite(s.p95Ms) || !Number.isFinite(s.maxFrameGapMs)) {
  throw new Error('spike-desktop.json shape invalid');
}
const cb = readJson('benchmarks/circuit-breaker.json');
if (typeof cb.desktopPass !== 'boolean') throw new Error('desktopPass must be boolean');
console.log(`spike-desktop: count=${s.count} p95Ms=${s.p95Ms} p95PostflopMs=${s.p95PostflopMs} preflopMcMeanMs=${s.preflopMcMeanMs} maxFrameGapMs=${s.maxFrameGapMs} offlineSwVerified=${s.offlineSwVerified}`);
console.log(`circuit-breaker: desktopPass=${cb.desktopPass} workerModeApprovedDesktop=${cb.workerModeApprovedDesktop}`);

for (const f of ['src/engine', 'src/domain', 'src/ui']) {
  if (existsSync(`${root}${f}`)) throw new Error(`forbidden dir exists: ${f}`);
}
const rfi = readJson('src/content/generated/rfi-charts.json');
if ('BB' in rfi.positions) throw new Error('BB present in positions');
console.log(`boundaries OK: no src/engine|domain|ui; rfi keys=${Object.keys(rfi.positions).join(',')}; shaLen=${rfi.commitSha.length}`);
