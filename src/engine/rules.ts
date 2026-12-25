// Las 10 reglas deterministas de §4.3 del plan maestro. Funciones puras: mismas entradas → mismas salidas.
// evaluateRule(ruleId, ruleParams, context) devuelve los 5 ButtonOutcome (siempre 1 por botón), las métricas
// del nodo, metricsPriority y el sello base de la regla; valida precondiciones con RulePreconditionError.

import { handClassOf } from './cards';
import { betBB, computeMetrics, feBreakeven, formatBB, type MetricsResult } from './metrics';
import type {
  ButtonId,
  ButtonOutcome,
  EquityMethod,
  FoldEquityAssumption,
  Grade,
  MetricKey,
  ProfileId,
  RuleId,
  Score,
  SourceType,
  Street,
  TextureClass,
} from './types';

export type RuleParamValue = number | string;
export type RuleParams = Record<string, RuleParamValue>;

export interface RuleContext {
  heroHand: [string, string];
  board: string[];
  street: Street;
  textureClass: TextureClass;
  rangeAdvantageBoard: 'hero' | 'villain' | 'neutral';
  callAmountBB: number;
  potTotalAtDecisionBB: number;
  effectiveStackBB: number;
  /** Subida fija declarada por el nodo (bb totales a los que sube); ausente = raise no permitido. */
  raiseToBB?: number;
  equity: number;
  method: EquityMethod;
  activeProfile?: ProfileId;
  foldEquityAssumption?: FoldEquityAssumption;
  /** Set de clases de 169 expandidas del chart (R_PREFLOP_CHART). */
  chartClasses?: readonly string[] | Set<string>;
  /** Outs reales contados por el generador (validación opcional de outs sucios en R_OUTS_EQUITY). */
  outsCount?: number;
}

export interface RuleEvaluation {
  ruleId: RuleId;
  outcomes: ButtonOutcome[];
  metrics: MetricsResult;
  metricsPriority: MetricKey[];
  sourceType: SourceType;
}

export class RulePreconditionError extends Error {
  readonly code = 'RULE_PRECONDITION';
  constructor(message: string) {
    super(message);
    this.name = 'RulePreconditionError';
  }
}

export const BUTTON_ORDER: readonly ButtonId[] = ['fold', 'call', 'bet33', 'bet75', 'raise'];

const ALLOWED_MARGINS: readonly number[] = [0.02, 0.03];
const BLUFF_FE_MARGIN = 0.05;
const EPS = 1e-9;

const RULE_METRICS_PRIORITY: Record<RuleId, MetricKey[]> = {
  R_PREFLOP_CHART: ['equity', 'spr'],
  R_POT_ODDS_CALL: ['equity', 'potOdds'],
  R_OUTS_EQUITY: ['equity', 'potOdds'],
  R_SPR_COMMIT: ['spr', 'equity'],
  R_CBET_SIZE: ['equity', 'spr'],
  R_BLUFF_FE: ['equity', 'potOdds'],
  R_RANGE_TEXTURE: ['equity', 'potOdds'],
  R_PROFILE_CS: ['equity', 'potOdds'],
  R_PROFILE_NIT: ['equity', 'potOdds'],
  R_RIVER_EXACT: ['equity', 'potOdds'],
};

const RULE_SOURCE_TYPE: Record<RuleId, SourceType> = {
  R_PREFLOP_CHART: 'regla',
  R_POT_ODDS_CALL: 'regla_probabilidad',
  R_OUTS_EQUITY: 'regla_probabilidad',
  R_SPR_COMMIT: 'regla_probabilidad',
  R_CBET_SIZE: 'regla_probabilidad',
  R_BLUFF_FE: 'regla_probabilidad',
  R_RANGE_TEXTURE: 'regla_probabilidad',
  R_PROFILE_CS: 'ajuste_supuesto',
  R_PROFILE_NIT: 'ajuste_supuesto',
  R_RIVER_EXACT: 'regla_probabilidad',
};

function getParam(params: RuleParams | undefined, key: string): RuleParamValue | undefined {
  if (!params) return undefined;
  return params[key];
}

function numParam(params: RuleParams | undefined, key: string, fallback: number): number {
  const raw = getParam(params, key);
  if (raw === undefined) return fallback;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) {
    throw new RulePreconditionError(`ruleParams.${key} debe ser numérico (recibió "${String(raw)}")`);
  }
  return n;
}

function optionalNumParam(params: RuleParams | undefined, key: string): number | undefined {
  const raw = getParam(params, key);
  if (raw === undefined) return undefined;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) {
    throw new RulePreconditionError(`ruleParams.${key} debe ser numérico (recibió "${String(raw)}")`);
  }
  return n;
}

function boolParam(params: RuleParams | undefined, key: string, fallback: boolean): boolean {
  const raw = getParam(params, key);
  if (raw === undefined) return fallback;
  if (raw === 'true' || raw === 1 || raw === '1') return true;
  if (raw === 'false' || raw === 0 || raw === '0') return false;
  throw new RulePreconditionError(`ruleParams.${key} debe ser booleano ("true"/"false")`);
}

function marginParam(params: RuleParams | undefined, fallback: number): number {
  const margin = numParam(params, 'margin', fallback);
  if (!ALLOWED_MARGINS.includes(margin)) {
    throw new RulePreconditionError(
      `ruleParams.margin debe ser 0.02 o 0.03 (recibió ${margin}); prohibido trucar márgenes`,
    );
  }
  return margin;
}

interface ButtonPlan {
  foldEnabled: boolean;
  betEnabled: boolean;
  raiseEnabled: boolean;
  callAmountBB: number;
  bet33Amount: number;
  bet75Amount: number;
  raiseToBB: number | undefined;
}

function buildPlan(context: RuleContext): ButtonPlan {
  const callAmountBB = context.callAmountBB;
  const foldEnabled = callAmountBB > 0;
  const betEnabled = callAmountBB === 0 && context.street !== 'preflop';
  let raiseEnabled = false;
  const raiseToBB = context.raiseToBB;
  if (raiseToBB !== undefined && Number.isFinite(raiseToBB)) {
    raiseEnabled =
      callAmountBB < raiseToBB &&
      raiseToBB <= context.effectiveStackBB + callAmountBB &&
      raiseToBB - callAmountBB < context.effectiveStackBB;
  }
  return {
    foldEnabled,
    betEnabled,
    raiseEnabled,
    callAmountBB,
    bet33Amount: betBB(context.potTotalAtDecisionBB, 0.33),
    bet75Amount: betBB(context.potTotalAtDecisionBB, 0.75),
    raiseToBB: raiseEnabled ? raiseToBB : undefined,
  };
}

function gradeToScore(grade: Grade): Score {
  return grade === 'optimal' ? 1 : grade === 'acceptable' ? 0.85 : 0;
}

function sublabelFor(button: ButtonId, plan: ButtonPlan): string {
  switch (button) {
    case 'fold':
      return `Retirarse (${formatBB(0)} bb)`;
    case 'call':
      return plan.callAmountBB > 0 ? `Igualar ${formatBB(plan.callAmountBB)} bb` : 'Pasar (0 bb)';
    case 'bet33':
      return `Apostar ${formatBB(plan.bet33Amount)} bb`;
    case 'bet75':
      return `Apostar ${formatBB(plan.bet75Amount)} bb`;
    case 'raise':
      return plan.raiseToBB !== undefined ? `Subir a ${formatBB(plan.raiseToBB)} bb` : 'Subir';
  }
}

function disabledReasonFor(button: ButtonId, plan: ButtonPlan): string {
  if (button === 'fold') return 'No hay apuesta rival para retirarte';
  if (button === 'raise') return 'Subida no permitida en este nodo';
  return plan.callAmountBB > 0
    ? 'Para subir, usá Subir (tamaño fijo del ejercicio)'
    : 'Apuesta de tamaño no disponible preflop';
}

interface ButtonGrade {
  grade: Grade;
  isBest: boolean;
}

type GradeMap = Partial<Record<ButtonId, ButtonGrade>>;

function isEnabled(button: ButtonId, plan: ButtonPlan): boolean {
  if (button === 'fold') return plan.foldEnabled;
  if (button === 'call') return true;
  if (button === 'raise') return plan.raiseEnabled;
  return plan.betEnabled;
}

function buildOutcomes(plan: ButtonPlan, grades: GradeMap): ButtonOutcome[] {
  const outcomes: ButtonOutcome[] = [];
  for (const button of BUTTON_ORDER) {
    if (!isEnabled(button, plan)) {
      outcomes.push({
        button,
        enabled: false,
        disabledReason: disabledReasonFor(button, plan),
        sublabel: sublabelFor(button, plan),
      });
      continue;
    }
    const graded = grades[button];
    if (!graded) {
      throw new Error(`evaluateRule: falta grade para el botón habilitado "${button}" (invariante I8)`);
    }
    const outcome: ButtonOutcome = {
      button,
      enabled: true,
      sublabel: sublabelFor(button, plan),
      coverage: 'en_arbol',
      grade: graded.grade,
      score: gradeToScore(graded.grade),
      isBest: graded.isBest,
    };
    const amount =
      button === 'call'
        ? plan.callAmountBB
        : button === 'bet33'
          ? plan.bet33Amount
          : button === 'bet75'
            ? plan.bet75Amount
            : button === 'raise'
              ? plan.raiseToBB
              : undefined;
    if (amount !== undefined) outcome.pokerAmountBB = amount;
    outcomes.push(outcome);
  }
  return outcomes;
}

function potOddsGrades(plan: ButtonPlan, equity: number, req: number, margin: number): GradeMap {
  const grades: GradeMap = {};
  if (plan.foldEnabled) grades.fold = { grade: 'suboptimal', isBest: false };
  if (plan.betEnabled) {
    grades.bet33 = { grade: 'suboptimal', isBest: false };
    grades.bet75 = { grade: 'suboptimal', isBest: false };
  }
  if (plan.raiseEnabled) grades.raise = { grade: 'suboptimal', isBest: false };
  if (equity >= req + margin) {
    grades.call = { grade: 'optimal', isBest: true };
  } else if (equity <= req - margin) {
    if (plan.foldEnabled) {
      grades.fold = { grade: 'optimal', isBest: true };
      grades.call = { grade: 'suboptimal', isBest: false };
    } else {
      grades.call = { grade: 'optimal', isBest: true };
    }
  } else {
    grades.call = { grade: 'acceptable', isBest: true };
    if (plan.foldEnabled) grades.fold = { grade: 'acceptable', isBest: true };
  }
  return grades;
}

function cbetGrades(plan: ButtonPlan, context: RuleContext, params: RuleParams | undefined): GradeMap {
  const allowPassOnDry = boolParam(params, 'allowPassOnDry', false);
  const allowPassOnWet = boolParam(params, 'allowPassOnWet', false);
  const smallBetBadWet = boolParam(params, 'smallBetBadWet', false);
  const protectionThreshold = numParam(params, 'protectionEquityThreshold', 0.5);
  const grades: GradeMap = {};
  if (context.textureClass === 'seca') {
    grades.bet33 = { grade: 'optimal', isBest: true };
    grades.bet75 = { grade: 'acceptable', isBest: false };
    grades.call = allowPassOnDry
      ? { grade: 'acceptable', isBest: false }
      : { grade: 'suboptimal', isBest: false };
  } else {
    grades.bet75 = { grade: 'optimal', isBest: true };
    const smallOk = !smallBetBadWet && context.equity >= protectionThreshold;
    grades.bet33 = smallOk
      ? { grade: 'acceptable', isBest: false }
      : { grade: 'suboptimal', isBest: false };
    grades.call = allowPassOnWet
      ? { grade: 'acceptable', isBest: false }
      : { grade: 'suboptimal', isBest: false };
  }
  if (plan.raiseEnabled) grades.raise = { grade: 'suboptimal', isBest: false };
  return grades;
}

function validateFoldEquityAssumption(
  fa: FoldEquityAssumption | undefined,
  plan: ButtonPlan,
  context: RuleContext,
  ruleName: string,
): FoldEquityAssumption {
  if (!fa) {
    throw new RulePreconditionError(`${ruleName}: requiere foldEquityAssumption en el nodo`);
  }
  if (Math.abs(fa.potBB - context.potTotalAtDecisionBB) > EPS) {
    throw new RulePreconditionError(
      `${ruleName}: foldEquityAssumption.potBB (${fa.potBB}) no coincide con potTotalAtDecisionBB (${context.potTotalAtDecisionBB})`,
    );
  }
  if (!(fa.minFoldPct >= 0 && fa.minFoldPct <= 1)) {
    throw new RulePreconditionError(`${ruleName}: minFoldPct fuera de [0,1] (${fa.minFoldPct})`);
  }
  const expectedFe = feBreakeven(fa.riskBB, fa.potBB);
  if (Math.abs(fa.feBreakeven - expectedFe) > EPS) {
    throw new RulePreconditionError(
      `${ruleName}: feBreakeven (${fa.feBreakeven}) no coincide con risk/(pot+risk) (${expectedFe})`,
    );
  }
  const matchesSize =
    Math.abs(fa.riskBB - plan.bet33Amount) <= EPS || Math.abs(fa.riskBB - plan.bet75Amount) <= EPS;
  if (!matchesSize) {
    throw new RulePreconditionError(
      `${ruleName}: riskBB (${fa.riskBB}) no coincide con bet33 (${plan.bet33Amount}) ni bet75 (${plan.bet75Amount})`,
    );
  }
  return fa;
}

interface BluffOptions {
  feMargin: number;
  requireAssumption: boolean;
  preferredSizing?: 'bet33' | 'bet75';
  bluffMaxEquity?: number;
  /** true: la zona entre breakeven y breakeven+margen es mixta (acceptable); false: call optimal directo. */
  mixedZone: boolean;
  ruleName: string;
}

function bluffGrades(
  plan: ButtonPlan,
  context: RuleContext,
  opts: BluffOptions,
): GradeMap {
  const grades: GradeMap = {};
  if (plan.raiseEnabled) grades.raise = { grade: 'suboptimal', isBest: false };
  const fa =
    opts.requireAssumption || context.foldEquityAssumption
      ? validateFoldEquityAssumption(context.foldEquityAssumption, plan, context, opts.ruleName)
      : undefined;
  if (!fa) {
    grades.call = { grade: 'optimal', isBest: true };
    grades.bet33 = { grade: 'suboptimal', isBest: false };
    grades.bet75 = { grade: 'suboptimal', isBest: false };
    return grades;
  }
  const feB33 = feBreakeven(plan.bet33Amount, context.potTotalAtDecisionBB);
  const feB75 = feBreakeven(plan.bet75Amount, context.potTotalAtDecisionBB);
  const minFold = fa.minFoldPct;
  const q33 = minFold >= feB33 + opts.feMargin;
  const q75 = minFold >= feB75 + opts.feMargin;
  const isBluffCandidate = opts.bluffMaxEquity === undefined || context.equity < opts.bluffMaxEquity;

  // El supuesto de fold equity describe UN sizing concreto (riskBB); el sizing recomendado como optimal
  // debe ser ese mismo para que minFoldPct >= foldEquityAssumption.feBreakeven se cumpla siempre (I5).
  const faSizing: 'bet33' | 'bet75' = Math.abs(fa.riskBB - plan.bet33Amount) <= EPS ? 'bet33' : 'bet75';
  if (opts.preferredSizing && opts.preferredSizing !== faSizing) {
    throw new RulePreconditionError(
      `${opts.ruleName}: bluffSizing (${opts.preferredSizing}) no coincide con foldEquityAssumption.riskBB (${fa.riskBB})`,
    );
  }
  const recommended: 'bet33' | 'bet75' | null =
    isBluffCandidate && (faSizing === 'bet33' ? q33 : q75) ? faSizing : null;

  if (recommended) {
    grades[recommended] = { grade: 'optimal', isBest: true };
    const other: 'bet33' | 'bet75' = recommended === 'bet33' ? 'bet75' : 'bet33';
    const otherQualifies = other === 'bet33' ? q33 : q75;
    grades[other] = otherQualifies
      ? { grade: 'acceptable', isBest: false }
      : { grade: 'suboptimal', isBest: false };
    grades.call = { grade: 'suboptimal', isBest: false };
  } else if (opts.mixedZone && minFold >= feB33) {
    grades.call = { grade: 'acceptable', isBest: true };
    grades.bet33 = q33 ? { grade: 'acceptable', isBest: true } : { grade: 'suboptimal', isBest: false };
    grades.bet75 = q75 ? { grade: 'acceptable', isBest: true } : { grade: 'suboptimal', isBest: false };
  } else {
    grades.call = { grade: 'optimal', isBest: true };
    grades.bet33 = { grade: 'suboptimal', isBest: false };
    grades.bet75 = { grade: 'suboptimal', isBest: false };
  }
  return grades;
}

function preflopChartGrades(
  plan: ButtonPlan,
  context: RuleContext,
  params: RuleParams | undefined,
): GradeMap {
  const chartRaw = context.chartClasses;
  if (!chartRaw) {
    throw new RulePreconditionError('R_PREFLOP_CHART: requiere context.chartClasses');
  }
  const chartSet: Set<string> = chartRaw instanceof Set ? chartRaw : new Set(chartRaw);
  if (chartSet.size === 0) {
    throw new RulePreconditionError('R_PREFLOP_CHART: chartClasses vacío');
  }
  const mainRaw = getParam(params, 'mainAction') ?? 'raise';
  if (mainRaw !== 'raise' && mainRaw !== 'call') {
    throw new RulePreconditionError(`R_PREFLOP_CHART: mainAction inválido ("${String(mainRaw)}")`);
  }
  const mainAction: 'raise' | 'call' = mainRaw;
  const secondaryRaw = getParam(params, 'secondaryActions');
  const secondary: Array<'call' | 'raise'> = [];
  if (secondaryRaw !== undefined) {
    const parts = String(secondaryRaw)
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const part of parts) {
      if (part !== 'call' && part !== 'raise') {
        throw new RulePreconditionError(`R_PREFLOP_CHART: secondaryActions inválida ("${part}")`);
      }
      secondary.push(part);
    }
  }
  if (mainAction === 'raise' && !plan.raiseEnabled) {
    throw new RulePreconditionError('R_PREFLOP_CHART: mainAction raise requiere un raiseToBB legal en el nodo');
  }
  const heroClass = handClassOf(context.heroHand[0], context.heroHand[1]);
  const inChart = chartSet.has(heroClass);
  const grades: GradeMap = {};
  if (plan.foldEnabled) grades.fold = { grade: inChart ? 'suboptimal' : 'optimal', isBest: !inChart };
  grades.call = { grade: 'suboptimal', isBest: false };
  if (plan.raiseEnabled) grades.raise = { grade: 'suboptimal', isBest: false };
  if (plan.betEnabled) {
    grades.bet33 = { grade: 'suboptimal', isBest: false };
    grades.bet75 = { grade: 'suboptimal', isBest: false };
  }
  if (inChart) {
    grades[mainAction] = { grade: 'optimal', isBest: true };
    for (const s of secondary) {
      if (s === mainAction) continue;
      if (s === 'call') grades.call = { grade: 'acceptable', isBest: false };
      if (s === 'raise' && plan.raiseEnabled) grades.raise = { grade: 'acceptable', isBest: false };
    }
  } else if (!plan.foldEnabled) {
    // sin apuesta que enfrentar, pasar es la mejor acción pasiva disponible
    grades.call = { grade: 'optimal', isBest: true };
  }
  return grades;
}

function gradeForRule(ruleId: RuleId, ruleParams: RuleParams | undefined, context: RuleContext, metrics: MetricsResult, plan: ButtonPlan): GradeMap {
  switch (ruleId) {
    case 'R_PREFLOP_CHART':
      return preflopChartGrades(plan, context, ruleParams);
    case 'R_POT_ODDS_CALL': {
      const margin = marginParam(ruleParams, 0.03);
      return potOddsGrades(plan, context.equity, metrics.potOddsRequired, margin);
    }
    case 'R_OUTS_EQUITY': {
      const margin = marginParam(ruleParams, 0.03);
      const expectedOuts = optionalNumParam(ruleParams, 'expectedOuts');
      if (expectedOuts !== undefined && context.outsCount !== undefined) {
        const tolerance = numParam(ruleParams, 'dirtyOutsTolerance', 0);
        if (context.outsCount > expectedOuts + tolerance) {
          throw new RulePreconditionError(
            `R_OUTS_EQUITY: outs reales (${context.outsCount}) exceden expectedOuts (${expectedOuts}) + tolerancia (${tolerance})`,
          );
        }
      }
      return potOddsGrades(plan, context.equity, metrics.potOddsRequired, margin);
    }
    case 'R_SPR_COMMIT': {
      const callThreshold = optionalNumParam(ruleParams, 'callThreshold');
      const foldThreshold = optionalNumParam(ruleParams, 'foldThreshold');
      if (callThreshold === undefined || foldThreshold === undefined) {
        throw new RulePreconditionError('R_SPR_COMMIT: requiere callThreshold y foldThreshold');
      }
      if (callThreshold - foldThreshold < 0.02) {
        throw new RulePreconditionError(
          `R_SPR_COMMIT: callThreshold - foldThreshold debe ser >= 0.02 (recibió ${callThreshold - foldThreshold})`,
        );
      }
      const sprCommitBelow = optionalNumParam(ruleParams, 'sprCommitBelow');
      const grades: GradeMap = {};
      if (plan.foldEnabled) grades.fold = { grade: 'suboptimal', isBest: false };
      if (plan.betEnabled) {
        grades.bet33 = { grade: 'suboptimal', isBest: false };
        grades.bet75 = { grade: 'suboptimal', isBest: false };
      }
      if (plan.raiseEnabled) grades.raise = { grade: 'suboptimal', isBest: false };
      if (context.equity >= callThreshold) {
        grades.call = { grade: 'optimal', isBest: true };
        if (sprCommitBelow !== undefined && metrics.spr < sprCommitBelow && plan.raiseEnabled) {
          grades.raise = { grade: 'optimal', isBest: true };
        }
      } else if (context.equity < foldThreshold) {
        if (plan.foldEnabled) {
          grades.fold = { grade: 'optimal', isBest: true };
          grades.call = { grade: 'suboptimal', isBest: false };
        } else {
          grades.call = { grade: 'optimal', isBest: true };
        }
      } else {
        grades.call = { grade: 'acceptable', isBest: true };
        if (plan.foldEnabled) grades.fold = { grade: 'acceptable', isBest: true };
      }
      return grades;
    }
    case 'R_CBET_SIZE': {
      if (context.street === 'preflop' || context.callAmountBB !== 0) {
        throw new RulePreconditionError(
          'R_CBET_SIZE: requiere nodo postflop sin apuesta enfrentada (callAmountBB === 0)',
        );
      }
      return cbetGrades(plan, context, ruleParams);
    }
    case 'R_BLUFF_FE': {
      if (context.street === 'preflop' || context.callAmountBB !== 0) {
        throw new RulePreconditionError(
          'R_BLUFF_FE: requiere nodo postflop sin apuesta enfrentada (callAmountBB === 0)',
        );
      }
      const bluffMaxEquity = numParam(ruleParams, 'bluffMaxEquity', 0.35);
      if (bluffMaxEquity < 0 || bluffMaxEquity > 1) {
        throw new RulePreconditionError(`R_BLUFF_FE: bluffMaxEquity fuera de [0,1] (${bluffMaxEquity})`);
      }
      const sizingRaw = getParam(ruleParams, 'bluffSizing');
      let preferredSizing: 'bet33' | 'bet75' | undefined;
      if (sizingRaw !== undefined) {
        if (sizingRaw !== 'bet33' && sizingRaw !== 'bet75') {
          throw new RulePreconditionError(`R_BLUFF_FE: bluffSizing inválido ("${String(sizingRaw)}")`);
        }
        preferredSizing = sizingRaw;
      }
      return bluffGrades(plan, context, {
        feMargin: BLUFF_FE_MARGIN,
        requireAssumption: true,
        preferredSizing,
        bluffMaxEquity,
        mixedZone: true,
        ruleName: 'R_BLUFF_FE',
      });
    }
    case 'R_RANGE_TEXTURE': {
      if (context.street === 'preflop') {
        throw new RulePreconditionError('R_RANGE_TEXTURE: requiere nodo postflop');
      }
      const margin = marginParam(ruleParams, 0.03);
      const extraCaution = numParam(ruleParams, 'extraCaution', 0.02);
      if (extraCaution < 0) {
        throw new RulePreconditionError(`R_RANGE_TEXTURE: extraCaution no puede ser negativo (${extraCaution})`);
      }
      const mExplicit = optionalNumParam(ruleParams, 'mEffective');
      const mEff =
        mExplicit !== undefined
          ? mExplicit
          : context.rangeAdvantageBoard === 'villain'
            ? margin + extraCaution
            : margin;
      if (mEff < 0) {
        throw new RulePreconditionError(`R_RANGE_TEXTURE: mEffective no puede ser negativo (${mEff})`);
      }
      if (context.callAmountBB > 0) {
        return potOddsGrades(plan, context.equity, metrics.potOddsRequired, mEff);
      }
      if (context.rangeAdvantageBoard === 'hero' && context.textureClass === 'seca') {
        const grades: GradeMap = {
          bet33: { grade: 'optimal', isBest: true },
          bet75: { grade: 'acceptable', isBest: false },
          call: { grade: 'suboptimal', isBest: false },
        };
        if (plan.raiseEnabled) grades.raise = { grade: 'suboptimal', isBest: false };
        return grades;
      }
      return cbetGrades(plan, context, ruleParams);
    }
    case 'R_PROFILE_CS': {
      if (context.activeProfile !== 'calling_station') {
        throw new RulePreconditionError('R_PROFILE_CS: requiere activeProfile=calling_station');
      }
      if (context.street === 'preflop') {
        throw new RulePreconditionError('R_PROFILE_CS: requiere nodo postflop');
      }
      const margin = marginParam(ruleParams, 0.03);
      if (context.callAmountBB > 0) {
        return potOddsGrades(plan, context.equity, metrics.potOddsRequired, margin);
      }
      const csValueThreshold = optionalNumParam(ruleParams, 'csValueThreshold');
      const valueThreshold = optionalNumParam(ruleParams, 'valueThreshold');
      const threshold =
        csValueThreshold !== undefined
          ? csValueThreshold
          : valueThreshold !== undefined
            ? valueThreshold - 0.08
            : undefined;
      if (threshold === undefined) {
        throw new RulePreconditionError('R_PROFILE_CS: requiere valueThreshold o csValueThreshold');
      }
      if (threshold < 0 || threshold > 1) {
        throw new RulePreconditionError(`R_PROFILE_CS: umbral de valor fuera de [0,1] (${threshold})`);
      }
      if (context.equity >= threshold) {
        const grades: GradeMap = {};
        if (context.textureClass === 'seca') {
          grades.bet33 = { grade: 'optimal', isBest: true };
          grades.bet75 = { grade: 'acceptable', isBest: false };
        } else {
          grades.bet75 = { grade: 'optimal', isBest: true };
          grades.bet33 = { grade: 'acceptable', isBest: false };
        }
        grades.call = { grade: 'suboptimal', isBest: false };
        if (plan.raiseEnabled) grades.raise = { grade: 'suboptimal', isBest: false };
        return grades;
      }
      const feMarginBoost = numParam(ruleParams, 'feMarginBoost', 0.15);
      if (feMarginBoost < 0) {
        throw new RulePreconditionError(`R_PROFILE_CS: feMarginBoost no puede ser negativo (${feMarginBoost})`);
      }
      return bluffGrades(plan, context, {
        feMargin: feMarginBoost,
        requireAssumption: false,
        mixedZone: false,
        ruleName: 'R_PROFILE_CS',
      });
    }
    case 'R_PROFILE_NIT': {
      if (context.activeProfile !== 'nit') {
        throw new RulePreconditionError('R_PROFILE_NIT: requiere activeProfile=nit');
      }
      if (context.street === 'preflop') {
        throw new RulePreconditionError('R_PROFILE_NIT: requiere nodo postflop');
      }
      const margin = marginParam(ruleParams, 0.03);
      if (context.callAmountBB > 0) {
        return potOddsGrades(plan, context.equity, metrics.potOddsRequired, margin);
      }
      const nitPassiveNode = boolParam(ruleParams, 'nitPassiveNode', false);
      if (nitPassiveNode) {
        const feMinBoost = numParam(ruleParams, 'feMinBoost', 0.05);
        if (feMinBoost < 0) {
          throw new RulePreconditionError(`R_PROFILE_NIT: feMinBoost no puede ser negativo (${feMinBoost})`);
        }
        return bluffGrades(plan, context, {
          feMargin: feMinBoost,
          requireAssumption: true,
          mixedZone: false,
          ruleName: 'R_PROFILE_NIT',
        });
      }
      return cbetGrades(plan, context, ruleParams);
    }
    case 'R_RIVER_EXACT': {
      if (context.street !== 'river') {
        throw new RulePreconditionError('R_RIVER_EXACT: requiere street=river');
      }
      if (context.method !== 'exact') {
        throw new RulePreconditionError('R_RIVER_EXACT: requiere method=exact (river sin MC)');
      }
      const margin = numParam(ruleParams, 'margin', 0.02);
      if (margin !== 0.02) {
        throw new RulePreconditionError(`R_RIVER_EXACT: margin debe ser 0.02 (recibió ${margin})`);
      }
      return potOddsGrades(plan, context.equity, metrics.potOddsRequired, margin);
    }
    default:
      throw new RulePreconditionError(`Regla desconocida: ${String(ruleId)}`);
  }
}

export function evaluateRule(
  ruleId: RuleId,
  ruleParams: RuleParams | undefined,
  context: RuleContext,
): RuleEvaluation {
  const metrics = computeMetrics({
    potTotalAtDecisionBB: context.potTotalAtDecisionBB,
    callAmountBB: context.callAmountBB,
    effectiveStackBB: context.effectiveStackBB,
    equity: context.equity,
  });
  const plan = buildPlan(context);
  const grades = gradeForRule(ruleId, ruleParams, context, metrics, plan);
  const outcomes = buildOutcomes(plan, grades);
  return {
    ruleId,
    outcomes,
    metrics,
    metricsPriority: [...RULE_METRICS_PRIORITY[ruleId]],
    sourceType: RULE_SOURCE_TYPE[ruleId],
  };
}

/**
 * Mezcla los overrides del perfil activo sobre los outcomes base sin mutar el spot original.
 * Devuelve un arreglo nuevo con objetos nuevos; los botones sin override quedan iguales (copiados).
 */
export function applyProfileOverride(
  baseOutcomes: readonly ButtonOutcome[],
  overrides: Partial<Record<ButtonId, Partial<Pick<ButtonOutcome, 'grade' | 'score' | 'isBest'>>>> | undefined,
): ButtonOutcome[] {
  return baseOutcomes.map((outcome) => {
    const override = overrides?.[outcome.button];
    if (!override) return { ...outcome };
    const grade = override.grade ?? outcome.grade;
    const score = override.score ?? (grade !== undefined ? gradeToScore(grade) : outcome.score);
    const isBest = override.isBest ?? outcome.isBest;
    return { ...outcome, grade, score, isBest };
  });
}
