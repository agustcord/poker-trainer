// Catálogo curado de los 34 conceptos × 12 variantes (408 spots) y las 12 lecciones (§4.1 del plan).
// Cada concepto tiene exactamente los IDs literales de §4.1 y 12 tuplas explícitas escritas acá
// (board, mano, posiciones, pozo, apuesta, stack, rango rival, rangos de perfil y parámetros de regla).
// El generador NO inventa rangos ni boards: solo transforma estas tuplas en `Spot` con el motor.
// `curationExpectation` declara qué botón debe resultar óptimo/aceptable según la lección; si la equity
// calculada lo contradice, el validador CI falla y se corrige la tupla (nunca el outcome).

import { formatBB } from '../../engine/metrics';
import type {
  ButtonId,
  ConceptDefinition,
  LessonDefinition,
  Position,
  Street,
  TextureClass,
  VariantSpec,
} from '../../domain/types';
import type { MicroQuestionId } from './copyIds';

// ---------------------------------------------------------------------------
// Rangos rival curados (todos parseables por poker-rangeman y con combos vivos tras bloqueantes)
// ---------------------------------------------------------------------------
export const R_TIGHT_STRONG = 'JJ+,AKs,AKo,AQs';
export const R_MEDIUM = 'TT+,AQs+,AKo,KQo,QJs,JTs,T9s,98s,87s,76s,65s,54s';
export const R_CS_WIDE =
  'TT+,AQs+,AKo,KQo,QJs,JTs,T9s,98s,87s,76s,65s,54s,AJo,ATo,KJo,KTo,QJo,QTo,JTo,' +
  'A2s,A3s,A4s,A5s,A6s,A7s,A8s,A9s,ATs,AJs,K9s,K8s,K7s,K6s,K5s,Q9s,Q8s,Q7s,Q6s,J9s,J8s,J7s,' +
  'T8s,T7s,97s,86s,75s,64s,53s,43s,A9o,A8o,A7o,A6o,A5o,A4o,A3o,A2o,K9o,Q9o,J9o,T9o,98o,87o,76o,65o,54o,' +
  'K4s,K3s,K2s,Q5s,Q4s,Q3s,Q2s,J6s,J5s,J4s,J3s,J2s,T6s,T5s,T4s,T3s,T2s,96s,95s,94s,85s,84s,74s,73s,63s,52s,42s,32s,' +
  'K8o,K7o,K6o,K5o,K4o,Q8o,Q7o,Q6o,Q5o,J8o,J7o,T8o,T7o,97o,86o,75o,64o,53o';
export const R_POLARIZED = 'AA,KK,QQ,77,22,AKs,AQs,KQs,AKo,A5s,A4s,76s,65s,54s';

// Rangos preflop curados (villainRange de spots L1–L3)
const R_PRE_OPEN_UTG = '55+,A2s+,KTs+,QTs+,JTs,T9s,65s,ATo+,KQo';
const R_PRE_OPEN_HJ = '44+,A2s+,K9s+,Q9s+,J9s+,T9s,98s,87s,76s,54s,ATo+,KJo+,QJo';
const R_PRE_3BET = 'QQ+,AKs,AKo,JJ,AQs';

// ---------------------------------------------------------------------------
// Tuplas y builder determinista
// ---------------------------------------------------------------------------
export type RaiseMode = 'none' | 'rfi_25' | 'rfi_2' | 'vs_open' | 'facing_bet';
type Driver = 'valor' | 'pot_odds' | 'fold_equity';
type RangeTier = 'fuerte' | 'medio' | 'debil';
type PosAdv = 'favorece' | 'perjudica' | 'neutral';
type BoardAdv = 'hero' | 'villain' | 'neutral';

export interface TupleInput {
  hand: string; // 4 chars 'KhQd'
  board: string; // '' o concatenación de 3..5 cartas 'Ks7d2c'
  hero: Position;
  villain: Position;
  pot: number;
  call: number;
  stack: number;
  range: string;
  rangeLabel: string;
  texture: TextureClass;
  adv: BoardAdv;
  driver: Driver;
  tier: RangeTier;
  posAdv: PosAdv;
  difficulty: 1 | 2 | 3;
  raiseMode: RaiseMode;
  rule: Record<string, string | number>;
  expect?: ButtonId;
  expectAcceptable?: ButtonId[];
  csRange?: string;
  nitRange?: string;
  fa?: { minFoldPct: number; riskSizing: 'bet33' | 'bet75' };
  history?: string[];
}

function streetOfBoard(board: string): Street {
  const n = board.length;
  if (n === 0) return 'preflop';
  if (n === 6) return 'flop';
  if (n === 8) return 'turn';
  if (n === 10) return 'river';
  throw new Error(`Board con longitud inválida (${n}): "${board}"`);
}

function chunkBoard(board: string): string[] {
  if (board.length === 0) return [];
  const cards: string[] = [];
  for (let i = 0; i < board.length; i += 2) cards.push(board.slice(i, i + 2));
  return cards;
}

function defaultHistory(street: Street, call: number, chartSetId: string | undefined): string[] {
  if (street === 'preflop') {
    if (chartSetId === 'VS_3BET_CALL') return ['Tú abres a 2,5 bb', 'El rival resube a 8 bb'];
    if (chartSetId && (chartSetId.startsWith('VS_OPEN_CALL') || chartSetId === 'THREEBET_VALUE_BLUFF')) {
      return ['El rival abre a 2,5 bb'];
    }
    return ['Todos pasan hasta ti'];
  }
  if (call > 0) return [`El rival apuesta ${formatBB(call)} bb en el ${street}`];
  return [`El rival pasa en el ${street}`];
}

type TupleDefaults = Partial<Omit<TupleInput, 'hand' | 'board' | 'pot' | 'call'>>;
type TupleRequired = Pick<TupleInput, 'hand' | 'board' | 'pot' | 'call'> & Partial<TupleInput>;

function makeBuilder(defaults: TupleDefaults) {
  return (partial: TupleRequired): TupleInput => ({
    hero: 'BTN',
    villain: 'BB',
    stack: 90,
    range: R_MEDIUM,
    rangeLabel: 'range_label_medium',
    texture: 'seca',
    adv: 'neutral',
    driver: 'pot_odds',
    tier: 'medio',
    posAdv: 'neutral',
    difficulty: 2,
    raiseMode: 'facing_bet',
    rule: {},
    ...defaults,
    ...partial,
  });
}

function toVariantSpecs(conceptId: string, tuples: TupleInput[], baseRuleId: string): VariantSpec[] {
  if (tuples.length !== 12) {
    throw new Error(`Concepto ${conceptId}: se esperaban 12 tuplas y hay ${tuples.length}`);
  }
  return tuples.map((t, variantIndex) => {
    if (t.hand.length !== 4) throw new Error(`Concepto ${conceptId} v${variantIndex}: mano inválida "${t.hand}"`);
    const heroHand = [t.hand.slice(0, 2), t.hand.slice(2, 4)];
    const board = chunkBoard(t.board);
    const street = streetOfBoard(t.board);
    const chartSetId = typeof t.rule.chartSetId === 'string' ? t.rule.chartSetId : undefined;
    const params: Record<string, string | number | string[]> = {
      baseRuleId,
      heroHand,
      board,
      heroPosition: t.hero,
      villainPosition: t.villain,
      potTotalAtDecisionBB: t.pot,
      callAmountBB: t.call,
      effectiveStackBB: t.stack,
      villainRange: t.range,
      villainRangeLabelCopyId: t.rangeLabel,
      textureClass: t.texture,
      rangeAdvantageBoard: t.adv,
      expectedDriver: t.driver,
      villainRangeTier: t.tier,
      positionAdvantage: t.posAdv,
      difficulty: t.difficulty,
      raiseMode: t.raiseMode,
      scriptHistory: t.history ?? defaultHistory(street, t.call, chartSetId),
    };
    for (const [key, value] of Object.entries(t.rule)) {
      params[`rule.${key}`] = value;
    }
    if (t.csRange !== undefined) params.csVillainRange = t.csRange;
    if (t.nitRange !== undefined) params.nitVillainRange = t.nitRange;
    if (t.fa !== undefined) {
      params.foldEqMinFoldPct = t.fa.minFoldPct;
      params.foldEqRiskSizing = t.fa.riskSizing;
    }
    const curationExpectation =
      t.expect !== undefined
        ? { expectOptimalButton: t.expect }
        : t.expectAcceptable !== undefined
          ? { expectAcceptableButtons: t.expectAcceptable }
          : undefined;
    if (!curationExpectation) {
      throw new Error(`Concepto ${conceptId} v${variantIndex}: falta curationExpectation`);
    }
    return { variantIndex, params, curationExpectation };
  });
}

interface ConceptMeta {
  id: string;
  titleCopyId: string;
  themeGroup: LessonDefinition['themeGroup'];
  ruleId: string;
  baseRuleId?: string;
  microQuestionId: MicroQuestionId;
  tuples: TupleInput[];
}

function makeConcept(meta: ConceptMeta): ConceptDefinition {
  const baseRuleId = meta.baseRuleId ?? meta.ruleId;
  return {
    id: meta.id,
    titleCopyId: meta.titleCopyId,
    themeGroup: meta.themeGroup,
    ruleId: meta.ruleId,
    microQuestionId: meta.microQuestionId,
    variantSpecs: toVariantSpecs(meta.id, meta.tuples, baseRuleId),
  };
}

// ---------------------------------------------------------------------------
// L1 — Manos y posición (preflop, R_PREFLOP_CHART con sets curados L1)
// ---------------------------------------------------------------------------
const l1 = makeBuilder({
  texture: 'mixta',
  adv: 'neutral',
  driver: 'valor',
  stack: 100,
  range: R_PRE_OPEN_UTG,
  rangeLabel: 'range_label_chart_open',
  raiseMode: 'rfi_25',
  difficulty: 1,
});

function l1Tuple(
  hand: string,
  pos: 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB',
  expect: ButtonId,
  tier: RangeTier,
  posAdv: PosAdv,
  difficulty: 1 | 2 | 3,
): TupleInput {
  const isSb = pos === 'SB';
  return l1({
    hand,
    board: '',
    hero: pos,
    villain: 'BB',
    pot: 1.5,
    call: isSb ? 0.5 : 1,
    stack: 100,
    range: pos === 'UTG' || pos === 'HJ' ? R_PRE_OPEN_UTG : R_PRE_OPEN_HJ,
    expect,
    tier,
    posAdv,
    difficulty,
    raiseMode: isSb ? 'rfi_2' : 'rfi_25',
    rule: { mainAction: 'raise', chartSetId: `L1_OPEN_${pos}` },
  });
}

const C_MANOS_PREMIUM = makeConcept({
  id: 'c-manos-premium',
  titleCopyId: 'title_concept_manos_premium',
  themeGroup: 'preflop',
  ruleId: 'R_PREFLOP_CHART',
  microQuestionId: 'mq_range_strength',
  tuples: [
    l1Tuple('AsAh', 'UTG', 'raise', 'fuerte', 'perjudica', 1),
    l1Tuple('KsKh', 'HJ', 'raise', 'fuerte', 'neutral', 1),
    l1Tuple('QdQc', 'CO', 'raise', 'fuerte', 'favorece', 1),
    l1Tuple('JhJd', 'BTN', 'raise', 'fuerte', 'favorece', 1),
    l1Tuple('TsTc', 'SB', 'raise', 'fuerte', 'neutral', 2),
    l1Tuple('AsKs', 'UTG', 'raise', 'fuerte', 'perjudica', 1),
    l1Tuple('AdKd', 'HJ', 'raise', 'fuerte', 'neutral', 1),
    l1Tuple('AcKh', 'CO', 'raise', 'fuerte', 'favorece', 1),
    l1Tuple('AhQh', 'BTN', 'raise', 'fuerte', 'favorece', 2),
    l1Tuple('AsQd', 'SB', 'raise', 'fuerte', 'neutral', 2),
    l1Tuple('KdKc', 'UTG', 'raise', 'fuerte', 'perjudica', 1),
    l1Tuple('QsQd', 'HJ', 'raise', 'fuerte', 'neutral', 1),
  ],
});

const C_MANOS_JUGABLES = makeConcept({
  id: 'c-manos-jugables',
  titleCopyId: 'title_concept_manos_jugables',
  themeGroup: 'preflop',
  ruleId: 'R_PREFLOP_CHART',
  microQuestionId: 'mq_position',
  tuples: [
    l1Tuple('9s9d', 'UTG', 'raise', 'medio', 'perjudica', 2),
    l1Tuple('8s8d', 'HJ', 'raise', 'medio', 'neutral', 2),
    l1Tuple('7s7d', 'CO', 'raise', 'medio', 'favorece', 2),
    l1Tuple('6s6d', 'BTN', 'raise', 'medio', 'favorece', 2),
    l1Tuple('5s5d', 'SB', 'raise', 'medio', 'neutral', 2),
    l1Tuple('AhJh', 'UTG', 'raise', 'medio', 'perjudica', 2),
    l1Tuple('KsQs', 'HJ', 'raise', 'medio', 'neutral', 2),
    l1Tuple('QsJs', 'CO', 'raise', 'medio', 'favorece', 2),
    l1Tuple('JsTs', 'BTN', 'raise', 'medio', 'favorece', 2),
    l1Tuple('Ts9s', 'SB', 'raise', 'medio', 'neutral', 2),
    l1Tuple('AdJc', 'CO', 'raise', 'medio', 'favorece', 3),
    l1Tuple('KdQc', 'BTN', 'raise', 'medio', 'favorece', 3),
  ],
});

const C_MANOS_DESCARTE = makeConcept({
  id: 'c-manos-descarte',
  titleCopyId: 'title_concept_manos_descarte',
  themeGroup: 'preflop',
  ruleId: 'R_PREFLOP_CHART',
  microQuestionId: 'mq_position',
  tuples: [
    l1Tuple('7s2d', 'UTG', 'fold', 'debil', 'perjudica', 2),
    l1Tuple('8s3d', 'HJ', 'fold', 'debil', 'neutral', 2),
    l1Tuple('9s4d', 'CO', 'fold', 'debil', 'neutral', 2),
    l1Tuple('Ts2d', 'BTN', 'fold', 'debil', 'favorece', 3),
    l1Tuple('Js3d', 'SB', 'fold', 'debil', 'neutral', 3),
    l1Tuple('Qs4d', 'UTG', 'fold', 'debil', 'perjudica', 2),
    l1Tuple('Ks2d', 'HJ', 'fold', 'debil', 'neutral', 2),
    l1Tuple('5s2d', 'CO', 'fold', 'debil', 'neutral', 2),
    l1Tuple('6s3d', 'BTN', 'fold', 'debil', 'favorece', 3),
    l1Tuple('7s4d', 'SB', 'fold', 'debil', 'neutral', 3),
    l1Tuple('8s5d', 'UTG', 'fold', 'debil', 'perjudica', 2),
    l1Tuple('4s2d', 'HJ', 'fold', 'debil', 'neutral', 2),
  ],
});

// ---------------------------------------------------------------------------
// L2 — Apertura RFI por posición (charts auditados rfi-charts.json, nunca BB)
// ---------------------------------------------------------------------------
const l2 = makeBuilder({
  texture: 'mixta',
  adv: 'neutral',
  driver: 'valor',
  stack: 100,
  rangeLabel: 'range_label_chart_open',
  raiseMode: 'rfi_25',
  difficulty: 1,
});

function rfiTuple(
  hand: string,
  pos: 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB',
  expect: ButtonId,
  tier: RangeTier,
  posAdv: PosAdv,
  difficulty: 1 | 2 | 3,
): TupleInput {
  const isSb = pos === 'SB';
  const range =
    pos === 'UTG' ? R_PRE_OPEN_UTG : pos === 'HJ' ? R_PRE_OPEN_HJ : R_PRE_OPEN_UTG;
  return l2({
    hand,
    board: '',
    hero: pos,
    villain: 'BB',
    pot: 1.5,
    call: isSb ? 0.5 : 1,
    stack: 100,
    range,
    expect,
    tier,
    posAdv,
    difficulty,
    raiseMode: isSb ? 'rfi_2' : 'rfi_25',
    rule: { mainAction: 'raise', chartSetId: `RFI_${pos}` },
  });
}

const C_RFI_UTG_HJ = makeConcept({
  id: 'c-rfi-utg-hj',
  titleCopyId: 'title_concept_rfi_utg_hj',
  themeGroup: 'preflop',
  ruleId: 'R_PREFLOP_CHART',
  microQuestionId: 'mq_position',
  tuples: [
    rfiTuple('AsAh', 'UTG', 'raise', 'fuerte', 'perjudica', 1),
    rfiTuple('4s4d', 'HJ', 'raise', 'medio', 'neutral', 2),
    rfiTuple('KsQs', 'UTG', 'raise', 'fuerte', 'perjudica', 2),
    rfiTuple('Ks9s', 'HJ', 'raise', 'medio', 'neutral', 2),
    rfiTuple('Ts9s', 'UTG', 'raise', 'medio', 'perjudica', 2),
    rfiTuple('8s7s', 'HJ', 'raise', 'medio', 'neutral', 2),
    rfiTuple('7s2d', 'UTG', 'fold', 'debil', 'perjudica', 2),
    rfiTuple('Ks3d', 'HJ', 'fold', 'debil', 'neutral', 2),
    rfiTuple('Qs4d', 'UTG', 'fold', 'debil', 'perjudica', 2),
    rfiTuple('Js4d', 'HJ', 'fold', 'debil', 'neutral', 2),
    rfiTuple('8s3d', 'UTG', 'fold', 'debil', 'perjudica', 2),
    rfiTuple('5s2d', 'HJ', 'fold', 'debil', 'neutral', 2),
  ],
});

const C_RFI_CO_BTN = makeConcept({
  id: 'c-rfi-co-btn',
  titleCopyId: 'title_concept_rfi_co_btn',
  themeGroup: 'preflop',
  ruleId: 'R_PREFLOP_CHART',
  microQuestionId: 'mq_position',
  tuples: [
    rfiTuple('AsAh', 'CO', 'raise', 'fuerte', 'favorece', 1),
    rfiTuple('AsAh', 'BTN', 'raise', 'fuerte', 'favorece', 1),
    rfiTuple('KsQs', 'CO', 'raise', 'fuerte', 'favorece', 2),
    rfiTuple('As5s', 'BTN', 'raise', 'medio', 'favorece', 2),
    rfiTuple('7s6s', 'CO', 'raise', 'medio', 'favorece', 2),
    rfiTuple('Ks8s', 'BTN', 'raise', 'medio', 'favorece', 2),
    rfiTuple('KdTc', 'CO', 'raise', 'medio', 'favorece', 3),
    rfiTuple('4s4d', 'BTN', 'raise', 'medio', 'favorece', 2),
    rfiTuple('7s2d', 'CO', 'fold', 'debil', 'neutral', 2),
    rfiTuple('8s3d', 'BTN', 'fold', 'debil', 'neutral', 3),
    rfiTuple('9s3d', 'CO', 'fold', 'debil', 'neutral', 2),
    rfiTuple('Ts2d', 'BTN', 'fold', 'debil', 'neutral', 3),
  ],
});

const C_RFI_SB = makeConcept({
  id: 'c-rfi-sb',
  titleCopyId: 'title_concept_rfi_sb',
  themeGroup: 'preflop',
  ruleId: 'R_PREFLOP_CHART',
  microQuestionId: 'mq_position',
  tuples: [
    rfiTuple('AsAh', 'SB', 'raise', 'fuerte', 'neutral', 1),
    rfiTuple('AsKs', 'SB', 'raise', 'fuerte', 'neutral', 1),
    rfiTuple('As2s', 'SB', 'raise', 'medio', 'neutral', 2),
    rfiTuple('KsTs', 'SB', 'raise', 'medio', 'neutral', 2),
    rfiTuple('Ts9d', 'SB', 'raise', 'medio', 'neutral', 3),
    rfiTuple('6s5s', 'SB', 'raise', 'medio', 'neutral', 2),
    rfiTuple('9s8s', 'SB', 'raise', 'medio', 'neutral', 2),
    rfiTuple('4s4d', 'SB', 'raise', 'medio', 'neutral', 2),
    rfiTuple('7s2d', 'SB', 'fold', 'debil', 'neutral', 2),
    rfiTuple('8s3d', 'SB', 'fold', 'debil', 'neutral', 2),
    rfiTuple('Qs3d', 'SB', 'fold', 'debil', 'neutral', 3),
    rfiTuple('Ts2d', 'SB', 'fold', 'debil', 'neutral', 3),
  ],
});

// ---------------------------------------------------------------------------
// L3 — Defensa vs open, 3bet valor/bluff y fold vs 3bet
// ---------------------------------------------------------------------------
const C_CALL_VS_OPEN = makeConcept({
  id: 'c-call-vs-open',
  titleCopyId: 'title_concept_call_vs_open',
  themeGroup: 'preflop',
  ruleId: 'R_PREFLOP_CHART',
  microQuestionId: 'mq_position',
  tuples: [
    {
      hand: '7s7d', board: '', hero: 'CO', villain: 'UTG', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'medio', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_IP' }, expect: 'call',
    },
    {
      hand: '5s5d', board: '', hero: 'SB', villain: 'CO', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'medio', posAdv: 'perjudica', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_OOP' }, expect: 'call',
    },
    {
      hand: 'AhQh', board: '', hero: 'BTN', villain: 'HJ', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_IP' }, expect: 'call',
    },
    {
      hand: 'KsQs', board: '', hero: 'BB', villain: 'CO', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'perjudica', difficulty: 3, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_OOP' }, expect: 'call',
    },
    {
      hand: 'KsQs', board: '', hero: 'CO', villain: 'UTG', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_IP' }, expect: 'call',
    },
    {
      hand: 'JsTs', board: '', hero: 'SB', villain: 'CO', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'medio', posAdv: 'perjudica', difficulty: 3, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_OOP' }, expect: 'call',
    },
    {
      hand: '9s8s', board: '', hero: 'BTN', villain: 'HJ', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'medio', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_IP' }, expect: 'call',
    },
    {
      hand: '8s7s', board: '', hero: 'BB', villain: 'CO', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'medio', posAdv: 'perjudica', difficulty: 3, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_OOP' }, expect: 'call',
    },
    {
      hand: 'Ks7d', board: '', hero: 'CO', villain: 'UTG', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'debil', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_IP' }, expect: 'fold',
    },
    {
      hand: 'Qs5d', board: '', hero: 'SB', villain: 'CO', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'debil', posAdv: 'perjudica', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_OOP' }, expect: 'fold',
    },
    {
      hand: 'Js4d', board: '', hero: 'BTN', villain: 'HJ', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'debil', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_IP' }, expect: 'fold',
    },
    {
      hand: 'Ts6d', board: '', hero: 'BB', villain: 'CO', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_vs_open', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'debil', posAdv: 'perjudica', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'call', chartSetId: 'VS_OPEN_CALL_OOP' }, expect: 'fold',
    },
  ],
});

const C_3BET_VALOR_BLUFF = makeConcept({
  id: 'c-3bet-valor-bluff',
  titleCopyId: 'title_concept_3bet_valor_bluff',
  themeGroup: 'preflop',
  ruleId: 'R_PREFLOP_CHART',
  microQuestionId: 'mq_drivers',
  tuples: [
    {
      hand: 'AsAh', board: '', hero: 'CO', villain: 'UTG', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'raise',
    },
    {
      hand: 'KsKh', board: '', hero: 'SB', villain: 'CO', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'perjudica', difficulty: 3, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'raise',
    },
    {
      hand: 'QdQc', board: '', hero: 'BTN', villain: 'HJ', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'raise',
    },
    {
      hand: 'AsKs', board: '', hero: 'BB', villain: 'CO', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'perjudica', difficulty: 3, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'raise',
    },
    {
      hand: 'AdKc', board: '', hero: 'CO', villain: 'UTG', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'raise',
    },
    {
      hand: 'As5s', board: '', hero: 'BTN', villain: 'HJ', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'fold_equity', tier: 'debil', posAdv: 'favorece', difficulty: 3, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'raise',
    },
    {
      hand: 'Ah4h', board: '', hero: 'SB', villain: 'CO', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'fold_equity', tier: 'debil', posAdv: 'perjudica', difficulty: 3, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'raise',
    },
    {
      hand: 'QsQd', board: '', hero: 'CO', villain: 'UTG', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'raise',
    },
    {
      hand: 'Qs9d', board: '', hero: 'BTN', villain: 'HJ', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'debil', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'fold',
    },
    {
      hand: 'Js8d', board: '', hero: 'SB', villain: 'CO', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_HJ, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'debil', posAdv: 'perjudica', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'fold',
    },
    {
      hand: 'Ts7d', board: '', hero: 'CO', villain: 'UTG', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'debil', posAdv: 'favorece', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'fold',
    },
    {
      hand: '9s7d', board: '', hero: 'BB', villain: 'CO', pot: 4, call: 2.5, stack: 100,
      range: R_PRE_OPEN_UTG, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'debil', posAdv: 'perjudica', difficulty: 2, raiseMode: 'vs_open',
      rule: { mainAction: 'raise', chartSetId: 'THREEBET_VALUE_BLUFF' }, expect: 'fold',
    },
  ],
});

const C_FOLD_VS_3BET = makeConcept({
  id: 'c-fold-vs-3bet',
  titleCopyId: 'title_concept_fold_vs_3bet',
  themeGroup: 'preflop',
  ruleId: 'R_PREFLOP_CHART',
  microQuestionId: 'mq_drivers',
  tuples: [
    {
      hand: 'AsAh', board: '', hero: 'CO', villain: 'BB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 2, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'call',
    },
    {
      hand: 'KsKh', board: '', hero: 'BTN', villain: 'SB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 2, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'call',
    },
    {
      hand: 'QdQc', board: '', hero: 'HJ', villain: 'BB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'neutral', difficulty: 2, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'call',
    },
    {
      hand: 'JhJd', board: '', hero: 'CO', villain: 'SB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 3, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'call',
    },
    {
      hand: 'AsKs', board: '', hero: 'BTN', villain: 'BB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 2, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'call',
    },
    {
      hand: 'AdKc', board: '', hero: 'CO', villain: 'SB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 3, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'call',
    },
    {
      hand: 'AhQh', board: '', hero: 'BTN', villain: 'BB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'fuerte', posAdv: 'favorece', difficulty: 3, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'call',
    },
    {
      hand: 'As9s', board: '', hero: 'UTG', villain: 'BB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'medio', posAdv: 'perjudica', difficulty: 2, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'fold',
    },
    {
      hand: 'KsQs', board: '', hero: 'HJ', villain: 'SB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'medio', posAdv: 'neutral', difficulty: 2, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'fold',
    },
    {
      hand: 'QsJs', board: '', hero: 'CO', villain: 'BB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'medio', posAdv: 'favorece', difficulty: 2, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'fold',
    },
    {
      hand: 'JsTs', board: '', hero: 'BTN', villain: 'SB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'medio', posAdv: 'favorece', difficulty: 2, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'fold',
    },
    {
      hand: 'Ts9s', board: '', hero: 'BTN', villain: 'BB', pot: 12, call: 5.5, stack: 100,
      range: R_PRE_3BET, rangeLabel: 'range_label_threebet', texture: 'mixta', adv: 'neutral',
      driver: 'valor', tier: 'medio', posAdv: 'favorece', difficulty: 2, raiseMode: 'none',
      rule: { mainAction: 'call', chartSetId: 'VS_3BET_CALL' }, expect: 'fold',
    },
  ],
});

// ---------------------------------------------------------------------------
// L4 — Pot odds (R_POT_ODDS_CALL)
// ---------------------------------------------------------------------------
const l4 = makeBuilder({
  hero: 'BTN',
  villain: 'BB',
  stack: 90,
  range: R_MEDIUM,
  rangeLabel: 'range_label_medium',
  texture: 'seca',
  adv: 'neutral',
  driver: 'pot_odds',
  tier: 'medio',
  posAdv: 'neutral',
  difficulty: 2,
  raiseMode: 'facing_bet',
  rule: { margin: 0.03 },
  csRange: R_CS_WIDE,
  nitRange: R_TIGHT_STRONG,
});

const C_POT_ODDS_CALL_CLARO = makeConcept({
  id: 'c-pot-odds-call-claro',
  titleCopyId: 'title_concept_pot_odds_call_claro',
  themeGroup: 'pot_odds_outs',
  ruleId: 'R_POT_ODDS_CALL',
  microQuestionId: 'mq_drivers',
  tuples: [
    l4({ hand: 'KhQd', board: 'Ks7d2c', pot: 10, call: 2, expect: 'call', tier: 'fuerte', driver: 'pot_odds' }),
    l4({ hand: 'AhKh', board: 'As8c3d', pot: 10, call: 2, expect: 'call', tier: 'fuerte', driver: 'pot_odds' }),
    l4({ hand: 'QdQc', board: 'Qs8d3h', pot: 10, call: 2, expect: 'call', tier: 'fuerte', driver: 'pot_odds' }),
    l4({ hand: 'JhJd', board: 'Ts7c2d', pot: 10, call: 2.5, expect: 'call', tier: 'fuerte', driver: 'valor' }),
    l4({ hand: 'AsKs', board: 'Ah9d4c', pot: 10, call: 2, expect: 'call', tier: 'fuerte', driver: 'valor' }),
    l4({ hand: 'AhTh', board: 'Kh7h2d', pot: 10, call: 2, expect: 'call', tier: 'medio', driver: 'pot_odds' }),
    l4({ hand: 'KsQs', board: 'Qh8d3c', pot: 12, call: 3, expect: 'call', tier: 'fuerte', driver: 'valor' }),
    l4({ hand: '9s9d', board: '8c4h2s', pot: 12, call: 3, expect: 'call', tier: 'fuerte', driver: 'valor' }),
    l4({ hand: 'AdJd', board: 'Ac7s2h', pot: 10, call: 2.5, expect: 'call', tier: 'fuerte', driver: 'valor' }),
    l4({ hand: 'KhJh', board: 'Kd8c3s', pot: 10, call: 2, expect: 'call', tier: 'fuerte', driver: 'valor' }),
    l4({ hand: 'QsJs', board: 'Qd7c2h', pot: 10, call: 2, expect: 'call', tier: 'fuerte', driver: 'valor' }),
    l4({ hand: 'AhQh', board: 'Ad8s3c', pot: 12, call: 3, expect: 'call', tier: 'fuerte', driver: 'valor' }),
  ],
});

const C_POT_ODDS_FOLD_CLARO = makeConcept({
  id: 'c-pot-odds-fold-claro',
  titleCopyId: 'title_concept_pot_odds_fold_claro',
  themeGroup: 'pot_odds_outs',
  ruleId: 'R_POT_ODDS_CALL',
  microQuestionId: 'mq_drivers',
  tuples: [
    l4({ hand: '4h3h', board: 'Ks7d2c', pot: 10, call: 6, expect: 'fold', tier: 'debil' }),
    l4({ hand: 'Jd6c', board: 'AsKh2d', pot: 10, call: 6, expect: 'fold', tier: 'debil' }),
    l4({ hand: '8d5c', board: 'AhKd7s', pot: 10, call: 6, expect: 'fold', tier: 'debil' }),
    l4({ hand: 'Td6c', board: 'AsQh3d', pot: 10, call: 6, expect: 'fold', tier: 'debil' }),
    l4({ hand: 'Jd4c', board: 'Kh8s2d', pot: 10, call: 6, expect: 'fold', tier: 'debil' }),
    l4({ hand: '9d3c', board: 'As7h2s', pot: 10, call: 6, expect: 'fold', tier: 'debil' }),
    l4({ hand: '6d2c', board: 'KhQs8d', pot: 10, call: 6, expect: 'fold', tier: 'debil' }),
    l4({ hand: 'Ts4d', board: 'Ah9c3s', pot: 10, call: 6, expect: 'fold', tier: 'debil' }),
    l4({ hand: '5c3d', board: 'Ks8h2c', pot: 8, call: 6, expect: 'fold', tier: 'debil' }),
    l4({ hand: 'Jd5c', board: 'AsQd7h', pot: 8, call: 6, expect: 'fold', tier: 'debil' }),
    l4({ hand: '8c4d', board: 'Kh9s3c', pot: 8, call: 6, expect: 'fold', tier: 'debil' }),
    l4({ hand: '7c2d', board: 'As8h4s', pot: 8, call: 6, expect: 'fold', tier: 'debil' }),
  ],
});

// Zona límite: pozo 20 y call calibrado para que |equity - potOddsRequired| < 0.03 (banda aceptable).
const C_POT_ODDS_ZONA_LIMITE = makeConcept({
  id: 'c-pot-odds-zona-limite',
  titleCopyId: 'title_concept_pot_odds_zona_limite',
  themeGroup: 'pot_odds_outs',
  ruleId: 'R_POT_ODDS_CALL',
  microQuestionId: 'mq_drivers',
  tuples: [
    l4({ hand: 'Ah5h', board: 'Kh7h2d', pot: 20, call: 24.5, stack: 120, expectAcceptable: ['call', 'fold'] }),
    l4({ hand: '9s8s', board: 'Ts7d2c', pot: 20, call: 17, stack: 120, expectAcceptable: ['call', 'fold'] }),
    l4({ hand: '7h6h', board: '9h4h2c', pot: 20, call: 17.5, stack: 120, expectAcceptable: ['call', 'fold'] }),
    l4({ hand: 'KdQd', board: 'Ah8c3s', pot: 20, call: 11.5, stack: 120, expectAcceptable: ['call', 'fold'] }),
    l4({ hand: '8h7h', board: '9s6d2c', pot: 20, call: 14.5, stack: 120, expectAcceptable: ['call', 'fold'] }),
    l4({ hand: 'Js9s', board: 'Ts8d2c', pot: 20, call: 17.5, stack: 120, expectAcceptable: ['call', 'fold'] }),
    l4({ hand: '6s5s', board: '7d3c2h', pot: 20, call: 9, stack: 120, expectAcceptable: ['call', 'fold'] }),
    l4({ hand: 'AdJd', board: 'Qs8c3h', pot: 20, call: 8.5, stack: 120, expectAcceptable: ['call', 'fold'] }),
    l4({ hand: 'Th9h', board: '8s5d2c', pot: 20, call: 5, stack: 120, expectAcceptable: ['call', 'fold'] }),
    l4({ hand: 'QhJh', board: 'Ks7d2c', pot: 20, call: 8, stack: 120, expectAcceptable: ['call', 'fold'] }),
    l4({ hand: '5s4s', board: '8d6c2h', pot: 20, call: 13.5, stack: 120, expectAcceptable: ['call', 'fold'] }),
    l4({ hand: 'AcTc', board: 'Jd7s2h', pot: 20, call: 11, stack: 120, expectAcceptable: ['call', 'fold'] }),
  ],
});

// ---------------------------------------------------------------------------
// L5 — Outs y equity (R_OUTS_EQUITY)
// ---------------------------------------------------------------------------
const l5 = makeBuilder({
  hero: 'BTN',
  villain: 'BB',
  stack: 90,
  range: R_MEDIUM,
  rangeLabel: 'range_label_medium',
  texture: 'seca',
  adv: 'neutral',
  driver: 'pot_odds',
  tier: 'medio',
  posAdv: 'neutral',
  difficulty: 2,
  raiseMode: 'facing_bet',
  rule: { margin: 0.03 },
  csRange: R_CS_WIDE,
  nitRange: R_TIGHT_STRONG,
});

const C_OUTS_COLOR = makeConcept({
  id: 'c-outs-color',
  titleCopyId: 'title_concept_outs_color',
  themeGroup: 'pot_odds_outs',
  ruleId: 'R_OUTS_EQUITY',
  microQuestionId: 'mq_drivers',
  tuples: [
    l5({ hand: 'AhTh', board: 'Kh7h2d', pot: 10, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'AsTs', board: 'Ks7s2d', pot: 10, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'Ad9d', board: 'Kd7d2c', pot: 10, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'Ac8c', board: 'Kc7c2d', pot: 10, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'Ah5h', board: 'Kh9h3d', pot: 10, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'As6s', board: 'Qs8s3d', pot: 12, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'AdJd', board: 'Qd7d2c', pot: 12, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'Ah4h', board: 'Kh8h3d', pot: 12, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'As5s', board: 'Ks9s4d2h', pot: 12, call: 1.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'AhTh', board: 'Kh7h2d9s', pot: 12, call: 1.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'AsTs', board: 'Ks7s2d9h', pot: 12, call: 1.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'Ad9d', board: 'Kd7d2c5h', pot: 12, call: 1.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
  ],
});

const C_OUTS_ESCALERA_DIRTY = makeConcept({
  id: 'c-outs-escalera-dirty',
  titleCopyId: 'title_concept_outs_escalera_dirty',
  themeGroup: 'pot_odds_outs',
  ruleId: 'R_OUTS_EQUITY',
  microQuestionId: 'mq_drivers',
  tuples: [
    l5({ hand: '9s8s', board: 'Ts7d2c', pot: 10, call: 2.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 8 } }),
    l5({ hand: 'JhTh', board: '9s8d2c', pot: 10, call: 2.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 8 } }),
    l5({ hand: 'QdJd', board: 'Ts9h3c', pot: 10, call: 2.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 8 } }),
    l5({ hand: '7s6s', board: '8d5c2h', pot: 10, call: 2.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 8 } }),
    l5({ hand: '8h7h', board: '9s6d2c', pot: 10, call: 2.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 8 } }),
    l5({ hand: 'Ts9s', board: '8d7c2h', pot: 10, call: 2.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 8 } }),
    l5({ hand: 'Ts9s', board: '8d5c2h', pot: 10, call: 5, expect: 'fold', rule: { margin: 0.03, declaredOuts: 4 } }),
    l5({ hand: 'QhTh', board: 'AsJd3c', pot: 10, call: 7, expect: 'fold', rule: { margin: 0.03, declaredOuts: 4 } }),
    l5({ hand: 'Ad2d', board: 'KhQcJs', pot: 10, call: 6, expect: 'fold', rule: { margin: 0.03, declaredOuts: 4 } }),
    l5({ hand: '5s4s', board: 'Qd9c2h', pot: 10, call: 5, expect: 'fold', rule: { margin: 0.03, declaredOuts: 0 } }),
    l5({ hand: 'JhTh', board: 'As7d2c', pot: 10, call: 5, expect: 'fold', rule: { margin: 0.03, declaredOuts: 0 } }),
    l5({ hand: 'QhJh', board: 'Ks8d2c', pot: 10, call: 5, expect: 'fold', rule: { margin: 0.03, declaredOuts: 0 } }),
  ],
});

const C_REGLA_DOS_Y_CUATRO = makeConcept({
  id: 'c-regla-dos-y-cuatro',
  titleCopyId: 'title_concept_regla_dos_y_cuatro',
  themeGroup: 'pot_odds_outs',
  ruleId: 'R_OUTS_EQUITY',
  microQuestionId: 'mq_drivers',
  tuples: [
    l5({ hand: 'AhTh', board: 'Kh7h2d', pot: 10, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: '9s8s', board: 'Ts7d2c', pot: 10, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 8 } }),
    l5({ hand: 'AsTs', board: 'Ks7s2d9h', pot: 12, call: 1.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: 'KdQd', board: 'JhTh2c', pot: 10, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 8 } }),
    l5({ hand: 'AhKh', board: 'Qh9h3d', pot: 10, call: 2.5, expect: 'call', rule: { margin: 0.03, declaredOuts: 9 } }),
    l5({ hand: '7s6s', board: '8d5c2h', pot: 10, call: 2, expect: 'call', rule: { margin: 0.03, declaredOuts: 8 } }),
    l5({ hand: 'Ts9s', board: '8d5c2h', pot: 10, call: 5, expect: 'fold', rule: { margin: 0.03, declaredOuts: 0 } }),
    l5({ hand: '5s4s', board: 'Qd9c2h', pot: 10, call: 5, expect: 'fold', rule: { margin: 0.03, declaredOuts: 0 } }),
    l5({ hand: 'Jd6c', board: 'AsKh2d', pot: 10, call: 5, expect: 'fold', rule: { margin: 0.03, declaredOuts: 0 } }),
    l5({ hand: '8h7h', board: 'QsJd3c', pot: 10, call: 5, expect: 'fold', rule: { margin: 0.03, declaredOuts: 0 } }),
    l5({ hand: '6d5d', board: 'AhKc2s9d', pot: 12, call: 5, expect: 'fold', rule: { margin: 0.03, declaredOuts: 0 } }),
    l5({ hand: '4h3h', board: 'KsQd7c2h', pot: 12, call: 5, expect: 'fold', rule: { margin: 0.03, declaredOuts: 0 } }),
  ],
});

// ---------------------------------------------------------------------------
// L6 — SPR y compromiso (R_SPR_COMMIT)
// ---------------------------------------------------------------------------
const l6 = makeBuilder({
  hero: 'BTN',
  villain: 'BB',
  stack: 40,
  range: R_MEDIUM,
  rangeLabel: 'range_label_medium',
  texture: 'seca',
  adv: 'neutral',
  driver: 'valor',
  tier: 'fuerte',
  posAdv: 'neutral',
  difficulty: 2,
  raiseMode: 'facing_bet',
  rule: { callThreshold: 0.35, foldThreshold: 0.3 },
  csRange: R_CS_WIDE,
  nitRange: R_TIGHT_STRONG,
});

const C_SPR_BAJO_VALOR = makeConcept({
  id: 'c-spr-bajo-valor',
  titleCopyId: 'title_concept_spr_bajo_valor',
  themeGroup: 'spr',
  ruleId: 'R_SPR_COMMIT',
  microQuestionId: 'mq_drivers',
  tuples: [
    l6({ hand: 'KhQd', board: 'Ks7d2c', pot: 20, call: 6, stack: 40, expect: 'call' }),
    l6({ hand: 'AhKh', board: 'As8c3d', pot: 20, call: 6, stack: 40, expect: 'call' }),
    l6({ hand: 'QdQc', board: 'Qs8d3h', pot: 20, call: 6, stack: 40, expect: 'call', hero: 'CO', villain: 'BB' }),
    l6({ hand: 'JhJd', board: 'Ts7c2d', pot: 20, call: 6, stack: 40, expect: 'call' }),
    l6({ hand: 'AsKs', board: 'Ah9d4c', pot: 20, call: 6, stack: 40, expect: 'call' }),
    l6({ hand: 'KsQs', board: 'Qh8d3c', pot: 20, call: 6, stack: 40, expect: 'call', hero: 'CO', villain: 'BB' }),
    l6({ hand: '9s9d', board: '8c4h2s', pot: 20, call: 6, stack: 40, expect: 'call' }),
    l6({ hand: 'AdJd', board: 'Ac7s2h', pot: 20, call: 6, stack: 40, expect: 'call' }),
    l6({ hand: 'KhJh', board: 'Kd8c3s', pot: 20, call: 6, stack: 40, expect: 'call' }),
    l6({ hand: 'QsJs', board: 'Qd7c2h', pot: 20, call: 6, stack: 40, expect: 'call' }),
    l6({ hand: 'AhQh', board: 'Ad8s3c', pot: 20, call: 6, stack: 40, expect: 'call', hero: 'CO', villain: 'BB' }),
    l6({ hand: 'KdKc', board: 'Jh7s2d', pot: 20, call: 6, stack: 40, expect: 'call' }),
  ],
});

const C_SPR_ALTO_CAUTELA = makeConcept({
  id: 'c-spr-alto-cautela',
  titleCopyId: 'title_concept_spr_alto_cautela',
  themeGroup: 'spr',
  ruleId: 'R_SPR_COMMIT',
  microQuestionId: 'mq_drivers',
  tuples: [
    l6({ hand: '4h3h', board: 'Ks7d2c', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil' }),
    l6({ hand: 'Jd6c', board: 'AsKh2d', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil' }),
    l6({ hand: '8d5c', board: 'AhKd7s', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil', hero: 'CO', villain: 'BB' }),
    l6({ hand: 'Td6c', board: 'AsQh3d', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil' }),
    l6({ hand: 'Jd4c', board: 'Kh8s2d', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil' }),
    l6({ hand: '9d3c', board: 'As7h2s', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil', hero: 'CO', villain: 'BB' }),
    l6({ hand: '6d2c', board: 'KhQs8d', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil' }),
    l6({ hand: 'Ts4d', board: 'Ah9c3s', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil' }),
    l6({ hand: '5c3d', board: 'Ks8h2c', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil', hero: 'CO', villain: 'BB' }),
    l6({ hand: 'Jd5c', board: 'AsQd7h', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil' }),
    l6({ hand: '8c4d', board: 'Kh9s3c', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil' }),
    l6({ hand: '7c2d', board: 'As8h4s', pot: 6, call: 2, stack: 90, expect: 'fold', tier: 'debil', hero: 'CO', villain: 'BB' }),
  ],
});

const C_SPR_COMPROMISO = makeConcept({
  id: 'c-spr-compromiso',
  titleCopyId: 'title_concept_spr_compromiso',
  themeGroup: 'spr',
  ruleId: 'R_SPR_COMMIT',
  microQuestionId: 'mq_drivers',
  tuples: [
    l6({ hand: 'KhQd', board: 'Ks7d2c', pot: 14, call: 4, stack: 45, expect: 'call' }),
    l6({ hand: 'AhTh', board: 'Kh7h2d', pot: 14, call: 4, stack: 45, expect: 'call', tier: 'medio' }),
    l6({ hand: '9s9d', board: '8c4h2s', pot: 14, call: 4, stack: 45, expect: 'call' }),
    l6({ hand: 'JhTh', board: 'Ts7d2c', pot: 14, call: 4, stack: 45, expect: 'call' }),
    l6({ hand: 'AsKs', board: 'Ah9d4c', pot: 14, call: 4, stack: 45, expect: 'call' }),
    l6({ hand: 'QsQd', board: 'Qh8d3c', pot: 14, call: 4, stack: 45, expect: 'call', hero: 'CO', villain: 'BB' }),
    l6({ hand: 'AdJd', board: 'Ac7s2h', pot: 14, call: 4, stack: 45, expect: 'call' }),
    l6({ hand: '8s8d', board: '6c4h2s', pot: 14, call: 4, stack: 45, expect: 'call' }),
    l6({ hand: 'KhJh', board: 'Kd8c3s', pot: 14, call: 4, stack: 45, expect: 'call' }),
    l6({ hand: 'QsJs', board: 'Qd7c2h', pot: 14, call: 4, stack: 45, expect: 'call' }),
    l6({ hand: 'AhQh', board: 'Ad8s3c', pot: 14, call: 4, stack: 45, expect: 'call', hero: 'CO', villain: 'BB' }),
    l6({ hand: 'KdKc', board: 'Jh7s2d', pot: 14, call: 4, stack: 45, expect: 'call' }),
  ],
});

// ---------------------------------------------------------------------------
// L7 — Rango y textura (R_RANGE_TEXTURE / R_CBET_SIZE)
// ---------------------------------------------------------------------------
const l7 = makeBuilder({
  hero: 'BTN',
  villain: 'BB',
  stack: 85,
  range: R_MEDIUM,
  rangeLabel: 'range_label_medium',
  texture: 'seca',
  adv: 'neutral',
  driver: 'valor',
  tier: 'fuerte',
  posAdv: 'neutral',
  difficulty: 2,
  raiseMode: 'none',
  rule: {},
  csRange: R_CS_WIDE,
  nitRange: R_TIGHT_STRONG,
});

const C_VENTAJA_RANGO_BOARD_SECO = makeConcept({
  id: 'c-ventaja-rango-board-seco',
  titleCopyId: 'title_concept_ventaja_rango_board_seco',
  themeGroup: 'cbet_texturas',
  ruleId: 'R_RANGE_TEXTURE',
  microQuestionId: 'mq_texture',
  tuples: [
    l7({ hand: 'KhQd', board: 'Ks7d2c', pot: 6, call: 0, adv: 'hero', expect: 'bet33', rule: { margin: 0.03, extraCaution: 0.02 } }),
    l7({ hand: 'AsKd', board: 'Ah6c2d', pot: 6, call: 0, adv: 'hero', expect: 'bet33', rule: { margin: 0.03, extraCaution: 0.02 } }),
    l7({ hand: 'QhQc', board: 'Qd8s3c', pot: 6, call: 0, adv: 'hero', expect: 'bet33', hero: 'CO', villain: 'BB', rule: { margin: 0.03, extraCaution: 0.02 } }),
    l7({ hand: 'JhJs', board: 'Jc7d2s', pot: 6, call: 0, adv: 'hero', expect: 'bet33', rule: { margin: 0.03, extraCaution: 0.02 } }),
    l7({ hand: 'ThTd', board: 'Ts6d3c', pot: 6, call: 0, adv: 'hero', expect: 'bet33', rule: { margin: 0.03, extraCaution: 0.02 } }),
    l7({ hand: 'KsKd', board: 'Kh7s2d', pot: 6, call: 0, adv: 'hero', expect: 'bet33', hero: 'CO', villain: 'BB', rule: { margin: 0.03, extraCaution: 0.02 } }),
    l7({ hand: 'AhAc', board: 'Ad7c3h', pot: 6, call: 0, adv: 'hero', expect: 'bet33', rule: { margin: 0.03, extraCaution: 0.02 } }),
    l7({ hand: 'QhQd', board: 'Qs6c2h', pot: 6, call: 0, adv: 'hero', expect: 'bet33', rule: { margin: 0.03, extraCaution: 0.02 } }),
    l7({ hand: 'JhJs', board: 'Jd8c3s', pot: 6, call: 0, adv: 'hero', expect: 'bet33', rule: { margin: 0.03, extraCaution: 0.02 } }),
    l7({ hand: 'TsTd', board: 'Tc7h2d', pot: 6, call: 0, adv: 'hero', expect: 'bet33', rule: { margin: 0.03, extraCaution: 0.02 } }),
    l7({ hand: 'KhKs', board: 'Kd6s2c', pot: 6, call: 0, adv: 'hero', expect: 'bet33', rule: { margin: 0.03, extraCaution: 0.02 } }),
    l7({ hand: 'AhAs', board: 'Ac8d3h', pot: 6, call: 0, adv: 'hero', expect: 'bet33', rule: { margin: 0.03, extraCaution: 0.02 } }),
  ],
});

const C_BOARD_MOJADO_EQUITY = makeConcept({
  id: 'c-board-mojado-equity',
  titleCopyId: 'title_concept_board_mojado_equity',
  themeGroup: 'cbet_texturas',
  ruleId: 'R_RANGE_TEXTURE',
  microQuestionId: 'mq_texture',
  tuples: [
    l7({ hand: 'AhTh', board: 'KhQh7d', pot: 10, call: 2, texture: 'mojada', adv: 'villain', expect: 'call', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
    l7({ hand: '9h9c', board: '9s8s4d', pot: 10, call: 2, texture: 'mojada', adv: 'villain', expect: 'call', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
    l7({ hand: 'JsJd', board: 'JhTh6c', pot: 10, call: 2, texture: 'mojada', adv: 'villain', expect: 'call', hero: 'CO', villain: 'BB', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
    l7({ hand: 'QhQc', board: 'QdJs9h', pot: 10, call: 2, texture: 'mojada', adv: 'villain', expect: 'call', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
    l7({ hand: 'ThTc', board: 'Ts9d6s', pot: 10, call: 2, texture: 'mojada', adv: 'villain', expect: 'call', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
    l7({ hand: 'AsAc', board: 'AhKh5d', pot: 10, call: 2, texture: 'mojada', adv: 'villain', expect: 'call', hero: 'CO', villain: 'BB', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
    l7({ hand: '4c3c', board: 'KhQh7d', pot: 10, call: 4, texture: 'mojada', adv: 'villain', expect: 'fold', tier: 'debil', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
    l7({ hand: '6d2c', board: '9s8s4d', pot: 10, call: 4, texture: 'mojada', adv: 'villain', expect: 'fold', tier: 'debil', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
    l7({ hand: '7d2c', board: 'JhTh6c', pot: 10, call: 4, texture: 'mojada', adv: 'villain', expect: 'fold', tier: 'debil', hero: 'CO', villain: 'BB', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
    l7({ hand: '5c2d', board: 'QdJs9h', pot: 10, call: 4, texture: 'mojada', adv: 'villain', expect: 'fold', tier: 'debil', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
    l7({ hand: '4c2d', board: 'Ts9d6s', pot: 10, call: 4, texture: 'mojada', adv: 'villain', expect: 'fold', tier: 'debil', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
    l7({ hand: '7c2d', board: 'KcQc6h', pot: 10, call: 4, texture: 'mojada', adv: 'villain', expect: 'fold', tier: 'debil', hero: 'CO', villain: 'BB', rule: { margin: 0.03, extraCaution: 0.02 }, raiseMode: 'facing_bet' }),
  ],
});

const C_TAMANO_SEGUN_TEXTURA = makeConcept({
  id: 'c-tamano-segun-textura',
  titleCopyId: 'title_concept_tamano_segun_textura',
  themeGroup: 'cbet_texturas',
  ruleId: 'R_CBET_SIZE',
  microQuestionId: 'mq_texture',
  tuples: [
    l7({ hand: 'KhQd', board: 'Ks7d2c', pot: 8, call: 0, stack: 84, texture: 'seca', expect: 'bet33' }),
    l7({ hand: 'AsKd', board: 'Ah6c2d', pot: 8, call: 0, stack: 84, texture: 'seca', expect: 'bet33' }),
    l7({ hand: 'QhQc', board: 'Qd8s3c', pot: 8, call: 0, stack: 84, texture: 'seca', expect: 'bet33', hero: 'CO', villain: 'BB' }),
    l7({ hand: 'JhJs', board: 'Jc7d2s', pot: 8, call: 0, stack: 84, texture: 'seca', expect: 'bet33' }),
    l7({ hand: 'ThTd', board: 'Ts6d3c', pot: 8, call: 0, stack: 84, texture: 'seca', expect: 'bet33' }),
    l7({ hand: 'KsKd', board: 'Kh7s2d', pot: 8, call: 0, stack: 84, texture: 'seca', expect: 'bet33', hero: 'CO', villain: 'BB' }),
    l7({ hand: 'AhTh', board: 'KhQh7d', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75' }),
    l7({ hand: '9h9c', board: '9s8s4d', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75' }),
    l7({ hand: 'JsJd', board: 'JhTh6c', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', hero: 'CO', villain: 'BB' }),
    l7({ hand: 'QhQc', board: 'QdJs9h', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75' }),
    l7({ hand: 'ThTc', board: 'Ts9d6s', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75' }),
    l7({ hand: 'AsAc', board: 'AhKh5d', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', hero: 'CO', villain: 'BB' }),
  ],
});

// ---------------------------------------------------------------------------
// L8 — Cbet valor y bluff (R_CBET_SIZE / R_BLUFF_FE)
// ---------------------------------------------------------------------------
const l8 = makeBuilder({
  hero: 'BTN',
  villain: 'BB',
  stack: 85,
  range: R_MEDIUM,
  rangeLabel: 'range_label_medium',
  texture: 'seca',
  adv: 'neutral',
  driver: 'valor',
  tier: 'fuerte',
  posAdv: 'neutral',
  difficulty: 2,
  raiseMode: 'none',
  rule: {},
  csRange: R_CS_WIDE,
  nitRange: R_TIGHT_STRONG,
});

const C_CBET_VALOR_SECO = makeConcept({
  id: 'c-cbet-valor-seco',
  titleCopyId: 'title_concept_cbet_valor_seco',
  themeGroup: 'cbet_texturas',
  ruleId: 'R_CBET_SIZE',
  microQuestionId: 'mq_drivers',
  tuples: [
    l8({ hand: 'KhQd', board: 'Ks7d2c', pot: 6, call: 0, stack: 88, expect: 'bet33' }),
    l8({ hand: 'AsKd', board: 'Ah6c2d', pot: 6, call: 0, stack: 88, expect: 'bet33' }),
    l8({ hand: 'QhQc', board: 'Qd8s3c', pot: 6, call: 0, stack: 88, expect: 'bet33', hero: 'CO', villain: 'BB' }),
    l8({ hand: 'JhJs', board: 'Jc7d2s', pot: 6, call: 0, stack: 88, expect: 'bet33' }),
    l8({ hand: 'ThTd', board: 'Ts6d3c', pot: 6, call: 0, stack: 88, expect: 'bet33' }),
    l8({ hand: 'KsKd', board: 'Kh7s2d', pot: 6, call: 0, stack: 88, expect: 'bet33', hero: 'CO', villain: 'BB' }),
    l8({ hand: 'AhAs', board: 'Ad7c3h', pot: 6, call: 0, stack: 88, expect: 'bet33' }),
    l8({ hand: 'QhQd', board: 'Qs6c2h', pot: 6, call: 0, stack: 88, expect: 'bet33' }),
    l8({ hand: 'JhJs', board: 'Jd8c3s', pot: 6, call: 0, stack: 88, expect: 'bet33', hero: 'CO', villain: 'BB' }),
    l8({ hand: 'TsTd', board: 'Tc7h2d', pot: 6, call: 0, stack: 88, expect: 'bet33' }),
    l8({ hand: 'KhKs', board: 'Kd6s2c', pot: 6, call: 0, stack: 88, expect: 'bet33' }),
    l8({ hand: 'AhAs', board: 'Ac8d3h', pot: 6, call: 0, stack: 88, expect: 'bet33', hero: 'CO', villain: 'BB' }),
  ],
});

const C_CBET_BLUFF_SECO = makeConcept({
  id: 'c-cbet-bluff-seco',
  titleCopyId: 'title_concept_cbet_bluff_seco',
  themeGroup: 'cbet_texturas',
  ruleId: 'R_BLUFF_FE',
  microQuestionId: 'mq_drivers',
  tuples: [
    l8({ hand: '4h3h', board: 'Ks7d2c', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
    l8({ hand: '5d4c', board: 'AsKh2d', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
    l8({ hand: '6c5d', board: 'Qh9s3d', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', hero: 'CO', villain: 'BB', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
    l8({ hand: '7d2c', board: 'AhKd8s', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
    l8({ hand: '8c3d', board: 'KhQd7s', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
    l8({ hand: '9d4c', board: 'AsJh2d', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', hero: 'CO', villain: 'BB', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
    l8({ hand: 'Td2c', board: 'Kh8s4d', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
    l8({ hand: 'Jd3c', board: 'As7h2s', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
    l8({ hand: 'Qd4c', board: 'Kh9s3d', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', hero: 'CO', villain: 'BB', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
    l8({ hand: 'Ks2d', board: 'Ah7c3s', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
    l8({ hand: '6h3h', board: 'Qs7d2c', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
    l8({ hand: '5h2h', board: 'Ad8c3s', pot: 10, call: 0, stack: 85, expect: 'bet33', driver: 'fold_equity', tier: 'debil', hero: 'CO', villain: 'BB', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33' }, fa: { minFoldPct: 0.45, riskSizing: 'bet33' } }),
  ],
});

const C_CBET_MOJADA_PROTECCION = makeConcept({
  id: 'c-cbet-mojada-proteccion',
  titleCopyId: 'title_concept_cbet_mojada_proteccion',
  themeGroup: 'cbet_texturas',
  ruleId: 'R_CBET_SIZE',
  microQuestionId: 'mq_texture',
  tuples: [
    l8({ hand: 'AhTh', board: 'KhQh7d', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', rule: { smallBetBadWet: 'true' } }),
    l8({ hand: '9h9c', board: '9s8s4d', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', rule: { smallBetBadWet: 'true' } }),
    l8({ hand: 'JsJd', board: 'JhTh6c', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', hero: 'CO', villain: 'BB', rule: { smallBetBadWet: 'true' } }),
    l8({ hand: 'QhQc', board: 'QdJs9h', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', rule: { smallBetBadWet: 'true' } }),
    l8({ hand: 'ThTc', board: 'Ts9d6s', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', rule: { smallBetBadWet: 'true' } }),
    l8({ hand: 'AsAc', board: 'AhKh5d', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', hero: 'CO', villain: 'BB', rule: { smallBetBadWet: 'true' } }),
    l8({ hand: 'KdQc', board: 'KhQh7d', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', rule: { smallBetBadWet: 'true' } }),
    l8({ hand: '8h8c', board: '9s8s4d', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', rule: { smallBetBadWet: 'true' } }),
    l8({ hand: 'JdJc', board: 'JhTh6c', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', hero: 'CO', villain: 'BB', rule: { smallBetBadWet: 'true' } }),
    l8({ hand: 'QsQh', board: 'QdJs9h', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', rule: { smallBetBadWet: 'true' } }),
    l8({ hand: 'TdTh', board: 'Ts9d6s', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', rule: { smallBetBadWet: 'true' } }),
    l8({ hand: 'AdAc', board: 'AhKh5d', pot: 8, call: 0, stack: 84, texture: 'mojada', expect: 'bet75', hero: 'CO', villain: 'BB', rule: { smallBetBadWet: 'true' } }),
  ],
});

// ---------------------------------------------------------------------------
// L9 — Defensa postflop (R_POT_ODDS_CALL / R_SPR_COMMIT)
// ---------------------------------------------------------------------------
const l9 = makeBuilder({
  hero: 'BTN',
  villain: 'BB',
  stack: 85,
  range: R_MEDIUM,
  rangeLabel: 'range_label_medium',
  texture: 'seca',
  adv: 'neutral',
  driver: 'pot_odds',
  tier: 'medio',
  posAdv: 'neutral',
  difficulty: 2,
  raiseMode: 'facing_bet',
  rule: { margin: 0.03 },
  csRange: R_CS_WIDE,
  nitRange: R_TIGHT_STRONG,
});

const C_DEFENSA_CBET_POR_ODDS = makeConcept({
  id: 'c-defensa-cbet-por-odds',
  titleCopyId: 'title_concept_defensa_cbet_por_odds',
  themeGroup: 'turn_river',
  ruleId: 'R_POT_ODDS_CALL',
  microQuestionId: 'mq_drivers',
  tuples: [
    l9({ hand: 'KhQd', board: 'Ks7d2c', pot: 8, call: 2, expect: 'call', tier: 'fuerte' }),
    l9({ hand: 'AhTh', board: 'Kh7h2d', pot: 8, call: 2, expect: 'call', tier: 'medio' }),
    l9({ hand: '9s9d', board: '8c4h2s', pot: 8, call: 2, expect: 'call', tier: 'fuerte' }),
    l9({ hand: 'AsKs', board: 'Ah9d4c', pot: 8, call: 2, expect: 'call', tier: 'fuerte', hero: 'CO', villain: 'BB' }),
    l9({ hand: 'QhQc', board: 'Qd8s3c', pot: 8, call: 2, expect: 'call', tier: 'fuerte' }),
    l9({ hand: 'JsJd', board: 'JhTh6c', pot: 8, call: 2, expect: 'call', tier: 'fuerte' }),
    l9({ hand: 'ThTc', board: 'Ts9d6s', pot: 8, call: 2, expect: 'call', tier: 'fuerte' }),
    l9({ hand: 'KhQd', board: 'Ks7d2c9h', pot: 10, call: 2.5, expect: 'call', tier: 'fuerte' }),
    l9({ hand: '4c3c', board: 'KhQh7d', pot: 10, call: 5, expect: 'fold', tier: 'debil' }),
    l9({ hand: '6d2c', board: '9s8s4d', pot: 10, call: 5, expect: 'fold', tier: 'debil' }),
    l9({ hand: '7d2c', board: 'JhTh6c', pot: 10, call: 5, expect: 'fold', tier: 'debil', hero: 'CO', villain: 'BB' }),
    l9({ hand: '5c2d', board: 'QdJs9h', pot: 10, call: 5, expect: 'fold', tier: 'debil' }),
  ],
});

const C_BLUFF_CATCHER_ACOTADO = makeConcept({
  id: 'c-bluff-catcher-acotado',
  titleCopyId: 'title_concept_bluff_catcher_acotado',
  themeGroup: 'turn_river',
  ruleId: 'R_POT_ODDS_CALL',
  microQuestionId: 'mq_range_strength',
  tuples: [
    l9({ hand: 'ThTs', board: 'Kd8c3s', pot: 10, call: 3, expect: 'call', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio' }),
    l9({ hand: '9h9s', board: 'Ah7d2c', pot: 10, call: 3, expect: 'call', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio' }),
    l9({ hand: 'ThTs', board: 'Qd6s2c', pot: 10, call: 3, expect: 'call', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio', hero: 'CO', villain: 'BB' }),
    l9({ hand: '9h9s', board: 'Js7d3c', pot: 10, call: 3, expect: 'call', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio' }),
    l9({ hand: '8h8s', board: 'Td6c2s', pot: 10, call: 3, expect: 'call', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio' }),
    l9({ hand: 'ThTs', board: 'Kc9d4s', pot: 10, call: 3, expect: 'call', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio', hero: 'CO', villain: 'BB' }),
    l9({ hand: '5h5d', board: 'As8c2h', pot: 10, call: 14, expect: 'fold', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio' }),
    l9({ hand: '6h6d', board: 'Kd8c3s', pot: 10, call: 14, expect: 'fold', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio' }),
    l9({ hand: '5h5d', board: 'Kc9d4s', pot: 10, call: 14, expect: 'fold', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio', hero: 'CO', villain: 'BB' }),
    l9({ hand: '6h6d', board: 'Ad9c4s', pot: 10, call: 14, expect: 'fold', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio' }),
    l9({ hand: '7h7d', board: 'Kd6c3s', pot: 10, call: 14, expect: 'fold', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio' }),
    l9({ hand: '5h5d', board: 'Ac9d4s', pot: 10, call: 14, expect: 'fold', range: R_POLARIZED, rangeLabel: 'range_label_polarized', adv: 'villain', tier: 'medio', hero: 'CO', villain: 'BB' }),
  ],
});

const C_SUBIR_POR_VALOR_VS_ODDS = makeConcept({
  id: 'c-subir-por-valor-vs-odds',
  titleCopyId: 'title_concept_subir_por_valor_vs_odds',
  themeGroup: 'turn_river',
  ruleId: 'R_SPR_COMMIT',
  microQuestionId: 'mq_drivers',
  tuples: [
    l9({ hand: 'KhQd', board: 'Ks7d2c', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
    l9({ hand: 'AhKh', board: 'As8c3d', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
    l9({ hand: 'QdQc', board: 'Qs8d3h', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', hero: 'CO', villain: 'BB', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
    l9({ hand: 'JhJd', board: 'Ts7c2d', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
    l9({ hand: 'AsKs', board: 'Ah9d4c', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
    l9({ hand: 'KsQs', board: 'Qh8d3c', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', hero: 'CO', villain: 'BB', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
    l9({ hand: '9s9d', board: '8c4h2s', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
    l9({ hand: 'AdJd', board: 'Ac7s2h', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
    l9({ hand: 'KhJh', board: 'Kd8c3s', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
    l9({ hand: 'QsJs', board: 'Qd7c2h', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
    l9({ hand: 'AhQh', board: 'Ad8s3c', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', hero: 'CO', villain: 'BB', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
    l9({ hand: 'KdKc', board: 'Jh7s2d', pot: 20, call: 5, stack: 40, expect: 'raise', tier: 'fuerte', rule: { callThreshold: 0.4, foldThreshold: 0.35, sprCommitBelow: 3 } }),
  ],
});

// ---------------------------------------------------------------------------
// L10 — Turn y river acotado (R_CBET_SIZE / R_POT_ODDS_CALL / R_RIVER_EXACT)
// ---------------------------------------------------------------------------
const l10 = makeBuilder({
  hero: 'BTN',
  villain: 'BB',
  stack: 80,
  range: R_MEDIUM,
  rangeLabel: 'range_label_medium',
  texture: 'seca',
  adv: 'neutral',
  driver: 'valor',
  tier: 'fuerte',
  posAdv: 'neutral',
  difficulty: 3,
  raiseMode: 'none',
  rule: {},
  csRange: R_CS_WIDE,
  nitRange: R_TIGHT_STRONG,
});

const C_TURN_VALOR_DELGADO = makeConcept({
  id: 'c-turn-valor-delgado',
  titleCopyId: 'title_concept_turn_valor_delgado',
  themeGroup: 'turn_river',
  ruleId: 'R_CBET_SIZE',
  microQuestionId: 'mq_drivers',
  tuples: [
    l10({ hand: 'KhQd', board: 'Ks7d2c9h', pot: 8, call: 0, texture: 'seca', expect: 'bet33' }),
    l10({ hand: 'AsKd', board: 'Ah6c2d8s', pot: 8, call: 0, texture: 'seca', expect: 'bet33' }),
    l10({ hand: 'QhQc', board: 'Qd8s3c4h', pot: 8, call: 0, texture: 'seca', expect: 'bet33', hero: 'CO', villain: 'BB' }),
    l10({ hand: 'JhJs', board: 'Jc7d2s9h', pot: 8, call: 0, texture: 'seca', expect: 'bet33' }),
    l10({ hand: 'ThTd', board: 'Ts6d3c8h', pot: 8, call: 0, texture: 'seca', expect: 'bet33' }),
    l10({ hand: 'KsKd', board: 'Kh7s2d4c', pot: 8, call: 0, texture: 'seca', expect: 'bet33', hero: 'CO', villain: 'BB' }),
    l10({ hand: 'AhAs', board: 'Ad7c3h9s', pot: 8, call: 0, texture: 'seca', expect: 'bet33' }),
    l10({ hand: 'QhQd', board: 'Qs6c2h8d', pot: 8, call: 0, texture: 'seca', expect: 'bet33' }),
    l10({ hand: 'AhTh', board: 'KhQh7d2c', pot: 8, call: 0, texture: 'mojada', expect: 'bet75' }),
    l10({ hand: '9h9c', board: '9s8s4d3h', pot: 8, call: 0, texture: 'mojada', expect: 'bet75' }),
    l10({ hand: 'JsJd', board: 'JhTh6c2d', pot: 8, call: 0, texture: 'mojada', expect: 'bet75', hero: 'CO', villain: 'BB' }),
    l10({ hand: 'QhQc', board: 'QdJs9h4c', pot: 8, call: 0, texture: 'mojada', expect: 'bet75' }),
  ],
});

const C_TURN_FOLD_A_ODDS = makeConcept({
  id: 'c-turn-fold-a-odds',
  titleCopyId: 'title_concept_turn_fold_a_odds',
  themeGroup: 'turn_river',
  ruleId: 'R_POT_ODDS_CALL',
  microQuestionId: 'mq_drivers',
  tuples: [
    l10({ hand: '4c3c', board: 'Ks7d2c9h', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l10({ hand: '6d3c', board: 'AsKh8d4c', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l10({ hand: '7d2c', board: 'Qh9s3d8c', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 }, hero: 'CO', villain: 'BB' }),
    l10({ hand: '5c2d', board: 'AhKd7s9c', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l10({ hand: '8c3d', board: 'KhQd7s2h', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l10({ hand: '9d4c', board: 'AsJh7d2c', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 }, hero: 'CO', villain: 'BB' }),
    l10({ hand: 'Td2c', board: 'Kh8s4d9h', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l10({ hand: 'Jd3c', board: 'As7h2s9d', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l10({ hand: 'Qd4c', board: 'Kh9s3d7h', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 }, hero: 'CO', villain: 'BB' }),
    l10({ hand: 'Ts3d', board: 'Ah8c2d7s', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l10({ hand: '6h2d', board: 'Qs8d3c5h', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l10({ hand: '7h3d', board: 'As9c4d2s', pot: 12, call: 5, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.03 }, hero: 'CO', villain: 'BB' }),
  ],
});

const C_RIVER_CALL_EXACTO = makeConcept({
  id: 'c-river-call-exacto',
  titleCopyId: 'title_concept_river_call_exacto',
  themeGroup: 'turn_river',
  ruleId: 'R_RIVER_EXACT',
  microQuestionId: 'mq_drivers',
  tuples: [
    l10({ hand: 'KhQd', board: 'Ks7d2c9h4s', pot: 10, call: 3, expect: 'call', raiseMode: 'facing_bet', rule: { margin: 0.02 } }),
    l10({ hand: 'AsKd', board: 'Ah6c2d8s3h', pot: 10, call: 3, expect: 'call', raiseMode: 'facing_bet', rule: { margin: 0.02 } }),
    l10({ hand: 'QhQc', board: 'Qd8s3c4h9d', pot: 10, call: 3, expect: 'call', raiseMode: 'facing_bet', rule: { margin: 0.02 }, hero: 'CO', villain: 'BB' }),
    l10({ hand: 'JhJs', board: 'Jc7d2s9h3c', pot: 10, call: 3, expect: 'call', raiseMode: 'facing_bet', rule: { margin: 0.02 } }),
    l10({ hand: 'ThTd', board: 'Ts6d3c8h2s', pot: 10, call: 3, expect: 'call', raiseMode: 'facing_bet', rule: { margin: 0.02 } }),
    l10({ hand: 'KsKd', board: 'Kh7s2d4c5h', pot: 10, call: 3, expect: 'call', raiseMode: 'facing_bet', rule: { margin: 0.02 }, hero: 'CO', villain: 'BB' }),
    l10({ hand: '4c3c', board: 'KhQh7d2c9s', pot: 10, call: 3, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.02 } }),
    l10({ hand: 'Kd2c', board: '9s8s4d3h5c', pot: 10, call: 3, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.02 } }),
    l10({ hand: '5d3c', board: 'JhTh6c2d7s', pot: 10, call: 3, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.02 }, hero: 'CO', villain: 'BB' }),
    l10({ hand: '7c2d', board: 'QdJs9h4c3s', pot: 10, call: 3, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.02 } }),
    l10({ hand: '8d4c', board: 'Ad7c3h9s2d', pot: 10, call: 3, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.02 } }),
    l10({ hand: '9c3d', board: 'Kh7s2d4c5h', pot: 10, call: 3, expect: 'fold', tier: 'debil', raiseMode: 'facing_bet', rule: { margin: 0.02 }, hero: 'CO', villain: 'BB' }),
  ],
});

// ---------------------------------------------------------------------------
// L11 — Calling station (perfil `calling_station`, sello Ajuste direccional)
// ---------------------------------------------------------------------------
const l11 = makeBuilder({
  hero: 'BTN',
  villain: 'BB',
  stack: 80,
  range: R_MEDIUM,
  rangeLabel: 'range_label_medium',
  texture: 'mojada',
  adv: 'neutral',
  driver: 'valor',
  tier: 'fuerte',
  posAdv: 'neutral',
  difficulty: 3,
  raiseMode: 'none',
  rule: {},
  csRange: R_CS_WIDE,
});

const C_CS_VALOR_MODERADO = makeConcept({
  id: 'c-cs-valor-moderado',
  titleCopyId: 'title_concept_cs_valor_moderado',
  themeGroup: 'cbet_texturas',
  ruleId: 'R_PROFILE_CS',
  baseRuleId: 'R_CBET_SIZE',
  microQuestionId: 'mq_range_strength',
  tuples: [
    l11({ hand: 'AhKd', board: 'KhQh7d', pot: 10, call: 0, expect: 'bet75', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
    l11({ hand: '9h9c', board: '9s8s4d', pot: 10, call: 0, expect: 'bet75', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
    l11({ hand: 'JsJd', board: 'JhTh6c', pot: 10, call: 0, expect: 'bet75', hero: 'CO', villain: 'BB', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
    l11({ hand: 'QhQc', board: 'QdJs9h', pot: 10, call: 0, expect: 'bet75', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
    l11({ hand: 'ThTc', board: 'Ts9d6s', pot: 10, call: 0, expect: 'bet75', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
    l11({ hand: 'AsAc', board: 'AhKh5d', pot: 10, call: 0, expect: 'bet75', hero: 'CO', villain: 'BB', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
    l11({ hand: 'KdQc', board: 'KhQh7d', pot: 10, call: 0, expect: 'bet75', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
    l11({ hand: 'AhTh', board: 'KhQh7d', pot: 10, call: 0, expect: 'bet75', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
    l11({ hand: 'AdJd', board: 'JhTh6c', pot: 10, call: 0, expect: 'bet75', hero: 'CO', villain: 'BB', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
    l11({ hand: 'KsQs', board: 'QdJs9h', pot: 10, call: 0, expect: 'bet75', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
    l11({ hand: 'AsAc', board: 'Ts9d6s', pot: 10, call: 0, expect: 'bet75', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
    l11({ hand: 'KdKc', board: 'KhQh7d', pot: 10, call: 0, expect: 'bet75', hero: 'CO', villain: 'BB', rule: { smallBetBadWet: 'true', csValueThreshold: 0.5 } }),
  ],
});

const C_CS_MENOS_BLUFF = makeConcept({
  id: 'c-cs-menos-bluff',
  titleCopyId: 'title_concept_cs_menos_bluff',
  themeGroup: 'cbet_texturas',
  ruleId: 'R_PROFILE_CS',
  baseRuleId: 'R_BLUFF_FE',
  microQuestionId: 'mq_drivers',
  tuples: [
    l11({ hand: '4h3h', board: 'Ks7d2c', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
    l11({ hand: '5d4c', board: 'AsKh2d', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
    l11({ hand: '6c5d', board: 'Qh9s3d', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', hero: 'CO', villain: 'BB', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
    l11({ hand: '7d2c', board: 'AhKd8s', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
    l11({ hand: '8c3d', board: 'KhQd7s', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
    l11({ hand: '9d4c', board: 'AsJh2d', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', hero: 'CO', villain: 'BB', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
    l11({ hand: 'Td2c', board: 'Kh8s4d', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
    l11({ hand: 'Jd3c', board: 'As7h2s', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
    l11({ hand: 'Qd4c', board: 'Kh9s3d', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', hero: 'CO', villain: 'BB', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
    l11({ hand: 'Ks2d', board: 'Ah7c3s', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
    l11({ hand: '6h3h', board: 'Qs7d2c', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
    l11({ hand: '5h2h', board: 'Ad8c3s', pot: 10, call: 0, texture: 'seca', driver: 'fold_equity', tier: 'debil', expect: 'bet33', hero: 'CO', villain: 'BB', rule: { bluffMaxEquity: 0.35, bluffSizing: 'bet33', csValueThreshold: 0.5 }, fa: { minFoldPct: 0.35, riskSizing: 'bet33' } }),
  ],
});

// ---------------------------------------------------------------------------
// L12 — Nit (perfil `nit`, sello Ajuste direccional)
// ---------------------------------------------------------------------------
const l12 = makeBuilder({
  hero: 'BTN',
  villain: 'BB',
  stack: 80,
  range: R_MEDIUM,
  rangeLabel: 'range_label_medium',
  texture: 'seca',
  adv: 'neutral',
  driver: 'fold_equity',
  tier: 'debil',
  posAdv: 'neutral',
  difficulty: 3,
  raiseMode: 'none',
  rule: {},
  nitRange: R_TIGHT_STRONG,
});

const C_NIT_PRESION_EN_SU_RANGO = makeConcept({
  id: 'c-nit-presion-en-su-rango',
  titleCopyId: 'title_concept_nit_presion_en_su_rango',
  themeGroup: 'turn_river',
  ruleId: 'R_PROFILE_NIT',
  baseRuleId: 'R_CBET_SIZE',
  microQuestionId: 'mq_range_strength',
  tuples: [
    l12({ hand: 'QdJd', board: 'Ks7c2d', pot: 10, call: 0, expect: 'bet33', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
    l12({ hand: 'Ah5h', board: 'Ks7c2d', pot: 10, call: 0, expect: 'bet33', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
    l12({ hand: 'Th9h', board: 'Qd8s3c', pot: 10, call: 0, expect: 'bet33', hero: 'CO', villain: 'BB', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
    l12({ hand: '8s8d', board: 'Ks7c2d', pot: 10, call: 0, expect: 'bet33', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
    l12({ hand: 'KdQd', board: 'Ks7c2d', pot: 10, call: 0, expect: 'bet33', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
    l12({ hand: 'JsJd', board: 'Qd8s3c', pot: 10, call: 0, expect: 'bet33', hero: 'CO', villain: 'BB', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
    l12({ hand: 'Ad6d', board: 'Ks7c2d', pot: 10, call: 0, expect: 'bet33', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
    l12({ hand: '7h7d', board: 'Ks7c2d', pot: 10, call: 0, expect: 'bet33', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
    l12({ hand: 'QsJs', board: 'Kd7c2d', pot: 10, call: 0, expect: 'bet33', hero: 'CO', villain: 'BB', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
    l12({ hand: 'AhKd', board: 'Qs7c2d', pot: 10, call: 0, expect: 'bet33', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
    l12({ hand: '6h5h', board: 'Kd7c2d', pot: 10, call: 0, expect: 'bet33', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
    l12({ hand: '9s9d', board: 'Ks7c2d', pot: 10, call: 0, expect: 'bet33', hero: 'CO', villain: 'BB', rule: { allowPassOnDry: 'true', nitPassiveNode: 'true', feMinBoost: 0.05 }, fa: { minFoldPct: 0.4, riskSizing: 'bet33' } }),
  ],
});

const C_NIT_RESPETO_A_SU_VALOR = makeConcept({
  id: 'c-nit-respeto-a-su-valor',
  titleCopyId: 'title_concept_nit_respeto_a_su_valor',
  themeGroup: 'turn_river',
  ruleId: 'R_PROFILE_NIT',
  baseRuleId: 'R_POT_ODDS_CALL',
  microQuestionId: 'mq_range_strength',
  tuples: [
    l12({ hand: '7h7d', board: 'Kd8c3s', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l12({ hand: '9h9d', board: 'Kc8s3d', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l12({ hand: 'ThTd', board: 'Ac8d3s', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 }, hero: 'CO', villain: 'BB' }),
    l12({ hand: '6h6d', board: 'Kd7c2s', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l12({ hand: '5h5d', board: 'Ah7c2s', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l12({ hand: '8h8d', board: 'Kc7d2s', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 }, hero: 'CO', villain: 'BB' }),
    l12({ hand: '9h9d', board: 'Ad7c2s', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l12({ hand: 'ThTd', board: 'Kc9d4s', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l12({ hand: '5h5d', board: 'Ah9c4s', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 }, hero: 'CO', villain: 'BB' }),
    l12({ hand: '6h6d', board: 'Kc9d4s', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
    l12({ hand: '7h7d', board: 'Ac9d4s', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 }, hero: 'CO', villain: 'BB' }),
    l12({ hand: '8h8d', board: 'Kd6c3s', pot: 10, call: 3, expect: 'call', driver: 'pot_odds', tier: 'medio', raiseMode: 'facing_bet', rule: { margin: 0.03 } }),
  ],
});

// ---------------------------------------------------------------------------
// Catálogo de 34 conceptos y 12 lecciones (IDs literales de §4.1)
// ---------------------------------------------------------------------------
export const CURRICULUM_CONCEPTS: ConceptDefinition[] = [
  C_MANOS_PREMIUM,
  C_MANOS_JUGABLES,
  C_MANOS_DESCARTE,
  C_RFI_UTG_HJ,
  C_RFI_CO_BTN,
  C_RFI_SB,
  C_CALL_VS_OPEN,
  C_3BET_VALOR_BLUFF,
  C_FOLD_VS_3BET,
  C_POT_ODDS_CALL_CLARO,
  C_POT_ODDS_FOLD_CLARO,
  C_POT_ODDS_ZONA_LIMITE,
  C_OUTS_COLOR,
  C_OUTS_ESCALERA_DIRTY,
  C_REGLA_DOS_Y_CUATRO,
  C_SPR_BAJO_VALOR,
  C_SPR_ALTO_CAUTELA,
  C_SPR_COMPROMISO,
  C_VENTAJA_RANGO_BOARD_SECO,
  C_BOARD_MOJADO_EQUITY,
  C_TAMANO_SEGUN_TEXTURA,
  C_CBET_VALOR_SECO,
  C_CBET_BLUFF_SECO,
  C_CBET_MOJADA_PROTECCION,
  C_DEFENSA_CBET_POR_ODDS,
  C_BLUFF_CATCHER_ACOTADO,
  C_SUBIR_POR_VALOR_VS_ODDS,
  C_TURN_VALOR_DELGADO,
  C_TURN_FOLD_A_ODDS,
  C_RIVER_CALL_EXACTO,
  C_CS_VALOR_MODERADO,
  C_CS_MENOS_BLUFF,
  C_NIT_PRESION_EN_SU_RANGO,
  C_NIT_RESPETO_A_SU_VALOR,
];

type SlotIndex = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

function buildSlots(pattern: string[]): LessonDefinition['slots'] {
  const indices: SlotIndex[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  return indices.map((slotIndex, i) => ({
    slotIndex,
    conceptId: pattern[i],
    hasMicroQuestion: slotIndex === 3 || slotIndex === 6 || slotIndex === 9,
  }));
}

function threePattern(a: string, b: string, c: string): string[] {
  return [a, b, c, a, b, c, a, b, c];
}

function twoPattern(a: string, b: string): string[] {
  return [a, b, a, b, a, b, a, b, a];
}

export const CURRICULUM_LESSONS: LessonDefinition[] = [
  {
    id: 'u1-l1-manos-y-posicion',
    unitId: 'u1',
    order: 1,
    titleCopyId: 'title_lesson_u1_l1',
    themeGroup: 'preflop',
    conceptIds: ['c-manos-premium', 'c-manos-jugables', 'c-manos-descarte'],
    slots: buildSlots(threePattern('c-manos-premium', 'c-manos-jugables', 'c-manos-descarte')),
  },
  {
    id: 'u1-l2-apertura-por-posicion',
    unitId: 'u1',
    order: 2,
    titleCopyId: 'title_lesson_u1_l2',
    themeGroup: 'preflop',
    conceptIds: ['c-rfi-utg-hj', 'c-rfi-co-btn', 'c-rfi-sb'],
    slots: buildSlots(threePattern('c-rfi-utg-hj', 'c-rfi-co-btn', 'c-rfi-sb')),
  },
  {
    id: 'u1-l3-defensa-y-3bet',
    unitId: 'u1',
    order: 3,
    titleCopyId: 'title_lesson_u1_l3',
    themeGroup: 'preflop',
    conceptIds: ['c-call-vs-open', 'c-3bet-valor-bluff', 'c-fold-vs-3bet'],
    slots: buildSlots(threePattern('c-call-vs-open', 'c-3bet-valor-bluff', 'c-fold-vs-3bet')),
  },
  {
    id: 'u2-l4-pot-odds',
    unitId: 'u2',
    order: 4,
    titleCopyId: 'title_lesson_u2_l4',
    themeGroup: 'pot_odds_outs',
    conceptIds: ['c-pot-odds-call-claro', 'c-pot-odds-fold-claro', 'c-pot-odds-zona-limite'],
    slots: buildSlots(threePattern('c-pot-odds-call-claro', 'c-pot-odds-fold-claro', 'c-pot-odds-zona-limite')),
  },
  {
    id: 'u2-l5-outs-y-equity',
    unitId: 'u2',
    order: 5,
    titleCopyId: 'title_lesson_u2_l5',
    themeGroup: 'pot_odds_outs',
    conceptIds: ['c-outs-color', 'c-outs-escalera-dirty', 'c-regla-dos-y-cuatro'],
    slots: buildSlots(threePattern('c-outs-color', 'c-outs-escalera-dirty', 'c-regla-dos-y-cuatro')),
  },
  {
    id: 'u2-l6-spr-y-compromiso',
    unitId: 'u2',
    order: 6,
    titleCopyId: 'title_lesson_u2_l6',
    themeGroup: 'spr',
    conceptIds: ['c-spr-bajo-valor', 'c-spr-alto-cautela', 'c-spr-compromiso'],
    slots: buildSlots(threePattern('c-spr-bajo-valor', 'c-spr-alto-cautela', 'c-spr-compromiso')),
  },
  {
    id: 'u3-l7-rango-y-textura',
    unitId: 'u3',
    order: 7,
    titleCopyId: 'title_lesson_u3_l7',
    themeGroup: 'cbet_texturas',
    conceptIds: ['c-ventaja-rango-board-seco', 'c-board-mojado-equity', 'c-tamano-segun-textura'],
    slots: buildSlots(
      threePattern('c-ventaja-rango-board-seco', 'c-board-mojado-equity', 'c-tamano-segun-textura'),
    ),
  },
  {
    id: 'u3-l8-cbet-valor-y-bluff',
    unitId: 'u3',
    order: 8,
    titleCopyId: 'title_lesson_u3_l8',
    themeGroup: 'cbet_texturas',
    conceptIds: ['c-cbet-valor-seco', 'c-cbet-bluff-seco', 'c-cbet-mojada-proteccion'],
    slots: buildSlots(threePattern('c-cbet-valor-seco', 'c-cbet-bluff-seco', 'c-cbet-mojada-proteccion')),
  },
  {
    id: 'u3-l9-defensa-postflop',
    unitId: 'u3',
    order: 9,
    titleCopyId: 'title_lesson_u3_l9',
    themeGroup: 'turn_river',
    conceptIds: ['c-defensa-cbet-por-odds', 'c-bluff-catcher-acotado', 'c-subir-por-valor-vs-odds'],
    slots: buildSlots(
      threePattern('c-defensa-cbet-por-odds', 'c-bluff-catcher-acotado', 'c-subir-por-valor-vs-odds'),
    ),
  },
  {
    id: 'u3-l10-turn-y-river-acotado',
    unitId: 'u3',
    order: 10,
    titleCopyId: 'title_lesson_u3_l10',
    themeGroup: 'turn_river',
    conceptIds: ['c-turn-valor-delgado', 'c-turn-fold-a-odds', 'c-river-call-exacto'],
    slots: buildSlots(threePattern('c-turn-valor-delgado', 'c-turn-fold-a-odds', 'c-river-call-exacto')),
  },
  {
    id: 'u4-l11-calling-station',
    unitId: 'u4',
    order: 11,
    titleCopyId: 'title_lesson_u4_l11',
    themeGroup: 'cbet_texturas',
    conceptIds: ['c-cs-valor-moderado', 'c-cs-menos-bluff'],
    slots: buildSlots(twoPattern('c-cs-valor-moderado', 'c-cs-menos-bluff')),
  },
  {
    id: 'u4-l12-nit',
    unitId: 'u4',
    order: 12,
    titleCopyId: 'title_lesson_u4_l12',
    themeGroup: 'turn_river',
    conceptIds: ['c-nit-presion-en-su-rango', 'c-nit-respeto-a-su-valor'],
    slots: buildSlots(twoPattern('c-nit-presion-en-su-rango', 'c-nit-respeto-a-su-valor')),
  },
];

/** Perfiles permitidos por lección según §3.2: L1–L6 base; L7–L10 los 3; L11 base+CS; L12 base+nit. */
export const ALLOWED_PROFILES_BY_LESSON: Record<string, ('base' | 'calling_station' | 'nit')[]> = {
  'u1-l1-manos-y-posicion': ['base'],
  'u1-l2-apertura-por-posicion': ['base'],
  'u1-l3-defensa-y-3bet': ['base'],
  'u2-l4-pot-odds': ['base'],
  'u2-l5-outs-y-equity': ['base'],
  'u2-l6-spr-y-compromiso': ['base'],
  'u3-l7-rango-y-textura': ['base', 'calling_station', 'nit'],
  'u3-l8-cbet-valor-y-bluff': ['base', 'calling_station', 'nit'],
  'u3-l9-defensa-postflop': ['base', 'calling_station', 'nit'],
  'u3-l10-turn-y-river-acotado': ['base', 'calling_station', 'nit'],
  'u4-l11-calling-station': ['base', 'calling_station'],
  'u4-l12-nit': ['base', 'nit'],
};

/** Concepto → lección (para allowedProfiles del spot y reparto de slots). */
export const LESSON_BY_CONCEPT_ID: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const lesson of CURRICULUM_LESSONS) {
    for (const conceptId of lesson.conceptIds) {
      map[conceptId] = lesson.id;
    }
  }
  return map;
})();
