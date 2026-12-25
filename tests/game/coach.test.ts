import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { UI_COPY } from '../../src/content/copy/ui.es';
import { cloneGame, legalActions } from '../../src/game/betting';
import {
  COACH_ASSUMPTION_TEXT,
  COACH_DISCLAIMERS,
  LEAKS,
  evaluateDecision,
  getAdvice,
  starsForVerdict,
  type Advice,
} from '../../src/game/coach';
import { clearEquityCache, estimateEquityTable } from '../../src/game/equityTable';
import {
  createSession,
  nextHand,
  playHeroAction,
  runNpcTurns,
  sessionTraceHash,
} from '../../src/game/session';
import type { ActionType, GameState, HandResult, PlayerAction } from '../../src/game/types';
import { cards } from './helpers';

function invertedResult(g: GameState, heroWins: boolean): HandResult {
  const pot = g.players.reduce((s, p) => s + p.committed, 0);
  return {
    reason: 'showdown',
    totalPot: pot,
    winnerSeats: heroWins ? [0] : [1, 2, 3],
    heroNet: heroWins ? pot + 400 : -(g.players[0].committed + 400),
    heroWon: heroWins ? pot : 0,
    heroHandName: heroWins ? 'Póker' : null,
    winners: [
      {
        seat: heroWins ? 0 : 1,
        amount: pot,
        name: heroWins ? 'Tú' : 'Nora',
        handName: heroWins ? 'Póker' : 'Pareja',
        hole: null,
      },
    ],
    showdown: [],
    headline: heroWins ? 'Resultado sintético: gana héroe' : 'Resultado sintético: pierde héroe',
    subline: 'Mutado sólo para la prueba de anti-resulting.',
  };
}

function playSampleHands(seed: number, handCount: number, divergence: boolean) {
  const snapshots: Array<{
    before: GameState;
    action: PlayerAction;
    shown: Advice;
    verdict: string;
    leak: string | null;
  }> = [];
  let session = createSession({ seed });
  for (let h = 0; h < handCount; h++) {
    session = runNpcTurns(session);
    let guard = 0;
    while (session.game.phase === 'betting' && guard++ < 50) {
      if (session.game.actor !== 0) {
        session = runNpcTurns(session);
        continue;
      }
      const before = cloneGame(session.game);
      const shown = getAdvice(before, 0);
      const legal = legalActions(before, 0);
      let action: PlayerAction =
        shown.action === 'raise'
          ? { type: 'raise', amount: shown.sizing ?? legal.minRaiseTo }
          : { type: shown.action };
      if (divergence && session.decisions.length % 2 === 1) {
        if (shown.action !== 'fold' && legal.canFold) action = { type: 'fold' };
        else if (shown.action !== 'check' && legal.canCheck) action = { type: 'check' };
        else if (shown.action !== 'call' && legal.canCall) action = { type: 'call' };
      }
      const next = playHeroAction(session, action);
      if (next === session) throw new Error('playHeroAction rechazó acción esperada como legal');
      const recorded = next.decisions[next.decisions.length - 1];
      snapshots.push({
        before,
        action,
        shown,
        verdict: recorded.verdict,
        leak: recorded.leak,
      });
      session = next;
      session = runNpcTurns(session);
    }
    if (session.game.phase === 'complete') session = nextHand(session);
  }
  return { snapshots, traceHash: sessionTraceHash(session) };
}

describe('coach — veredicto por decisión, anti-resulting, sellos y descargos honestos', () => {
  it('el consejo de mesa lleva sello literal «Regla + probabilidad» desde ui.es.ts y supuesto «Ajuste direccional a un supuesto»', () => {
    expect(UI_COPY.seals.regla_probabilidad).toBe('Regla + probabilidad');
    expect(UI_COPY.seals.ajuste_supuesto).toBe('Ajuste direccional a un supuesto');
    const g = createSession({ seed: 101 }).game;
    const advice = getAdvice(g);
    expect(advice.seal).toBe('regla_probabilidad');
    expect(advice.sealLabel).toBe(UI_COPY.seals.regla_probabilidad);
    expect(advice.assumptionSeal).toBe('ajuste_supuesto');
    expect(advice.assumptionSealLabel).toBe(UI_COPY.seals.ajuste_supuesto);
    expect(advice.assumptionText).toBe(COACH_ASSUMPTION_TEXT);

    const ev = evaluateDecision(g, advice.action, advice.sizing ?? 0, advice);
    expect(ev.seal).toBe('regla_probabilidad');
    expect(ev.assumptionSeal).toBe('ajuste_supuesto');
  });

  it('el veredicto y la fuga dependen sólo de (acción, monto, consejo, estado): invertir el resultado no los cambia', () => {
    const { snapshots } = playSampleHands(2025, 20, true);
    expect(snapshots.length).toBeGreaterThan(15);
    let checked = 0;
    for (const s of snapshots) {
      const winState = cloneGame(s.before);
      winState.result = invertedResult(s.before, true);
      const loseState = cloneGame(s.before);
      loseState.phase = 'complete';
      loseState.actor = null;
      loseState.result = invertedResult(s.before, false);

      const a = evaluateDecision(winState, s.action.type, s.action.amount ?? 0, s.shown);
      const b = evaluateDecision(loseState, s.action.type, s.action.amount ?? 0, s.shown);
      const base = evaluateDecision(s.before, s.action.type, s.action.amount ?? 0, s.shown);

      expect(a.verdict).toBe(base.verdict);
      expect(b.verdict).toBe(base.verdict);
      expect(a.leak).toBe(base.leak);
      expect(b.leak).toBe(base.leak);
      expect(a.text).toBe(b.text);
      expect(starsForVerdict(a.verdict)).toBe(starsForVerdict(b.verdict));
      expect(a.verdict).toBe(s.verdict);
      expect(a.leak).toBe(s.leak);
      checked += 1;
    }
    expect(checked).toBe(snapshots.length);

    // Cobertura de las 4 fugas posibles en la matriz acción tomada vs recomendada.
    const leaksSeen = new Set<string>();
    for (const s of snapshots) {
      for (const taken of ['fold', 'check', 'call', 'raise'] as ActionType[]) {
        const ev = evaluateDecision(s.before, taken, 60, s.shown);
        if (ev.leak) leaksSeen.add(ev.leak);
      }
    }
    for (const key of Object.keys(LEAKS)) expect(leaksSeen.has(key)).toBe(true);
  });

  it('consejo recalculado === consejo mostrado (misma equidad, label y reason), con y sin caché', { timeout: 30_000 }, () => {
    const { snapshots } = playSampleHands(98765, 5, true);
    for (const s of snapshots) {
      const recomputed = getAdvice(cloneGame(s.before), 0);
      expect(recomputed.action).toBe(s.shown.action);
      expect(recomputed.label).toBe(s.shown.label);
      expect(recomputed.equityPct).toBe(s.shown.equityPct);
      expect(recomputed.reason).toBe(s.shown.reason);
    }

    clearEquityCache();
    const g = createSession({ seed: 777 }).game;
    const cold = getAdvice(g);
    const warm = getAdvice(g);
    expect(warm).toEqual(cold);
    // Simular equidad de NPC (130 iteraciones, otra semilla) no altera el consejo del héroe (400).
    estimateEquityTable({ hole: cards('7s', '2d'), board: [], numOpp: 3, iterations: 130, seed: 999 });
    const afterOther = getAdvice(g);
    expect(afterOther.label).toBe(cold.label);
    expect(afterOther.equityPct).toBe(cold.equityPct);
    expect(afterOther.reason).toBe(cold.reason);
  });

  it('misma entrada produce misma traza de sesión en dos corridas', () => {
    const a = playSampleHands(24680, 4, true);
    const b = playSampleHands(24680, 4, true);
    expect(a.traceHash).toBe(b.traceHash);
    expect(a.snapshots.map((s) => `${s.action.type}:${s.verdict}:${s.leak ?? '-'}`)).toEqual(
      b.snapshots.map((s) => `${s.action.type}:${s.verdict}:${s.leak ?? '-'}`),
    );
  });

  it('conserva los 3 descargos honestos y «GTO» aparece 1 sola vez en src/game (en el descargo)', () => {
    expect(COACH_DISCLAIMERS.notGto).toContain('no es GTO');
    expect(COACH_DISCLAIMERS.bots).toBe('Bots heurísticos locales. No son jugadores reales.');
    expect(COACH_DISCLAIMERS.equity).toContain('±4 pp');
    expect(COACH_DISCLAIMERS.equity).toContain('manos al azar');
    expect(COACH_ASSUMPTION_TEXT).toContain('±4 pp');

    const gameDir = fileURLToPath(new URL('../../src/game/', import.meta.url));
    const occurrences: Array<{ file: string; count: number }> = [];
    for (const entry of readdirSync(gameDir)) {
      if (!entry.endsWith('.ts')) continue;
      const text = readFileSync(`${gameDir}${entry}`, 'utf8');
      const count = (text.match(/GTO/g) ?? []).length;
      if (count > 0) occurrences.push({ file: entry, count });
    }
    expect(occurrences).toEqual([{ file: 'coach.ts', count: 1 }]);
    expect(COACH_DISCLAIMERS.notGto.includes('GTO')).toBe(true);
  });

  it('0 dígitos literales en las plantillas de motivo (`reason`/`text`) de coach.ts', () => {
    const source = readFileSync(fileURLToPath(new URL('../../src/game/coach.ts', import.meta.url)), 'utf8');
    const templates = source.match(/`[^`]*`/g) ?? [];
    const templatesWithInterp = templates.filter((t) => t.includes('${'));
    expect(templatesWithInterp.length).toBeGreaterThan(10);
    for (const tpl of templates) {
      const withoutInterpolations = tpl.replace(/\$\{[^{}]*\}/g, '');
      expect(/\d/.test(withoutInterpolations), `dígito literal en plantilla: ${tpl}`).toBe(false);
    }
  });
});
