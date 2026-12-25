import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  curriculumFileSchema,
  decisionRecordSchema,
  parseCurriculum,
  srsRecordSchema,
  spotSchema,
  streakStateSchema,
} from '../../src/domain/schema';

const raw = JSON.parse(
  readFileSync(new URL('../../src/content/generated/curriculum.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe('domain/schema — parseCurriculum', () => {
  it('parsea el curriculum.json real del disco sin errores', () => {
    const curriculum = parseCurriculum(raw);
    expect(curriculum.schemaVersion).toBe(1);
    expect(curriculum.lessons).toHaveLength(12);
    expect(curriculum.concepts).toHaveLength(34);
    expect(curriculum.spots).toHaveLength(408);
  });

  it('lanza error descriptivo con el path zod cuando el JSON está corrupto', () => {
    const corrupted = clone(raw) as { spots: Array<{ equity: number; id: string }> };
    corrupted.spots[3].equity = 1.4;
    expect(() => parseCurriculum(corrupted)).toThrow(/Currículo inválido/);
    expect(() => parseCurriculum(corrupted)).toThrow(/spots\.3\.equity/);
  });

  it('rechaza un currículo con conteos alterados', () => {
    const corrupted = clone(raw) as { spots: unknown[] };
    corrupted.spots = corrupted.spots.slice(0, 407);
    const result = curriculumFileSchema.safeParse(corrupted);
    expect(result.success).toBe(false);
  });
});

describe('domain/schema — Spot y ButtonOutcome', () => {
  it('rechaza botón deshabilitado sin disabledReason y botón en árbol sin grade', () => {
    const corrupted = clone(raw) as { spots: Array<{ buttonOutcomes: Array<Record<string, unknown>> }> };
    const spot = corrupted.spots[0];
    const disabled = spot.buttonOutcomes.find((o) => o.enabled === false);
    expect(disabled).toBeDefined();
    if (disabled) delete disabled.disabledReason;
    expect(spotSchema.safeParse(spot).success).toBe(false);

    const corrupted2 = clone(raw) as { spots: Array<{ buttonOutcomes: Array<Record<string, unknown>> }> };
    const spot2 = corrupted2.spots[0];
    const enabled = spot2.buttonOutcomes.find((o) => o.enabled === true);
    expect(enabled).toBeDefined();
    if (enabled) delete enabled.grade;
    expect(spotSchema.safeParse(spot2).success).toBe(false);
  });

  it('rechaza score incoherente con grade', () => {
    const corrupted = clone(raw) as { spots: Array<{ buttonOutcomes: Array<Record<string, unknown>> }> };
    const outcome = corrupted.spots[0].buttonOutcomes.find((o) => o.enabled === true && o.coverage === 'en_arbol');
    expect(outcome).toBeDefined();
    if (outcome) {
      outcome.grade = 'optimal';
      outcome.score = 0;
    }
    expect(spotSchema.safeParse(corrupted.spots[0]).success).toBe(false);
  });

  it('rechaza nodo all-in (callAmountBB >= effectiveStackBB)', () => {
    const corrupted = clone(raw) as { spots: Array<{ callAmountBB: number; effectiveStackBB: number }> };
    corrupted.spots[0].callAmountBB = corrupted.spots[0].effectiveStackBB;
    expect(spotSchema.safeParse(corrupted.spots[0]).success).toBe(false);
  });
});

describe('domain/schema — DecisionRecord, SrsRecord y StreakState', () => {
  it('acepta un DecisionRecord válido y rechaza uno con coverage inválido', () => {
    const record = {
      id: 'd1',
      sessionId: 's1',
      mode: 'lesson',
      lessonId: 'u1-l1-manos-y-posicion',
      conceptId: 'c-manos-premium',
      spotId: 'c-manos-premium::v0',
      variantIndex: 0,
      ruleId: 'R_PREFLOP_CHART',
      timestamp: 1700000000000,
      profile: 'base',
      position: 'UTG',
      street: 'preflop',
      textureClass: 'mixta',
      errorCategory: null,
      leakGroupKey: 'calle:preflop:overfold',
      chosenButton: 'fold',
      bestButtons: ['raise'],
      grade: 'suboptimal',
      score: 0,
      difficulty: 1,
      isFirstAttempt: true,
      coverage: 'en_arbol',
      xpAwarded: 0,
      elapsedMs: 1200,
      microQuestion: 'none',
      markedForReview: false,
      seal: 'regla',
      equity: 0.55,
      potOdds: 0.4,
      spr: 66.6,
      datasetHash: 'abc123',
    };
    expect(decisionRecordSchema.safeParse(record).success).toBe(true);
    expect(decisionRecordSchema.safeParse({ ...record, coverage: 'otro' }).success).toBe(false);
  });

  it('acepta un SrsRecord válido', () => {
    const srs = {
      conceptId: 'c-manos-premium',
      fsrsCard: { due: '2026-12-25T00:00:00.000Z' },
      dueMs: 1790000000000,
      lastVariantId: 'c-manos-premium::v0',
      reviewCount: 1,
      marked: false,
    };
    expect(srsRecordSchema.safeParse(srs).success).toBe(true);
    expect(srsRecordSchema.safeParse({ ...srs, reviewCount: -1 }).success).toBe(false);
  });

  it('StreakState exige freezes 0..2, fechas ordenadas únicas y currentStreak <= longestStreak', () => {
    const streak = {
      currentStreak: 3,
      longestStreak: 5,
      lastActiveDate: '2026-12-24',
      freezes: 2,
      activityDates: ['2026-12-22', '2026-12-23', '2026-12-24'],
    };
    expect(streakStateSchema.safeParse(streak).success).toBe(true);
    expect(streakStateSchema.safeParse({ ...streak, freezes: 3 }).success).toBe(false);
    expect(streakStateSchema.safeParse({ ...streak, activityDates: ['2026-12-24', '2026-12-23'] }).success).toBe(false);
    expect(
      streakStateSchema.safeParse({ ...streak, activityDates: ['2026-12-23', '2026-12-23'] }).success,
    ).toBe(false);
    expect(streakStateSchema.safeParse({ ...streak, currentStreak: 6 }).success).toBe(false);
  });
});
