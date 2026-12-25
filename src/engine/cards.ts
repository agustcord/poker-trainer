// Cartas, baraja de 52, clases de mano (169) y expansión de tokens de rango.
// La expansión de clases es propia y pura; el parseo de rangos con pesos usa el parser real de
// poker-rangeman a través del adaptador equityBackend.ts.

import { canonicalComboHands, rangeWeightsFromNotation } from './equityBackend';

export const RANKS = '23456789TJQKA'; // orden ascendente de fuerza (índice 0 = '2', 12 = 'A')
export const SUITS = 'shdc';

export class InvalidCardError extends Error {
  readonly code = 'INVALID_CARD';
  constructor(message: string) {
    super(message);
    this.name = 'InvalidCardError';
  }
}

export class RangeParseError extends Error {
  readonly code = 'RANGE_PARSE';
  constructor(message: string) {
    super(message);
    this.name = 'RangeParseError';
  }
}

function buildDeck(): string[] {
  const deck: string[] = [];
  for (let r = 0; r < RANKS.length; r++) {
    for (let s = 0; s < SUITS.length; s++) {
      deck.push(RANKS[r] + SUITS[s]);
    }
  }
  return deck;
}

/** Baraja estándar de 52 cartas en orden determinista (rango ascendente × palo 's','h','d','c'). */
export const DECK_52: readonly string[] = Object.freeze(buildDeck());

export interface ParsedCard {
  rank: string;
  suit: string;
  /** Fuerza del rango: 2..14 (A = 14). */
  rankValue: number;
  /** Índice propio 0..51: (rankValue - 2) * 4 + índice de palo. */
  cardIndex: number;
}

export function isValidCard(card: string): boolean {
  return typeof card === 'string' && /^[2-9TJQKA][shdc]$/.test(card);
}

export function assertValidCard(card: string): void {
  if (!isValidCard(card)) {
    throw new InvalidCardError(`Carta inválida: "${String(card)}" (esperado rango 2..9,T,J,Q,K,A + palo s,h,d,c)`);
  }
}

export function parseCard(card: string): ParsedCard {
  assertValidCard(card);
  const rank = card[0];
  const suit = card[1];
  const rankIdx = RANKS.indexOf(rank);
  return {
    rank,
    suit,
    rankValue: rankIdx + 2,
    cardIndex: rankIdx * 4 + SUITS.indexOf(suit),
  };
}

export function serializeCard(rank: string, suit: string): string {
  const card = `${rank}${suit}`;
  assertValidCard(card);
  return card;
}

/** Valida lista de cartas: todas válidas y sin duplicados. */
export function validateCards(cards: readonly string[]): void {
  const seen = new Set<string>();
  for (const card of cards) {
    assertValidCard(card);
    if (seen.has(card)) {
      throw new InvalidCardError(`Carta duplicada: "${card}"`);
    }
    seen.add(card);
  }
}

/** Clase de mano de 169: 'AA', 'AKs' o 'AKo' (rango alto primero). */
export function handClassOf(card1: string, card2: string): string {
  const a = parseCard(card1);
  const b = parseCard(card2);
  if (card1 === card2) {
    throw new InvalidCardError(`Mano con cartas repetidas: "${card1}"`);
  }
  if (a.rank === b.rank) return a.rank + b.rank;
  const high = a.rankValue > b.rankValue ? a : b;
  const low = a.rankValue > b.rankValue ? b : a;
  return `${high.rank}${low.rank}${a.suit === b.suit ? 's' : 'o'}`;
}

interface ParsedClass {
  kind: 'pair' | 'suited' | 'offsuit';
  /** Índice de rango (0..12) de la carta alta (o del par). */
  highIdx: number;
  /** Índice de rango (0..12) de la carta baja; igual a highIdx en pares. */
  lowIdx: number;
}

function parseClassToken(token: string): ParsedClass {
  if (/^([2-9TJQKA])\1$/.test(token)) {
    const idx = RANKS.indexOf(token[0]);
    return { kind: 'pair', highIdx: idx, lowIdx: idx };
  }
  const m = /^([2-9TJQKA])([2-9TJQKA])([so])$/.exec(token);
  if (m) {
    const highIdx = RANKS.indexOf(m[1]);
    const lowIdx = RANKS.indexOf(m[2]);
    if (highIdx <= lowIdx) {
      throw new RangeParseError(`Clase inválida "${token}": la carta alta debe ir primero y ser mayor`);
    }
    return { kind: m[3] === 's' ? 'suited' : 'offsuit', highIdx, lowIdx };
  }
  throw new RangeParseError(`Token de rango inválido: "${token}"`);
}

function classOfParsed(p: ParsedClass): string {
  if (p.kind === 'pair') return RANKS[p.highIdx] + RANKS[p.highIdx];
  return `${RANKS[p.highIdx]}${RANKS[p.lowIdx]}${p.kind === 'suited' ? 's' : 'o'}`;
}

/** Expande una clase de mano a sus combos concretos: 6 en pares, 4 en suited, 12 en offsuit. */
export function expandHandClass(handClass: string): [string, string][] {
  const parsed = parseClassToken(handClass);
  const combos: [string, string][] = [];
  if (parsed.kind === 'pair') {
    const rank = RANKS[parsed.highIdx];
    for (let i = 0; i < SUITS.length; i++) {
      for (let j = i + 1; j < SUITS.length; j++) {
        combos.push([rank + SUITS[i], rank + SUITS[j]]);
      }
    }
    return combos;
  }
  const high = RANKS[parsed.highIdx];
  const low = RANKS[parsed.lowIdx];
  if (parsed.kind === 'suited') {
    for (const suit of SUITS) combos.push([high + suit, low + suit]);
    return combos;
  }
  for (const suitA of SUITS) {
    for (const suitB of SUITS) {
      if (suitA !== suitB) combos.push([high + suitA, low + suitB]);
    }
  }
  return combos;
}

/** Las 169 clases de mano en orden determinista. */
export const ALL_HAND_CLASSES: readonly string[] = Object.freeze(
  (() => {
    const classes: string[] = [];
    for (let hi = RANKS.length - 1; hi >= 0; hi--) {
      classes.push(RANKS[hi] + RANKS[hi]);
      for (let lo = hi - 1; lo >= 0; lo--) {
        classes.push(`${RANKS[hi]}${RANKS[lo]}s`);
        classes.push(`${RANKS[hi]}${RANKS[lo]}o`);
      }
    }
    return classes;
  })(),
);

function expandToken(token: string, out: Set<string>): void {
  const dashParts = token.split('-');
  if (dashParts.length === 2) {
    const from = parseClassToken(dashParts[0]);
    const to = parseClassToken(dashParts[1]);
    if (from.kind !== to.kind) {
      throw new RangeParseError(`Rango inválido "${token}": extremos de distinta naturaleza`);
    }
    if (from.kind === 'pair') {
      const hi = Math.max(from.highIdx, to.highIdx);
      const lo = Math.min(from.highIdx, to.highIdx);
      for (let r = hi; r >= lo; r--) out.add(classOfParsed({ kind: 'pair', highIdx: r, lowIdx: r }));
      return;
    }
    if (from.highIdx !== to.highIdx) {
      throw new RangeParseError(`Rango inválido "${token}": extremos con carta alta distinta`);
    }
    const hi = Math.max(from.lowIdx, to.lowIdx);
    const lo = Math.min(from.lowIdx, to.lowIdx);
    for (let r = hi; r >= lo; r--) {
      out.add(classOfParsed({ kind: from.kind, highIdx: from.highIdx, lowIdx: r }));
    }
    return;
  }
  if (dashParts.length > 2) {
    throw new RangeParseError(`Token de rango inválido: "${token}"`);
  }
  if (token.endsWith('+')) {
    const base = parseClassToken(token.slice(0, -1));
    if (base.kind === 'pair') {
      for (let r = base.highIdx; r < RANKS.length; r++) {
        out.add(classOfParsed({ kind: 'pair', highIdx: r, lowIdx: r }));
      }
      return;
    }
    for (let r = base.lowIdx; r < base.highIdx; r++) {
      out.add(classOfParsed({ kind: base.kind, highIdx: base.highIdx, lowIdx: r }));
    }
    return;
  }
  out.add(classOfParsed(parseClassToken(token)));
}

/** Expande una notación de rango sin pesos ('AA-TT,55+,A2s+,KTs+,AKo') a conjunto de clases de 169. */
export function expandRangeTokens(rangeString: string): Set<string> {
  if (typeof rangeString !== 'string' || rangeString.trim().length === 0) {
    throw new RangeParseError('Notación de rango vacía');
  }
  const tokens = rangeString
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
  if (tokens.length === 0) {
    throw new RangeParseError('Notación de rango sin tokens');
  }
  const out = new Set<string>();
  for (const token of tokens) {
    if (token.includes(':')) {
      throw new RangeParseError(`expandRangeTokens no admite pesos ("${token}"): usá combosFromRangeString`);
    }
    expandToken(token, out);
  }
  return out;
}

export function expandRangeTokensToArray(rangeString: string): string[] {
  return [...expandRangeTokens(rangeString)];
}

/**
 * Parsea una notación de rango (con pesos opcionales ':0.5') usando el parser real de poker-rangeman.
 * Devuelve un Map con los 1326 combos canónicos ('AhKd', 'AcAs') y su peso (0 si no está en el rango).
 */
export function combosFromRangeString(rangeString: string): Map<string, number> {
  let weights: Float64Array;
  try {
    weights = rangeWeightsFromNotation(rangeString);
  } catch (err) {
    throw new RangeParseError(
      `No se pudo parsear el rango "${String(rangeString)}": ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  const hands = canonicalComboHands();
  const map = new Map<string, number>();
  for (let id = 0; id < hands.length; id++) {
    map.set(hands[id], weights[id]);
  }
  return map;
}

/** Los 1326 combos canónicos en el orden de combo id de poker-rangeman. */
export function allCombos(): readonly string[] {
  return canonicalComboHands();
}
