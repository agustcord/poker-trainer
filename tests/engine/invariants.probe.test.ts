// Sonda de invariantes de dominio I1–I8 e I10 (test meta de sabotaje).
// Genera >= 1.200 combinaciones con PRNG semilla 42 y 1337 variando calles, 10 rangos (con pesos :0.5),
// pozos y stacks acotados, y verifica cada invariante con checkInvariantsForSample (función de chequeo
// exportada y probada con casos saboteados).

import { beforeAll, describe, expect, it } from 'vitest';
import { compareHands } from 'poker-extval';
import rfi from '../../src/content/generated/rfi-charts.json';
import { DECK_52, expandRangeTokensToArray, isValidCard } from '../../src/engine/cards';
import { evaluateEquity, type EquityInput, type EquityResult } from '../../src/engine/equity';
import { initEquityEngine } from '../../src/engine/equityBackend';
import { betBB, computeMetrics, feBreakeven, type MetricsResult } from '../../src/engine/metrics';
import { buildWeightedCombos, RangeEmptyError, type WeightedCombos } from '../../src/engine/range';
import { createMulberry32, fnv1a32, shuffleInPlace } from '../../src/engine/rng';
import {
  evaluateRule,
  type RuleContext,
  type RuleEvaluation,
  type RuleParams,
} from '../../src/engine/rules';
import { simulateRunout, type RunoutResult } from '../../src/engine/runout';
import type {
  ButtonId,
  ButtonOutcome,
  RuleId,
  SourceType,
  Spot,
  Street,
  TextureClass,
} from '../../src/engine/types';

const STREETS: Street[] = ['preflop', 'flop', 'turn', 'river'];
const TEXTURES: TextureClass[] = ['seca', 'mojada', 'mixta'];
const ADVANTAGES: Array<'hero' | 'villain' | 'neutral'> = ['hero', 'villain', 'neutral'];
const BUTTONS: ButtonId[] = ['fold', 'call', 'bet33', 'bet75', 'raise'];
const BLUFF_RULES: RuleId[] = ['R_BLUFF_FE', 'R_PROFILE_CS', 'R_PROFILE_NIT'];
const ALL_RULE_IDS: RuleId[] = [
  'R_PREFLOP_CHART',
  'R_POT_ODDS_CALL',
  'R_OUTS_EQUITY',
  'R_SPR_COMMIT',
  'R_CBET_SIZE',
  'R_BLUFF_FE',
  'R_RANGE_TEXTURE',
  'R_PROFILE_CS',
  'R_PROFILE_NIT',
  'R_RIVER_EXACT',
];

const RANGES = [
  'AA-TT',
  '22+,A2s+,KJs+',
  'AA:0.5,KK:0.5,QQ,JJ:0.75,AKs:0.5',
  'ATs+,KQs,AJo+,KQo',
  '55+,A5s-A2s,KTs+,QJs',
  '77:0.5,88:0.5,99,TT,JJ,AKo:0.25',
  '22+,A2s+,K9s+,QTs+,JTs,ATo+,KJo+',
  'QQ+,AKs,AKo:0.5',
  '44-TT,A8s+,KJs+,QJs,JTs,T9s',
  '22:0.5,33:0.5,44:0.5,55:0.5,66:0.5,77:0.5,88:0.5,99:0.5,TT:0.5',
];

const RULE_CYCLE: Record<Street, RuleId[]> = {
  preflop: ['R_PREFLOP_CHART', 'R_POT_ODDS_CALL', 'R_SPR_COMMIT', 'R_OUTS_EQUITY'],
  flop: [
    'R_POT_ODDS_CALL',
    'R_OUTS_EQUITY',
    'R_SPR_COMMIT',
    'R_CBET_SIZE',
    'R_BLUFF_FE',
    'R_RANGE_TEXTURE',
    'R_PROFILE_CS',
    'R_PROFILE_NIT',
  ],
  turn: [
    'R_RANGE_TEXTURE',
    'R_CBET_SIZE',
    'R_BLUFF_FE',
    'R_PROFILE_CS',
    'R_PROFILE_NIT',
    'R_POT_ODDS_CALL',
    'R_OUTS_EQUITY',
    'R_SPR_COMMIT',
  ],
  river: [
    'R_RIVER_EXACT',
    'R_CBET_SIZE',
    'R_BLUFF_FE',
    'R_RANGE_TEXTURE',
    'R_PROFILE_CS',
    'R_PROFILE_NIT',
    'R_POT_ODDS_CALL',
    'R_OUTS_EQUITY',
    'R_SPR_COMMIT',
  ],
};

export interface ProbeSample {
  street: Street;
  heroHand: [string, string];
  board: string[];
  villainRange: string;
  potTotalAtDecisionBB: number;
  callAmountBB: number;
  effectiveStackBB: number;
  combos: WeightedCombos;
  equityInput: EquityInput;
  equity: EquityResult;
  equityAgain: EquityResult;
  metrics: MetricsResult;
  ruleId: RuleId;
  ruleParams: RuleParams;
  ruleContext: RuleContext;
  ruleResult: RuleEvaluation;
  /** true si el nodo evalúa un farol (allí aplica la exigencia de foldEquityAssumption, I5). */
  isBluffContext: boolean;
  runout: RunoutResult;
  runoutAgain: RunoutResult;
  spotUnmutated: boolean;
}

export interface InvariantCheckResult {
  ok: boolean;
  violations: string[];
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

/**
 * Función de chequeo de invariantes sobre una muestra ya calculada. Devuelve ok:false con la lista de
 * violaciones (nunca lanza para datos malos: el sabotaje debe producir ok:false).
 */
export function checkInvariantsForSample(sample: ProbeSample): InvariantCheckResult {
  const v: string[] = [];
  const { combos, equity, equityAgain, metrics, ruleResult, ruleContext, runout, runoutAgain } = sample;

  // I1: bloqueantes, pesos en (0,1], suma normalizada ≈ 1
  if (!(combos.totalRawWeight > 0)) v.push(`I1: totalRawWeight <= 0 (${combos.totalRawWeight})`);
  if (!combos.weights || combos.weights.length !== 1326) v.push('I1: weights no es Float64Array(1326)');
  if (combos.entries.length === 0) v.push('I1: entries vacío');
  const forbidden = new Set<string>([...sample.heroHand, ...sample.board]);
  let sumEntries = 0;
  for (const entry of combos.entries) {
    if (!(Number.isFinite(entry.weight) && entry.weight > 0 && entry.weight <= 1)) {
      v.push(`I1: peso fuera de (0,1]: ${entry.weight}`);
    }
    sumEntries += entry.weight;
    for (const card of entry.cards) {
      if (!isValidCard(card)) v.push(`I1: carta inválida en combo rival: ${card}`);
      if (forbidden.has(card)) v.push(`I1: combo rival comparte carta bloqueada ${card}`);
    }
    if (entry.cards[0] === entry.cards[1]) v.push('I1: combo rival con carta repetida');
  }
  if (sumEntries < 0.999999 || sumEntries > 1.000001) {
    v.push(`I1: suma de entries fuera de rango (${sumEntries})`);
  }
  let sumWeights = 0;
  for (let i = 0; i < combos.weights.length; i++) sumWeights += combos.weights[i];
  if (!(Number.isFinite(sumWeights) && sumWeights >= 0.999999 && sumWeights <= 1.000001)) {
    v.push(`I1: suma de weights fuera de rango (${sumWeights})`);
  }

  // I2: equity y CI válidos, sin NaN/Infinity
  if (!Number.isFinite(equity.equity) || equity.equity < 0 || equity.equity > 1) {
    v.push(`I2: equity fuera de [0,1]: ${equity.equity}`);
  }
  if (!Number.isFinite(equity.ci95Low) || equity.ci95Low < 0 || equity.ci95Low > equity.equity + 1e-12) {
    v.push(`I2: ci95Low inválido: ${equity.ci95Low} (equity ${equity.equity})`);
  }
  if (!Number.isFinite(equity.ci95High) || equity.ci95High < equity.equity - 1e-12 || equity.ci95High > 1) {
    v.push(`I2: ci95High inválido: ${equity.ci95High} (equity ${equity.equity})`);
  }
  if (equity.method !== 'exact' && equity.method !== 'mc') v.push(`I2: method inválido: ${equity.method}`);
  if (!Number.isInteger(equity.samples) || equity.samples < 1) v.push(`I2: samples inválido: ${equity.samples}`);
  if (!Number.isInteger(equity.seed) || equity.seed < 0 || equity.seed > 0xffffffff) {
    v.push(`I2: seed no es uint32: ${equity.seed}`);
  }
  if (equity.method === 'exact' && (equity.ci95Low !== equity.equity || equity.ci95High !== equity.equity)) {
    v.push('I2: en exact ci95Low y ci95High deben igualar equity');
  }
  if (equity.method === 'mc' && equity.samples !== sample.equityInput.maxSimulations) {
    v.push('I2: en mc samples debe igualar maxSimulations');
  }

  // I3: determinismo bit-idéntico
  if (
    !Object.is(equity.equity, equityAgain.equity) ||
    !Object.is(equity.ci95Low, equityAgain.ci95Low) ||
    !Object.is(equity.ci95High, equityAgain.ci95High) ||
    !Object.is(equity.samples, equityAgain.samples)
  ) {
    v.push('I3: dos llamadas con el mismo EquityInput no son bit-idénticas');
  }

  // I4: fórmulas de métricas
  const { potTotalAtDecisionBB: pot, callAmountBB: call, effectiveStackBB: stack } = sample;
  if (call > 0) {
    if (!(metrics.potOddsRequired > 0 && metrics.potOddsRequired < 1)) {
      v.push(`I4: potOddsRequired fuera de (0,1): ${metrics.potOddsRequired}`);
    }
    if (Math.abs(metrics.potOddsRequired - call / (pot + call)) >= 1e-12) {
      v.push(`I4: potOddsRequired no coincide con call/(pot+call)`);
    }
  } else if (metrics.potOddsRequired !== 0) {
    v.push(`I4: potOddsRequired debe ser 0 si callAmountBB === 0 (${metrics.potOddsRequired})`);
  }
  if (!(Number.isFinite(metrics.spr) && metrics.spr >= 0)) v.push(`I4: spr inválido: ${metrics.spr}`);
  if (Math.abs(metrics.spr - stack / pot) >= 1e-12) v.push('I4: spr no coincide con stack/pot');
  if (!Number.isFinite(metrics.evCallShowdownBB)) v.push('I4: evCallShowdownBB no finito');
  const expectedEv = equity.equity * (pot + call) - call;
  if (Math.abs(metrics.evCallShowdownBB - expectedEv) >= 1e-9) {
    v.push(`I4: evCallShowdownBB no coincide con equity*(pot+call)-call`);
  }

  // I5 + I8: reglas, coherencia grade/score y cobertura de botones
  if (ruleResult.outcomes.length !== 5) v.push(`I8: outcomes debe tener 5 botones (${ruleResult.outcomes.length})`);
  const buttons = ruleResult.outcomes.map((o: ButtonOutcome) => o.button);
  if (buttons.join(',') !== BUTTONS.join(',')) v.push(`I8: orden/cobertura de botones inválido (${buttons.join(',')})`);
  if (new Set(buttons).size !== 5) v.push('I8: botones duplicados');
  for (const outcome of ruleResult.outcomes) {
    if (outcome.enabled) {
      if (outcome.coverage !== 'en_arbol') v.push(`I8: botón habilitado sin coverage en_arbol (${outcome.button})`);
      const expectedScore = outcome.grade === 'optimal' ? 1 : outcome.grade === 'acceptable' ? 0.85 : outcome.grade === 'suboptimal' ? 0 : NaN;
      if (!['optimal', 'acceptable', 'suboptimal'].includes(String(outcome.grade))) {
        v.push(`I5: grade inválido en ${outcome.button}: ${String(outcome.grade)}`);
      }
      if (outcome.score !== expectedScore) {
        v.push(`I5: score incoherente con grade en ${outcome.button}: ${String(outcome.score)} vs ${outcome.grade}`);
      }
      if (typeof outcome.isBest !== 'boolean') v.push(`I5: isBest no booleano en ${outcome.button}`);
    } else {
      if (typeof outcome.disabledReason !== 'string' || outcome.disabledReason.length === 0) {
        v.push(`I8: botón deshabilitado sin disabledReason (${outcome.button})`);
      }
      if (outcome.grade !== undefined || outcome.score !== undefined) {
        v.push(`I8: botón deshabilitado no debe tener grade/score (${outcome.button})`);
      }
    }
  }
  if (BLUFF_RULES.includes(sample.ruleId) && sample.isBluffContext) {
    const optimalBet = ruleResult.outcomes.some(
      (o) => (o.button === 'bet33' || o.button === 'bet75') && o.enabled && o.grade === 'optimal',
    );
    if (optimalBet) {
      const fa = ruleContext.foldEquityAssumption;
      if (!fa) {
        v.push(`I5: ${sample.ruleId} recomienda apuesta optimal sin foldEquityAssumption`);
      } else {
        const fe = feBreakeven(fa.riskBB, fa.potBB);
        if (fa.minFoldPct < fe - 1e-12) {
          v.push(`I5: ${sample.ruleId} recomienda bluff con minFoldPct (${fa.minFoldPct}) < feBreakeven (${fe})`);
        }
        if (Math.abs(fa.feBreakeven - fe) > 1e-9) {
          v.push('I5: foldEquityAssumption.feBreakeven incoherente');
        }
      }
    }
  }
  if (sample.ruleId === 'R_RIVER_EXACT') {
    if (sample.street !== 'river' || equity.method !== 'exact') {
      v.push(`I5: R_RIVER_EXACT debe tener street river y method exact (${sample.street}/${equity.method})`);
    }
  }

  // I6 + I7: runout puro, determinista e independiente del orden de llamadas
  if (sample.spotUnmutated !== true) v.push('I6: simulateRunout mutó el spot');
  if (JSON.stringify(runout) !== JSON.stringify(runoutAgain)) {
    v.push('I7: runout no es independiente del orden de llamadas');
  }
  if (runout.finalBoard.length !== 5 || new Set(runout.finalBoard).size !== 5) {
    v.push(`I6: finalBoard inválido (${runout.finalBoard.join(',')})`);
  }
  if (runout.finalBoard.slice(0, sample.board.length).join(',') !== sample.board.join(',')) {
    v.push('I6: finalBoard no conserva el board original');
  }
  const allCards = [...sample.heroHand, ...runout.villainHand, ...runout.finalBoard];
  if (new Set(allCards).size !== 9) v.push('I6: cartas repetidas entre hero/villain/board');
  for (const card of allCards) if (!isValidCard(card)) v.push(`I6: carta inválida en runout: ${card}`);
  if (runout.villainHand.length !== 2 || runout.villainHand[0] === runout.villainHand[1]) {
    v.push('I6: villainHand inválido');
  }
  const cmp = compareHands(sample.heroHand, runout.villainHand, runout.finalBoard);
  const expectedOutcome = cmp > 0 ? 'win' : cmp < 0 ? 'lose' : 'tie';
  if (runout.outcome !== expectedOutcome) v.push(`I6: outcome incoherente (${runout.outcome} vs ${expectedOutcome})`);

  return { ok: v.length === 0, violations: v };
}

/** Genera una muestra determinista para (seedBase, i). */
export function generateSample(seedBase: number, i: number): ProbeSample {
  const rng = createMulberry32(fnv1a32(`probe:${seedBase}:${i}`));
  const street = STREETS[i % 4];
  const group = Math.floor(i / 4);
  const villainRange = RANGES[group % RANGES.length];
  const cycle = RULE_CYCLE[street];
  const ruleId = cycle[group % cycle.length];
  const textureClass = TEXTURES[group % TEXTURES.length];
  const rangeAdvantageBoard = ADVANTAGES[(group + 1) % ADVANTAGES.length];

  const deck = shuffleInPlace([...DECK_52], rng);
  const heroHand: [string, string] = [deck[0], deck[1]];
  const boardLen = street === 'preflop' ? 0 : street === 'flop' ? 3 : street === 'turn' ? 4 : 5;
  const board = deck.slice(2, 2 + boardLen);

  // Pozos y stacks aleatorios acotados (múltiplos de 0.5 bb)
  let potTotalAtDecisionBB = 2 + Math.floor(rng() * 77) * 0.5; // 2..40 bb
  let callAmountBB = 0;
  let effectiveStackBB = potTotalAtDecisionBB + 30 + Math.floor(rng() * 100) * 0.5;
  let raiseToBB: number | undefined;

  const isCheckNode =
    ruleId === 'R_CBET_SIZE' ||
    ruleId === 'R_BLUFF_FE' ||
    ruleId === 'R_PROFILE_CS' ||
    (ruleId === 'R_PROFILE_NIT' && group % 2 === 0) ||
    (ruleId === 'R_RANGE_TEXTURE' && group % 2 === 1);
  const isPreflopChart = ruleId === 'R_PREFLOP_CHART';

  if (isPreflopChart) {
    potTotalAtDecisionBB = 1.5;
    callAmountBB = 1;
    effectiveStackBB = 100;
    raiseToBB = 2.5;
  } else if (isCheckNode) {
    callAmountBB = 0;
  } else {
    callAmountBB = Math.min(potTotalAtDecisionBB, 0.5 + Math.floor(rng() * 23) * 0.5); // 0.5..12
    callAmountBB = Math.max(0.5, callAmountBB);
    raiseToBB = Math.max(callAmountBB + 0.5, Math.round(callAmountBB * 2.75 * 2) / 2);
  }

  const combos = buildWeightedCombos(villainRange, heroHand, board);
  const equitySeed = fnv1a32(`eq:${seedBase}:${i}`) >>> 0;
  const equityInput: EquityInput = {
    heroHand,
    board,
    villainRange,
    seed: equitySeed,
    maxSimulations: street === 'preflop' ? 48 : 1000,
  };
  const equity = evaluateEquity(equityInput);
  const equityAgain = evaluateEquity(equityInput);
  const metrics = computeMetrics({
    potTotalAtDecisionBB,
    callAmountBB,
    effectiveStackBB,
    equity: equity.equity,
  });

  const ruleParams: RuleParams = {};
  let activeProfile: RuleContext['activeProfile'] = 'base';
  let foldEquityAssumption: RuleContext['foldEquityAssumption'];
  let chartClasses: RuleContext['chartClasses'];
  let outsCount: number | undefined;
  let isBluffContext = false;

  const riskBB = betBB(potTotalAtDecisionBB, group % 2 === 0 ? 0.33 : 0.75);
  const makeFa = (minFoldPct: number) => ({
    minFoldPct,
    potBB: potTotalAtDecisionBB,
    riskBB,
    feBreakeven: feBreakeven(riskBB, potTotalAtDecisionBB),
    copyId: 'probe.fe',
  });

  switch (ruleId) {
    case 'R_PREFLOP_CHART': {
      const positions = ['UTG', 'HJ', 'CO', 'BTN', 'SB'] as const;
      const pos = positions[group % positions.length];
      const tokens = (rfi.positions as Record<string, string[]>)[pos];
      chartClasses = expandRangeTokensToArray(tokens.join(','));
      ruleParams.mainAction = 'raise';
      if (group % 3 === 0) ruleParams.secondaryActions = 'call';
      break;
    }
    case 'R_POT_ODDS_CALL':
      ruleParams.margin = group % 2 === 0 ? 0.03 : 0.02;
      break;
    case 'R_OUTS_EQUITY':
      ruleParams.margin = 0.03;
      ruleParams.expectedOuts = 9;
      ruleParams.dirtyOutsTolerance = 2;
      outsCount = Math.floor(rng() * 12); // 0..11 <= 9 + 2
      break;
    case 'R_SPR_COMMIT':
      ruleParams.callThreshold = 0.5;
      ruleParams.foldThreshold = 0.3;
      ruleParams.sprCommitBelow = 1.5;
      break;
    case 'R_CBET_SIZE':
      ruleParams.allowPassOnDry = group % 2 === 0 ? 'true' : 'false';
      ruleParams.smallBetBadWet = group % 3 === 0 ? 'true' : 'false';
      break;
    case 'R_BLUFF_FE':
      ruleParams.bluffMaxEquity = 0.4;
      foldEquityAssumption = makeFa(Math.round(rng() * 100) / 100);
      isBluffContext = equity.equity < 0.4;
      break;
    case 'R_RANGE_TEXTURE':
      ruleParams.margin = 0.03;
      ruleParams.extraCaution = 0.02;
      break;
    case 'R_PROFILE_CS':
      activeProfile = 'calling_station';
      ruleParams.valueThreshold = 0.55;
      foldEquityAssumption = makeFa(Math.round(rng() * 100) / 100);
      isBluffContext = equity.equity < 0.55 - 0.08;
      break;
    case 'R_PROFILE_NIT':
      activeProfile = 'nit';
      if (isCheckNode) {
        ruleParams.nitPassiveNode = 'true';
        ruleParams.feMinBoost = 0.05;
        foldEquityAssumption = makeFa(Math.round(rng() * 100) / 100);
        isBluffContext = true;
      } else {
        ruleParams.margin = 0.03;
      }
      break;
    case 'R_RIVER_EXACT':
      ruleParams.margin = 0.02;
      break;
  }

  const ruleContext: RuleContext = {
    heroHand,
    board,
    street,
    textureClass,
    rangeAdvantageBoard,
    callAmountBB,
    potTotalAtDecisionBB,
    effectiveStackBB,
    raiseToBB,
    equity: equity.equity,
    method: equity.method,
    activeProfile,
    foldEquityAssumption,
    chartClasses,
    outsCount,
  };
  const ruleResult = evaluateRule(ruleId, ruleParams, ruleContext);

  const sourceType: SourceType = ruleResult.sourceType;
  const chosenButton = BUTTONS[group % BUTTONS.length];
  const spot: Spot = deepFreeze({
    id: `probe-${seedBase}-${i}`,
    conceptId: `probe-concept-${i % 34}`,
    variantIndex: i % 12,
    seed: fnv1a32(`probe:${seedBase}:${i}`),
    nSimulations: equityInput.maxSimulations,
    sourceType,
    ruleId,
    ruleParams,
    foldEquityAssumption,
    heroHand,
    board,
    street,
    heroPosition: 'BTN',
    villainPosition: 'BB',
    potTotalAtDecisionBB,
    callAmountBB,
    effectiveStackBB,
    scriptHistory: ['probe'],
    villainRange,
    villainRangeLabelCopyId: 'probe.range',
    textureClass,
    rangeAdvantageBoard,
    allowedProfiles: ['base'],
    initialProfile: 'base',
    profiles: {},
    equity: equity.equity,
    method: equity.method,
    samples: equity.samples,
    ci95Low: equity.ci95Low,
    ci95High: equity.ci95High,
    potOddsRequired: metrics.potOddsRequired,
    spr: metrics.spr,
    evCallShowdownBB: metrics.evCallShowdownBB,
    buttonOutcomes: ruleResult.outcomes,
    metricsPriority: ruleResult.metricsPriority,
    motivoCopyId: 'probe.motivo',
    consecuenciaCopyId: 'probe.consecuencia',
    difficulty: ((group % 3) + 1) as 1 | 2 | 3,
  });
  const beforeJson = JSON.stringify(spot);
  const runout = simulateRunout(spot, chosenButton);
  // I7: una llamada intermedia a evaluateEquity no debe cambiar el runout
  evaluateEquity(equityInput);
  const runoutAgain = simulateRunout(spot, chosenButton);
  const spotUnmutated = JSON.stringify(spot) === beforeJson;

  return {
    street,
    heroHand,
    board,
    villainRange,
    potTotalAtDecisionBB,
    callAmountBB,
    effectiveStackBB,
    combos,
    equityInput,
    equity,
    equityAgain,
    metrics,
    ruleId,
    ruleParams,
    ruleContext,
    ruleResult,
    isBluffContext,
    runout,
    runoutAgain,
    spotUnmutated,
  };
}

beforeAll(async () => {
  await initEquityEngine();
});

describe('sonda de invariantes I1–I8 (>= 1.200 muestras, semillas 42 y 1337)', () => {
  it('corre 1.200 combinaciones sin violaciones y reporta conteos reales', () => {
    const SEEDS = [42, 1337];
    const PER_SEED = 600;
    const samples: ProbeSample[] = [];
    let skippedEmptyRange = 0;

    for (const seedBase of SEEDS) {
      let i = 0;
      let produced = 0;
      while (produced < PER_SEED) {
        try {
          samples.push(generateSample(seedBase, i));
          produced++;
        } catch (err) {
          if (!(err instanceof RangeEmptyError)) throw err;
          skippedEmptyRange++;
        }
        i++;
      }
    }

    const violations: string[] = [];
    const byStreet: Record<string, number> = {};
    const byRule: Record<string, number> = {};
    const byRange = new Set<string>();
    const byMethod: Record<string, number> = {};

    for (let idx = 0; idx < samples.length; idx++) {
      const sample = samples[idx];
      byStreet[sample.street] = (byStreet[sample.street] ?? 0) + 1;
      byRule[sample.ruleId] = (byRule[sample.ruleId] ?? 0) + 1;
      byRange.add(sample.villainRange);
      byMethod[sample.equity.method] = (byMethod[sample.equity.method] ?? 0) + 1;
      const check = checkInvariantsForSample(sample);
      if (!check.ok) {
        violations.push(`muestra #${idx} (${sample.ruleId}/${sample.street}): ${check.violations.join(' | ')}`);
      }
    }

    const report = {
      total: samples.length,
      seeds: SEEDS,
      perSeed: PER_SEED,
      skippedEmptyRange,
      byStreet,
      byRule,
      distinctRanges: byRange.size,
      byMethod,
      violations: violations.length,
    };
    console.log('[sonda invariantes]', JSON.stringify(report));

    expect(samples.length).toBeGreaterThanOrEqual(1200);
    expect(skippedEmptyRange).toBe(0);
    expect(violations).toEqual([]);
    expect(byStreet.preflop).toBeGreaterThanOrEqual(300);
    expect(byStreet.flop).toBeGreaterThanOrEqual(300);
    expect(byStreet.turn).toBeGreaterThanOrEqual(300);
    expect(byStreet.river).toBeGreaterThanOrEqual(300);
    expect(byRange.size).toBe(RANGES.length);
    for (const ruleId of ALL_RULE_IDS) {
      expect(byRule[ruleId] ?? 0).toBeGreaterThan(0);
    }
    expect(byMethod.exact).toBeGreaterThan(0);
    expect(byMethod.mc).toBeGreaterThan(0);
  }, 60000);
});

describe('I10 — test meta: la función de chequeo detecta muestras saboteadas', () => {
  it('acepta una muestra válida y rechaza equity: 1.4 (I2)', () => {
    const valid = generateSample(42, 0);
    expect(checkInvariantsForSample(valid).ok).toBe(true);

    const sabotaged: ProbeSample = {
      ...valid,
      equity: { ...valid.equity, equity: 1.4 },
      equityAgain: { ...valid.equityAgain, equity: 1.4 },
    };
    const result = checkInvariantsForSample(sabotaged);
    expect(result.ok).toBe(false);
    expect(result.violations.some((msg) => msg.includes('I2'))).toBe(true);
  });

  it('rechaza un combo rival que comparte carta con heroHand (I1)', () => {
    const valid = generateSample(42, 1);
    expect(checkInvariantsForSample(valid).ok).toBe(true);

    const badEntries = valid.combos.entries.map((entry, idx) =>
      idx === 0 ? { cards: [valid.heroHand[0], entry.cards[1]] as [string, string], weight: entry.weight } : entry,
    );
    const sabotaged: ProbeSample = {
      ...valid,
      combos: { ...valid.combos, entries: badEntries },
    };
    const result = checkInvariantsForSample(sabotaged);
    expect(result.ok).toBe(false);
    expect(result.violations.some((msg) => msg.includes('I1'))).toBe(true);
  });

  it('rechaza score incoherente con grade (I5/I8), determinismo roto (I3) y runout mutado (I6/I7)', () => {
    const valid = generateSample(1337, 2);
    expect(checkInvariantsForSample(valid).ok).toBe(true);

    const badOutcomes = valid.ruleResult.outcomes.map((o) =>
      o.enabled && o.button === 'call' ? { ...o, score: 0 as const, grade: 'optimal' as const } : o,
    );
    const scoreSabotage: ProbeSample = {
      ...valid,
      ruleResult: { ...valid.ruleResult, outcomes: badOutcomes },
    };
    const scoreResult = checkInvariantsForSample(scoreSabotage);
    expect(scoreResult.ok).toBe(false);
    expect(scoreResult.violations.some((msg) => msg.includes('I5'))).toBe(true);

    const determinismSabotage: ProbeSample = {
      ...valid,
      equityAgain: { ...valid.equityAgain, equity: valid.equity.equity === 1 ? 0.5 : 1 },
    };
    expect(checkInvariantsForSample(determinismSabotage).ok).toBe(false);

    const mutationSabotage: ProbeSample = { ...valid, spotUnmutated: false };
    const mutationResult = checkInvariantsForSample(mutationSabotage);
    expect(mutationResult.ok).toBe(false);
    expect(mutationResult.violations.some((msg) => msg.includes('I6'))).toBe(true);
  });
});
