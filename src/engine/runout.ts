// Runout «ver cómo terminó» determinista y puro (§2.2 del plan):
//   seed mazo    = fnv1a32(spot.id + ':' + chosenButton)
//   seed villain = fnv1a32(spot.id + ':villain:' + chosenButton)
// (1) sortea UNA mano rival del rango ponderado ya filtrado por bloqueantes (Mulberry32 seed villain);
// (2) completa las cartas faltantes del board con Fisher-Yates sobre el mazo de 52 sin duplicados (Mulberry32 seed);
// (3) evalúa showdown con el evaluador real (poker-extval compareHands).
// Nunca muta el spot. Su resultado jamás entra a grade, XP, habilidad ni SRS.

import { DECK_52 } from './cards';
import { compareShowdownHands } from './equityBackend';
import { buildWeightedCombos } from './range';
import { createMulberry32, fnv1a32, pickWeightedIndex, shuffleInPlace } from './rng';
import type { ButtonId, Spot } from './types';

export type RunoutOutcome = 'win' | 'tie' | 'lose';

export interface RunoutResult {
  villainHand: [string, string];
  finalBoard: string[];
  outcome: RunoutOutcome;
}

export function simulateRunout(spot: Spot, chosenButton: ButtonId): RunoutResult {
  const combos = buildWeightedCombos(spot.villainRange, spot.heroHand, spot.board);
  const entries = combos.entries;
  const cumulative = new Float64Array(entries.length);
  let acc = 0;
  for (let i = 0; i < entries.length; i++) {
    acc += entries[i].weight;
    cumulative[i] = acc;
  }
  cumulative[entries.length - 1] = 1;

  const villainRng = createMulberry32(fnv1a32(`${spot.id}:villain:${chosenButton}`));
  const picked = entries[pickWeightedIndex(villainRng, cumulative)].cards;
  const villainHand: [string, string] = [picked[0], picked[1]];

  const baseBoard = [...spot.board];
  const need = 5 - baseBoard.length;
  let finalBoard: string[];
  if (need === 0) {
    finalBoard = baseBoard;
  } else {
    const used = new Set<string>([...spot.heroHand, ...baseBoard, villainHand[0], villainHand[1]]);
    const deck = DECK_52.filter((card) => !used.has(card));
    const deckRng = createMulberry32(fnv1a32(`${spot.id}:${chosenButton}`));
    shuffleInPlace(deck, deckRng);
    finalBoard = [...baseBoard, ...deck.slice(0, need)];
  }

  const cmp = compareShowdownHands(spot.heroHand, villainHand, finalBoard);
  const outcome: RunoutOutcome = cmp > 0 ? 'win' : cmp < 0 ? 'lose' : 'tie';
  return { villainHand, finalBoard, outcome };
}
