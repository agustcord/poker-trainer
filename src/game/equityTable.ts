// Equidad de mesa determinista: Monte Carlo sembrado con `createMulberry32` del motor y showdown
// con `compareShowdownHands` (poker-extval). Reemplaza el `estimateEquity` de Kicker que usaba
// azar global sin semilla y un evaluador propio.
//
// Memoización por (hole, board, numOpp, iteraciones, seed): el mismo cálculo pedido dos veces en la
// misma mano/calle devuelve el mismo valor sin volver a simular; nunca cambia el número.

import { compareShowdownHands } from '../engine/equityBackend';
import { createMulberry32 } from '../engine/rng';
import { FULL_DECK, cardCode, cardKey } from './deck';
import type { Card } from './types';

/** Iteraciones por defecto: 400 (IC95 ≈ ±4,4 pp para p≈0,7). */
export const EQUITY_ITERATIONS = 400;
/** Margen de error declarado para la UI (puntos porcentuales). */
export const EQUITY_CI95_PP = 4.4;
export const EQUITY_CI95_LABEL = '±4 pp';
/** Texto llano para la UI: qué es la equidad y qué no es. */
export const EQUITY_DISCLAIMER =
  'Equidad estimada contra manos al azar (±4 pp): es una estimación, no un cálculo exacto de solver.';

export interface EquityTableParams {
  hole: readonly Card[];
  board: readonly Card[];
  numOpp: number;
  iterations?: number;
  seed: number;
}

const CACHE_LIMIT = 4096;
const cache = new Map<string, number>();

/** Clave canónica de memoización (misma mano/calle/seed → misma clave). */
export function equityCacheKey(params: EquityTableParams): string {
  const iterations = params.iterations ?? EQUITY_ITERATIONS;
  return [
    params.hole.map(cardKey).join(','),
    params.board.map(cardKey).join(','),
    String(params.numOpp),
    String(iterations),
    String(params.seed >>> 0),
  ].join('|');
}

export function clearEquityCache(): void {
  cache.clear();
}

export function equityCacheSize(): number {
  return cache.size;
}

function memoPut(key: string, value: number): void {
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, value);
}

/**
 * Equidad estimada del héroe contra `numOpp` manos al azar sobre el board actual.
 * Determinista: mismo (hole, board, numOpp, iterations, seed) → mismo valor en [0, 1].
 */
export function estimateEquityTable(params: EquityTableParams): number {
  const { hole, board, numOpp } = params;
  const iterations = params.iterations ?? EQUITY_ITERATIONS;
  if (!hole || hole.length !== 2) return 0;
  if (!Number.isInteger(iterations) || iterations <= 0) {
    throw new Error(`estimateEquityTable: iterations inválido (${String(iterations)})`);
  }
  if (!Number.isInteger(numOpp) || numOpp < 0) {
    throw new Error(`estimateEquityTable: numOpp inválido (${String(numOpp)})`);
  }
  if (board.length > 5) {
    throw new Error(`estimateEquityTable: board con ${board.length} cartas (máximo 5)`);
  }
  if (numOpp === 0) return 1;

  const key = equityCacheKey({ hole, board, numOpp, iterations, seed: params.seed });
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  const known = new Set<string>();
  for (const c of hole) known.add(cardKey(c));
  for (const c of board) known.add(cardKey(c));
  const base = FULL_DECK.filter((c) => !known.has(cardKey(c)));
  const needBoard = 5 - board.length;
  const drawCount = numOpp * 2 + needBoard;
  if (base.length < drawCount) {
    memoPut(key, 0);
    return 0;
  }

  const baseCodes = base.map(cardCode);
  const holeCodes: [string, string] = [cardCode(hole[0]), cardCode(hole[1])];
  const boardCodes = board.map(cardCode);
  const rng = createMulberry32(params.seed >>> 0);
  const n = baseCodes.length;
  const perm = new Int32Array(n);
  for (let i = 0; i < n; i++) perm[i] = i;
  const swapJ = new Int32Array(drawCount);
  const fullBoard = new Array<string>(5);
  const boardLen = boardCodes.length;
  let total = 0;

  for (let it = 0; it < iterations; it++) {
    for (let k = 0; k < drawCount; k++) {
      const j = k + Math.floor(rng() * (n - k));
      swapJ[k] = j;
      const tmp = perm[k];
      perm[k] = perm[j];
      perm[j] = tmp;
    }
    for (let b = 0; b < boardLen; b++) fullBoard[b] = boardCodes[b];
    for (let b = 0; b < needBoard; b++) fullBoard[boardLen + b] = baseCodes[perm[numOpp * 2 + b]];

    let better = false;
    let equal = false;
    for (let o = 0; o < numOpp; o++) {
      const opp: [string, string] = [baseCodes[perm[o * 2]], baseCodes[perm[o * 2 + 1]]];
      const cmp = compareShowdownHands(holeCodes, opp, fullBoard);
      if (cmp < 0) {
        better = true;
        break;
      }
      if (cmp === 0) equal = true;
    }
    if (!better) total += equal ? 0.5 : 1;

    for (let k = drawCount - 1; k >= 0; k--) {
      const j = swapJ[k];
      const tmp = perm[k];
      perm[k] = perm[j];
      perm[j] = tmp;
    }
  }

  const value = total / iterations;
  memoPut(key, value);
  return value;
}
