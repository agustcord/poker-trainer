// NPC heurísticos de Kicker (Nora tight, Viktor aggro, Máximo loose): conservan nombres, estilos y
// parámetros de `App.jsx` L33–44 y L707–742, pero la decisión es determinista y legal: recibe el
// `rng` del stream NPC y estima equidad con `estimateEquityTable` (cero azar global sin semilla).

import type { Rng } from '../engine/rng';
import type { ProfileId } from '../engine/types';
import { totalCommitted } from './betting';
import { estimateEquityTable } from './equityTable';
import { eqSeedFor } from './seeds';
import { BB, SEATS, type GameState, type NpcStyle, type PlayerAction } from './types';

export interface NpcParams {
  looseness: number;
  aggro: number;
  bluff: number;
  callBias: number;
}

export const AI_PARAMS: Record<NpcStyle, NpcParams> = {
  tight: { looseness: 0.26, aggro: 0.36, bluff: 0.04, callBias: -0.03 },
  aggro: { looseness: 0.48, aggro: 0.74, bluff: 0.14, callBias: 0.0 },
  loose: { looseness: 0.76, aggro: 0.3, bluff: 0.05, callBias: 0.09 },
};

/** Mapeo a `ProfileId` de `R` (para fugas/habilidad por perfil y spots de Desafíos). */
export const NPC_PROFILE_MAP: Record<NpcStyle, ProfileId> = {
  tight: 'nit',
  loose: 'calling_station',
  aggro: 'base',
};

/** Iteraciones de equidad para NPC (valor de Kicker: 130). */
export const NPC_EQUITY_ITERATIONS = 130;

export interface NpcDefinition {
  seat: number;
  name: string;
  style: NpcStyle;
  profile: ProfileId;
}

export const NPCS: readonly NpcDefinition[] = Object.freeze(
  SEATS.filter((s) => s.npc && s.ai !== null).map((s) => {
    const style = s.ai as NpcStyle;
    return { seat: s.seat, name: s.name, style, profile: NPC_PROFILE_MAP[style] };
  }),
);

export function styleForSeat(seat: number): NpcStyle | null {
  return SEATS[seat]?.ai ?? null;
}

/** Perfil de `R` del asiento: héroe → base; NPC → mapeo por estilo. */
export function profileIdForSeat(seat: number): ProfileId {
  const style = styleForSeat(seat);
  return style === null ? 'base' : NPC_PROFILE_MAP[style];
}

export interface DecideNpcOptions {
  iterations?: number;
}

/**
 * Decide la acción del NPC del asiento `seat`. Determinista dado `rng` + estado + semilla de mano;
 * siempre legal: nunca sube más allá de su stack, ni por debajo de la subida mínima (salvo all-in),
 * y no pasa si hay una apuesta que igualar.
 */
export function decideNpc(g: GameState, seat: number, rng: Rng, options: DecideNpcOptions = {}): PlayerAction {
  const p = g.players[seat];
  const meta = SEATS[seat];
  const style: NpcStyle = meta?.ai ?? 'tight';
  const ai = AI_PARAMS[style];
  const opp = Math.max(1, g.players.filter((q) => q.seat !== seat && !q.folded).length);
  const toCall = Math.max(0, g.currentBet - p.bet);
  const pot = totalCommitted(g);
  const equity = estimateEquityTable({
    hole: p.hole,
    board: g.community,
    numOpp: opp,
    iterations: options.iterations ?? NPC_EQUITY_ITERATIONS,
    seed: eqSeedFor(g.seed, g.street, seat),
  });
  const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;
  const maxTo = p.bet + p.stack;
  const canRaise = maxTo > g.currentBet;
  const rnd = rng();
  const roll = (n: number): number => Math.round(n / 5) * 5;
  const minFull = Math.min(maxTo, g.currentBet + g.minRaise);

  if (toCall === 0) {
    const betThreshold =
      (opp === 1 ? 0.56 : opp === 2 ? 0.43 : 0.36) - ai.aggro * 0.08 + (g.street === 'preflop' ? 0.06 : 0);
    const wantsBluff = g.street !== 'preflop' && rnd < ai.bluff && opp <= 2 && equity > 0.18;
    if (canRaise && (equity >= betThreshold || wantsBluff)) {
      const frac = g.street === 'river' ? 0.62 : g.street === 'preflop' ? 0.9 : 0.52;
      const base = g.street === 'preflop' ? Math.max(pot, BB * 2) : Math.max(pot, BB);
      const target = Math.min(maxTo, Math.max(minFull, g.currentBet + Math.max(g.minRaise, roll(base * frac))));
      return { type: 'raise', amount: Math.max(target, g.currentBet + 5 <= maxTo ? g.currentBet + 5 : maxTo) };
    }
    return { type: 'check' };
  }
  const callThreshold =
    potOdds - ai.callBias - ai.looseness * 0.05 + (g.street === 'preflop' && toCall <= BB ? -0.05 : 0);
  const raiseThreshold =
    (opp === 1 ? 0.64 : opp === 2 ? 0.52 : 0.45) - ai.aggro * 0.07 + (g.street === 'preflop' ? 0.05 : 0);
  if (canRaise && p.stack > toCall && equity >= raiseThreshold && rnd < 0.5 + ai.aggro * 0.4) {
    const frac = g.street === 'river' ? 0.65 : g.street === 'preflop' ? 0.8 : 0.6;
    const target = Math.min(
      maxTo,
      Math.max(minFull, g.currentBet + Math.max(g.minRaise, roll((pot + toCall) * frac))),
    );
    return { type: 'raise', amount: Math.max(target, g.currentBet + 5 <= maxTo ? g.currentBet + 5 : maxTo) };
  }
  if (equity >= callThreshold || (toCall <= BB && rnd < ai.looseness * 0.65)) return { type: 'call' };
  return { type: 'fold' };
}
