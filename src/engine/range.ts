// Rango ponderado con bloqueantes: Float64Array(1326) de pesos normalizados + entries normalizados.

import { allCombos, validateCards } from './cards';
import { rangeWeightsFromNotation } from './equityBackend';

export class RangeEmptyError extends Error {
  readonly code = 'RANGE_EMPTY';
  constructor(message: string) {
    super(message);
    this.name = 'RangeEmptyError';
  }
}

export interface WeightedComboEntry {
  cards: [string, string];
  /** Peso normalizado (suma de todos los entries = 1). */
  weight: number;
}

export interface WeightedCombos {
  /** Pesos normalizados por combo id (suma 1). */
  weights: Float64Array;
  /** Solo combos con peso > 0, en orden de combo id. */
  entries: WeightedComboEntry[];
  /** Suma de pesos antes de normalizar (raw). */
  totalRawWeight: number;
}

/**
 * Construye el rango ponderado filtrando bloqueantes: cualquier combo que comparta carta con heroHand
 * o board queda con peso 0. Normaliza a suma 1. Si la suma queda 0 lanza RangeEmptyError (nunca NaN).
 */
export function buildWeightedCombos(
  range: string,
  heroHand: readonly string[],
  board: readonly string[],
): WeightedCombos {
  if (heroHand.length !== 2) {
    throw new Error(`buildWeightedCombos: heroHand debe tener 2 cartas (recibió ${heroHand.length})`);
  }
  if (board.length > 5) {
    throw new Error(`buildWeightedCombos: board no puede tener más de 5 cartas (recibió ${board.length})`);
  }
  validateCards([...heroHand, ...board]);

  const raw = rangeWeightsFromNotation(range);
  const hands = allCombos();
  const blocked = new Set<string>([...heroHand, ...board]);

  const weights = new Float64Array(raw.length);
  let totalRawWeight = 0;
  for (let id = 0; id < raw.length; id++) {
    const w = raw[id];
    if (!(w > 0)) continue;
    const hand = hands[id];
    const c1 = hand.slice(0, 2);
    const c2 = hand.slice(2, 4);
    if (blocked.has(c1) || blocked.has(c2)) continue;
    weights[id] = w;
    totalRawWeight += w;
  }

  if (!(totalRawWeight > 0)) {
    throw new RangeEmptyError(`El rango "${range}" quedó sin combos vivos tras aplicar bloqueantes`);
  }

  const entries: WeightedComboEntry[] = [];
  for (let id = 0; id < weights.length; id++) {
    const w = weights[id];
    if (!(w > 0)) continue;
    const normalized = w / totalRawWeight;
    weights[id] = normalized;
    const hand = hands[id];
    entries.push({ cards: [hand.slice(0, 2), hand.slice(2, 4)], weight: normalized });
  }

  return { weights, entries, totalRawWeight };
}
