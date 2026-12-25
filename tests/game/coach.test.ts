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

  it('feedback post-acción: title y text breves, en español llano, sin «pot odds» ni siglas, coachLine post-acción', () => {
    const seeds = [2025, 98765, 24680];
    const allEvaluations: Array<ReturnType<typeof evaluateDecision>> = [];
    for (const seed of seeds) {
      const { snapshots } = playSampleHands(seed, 8, true);
      for (const s of snapshots) {
        for (const taken of ['fold', 'check', 'call', 'raise'] as ActionType[]) {
          const legal = legalActions(s.before, 0);
          if (taken === 'check' && !legal.canCheck) continue;
          if (taken === 'call' && !legal.canCall) continue;
          allEvaluations.push(evaluateDecision(s.before, taken, 60, s.shown));
        }
      }
    }
    expect(allEvaluations.length).toBeGreaterThan(50);

    const verdicts = new Set(allEvaluations.map((e) => e.verdict));
    expect(verdicts.has('acierto')).toBe(true);
    expect(verdicts.has('ajuste')).toBe(true);
    expect(verdicts.has('error')).toBe(true);

    for (const ev of allEvaluations) {
      expect(ev.title.length).toBeGreaterThan(0);
      expect(ev.title.length, `title largo: ${ev.title}`).toBeLessThanOrEqual(48);
      expect(ev.text.length).toBeGreaterThan(0);
      expect(ev.text.length, `text largo: ${ev.text}`).toBeLessThanOrEqual(240);
      expect(ev.coachLine.length, `coachLine largo: ${ev.coachLine}`).toBeLessThanOrEqual(90);
      expect(ev.coachLine).not.toContain('El coach recomendaba');
      expect(ev.coachLine).not.toMatch(/coach recomendaba/i);

      const combined = `${ev.title} ${ev.text} ${ev.coachLine}`;
      expect(combined).not.toMatch(/pot\s*odds/i);
      expect(`${ev.title} ${ev.text}`).not.toMatch(/\bequidad\b/i);
      expect(`${ev.title} ${ev.text}`).not.toMatch(/\b(GTO|solver|SPR|EV|all-in|call|fold|check|bluff|spot)\b/i);
      // Sin reproche personal: nada de «te equivocaste» ni «tu error».
      expect(`${ev.title} ${ev.text}`).not.toMatch(/te equivocaste|tu error/i);
    }
  });

  it('evaluateDecision interpola los porcentajes reales y conserva la matriz veredicto/fuga', () => {
    const baseGame = createSession({ seed: 4242 }).game;
    const baseAdvice: Advice = {
      ...getAdvice(baseGame),
      action: 'call',
      label: 'Igualar 50',
      equityPct: 35,
      potOddsPct: 25,
      allInCall: false,
      sizing: null,
      sizingVerb: '',
    };

    // Caso con números conocidos: interpolación exacta, sin dígitos quemados.
    const exact = evaluateDecision(baseGame, 'call', 50, baseAdvice);
    expect(exact.verdict).toBe('acierto');
    expect(exact.text).toContain('35%');
    expect(exact.text).toContain('25%');

    // Matriz (recomendado × tomado): fija los invariantes de lógica ya probada.
    const matrix: Array<{
      rec: ActionType;
      taken: ActionType;
      eq: number;
      street?: 'preflop' | 'flop';
      verdict: 'acierto' | 'ajuste' | 'error';
      leak: string | null;
    }> = [
      { rec: 'fold', taken: 'fold', eq: 10, verdict: 'acierto', leak: null },
      { rec: 'check', taken: 'check', eq: 40, street: 'preflop', verdict: 'acierto', leak: null },
      { rec: 'check', taken: 'check', eq: 40, street: 'flop', verdict: 'acierto', leak: null },
      { rec: 'call', taken: 'call', eq: 35, verdict: 'acierto', leak: null },
      { rec: 'raise', taken: 'raise', eq: 70, verdict: 'acierto', leak: null },
      { rec: 'check', taken: 'raise', eq: 20, street: 'flop', verdict: 'error', leak: 'Farol sin plan' },
      { rec: 'check', taken: 'raise', eq: 45, street: 'flop', verdict: 'ajuste', leak: null },
      { rec: 'check', taken: 'fold', eq: 40, street: 'flop', verdict: 'error', leak: 'Fold de más' },
      { rec: 'fold', taken: 'call', eq: 10, verdict: 'error', leak: 'Pot odds' },
      { rec: 'fold', taken: 'raise', eq: 10, verdict: 'error', leak: 'Farol sin plan' },
      { rec: 'call', taken: 'fold', eq: 35, verdict: 'error', leak: 'Fold de más' },
      { rec: 'call', taken: 'raise', eq: 35, verdict: 'ajuste', leak: null },
      { rec: 'raise', taken: 'check', eq: 70, verdict: 'error', leak: 'Valor perdido' },
      { rec: 'raise', taken: 'call', eq: 70, verdict: 'ajuste', leak: null },
      { rec: 'raise', taken: 'fold', eq: 70, verdict: 'error', leak: 'Fold de más' },
    ];

    for (const row of matrix) {
      const g = cloneGame(baseGame);
      if (row.street) g.street = row.street;
      // Forzamos currentBet > bet para que toCall > 0 en las ramas que lo requieren.
      g.currentBet = 50;
      g.players[0].bet = 0;
      g.players[0].stack = 500;
      const advice: Advice = {
        ...baseAdvice,
        action: row.rec,
        equityPct: row.eq,
        allInCall: false,
        sizing: row.rec === 'raise' ? 100 : null,
      };
      const ev = evaluateDecision(g, row.taken, 100, advice);
      expect(
        { verdict: ev.verdict, leak: ev.leak },
        `${row.rec} -> ${row.taken} (eq=${row.eq})`,
      ).toEqual({ verdict: row.verdict, leak: row.leak });
      expect(ev.text.length).toBeLessThanOrEqual(240);
      expect(ev.title).not.toMatch(/pot\s*odds/i);
      expect(ev.text).not.toMatch(/pot\s*odds/i);
    }
  });
});
