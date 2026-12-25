// Script de build de contenido (T3): genera `curriculum.json` y `curriculum.manifest.json` de forma
// determinista (sin timestamps, claves ordenadas) y graba el SHA-256 del archivo.
// Uso: npm run content:build

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initEquityEngine } from '../src/engine/index';
import { buildCurriculum, buildManifest, canonicalJson } from '../src/content/curriculum/generator';
import type { RfiChartsFile } from '../src/content/curriculum/preflopRules';

async function main(): Promise<void> {
  await initEquityEngine();
  const rfiPath = fileURLToPath(new URL('../src/content/generated/rfi-charts.json', import.meta.url));
  const outDir = path.dirname(rfiPath);
  const rfiCharts = JSON.parse(readFileSync(rfiPath, 'utf8')) as RfiChartsFile;

  const curriculum = buildCurriculum(rfiCharts);
  const json = canonicalJson(curriculum);
  const sha256 = createHash('sha256').update(json, 'utf8').digest('hex');
  const manifest = buildManifest(curriculum, sha256);
  const manifestJson = canonicalJson(manifest);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, 'curriculum.json'), json, 'utf8');
  writeFileSync(path.join(outDir, 'curriculum.manifest.json'), manifestJson, 'utf8');

  console.log(
    `CONTENT BUILD OK — lessons=${curriculum.lessons.length} concepts=${curriculum.concepts.length} ` +
      `spots=${curriculum.spots.length} sha256=${sha256}`,
  );
  console.log(`seals=${JSON.stringify(manifest.sealCounts)}`);
}

main().catch((err) => {
  console.error('CONTENT BUILD FAIL:', err instanceof Error ? err.stack ?? err.message : String(err));
  process.exit(1);
});
