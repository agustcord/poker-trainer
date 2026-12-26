// Mazo determinista de 52 cartas: Fisher-Yates con el PRNG del motor (`shuffleInPlace`).
// Cero azar global sin semilla: el orden sale siempre de un `rng` explícito (stream `deckRng`).

import { fnv1a32, shuffleInPlace, type Rng } from '../engine/rng';
import { SUITS as ENGINE_SUITS } from '../engine/cards';
import type { Card, Rank, Suit } from './types';

export const SUITS: readonly Suit[] = ['s', 'h', 'd', 'c'];
export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

const RANK_CHAR: Record<number, string> = { 10: 'T', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

/** Baraja completa en orden determinista (palo × rango), igual que Kicker `FULL_DECK`. */
export const FULL_DECK: readonly Card[] = Object.freeze(
  (() => {
    const deck: Card[] = [];
    for (const s of SUITS) {
      for (const r of RANKS) deck.push({ r, s });
    }
    return deck;
  })(),
);

/** Mazo mezclado con el `rng` dado (52 cartas únicas, determinista). */
export function freshDeck(rng: Rng): Card[] {
  const deck = FULL_DECK.map((c) => ({ r: c.r, s: c.s }));
  return shuffleInPlace(deck, rng);
}

export function cardKey(c: Card): string {
  return `${c.r}-${c.s}`;
}

export function rankText(r: number): string {
  return RANK_CHAR[r] ?? String(r);
}

/** Código de carta del motor de `R` ('As', 'Td', '7c'), compatible con poker-extval. */
export function cardCode(c: Card): string {
  return `${rankText(c.r)}${c.s}`;
}

export function cardsToCodes(cards: readonly Card[]): string[] {
  return cards.map(cardCode);
}

/** Inversa de `cardCode`: 'As' → { r: 14, s: 's' }. */
export function codeToCard(code: string): Card {
  if (typeof code !== 'string' || code.length !== 2) {
    throw new Error(`Código de carta inválido: "${String(code)}"`);
  }
  const rankChar = code[0];
  const suit = code[1] as Suit;
  if (!ENGINE_SUITS.includes(suit)) {
    throw new Error(`Palo inválido en carta "${code}"`);
  }
  const rank = rankChar === 'T' ? 10 : rankChar === 'J' ? 11 : rankChar === 'Q' ? 12 : rankChar === 'K' ? 13 : rankChar === 'A' ? 14 : Number(rankChar);
  if (!Number.isInteger(rank) || rank < 2 || rank > 14) {
    throw new Error(`Rango inválido en carta "${code}"`);
  }
  return { r: rank, s: suit };
}

/** Hash FNV-1a de 32 bits sobre la secuencia de cartas. */
export function hashCards(cards: readonly Card[]): number {
  return fnv1a32(cards.map(cardKey).join(','));
}

/** Hash hexadecimal de 8 caracteres del mazo (para comparar corridas). */
export function deckHash(deck: readonly Card[]): string {
  return hashCards(deck).toString(16).padStart(8, '0');
}
