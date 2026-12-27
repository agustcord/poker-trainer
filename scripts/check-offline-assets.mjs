// T8 (ani-devops) — Auditoría de assets offline del build de producción (§5 T8 micro-paso 1, G4).
// Escanea dist/**/*.html, *.css, *.js (excluyendo sourcemaps) buscando URLs absolutas externas
// que impliquen recursos de red en runtime, y falla con exit 1 ante CDNs, <script src="http",
// <link href="http", url(http...) en CSS o cualquier URL externa fuera de la lista blanca de
// strings que no son recursos (namespaces SVG, procedencia, localhost/127.0.0.1).
// Reporta TODAS las URLs externas halladas para inspección.

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

const SCAN_EXTENSIONS = new Set(['.html', '.css', '.js', '.mjs']);
const HARD_FAIL_PATTERNS = [
  { name: 'Google Fonts', re: /https?:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com)\b/i },
  { name: 'CDN', re: /https?:\/\/(?:[a-z0-9-]+\.)?cdn\./i },
  { name: '<script src="http', re: /<script\b[^>]*\bsrc\s*=\s*["']?https?:\/\//i },
  { name: '<link href="http', re: /<link\b[^>]*\bhref\s*=\s*["']?https?:\/\//i },
  { name: 'url(http en CSS', re: /url\(\s*["']?https?:\/\//i },
];

// Strings no-recurso permitidos por §5 T8 (namespaces, procedencia, entorno local).
const NON_RESOURCE_HOSTS = [
  'www.w3.org',
  'schemas.android.com',
  'github.com',
  'localhost',
  '127.0.0.1',
];

// URLs literales de documentación incrustadas en librerías (React/Workbox) verificadas en dist:
// aparecen dentro de mensajes de consola/error, jamás como src/href/url() ni petición de red.
const NON_RESOURCE_EXACT_URLS = new Set([
  'https://reactjs.org/docs/error-decoder.html?invariant=',
  'https://bit.ly/wb-precache',
]);

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (entry.isFile()) {
      if (entry.name.endsWith('.map')) continue;
      const dot = entry.name.lastIndexOf('.');
      const ext = dot >= 0 ? entry.name.slice(dot).toLowerCase() : '';
      if (SCAN_EXTENSIONS.has(ext)) out.push(full);
    }
  }
  return out;
}

function isNonResourceUrl(url) {
  if (NON_RESOURCE_EXACT_URLS.has(url)) return true;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return NON_RESOURCE_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
  } catch {
    return false;
  }
}

if (!existsSync(DIST) || !statSync(DIST).isDirectory()) {
  console.error('FAIL check-offline-assets: no existe dist/ (correr npm run build antes)');
  process.exit(1);
}

const files = walk(DIST);
const allUrls = new Map(); // url -> { file, line }
const violations = [];

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const content = readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);

  for (const pattern of HARD_FAIL_PATTERNS) {
    const match = pattern.re.exec(content);
    if (match) {
      const line = content.slice(0, match.index).split(/\r?\n/).length;
      violations.push({
        file: rel,
        line,
        kind: pattern.name,
        evidence: match[0].slice(0, 160),
      });
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const matches = lines[i].matchAll(/https?:\/\/[^\s"'`<>\\()]+/gi);
    for (const m of matches) {
      const url = m[0].replace(/[.,;:!?]+$/, '');
      if (!allUrls.has(url)) allUrls.set(url, { file: rel, line: i + 1 });
      if (!isNonResourceUrl(url)) {
        violations.push({
          file: rel,
          line: i + 1,
          kind: 'URL externa no blanqueada',
          evidence: url,
        });
      }
    }
  }
}

console.log(`check-offline-assets: escaneados ${files.length} archivos en dist/`);
const urlEntries = [...allUrls.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
console.log(`URLs externas halladas (${urlEntries.length}):`);
for (const [url, where] of urlEntries) {
  console.log(`  ${url}  [${where.file}:${where.line}]`);
}

if (violations.length > 0) {
  console.error(`FAIL check-offline-assets: ${violations.length} violación(es):`);
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line} — ${v.kind}: ${v.evidence}`);
  }
  process.exit(1);
}

for (const required of ['index.html', 'manifest.webmanifest', 'sw.js']) {
  if (!existsSync(join(DIST, required))) {
    console.error(`FAIL check-offline-assets: falta artefacto PWA obligatorio dist/${required}`);
    process.exit(1);
  }
}

// K3 / K-C6: fuentes WOFF2 locales presentes, válidas y precacheadas en el Service Worker.
const fontErrors = [];
const fontsDir = join(DIST, 'fonts');
const woff2Files =
  existsSync(fontsDir) && statSync(fontsDir).isDirectory()
    ? readdirSync(fontsDir).filter((name) => name.endsWith('.woff2')).sort()
    : [];

if (woff2Files.length < 7) {
  fontErrors.push(`se esperaban >= 7 archivos .woff2 en dist/fonts/, hallados ${woff2Files.length}`);
}

const swContent = readFileSync(join(DIST, 'sw.js'), 'utf8');
for (const name of woff2Files) {
  const full = join(fontsDir, name);
  const size = statSync(full).size;
  if (size <= 1024) {
    fontErrors.push(`dist/fonts/${name} demasiado chico (${size} bytes <= 1024)`);
  }
  const headerBuf = readFileSync(full);
  const magic = headerBuf.subarray(0, 4).toString('latin1');
  if (magic !== 'wOF2') {
    fontErrors.push(`dist/fonts/${name} header inválido ("${magic}" != "wOF2")`);
  }
  if (!swContent.includes(`fonts/${name}`)) {
    fontErrors.push(`dist/sw.js no precachea fonts/${name}`);
  }
}

if (fontErrors.length > 0) {
  console.error(`FAIL check-offline-assets: ${fontErrors.length} problema(s) de fuentes offline:`);
  for (const e of fontErrors) console.error(`  ${e}`);
  process.exit(1);
}

// R7-C6: baraja local CC0 (52 caras + 1 reverso = 53 SVG) precacheada, dentro del presupuesto
// PWA y sin recursos externos cargados dentro del SVG (namespaces/DTD declarativos no cuentan).
const cardsDir = join(ROOT, 'public', 'cards');
const cardSvgs =
  existsSync(cardsDir) && statSync(cardsDir).isDirectory()
    ? readdirSync(cardsDir).filter((name) => name.endsWith('.svg')).sort()
    : [];
const cardErrors = [];
const EXTERNAL_SVG_RESOURCE = /<image\b|@import|url\(\s*["']?https?:/i;
let cardsTotal = 0;
let cardsMax = 0;

if (cardSvgs.length !== 53) {
  cardErrors.push(`se esperaban 53 SVG en public/cards/, hallados ${cardSvgs.length}`);
}
for (const name of cardSvgs) {
  const full = join(cardsDir, name);
  const size = statSync(full).size;
  cardsTotal += size;
  cardsMax = Math.max(cardsMax, size);
  if (size > 8388608) cardErrors.push(`public/cards/${name} supera 8388608 B (${size} B)`);
  if (!swContent.includes(`cards/${name}`)) cardErrors.push(`dist/sw.js no precachea cards/${name}`);
  if (EXTERNAL_SVG_RESOURCE.test(readFileSync(full, 'utf8'))) {
    cardErrors.push(`public/cards/${name} carga un recurso externo (<image>, @import o url(http))`);
  }
}
if (cardsTotal > 7000000) cardErrors.push(`el conjunto de SVG supera 7000000 B (${cardsTotal} B)`);

if (cardErrors.length > 0) {
  console.error(`FAIL check-offline-assets: ${cardErrors.length} problema(s) de baraja offline:`);
  for (const e of cardErrors) console.error(`  ${e}`);
  process.exit(1);
}

console.log(
  `PASS check-offline-assets: cero recursos externos en runtime; PWA (index.html, manifest.webmanifest, sw.js) presente; ${woff2Files.length} WOFF2 locales válidos y precacheados en sw.js; ${cardSvgs.length} SVG locales de baraja precacheados sin recursos externos (${cardsTotal} B, máx. ${cardsMax} B)`,
);
