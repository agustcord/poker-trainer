// Evaluación de equity determinista y pura (corre igual en Node/CI y dentro del Worker).
//
// Vías por calle (declaradas en EquityResult.method):
//   - river (board 5): enumeración EXACTA propia sobre los combos con peso > 0 (bloqueantes aplicados por
//     range.ts), ponderando por weight/totalWeight. 100% sin PRNG. method='exact', ci95Low === ci95High === equity.
//   - flop/turn (board 3/4): equity EXACTA y determinista de poker-rangeman (RangeManager.equitySync,
//     bit-parallel de poker-bitvaljs, honra pesos y bloqueantes; verificado contra enumeración bruta a 1e-13).
//     Requiere `await initEquityEngine()` una vez antes de llamar. method='exact'.
//   - preflop (board 0): Monte Carlo SEMBRADO con Mulberry32 propio: se muestrea el combo rival por peso
//     acumulado y las cartas faltantes del mazo de 52 excluyendo hero, board y el combo rival; showdown con
//     compareShowdownHands (poker-extval). NO usa el MC interno de la librería (su RNG no es sembrable).
//     method='mc', CI 95% = max(0, eq - 1.96*SE) / min(1, eq + 1.96*SE) con SE = sqrt(eq*(1-eq)/N).

import { DECK_52, validateCards } from './cards';
import { compareShowdownHands, exactPostflopRangeEquity } from './equityBackend';
import { buildWeightedCombos } from './range';
import { createMulberry32, pickWeightedIndex } from './rng';

export interface EquityInput {
  heroHand: [string, string];
  board: string[];
  villainRange: string;
  seed: number;
  maxSimulations: number;
}

export interface EquityResult {
  equity: number;
  method: 'exact' | 'mc';
  /** En 'mc': número de simulaciones N. En 'exact': cantidad de combos rivales vivos enumerados. */
  samples: number;
  ci95Low: number;
  ci95High: number;
  seed: number;
}

const Z_95 = 1.96;

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function validateInput(input: EquityInput): number {
  if (!input || typeof input !== 'object') {
    throw new Error('evaluateEquity: input inválido');
  }
  if (!Array.isArray(input.heroHand) || input.heroHand.length !== 2) {
    throw new Error('evaluateEquity: heroHand debe ser [string, string]');
  }
  if (!Array.isArray(input.board)) {
    throw new Error('evaluateEquity: board debe ser un arreglo de cartas');
  }
  const boardLen = input.board.length;
  if (boardLen !== 0 && boardLen !== 3 && boardLen !== 4 && boardLen !== 5) {
    throw new Error(`evaluateEquity: board debe tener 0, 3, 4 o 5 cartas (recibió ${boardLen})`);
  }
  validateCards([...input.heroHand, ...input.board]);
  if (typeof input.villainRange !== 'string' || input.villainRange.trim().length === 0) {
    throw new Error('evaluateEquity: villainRange vacío');
  }
  if (typeof input.seed !== 'number' || !Number.isFinite(input.seed)) {
    throw new Error(`evaluateEquity: seed debe ser un número finito (recibió ${String(input.seed)})`);
  }
  if (!Number.isInteger(input.maxSimulations) || input.maxSimulations < 1) {
    throw new Error(`evaluateEquity: maxSimulations debe ser un entero >= 1 (recibió ${input.maxSimulations})`);
  }
  return input.seed >>> 0;
}

export function evaluateEquity(input: EquityInput): EquityResult {
  const seedU32 = validateInput(input);
  const combos = buildWeightedCombos(input.villainRange, input.heroHand, input.board);
  const entries = combos.entries;
  const boardLen = input.board.length;

  if (boardLen === 0) {
    return mcPreflop(input.heroHand, input.board, entries, seedU32, input.maxSimulations);
  }
  if (boardLen === 5) {
    return exactRiver(input.heroHand, input.board, entries, seedU32);
  }
  const counts = exactPostflopRangeEquity(input.heroHand, input.board, input.villainRange);
  const equity = clamp01(counts.equity);
  return {
    equity,
    method: 'exact',
    samples: entries.length,
    ci95Low: equity,
    ci95High: equity,
    seed: seedU32,
  };
}

interface NormalizedEntry {
  cards: [string, string];
  weight: number;
}

function exactRiver(
  heroHand: [string, string],
  board: string[],
  entries: NormalizedEntry[],
  seedU32: number,
): EquityResult {
  let weighted = 0;
  for (const entry of entries) {
    const cmp = compareShowdownHands(heroHand, entry.cards, board);
    const outcome = cmp > 0 ? 1 : cmp < 0 ? 0 : 0.5;
    weighted += entry.weight * outcome;
  }
  const equity = clamp01(weighted);
  return {
    equity,
    method: 'exact',
    samples: entries.length,
    ci95Low: equity,
    ci95High: equity,
    seed: seedU32,
  };
}

function mcPreflop(
  heroHand: [string, string],
  board: string[],
  entries: NormalizedEntry[],
  seedU32: number,
  n: number,
): EquityResult {
  const cumulative = new Float64Array(entries.length);
  let acc = 0;
  for (let i = 0; i < entries.length; i++) {
    acc += entries[i].weight;
    cumulative[i] = acc;
  }
  cumulative[entries.length - 1] = 1;

  const rng = createMulberry32(seedU32);
  const blocked = new Set<string>([...heroHand, ...board]);
  const baseDeck = DECK_52.filter((card) => !blocked.has(card));
  const deck = new Array<string>(baseDeck.length);
  const need = 5 - board.length;
  const drawn = new Array<string>(need);
  let wins = 0;
  let ties = 0;

  for (let s = 0; s < n; s++) {
    const idx = pickWeightedIndex(rng, cumulative);
    const villain = entries[idx].cards;
    let len = 0;
    for (let i = 0; i < baseDeck.length; i++) {
      const card = baseDeck[i];
      if (card !== villain[0] && card !== villain[1]) {
        deck[len++] = card;
      }
    }
    // Muestreo sin reemplazo parcial (Fisher-Yates): solo need cartas.
    for (let k = 0; k < need; k++) {
      const j = k + Math.floor(rng() * (len - k));
      const tmp = deck[k];
      deck[k] = deck[j];
      deck[j] = tmp;
      drawn[k] = deck[k];
    }
    const fullBoard = board.length === 0 ? drawn : [...board, ...drawn];
    const cmp = compareShowdownHands(heroHand, villain, fullBoard);
    if (cmp > 0) wins++;
    else if (cmp === 0) ties++;
  }

  const equity = clamp01((wins + 0.5 * ties) / n);
  const se = Math.sqrt((equity * (1 - equity)) / n);
  return {
    equity,
    method: 'mc',
    samples: n,
    ci95Low: Math.max(0, equity - Z_95 * se),
    ci95High: Math.min(1, equity + Z_95 * se),
    seed: seedU32,
  };
}
