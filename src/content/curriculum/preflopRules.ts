// Reglas preflop curadas (L1 y L3) y lectura de los 5 sets RFI auditados (L2).
//
// SUPUESTOS DECLARADOS (preflop, L1–L3):
//   - Cash 6-max, stacks efectivos de 100 bb, rake 0 (simplificación didáctica declarada), sin ICM.
//   - Los sets de L1 y L3 son curación propia etiquetada como `Regla` simplificada (no frecuencias de
//     solver ni rangos mixtos): Raise/Fold binario en RFI y Call/Raise/Fold simplificado vs-open/3bet.
//   - RFI (L2) sale de `src/content/generated/rfi-charts.json` (lo2cin4/preflop-opening-ranges, MIT,
//     chart educativo 100 bb sin rake). `BB` NUNCA se usa como chart de apertura: está excluida por
//     contrato y `resolveChartClasses` lanza si se pide.
//   - Tamaños declarados: open 2,5 bb (SB 2 bb), open rival estándar 2,5 bb, 3bet rival 8 bb.

import { ALL_HAND_CLASSES, expandRangeTokensToArray } from '../../engine/cards';

export interface RfiChartsFile {
  source?: string;
  license?: string;
  commitSha?: string;
  bugBBDetected?: boolean;
  excludedPositions?: string[];
  assumptions?: string;
  positions: Record<string, string[]>;
}

export const RFI_POSITIONS = ['UTG', 'HJ', 'CO', 'BTN', 'SB'] as const;
export type RfiPosition = (typeof RFI_POSITIONS)[number];

/** Posiciones con chart RFI válido; `BB` queda fuera por contrato (bug BB==SB de la fuente). */
export function assertRfiPosition(position: string): asserts position is RfiPosition {
  if (position === 'BB') {
    throw new Error('Contrato RFI: BB no puede usarse como chart de apertura RFI (excluida por bug BB==SB)');
  }
  if (!(RFI_POSITIONS as readonly string[]).includes(position)) {
    throw new Error(`Posición RFI desconocida: "${position}"`);
  }
}

/**
 * Expande una notación de rango sin pesos a clases de 169 en orden determinista (ALL_HAND_CLASSES).
 * Verificado en tests: '55+' → 10 clases de par (55..AA); 'A2s+' → 12 clases suited (A2s..AKs).
 */
export function expandHandClassSet(notation: string): string[] {
  if (notation.trim().length === 0) {
    throw new Error('expandHandClassSet: notación vacía');
  }
  const expanded = new Set(expandRangeTokensToArray(notation));
  return ALL_HAND_CLASSES.filter((cls) => expanded.has(cls));
}

// ---------------------------------------------------------------------------
// L1 — fuerza relativa de mano inicial según posición (curación propia, sello `Regla`)
// ---------------------------------------------------------------------------
export const L1_PREMIUM = 'AA-TT,AKs,AQs,AKo';

export const L1_OPEN_BY_POSITION: Record<RfiPosition, string> = {
  UTG: 'AA-66,AKs,AQs,AJs,ATs,KQs,KJs,QJs,JTs,AKo,AQo,AJo,KQo,QJo,T9s,98s,87s',
  HJ: 'AA-66,AKs,AQs,AJs,ATs,A9s,KQs,KJs,KTs,QJs,QTs,JTs,AKo,AQo,AJo,ATo,KQo,KJo,QJo,T9s,98s,87s,76s,55',
  CO: 'AA-22,AKs,AQs,AJs,ATs,A9s,A8s,A7s,A6s,A5s,KQs,KJs,KTs,K9s,QJs,QTs,Q9s,JTs,J9s,T9s,98s,87s,76s,65s,54s,AKo,AQo,AJo,ATo,KQo,KJo,KTo,QJo,QTo,JTo',
  BTN: 'AA-22,AKs,AQs,AJs,ATs,A9s,A8s,A7s,A6s,A5s,KQs,KJs,KTs,K9s,K8s,K7s,K6s,K5s,QJs,QTs,Q9s,Q8s,Q7s,JTs,J9s,J8s,J7s,T9s,T8s,T7s,98s,97s,87s,86s,76s,75s,65s,64s,54s,53s,43s,AKo,AQo,AJo,ATo,A9o,A8o,A7o,A6o,A5o,KQo,KJo,KTo,K9o,QJo,QTo,Q9o,JTo,J9o,T9o,98o',
  SB: 'AA-22,AKs,AQs,AJs,ATs,A9s,A8s,A7s,A6s,A5s,KQs,KJs,KTs,K9s,K8s,QJs,QTs,Q9s,Q8s,JTs,J9s,J8s,T9s,T8s,98s,97s,87s,86s,76s,75s,65s,64s,54s,AKo,AQo,AJo,ATo,A9o,KQo,KJo,KTo,QJo,QTo,Q9o,JTo,J9o,T9o,98o',
};

// ---------------------------------------------------------------------------
// L3 — defensa vs open, 3bet valor/bluff y fold vs 3bet (curación propia, sello `Regla`)
// ---------------------------------------------------------------------------
export const L3_SETS = {
  /** Call vs open 2,5 bb en posición (CO/BTN). */
  VS_OPEN_CALL_IP: '22+,AQs,ATs,AJs,KQs,KJs,QJs,JTs,T9s,98s,87s,76s,65s,54s,AQo,KQo,AJo,KJo,QJo',
  /** Call vs open 2,5 bb fuera de posición (SB/BB). */
  VS_OPEN_CALL_OOP: '22+,AQs,ATs,KQs,QJs,JTs,T9s,98s,87s,76s,65s,AQo,KQo',
  /** 3bet de valor + bluffs con blockers (A5s/A4s) vs open 2,5 bb. */
  THREEBET_VALUE_BLUFF: 'QQ+,AKs,AKo,A5s,A4s',
  /** Continuar (call) vs 3bet rival a 8 bb tras haber abierto a 2,5 bb. */
  VS_3BET_CALL: 'QQ+,AKs,AKo,JJ,AQs',
} as const;

export type L3SetId = keyof typeof L3_SETS;
export const L3_SET_IDS: readonly L3SetId[] = Object.keys(L3_SETS) as L3SetId[];

/**
 * Resuelve un `chartSetId` (guardado en `Spot.ruleParams.chartSetId`) a las clases de 169 usadas por
 * R_PREFLOP_CHART. Rechaza siempre BB como chart RFI. Lo usan el generador y el validador CI.
 */
export function resolveChartClasses(chartSetId: string, rfiCharts: RfiChartsFile): string[] {
  if (typeof chartSetId !== 'string' || chartSetId.length === 0) {
    throw new Error('resolveChartClasses: chartSetId vacío');
  }
  if (chartSetId.startsWith('RFI_')) {
    const pos = chartSetId.slice('RFI_'.length);
    assertRfiPosition(pos);
    const positions = rfiCharts.positions;
    if (!positions || typeof positions !== 'object') {
      throw new Error('resolveChartClasses: rfiCharts.positions ausente');
    }
    if ('BB' in positions) {
      throw new Error('resolveChartClasses: rfiCharts.positions contiene BB (prohibido por contrato)');
    }
    const tokens = positions[pos];
    if (!Array.isArray(tokens) || tokens.length === 0) {
      throw new Error(`resolveChartClasses: chart RFI de ${pos} ausente o vacío`);
    }
    const notation = tokens.join(',');
    return expandHandClassSet(notation);
  }
  if (chartSetId.startsWith('L1_OPEN_')) {
    const pos = chartSetId.slice('L1_OPEN_'.length);
    assertRfiPosition(pos);
    return expandHandClassSet(L1_OPEN_BY_POSITION[pos]);
  }
  if ((L3_SET_IDS as readonly string[]).includes(chartSetId)) {
    return expandHandClassSet(L3_SETS[chartSetId as L3SetId]);
  }
  throw new Error(`resolveChartClasses: chartSetId desconocido "${chartSetId}"`);
}
