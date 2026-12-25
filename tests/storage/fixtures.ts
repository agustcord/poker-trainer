// Fixtures literales de T4 (no es un archivo de test: vitest solo colecta *.test.ts).
// Valores por defecto válidos contra `decisionRecordSchema` / `srsRecordSchema` de src/domain/schema.ts.

import type { ButtonOutcome, DecisionRecord, Spot, SrsRecord } from '../../src/domain/types';

const DEFAULT_BUTTON_OUTCOMES: ButtonOutcome[] = [
  { button: 'fold', enabled: true, sublabel: 'Retirarse', coverage: 'en_arbol', grade: 'suboptimal', score: 0, isBest: false },
  { button: 'call', enabled: true, sublabel: 'Igualar', coverage: 'en_arbol', grade: 'suboptimal', score: 0, isBest: false },
  { button: 'bet33', enabled: true, sublabel: 'Apostar 33%', coverage: 'en_arbol', grade: 'suboptimal', score: 0, isBest: false },
  { button: 'bet75', enabled: true, sublabel: 'Apostar 75%', coverage: 'en_arbol', grade: 'suboptimal', score: 0, isBest: false },
  { button: 'raise', enabled: true, sublabel: 'Subir', coverage: 'en_arbol', grade: 'optimal', score: 1, isBest: true },
];

export function makeSpot(overrides: Partial<Spot> = {}): Spot {
  const conceptId = overrides.conceptId ?? 'c-manos-premium';
  const variantIndex = overrides.variantIndex ?? 0;
  return {
    id: `${conceptId}::v${variantIndex}`,
    conceptId,
    variantIndex,
    seed: 123456,
    nSimulations: 10000,
    sourceType: 'regla',
    ruleId: 'R_PREFLOP_CHART',
    ruleParams: {},
    heroHand: ['As', 'Ah'],
    board: [],
    street: 'preflop',
    heroPosition: 'UTG',
    villainPosition: 'BB',
    potTotalAtDecisionBB: 1.5,
    callAmountBB: 1,
    effectiveStackBB: 100,
    scriptHistory: ['Todos pasan hasta ti'],
    villainRange: 'AA',
    villainRangeLabelCopyId: 'range_label_chart_open',
    textureClass: 'mixta',
    rangeAdvantageBoard: 'neutral',
    allowedProfiles: ['base'],
    initialProfile: 'base',
    profiles: {},
    equity: 0.7,
    method: 'mc',
    samples: 10000,
    ci95Low: 0.68,
    ci95High: 0.72,
    potOddsRequired: 0.4,
    spr: 10,
    evCallShowdownBB: 1,
    buttonOutcomes: DEFAULT_BUTTON_OUTCOMES,
    metricsPriority: ['equity', 'potOdds'],
    motivoCopyId: 'motivo_test',
    consecuenciaCopyId: 'consecuencia_test',
    difficulty: 1,
    ...overrides,
  };
}

export const BASE_TIMESTAMP = Date.UTC(2026, 0, 1, 0, 0, 0);

export function makeDecisionRecord(overrides: Partial<DecisionRecord> = {}): DecisionRecord {
  return {
    id: 'rec-1',
    sessionId: 'sess-1',
    mode: 'lesson',
    lessonId: 'u1-l1-manos-y-posicion',
    conceptId: 'c-manos-premium',
    spotId: 'c-manos-premium::v0',
    variantIndex: 0,
    ruleId: 'R_PREFLOP_CHART',
    timestamp: BASE_TIMESTAMP,
    profile: 'base',
    position: 'BTN',
    street: 'preflop',
    textureClass: 'mixta',
    errorCategory: null,
    leakGroupKey: 'calle:preflop:none',
    chosenButton: 'raise',
    bestButtons: ['raise'],
    grade: 'optimal',
    score: 1,
    difficulty: 1,
    isFirstAttempt: true,
    coverage: 'en_arbol',
    xpAwarded: 10,
    elapsedMs: 2000,
    microQuestion: 'none',
    markedForReview: false,
    seal: 'regla',
    equity: 0.7,
    potOdds: 0.3,
    spr: 5,
    datasetHash: 'dataset-hash-test',
    ...overrides,
  };
}

export function makeSrsRecord(overrides: Partial<SrsRecord> = {}): SrsRecord {
  return {
    conceptId: 'c-manos-premium',
    fsrsCard: {
      due: new Date(BASE_TIMESTAMP).toISOString(),
      stability: 0,
      difficulty: 0,
      scheduled_days: 0,
      learning_steps: 0,
      reps: 0,
      lapses: 0,
      state: 0,
    },
    dueMs: BASE_TIMESTAMP,
    lastVariantId: null,
    reviewCount: 0,
    marked: false,
    ...overrides,
  };
}
