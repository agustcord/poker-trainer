// Máquina de sesión multi-mano de Kicker (portada de `App.jsx` L438–474 y L3080–3092):
// reparto determinista por semilla, dealer rotativo, stacks que arrastran, auto-recarga a 1000
// cuando un asiento queda por debajo de la ciega grande y estado serializable para reanudar.
//
// Semillas: sessionSeed (32 bits) → handSeed = fnv1a32(`${sessionSeed}:${handNumber}`) →
// deckRng / npcRng / eqSeed independientes (ver `seeds.ts`).

import { fnv1a32 } from '../engine/rng';
import type { SourceType } from '../engine/types';
import { applyAction, cloneGame, commitChips, totalCommitted } from './betting';
import { evaluateDecision, getAdvice } from './coach';
import { cardCode, freshDeck } from './deck';
import { fmt } from './format';
import { decideNpc } from './npc';
import { deckRngFor, handSeedFor, npcRngFor } from './seeds';
import {
  BB,
  HERO,
  SB,
  SEATS,
  START_STACK,
  type ActionType,
  type Card,
  type Decision,
  type GameState,
  type LeakKey,
  type PlayerAction,
  type Seat,
  type Street,
  type Verdict,
} from './types';

function popCard(deck: Card[]): Card {
  const card = deck.pop();
  if (!card) throw new Error('makeHand: mazo agotado');
  return card;
}

export interface MakeHandOptions {
  prev?: GameState | null;
  id: string;
  handNo: number;
  dealer: number;
  stacks?: readonly number[] | null;
  /** Semilla de la mano (handSeed, uint32). */
  seed: number;
}

/** Reparte una mano nueva con el mazo sembrado por `seed` y cobra las ciegas. */
export function makeHand(opts: MakeHandOptions): GameState {
  const { prev = null, id, handNo, dealer, stacks, seed } = opts;
  const deck = freshDeck(deckRngFor(seed));
  const players: Seat[] = SEATS.map((_, seat) => {
    let stack = stacks ? stacks[seat] : START_STACK;
    if (prev && stack < BB) stack = START_STACK;
    return {
      seat,
      stack,
      hole: [popCard(deck), popCard(deck)],
      folded: false,
      allIn: false,
      bet: 0,
      committed: 0,
      acted: false,
      lastAction: null,
    };
  });
  const g: GameState = {
    id,
    handNo,
    seed: seed >>> 0,
    dealer,
    sb: SB,
    bb: BB,
    deck,
    community: [],
    players,
    currentBet: 0,
    minRaise: BB,
    actor: null,
    street: 'preflop',
    phase: 'betting',
    result: null,
    log: [],
    npcCalls: 0,
  };
  const sbSeat = (dealer + 1) % 4;
  const bbSeat = (dealer + 2) % 4;
  const pSB = g.players[sbSeat];
  const pBB = g.players[bbSeat];
  const sbPaid = commitChips(pSB, SB);
  pSB.lastAction = { kind: 'post', label: `Ciega ${fmt(sbPaid)}` };
  const bbPaid = commitChips(pBB, BB);
  pBB.lastAction = { kind: 'post', label: `Ciega ${fmt(bbPaid)}` };
  g.currentBet = Math.max(bbPaid, bbPaid > 0 ? BB : 0);
  g.minRaise = BB;
  g.actor = (bbSeat + 1) % 4;
  return g;
}

/** Hash determinista de la mano (semilla + mazo + board + cartas privadas). */
export function handHash(g: GameState): string {
  const parts = [
    String(g.seed),
    String(g.handNo),
    String(g.dealer),
    g.deck.map(cardCode).join(','),
    g.community.map(cardCode).join(','),
    g.players.map((p) => p.hole.map(cardCode).join('')).join('|'),
  ];
  return fnv1a32(parts.join('|')).toString(16).padStart(8, '0');
}

export interface SessionStats {
  handsPlayed: number;
  good: number;
  adjust: number;
  error: number;
  stackStart: number;
}

export interface SessionState {
  sessionId: string;
  sessionSeed: number;
  handNumber: number;
  dealer: number;
  /** Stacks al inicio de la mano en curso (antes de cobrar ciegas). */
  stacks: number[];
  handId: string;
  game: GameState;
  decisions: Decision[];
  stats: SessionStats;
}

export interface CreateSessionOptions {
  /** Semilla de 32 bits; si se omite se genera con `crypto.getRandomValues`. */
  seed?: number;
  sessionId?: string;
  dealer?: number;
  handNumber?: number;
  stacks?: readonly number[];
}

/** Semilla de sesión de 32 bits con la fuente criptográfica del entorno (nunca azar global sin semilla). */
export function generateSessionSeed(): number {
  const c = globalThis.crypto;
  if (!c || typeof c.getRandomValues !== 'function') {
    throw new Error('generateSessionSeed: crypto.getRandomValues no está disponible');
  }
  const arr = new Uint32Array(1);
  c.getRandomValues(arr);
  return arr[0] >>> 0;
}

export function createSession(opts: CreateSessionOptions = {}): SessionState {
  const sessionSeed = (opts.seed ?? generateSessionSeed()) >>> 0;
  const sessionId = opts.sessionId ?? `s-${sessionSeed.toString(16).padStart(8, '0')}`;
  const handNumber = opts.handNumber ?? 1;
  const dealer = opts.dealer ?? 0;
  const stacks = opts.stacks ? [...opts.stacks] : SEATS.map(() => START_STACK);
  const handId = `h-${handNumber}`;
  const seed = handSeedFor(sessionSeed, handNumber);
  const game = makeHand({ id: handId, handNo: handNumber, dealer, stacks, seed });
  return {
    sessionId,
    sessionSeed,
    handNumber,
    dealer,
    stacks,
    handId,
    game,
    decisions: [],
    stats: {
      handsPlayed: 0,
      good: 0,
      adjust: 0,
      error: 0,
      stackStart: stacks[HERO] ?? START_STACK,
    },
  };
}

/** Acción del héroe: evalúa la decisión con el coach y aplica la acción si es legal. */
export function playHeroAction(session: SessionState, action: PlayerAction): SessionState {
  const g = session.game;
  if (g.phase !== 'betting' || g.actor !== HERO) return session;
  const p = g.players[HERO];
  const advice = getAdvice(g, HERO);
  const evaluation = evaluateDecision(g, action.type, action.amount ?? 0, advice);
  const nextGame = applyAction(g, HERO, action);
  if (nextGame === g) return session;
  const decision: Decision = {
    id: `${g.id}-d${session.decisions.length + 1}`,
    handId: g.id,
    handNo: g.handNo,
    street: g.street,
    heroCards: p.hole.map((c) => ({ r: c.r, s: c.s })),
    board: g.community.map((c) => ({ r: c.r, s: c.s })),
    potBefore: totalCommitted(g),
    potAfter: totalCommitted(nextGame),
    toCall: advice.toCall,
    toCallLabel: fmt(advice.toCall),
    equityPct: advice.equityPct,
    potOddsPct: advice.potOddsPct,
    verdict: evaluation.verdict,
    leak: evaluation.leak,
    title: evaluation.title,
    text: evaluation.text,
    takenShort: evaluation.takenShort,
    takenLabel: evaluation.takenLabel,
    coachLine: evaluation.coachLine,
    recommendedLabel: advice.label,
    seal: evaluation.seal,
    assumptionSeal: evaluation.assumptionSeal,
  };
  const completed = nextGame.phase === 'complete';
  const stats: SessionStats = {
    handsPlayed: session.stats.handsPlayed + (completed ? 1 : 0),
    good: session.stats.good + (evaluation.verdict === 'acierto' ? 1 : 0),
    adjust: session.stats.adjust + (evaluation.verdict === 'ajuste' ? 1 : 0),
    error: session.stats.error + (evaluation.verdict === 'error' ? 1 : 0),
    stackStart: session.stats.stackStart,
  };
  return {
    ...session,
    game: nextGame,
    decisions: [...session.decisions, decision],
    stats,
    stacks: completed ? nextGame.players.map((q) => q.stack) : session.stacks,
  };
}

/** Acción que tomaría el NPC del turno actual (determinista por `handSeed` + `npcCalls`). */
export function npcActionFor(g: GameState): PlayerAction {
  const seat = g.actor;
  if (seat === null || seat === HERO) {
    throw new Error('npcActionFor: no es el turno de un NPC');
  }
  const rng = npcRngFor(g.seed, g.npcCalls);
  return decideNpc(g, seat, rng);
}

/** Ejecuta una sola acción NPC (turno actual) consumiendo un valor del stream `npcRng`. */
export function stepNpc(session: SessionState): SessionState {
  const g = session.game;
  if (g.phase !== 'betting' || g.actor === null || g.actor === HERO) return session;
  const seat = g.actor;
  const action = npcActionFor(g);
  const nextGame = applyAction(g, seat, action);
  if (nextGame === g) {
    throw new Error(`stepNpc: acción NPC ilegal (${action.type}) del asiento ${seat}`);
  }
  nextGame.npcCalls = g.npcCalls + 1;
  const completed = nextGame.phase === 'complete';
  return {
    ...session,
    game: nextGame,
    stacks: completed ? nextGame.players.map((p) => p.stack) : session.stacks,
    stats: completed ? { ...session.stats, handsPlayed: session.stats.handsPlayed + 1 } : session.stats,
  };
}

/**
 * Corre los turnos NPC hasta que le toque al héroe o la mano cierre.
 * Cada decisión NPC consume exactamente un valor del stream `npcRng` (vía `npcCalls`).
 */
export function runNpcTurns(session: SessionState): SessionState {
  let current = session;
  let guard = 0;
  while (current.game.phase === 'betting' && current.game.actor !== null && current.game.actor !== HERO) {
    if (guard++ > 200) throw new Error('runNpcTurns: demasiadas acciones NPC consecutivas');
    current = stepNpc(current);
  }
  return current;
}

/** Cierra la mano actual y reparte la siguiente: dealer rota, stacks arrastran y recarga < BB. */
export function nextHand(session: SessionState): SessionState {
  if (session.game.phase !== 'complete') return session;
  const nextHandNumber = session.handNumber + 1;
  const dealer = (session.dealer + 1) % 4;
  const carried = session.game.players.map((p) => (p.stack < BB ? START_STACK : p.stack));
  const seed = handSeedFor(session.sessionSeed, nextHandNumber);
  const handId = `h-${nextHandNumber}`;
  const game = makeHand({
    prev: session.game,
    id: handId,
    handNo: nextHandNumber,
    dealer,
    stacks: carried,
    seed,
  });
  return {
    ...session,
    handNumber: nextHandNumber,
    dealer,
    handId,
    stacks: carried,
    game,
    decisions: [],
  };
}

/** Snapshot mínimo y serializable para reanudar la sesión desde `kv_meta`. */
export interface SessionSnapshot {
  sessionId: string;
  sessionSeed: number;
  handNumber: number;
  dealer: number;
  stacks: number[];
  handId: string;
}

export function sessionSnapshot(session: SessionState): SessionSnapshot {
  return {
    sessionId: session.sessionId,
    sessionSeed: session.sessionSeed,
    handNumber: session.handNumber,
    dealer: session.dealer,
    stacks: [...session.stacks],
    handId: session.handId,
  };
}

/** Reconstruye la sesión desde un snapshot: misma mano determinista (mismo seed → mismas cartas). */
export function resumeSession(snapshot: SessionSnapshot): SessionState {
  const seed = handSeedFor(snapshot.sessionSeed, snapshot.handNumber);
  const game = makeHand({
    id: snapshot.handId,
    handNo: snapshot.handNumber,
    dealer: snapshot.dealer,
    stacks: snapshot.stacks,
    seed,
  });
  return {
    sessionId: snapshot.sessionId,
    sessionSeed: snapshot.sessionSeed >>> 0,
    handNumber: snapshot.handNumber,
    dealer: snapshot.dealer,
    stacks: [...snapshot.stacks],
    handId: snapshot.handId,
    game,
    decisions: [],
    stats: {
      handsPlayed: 0,
      good: 0,
      adjust: 0,
      error: 0,
      stackStart: snapshot.stacks[HERO] ?? START_STACK,
    },
  };
}

export interface HandLogDecisionData {
  street: Street;
  verdict: Verdict;
  leak: LeakKey | null;
  takenShort: ActionType;
  takenLabel: string;
  recommendedLabel: string;
  equityPct: number;
  potOddsPct: number;
  title: string;
  text: string;
  seal: SourceType;
}

export interface HandLogData {
  handId: string;
  seed: number;
  handNumber: number;
  /** Códigos canónicos del motor (`'As'`, `'Td'`), compatibles con `cardSchema` de storage v2. */
  heroCards: string[];
  board: string[];
  result: 'win' | 'lose' | 'split';
  potDelta: number;
  stackAfter: number;
  decisions: HandLogDecisionData[];
}

export function handResultKind(g: GameState): 'win' | 'lose' | 'split' {
  if (!g.result || g.result.heroWon <= 0) return 'lose';
  return g.result.winnerSeats.length > 1 ? 'split' : 'win';
}

/** Registro de la mano cerrada para `hand_log` (null si la mano sigue en curso). */
export function handLogOf(session: SessionState): HandLogData | null {
  const g = session.game;
  if (g.phase !== 'complete' || !g.result) return null;
  const hero = g.players[HERO];
  return {
    handId: g.id,
    seed: g.seed,
    handNumber: g.handNo,
    heroCards: hero.hole.map(cardCode),
    board: g.community.map(cardCode),
    result: handResultKind(g),
    potDelta: g.result.heroNet,
    stackAfter: hero.stack,
    decisions: session.decisions.map((d) => ({
      street: d.street,
      verdict: d.verdict,
      leak: d.leak,
      takenShort: d.takenShort,
      takenLabel: d.takenLabel,
      recommendedLabel: d.recommendedLabel,
      equityPct: d.equityPct,
      potOddsPct: d.potOddsPct,
      title: d.title,
      text: d.text,
      seal: d.seal,
    })),
  };
}

export interface SessionLogData {
  sessionId: string;
  seed: number;
  handsPlayed: number;
  good: number;
  adjust: number;
  error: number;
  stackStart: number;
  stackEnd: number;
}

export function sessionLogOf(session: SessionState): SessionLogData {
  const hero = session.game.players[HERO];
  const stackEnd = session.game.phase === 'complete' ? hero.stack : (session.stacks[HERO] ?? hero.stack);
  return {
    sessionId: session.sessionId,
    seed: session.sessionSeed,
    handsPlayed: session.stats.handsPlayed,
    good: session.stats.good,
    adjust: session.stats.adjust,
    error: session.stats.error,
    stackStart: session.stats.stackStart,
    stackEnd,
  };
}

/** Hash de la traza de la sesión (mano + decisiones) para comparar corridas. */
export function sessionTraceHash(session: SessionState): string {
  const decisions = session.decisions
    .map((d) => `${d.street}:${d.takenShort}:${d.verdict}:${d.leak ?? '-'}:${d.equityPct}`)
    .join(',');
  return fnv1a32(`${session.sessionSeed}:${session.handNumber}:${handHash(session.game)}:${decisions}`)
    .toString(16)
    .padStart(8, '0');
}

/** Copia profunda del estado de juego (reexporta `cloneGame` para consumidores de sesión). */
export function cloneSessionGame(session: SessionState): GameState {
  return cloneGame(session.game);
}
