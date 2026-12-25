// Validador CI de lotes del currículo (T3). Implementa los 7 puntos de §4.4 del plan maestro más:
//   - `curationExpectation` (expectOptimalButton / expectAcceptableButtons) contra el outcome calculado
//   - unicidad de spot.id (408), lesson.id (12), concept.id (34) y no solapamiento de conceptIds
//   - invariantes de botones, raiseToBB, foldEquityAssumption, micro-preguntas y catálogo copyIds.
//
// Requisito de llamada: `await initEquityEngine()` una vez antes de validar (motor exacto postflop).

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allCombos, combosFromRangeString, validateCards } from '../src/engine/cards';
import { buildWeightedCombos } from '../src/engine/range';
import { evaluateEquity } from '../src/engine/equity';
import { betBB, computeMetrics, feBreakeven } from '../src/engine/metrics';
import { fnv1a32 } from '../src/engine/rng';
import { evaluateRule, type RuleContext, type RuleParams } from '../src/engine/rules';
import { initEquityEngine } from '../src/engine/index';
import { parseCurriculum } from '../src/domain/schema';
import type {
  ButtonId,
  ButtonOutcome,
  ConceptDefinition,
  CurriculumFile,
  LessonDefinition,
  ProfileAdjustment,
  RuleId,
  SourceType,
  Spot,
} from '../src/domain/types';
import { ALLOWED_PROFILES_BY_LESSON } from '../src/content/curriculum/concepts';
import {
  CONSECUENCIA_COPY_IDS,
  DISABLED_REASON_VALUES,
  FOLD_EQUITY_ASSUMPTION_COPY_IDS,
  MICRO_QUESTION_IDS,
  MOTIVO_COPY_IDS,
  TITLE_COPY_IDS,
  VILLAIN_RANGE_LABEL_COPY_IDS,
  expectedMicroOption,
} from '../src/content/curriculum/copyIds';
import { canonicalJson } from '../src/content/curriculum/generator';
import { resolveChartClasses, type RfiChartsFile } from '../src/content/curriculum/preflopRules';
import { auditRfiCharts } from './audit-rfi';

export interface ValidationStats {
  lessons: number;
  concepts: number;
  spots: number;
  postflopSpots: number;
  spotsWithProfiles: number;
  profileAdjustments: number;
  sealCounts: Record<SourceType, number>;
  unitSpotCounts: Record<string, number>;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  stats: ValidationStats;
}

export interface ValidateOptions {
  /** Recalcula equity con el motor y exige igualdad bit-exacta (default true). */
  verifyEquity?: boolean;
}

const RULE_IDS: readonly string[] = [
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
const PROFILE_RULE_IDS: readonly string[] = ['R_PROFILE_CS', 'R_PROFILE_NIT'];
const BUTTONS: readonly ButtonId[] = ['fold', 'call', 'bet33', 'bet75', 'raise'];
const GRADES: readonly string[] = ['optimal', 'acceptable', 'suboptimal'];
const SOURCE_TYPES: readonly string[] = ['regla', 'regla_probabilidad', 'ajuste_supuesto'];
const MAX_ERRORS = 500;

const EXPECTED_SCORE: Record<string, 0 | 0.85 | 1> = { optimal: 1, acceptable: 0.85, suboptimal: 0 };

interface RangeCheckArgs {
  range: string;
  heroHand: readonly string[];
  board: readonly string[];
  label: string;
}

function checkRangeInvariants({ range, heroHand, board, label }: RangeCheckArgs): string[] {
  const errs: string[] = [];
  if (typeof range !== 'string' || range.trim().length === 0) {
    return [`${label}: rango vacío`];
  }
  const blocked = new Set<string>([...heroHand, ...board]);
  const tokens = range
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
  for (const token of tokens) {
    const [core, weightRaw] = token.split(':');
    const weight = weightRaw === undefined ? 1 : Number(weightRaw);
    if (!Number.isFinite(weight)) continue;
    if (/^[2-9TJQKA][shdc][2-9TJQKA][shdc]$/.test(core) && weight > 0) {
      const c1 = core.slice(0, 2);
      const c2 = core.slice(2, 4);
      if (blocked.has(c1) || blocked.has(c2)) {
        errs.push(`${label}: combo explícito bloqueado con peso > 0 ("${token}")`);
      }
    }
  }
  let raw: Map<string, number>;
  try {
    raw = combosFromRangeString(range);
  } catch (err) {
    errs.push(`${label}: el rango no parsea (${err instanceof Error ? err.message : String(err)})`);
    return errs;
  }
  for (const [combo, weight] of raw) {
    if (!(weight >= 0 && weight <= 1)) {
      errs.push(`${label}: peso fuera de [0,1] en combo ${combo} (${weight})`);
      break;
    }
  }
  let liveWeight = 0;
  let liveCount = 0;
  for (const combo of allCombos()) {
    const weight = raw.get(combo) ?? 0;
    if (!(weight > 0)) continue;
    const c1 = combo.slice(0, 2);
    const c2 = combo.slice(2, 4);
    if (blocked.has(c1) || blocked.has(c2)) continue;
    liveWeight += weight;
    liveCount += 1;
  }
  if (liveCount === 0 || !(liveWeight > 0)) {
    errs.push(`${label}: rango sin combos vivos tras bloqueantes (peso vivo ${liveWeight})`);
  }
  try {
    const built = buildWeightedCombos(range, heroHand, board);
    let sum = 0;
    for (const entry of built.entries) {
      sum += entry.weight;
      if (!(entry.weight > 0)) errs.push(`${label}: entry con peso <= 0`);
      if (blocked.has(entry.cards[0]) || blocked.has(entry.cards[1])) {
        errs.push(`${label}: combo bloqueado con peso > 0 en entries (${entry.cards.join('')})`);
      }
    }
    if (Math.abs(sum - 1) > 1e-9) {
      errs.push(`${label}: suma normalizada de pesos = ${sum} (esperado 1)`);
    }
  } catch (err) {
    errs.push(`${label}: buildWeightedCombos falló (${err instanceof Error ? err.message : String(err)})`);
  }
  return errs;
}

function expectedRaiseToBB(spot: Spot): number | undefined {
  if (spot.street === 'preflop') {
    const chartSetId = typeof spot.ruleParams.chartSetId === 'string' ? spot.ruleParams.chartSetId : '';
    if (chartSetId === 'VS_3BET_CALL') return undefined;
    if (chartSetId.startsWith('RFI_') || chartSetId.startsWith('L1_OPEN_')) {
      return spot.heroPosition === 'SB' ? 2 : 2.5;
    }
    if (chartSetId.startsWith('VS_OPEN_CALL') || chartSetId === 'THREEBET_VALUE_BLUFF') {
      const inPosition = spot.heroPosition === 'CO' || spot.heroPosition === 'BTN';
      return Math.round(spot.callAmountBB * (inPosition ? 3 : 4) * 2) / 2;
    }
    return undefined;
  }
  if (spot.callAmountBB > 0) return Math.round(spot.callAmountBB * 2.75 * 2) / 2;
  return undefined;
}

function diffOverrides(
  baseOutcomes: readonly ButtonOutcome[],
  profileOutcomes: readonly ButtonOutcome[],
): Partial<Record<ButtonId, { grade: 'optimal' | 'acceptable' | 'suboptimal'; score: 0 | 0.85 | 1; isBest: boolean }>> {
  const overrides: Partial<
    Record<ButtonId, { grade: 'optimal' | 'acceptable' | 'suboptimal'; score: 0 | 0.85 | 1; isBest: boolean }>
  > = {};
  for (const button of BUTTONS) {
    const base = baseOutcomes.find((o) => o.button === button);
    const prof = profileOutcomes.find((o) => o.button === button);
    if (!base || !prof || !base.enabled || !prof.enabled) continue;
    if (base.grade !== prof.grade || base.score !== prof.score || base.isBest !== prof.isBest) {
      if (prof.grade !== undefined && prof.score !== undefined && prof.isBest !== undefined) {
        overrides[button] = { grade: prof.grade, score: prof.score, isBest: prof.isBest };
      }
    }
  }
  return overrides;
}

function outcomeOf(outcomes: readonly ButtonOutcome[], button: ButtonId): ButtonOutcome | undefined {
  return outcomes.find((o) => o.button === button);
}

function describeMismatch(stored: readonly ButtonOutcome[], recomputed: readonly ButtonOutcome[]): string {
  for (const button of BUTTONS) {
    const a = outcomeOf(stored, button);
    const b = outcomeOf(recomputed, button);
    if (canonicalJson(a) !== canonicalJson(b)) {
      return `botón "${button}": guardado=${JSON.stringify(a)} recalculado=${JSON.stringify(b)}`;
    }
  }
  return 'diferencia en buttonOutcomes';
}

export function validateCurriculum(
  curriculum: CurriculumFile,
  rfiCharts: RfiChartsFile,
  options: ValidateOptions = {},
): ValidationResult {
  const verifyEquity = options.verifyEquity !== false;
  const errors: string[] = [];
  const push = (message: string): void => {
    if (errors.length < MAX_ERRORS) errors.push(message);
    else if (errors.length === MAX_ERRORS) errors.push('… (más errores truncados)');
  };

  const lessons: LessonDefinition[] = Array.isArray(curriculum?.lessons) ? curriculum.lessons : [];
  const concepts: ConceptDefinition[] = Array.isArray(curriculum?.concepts) ? curriculum.concepts : [];
  const spots: Spot[] = Array.isArray(curriculum?.spots) ? curriculum.spots : [];

  const stats: ValidationStats = {
    lessons: lessons.length,
    concepts: concepts.length,
    spots: spots.length,
    postflopSpots: 0,
    spotsWithProfiles: 0,
    profileAdjustments: 0,
    sealCounts: { regla: 0, regla_probabilidad: 0, ajuste_supuesto: 0 },
    unitSpotCounts: {},
  };

  if (curriculum?.schemaVersion !== 1) push(`curriculum.schemaVersion debe ser 1 (recibió ${String(curriculum?.schemaVersion)})`);
  if (lessons.length !== 12) push(`lessons.length debe ser 12 (recibió ${lessons.length})`);
  if (concepts.length !== 34) push(`concepts.length debe ser 34 (recibió ${concepts.length})`);
  if (spots.length !== 408) push(`spots.length debe ser 408 (recibió ${spots.length})`);

  // --- Punto 5: RFI auditado, sin BB, bugBBDetected true ---
  const rfiAudit = auditRfiCharts(rfiCharts);
  for (const err of rfiAudit.errors) push(`rfi-charts: ${err}`);
  if (rfiCharts?.bugBBDetected !== true) {
    push(`rfi-charts: bugBBDetected debe ser true (recibió ${String(rfiCharts?.bugBBDetected)})`);
  }
  if (Array.isArray(rfiCharts?.excludedPositions) && !rfiCharts.excludedPositions.includes('BB')) {
    push('rfi-charts: excludedPositions debe incluir "BB"');
  }
  if (rfiCharts?.positions && typeof rfiCharts.positions === 'object' && 'BB' in rfiCharts.positions) {
    push('rfi-charts: la clave BB está prohibida en positions');
  }

  // --- Unicidad de IDs y no solapamiento de conceptos entre lecciones ---
  const lessonIds = new Set<string>();
  for (const lesson of lessons) {
    if (lessonIds.has(lesson.id)) push(`lesson.id duplicado: "${lesson.id}"`);
    lessonIds.add(lesson.id);
  }
  const conceptById = new Map<string, ConceptDefinition>();
  for (const concept of concepts) {
    if (conceptById.has(concept.id)) push(`concept.id duplicado: "${concept.id}"`);
    conceptById.set(concept.id, concept);
  }
  const conceptLesson = new Map<string, string>();
  for (const lesson of lessons) {
    for (const cid of lesson.conceptIds ?? []) {
      const prev = conceptLesson.get(cid);
      if (prev !== undefined) {
        push(`conceptId "${cid}" aparece en más de una lección ("${prev}" y "${lesson.id}")`);
      } else {
        conceptLesson.set(cid, lesson.id);
      }
      if (!conceptById.has(cid)) push(`lección "${lesson.id}": conceptId "${cid}" no existe en concepts`);
    }
    if (!(TITLE_COPY_IDS as readonly string[]).includes(lesson.titleCopyId)) {
      push(`lección "${lesson.id}": titleCopyId "${lesson.titleCopyId}" ausente de copyIds`);
    }
    if (!Array.isArray(lesson.slots) || lesson.slots.length !== 9) {
      push(`lección "${lesson.id}": slots debe tener 9 entradas`);
    } else {
      for (let i = 0; i < lesson.slots.length; i++) {
        const slot = lesson.slots[i];
        if (slot.slotIndex !== i + 1) push(`lección "${lesson.id}": slot[${i}] con slotIndex ${slot.slotIndex} (esperado ${i + 1})`);
        const shouldMicro = slot.slotIndex === 3 || slot.slotIndex === 6 || slot.slotIndex === 9;
        if (slot.hasMicroQuestion !== shouldMicro) {
          push(`lección "${lesson.id}": slot ${slot.slotIndex} hasMicroQuestion=${String(slot.hasMicroQuestion)} (esperado ${String(shouldMicro)})`);
        }
        if (!lesson.conceptIds.includes(slot.conceptId)) {
          push(`lección "${lesson.id}": slot ${slot.slotIndex} usa "${slot.conceptId}" fuera de conceptIds`);
        }
      }
    }
    if (lesson.conceptIds.length < 2 || lesson.conceptIds.length > 3) {
      push(`lección "${lesson.id}": conceptIds debe tener 2 o 3 entradas (tiene ${lesson.conceptIds.length})`);
    }
    const expectedProfiles = ALLOWED_PROFILES_BY_LESSON[lesson.id];
    if (expectedProfiles === undefined) push(`lección "${lesson.id}": id no reconocido por el contrato de perfiles`);
  }

  // --- Validación de conceptos ---
  for (const concept of concepts) {
    if (!RULE_IDS.includes(concept.ruleId)) {
      push(`concepto "${concept.id}": ruleId "${concept.ruleId}" fuera de las 10 reglas`);
    }
    if (!(TITLE_COPY_IDS as readonly string[]).includes(concept.titleCopyId)) {
      push(`concepto "${concept.id}": titleCopyId "${concept.titleCopyId}" ausente de copyIds`);
    }
    if (!(MICRO_QUESTION_IDS as readonly string[]).includes(concept.microQuestionId)) {
      push(`concepto "${concept.id}": microQuestionId "${concept.microQuestionId}" fuera de las 4 familias`);
    }
    if (!conceptLesson.has(concept.id)) {
      push(`concepto "${concept.id}": no está referenciado por ninguna lección`);
    }
    if (!Array.isArray(concept.variantSpecs) || concept.variantSpecs.length !== 12) {
      push(`concepto "${concept.id}": variantSpecs debe tener 12 entradas`);
    } else {
      for (let i = 0; i < concept.variantSpecs.length; i++) {
        const spec = concept.variantSpecs[i];
        if (spec.variantIndex !== i) {
          push(`concepto "${concept.id}": variantSpecs[${i}].variantIndex=${spec.variantIndex} (esperado ${i})`);
        }
        const exp = spec.curationExpectation;
        if (!exp || (exp.expectOptimalButton === undefined && (exp.expectAcceptableButtons ?? []).length === 0)) {
          push(`concepto "${concept.id}" v${i}: curationExpectation vacía (falta expectativa de curación)`);
        }
      }
    }
  }

  // --- Validación de spots ---
  const spotIds = new Set<string>();
  const conceptSpotCounts = new Map<string, number>();
  const variantSeen = new Map<string, Set<number>>();

  for (const spot of spots) {
    const prefix = `spot ${spot.id}`;
    if (spotIds.has(spot.id)) push(`${prefix}: spot.id duplicado`);
    spotIds.add(spot.id);
    if (spot.id !== `${spot.conceptId}::v${spot.variantIndex}`) {
      push(`${prefix}: id no coincide con "${spot.conceptId}::v${spot.variantIndex}"`);
    }
    const concept = conceptById.get(spot.conceptId);
    if (!concept) {
      push(`${prefix}: conceptId "${spot.conceptId}" inexistente`);
      continue;
    }
    conceptSpotCounts.set(spot.conceptId, (conceptSpotCounts.get(spot.conceptId) ?? 0) + 1);
    if (!variantSeen.has(spot.conceptId)) variantSeen.set(spot.conceptId, new Set());
    const seenVariants = variantSeen.get(spot.conceptId) as Set<number>;
    if (seenVariants.has(spot.variantIndex)) push(`${prefix}: variante duplicada para el concepto`);
    seenVariants.add(spot.variantIndex);
    if (spot.variantIndex < 0 || spot.variantIndex > 11 || !Number.isInteger(spot.variantIndex)) {
      push(`${prefix}: variantIndex fuera de 0..11 (${spot.variantIndex})`);
    }

    // seed determinista
    const expectedSeed = fnv1a32(`${spot.conceptId}:${spot.variantIndex}`);
    if (spot.seed !== expectedSeed) push(`${prefix}: seed=${spot.seed} (esperado fnv1a32 ${expectedSeed})`);
    if (!Number.isInteger(spot.seed) || spot.seed < 0 || spot.seed > 0xffffffff) {
      push(`${prefix}: seed debe ser uint32`);
    }
    if (!Number.isInteger(spot.nSimulations) || spot.nSimulations < 1) {
      push(`${prefix}: nSimulations inválido (${spot.nSimulations})`);
    }

    // cartas y board
    try {
      validateCards([...spot.heroHand, ...spot.board]);
    } catch (err) {
      push(`${prefix}: cartas inválidas (${err instanceof Error ? err.message : String(err)})`);
    }
    const boardLenByStreet: Record<string, number> = { preflop: 0, flop: 3, turn: 4, river: 5 };
    if (boardLenByStreet[spot.street] !== spot.board.length) {
      push(`${prefix}: street "${spot.street}" no coincide con board de ${spot.board.length} cartas`);
    }
    if (spot.street === 'preflop' && spot.textureClass !== 'mixta') {
      push(`${prefix}: preflop exige textureClass "mixta"`);
    }
    if (spot.street !== 'preflop' && spot.textureClass === 'mixta') {
      push(`${prefix}: postflop no puede usar textureClass "mixta"`);
    }

    // números del nodo
    if (!(spot.potTotalAtDecisionBB > 0)) push(`${prefix}: potTotalAtDecisionBB debe ser > 0`);
    if (!(spot.callAmountBB >= 0)) push(`${prefix}: callAmountBB debe ser >= 0`);
    if (!(spot.effectiveStackBB >= 40)) push(`${prefix}: effectiveStackBB debe ser >= 40 (recibió ${spot.effectiveStackBB})`);
    if (!(spot.callAmountBB < spot.effectiveStackBB)) {
      push(`${prefix}: nodo all-in prohibido (callAmountBB ${spot.callAmountBB} >= effectiveStackBB ${spot.effectiveStackBB})`);
    }
    if (![1, 2, 3].includes(spot.difficulty)) push(`${prefix}: difficulty inválida (${String(spot.difficulty)})`);
    if (!SOURCE_TYPES.includes(spot.sourceType)) push(`${prefix}: sourceType inválido "${String(spot.sourceType)}"`);
    if (!RULE_IDS.includes(spot.ruleId)) push(`${prefix}: ruleId inválido "${spot.ruleId}"`);
    if (typeof spot.ruleParams !== 'object' || spot.ruleParams === null) {
      push(`${prefix}: ruleParams ausente`);
    } else if (spot.ruleParams.margin !== undefined) {
      const m = spot.ruleParams.margin;
      if (m !== 0.02 && m !== 0.03) push(`${prefix}: ruleParams.margin=${String(m)} prohibido (solo 0.02 o 0.03)`);
    }

    // catálogo copyIds
    if (!(MOTIVO_COPY_IDS as readonly string[]).includes(spot.motivoCopyId)) {
      push(`${prefix}: motivoCopyId "${spot.motivoCopyId}" ausente de copyIds`);
    }
    if (!(CONSECUENCIA_COPY_IDS as readonly string[]).includes(spot.consecuenciaCopyId)) {
      push(`${prefix}: consecuenciaCopyId "${spot.consecuenciaCopyId}" ausente de copyIds`);
    }
    if (!(VILLAIN_RANGE_LABEL_COPY_IDS as readonly string[]).includes(spot.villainRangeLabelCopyId)) {
      push(`${prefix}: villainRangeLabelCopyId "${spot.villainRangeLabelCopyId}" ausente de copyIds`);
    }
    if (!Array.isArray(spot.metricsPriority) || spot.metricsPriority.length < 1 || spot.metricsPriority.length > 3) {
      push(`${prefix}: metricsPriority debe tener 1..3 entradas`);
    }

    // micro-pregunta
    try {
      expectedMicroOption(concept, spot);
    } catch (err) {
      push(`${prefix}: micro-pregunta inválida (${err instanceof Error ? err.message : String(err)})`);
    }

    // GTO prohibido
    if (JSON.stringify(spot).includes('GTO')) {
      push(`${prefix}: contiene la cadena prohibida "GTO"`);
    }

    // --- Punto 1: rango rival base ---
    for (const err of checkRangeInvariants({
      range: spot.villainRange,
      heroHand: spot.heroHand,
      board: spot.board,
      label: `${prefix} villainRange`,
    })) {
      push(err);
    }

    // --- Punto 2: equity y métricas ---
    if (!(spot.equity >= 0 && spot.equity <= 1)) push(`${prefix}: equity fuera de [0,1] (${spot.equity})`);
    if (!(spot.ci95Low <= spot.equity + 1e-12 && spot.ci95High >= spot.equity - 1e-12 && spot.ci95High <= 1)) {
      push(`${prefix}: ci95 incoherente (${spot.ci95Low}, ${spot.equity}, ${spot.ci95High})`);
    }
    if (spot.method === 'mc') {
      if (spot.samples !== spot.nSimulations) {
        push(`${prefix}: method "mc" exige samples === nSimulations (${spot.samples} vs ${spot.nSimulations})`);
      }
    } else if (spot.method === 'exact') {
      if (spot.ci95Low !== spot.equity || spot.ci95High !== spot.equity) {
        push(`${prefix}: method "exact" exige ci95Low === ci95High === equity`);
      }
    } else {
      push(`${prefix}: method inválido "${String(spot.method)}"`);
    }
    try {
      const metrics = computeMetrics({
        potTotalAtDecisionBB: spot.potTotalAtDecisionBB,
        callAmountBB: spot.callAmountBB,
        effectiveStackBB: spot.effectiveStackBB,
        equity: spot.equity,
      });
      if (metrics.potOddsRequired !== spot.potOddsRequired) {
        push(`${prefix}: potOddsRequired=${spot.potOddsRequired} recalculado=${metrics.potOddsRequired}`);
      }
      if (metrics.spr !== spot.spr) push(`${prefix}: spr=${spot.spr} recalculado=${metrics.spr}`);
      if (metrics.evCallShowdownBB !== spot.evCallShowdownBB) {
        push(`${prefix}: evCallShowdownBB=${spot.evCallShowdownBB} recalculado=${metrics.evCallShowdownBB}`);
      }
    } catch (err) {
      push(`${prefix}: computeMetrics falló (${err instanceof Error ? err.message : String(err)})`);
    }
    if (verifyEquity) {
      try {
        const recalculated = evaluateEquity({
          heroHand: spot.heroHand,
          board: spot.board,
          villainRange: spot.villainRange,
          seed: spot.seed,
          maxSimulations: spot.nSimulations,
        });
        if (recalculated.equity !== spot.equity) push(`${prefix}: equity=${spot.equity} recalculada=${recalculated.equity}`);
        if (recalculated.ci95Low !== spot.ci95Low) push(`${prefix}: ci95Low=${spot.ci95Low} recalculado=${recalculated.ci95Low}`);
        if (recalculated.ci95High !== spot.ci95High) push(`${prefix}: ci95High=${spot.ci95High} recalculado=${recalculated.ci95High}`);
        if (recalculated.method !== spot.method) push(`${prefix}: method=${spot.method} recalculado=${recalculated.method}`);
        if (recalculated.samples !== spot.samples) push(`${prefix}: samples=${spot.samples} recalculado=${recalculated.samples}`);
      } catch (err) {
        push(`${prefix}: evaluateEquity falló (${err instanceof Error ? err.message : String(err)})`);
      }
    }

    // --- Punto 6: estructura de botones y reglas de habilitación ---
    const outcomes = Array.isArray(spot.buttonOutcomes) ? spot.buttonOutcomes : [];
    const buttonsSeen = outcomes.map((o) => o.button);
    if (outcomes.length !== 5 || new Set(buttonsSeen).size !== 5) {
      push(`${prefix}: buttonOutcomes debe cubrir los 5 botones exactamente una vez (${buttonsSeen.join(',')})`);
    }
    for (const outcome of outcomes) {
      if (!outcome.enabled) {
        if (!outcome.disabledReason || outcome.disabledReason.trim().length === 0) {
          push(`${prefix}: botón deshabilitado "${outcome.button}" sin disabledReason`);
        } else if (!DISABLED_REASON_VALUES.includes(outcome.disabledReason)) {
          push(`${prefix}: botón deshabilitado "${outcome.button}" con disabledReason fuera de la tabla fija ("${outcome.disabledReason}")`);
        }
        continue;
      }
      if (outcome.coverage === undefined) {
        push(`${prefix}: botón habilitado "${outcome.button}" sin coverage`);
      } else if (outcome.coverage === 'en_arbol') {
        if (outcome.grade === undefined || !GRADES.includes(outcome.grade)) {
          push(`${prefix}: botón "${outcome.button}" en árbol sin grade válido`);
        }
        if (outcome.score === undefined || (outcome.grade !== undefined && EXPECTED_SCORE[outcome.grade] !== outcome.score)) {
          push(`${prefix}: botón "${outcome.button}" con score ${String(outcome.score)} incoherente con grade ${String(outcome.grade)}`);
        }
      } else if (outcome.coverage === 'fuera_de_arbol') {
        if (!outcome.offTreeNoticeCopyId) push(`${prefix}: botón "${outcome.button}" fuera de árbol sin offTreeNoticeCopyId`);
      } else {
        push(`${prefix}: botón "${outcome.button}" con coverage inválido "${String(outcome.coverage)}"`);
      }
    }
    const foldOutcome = outcomeOf(outcomes, 'fold');
    const callOutcome = outcomeOf(outcomes, 'call');
    const bet33Outcome = outcomeOf(outcomes, 'bet33');
    const bet75Outcome = outcomeOf(outcomes, 'bet75');
    const raiseOutcome = outcomeOf(outcomes, 'raise');
    if (foldOutcome) {
      const shouldEnable = spot.callAmountBB > 0;
      if (foldOutcome.enabled !== shouldEnable) {
        push(`${prefix}: fold.enabled=${String(foldOutcome.enabled)} (esperado ${String(shouldEnable)} según callAmountBB=${spot.callAmountBB})`);
      }
    }
    if (callOutcome) {
      if (!callOutcome.enabled) push(`${prefix}: call debe estar siempre habilitado`);
      if (callOutcome.pokerAmountBB !== spot.callAmountBB) {
        push(`${prefix}: call.pokerAmountBB=${String(callOutcome.pokerAmountBB)} (esperado ${spot.callAmountBB})`);
      }
    }
    const betShouldEnable = spot.callAmountBB === 0 && spot.street !== 'preflop';
    for (const [outcome, fraction, name] of [
      [bet33Outcome, 0.33, 'bet33'],
      [bet75Outcome, 0.75, 'bet75'],
    ] as const) {
      if (!outcome) continue;
      if (outcome.enabled !== betShouldEnable) {
        push(`${prefix}: ${name}.enabled=${String(outcome.enabled)} (esperado ${String(betShouldEnable)})`);
      }
      if (outcome.enabled) {
        const expectedAmount = betBB(spot.potTotalAtDecisionBB, fraction);
        if (outcome.pokerAmountBB !== expectedAmount) {
          push(`${prefix}: ${name}.pokerAmountBB=${String(outcome.pokerAmountBB)} (esperado ${expectedAmount})`);
        }
      }
    }
    const expectedRaise = expectedRaiseToBB(spot);
    if (raiseOutcome) {
      if (expectedRaise === undefined) {
        if (raiseOutcome.enabled) push(`${prefix}: raise habilitado pero el nodo no declara raiseToBB`);
        if (spot.ruleParams.raiseToBB !== undefined) push(`${prefix}: ruleParams.raiseToBB presente en nodo sin raise legal`);
      } else {
        if (spot.ruleParams.raiseToBB !== expectedRaise) {
          push(`${prefix}: ruleParams.raiseToBB=${String(spot.ruleParams.raiseToBB)} (esperado ${expectedRaise})`);
        }
        if (!raiseOutcome.enabled) {
          push(`${prefix}: raise deshabilitado con raiseToBB legal esperado ${expectedRaise}`);
        } else if (raiseOutcome.pokerAmountBB !== expectedRaise) {
          push(`${prefix}: raise.pokerAmountBB=${String(raiseOutcome.pokerAmountBB)} (esperado ${expectedRaise})`);
        }
        if (!(spot.callAmountBB < expectedRaise && expectedRaise <= spot.effectiveStackBB + spot.callAmountBB && expectedRaise - spot.callAmountBB < spot.effectiveStackBB)) {
          push(`${prefix}: raiseToBB ${expectedRaise} ilegal para call=${spot.callAmountBB}, stack=${spot.effectiveStackBB}`);
        }
      }
    }

    // foldEquityAssumption
    if (spot.foldEquityAssumption) {
      const fa = spot.foldEquityAssumption;
      if (!(FOLD_EQUITY_ASSUMPTION_COPY_IDS as readonly string[]).includes(fa.copyId)) {
        push(`${prefix}: foldEquityAssumption.copyId "${fa.copyId}" ausente de copyIds`);
      }
      if (fa.potBB !== spot.potTotalAtDecisionBB) {
        push(`${prefix}: foldEquityAssumption.potBB=${fa.potBB} (esperado ${spot.potTotalAtDecisionBB})`);
      }
      const bet33 = betBB(spot.potTotalAtDecisionBB, 0.33);
      const bet75 = betBB(spot.potTotalAtDecisionBB, 0.75);
      if (fa.riskBB !== bet33 && fa.riskBB !== bet75) {
        push(`${prefix}: foldEquityAssumption.riskBB=${fa.riskBB} no coincide con bet33=${bet33} ni bet75=${bet75}`);
      }
      const expectedFe = feBreakeven(fa.riskBB, fa.potBB);
      if (Math.abs(fa.feBreakeven - expectedFe) > 1e-9) {
        push(`${prefix}: foldEquityAssumption.feBreakeven=${fa.feBreakeven} (esperado ${expectedFe})`);
      }
      if (!(fa.minFoldPct >= 0 && fa.minFoldPct <= 1)) {
        push(`${prefix}: foldEquityAssumption.minFoldPct fuera de [0,1] (${fa.minFoldPct})`);
      } else if (fa.minFoldPct < expectedFe) {
        push(`${prefix}: foldEquityAssumption.minFoldPct=${fa.minFoldPct} < feBreakeven=${expectedFe}`);
      }
    }

    // --- Punto 3: recomputar regla y exigir igualdad exacta ---
    let recomputedOutcomes: ButtonOutcome[] | undefined;
    let chartClasses: string[] | undefined;
    if (spot.ruleId === 'R_PREFLOP_CHART') {
      const chartSetId = typeof spot.ruleParams.chartSetId === 'string' ? spot.ruleParams.chartSetId : '';
      try {
        chartClasses = resolveChartClasses(chartSetId, rfiCharts);
      } catch (err) {
        push(`${prefix}: chartSetId inválido (${err instanceof Error ? err.message : String(err)})`);
      }
    }
    const ruleParams = spot.ruleParams as RuleParams;
    const raiseToBBParam = typeof ruleParams.raiseToBB === 'number' ? ruleParams.raiseToBB : undefined;
    const context: RuleContext = {
      heroHand: spot.heroHand,
      board: spot.board,
      street: spot.street,
      textureClass: spot.textureClass,
      rangeAdvantageBoard: spot.rangeAdvantageBoard,
      callAmountBB: spot.callAmountBB,
      potTotalAtDecisionBB: spot.potTotalAtDecisionBB,
      effectiveStackBB: spot.effectiveStackBB,
      raiseToBB: raiseToBBParam,
      equity: spot.equity,
      method: spot.method,
      activeProfile: 'base',
      foldEquityAssumption: spot.foldEquityAssumption,
      chartClasses,
    };
    try {
      const evaluation = evaluateRule(spot.ruleId as RuleId, ruleParams, context);
      recomputedOutcomes = evaluation.outcomes;
      if (canonicalJson(evaluation.outcomes) !== canonicalJson(outcomes)) {
        push(`${prefix}: buttonOutcomes no coinciden con la regla recalculada — ${describeMismatch(outcomes, evaluation.outcomes)}`);
      }
      if (evaluation.sourceType !== spot.sourceType) {
        push(`${prefix}: sourceType=${spot.sourceType} (recalculado ${evaluation.sourceType})`);
      }
      if (canonicalJson(evaluation.metricsPriority) !== canonicalJson(spot.metricsPriority)) {
        push(`${prefix}: metricsPriority=${JSON.stringify(spot.metricsPriority)} (recalculado ${JSON.stringify(evaluation.metricsPriority)})`);
      }
    } catch (err) {
      push(`${prefix}: evaluateRule falló (${err instanceof Error ? err.message : String(err)})`);
    }

    // bluff recomendado exige foldEquityAssumption válido (preflop chart queda fuera: es regla de chart)
    for (const outcome of outcomes) {
      if (!outcome.enabled || outcome.grade !== 'optimal') continue;
      if (outcome.button !== 'bet33' && outcome.button !== 'bet75' && outcome.button !== 'raise') continue;
      const isBluffRule = spot.ruleId === 'R_BLUFF_FE';
      const belowPotOdds = spot.street !== 'preflop' && spot.equity < spot.potOddsRequired;
      if (isBluffRule || belowPotOdds) {
        if (!spot.foldEquityAssumption) {
          push(`${prefix}: bluff recomendado (${outcome.button}) sin foldEquityAssumption`);
        } else if (spot.foldEquityAssumption.minFoldPct < feBreakeven(spot.foldEquityAssumption.riskBB, spot.foldEquityAssumption.potBB)) {
          push(`${prefix}: bluff recomendado con minFoldPct < feBreakeven`);
        }
      }
    }

    // --- Punto 4/5: perfiles ---
    const lessonId = conceptLesson.get(spot.conceptId);
    const expectedProfiles = lessonId ? ALLOWED_PROFILES_BY_LESSON[lessonId] : undefined;
    if (expectedProfiles) {
      if (canonicalJson([...spot.allowedProfiles].sort()) !== canonicalJson([...expectedProfiles].sort())) {
        push(`${prefix}: allowedProfiles=${JSON.stringify(spot.allowedProfiles)} (esperado ${JSON.stringify(expectedProfiles)})`);
      }
      if (!spot.allowedProfiles.includes(spot.initialProfile)) {
        push(`${prefix}: initialProfile "${spot.initialProfile}" fuera de allowedProfiles`);
      }
      const profileKeys = Object.keys(spot.profiles ?? {}).filter((k) => (spot.profiles as Record<string, unknown>)[k] !== undefined);
      for (const profileId of expectedProfiles) {
        if (profileId === 'base') continue;
        if (!profileKeys.includes(profileId)) {
          push(`${prefix}: falta profiles.${profileId} exigido por allowedProfiles`);
        }
      }
      for (const key of profileKeys) {
        if (!expectedProfiles.includes(key as 'calling_station' | 'nit')) {
          push(`${prefix}: profiles.${key} presente pero "${key}" no está permitido en la lección`);
        }
      }
    }
    const profileEntries = (['calling_station', 'nit'] as const)
      .map((key) => [key, spot.profiles?.[key]] as const)
      .filter((entry): entry is readonly ['calling_station' | 'nit', ProfileAdjustment] => entry[1] !== undefined);
    if (profileEntries.length > 0) stats.spotsWithProfiles += 1;
    for (const [profileKey, adjustment] of profileEntries) {
      stats.profileAdjustments += 1;
      stats.sealCounts.ajuste_supuesto += 1;
      const plabel = `${prefix} profiles.${profileKey}`;
      if (adjustment.profile !== profileKey) push(`${plabel}: profile="${adjustment.profile}"`);
      if (adjustment.sourceType !== 'ajuste_supuesto') push(`${plabel}: sourceType debe ser "ajuste_supuesto"`);
      if (adjustment.villainRange === spot.villainRange) {
        push(`${plabel}: villainRange del perfil debe diferir del rango base`);
      }
      for (const err of checkRangeInvariants({
        range: adjustment.villainRange,
        heroHand: spot.heroHand,
        board: spot.board,
        label: `${plabel} villainRange`,
      })) {
        push(err);
      }
      if (!(adjustment.equity >= 0 && adjustment.equity <= 1)) push(`${plabel}: equity fuera de [0,1]`);
      if (!(adjustment.ci95Low <= adjustment.equity + 1e-12 && adjustment.ci95High >= adjustment.equity - 1e-12 && adjustment.ci95High <= 1)) {
        push(`${plabel}: ci95 incoherente`);
      }
      if (adjustment.method === 'mc' && adjustment.samples !== spot.nSimulations) {
        push(`${plabel}: method "mc" exige samples === nSimulations`);
      }
      if (adjustment.method === 'exact' && (adjustment.ci95Low !== adjustment.equity || adjustment.ci95High !== adjustment.equity)) {
        push(`${plabel}: method "exact" exige ci95Low === ci95High === equity`);
      }
      if (verifyEquity) {
        try {
          const recalculated = evaluateEquity({
            heroHand: spot.heroHand,
            board: spot.board,
            villainRange: adjustment.villainRange,
            seed: spot.seed,
            maxSimulations: spot.nSimulations,
          });
          if (recalculated.equity !== adjustment.equity) {
            push(`${plabel}: equity=${adjustment.equity} recalculada=${recalculated.equity}`);
          }
          if (recalculated.ci95Low !== adjustment.ci95Low || recalculated.ci95High !== adjustment.ci95High) {
            push(`${plabel}: ci95 no coincide con el recálculo`);
          }
          if (recalculated.method !== adjustment.method || recalculated.samples !== adjustment.samples) {
            push(`${plabel}: method/samples no coinciden con el recálculo`);
          }
        } catch (err) {
          push(`${plabel}: evaluateEquity falló (${err instanceof Error ? err.message : String(err)})`);
        }
      }
      // recomputar overrides del perfil
      const profileRuleId: RuleId =
        PROFILE_RULE_IDS.includes(concept.ruleId) ? (concept.ruleId as RuleId) : (spot.ruleId as RuleId);
      try {
        const profileEval = evaluateRule(profileRuleId, ruleParams, {
          ...context,
          activeProfile: profileKey,
          equity: adjustment.equity,
          method: adjustment.method,
        });
        const baseOutcomes = recomputedOutcomes ?? outcomes;
        const expectedOverrides = diffOverrides(baseOutcomes, profileEval.outcomes);
        if (canonicalJson(expectedOverrides) !== canonicalJson(adjustment.buttonOverrides)) {
          push(
            `${plabel}: buttonOverrides no coinciden con el recálculo (guardado=${JSON.stringify(adjustment.buttonOverrides)} esperado=${JSON.stringify(expectedOverrides)})`,
          );
        }
      } catch (err) {
        push(`${plabel}: evaluateRule de perfil falló (${err instanceof Error ? err.message : String(err)})`);
      }
    }

    // --- curationExpectation ---
    const spec = concept.variantSpecs.find((v) => v.variantIndex === spot.variantIndex);
    const expectation = spec?.curationExpectation;
    const outcomeBase = recomputedOutcomes ?? outcomes;
    if (expectation?.expectOptimalButton) {
      const button = expectation.expectOptimalButton;
      const outcome = outcomeOf(outcomeBase, button);
      if (!outcome || !outcome.enabled || outcome.grade !== 'optimal' || outcome.isBest !== true) {
        push(
          `${prefix}: curationExpectation expectOptimalButton="${button}" no se cumple (enabled=${String(outcome?.enabled)}, grade=${String(outcome?.grade)}, isBest=${String(outcome?.isBest)}, equity=${spot.equity.toFixed(4)}, potOdds=${spot.potOddsRequired.toFixed(4)})`,
        );
      }
    }
    for (const button of expectation?.expectAcceptableButtons ?? []) {
      const outcome = outcomeOf(outcomeBase, button);
      if (!outcome || !outcome.enabled || outcome.grade !== 'acceptable' || outcome.isBest !== true) {
        push(
          `${prefix}: curationExpectation expectAcceptableButtons "${button}" no se cumple (enabled=${String(outcome?.enabled)}, grade=${String(outcome?.grade)}, isBest=${String(outcome?.isBest)}, equity=${spot.equity.toFixed(4)}, potOdds=${spot.potOddsRequired.toFixed(4)})`,
        );
      }
    }

    // stats
    if (spot.street !== 'preflop') stats.postflopSpots += 1;
    if (SOURCE_TYPES.includes(spot.sourceType)) stats.sealCounts[spot.sourceType] += 1;
    if (lessonId) {
      const lesson = lessons.find((l) => l.id === lessonId);
      const unitId = lesson?.unitId ?? 'unknown';
      stats.unitSpotCounts[unitId] = (stats.unitSpotCounts[unitId] ?? 0) + 1;
    }
  }

  // cobertura exacta: cada concepto con 12 variantes y 408 spots totales
  for (const concept of concepts) {
    const count = conceptSpotCounts.get(concept.id) ?? 0;
    if (count !== 12) push(`concepto "${concept.id}": tiene ${count} spots (esperado 12)`);
    const variants = variantSeen.get(concept.id);
    if (!variants || variants.size !== 12) {
      push(`concepto "${concept.id}": variantes presentes ${variants?.size ?? 0} (esperado 12)`);
    }
  }

  // cero GTO en todo el JSON del currículo
  if (JSON.stringify(curriculum).includes('GTO')) {
    push('currículo: contiene la cadena prohibida "GTO"');
  }

  return { ok: errors.length === 0, errors, stats };
}

function runCli(): void {
  const generatedDir = fileURLToPath(new URL('../src/content/generated/', import.meta.url));
  const curriculumPath = path.join(generatedDir, 'curriculum.json');
  const manifestPath = path.join(generatedDir, 'curriculum.manifest.json');
  const rfiPath = path.join(generatedDir, 'rfi-charts.json');

  if (!existsSync(curriculumPath) || !existsSync(manifestPath) || !existsSync(rfiPath)) {
    console.error('Faltan archivos generados. Ejecutar primero: npm run content:build');
    process.exit(1);
  }

  const curriculumText = readFileSync(curriculumPath, 'utf8');
  const sha256 = createHash('sha256').update(curriculumText, 'utf8').digest('hex');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    sha256?: string;
    counts?: { lessons?: number; concepts?: number; spots?: number };
  };
  const rfiCharts = JSON.parse(readFileSync(rfiPath, 'utf8')) as RfiChartsFile;

  const cliErrors: string[] = [];
  if (manifest.sha256 !== sha256) {
    cliErrors.push(`manifest: sha256=${String(manifest.sha256)} no coincide con el archivo (${sha256})`);
  }

  let curriculum: CurriculumFile;
  try {
    curriculum = parseCurriculum(JSON.parse(curriculumText));
  } catch (err) {
    console.error('CONTENT VALIDATE FAIL — zod:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  initEquityEngine()
    .then(() => {
      const result = validateCurriculum(curriculum, rfiCharts);
      if (manifest.counts?.lessons !== result.stats.lessons ||
          manifest.counts?.concepts !== result.stats.concepts ||
          manifest.counts?.spots !== result.stats.spots) {
        cliErrors.push(
          `manifest: counts=${JSON.stringify(manifest.counts)} no coincide con ${JSON.stringify({
            lessons: result.stats.lessons,
            concepts: result.stats.concepts,
            spots: result.stats.spots,
          })}`,
        );
      }
      const allErrors = [...cliErrors, ...result.errors];
      const ok = allErrors.length === 0;
      console.log(
        `content:validate — lessons=${result.stats.lessons} concepts=${result.stats.concepts} spots=${result.stats.spots} ` +
          `postflop=${result.stats.postflopSpots} spotsWithProfiles=${result.stats.spotsWithProfiles} ` +
          `profileAdjustments=${result.stats.profileAdjustments} errors=${allErrors.length}`,
      );
      console.log(`seals=${JSON.stringify(result.stats.sealCounts)} units=${JSON.stringify(result.stats.unitSpotCounts)}`);
      if (!ok) {
        for (const err of allErrors.slice(0, 30)) console.error(`ERROR: ${err}`);
        process.exit(1);
      }
      console.log(`sha256=${sha256}`);
      process.exit(0);
    })
    .catch((err) => {
      console.error('CONTENT VALIDATE FAIL — initEquityEngine:', err instanceof Error ? err.stack ?? err.message : String(err));
      process.exit(1);
    });
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath && fileURLToPath(import.meta.url) === invokedPath) {
  runCli();
}
