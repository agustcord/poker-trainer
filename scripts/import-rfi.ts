import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { auditRfiCharts, computeBugBBDetected, ALLOWED_POSITIONS, type RfiChartsFile, type RfiPosition } from './audit-rfi.ts';

const REPO = 'lo2cin4/preflop-opening-ranges';
const REPO_URL = `https://github.com/${REPO}`;
const VENDOR_DIR = fileURLToPath(new URL('../src/content/vendor/', import.meta.url));
const GENERATED_DIR = fileURLToPath(new URL('../src/content/generated/', import.meta.url));

function resolveCommitSha(): string {
  const idx = process.argv.indexOf('--sha');
  if (idx !== -1) {
    const sha = process.argv[idx + 1] ?? '';
    if (!/^[0-9a-f]{40}$/i.test(sha)) throw new Error(`SHA inválido pasado por --sha: "${sha}"`);
    return sha;
  }
  const out = execFileSync('git', ['ls-remote', REPO_URL, 'HEAD'], { encoding: 'utf8' }).trim();
  const sha = out.split(/\s+/)[0] ?? '';
  if (!/^[0-9a-f]{40}$/i.test(sha)) throw new Error(`No se pudo resolver SHA de 40 hex vía git ls-remote: "${out}"`);
  return sha;
}

export function extractRfiBlock(html: string): Record<string, unknown> {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const m of scripts) {
    const attrs = m[1];
    const body = m[2];
    if (/id=["']rfi-chart["']/.test(attrs) || (/type=["']application\/json["']/.test(attrs) && body.includes('"positions"'))) {
      const parsed = JSON.parse(body) as { positions?: Record<string, unknown> };
      if (!parsed || typeof parsed !== 'object' || !parsed.positions) {
        throw new Error('El bloque JSON rfi-chart no contiene "positions".');
      }
      return parsed.positions;
    }
  }
  throw new Error('No se encontró <script type="application/json" id="rfi-chart"> en index.html.');
}

async function main(): Promise<void> {
  mkdirSync(VENDOR_DIR, { recursive: true });
  mkdirSync(GENERATED_DIR, { recursive: true });

  const provPath = `${VENDOR_DIR}PROVENANCE.json`;
  const htmlPath = `${VENDOR_DIR}lo2cin4-rfi.html`;
  const licPath = `${VENDOR_DIR}LICENSE`;
  const force = process.argv.includes('--force');

  let commitSha = resolveCommitSha();
  let html: string;
  let license: string;

  const alreadyVendored =
    !force &&
    existsSync(provPath) &&
    existsSync(htmlPath) &&
    existsSync(licPath) &&
    (JSON.parse(readFileSync(provPath, 'utf8')) as { commitSha?: string }).commitSha === commitSha;

  if (alreadyVendored) {
    console.log(`Usando vendor cacheado para ${commitSha} (cero red). Usar --force para re-descargar.`);
    html = readFileSync(htmlPath, 'utf8');
    license = readFileSync(licPath, 'utf8');
  } else {
    commitSha = resolveCommitSha();
    const base = `https://raw.githubusercontent.com/${REPO}/${commitSha}`;
    const [htmlRes, licRes] = await Promise.all([fetch(`${base}/index.html`), fetch(`${base}/LICENSE`)]);
    if (!htmlRes.ok) throw new Error(`Descarga index.html falló: HTTP ${htmlRes.status}`);
    if (!licRes.ok) throw new Error(`Descarga LICENSE falló: HTTP ${licRes.status}`);
    html = await htmlRes.text();
    license = await licRes.text();
    writeFileSync(htmlPath, html, 'utf8');
    writeFileSync(licPath, license, 'utf8');
    console.log(`Vendorizados index.html (${html.length} bytes) y LICENSE (${license.length} bytes) en commit ${commitSha}`);
  }

  const sourcePositions = extractRfiBlock(html);
  const bugBBDetected = computeBugBBDetected(sourcePositions);

  // Contrato: BB nunca se importa como chart de apertura unopened, aunque bugBBDetected fuera false.
  const positions = {} as Record<RfiPosition, string[]>;
  for (const pos of ALLOWED_POSITIONS) {
    const arr = sourcePositions[pos];
    if (!Array.isArray(arr)) throw new Error(`Fuente sin posición ${pos}`);
    positions[pos] = [...arr] as string[];
  }

  const output: RfiChartsFile = {
    source: REPO,
    license: 'MIT',
    commitSha,
    bugBBDetected,
    excludedPositions: ['BB'],
    assumptions:
      'Chart educativo simplificado sin rake/stack especificado; tratado como referencia a 100 bb de stack sin rake, Raise/Fold binario sin mixing',
    positions,
  };

  const audit = auditRfiCharts(output, commitSha);
  if (!audit.ok) throw new Error(`Auditoría post-import falló: ${audit.errors.join('; ')}`);

  writeFileSync(`${GENERATED_DIR}rfi-charts.json`, JSON.stringify(output, null, 2) + '\n', 'utf8');

  const provenance = {
    source: REPO,
    repoUrl: REPO_URL,
    commitSha,
    license: 'MIT',
    bugBBDetected,
    date: new Date().toISOString(),
    downloadedFiles: ['index.html', 'LICENSE'],
    htmlSha256: createHash('sha256').update(html, 'utf8').digest('hex'),
    notes:
      'bugBBDetected se calcula comparando sets de SB y BB de la fuente. BB se excluye de positions SIEMPRE por contrato del plan §4.2 (BB solo es heroPosition en spots, nunca chart RFI unopened).',
  };
  writeFileSync(provPath, JSON.stringify(provenance, null, 2) + '\n', 'utf8');
  console.log(`import-rfi OK — commitSha=${commitSha}, bugBBDetected=${bugBBDetected}, posiciones=${Object.keys(positions).join(',')}`);
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath && fileURLToPath(import.meta.url) === invokedPath) {
  main().catch((err: unknown) => {
    console.error('import-rfi ERROR:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
