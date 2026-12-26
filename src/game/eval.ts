// Evaluación de manos sobre el evaluador real de `R` (`compareShowdownHands` → poker-extval 6.1.0).
// El evaluador propio de Kicker (`eval7`) se retira: acá solo queda el wrapper y el nombre de mano
// llano en español para mostrar en mesa (sin jerga nueva).

import { compareShowdownHands, type ShowdownComparison } from '../engine/equityBackend';
import { cardsToCodes } from './deck';
import type { Card } from './types';

export type HandName =
  | 'Escalera real'
  | 'Escalera de color'
  | 'Póker'
  | 'Full'
  | 'Color'
  | 'Escalera'
  | 'Trío'
  | 'Dos pares'
  | 'Pareja'
  | 'Carta alta';

/** Compara dos manos de 2 cartas sobre el board (5 cartas) con el evaluador real. */
export function compareHands(
  holeA: readonly [Card, Card],
  holeB: readonly [Card, Card],
  board: readonly Card[],
): ShowdownComparison {
  const a = cardsToCodes(holeA);
  const b = cardsToCodes(holeB);
  return compareShowdownHands([a[0], a[1]], [b[0], b[1]], cardsToCodes(board));
}

function straightHigh(ranks: number[]): number {
  const set = new Set(ranks);
  if (set.has(14)) set.add(1);
  const arr = [...set].sort((a, b) => b - a);
  for (let i = 0; i <= arr.length - 5; i++) {
    if (arr[i] - arr[i + 4] === 4) return arr[i];
  }
  return 0;
}

/** Clasifica la categoría de la mejor mano de 5..7 cartas (solo para nombrarla en pantalla). */
function classify(cards: readonly Card[]): HandName {
  const ranks = cards.map((c) => c.r);
  const suits = cards.map((c) => c.s);
  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = [...counts.entries()]
    .map(([r, c]) => ({ r, c }))
    .sort((a, b) => b.c - a.c || b.r - a.r);
  const unique = [...new Set(ranks)].sort((a, b) => b - a);
  const suitCount = new Map<string, number>();
  for (const s of suits) suitCount.set(s, (suitCount.get(s) ?? 0) + 1);
  let flushSuit: string | null = null;
  for (const [s, n] of suitCount) {
    if (n >= 5) {
      flushSuit = s;
      break;
    }
  }
  if (flushSuit) {
    const flushRanks = ranks.filter((_, i) => suits[i] === flushSuit).sort((a, b) => b - a);
    const sf = straightHigh(flushRanks);
    if (sf) return sf === 14 ? 'Escalera real' : 'Escalera de color';
  }
  const quads = groups.find((g) => g.c === 4);
  if (quads) return 'Póker';
  const trips = groups.filter((g) => g.c === 3);
  const pairs = groups.filter((g) => g.c === 2);
  if (trips.length >= 2) return 'Full';
  if (trips.length === 1 && pairs.length >= 1) return 'Full';
  if (flushSuit) return 'Color';
  if (straightHigh(unique)) return 'Escalera';
  if (trips.length === 1) return 'Trío';
  if (pairs.length >= 2) return 'Dos pares';
  if (pairs.length === 1) return 'Pareja';
  return 'Carta alta';
}

/** Nombre llano de la mejor mano de `hole` + `board` (board de 5 cartas en showdown). */
export function handName(hole: readonly Card[], board: readonly Card[]): HandName {
  return classify([...hole, ...board]);
}

export interface Contender {
  seat: number;
  hole: readonly Card[];
}

export interface WinnersResult {
  winners: number[];
  names: Record<number, HandName>;
}

/**
 * Ganadores de un showdown entre contendientes (los no retirados). Usa comparaciones
 * pairwise con `compareShowdownHands`; empate de board devuelve a todos los que comparten la mano.
 */
export function findWinners(contenders: readonly Contender[], board: readonly Card[]): WinnersResult {
  const names: Record<number, HandName> = {};
  for (const c of contenders) names[c.seat] = handName(c.hole, board);
  if (contenders.length === 0) return { winners: [], names };
  let best = contenders[0];
  for (let i = 1; i < contenders.length; i++) {
    const c = contenders[i];
    const cmp = compareHands([c.hole[0], c.hole[1]], [best.hole[0], best.hole[1]], board);
    if (cmp > 0) best = c;
  }
  const winners: number[] = [];
  for (const c of contenders) {
    if (c.seat === best.seat) {
      winners.push(c.seat);
      continue;
    }
    const cmp = compareHands([c.hole[0], c.hole[1]], [best.hole[0], best.hole[1]], board);
    if (cmp === 0) winners.push(c.seat);
  }
  return { winners, names };
}
