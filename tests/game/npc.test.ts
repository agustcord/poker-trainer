import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '../../src/engine/rng';
import { applyAction, cloneGame, legalActions } from '../../src/game/betting';
import {
  AI_PARAMS,
  NPCS,
  NPC_PROFILE_MAP,
  decideNpc,
  profileIdForSeat,
} from '../../src/game/npc';
import { npcRngFor } from '../../src/game/seeds';
import { createSession, makeHand, nextHand, playHeroAction, stepNpc } from '../../src/game/session';
import type { GameState, PlayerAction } from '../../src/game/types';

/** Verifica la legalidad de una acción contra el estado pre-acción; devuelve null si es legal. */
function illegalReason(g: GameState, seat: number, action: PlayerAction): string | null {
  const legal = legalActions(g, seat);
  if (!legal.canFold) return 'no es turno activo del asiento';
  const p = g.players[seat];
  if (action.type === 'fold') return legal.toCall > 0 ? null : 'fold con toCall = 0';
  if (action.type === 'check') return legal.toCall === 0 ? null : 'check con apuesta pendiente';
  if (action.type === 'call') return legal.toCall > 0 ? null : 'call sin apuesta pendiente';
  const amount = Number(action.amount);
  if (!Number.isFinite(amount)) return 'raise sin monto finito';
  if (amount > p.bet + p.stack) return `monto ${amount} supera stack disponible (${p.bet + p.stack})`;
  if (amount <= g.currentBet) return `raise ${amount} no supera currentBet ${g.currentBet}`;
  if (amount < legal.minRaiseTo && amount !== legal.maxRaiseTo) {
    return `raise ${amount} menor que minRaiseTo ${legal.minRaiseTo}`;
  }
  return null;
}

describe('npc — perfiles mapeados, determinismo, legalidad y sesgo de estilo', () => {
  it('conserva Nora/Viktor/Máximo y mapea tight→nit, loose→calling_station, aggro→base', () => {
    expect(NPCS.map((n) => [n.name, n.style, n.profile])).toEqual([
      ['Nora', 'tight', 'nit'],
      ['Viktor', 'aggro', 'base'],
      ['Máximo', 'loose', 'calling_station'],
    ]);
    expect(NPC_PROFILE_MAP).toEqual({ tight: 'nit', loose: 'calling_station', aggro: 'base' });
    expect(profileIdForSeat(0)).toBe('base');
    expect(profileIdForSeat(1)).toBe('nit');
    expect(profileIdForSeat(2)).toBe('base');
    expect(profileIdForSeat(3)).toBe('calling_station');
    expect(AI_PARAMS.aggro.aggro).toBeGreaterThan(AI_PARAMS.tight.aggro);
    expect(AI_PARAMS.loose.looseness).toBeGreaterThan(AI_PARAMS.tight.looseness);
  });

  it('decideNpc es determinista por (handSeed, npcCalls) y no muta el estado de juego', () => {
    const base = createSession({ seed: 20261225 }).game;
    for (const callIndex of [0, 1, 2, 7]) {
      const g = cloneGame(base);
      g.actor = 1 + (callIndex % 3);
      g.npcCalls = callIndex;
      const before = JSON.stringify(g);
      const a1 = decideNpc(g, g.actor, npcRngFor(g.seed, g.npcCalls));
      const a2 = decideNpc(cloneGame(g), g.actor, npcRngFor(g.seed, g.npcCalls));
      expect(a1).toEqual(a2);
      expect(illegalReason(g, g.actor, a1)).toBeNull();
      expect(JSON.stringify(g)).toBe(before);
    }
  });

  it(
    '100% acciones NPC legales y traza NPC determinista por semilla en 40 manos completas',
    { timeout: 60_000 },
    () => {
      const runAll = () => {
        let s = createSession({ seed: 314159 });
        const traces: string[] = [];
        const merged: Record<number, Record<PlayerAction['type'], number>> = {
          1: { fold: 0, check: 0, call: 0, raise: 0 },
          2: { fold: 0, check: 0, call: 0, raise: 0 },
          3: { fold: 0, check: 0, call: 0, raise: 0 },
        };
        for (let h = 0; h < 40; h++) {
          while (s.game.phase === 'betting') {
            const g = s.game;
            const seat = g.actor as number;
            if (seat === 0) {
              const legal = legalActions(g, 0);
              const action: PlayerAction =
                legal.toCall > 0
                  ? s.handNumber % 3 === 0
                    ? { type: 'call' }
                    : { type: 'fold' }
                  : { type: 'check' };
              s = playHeroAction(s, action);
            } else {
              const action = decideNpc(g, seat, npcRngFor(g.seed, g.npcCalls));
              const why = illegalReason(g, seat, action);
              expect(why, `mano ${s.handNumber} asiento ${seat}: ${why}`).toBeNull();
              traces.push(`${s.handNumber}:${seat}:${action.type}:${action.amount ?? 0}`);
              merged[seat][action.type] += 1;
              s = stepNpc(s);
              expect(s.game.npcCalls).toBe(g.npcCalls + 1);
            }
            for (const p of s.game.players) expect(p.stack).toBeGreaterThanOrEqual(0);
          }
          s = nextHand(s);
        }
        return { traces, merged };
      };

      const a = runAll();
      const b = runAll();
      expect(a.traces.length).toBeGreaterThan(200);
      expect(a.traces).toEqual(b.traces);
      expect(a.merged).toEqual(b.merged);
    },
  );

  it(
    'los 3 estilos muestran sesgo esperado sobre un pool común de >1000 situaciones realistas',
    { timeout: 60_000 },
    () => {
      const random = createMulberry32(777123);
      const pool: GameState[] = [];
      let h = 0;
      while (pool.length < 1100) {
        h += 1;
        let g = makeHand({ id: `pool-${h}`, handNo: h, dealer: h % 4, seed: 50_000 + h });
        for (let step = 0; step < 24 && g.phase === 'betting' && pool.length < 1200; step++) {
          pool.push(cloneGame(g));
          const seat = g.actor as number;
          const leg = legalActions(g, seat);
          const options: PlayerAction[] = [];
          if (leg.toCall === 0) options.push({ type: 'check' });
          else options.push({ type: 'fold' }, { type: 'call' });
          if (leg.canRaise) {
            options.push({ type: 'raise', amount: leg.minRaiseTo });
            options.push({ type: 'raise', amount: leg.minRaiseTo + 40 });
          }
          const pick = options[Math.floor(random() * options.length)];
          const ng = applyAction(g, seat, pick);
          if (ng === g) break;
          g = ng;
        }
      }
      expect(pool.length).toBeGreaterThanOrEqual(1100);

      const seats: Record<'tight' | 'aggro' | 'loose', number> = { tight: 1, aggro: 2, loose: 3 };
      const rates: Record<string, Record<PlayerAction['type'], number>> = {};
      for (const style of ['tight', 'aggro', 'loose'] as const) {
        const seat = seats[style];
        const counts = { fold: 0, check: 0, call: 0, raise: 0 };
        pool.forEach((st, idx) => {
          const g = cloneGame(st);
          g.actor = seat;
          g.players[seat].folded = false;
          g.players[seat].allIn = false;
          const a = decideNpc(g, seat, createMulberry32(idx * 7919 + 17));
          expect(illegalReason(g, seat, a)).toBeNull();
          counts[a.type] += 1;
        });
        const n = pool.length;
        rates[style] = {
          fold: counts.fold / n,
          check: counts.check / n,
          call: counts.call / n,
          raise: counts.raise / n,
        };
      }

      // Máximo (loose) paga mucho más y se retira mucho menos que Nora (tight) y Viktor (aggro).
      expect(rates.loose.fold).toBeLessThan(rates.tight.fold * 0.5);
      expect(rates.loose.fold).toBeLessThan(rates.aggro.fold * 0.6);
      expect(rates.loose.call).toBeGreaterThan(rates.tight.call + 0.1);
      expect(rates.loose.call).toBeGreaterThan(rates.aggro.call + 0.08);
      // Nora (tight) es la que más se retira; Viktor (aggro) se retira menos que Nora y sube más que Nora.
      expect(rates.tight.fold).toBeGreaterThan(rates.aggro.fold);
      expect(rates.aggro.fold).toBeGreaterThan(rates.loose.fold);
      expect(rates.aggro.raise).toBeGreaterThan(rates.tight.raise);
    },
  );
});
