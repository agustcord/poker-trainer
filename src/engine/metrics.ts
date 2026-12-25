// Métricas deterministas del nodo (fórmulas §2.2 del plan) y formateo sin ICU.

export interface MetricsInput {
  potTotalAtDecisionBB: number;
  callAmountBB: number;
  effectiveStackBB: number;
  equity: number;
}

export interface MetricsResult {
  potOddsRequired: number;
  spr: number;
  evCallShowdownBB: number;
}

function assertFinite(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`computeMetrics: ${name} no es un número finito (${String(value)})`);
  }
}

/**
 * Fórmulas exactas de §2.2:
 *   potOddsRequired = callAmountBB === 0 ? 0 : callAmountBB / (potTotalAtDecisionBB + callAmountBB)
 *   spr             = effectiveStackBB / potTotalAtDecisionBB
 *   evCallShowdownBB = equity * (potTotalAtDecisionBB + callAmountBB) - callAmountBB
 */
export function computeMetrics(input: MetricsInput): MetricsResult {
  const { potTotalAtDecisionBB, callAmountBB, effectiveStackBB, equity } = input;
  assertFinite(potTotalAtDecisionBB, 'potTotalAtDecisionBB');
  assertFinite(callAmountBB, 'callAmountBB');
  assertFinite(effectiveStackBB, 'effectiveStackBB');
  assertFinite(equity, 'equity');
  if (potTotalAtDecisionBB <= 0) {
    throw new Error(`computeMetrics: potTotalAtDecisionBB debe ser > 0 (recibió ${potTotalAtDecisionBB})`);
  }
  if (callAmountBB < 0) {
    throw new Error(`computeMetrics: callAmountBB no puede ser negativo (recibió ${callAmountBB})`);
  }
  if (effectiveStackBB < 0) {
    throw new Error(`computeMetrics: effectiveStackBB no puede ser negativo (recibió ${effectiveStackBB})`);
  }
  if (equity < 0 || equity > 1) {
    throw new Error(`computeMetrics: equity debe estar en [0,1] (recibió ${equity})`);
  }
  const potOddsRequired = callAmountBB === 0 ? 0 : callAmountBB / (potTotalAtDecisionBB + callAmountBB);
  const spr = effectiveStackBB / potTotalAtDecisionBB;
  const evCallShowdownBB = equity * (potTotalAtDecisionBB + callAmountBB) - callAmountBB;
  return { potOddsRequired, spr, evCallShowdownBB };
}

/** Fold equity de indiferencia de un farol puro: riskBB / (potBB + riskBB). */
export function feBreakeven(riskBB: number, potBB: number): number {
  assertFinite(riskBB, 'riskBB');
  assertFinite(potBB, 'potBB');
  const total = potBB + riskBB;
  if (total <= 0) throw new Error('feBreakeven: potBB + riskBB debe ser > 0');
  return riskBB / total;
}

/** Formato determinista de porcentaje sin ICU: (value*100).toFixed(1) con coma decimal + ' %'. */
export function formatPct(value: number): string {
  assertFinite(value, 'value');
  return `${(value * 100).toFixed(1).replace('.', ',')} %`;
}

/**
 * Formato determinista de bb: hasta 2 decimales, sin ceros redundantes, coma decimal (igual que formatPct).
 * El sufijo ' bb' lo agrega la capa de copy. Ej.: 2.5 -> '2,5'; 6.25 -> '6,25'; 10 -> '10'; 0 -> '0'.
 */
export function formatBB(value: number): string {
  assertFinite(value, 'value');
  if (value === 0) return '0';
  const fixed = value.toFixed(2);
  const trimmed = fixed.replace(/\.?0+$/, '');
  return trimmed.replace('.', ',');
}

/** Monto de apuesta en bb según §3.4: max(1, round((pot * frac) / 0.5) * 0.5). */
export function betBB(potBB: number, fraction: number): number {
  assertFinite(potBB, 'potBB');
  assertFinite(fraction, 'fraction');
  if (potBB < 0 || fraction <= 0) {
    throw new Error(`betBB: potBB debe ser >= 0 y fraction > 0 (recibió ${potBB}, ${fraction})`);
  }
  return Math.max(1, Math.round((potBB * fraction) / 0.5) * 0.5);
}
