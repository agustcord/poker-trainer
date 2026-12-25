import { describe, it, expect } from 'vitest';
import {
  RulePreconditionError,
  applyProfileOverride,
  evaluateRule,
  type RuleContext,
} from '../../src/engine/rules';
import { expandRangeTokensToArray } from '../../src/engine/cards';
import type { ButtonId, ButtonOutcome, RuleId } from '../../src/engine/types';
import { feBreakeven } from '../../src/engine/metrics';

const BUTTON_ORDER: ButtonId[] = ['fold', 'call', 'bet33', 'bet75', 'raise'];

function ctx(overrides: Partial<RuleContext> = {}): RuleContext {
  return {
    heroHand: ['As', 'Kd'],
    board: ['Kh', '7d', '2c'],
    street: 'flop',
    textureClass: 'seca',
    rangeAdvantageBoard: 'neutral',
    callAmountBB: 4,
    potTotalAtDecisionBB: 12,
    effectiveStackBB: 80,
    raiseToBB: 11,
    equity: 0.45,
    method: 'exact',
    activeProfile: 'base',
    ...overrides,
  };
}

function outcomeOf(outcomes: ButtonOutcome[], button: ButtonId): ButtonOutcome {
  const found = outcomes.filter((o) => o.button === button);
  expect(found).toHaveLength(1);
  return found[0];
}

describe('engine/rules — R_PREFLOP_CHART', () => {
  const chart = expandRangeTokensToArray('55+');
  const preflopCtx = (overrides: Partial<RuleContext> = {}) =>
    ctx({
      street: 'preflop',
      board: [],
      textureClass: 'mixta',
      callAmountBB: 1,
      potTotalAtDecisionBB: 1.5,
      effectiveStackBB: 100,
      raiseToBB: 2.5,
      method: 'mc',
      ...overrides,
    });

  it('mano dentro del chart: mainAction raise optimal, call/fold suboptimal', () => {
    const res = evaluateRule('R_PREFLOP_CHART', { mainAction: 'raise' }, preflopCtx({
      heroHand: ['As', 'Ah'],
      chartClasses: chart,
    }));
    expect(outcomeOf(res.outcomes, 'raise').grade).toBe('optimal');
    expect(outcomeOf(res.outcomes, 'raise').isBest).toBe(true);
    expect(outcomeOf(res.outcomes, 'raise').score).toBe(1);
    expect(outcomeOf(res.outcomes, 'call').grade).toBe('suboptimal');
    expect(outcomeOf(res.outcomes, 'fold').grade).toBe('suboptimal');
    expect(res.sourceType).toBe('regla');
    expect(res.metricsPriority).toEqual(['equity', 'spr']);
  });

  it('mano fuera del chart: fold optimal y call/raise suboptimal', () => {
    const res = evaluateRule('R_PREFLOP_CHART', { mainAction: 'raise' }, preflopCtx({
      heroHand: ['As', 'Kd'],
      chartClasses: chart,
    }));
    expect(outcomeOf(res.outcomes, 'fold').grade).toBe('optimal');
    expect(outcomeOf(res.outcomes, 'fold').isBest).toBe(true);
    expect(outcomeOf(res.outcomes, 'call').grade).toBe('suboptimal');
    expect(outcomeOf(res.outcomes, 'raise').grade).toBe('suboptimal');
  });

  it('secondaryActions declaradas pasan a acceptable; sin chartClasses lanza precondición', () => {
    const res = evaluateRule('R_PREFLOP_CHART', { mainAction: 'raise', secondaryActions: 'call' }, preflopCtx({
      heroHand: ['As', 'Ah'],
      chartClasses: chart,
    }));
    expect(outcomeOf(res.outcomes, 'call').grade).toBe('acceptable');
    expect(outcomeOf(res.outcomes, 'call').score).toBe(0.85);
    expect(() =>
      evaluateRule('R_PREFLOP_CHART', { mainAction: 'raise' }, preflopCtx({ heroHand: ['As', 'Ah'] })),
    ).toThrow(RulePreconditionError);
  });
});

describe('engine/rules — R_POT_ODDS_CALL y R_OUTS_EQUITY', () => {
  it('R_POT_ODDS_CALL: equity >= req+margin → call optimal; <= req-margin → fold optimal', () => {
    const call = evaluateRule('R_POT_ODDS_CALL', { margin: 0.03 }, ctx({ equity: 0.3 }));
    expect(outcomeOf(call.outcomes, 'call').grade).toBe('optimal');
    expect(outcomeOf(call.outcomes, 'call').isBest).toBe(true);
    expect(outcomeOf(call.outcomes, 'fold').grade).toBe('suboptimal');
    expect(outcomeOf(call.outcomes, 'raise').grade).toBe('suboptimal');
    const fold = evaluateRule('R_POT_ODDS_CALL', { margin: 0.03 }, ctx({ equity: 0.2 }));
    expect(outcomeOf(fold.outcomes, 'fold').grade).toBe('optimal');
    expect(outcomeOf(fold.outcomes, 'call').grade).toBe('suboptimal');
    expect(fold.sourceType).toBe('regla_probabilidad');
  });

  it('R_POT_ODDS_CALL: banda central → call y fold acceptable con score 0.85 e isBest', () => {
    const band = evaluateRule('R_POT_ODDS_CALL', { margin: 0.03 }, ctx({ equity: 0.25 }));
    for (const b of ['call', 'fold'] as const) {
      const o = outcomeOf(band.outcomes, b);
      expect(o.grade).toBe('acceptable');
      expect(o.score).toBe(0.85);
      expect(o.isBest).toBe(true);
    }
  });

  it('R_POT_ODDS_CALL rechaza margin fuera del conjunto permitido {0.02, 0.03}', () => {
    expect(() => evaluateRule('R_POT_ODDS_CALL', { margin: 0.05 }, ctx())).toThrow(RulePreconditionError);
    expect(() => evaluateRule('R_POT_ODDS_CALL', { margin: -0.01 }, ctx())).toThrow(RulePreconditionError);
  });

  it('R_OUTS_EQUITY usa la misma banda y valida outs sucios declarados', () => {
    const band = evaluateRule('R_OUTS_EQUITY', { margin: 0.03 }, ctx({ equity: 0.26 }));
    expect(outcomeOf(band.outcomes, 'call').grade).toBe('acceptable');
    expect(outcomeOf(band.outcomes, 'fold').grade).toBe('acceptable');
    expect(() =>
      evaluateRule(
        'R_OUTS_EQUITY',
        { margin: 0.03, expectedOuts: 9, dirtyOutsTolerance: 0 },
        ctx({ outsCount: 10 }),
      ),
    ).toThrow(RulePreconditionError);
    expect(() =>
      evaluateRule(
        'R_OUTS_EQUITY',
        { margin: 0.03, expectedOuts: 9, dirtyOutsTolerance: 0 },
        ctx({ outsCount: 9 }),
      ),
    ).not.toThrow();
  });
});

describe('engine/rules — R_SPR_COMMIT', () => {
  it('equity >= callThreshold → call optimal; con spr < sprCommitBelow también raise optimal', () => {
    const base = evaluateRule(
      'R_SPR_COMMIT',
      { callThreshold: 0.45, foldThreshold: 0.3 },
      ctx({ equity: 0.5 }),
    );
    expect(outcomeOf(base.outcomes, 'call').grade).toBe('optimal');
    expect(outcomeOf(base.outcomes, 'raise').grade).toBe('suboptimal');
    const committed = evaluateRule(
      'R_SPR_COMMIT',
      { callThreshold: 0.45, foldThreshold: 0.3, sprCommitBelow: 2 },
      ctx({ equity: 0.5, potTotalAtDecisionBB: 12, effectiveStackBB: 20, raiseToBB: 11 }),
    );
    expect(outcomeOf(committed.outcomes, 'raise').grade).toBe('optimal');
    expect(outcomeOf(committed.outcomes, 'raise').isBest).toBe(true);
    expect(outcomeOf(committed.outcomes, 'call').isBest).toBe(true);
  });

  it('equity < foldThreshold → fold optimal; banda intermedia → acceptable ambos', () => {
    const fold = evaluateRule('R_SPR_COMMIT', { callThreshold: 0.45, foldThreshold: 0.3 }, ctx({ equity: 0.2 }));
    expect(outcomeOf(fold.outcomes, 'fold').grade).toBe('optimal');
    expect(outcomeOf(fold.outcomes, 'call').grade).toBe('suboptimal');
    const band = evaluateRule('R_SPR_COMMIT', { callThreshold: 0.45, foldThreshold: 0.3 }, ctx({ equity: 0.35 }));
    expect(outcomeOf(band.outcomes, 'call').grade).toBe('acceptable');
    expect(outcomeOf(band.outcomes, 'fold').grade).toBe('acceptable');
  });

  it('exige callThreshold - foldThreshold >= 0.02 y ambos umbrales', () => {
    expect(() =>
      evaluateRule('R_SPR_COMMIT', { callThreshold: 0.31, foldThreshold: 0.3 }, ctx()),
    ).toThrow(RulePreconditionError);
    expect(() => evaluateRule('R_SPR_COMMIT', { callThreshold: 0.5 }, ctx())).toThrow(RulePreconditionError);
  });
});

describe('engine/rules — R_CBET_SIZE', () => {
  const checkCtx = (overrides: Partial<RuleContext> = {}) =>
    ctx({ callAmountBB: 0, potTotalAtDecisionBB: 10, effectiveStackBB: 60, raiseToBB: undefined, ...overrides });

  it('board seco: bet33 optimal, bet75 acceptable, call suboptimal; fold deshabilitado con motivo', () => {
    const res = evaluateRule('R_CBET_SIZE', {}, checkCtx({ textureClass: 'seca' }));
    const bet33 = outcomeOf(res.outcomes, 'bet33');
    expect(bet33.grade).toBe('optimal');
    expect(bet33.isBest).toBe(true);
    expect(bet33.pokerAmountBB).toBe(3.5);
    expect(bet33.sublabel).toBe('Apostar 3,5 bb');
    expect(outcomeOf(res.outcomes, 'bet75').grade).toBe('acceptable');
    expect(outcomeOf(res.outcomes, 'bet75').pokerAmountBB).toBe(7.5);
    expect(outcomeOf(res.outcomes, 'call').grade).toBe('suboptimal');
    const fold = outcomeOf(res.outcomes, 'fold');
    expect(fold.enabled).toBe(false);
    expect(fold.disabledReason).toBe('No hay apuesta rival para retirarte');
  });

  it('board mojado: bet75 optimal; bet33 suboptimal si smallBetBadWet; allowPassOnDry permite pasar', () => {
    const wet = evaluateRule('R_CBET_SIZE', { smallBetBadWet: 'true' }, checkCtx({ textureClass: 'mojada' }));
    expect(outcomeOf(wet.outcomes, 'bet75').grade).toBe('optimal');
    expect(outcomeOf(wet.outcomes, 'bet33').grade).toBe('suboptimal');
    const dryPass = evaluateRule('R_CBET_SIZE', { allowPassOnDry: 'true' }, checkCtx({ textureClass: 'seca' }));
    expect(outcomeOf(dryPass.outcomes, 'call').grade).toBe('acceptable');
  });

  it('en nodo preflop o enfrentando apuesta lanza precondición', () => {
    expect(() => evaluateRule('R_CBET_SIZE', {}, ctx({ street: 'preflop' }))).toThrow(RulePreconditionError);
    expect(() => evaluateRule('R_CBET_SIZE', {}, ctx({ callAmountBB: 4 }))).toThrow(RulePreconditionError);
  });
});

describe('engine/rules — R_BLUFF_FE', () => {
  const checkCtx = (overrides: Partial<RuleContext> = {}) =>
    ctx({ callAmountBB: 0, potTotalAtDecisionBB: 10, effectiveStackBB: 60, raiseToBB: undefined, ...overrides });
  const fa33 = {
    minFoldPct: 0.5,
    potBB: 10,
    riskBB: 3.5,
    feBreakeven: feBreakeven(3.5, 10),
    copyId: 'fe.bluff.seco',
  };

  it('con fold equity suficiente: sizing recomendado optimal, el otro acceptable, call suboptimal', () => {
    const res = evaluateRule('R_BLUFF_FE', { bluffMaxEquity: 0.35 }, checkCtx({
      equity: 0.2,
      foldEquityAssumption: fa33,
    }));
    expect(outcomeOf(res.outcomes, 'bet33').grade).toBe('optimal');
    expect(outcomeOf(res.outcomes, 'bet33').isBest).toBe(true);
    expect(outcomeOf(res.outcomes, 'bet75').grade).toBe('acceptable');
    expect(outcomeOf(res.outcomes, 'call').grade).toBe('suboptimal');
  });

  it('minFoldPct bajo breakeven → call (pasar) optimal y bets suboptimal', () => {
    const res = evaluateRule('R_BLUFF_FE', { bluffMaxEquity: 0.35 }, checkCtx({
      equity: 0.2,
      foldEquityAssumption: { ...fa33, minFoldPct: 0.2 },
    }));
    expect(outcomeOf(res.outcomes, 'call').grade).toBe('optimal');
    expect(outcomeOf(res.outcomes, 'bet33').grade).toBe('suboptimal');
    expect(outcomeOf(res.outcomes, 'bet75').grade).toBe('suboptimal');
  });

  it('preferencia de sizing declarada y validación de foldEquityAssumption', () => {
    const fa75 = {
      minFoldPct: 0.6,
      potBB: 10,
      riskBB: 7.5,
      feBreakeven: feBreakeven(7.5, 10),
      copyId: 'fe.bluff.seco.75',
    };
    const res = evaluateRule('R_BLUFF_FE', { bluffMaxEquity: 0.35, bluffSizing: 'bet75' }, checkCtx({
      equity: 0.2,
      foldEquityAssumption: fa75,
    }));
    expect(outcomeOf(res.outcomes, 'bet75').grade).toBe('optimal');
    expect(outcomeOf(res.outcomes, 'bet33').grade).toBe('acceptable');
    expect(() =>
      evaluateRule('R_BLUFF_FE', { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, checkCtx({
        equity: 0.2,
        foldEquityAssumption: fa75,
      })),
    ).toThrow(RulePreconditionError);
    expect(() => evaluateRule('R_BLUFF_FE', { bluffMaxEquity: 0.35 }, checkCtx({ equity: 0.2 }))).toThrow(
      RulePreconditionError,
    );
    expect(() =>
      evaluateRule('R_BLUFF_FE', { bluffMaxEquity: 0.35 }, checkCtx({
        equity: 0.2,
        foldEquityAssumption: { ...fa33, potBB: 20 },
      })),
    ).toThrow(RulePreconditionError);
    expect(() =>
      evaluateRule('R_BLUFF_FE', { bluffMaxEquity: 0.35 }, checkCtx({
        equity: 0.2,
        foldEquityAssumption: { ...fa33, feBreakeven: 0.9 },
      })),
    ).toThrow(RulePreconditionError);
  });
});

describe('engine/rules — R_RANGE_TEXTURE', () => {
  it('ventaja villain sube el margen efectivo (m + extraCaution)', () => {
    const neutral = evaluateRule('R_RANGE_TEXTURE', { margin: 0.03 }, ctx({ equity: 0.29 }));
    expect(outcomeOf(neutral.outcomes, 'call').grade).toBe('optimal');
    const villain = evaluateRule(
      'R_RANGE_TEXTURE',
      { margin: 0.03, extraCaution: 0.02 },
      ctx({ equity: 0.29, rangeAdvantageBoard: 'villain' }),
    );
    expect(outcomeOf(villain.outcomes, 'call').grade).toBe('acceptable');
    expect(outcomeOf(villain.outcomes, 'fold').grade).toBe('acceptable');
  });

  it('mEffective explícito en ruleParams manda sobre el cálculo', () => {
    const res = evaluateRule(
      'R_RANGE_TEXTURE',
      { margin: 0.03, extraCaution: 0.02, mEffective: 0.02 },
      ctx({ equity: 0.29, rangeAdvantageBoard: 'villain' }),
    );
    expect(outcomeOf(res.outcomes, 'call').grade).toBe('optimal');
  });

  it('nodo de apuesta con ventaja hero en board seco → bet33 optimal; preflop lanza precondición', () => {
    const res = evaluateRule('R_RANGE_TEXTURE', { margin: 0.03 }, ctx({
      callAmountBB: 0,
      potTotalAtDecisionBB: 10,
      effectiveStackBB: 60,
      raiseToBB: undefined,
      rangeAdvantageBoard: 'hero',
      textureClass: 'seca',
    }));
    expect(outcomeOf(res.outcomes, 'bet33').grade).toBe('optimal');
    expect(outcomeOf(res.outcomes, 'bet75').grade).toBe('acceptable');
    expect(() => evaluateRule('R_RANGE_TEXTURE', {}, ctx({ street: 'preflop' }))).toThrow(RulePreconditionError);
  });
});

describe('engine/rules — R_PROFILE_CS y R_PROFILE_NIT', () => {
  const checkCtx = (overrides: Partial<RuleContext> = {}) =>
    ctx({ callAmountBB: 0, potTotalAtDecisionBB: 10, effectiveStackBB: 60, raiseToBB: undefined, ...overrides });
  const fa = {
    minFoldPct: 0.5,
    potBB: 10,
    riskBB: 3.5,
    feBreakeven: feBreakeven(3.5, 10),
    copyId: 'fe.bluff.cs',
  };

  it('R_PROFILE_CS exige perfil calling_station y baja el umbral de valor 0.08', () => {
    expect(() => evaluateRule('R_PROFILE_CS', { valueThreshold: 0.55 }, checkCtx({ activeProfile: 'base' }))).toThrow(
      RulePreconditionError,
    );
    const value = evaluateRule('R_PROFILE_CS', { valueThreshold: 0.55 }, checkCtx({
      activeProfile: 'calling_station',
      equity: 0.5,
      textureClass: 'seca',
    }));
    expect(outcomeOf(value.outcomes, 'bet33').grade).toBe('optimal');
    expect(outcomeOf(value.outcomes, 'call').grade).toBe('suboptimal');
    expect(value.sourceType).toBe('ajuste_supuesto');
  });

  it('R_PROFILE_CS exige +0.15 de fold equity para bluffs y cae a call si no alcanza', () => {
    const ok = evaluateRule('R_PROFILE_CS', { valueThreshold: 0.55 }, checkCtx({
      activeProfile: 'calling_station',
      equity: 0.3,
      foldEquityAssumption: fa,
    }));
    expect(outcomeOf(ok.outcomes, 'bet33').grade).toBe('optimal');
    expect(outcomeOf(ok.outcomes, 'bet75').grade).toBe('suboptimal');
    const no = evaluateRule('R_PROFILE_CS', { valueThreshold: 0.55 }, checkCtx({
      activeProfile: 'calling_station',
      equity: 0.3,
      foldEquityAssumption: { ...fa, minFoldPct: 0.35 },
    }));
    expect(outcomeOf(no.outcomes, 'call').grade).toBe('optimal');
    expect(outcomeOf(no.outcomes, 'bet33').grade).toBe('suboptimal');
  });

  it('R_PROFILE_NIT exige perfil nit, roba con feMinBoost en nodo pasivo y usa pot odds enfrentando apuesta', () => {
    expect(() => evaluateRule('R_PROFILE_NIT', {}, ctx({ activeProfile: 'base' }))).toThrow(RulePreconditionError);
    const steal = evaluateRule('R_PROFILE_NIT', { nitPassiveNode: 'true', feMinBoost: 0.05 }, checkCtx({
      activeProfile: 'nit',
      equity: 0.3,
      foldEquityAssumption: { ...fa, minFoldPct: 0.45 },
    }));
    expect(outcomeOf(steal.outcomes, 'bet33').grade).toBe('optimal');
    expect(outcomeOf(steal.outcomes, 'bet75').grade).toBe('suboptimal');
    const facing = evaluateRule('R_PROFILE_NIT', { margin: 0.03 }, ctx({
      activeProfile: 'nit',
      equity: 0.4,
    }));
    expect(outcomeOf(facing.outcomes, 'call').grade).toBe('optimal');
    expect(() =>
      evaluateRule('R_PROFILE_NIT', { nitPassiveNode: 'true' }, checkCtx({ activeProfile: 'nit', equity: 0.3 })),
    ).toThrow(RulePreconditionError);
  });
});

describe('engine/rules — R_RIVER_EXACT', () => {
  const riverCtx = (overrides: Partial<RuleContext> = {}) =>
    ctx({
      street: 'river',
      board: ['Kh', '7d', '2c', '9s', '3h'],
      callAmountBB: 5,
      potTotalAtDecisionBB: 10,
      effectiveStackBB: 60,
      raiseToBB: 13.5,
      ...overrides,
    });

  it('exige street river y method exact', () => {
    expect(() => evaluateRule('R_RIVER_EXACT', { margin: 0.02 }, ctx({ street: 'turn' }))).toThrow(
      RulePreconditionError,
    );
    expect(() => evaluateRule('R_RIVER_EXACT', { margin: 0.02 }, riverCtx({ method: 'mc' }))).toThrow(
      RulePreconditionError,
    );
    expect(() => evaluateRule('R_RIVER_EXACT', { margin: 0.03 }, riverCtx())).toThrow(RulePreconditionError);
  });

  it('aplica pot odds con margen 0.02 por defecto', () => {
    const call = evaluateRule('R_RIVER_EXACT', {}, riverCtx({ equity: 0.36 }));
    expect(outcomeOf(call.outcomes, 'call').grade).toBe('optimal');
    const fold = evaluateRule('R_RIVER_EXACT', {}, riverCtx({ equity: 0.3 }));
    expect(outcomeOf(fold.outcomes, 'fold').grade).toBe('optimal');
    const band = evaluateRule('R_RIVER_EXACT', {}, riverCtx({ equity: 0.34 }));
    expect(outcomeOf(band.outcomes, 'call').grade).toBe('acceptable');
    expect(outcomeOf(band.outcomes, 'fold').grade).toBe('acceptable');
  });
});

describe('engine/rules — cobertura de botones y applyProfileOverride', () => {
  const chart = expandRangeTokensToArray('55+');
  const validCases: Array<{ ruleId: RuleId; params: Record<string, number | string>; context: RuleContext }> = [
    {
      ruleId: 'R_PREFLOP_CHART',
      params: { mainAction: 'raise' },
      context: ctx({
        heroHand: ['As', 'Ah'],
        street: 'preflop',
        board: [],
        callAmountBB: 1,
        potTotalAtDecisionBB: 1.5,
        effectiveStackBB: 100,
        raiseToBB: 2.5,
        method: 'mc',
        chartClasses: chart,
      }),
    },
    { ruleId: 'R_POT_ODDS_CALL', params: { margin: 0.03 }, context: ctx() },
    { ruleId: 'R_OUTS_EQUITY', params: { margin: 0.03 }, context: ctx() },
    { ruleId: 'R_SPR_COMMIT', params: { callThreshold: 0.45, foldThreshold: 0.3 }, context: ctx() },
    {
      ruleId: 'R_CBET_SIZE',
      params: {},
      context: ctx({ callAmountBB: 0, potTotalAtDecisionBB: 10, raiseToBB: undefined }),
    },
    {
      ruleId: 'R_BLUFF_FE',
      params: { bluffMaxEquity: 0.35 },
      context: ctx({
        callAmountBB: 0,
        potTotalAtDecisionBB: 10,
        raiseToBB: undefined,
        equity: 0.2,
        foldEquityAssumption: {
          minFoldPct: 0.5,
          potBB: 10,
          riskBB: 3.5,
          feBreakeven: feBreakeven(3.5, 10),
          copyId: 'x',
        },
      }),
    },
    { ruleId: 'R_RANGE_TEXTURE', params: { margin: 0.03 }, context: ctx() },
    {
      ruleId: 'R_PROFILE_CS',
      params: { valueThreshold: 0.55 },
      context: ctx({
        activeProfile: 'calling_station',
        callAmountBB: 0,
        potTotalAtDecisionBB: 10,
        raiseToBB: undefined,
        equity: 0.6,
      }),
    },
    {
      ruleId: 'R_PROFILE_NIT',
      params: { margin: 0.03 },
      context: ctx({ activeProfile: 'nit' }),
    },
    {
      ruleId: 'R_RIVER_EXACT',
      params: { margin: 0.02 },
      context: ctx({ street: 'river', board: ['Kh', '7d', '2c', '9s', '3h'] }),
    },
  ];

  it('toda regla devuelve los 5 botones exactamente 1 vez y cubre grade/score/isBest en en_arbol (I8)', () => {
    for (const c of validCases) {
      const res = evaluateRule(c.ruleId, c.params, c.context);
      expect(res.ruleId).toBe(c.ruleId);
      expect(res.outcomes.map((o) => o.button)).toEqual(BUTTON_ORDER);
      for (const o of res.outcomes) {
        if (o.enabled) {
          expect(o.coverage).toBe('en_arbol');
          expect(['optimal', 'acceptable', 'suboptimal']).toContain(o.grade);
          expect(typeof o.isBest).toBe('boolean');
          expect(o.score).toBe(o.grade === 'optimal' ? 1 : o.grade === 'acceptable' ? 0.85 : 0);
          expect(o.sublabel.length).toBeGreaterThan(0);
        } else {
          expect(typeof o.disabledReason).toBe('string');
          expect((o.disabledReason as string).length).toBeGreaterThan(0);
        }
      }
      expect(res.metricsPriority.length).toBeGreaterThanOrEqual(1);
      expect(res.metricsPriority.length).toBeLessThanOrEqual(3);
      expect(['regla', 'regla_probabilidad', 'ajuste_supuesto']).toContain(res.sourceType);
    }
  });

  it('applyProfileOverride mezcla overrides sin mutar el spot original', () => {
    const res = evaluateRule('R_POT_ODDS_CALL', { margin: 0.03 }, ctx({ equity: 0.3 }));
    const before = JSON.stringify(res.outcomes);
    const frozen = Object.freeze(res.outcomes.map((o) => Object.freeze({ ...o })));
    const merged = applyProfileOverride(frozen, {
      call: { grade: 'suboptimal', score: 0, isBest: false },
      fold: { grade: 'optimal', score: 1, isBest: true },
    });
    expect(JSON.stringify(res.outcomes)).toBe(before);
    expect(merged).not.toBe(frozen);
    expect(outcomeOf(merged, 'call').grade).toBe('suboptimal');
    expect(outcomeOf(merged, 'call').score).toBe(0);
    expect(outcomeOf(merged, 'fold').grade).toBe('optimal');
    expect(outcomeOf(merged, 'raise').grade).toBe(outcomeOf(res.outcomes, 'raise').grade);
    const untouched = applyProfileOverride(frozen, undefined);
    expect(JSON.stringify(untouched)).toBe(JSON.stringify(frozen));
  });
});
