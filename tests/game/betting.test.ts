import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '../../src/engine/rng';
import {
  applyAction,
  buildSidePots,
  finishShowdown,
  legalActions,
  totalCommitted,
} from '../../src/game/betting';
import { createSession, makeHand, nextHand, playHeroAction, stepNpc } from '../../src/game/session';
import { BB, START_STACK, type GameState, type PlayerAction, type Seat } from '../../src/game/types';
import { cards } from './helpers';

function sumStacks(players: readonly Seat[]): number {
  return players.reduce((s, p) => s + p.stack, 0);
}

function sumChips(g: GameState): number {
  return sumStacks(g.players) + totalCommitted(g);
}

describe('betting — side pots exactos, conservación, minRaise y auto-recarga', () => {
  it('buildSidePots suma exactamente Σ aportes y excluye a los jugadores retirados de elegibles', () => {
    const g = makeHand({ id: 'sp-1', handNo: 1, dealer: 0, seed: 1234 });
    const committedBySeat = [150, 100, 300, 300];
    g.players.forEach((p, i) => {
      p.committed = committedBySeat[i];
      p.bet = committedBySeat[i];
      p.folded = i === 0; // A0 retirado con 150 aportados
    });
    const pots = buildSidePots(g.players);
    expect(totalCommitted(g)).toBe(850);
    expect(pots.reduce((s, p) => s + p.amount, 0)).toBe(850);
    for (const pot of pots) {
      expect(pot.eligible).not.toContain(0);
      expect(pot.amount).toBeGreaterThan(0);
    }
    // Pozos explícitos del caso:
    // level 100: A 100 + B 100 + C 100 + D 100 = 400 (elegibles B, C, D; A retirado)
    // level 150: A 50 + B 0 + C 50 + D 50 = 150 (elegibles C, D porque committed>=150)
    // level 300: A 0 + B 0 + C 150 + D 150 = 300 (elegibles C, D)
    expect(pots).toEqual([
      { amount: 400, eligible: [1, 2, 3] },
      { amount: 150, eligible: [2, 3] },
      { amount: 300, eligible: [2, 3] },
    ]);
  });

  it('finishShowdown reparte main pot y side pot a los ganadores que corresponden y conserva fichas', () => {
    const g = makeHand({ id: 'sh-1', handNo: 1, dealer: 0, seed: 4321 });
    g.community = cards('2c', '7d', '9h', 'Jc', '4s');
    const setup = [
      { committed: 50, folded: true, hole: cards('3d', '8c'), stack: 950 }, // pierde 50 aportados
      { committed: 100, folded: false, hole: cards('As', 'Ah'), stack: 900 }, // gana main 350
      { committed: 300, folded: false, hole: cards('Kh', 'Kd'), stack: 700 }, // gana side 400
      { committed: 300, folded: false, hole: cards('Qd', 'Qh'), stack: 700 }, // no cobra
    ];
    setup.forEach((s, i) => {
      Object.assign(g.players[i], s);
      g.players[i].bet = s.committed;
      g.players[i].allIn = false;
    });
    g.currentBet = 300;
    g.street = 'river';
    const beforeTotal = sumStacks(g.players) + totalCommitted(g);
    expect(beforeTotal).toBe(4000);

    const finished = finishShowdown(g);
    expect(finished.phase).toBe('complete');
    expect(finished.result?.totalPot).toBe(750);
    expect(finished.players[1].stack).toBe(1250);
    expect(finished.players[2].stack).toBe(1100);
    expect(finished.players[0].stack).toBe(950);
    expect(finished.players[3].stack).toBe(700);
    expect(sumStacks(finished.players)).toBe(beforeTotal);
    expect(finished.result?.winners.reduce((s, w) => s + w.amount, 0)).toBe(750);
  });

  it('empate triple con pozo impar reparte el resto sin perder ni crear fichas', () => {
    const g = makeHand({ id: 'sh-tie', handNo: 1, dealer: 2, seed: 555 });
    g.community = cards('2c', '3d', '4h', '5s', '6c');
    const committedBySeat = [33, 33, 34, 0];
    const holes = [cards('9h', 'Td'), cards('Jh', 'Qd'), cards('Kh', '8d'), cards('2d', '7c')];
    g.players.forEach((p, i) => {
      p.committed = committedBySeat[i];
      p.bet = committedBySeat[i];
      p.hole = holes[i];
      p.folded = i === 3;
      p.stack = 1000 - committedBySeat[i];
    });
    const beforeTotal = sumStacks(g.players) + totalCommitted(g);
    const finished = finishShowdown(g);
    expect(finished.result?.winnerSeats.slice().sort()).toEqual([0, 1, 2]);
    expect(finished.result?.winners.reduce((s, w) => s + w.amount, 0)).toBe(100);
    expect(finished.result?.winners.map((w) => w.amount).sort()).toEqual([33, 33, 34]);
    expect(sumStacks(finished.players)).toBe(beforeTotal);
  });

  it('applyAction respeta minRaise (sube al mínimo legal o all-in acotado) y rechaza acciones ilegales sin mutar', () => {
    const g = makeHand({ id: 'mr-1', handNo: 1, dealer: 0, seed: 999 });
    // dealer 0 → SB=1, BB=2, primer actor preflop = asiento 3
    expect(g.actor).toBe(3);
    expect(g.currentBet).toBe(BB);
    const minLegal = legalActions(g, 3);
    expect(minLegal.minRaiseTo).toBe(40);

    // Raise por debajo de la subida mínima se eleva a minRaiseTo (40).
    const raised = applyAction(g, 3, { type: 'raise', amount: 25 });
    expect(raised).not.toBe(g);
    expect(raised.players[3].bet).toBe(40);
    expect(raised.currentBet).toBe(40);
    expect(raised.minRaise).toBe(20);
    expect(raised.players[3].stack).toBe(960);

    // Raise mayor que el stack se acota al all-in (nunca stack negativo).
    const allIn = applyAction(g, 3, { type: 'raise', amount: 99_999 });
    expect(allIn.players[3].stack).toBe(0);
    expect(allIn.players[3].allIn).toBe(true);
    expect(allIn.players[3].bet).toBe(1000);
    expect(allIn.currentBet).toBe(1000);

    // check con apuesta pendiente y acción fuera de turno se rechazan devolviendo el mismo estado.
    expect(applyAction(g, 3, { type: 'check' })).toBe(g);
    expect(applyAction(g, 0, { type: 'fold' })).toBe(g);
    expect(sumChips(g)).toBe(4000);
  });

  it('simulación de 50 manos con subidas/all-ins variados conserva pozo = Σ aportes y stacks ≥ 0', { timeout: 30_000 }, () => {
    const rng = createMulberry32(20261225);
    for (let handNo = 1; handNo <= 50; handNo++) {
      let g = makeHand({ id: `sim-${handNo}`, handNo, dealer: (handNo - 1) % 4, seed: 77_000 + handNo });
      const totalAtStart = sumStacks(g.players) + totalCommitted(g);
      expect(totalAtStart).toBe(4000);
      let guard = 0;
      while (g.phase === 'betting' && guard++ < 200) {
        const seat = g.actor as number;
        const leg = legalActions(g, seat);
        const opts: PlayerAction[] = [];
        if (leg.toCall === 0) opts.push({ type: 'check' });
        else opts.push({ type: 'fold' }, { type: 'call' });
        if (leg.canRaise) {
          opts.push({ type: 'raise', amount: leg.minRaiseTo });
          opts.push({ type: 'raise', amount: Math.min(leg.maxRaiseTo, leg.minRaiseTo + 200) });
          opts.push({ type: 'raise', amount: leg.maxRaiseTo });
        }
        const action = opts[Math.floor(rng() * opts.length)];
        const next = applyAction(g, seat, action);
        expect(next, `acción ${action.type} ${action.amount ?? ''} debía ser aceptada`).not.toBe(g);
        g = next;
        expect(totalCommitted(g) >= 0).toBe(true);
        if (g.phase === 'betting') {
          expect(sumChips(g), 'fichas durante la mano').toBe(totalAtStart);
        } else {
          expect(sumStacks(g.players), 'fichas al cierre de la mano').toBe(totalAtStart);
        }
        for (const p of g.players) {
          expect(p.stack).toBeGreaterThanOrEqual(0);
          expect(p.bet).toBeGreaterThanOrEqual(0);
        }
      }
      expect(g.phase).toBe('complete');
    }
  });

  it('auto-recarga a START_STACK (1000) cuando un asiento queda por debajo de la ciega grande (BB=20)', () => {
    expect(BB).toBe(20);
    expect(START_STACK).toBe(1000);
    const prev = makeHand({ id: 'prev', handNo: 1, dealer: 0, seed: 10 });
    // stacks de entrada: seat0=15 (<BB → 1000), seat1=20 (==BB, no recarga), seat2=19 (<BB → 1000), seat3=640
    const h2 = makeHand({
      prev,
      id: 'next',
      handNo: 2,
      dealer: 0,
      seed: 11,
      stacks: [15, 20, 19, 640],
    });
    // dealer 0 → seat1 pone SB=10, seat2 pone BB=20. Los demás no ponen ciega.
    expect(h2.players[0].stack + h2.players[0].committed).toBe(1000);
    expect(h2.players[1].stack + h2.players[1].committed).toBe(20);
    expect(h2.players[2].stack + h2.players[2].committed).toBe(1000);
    expect(h2.players[3].stack + h2.players[3].committed).toBe(640);

    // Vía máquina de sesión `nextHand` tras una mano completa:
    let s = createSession({ seed: 4242 });
    while (s.game.phase === 'betting') {
      if (s.game.actor === 0) s = playHeroAction(s, { type: legalActions(s.game, 0).toCall > 0 ? 'fold' : 'check' });
      else s = stepNpc(s);
    }
    const forced = {
      ...s,
      game: {
        ...s.game,
        players: s.game.players.map((p, i) => (i === 0 ? { ...p, stack: 10 } : p)),
      },
    };
    const n = nextHand(forced);
    expect(n.handNumber).toBe(s.handNumber + 1);
    const hero = n.game.players[0];
    expect(hero.stack + hero.committed).toBe(1000);
  });
});
