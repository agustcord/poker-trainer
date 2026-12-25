// Generador determinista del currículo (T3). Puro: cero Math.random, cero Date.now, cero timestamps.
// Transforma cada (concepto, VariantSpec) curado en un `Spot` ejecutando el MISMO motor de T2
// (`evaluateEquity`, `computeMetrics`, `evaluateRule`, `resolveChartClasses`).
//
// Requisito de llamada: para spots postflop con board de 3/4 cartas, el motor exacto de poker-rangeman
// requiere `await initEquityEngine()` una vez antes de llamar a `buildCurriculum` (lo hacen
// `scripts/build-content.ts`, `scripts/validate-content.ts` y los tests).

import { validateCards } from '../../engine/cards';
import { evaluateEquity } from '../../engine/equity';
import { betBB, computeMetrics, feBreakeven } from '../../engine/metrics';
import { fnv1a32 } from '../../engine/rng';
import { evaluateRule, type RuleContext, type RuleParams } from '../../engine/rules';
import type {
  ButtonId,
  ButtonOutcome,
  ConceptDefinition,
  CurriculumFile,
  FoldEquityAssumption,
  Position,
  ProfileAdjustment,
  ProfileId,
  RuleId,
  SourceType,
  Spot,
  Street,
  TextureClass,
  VariantSpec,
} from '../../domain/types';
import {
  ALLOWED_PROFILES_BY_LESSON,
  CURRICULUM_CONCEPTS,
  CURRICULUM_LESSONS,
  LESSON_BY_CONCEPT_ID,
  type RaiseMode,
} from './concepts';
import {
  CONSECUENCIA_COPY_ID_BY_RULE,
  MOTIVO_COPY_ID_BY_RULE,
  expectedMicroOption,
} from './copyIds';
import { resolveChartClasses, type RfiChartsFile } from './preflopRules';

export { expectedMicroOption };

export const N_SIMULATIONS = 10000;
export const GENERATED_BY = 'poker-trainer/scripts/build-content.ts + generator.ts curriculum-v1 (determinista)';
export const BUTTON_ORDER: readonly ButtonId[] = ['fold', 'call', 'bet33', 'bet75', 'raise'];

export interface CurriculumManifest {
  schemaVersion: 1;
  file: 'curriculum.json';
  generatedBy: string;
  sha256: string;
  counts: { lessons: number; concepts: number; spots: number };
  sealCounts: Record<SourceType, number>;
}

function readParam(params: Record<string, string | number | string[]>, key: string): string | number | string[] {
  const value = params[key];
  if (value === undefined) throw new Error(`VariantSpec.params: falta "${key}"`);
  return value;
}

function strParam(params: Record<string, string | number | string[]>, key: string): string {
  const value = readParam(params, key);
  if (typeof value !== 'string') throw new Error(`VariantSpec.params["${key}"] debe ser string`);
  return value;
}

function numParam(params: Record<string, string | number | string[]>, key: string): number {
  const value = readParam(params, key);
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`VariantSpec.params["${key}"] debe ser número finito`);
  }
  return value;
}

function arrParam(params: Record<string, string | number | string[]>, key: string): string[] {
  const value = readParam(params, key);
  if (!Array.isArray(value)) throw new Error(`VariantSpec.params["${key}"] debe ser string[]`);
  return value;
}

function streetOfBoard(board: readonly string[]): Street {
  switch (board.length) {
    case 0:
      return 'preflop';
    case 3:
      return 'flop';
    case 4:
      return 'turn';
    case 5:
      return 'river';
    default:
      throw new Error(`Board con longitud inválida (${board.length})`);
  }
}

function computeRaiseToBB(raiseMode: RaiseMode, heroPosition: Position, callAmountBB: number): number | undefined {
  switch (raiseMode) {
    case 'none':
      return undefined;
    case 'rfi_25':
      return 2.5;
    case 'rfi_2':
      return 2;
    case 'vs_open': {
      const inPosition = heroPosition === 'CO' || heroPosition === 'BTN';
      return Math.round(callAmountBB * (inPosition ? 3 : 4) * 2) / 2;
    }
    case 'facing_bet':
      return Math.round(callAmountBB * 2.75 * 2) / 2;
    default:
      throw new Error(`raiseMode desconocido: "${String(raiseMode)}"`);
  }
}

function diffOverrides(
  baseOutcomes: readonly ButtonOutcome[],
  profileOutcomes: readonly ButtonOutcome[],
): Partial<Record<ButtonId, { grade: 'optimal' | 'acceptable' | 'suboptimal'; score: 0 | 0.85 | 1; isBest: boolean }>> {
  const overrides: Partial<
    Record<ButtonId, { grade: 'optimal' | 'acceptable' | 'suboptimal'; score: 0 | 0.85 | 1; isBest: boolean }>
  > = {};
  for (const button of BUTTON_ORDER) {
    const base = baseOutcomes.find((o) => o.button === button);
    const prof = profileOutcomes.find((o) => o.button === button);
    if (!base || !prof || !base.enabled || !prof.enabled) continue;
    if (
      base.grade !== prof.grade ||
      base.score !== prof.score ||
      base.isBest !== prof.isBest
    ) {
      if (prof.grade === undefined || prof.score === undefined || prof.isBest === undefined) {
        throw new Error(`Perfil sin grade/score/isBest en botón habilitado "${button}"`);
      }
      overrides[button] = { grade: prof.grade, score: prof.score, isBest: prof.isBest };
    }
  }
  return overrides;
}

function buildSpot(
  concept: ConceptDefinition,
  spec: VariantSpec,
  rfiCharts: RfiChartsFile,
): Spot {
  const params = spec.params;
  const variantIndex = spec.variantIndex;
  const baseRuleId = strParam(params, 'baseRuleId');
  const heroHand = arrParam(params, 'heroHand');
  if (heroHand.length !== 2) throw new Error(`${concept.id} v${variantIndex}: heroHand debe tener 2 cartas`);
  const board = arrParam(params, 'board');
  validateCards([...heroHand, ...board]);
  const heroPosition = strParam(params, 'heroPosition') as Position;
  const villainPosition = strParam(params, 'villainPosition') as Position;
  const potTotalAtDecisionBB = numParam(params, 'potTotalAtDecisionBB');
  const callAmountBB = numParam(params, 'callAmountBB');
  const effectiveStackBB = numParam(params, 'effectiveStackBB');
  const villainRange = strParam(params, 'villainRange');
  const villainRangeLabelCopyId = strParam(params, 'villainRangeLabelCopyId');
  const textureClass = strParam(params, 'textureClass') as TextureClass;
  const rangeAdvantageBoard = strParam(params, 'rangeAdvantageBoard') as 'hero' | 'villain' | 'neutral';
  const expectedDriver = strParam(params, 'expectedDriver') as 'valor' | 'pot_odds' | 'fold_equity';
  const villainRangeTier = strParam(params, 'villainRangeTier') as 'fuerte' | 'medio' | 'debil';
  const positionAdvantage = strParam(params, 'positionAdvantage') as 'favorece' | 'perjudica' | 'neutral';
  const difficultyRaw = numParam(params, 'difficulty');
  if (difficultyRaw !== 1 && difficultyRaw !== 2 && difficultyRaw !== 3) {
    throw new Error(`${concept.id} v${variantIndex}: difficulty inválida (${difficultyRaw})`);
  }
  const difficulty = difficultyRaw;
  const raiseMode = strParam(params, 'raiseMode') as RaiseMode;
  const scriptHistory = arrParam(params, 'scriptHistory');
  const street = streetOfBoard(board);
  const seed = fnv1a32(`${concept.id}:${variantIndex}`);

  const ruleParams: RuleParams = {};
  for (const key of Object.keys(params).sort()) {
    if (!key.startsWith('rule.')) continue;
    const value = params[key];
    if (typeof value === 'string' || typeof value === 'number') {
      ruleParams[key.slice('rule.'.length)] = value;
    }
  }
  const raiseToBB = computeRaiseToBB(raiseMode, heroPosition, callAmountBB);
  if (raiseToBB !== undefined) ruleParams.raiseToBB = raiseToBB;

  let foldEquityAssumption: FoldEquityAssumption | undefined;
  if (params.foldEqMinFoldPct !== undefined) {
    const minFoldPct = numParam(params, 'foldEqMinFoldPct');
    const riskSizing = strParam(params, 'foldEqRiskSizing');
    if (riskSizing !== 'bet33' && riskSizing !== 'bet75') {
      throw new Error(`${concept.id} v${variantIndex}: foldEqRiskSizing inválido ("${riskSizing}")`);
    }
    const riskBB = riskSizing === 'bet33' ? betBB(potTotalAtDecisionBB, 0.33) : betBB(potTotalAtDecisionBB, 0.75);
    foldEquityAssumption = {
      minFoldPct,
      potBB: potTotalAtDecisionBB,
      riskBB,
      feBreakeven: feBreakeven(riskBB, potTotalAtDecisionBB),
      copyId: `fe_assumption_${riskSizing}`,
    };
  }

  const equityResult = evaluateEquity({
    heroHand: [heroHand[0], heroHand[1]],
    board,
    villainRange,
    seed,
    maxSimulations: N_SIMULATIONS,
  });
  const metrics = computeMetrics({
    potTotalAtDecisionBB,
    callAmountBB,
    effectiveStackBB,
    equity: equityResult.equity,
  });

  const chartClasses =
    baseRuleId === 'R_PREFLOP_CHART'
      ? resolveChartClasses(strParam(params, 'rule.chartSetId'), rfiCharts)
      : undefined;
  const context: RuleContext = {
    heroHand: [heroHand[0], heroHand[1]],
    board,
    street,
    textureClass,
    rangeAdvantageBoard,
    callAmountBB,
    potTotalAtDecisionBB,
    effectiveStackBB,
    raiseToBB,
    equity: equityResult.equity,
    method: equityResult.method,
    activeProfile: 'base',
    foldEquityAssumption,
    chartClasses,
  };
  const ruleEval = evaluateRule(baseRuleId as RuleId, ruleParams, context);

  const lessonId = LESSON_BY_CONCEPT_ID[concept.id];
  if (!lessonId) throw new Error(`Concepto "${concept.id}" no pertenece a ninguna lección`);
  const allowedProfiles = ALLOWED_PROFILES_BY_LESSON[lessonId];
  if (!allowedProfiles) throw new Error(`Lección "${lessonId}" sin perfiles permitidos declarados`);

  const profiles: Spot['profiles'] = {};
  for (const profile of allowedProfiles) {
    if (profile === 'base') continue;
    const rangeKey = profile === 'calling_station' ? 'csVillainRange' : 'nitVillainRange';
    const profileRange = strParam(params, rangeKey);
    if (profileRange === villainRange) {
      throw new Error(`${concept.id} v${variantIndex}: rango del perfil "${profile}" idéntico al rango base`);
    }
    const profileEquity = evaluateEquity({
      heroHand: [heroHand[0], heroHand[1]],
      board,
      villainRange: profileRange,
      seed,
      maxSimulations: N_SIMULATIONS,
    });
    const profileRuleId: RuleId =
      concept.ruleId === 'R_PROFILE_CS' || concept.ruleId === 'R_PROFILE_NIT'
        ? concept.ruleId
        : (baseRuleId as RuleId);
    const profileEval = evaluateRule(profileRuleId, ruleParams, {
      ...context,
      activeProfile: profile,
      equity: profileEquity.equity,
      method: profileEquity.method,
    });
    const adjustment: ProfileAdjustment = {
      profile,
      villainRange: profileRange,
      equity: profileEquity.equity,
      method: profileEquity.method,
      samples: profileEquity.samples,
      ci95Low: profileEquity.ci95Low,
      ci95High: profileEquity.ci95High,
      sourceType: 'ajuste_supuesto',
      buttonOverrides: diffOverrides(ruleEval.outcomes, profileEval.outcomes),
    };
    profiles[profile] = adjustment;
  }

  const motivoCopyId = MOTIVO_COPY_ID_BY_RULE[baseRuleId];
  const consecuenciaCopyId = CONSECUENCIA_COPY_ID_BY_RULE[baseRuleId];
  if (!motivoCopyId || !consecuenciaCopyId) {
    throw new Error(`${concept.id} v${variantIndex}: ruleId "${baseRuleId}" sin motivo/consecuencia en catálogo`);
  }

  const spot: Spot = {
    id: `${concept.id}::v${variantIndex}`,
    conceptId: concept.id,
    variantIndex,
    seed,
    nSimulations: N_SIMULATIONS,
    sourceType: ruleEval.sourceType,
    ruleId: baseRuleId,
    ruleParams,
    ...(foldEquityAssumption ? { foldEquityAssumption } : {}),
    heroHand: [heroHand[0], heroHand[1]],
    board,
    street,
    heroPosition,
    villainPosition,
    potTotalAtDecisionBB,
    callAmountBB,
    effectiveStackBB,
    scriptHistory,
    villainRange,
    villainRangeLabelCopyId,
    textureClass,
    rangeAdvantageBoard,
    expectedDriver,
    villainRangeTier,
    positionAdvantage,
    allowedProfiles,
    initialProfile: 'base' as ProfileId,
    profiles,
    equity: equityResult.equity,
    method: equityResult.method,
    samples: equityResult.samples,
    ci95Low: equityResult.ci95Low,
    ci95High: equityResult.ci95High,
    potOddsRequired: metrics.potOddsRequired,
    spr: metrics.spr,
    evCallShowdownBB: metrics.evCallShowdownBB,
    buttonOutcomes: ruleEval.outcomes,
    metricsPriority: ruleEval.metricsPriority,
    motivoCopyId,
    consecuenciaCopyId,
    difficulty,
  };
  return spot;
}

/** Construye el currículo completo en memoria (34 conceptos × 12 variantes = 408 spots). */
export function buildCurriculum(rfiCharts: RfiChartsFile): CurriculumFile {
  const spots: Spot[] = [];
  for (const concept of CURRICULUM_CONCEPTS) {
    for (const spec of concept.variantSpecs) {
      spots.push(buildSpot(concept, spec, rfiCharts));
    }
  }
  if (spots.length !== 408) {
    throw new Error(`buildCurriculum: se esperaban 408 spots y se generaron ${spots.length}`);
  }
  return {
    schemaVersion: 1,
    generatedBy: GENERATED_BY,
    lessons: CURRICULUM_LESSONS,
    concepts: CURRICULUM_CONCEPTS,
    spots,
  };
}

/** Ordena claves de objetos recursivamente para serialización canónica byte-exacta. */
export function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => canonicalize(item));
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const v = record[key];
      if (v !== undefined) out[key] = canonicalize(v);
    }
    return out;
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  return `${JSON.stringify(canonicalize(value), null, 2)}\n`;
}

export function buildManifest(curriculum: CurriculumFile, sha256: string): CurriculumManifest {
  const sealCounts: Record<SourceType, number> = {
    regla: 0,
    regla_probabilidad: 0,
    ajuste_supuesto: 0,
  };
  // Sellos del dataset: sello base de cada spot + sello `ajuste_supuesto` de cada ProfileAdjustment.
  for (const spot of curriculum.spots) {
    sealCounts[spot.sourceType] += 1;
    for (const key of ['calling_station', 'nit'] as const) {
      if (spot.profiles[key] !== undefined) sealCounts.ajuste_supuesto += 1;
    }
  }
  return {
    schemaVersion: 1,
    file: 'curriculum.json',
    generatedBy: curriculum.generatedBy,
    sha256,
    counts: {
      lessons: curriculum.lessons.length,
      concepts: curriculum.concepts.length,
      spots: curriculum.spots.length,
    },
    sealCounts,
  };
}
