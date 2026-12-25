// Validador estático y de contratos de la lógica Kicker (`npm run game:validate`).
// Paso `game:validate` del pipeline R4 (K1). Verifica los invariantes de lógica y limpieza:
//   1. 0 `Math.random` en `src/game` y `src/ui/kicker` (si existe)
//   2. 0 `fonts.googleapis` / `fonts.gstatic` en `src` y en `dist` (si existe)
//   3. `!important` <= 1 en `src` y sólo en la utilidad `.sr-only`
//   4. 0 `TWEAK_SCHEMA|EDITMODE|ocd-tweak|kicker-styles` en el código Kicker (`src/game`, `src/ui/kicker`, `src/styles/kicker`)
//   5. `GTO` <= 1 en `src/game` y sólo en el descargo; 3 descargos honestos presentes en runtime
//   6. Sellos de procedencia literales («Regla», «Regla + probabilidad», «Ajuste direccional a un supuesto»)
//      mapeados desde `ui.es.ts` en `src/game/seals.ts` y conectados al coach
//   7. `DESIGN.md` sin CTA «Recargar»
// Alcance K1: lógica (`src/game`) y storage. La UI `src/ui/kicker` y el CSS `src/styles/kicker` son K2
// (sus chequeos se activan automáticamente en cuanto esos directorios existan; su ausencia en K1 se reporta
// como pendiente informativo y no hace fallar este validador). Exit 0 = todo en verde; exit 1 = al menos un fallo.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tsImport } from 'tsx/esm/api';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const rel = (p) => relative(ROOT, p).replace(/\\/g, '/');

function walk(dir, exts = null) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, exts));
    else if (entry.isFile() && (!exts || exts.includes(entry.name.slice(entry.name.lastIndexOf('.'))))) out.push(full);
  }
  return out.sort();
}

function grepInFiles(files, regex, label) {
  const hits = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const lines = text.split(/\r?\n/);
    lines.forEach((line, idx) => {
      regex.lastIndex = 0;
      if (regex.test(line)) hits.push(`${rel(file)}:${idx + 1}: ${line.trim().slice(0, 120)}`);
    });
  }
  return { label, count: hits.length, hits };
}

const results = [];
function record(id, ok, detail) {
  results.push({ id, ok, detail });
}

// 1. Math.random = 0 en src/game y src/ui/kicker
const kickerLogicDirs = [join(ROOT, 'src', 'game'), join(ROOT, 'src', 'ui', 'kicker')];
const gameAndKickerUiFiles = kickerLogicDirs.flatMap((d) =>
  existsSync(d) ? walk(d, ['.ts', '.tsx', '.js', '.jsx']) : [],
);
const mathRandom = grepInFiles(gameAndKickerUiFiles, /Math\.random/g, 'Math.random');
record(
  'no-math-random',
  mathRandom.count === 0,
  mathRandom.count === 0
    ? `0 coincidencias en ${gameAndKickerUiFiles.length} archivos (src/game${existsSync(join(ROOT, 'src/ui/kicker')) ? ' + src/ui/kicker' : ''})`
    : `${mathRandom.count} coincidencias: ${mathRandom.hits.slice(0, 5).join(' | ')}`,
);

// 2. fonts.googleapis / fonts.gstatic = 0 en src (y dist si existe)
const fontRegex = /fonts\.googleapis|fonts\.gstatic/g;
const srcFonts = grepInFiles(walk(join(ROOT, 'src')), fontRegex, 'fonts CDN en src');
const distDir = join(ROOT, 'dist');
const distExists = existsSync(distDir) && statSync(distDir).isDirectory();
const distFonts = distExists
  ? grepInFiles(walk(distDir, ['.html', '.js', '.css', '.json', '.webmanifest']), fontRegex, 'fonts CDN en dist')
  : { count: 0, hits: [] };
record(
  'no-google-fonts',
  srcFonts.count === 0 && distFonts.count === 0,
  srcFonts.count === 0 && distFonts.count === 0
    ? `0 coincidencias en src${distExists ? ' y dist' : ' (dist aún no existe: se verificará tras build en K3)'}`
    : `src=${srcFonts.count} (${srcFonts.hits.slice(0, 3).join(' | ')}), dist=${distFonts.count} (${distFonts.hits.slice(0, 3).join(' | ')})`,
);

// 3. !important <= 1 y sólo en .sr-only
const importantHits = [];
let importantTotal = 0;
for (const file of walk(join(ROOT, 'src'))) {
  const text = readFileSync(file, 'utf8');
  const re = /!important/g;
  let m = re.exec(text);
  while (m !== null) {
    importantTotal += 1;
    const lastOpen = text.lastIndexOf('{', m.index);
    const prevClose = lastOpen >= 0 ? text.lastIndexOf('}', lastOpen) : -1;
    const selector = lastOpen >= 0 ? text.slice(prevClose + 1, lastOpen) : '';
    const isSrOnly = selector.includes('.sr-only');
    importantHits.push({ file: rel(file), isSrOnly, snippet: text.slice(Math.max(0, m.index - 60), m.index + 10).replace(/\s+/g, ' ') });
    m = re.exec(text);
  }
}
const nonSrOnlyImportant = importantHits.filter((h) => !h.isSrOnly);
record(
  'important-max-1-sr-only',
  importantTotal <= 1 && nonSrOnlyImportant.length === 0,
  importantTotal === 0
    ? '0 ocurrencias de !important en src (límite ≤1 reservado a .sr-only)'
    : `${importantTotal} ocurrencias; fuera de .sr-only: ${nonSrOnlyImportant.map((h) => `${h.file}: ${h.snippet}`).join(' | ') || 'ninguna'}`,
);

// 4. Restos OpenDesign / Kicker tweak = 0 en el código Kicker (src/game + UI/CSS Kicker cuando existan)
const opendesignRegex = /TWEAK_SCHEMA|EDITMODE|ocd-tweak|kicker-styles/g;
const kickerScopedFiles = [
  ...walk(join(ROOT, 'src', 'game'), ['.ts', '.tsx']),
  ...walk(join(ROOT, 'src', 'ui', 'kicker'), ['.ts', '.tsx']),
  ...walk(join(ROOT, 'src', 'styles', 'kicker'), ['.css']),
];
const ocd = grepInFiles(kickerScopedFiles, opendesignRegex, 'restos OpenDesign en código Kicker');
record(
  'no-opendesign-remnants',
  ocd.count === 0,
  ocd.count === 0
    ? `0 coincidencias en src/game + UI/CSS Kicker existentes (${kickerScopedFiles.length} archivos)`
    : `${ocd.count} coincidencias: ${ocd.hits.slice(0, 5).join(' | ')}`,
);

// Carga TS para verificación de contratos reales en runtime (no sólo grep).
const coachMod = await tsImport(pathToFileURL(join(ROOT, 'src', 'game', 'coach.ts')).href, import.meta.url);
const sealsMod = await tsImport(pathToFileURL(join(ROOT, 'src', 'game', 'seals.ts')).href, import.meta.url);
const uiCopyMod = await tsImport(pathToFileURL(join(ROOT, 'src', 'content', 'copy', 'ui.es.ts')).href, import.meta.url);

// 5. GTO <= 1 y sólo en descargo en src/game + 3 descargos honestos
const gtoHits = [];
const gameFiles = walk(join(ROOT, 'src', 'game'), ['.ts']);
for (const file of gameFiles) {
  readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .forEach((line, idx) => {
      const matches = line.match(/GTO/g);
      if (matches) {
        const isDisclaimerLine = /notGto|descargo|disclaimer|no es GTO/i.test(line);
        gtoHits.push({ loc: `${rel(file)}:${idx + 1}`, isDisclaimerLine, text: line.trim().slice(0, 110) });
      }
    });
}
const gtoTotal = gtoHits.length;
const badGto = gtoHits.filter((h) => !h.isDisclaimerLine);
const d = coachMod.COACH_DISCLAIMERS ?? {};
const disclaimersOk =
  typeof d.notGto === 'string' &&
  d.notGto.includes('GTO') &&
  typeof d.bots === 'string' &&
  d.bots.includes('heurísticos') &&
  typeof d.equity === 'string' &&
  d.equity.includes('±4 pp');
record(
  'gto-and-honest-disclaimers',
  gtoTotal <= 1 && badGto.length === 0 && disclaimersOk,
  `GTO=${gtoTotal} (en línea de descargo: ${gtoHits.filter((h) => h.isDisclaimerLine).length}); descargos en runtime: ${disclaimersOk ? 'OK (3 presentes + ±4 pp)' : `FALTAN ${JSON.stringify(d)}`}${badGto.length ? ' | fuera de descargo: ' + badGto.map((b) => b.loc).join(',') : ''}`,
);

// 6. Sellos literales presentes y mapeados desde ui.es.ts (verificado en runtime)
const expectedLabels = {
  regla: 'Regla',
  regla_probabilidad: 'Regla + probabilidad',
  ajuste_supuesto: 'Ajuste direccional a un supuesto',
};
const uiSeals = uiCopyMod.UI_COPY?.seals ?? {};
const labelsMatch = Object.entries(expectedLabels).every(
  ([k, literal]) => sealsMod.SEAL_LABELS?.[k] === literal && uiSeals[k] === literal,
);
const coachSourceText = readFileSync(join(ROOT, 'src', 'game', 'coach.ts'), 'utf8');
const coachUsesAdviceSeal = coachSourceText.includes('sealLabel(TABLE_ADVICE_SEAL)');
const sealsSourceText = readFileSync(join(ROOT, 'src', 'game', 'seals.ts'), 'utf8');
const sealsMappedFromUi = sealsSourceText.includes('UI_COPY.seals');
record(
  'seals-literals',
  labelsMatch && sealsMod.TABLE_ADVICE_SEAL === 'regla_probabilidad' && sealsMappedFromUi && coachUsesAdviceSeal,
  labelsMatch && sealsMappedFromUi
    ? `Sellos en runtime = ${JSON.stringify(sealsMod.SEAL_LABELS)}; TABLE_ADVICE_SEAL = ${sealsMod.TABLE_ADVICE_SEAL}`
    : `Sellos inválidos o no mapeados desde UI_COPY.seals: ${JSON.stringify(sealsMod.SEAL_LABELS)}`,
);

// 7. DESIGN.md sin CTA «Recargar»
const designPath = join(ROOT, 'DESIGN.md');
const designText = existsSync(designPath) ? readFileSync(designPath, 'utf8') : '';
const recargarMatches = designText.match(/recargar/gi) ?? [];
const reloadCtaMatches = designText.match(/(>\s*Recargar\s*<|\*\*Recargar\*\*|«Recargar»)/g) ?? [];
record(
  'design-md-no-reload-cta',
  existsSync(designPath) && recargarMatches.length === 0 && reloadCtaMatches.length === 0,
  existsSync(designPath)
    ? `DESIGN.md sin «Recargar» (${recargarMatches.length} ocurrencias de «recargar», ${reloadCtaMatches.length} CTA explícitos); dock describe recarga automática a 1000: ${designText.includes('recarga') && designText.includes('1000') ? 'sí' : 'no'}`
    : 'DESIGN.md no existe',
);

console.log('=== game:validate — invariantes de lógica Kicker (K1) ===');
let failed = 0;
for (const r of results) {
  if (!r.ok) failed += 1;
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.id}: ${r.detail}`);
}

const pendingK2K3 = [];
if (!existsSync(join(ROOT, 'src', 'ui', 'kicker'))) pendingK2K3.push('src/ui/kicker aún no existe (K2 lo crea; sus chequeos Math.random/opendesign/!important se activan al existir)');
if (!existsSync(join(ROOT, 'src', 'styles', 'kicker'))) pendingK2K3.push('src/styles/kicker aún no existe (K2; !important ya chequeado globalmente en src)');
const verifyScript = readFileSync(join(ROOT, 'scripts', 'verify-mvp.mjs'), 'utf8');
if (!verifyScript.includes('game:validate')) pendingK2K3.push('verify-mvp.mjs todavía en 8 pasos sin game:validate/game:probe (K3 los integra; verify-mvp.mjs es intocable en K1)');
if (pendingK2K3.length > 0) {
  console.log('Pendientes informativos de etapas posteriores (no bloquean K1):');
  for (const p of pendingK2K3) console.log(`  - ${p}`);
}

if (failed > 0) {
  console.error(`FAIL game:validate: ${failed}/${results.length} chequeos fallaron`);
  process.exit(1);
}
console.log(`PASS game:validate: ${results.length}/${results.length} chequeos en verde`);
process.exit(0);
