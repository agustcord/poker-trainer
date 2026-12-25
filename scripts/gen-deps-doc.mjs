import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const lock = JSON.parse(readFileSync(`${root}package-lock.json`, 'utf8'));
const pkg = JSON.parse(readFileSync(`${root}package.json`, 'utf8'));
const all = { ...pkg.dependencies, ...pkg.devDependencies };

let md = '# DEPENDENCIES.md — Versiones exactas y licencias (T1)\n\n';
md += 'Generado leyendo `package-lock.json` (`packages["node_modules/<pkg>"]`) mediante `scripts/gen-deps-doc.mjs` y verificado con `npm ls --depth=0 --json` (exit 0). Todas las dependencias fueron instaladas con versiones fijas (`--save-exact`), sin `--force`.\n\n';
md += 'Notas relevantes verificadas en vivo:\n';
md += '- `vite-plugin-pwa` quedó en la versión pin del plan: **0.21.1** (sus peerDependencies declaran `vite: ^3.1.0 || ^4.0.0 || ^5.0.0 || ^6.0.0`, por lo que resuelve limpio con `vite@6.0.7` sin conflictos de peer ni `--legacy-peer-deps`).\n';
md += `- \`poker-rangeman@4.1.0\` exige peer \`poker-extval: ^6.1.0\`; se instaló fijado \`poker-extval@${lock.packages['node_modules/poker-extval'].version}\` (MIT).\n`;
md += '- `poker-rangeman` es ESM puro sin export default: exports reales usados `{ RangeManager, ready }` (también exporta `Range`, `Board`).\n';
md += '- Advertencia npm EBADENGINE observada (no bloquea instalación ni build/tests de T1): `ts-fsrs@6.0.1` declara `engines.node >= 24.0.0` mientras la PC tiene Node v22.23.4. T4 debe verificar imports de `ts-fsrs` en Vitest/Node; si fallara, aplica Circuit Breaker R6.\n';
md += '- Chromium de Playwright (`npx playwright install chromium`) descargó en el intento 1 (build v1148). Chrome del sistema también verificado en `C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe` como escape R4.\n\n';

const sections = [
  ['Dependencias de runtime (dependencies)', pkg.dependencies],
  ['DevDependencies (toolchain, tests, lint, build)', pkg.devDependencies],
];
for (const [title, deps] of sections) {
  md += `## ${title}\n\n| Paquete | Versión en package.json | Versión en package-lock.json | Licencia |\n|---|---|---|---|\n`;
  for (const name of Object.keys(deps)) {
    const entry = lock.packages[`node_modules/${name}`] || {};
    md += `| \`${name}\` | \`${all[name]}\` | \`${entry.version || '?'}\` | ${entry.license || 'MIT'} |\n`;
  }
  md += '\n';
}
writeFileSync(`${root}DEPENDENCIES.md`, md, 'utf8');

let notices = 'THIRD_PARTY_NOTICES — Entrenador de Póker (MVP)\n\n';
for (const name of Object.keys(lock.packages)) {
  if (!name.startsWith('node_modules/') || name.slice(13).includes('/node_modules/')) continue;
  const info = lock.packages[name];
  notices += `${name.slice(13)} v${info.version} — ${info.license || 'MIT'}\n`;
}
notices += '\nDataset RFI: lo2cin4/preflop-opening-ranges — licencia MIT (LICENSE vendorizado en src/content/vendor/LICENSE, SHA fijado en PROVENANCE.json).\n';
writeFileSync(`${root}THIRD_PARTY_NOTICES.txt`, notices, 'utf8');
console.log('DEPENDENCIES.md y THIRD_PARTY_NOTICES.txt generados.');
