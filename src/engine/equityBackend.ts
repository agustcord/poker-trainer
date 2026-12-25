// Adaptador único aislado a las librerías externas de póker. Ningún otro módulo de src/engine importa
// directamente poker-rangeman / poker-extval / poker-bitvaljs.
//
// Exports reales verificados en los .d.ts y en runtime de la versión instalada:
//   - poker-rangeman@4.1.0 (index.d.ts):
//       export class Range { static from(input: RangeSource | Range, options?: { dead?: DeadCard[] }): Range;
//                             readonly weights: Float64Array; readonly ids: Uint16Array; readonly size: number; }
//       export class RangeManager { constructor(input: RangeInput, deadCards?: DeadCard[]);
//                                   equitySync(villain: Villain, boardCards?: Card[], options?: EquityOptions): EquityResult; }
//       export function ready(): Promise<void>;
//       export interface EquityResult { win: number; tie: number; lose: number; equity: number | null }
//     (Nota: index.d.ts re-exporta HAND_STRINGS desde './core', pero en runtime el export raíz NO lo expone;
//      se importa desde 'poker-rangeman/core', cuyo core.d.ts declara HAND_STRINGS e idOfAnyHand.)
//   - poker-rangeman/core (core.d.ts):
//       export const HAND_STRINGS: readonly Hand[];            // combo id 0..1325 -> 'AhKd' / 'AcAs'
//       export function idOfAnyHand(hand: string): ComboId;
//   - poker-extval@6.1.0 (index.d.ts):
//       export function compareHands(handA: Card[], handB: Card[], board?: Card[]): 1 | -1 | 0;
//     compareHands es síncrono y no requiere ready(); se usa para showdown y para el MC sembrado propio.
//
// Verificado en vivo en esta máquina:
//   - RangeManager.equitySync es exacto y determinista en flop/turn/river (bit-parallel de poker-bitvaljs),
//     honra pesos (:0.5) y bloqueantes de hero/board; coincide con enumeración bruta propia a 1e-13.
//   - RangeManager.equitySync preflop usa Monte Carlo con RNG interno NO sembrable (dos llamadas difieren),
//     por eso el camino MC preflop NO usa la librería: usa Mulberry32 propio + compareHands.

import { Range, RangeManager, ready } from 'poker-rangeman';
import { HAND_STRINGS, idOfAnyHand } from 'poker-rangeman/core';
import { compareHands } from 'poker-extval';

/** Resultado de showdown: 1 gana hero, -1 gana villain, 0 empate. */
export type ShowdownComparison = 1 | -1 | 0;

export interface ExactEquityCounts {
  win: number;
  tie: number;
  lose: number;
  equity: number;
}

/** Carga poker-bitvaljs y poker-extval una sola vez (necesario antes de equitySync exacto postflop). */
export function initEquityEngine(): Promise<void> {
  return ready();
}

/** Pesos por combo id (Float64Array(1326)) parseados con el parser real de poker-rangeman. */
export function rangeWeightsFromNotation(rangeString: string): Float64Array {
  if (typeof rangeString !== 'string' || rangeString.trim().length === 0) {
    throw new Error('rangeWeightsFromNotation: notación de rango vacía');
  }
  const range = Range.from(rangeString);
  return new Float64Array(range.weights);
}

/** Lista canónica de los 1326 combos ('AhKd', 'AcAs') en el orden de combo id de la librería. */
export function canonicalComboHands(): readonly string[] {
  return HAND_STRINGS;
}

/** Combo id (0..1325) de una mano de 4 caracteres, o -1 si no es válida. */
export function comboIdOfHand(hand: string): number {
  return idOfAnyHand(hand);
}

/** Compara dos manos de 2 cartas en un board de 5 cartas con el evaluador real (poker-extval). */
export function compareShowdownHands(
  heroHand: readonly [string, string],
  villainHand: readonly [string, string],
  board: readonly string[],
): ShowdownComparison {
  const result = compareHands([heroHand[0], heroHand[1]], [villainHand[0], villainHand[1]], [...board]);
  return result > 0 ? 1 : result < 0 ? -1 : 0;
}

/**
 * Equity exacta y determinista postflop (flop/turn/river) de una mano fija contra un rango ponderado,
 * vía RangeManager.equitySync (bit-parallel de poker-bitvaljs). Requiere `await initEquityEngine()` previo.
 */
export function exactPostflopRangeEquity(
  heroHand: readonly [string, string],
  board: readonly string[],
  villainRange: string,
): ExactEquityCounts {
  if (board.length < 3 || board.length > 5) {
    throw new Error(`exactPostflopRangeEquity: board debe tener 3..5 cartas (recibió ${board.length})`);
  }
  const heroRange = new RangeManager(heroHand[0] + heroHand[1]);
  const result = heroRange.equitySync(villainRange, [...board]);
  if (result.equity === null || !Number.isFinite(result.equity)) {
    throw new Error('exactPostflopRangeEquity: la librería no devolvió equity (sin matchups vivos)');
  }
  const total = result.win + result.tie + result.lose;
  if (!(total > 0)) {
    throw new Error('exactPostflopRangeEquity: conteo total de showdowns <= 0');
  }
  return { win: result.win, tie: result.tie, lose: result.lose, equity: result.equity };
}
