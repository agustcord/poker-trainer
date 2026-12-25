import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ALLOWED_POSITIONS = ['UTG', 'HJ', 'CO', 'BTN', 'SB'] as const;
export type RfiPosition = (typeof ALLOWED_POSITIONS)[number];

export interface RfiChartsFile {
  source: string;
  license: string;
  commitSha: string;
  bugBBDetected: boolean;
  excludedPositions: string[];
  assumptions: string;
  positions: Record<RfiPosition, string[]>;
}

export interface RfiAuditResult {
  ok: boolean;
  errors: string[];
}

const RANK_VALUE: Record<string, number> = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7,
  '8': 8, '9': 9, T: 10, J: 11, Q: 12, K: 13, A: 14,
};

/**
 * Valida un token de rango RFI tipo '55+', 'A2s+', 'KTs', 'KQo', '22'.
 * Rechaza wildcards no canónicos, cartas iguales no-pareja (ej. 'AAs') o rango invertido (ej. 'KAo').
 */
export function isValidRfiPattern(token: unknown): token is string {
  if (typeof token !== 'string') return false;
  if (!/^(?:[2-9TJQKA]{2}[so]?|[2-9TJQKA]{2}[so]?\+)$/.test(token)) return false;
  const body = token.endsWith('+') ? token.slice(0, -1) : token;
  const r1 = RANK_VALUE[body[0]];
  const r2 = RANK_VALUE[body[1]];
  if (r1 === r2) return body.length === 2;
  if (body.length === 3 && body[2] !== 's' && body[2] !== 'o') return false;
  return r1 > r2;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Función pura de auditoría del JSON de salida RFI.
 * Rechaza siempre BB (aunque bugBBDetected fuera false), posiciones faltantes/extra,
 * arrays vacíos, patrones inválidos y commitSha inválido o distinto del esperado.
 */
export function auditRfiCharts(candidate: unknown, expectedCommitSha?: string): RfiAuditResult {
  const errors: string[] = [];
  if (!isPlainObject(candidate)) {
    return { ok: false, errors: ['El payload no es un objeto JSON.'] };
  }
  const { positions, commitSha } = candidate;
  if (!isPlainObject(positions)) {
    return { ok: false, errors: ['positions ausente o no es un objeto.'] };
  }

  if ('BB' in positions) {
    errors.push('Contrato violado: la clave BB está presente en positions (excluida siempre por contrato).');
  }

  const keys = Object.keys(positions);
  for (const pos of ALLOWED_POSITIONS) {
    if (!(pos in positions)) {
      errors.push(`Falta la posición obligatoria ${pos}.`);
    } else if (!Array.isArray(positions[pos]) || positions[pos].length === 0) {
      errors.push(`La posición ${pos} debe ser un array no vacío.`);
    } else {
      const arr = positions[pos] as unknown[];
      const invalid = arr.filter((t) => !isValidRfiPattern(t));
      if (invalid.length > 0) {
        errors.push(`Patrones inválidos en ${pos}: ${invalid.map(String).join(', ')}.`);
      }
    }
  }

  for (const k of keys) {
    if (!(ALLOWED_POSITIONS as readonly string[]).includes(k) && k !== 'BB') {
      errors.push(`Clave no permitida en positions: ${k}.`);
    }
  }

  if (typeof commitSha !== 'string' || !/^[0-9a-f]{40}$/i.test(commitSha)) {
    errors.push('commitSha debe ser un hash hex de 40 caracteres.');
  } else if (expectedCommitSha !== undefined && commitSha !== expectedCommitSha) {
    errors.push(`commitSha (${commitSha}) no coincide con PROVENANCE.json (${expectedCommitSha}).`);
  }

  if (typeof candidate.bugBBDetected !== 'boolean') {
    errors.push('bugBBDetected debe ser booleano.');
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Compara sets de SB y BB crudos de la fuente para calcular bugBBDetected real.
 */
export function computeBugBBDetected(positionsFromSource: Record<string, unknown>): boolean {
  const sb = positionsFromSource.SB;
  const bb = positionsFromSource.BB;
  if (!Array.isArray(sb) || !Array.isArray(bb) || sb.length === 0) return false;
  const normSb = JSON.stringify([...new Set(sb)].sort());
  const normBb = JSON.stringify([...new Set(bb)].sort());
  return normSb === normBb;
}

function runCli(): void {
  const generatedUrl = new URL('../src/content/generated/rfi-charts.json', import.meta.url);
  const provenanceUrl = new URL('../src/content/vendor/PROVENANCE.json', import.meta.url);
  const htmlPath = fileURLToPath(new URL('../src/content/vendor/lo2cin4-rfi.html', import.meta.url));
  const licensePath = fileURLToPath(new URL('../src/content/vendor/LICENSE', import.meta.url));

  const errors: string[] = [];
  for (const [label, p] of [['lo2cin4-rfi.html', htmlPath], ['LICENSE', licensePath]] as const) {
    if (!existsSync(p) || readFileSync(p, 'utf8').trim().length === 0) {
      errors.push(`Falta o está vacío el archivo vendorizado ${label}: ${p}`);
    }
  }

  if (!existsSync(generatedUrl) || !existsSync(provenanceUrl)) {
    console.error('Falta rfi-charts.json o PROVENANCE.json. Ejecutar primero scripts/import-rfi.ts.');
    process.exit(1);
  }

  const rfi = JSON.parse(readFileSync(generatedUrl, 'utf8')) as unknown;
  const provenance = JSON.parse(readFileSync(provenanceUrl, 'utf8')) as { commitSha?: string; bugBBDetected?: boolean };
  const audit = auditRfiCharts(rfi, provenance.commitSha);

  if (typeof provenance.bugBBDetected !== 'boolean' ||
      (isPlainObject(rfi) && rfi.bugBBDetected !== provenance.bugBBDetected)) {
    errors.push('bugBBDetected de rfi-charts.json no coincide con PROVENANCE.json.');
  }

  const allErrors = [...audit.errors, ...errors];
  if (allErrors.length > 0) {
    console.error('AUDIT RFI FAIL:', JSON.stringify(allErrors, null, 2));
    process.exit(1);
  }
  const count = ALLOWED_POSITIONS.map((p) => `${p}:${(rfi as RfiChartsFile).positions[p].length}`).join(' ');
  console.log(`AUDIT RFI OK — commitSha=${(rfi as RfiChartsFile).commitSha} bugBBDetected=${provenance.bugBBDetected} (BB excluida por contrato) ${count}`);
  process.exit(0);
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath && fileURLToPath(import.meta.url) === invokedPath) {
  runCli();
}
