// Tipos y constantes de la mesa de juego (portados de Kicker `App.jsx` L21–44, L210–255).
// Los valores de ciegas y stack son los reales de Kicker: SB = 10, BB = 20, START_STACK = 1000.
// Los asientos son 0 = héroe (Tú), 1 = Nora, 2 = Viktor, 3 = Máximo.

import type { SourceType } from '../engine/types';

export type Suit = 's' | 'h' | 'd' | 'c';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  r: number;
  s: Suit;
}

export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export type ActionType = 'fold' | 'check' | 'call' | 'raise';
export type Verdict = 'acierto' | 'ajuste' | 'error';
export type LeakKey = 'Pot odds' | 'Valor perdido' | 'Fold de más' | 'Farol sin plan';
export type NpcStyle = 'tight' | 'aggro' | 'loose';

export interface PlayerAction {
  type: ActionType;
  /** Solo en `raise`: cantidad total a la que se sube (se acota a [minRaise, stack]). */
  amount?: number;
}

export interface LastAction {
  kind: string;
  label: string;
}

export interface Seat {
  seat: number;
  stack: number;
  hole: Card[];
  folded: boolean;
  allIn: boolean;
  bet: number;
  committed: number;
  acted: boolean;
  lastAction: LastAction | null;
}

export interface ShowdownEntry {
  seat: number;
  name: string;
  hole: Card[];
  handName: string;
  won: number;
}

export interface WinnerEntry {
  seat: number;
  amount: number;
  name: string;
  handName: string;
  hole: Card[] | null;
}

export interface HandResult {
  reason: 'fold' | 'showdown';
  totalPot: number;
  winnerSeats: number[];
  heroNet: number;
  heroWon: number;
  heroHandName: string | null;
  winners: WinnerEntry[];
  showdown: ShowdownEntry[];
  headline: string;
  subline: string;
}

export interface LogEntry {
  seat: number;
  text: string;
}

export interface GameState {
  id: string;
  handNo: number;
  /** Semilla de 32 bits de esta mano (`handSeed`), derivada de la sesión y el número de mano. */
  seed: number;
  dealer: number;
  sb: number;
  bb: number;
  deck: Card[];
  community: Card[];
  players: Seat[];
  currentBet: number;
  minRaise: number;
  actor: number | null;
  street: Street;
  phase: 'betting' | 'complete';
  result: HandResult | null;
  log: LogEntry[];
  /** Cantidad de decisiones NPC ya tomadas en esta mano (para derivar el stream NPC puro). */
  npcCalls: number;
}

/** Decisión del héroe evaluada por el coach (veredicto por decisión, nunca por resultado). */
export interface Decision {
  id: string;
  handId: string;
  handNo: number;
  street: Street;
  heroCards: Card[];
  board: Card[];
  potBefore: number;
  potAfter: number;
  toCall: number;
  toCallLabel: string;
  equityPct: number;
  potOddsPct: number;
  verdict: Verdict;
  leak: LeakKey | null;
  title: string;
  text: string;
  takenShort: ActionType;
  takenLabel: string;
  coachLine: string;
  recommendedLabel: string;
  seal: SourceType;
  assumptionSeal: SourceType;
}

export interface SeatMeta {
  seat: number;
  name: string;
  npc: boolean;
  style: string;
  short: string;
  color: string;
  ai: NpcStyle | null;
}

export const HERO = 0;
export const SB = 10;
export const BB = 20;
export const START_STACK = 1000;
export const SEAT_COUNT = 4;

export const SEATS: readonly SeatMeta[] = Object.freeze([
  { seat: 0, name: 'Tú', npc: false, style: 'En aprendizaje', short: 'Tú', color: '#f2b35c', ai: null },
  { seat: 1, name: 'Nora', npc: true, style: 'Roca paciente', short: 'N', color: '#79b9a5', ai: 'tight' },
  { seat: 2, name: 'Viktor', npc: true, style: 'Agresor', short: 'V', color: '#e0896b', ai: 'aggro' },
  { seat: 3, name: 'Máximo', npc: true, style: 'Paga mucho', short: 'M', color: '#a498e0', ai: 'loose' },
]);
