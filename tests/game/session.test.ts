import { describe, expect, it } from 'vitest';
import { legalActions } from '../../src/game/betting';
import { estimateEquityTable } from '../../src/game/equityTable';
import {
  createSession,
  handHash,
  handLogOf,
  nextHand,
  playHeroAction,
  resumeSession,
  sessionLogOf,
  sessionSnapshot,
  sessionTraceHash,
  stepNpc,
  type SessionState,
} from '../../src/game/session';
import { BB, START_STACK, type PlayerAction } from '../../src/game/types';
import {
  loadKickerSession,
  saveKickerSession,
} from '../../src/storage/kickerSession';
import { createMemoryStorage } from '../../src/storage/memoryAdapter';

/** Política fija del héroe (no usa equidad): alterna opciones legales de forma determinista. */
function fixedHeroAction(s: SessionState): PlayerAction {
  const legal = legalActions(s.game, 0);
  const step = (s.handNumber + s.decisions.length) % 4;
  if (legal.toCall === 0) {
    if (step === 3 && legal.canRaise) return { type: 'raise', amount: legal.minRaiseTo };
    return { type: 'check' };
  }
  if (step === 0 && legal.canRaise) return { type: 'raise', amount: legal.minRaiseTo };
  if (step === 1) return { type: 'call' };
  return { type: 'fold' };
}

function playFixedHand(s: SessionState, perturbEquity: boolean): { next: SessionState; npcTrace: string[] } {
  const npcTrace: string[] = [];
  let current = s;
  const startTotal = current.game.players.reduce((acc, p) => acc + p.stack + p.committed, 0);
  let guard = 0;
  while (current.game.phase === 'betting' && guard++ < 200) {
    if (perturbEquity) {
      // Cálculos de equidad extra con semillas y tamaños arbitrarios: no deben tocar mazo ni stream NPC.
      estimateEquityTable({
        hole: current.game.players[0].hole,
        board: current.game.community,
        numOpp: 3,
        iterations: 37,
        seed: current.handNumber * 31_337 + guard,
      });
    }
    const actor = current.game.actor;
    if (actor === null) throw new Error('fase betting sin actor');
    if (actor === 0) {
      const action = fixedHeroAction(current);
      const next = playHeroAction(current, action);
      expect(next).not.toBe(current);
      current = next;
    } else {
      const next = stepNpc(current);
      expect(next).not.toBe(current);
      npcTrace.push(`${actor}:${next.game.players[actor].lastAction?.label ?? ''}`);
      current = next;
    }
    if (current.game.phase === 'betting') {
      // Invariante intra-mano: Σ(stack + committed) se mantiene en el valor inicial de la mano.
      const sumNow = current.game.players.reduce((acc, p) => acc + p.stack + p.committed, 0);
      expect(sumNow).toBe(startTotal);
    }
    for (const p of current.game.players) expect(p.stack).toBeGreaterThanOrEqual(0);
  }
  expect(current.game.phase).toBe('complete');
  return { next: current, npcTrace };
}

describe('session — traza reproducible, 20 semillas, streams separados y persistencia', () => {
  it('misma semilla de sesión → misma traza en 2 corridas; handNumber avanza y dealer rota', () => {
    const run = () => {
      let s = createSession({ seed: 13579, sessionId: 'fixed' });
      const handHashes: string[] = [];
      const traces: string[] = [];
      for (let h = 0; h < 6; h++) {
        handHashes.push(handHash(s.game));
        const r = playFixedHand(s, false);
        s = r.next;
        traces.push(...r.npcTrace);
        expect(s.handNumber).toBe(h + 1);
        if (h < 5) {
          const prevDealer = s.dealer;
          s = nextHand(s);
          expect(s.handNumber).toBe(h + 2);
          expect(s.dealer).toBe((prevDealer + 1) % 4);
        }
      }
      return { handHashes, traces, finalHash: sessionTraceHash(s) };
    };
    const a = run();
    const b = run();
    expect(a).toEqual(b);
    expect(new Set(a.handHashes).size).toBe(6);

    let other = createSession({ seed: 13580, sessionId: 'fixed' });
    for (let h = 0; h < 6; h++) other = nextHand(playFixedHand(other, false).next);
    expect(sessionTraceHash(other)).not.toBe(a.finalHash);
  });

  it('20 semillas × 6 manos: conservación exacta de fichas por mano, stacks ≥ 0 y recarga correcta entre manos', { timeout: 60_000 }, () => {
    for (let i = 0; i < 20; i++) {
      const seed = 100_000 + i * 977;
      let s = createSession({ seed });
      for (let h = 0; h < 6; h++) {
        // En el inicio de cada mano, cada asiento tiene stack + committed consistente con stacks previos (con recarga si < BB).
        const startTotal = s.game.players.reduce((acc, p) => acc + p.stack + p.committed, 0);
        let guard = 0;
        while (s.game.phase === 'betting' && guard++ < 200) {
          s = s.game.actor === 0 ? playHeroAction(s, fixedHeroAction(s)) : stepNpc(s);
          for (const p of s.game.players) expect(p.stack).toBeGreaterThanOrEqual(0);
          if (s.game.phase === 'betting') {
            const nowTotal = s.game.players.reduce((acc, p) => acc + p.stack + p.committed, 0);
            expect(nowTotal).toBe(startTotal);
          }
        }
        expect(s.game.phase).toBe('complete');
        const endTotal = s.game.players.reduce((acc, p) => acc + p.stack, 0);
        expect(endTotal).toBe(startTotal);
        const log = handLogOf(s);
        expect(log).not.toBeNull();
        expect(log?.stackAfter).toBe(s.game.players[0].stack);
        const sLog = sessionLogOf(s);
        expect(sLog.handsPlayed).toBe(h + 1);

        if (h < 5) {
          const prevStacks = s.game.players.map((p) => p.stack);
          s = nextHand(s);
          expect(s.handNumber).toBe(h + 2);
          s.game.players.forEach((p, seat) => {
            const base = prevStacks[seat] < BB ? START_STACK : prevStacks[seat];
            expect(p.stack + p.committed).toBe(base);
          });
        }
      }
    }
  });

  it('streams independientes: calcular equidad extra no altera mazo, decisiones NPC ni traza', { timeout: 30_000 }, () => {
    const run = (perturb: boolean) => {
      let s = createSession({ seed: 777_777 });
      const hashes: string[] = [];
      let npcAll: string[] = [];
      for (let h = 0; h < 5; h++) {
        hashes.push(handHash(s.game));
        const r = playFixedHand(s, perturb);
        s = r.next;
        npcAll = [...npcAll, ...r.npcTrace];
        if (h < 4) s = nextHand(s);
      }
      return { hashes, npcAll, trace: sessionTraceHash(s), finalDeck: s.game.deck };
    };
    const clean = run(false);
    const perturbed = run(true);
    expect(perturbed.hashes).toEqual(clean.hashes);
    expect(perturbed.npcAll).toEqual(clean.npcAll);
    expect(perturbed.trace).toBe(clean.trace);
    expect(perturbed.finalDeck).toEqual(clean.finalDeck);
  });

  it('SessionState es serializable en JSON y la sesión en curso persiste y se reanuda idéntica', async () => {
    let s = createSession({ seed: 555_444, sessionId: 'persist-1' });
    // Avanzar dentro de la mano en curso (no cerrada) hasta que haya al menos 1 decisión del héroe o calle postflop.
    let guard = 0;
    while (s.game.phase === 'betting' && s.game.street === 'preflop' && guard++ < 30) {
      if (s.game.actor === 0) s = playHeroAction(s, { type: legalActions(s.game, 0).toCall > 0 ? 'fold' : 'check' });
      else s = stepNpc(s);
      if (s.game.phase !== 'betting') break;
    }
    // Aseguramos una mano en curso con apuestas ya hechas: si cerró en preflop por fold, abrimos la siguiente.
    if (s.game.phase !== 'betting') {
      s = nextHand(s);
      s = stepNpc(s);
    }

    const json = JSON.stringify(s);
    expect(JSON.parse(json)).toEqual(s);

    const snapshot = sessionSnapshot(s);
    const storage = createMemoryStorage();
    await saveKickerSession(storage, snapshot);

    // Simula recarga de la app: nueva lectura desde kv_meta y reconstrucción por seed.
    const loaded = await loadKickerSession(storage);
    expect(loaded).toEqual(snapshot);
    expect(loaded).not.toBe(snapshot);

    const resumed = resumeSession(loaded as NonNullable<typeof loaded>);
    expect(resumed.sessionId).toBe(s.sessionId);
    expect(resumed.sessionSeed).toBe(s.sessionSeed);
    expect(resumed.handNumber).toBe(s.handNumber);
    expect(resumed.dealer).toBe(s.dealer);
    expect(resumed.stacks).toEqual(s.stacks);
    expect(resumed.handId).toBe(s.handId);
    expect(resumed.game.players.map((p) => p.hole)).toEqual(
      createSession({ seed: s.sessionSeed, sessionId: s.sessionId, dealer: s.dealer, handNumber: s.handNumber, stacks: s.stacks }).game.players.map((p) => p.hole),
    );

    // La mano reanudada arranca desde el inicio de esa misma mano (mismo handSeed → mismo mazo completo):
    // si jugamos la mano original desde su inicio con las mismas acciones, llega al mismo resultado.
    const freshSameHand = createSession({
      seed: s.sessionSeed,
      sessionId: s.sessionId,
      dealer: s.dealer,
      handNumber: s.handNumber,
      stacks: s.stacks,
    });
    expect(handHash(resumed.game)).toBe(handHash(freshSameHand.game));

    const fromResume = playFixedHand(resumed, false);
    const fromFresh = playFixedHand(freshSameHand, true);
    expect(handHash(fromResume.next.game)).toBe(handHash(fromFresh.next.game));
    expect(fromResume.next.game.result).toEqual(fromFresh.next.game.result);
    expect(fromResume.next.decisions.map((d) => d.verdict)).toEqual(fromFresh.next.decisions.map((d) => d.verdict));
  });
});
