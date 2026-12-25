import { describe, expect, it } from 'vitest';
import {
  canAwardLessonCompletionXp,
  canAwardMicroBonus,
  xpForDecision,
} from '../../src/progress/xp';
import type { Grade } from '../../src/domain/types';
import { makeDecisionRecord } from '../storage/fixtures';

describe('xp — fórmula exacta §1.4', () => {
  it('lesson/drill primer intento: optimal +10, acceptable +6, suboptimal +0', () => {
    for (const mode of ['lesson', 'drill'] as const) {
      expect(xpForDecision({ grade: 'optimal', mode, isFirstAttempt: true, microQuestionBonusEligible: false })).toBe(10);
      expect(xpForDecision({ grade: 'acceptable', mode, isFirstAttempt: true, microQuestionBonusEligible: false })).toBe(6);
      expect(xpForDecision({ grade: 'suboptimal', mode, isFirstAttempt: true, microQuestionBonusEligible: false })).toBe(0);
    }
  });

  it('lesson/drill que no son primer intento dan 0 XP', () => {
    for (const grade of ['optimal', 'acceptable', 'suboptimal'] as const) {
      expect(xpForDecision({ grade, mode: 'lesson', isFirstAttempt: false, microQuestionBonusEligible: false })).toBe(0);
      expect(xpForDecision({ grade, mode: 'drill', isFirstAttempt: false, microQuestionBonusEligible: false })).toBe(0);
    }
  });

  it('micro-pregunta correcta elegible suma +2 una sola vez y nunca resta', () => {
    expect(xpForDecision({ grade: 'optimal', mode: 'lesson', isFirstAttempt: true, microQuestionBonusEligible: true })).toBe(12);
    expect(xpForDecision({ grade: 'acceptable', mode: 'lesson', isFirstAttempt: true, microQuestionBonusEligible: true })).toBe(8);
    expect(xpForDecision({ grade: 'suboptimal', mode: 'lesson', isFirstAttempt: true, microQuestionBonusEligible: true })).toBe(2);
    // omitida / incorrecta → bonus no elegible → 0 extra (nunca negativo)
    expect(xpForDecision({ grade: 'suboptimal', mode: 'lesson', isFirstAttempt: true, microQuestionBonusEligible: false })).toBe(0);
  });

  it('srs primer intento del día por tarjeta: optimal +8, acceptable +5, suboptimal +0', () => {
    expect(xpForDecision({ grade: 'optimal', mode: 'srs', isFirstAttempt: true, microQuestionBonusEligible: false })).toBe(8);
    expect(xpForDecision({ grade: 'acceptable', mode: 'srs', isFirstAttempt: true, microQuestionBonusEligible: false })).toBe(5);
    expect(xpForDecision({ grade: 'suboptimal', mode: 'srs', isFirstAttempt: true, microQuestionBonusEligible: false })).toBe(0);
    expect(xpForDecision({ grade: 'optimal', mode: 'srs', isFirstAttempt: false, microQuestionBonusEligible: false })).toBe(0);
    // micro-pregunta no existe en SRS: no suma bonus
    expect(xpForDecision({ grade: 'optimal', mode: 'srs', isFirstAttempt: true, microQuestionBonusEligible: true })).toBe(8);
  });

  it('lesson_review siempre da 0 XP', () => {
    for (const grade of ['optimal', 'acceptable', 'suboptimal'] as const) {
      for (const isFirstAttempt of [true, false]) {
        for (const microQuestionBonusEligible of [true, false]) {
          expect(
            xpForDecision({ grade, mode: 'lesson_review', isFirstAttempt, microQuestionBonusEligible }),
          ).toBe(0);
        }
      }
    }
  });

  it('canAwardLessonCompletionXp: +10 solo la primera vez en el día', () => {
    expect(canAwardLessonCompletionXp(undefined, '2026-01-10')).toBe(true);
    expect(
      canAwardLessonCompletionXp(
        { completedCount: 1, bestScorePct: 80, lastCompletedDate: '2026-01-09' },
        '2026-01-10',
      ),
    ).toBe(true);
    expect(
      canAwardLessonCompletionXp(
        { completedCount: 1, bestScorePct: 80, lastCompletedDate: '2026-01-10' },
        '2026-01-10',
      ),
    ).toBe(false);
    expect(() =>
      canAwardLessonCompletionXp(
        { completedCount: 1, bestScorePct: 80, lastCompletedDate: '2026-01-10' },
        '2026-02-30',
      ),
    ).toThrow(/fecha/i);
  });

  it('canAwardMicroBonus: una sola vez por conceptId por día calendario local', () => {
    const empty: Record<string, string[]> = {};
    expect(canAwardMicroBonus(empty, 'c1', '2026-01-10')).toBe(true);
    const map: Record<string, string[]> = { '2026-01-10': ['c1'] };
    expect(canAwardMicroBonus(map, 'c1', '2026-01-10')).toBe(false);
    expect(canAwardMicroBonus(map, 'c2', '2026-01-10')).toBe(true);
    expect(canAwardMicroBonus(map, 'c1', '2026-01-11')).toBe(true);
    expect(map).toEqual({ '2026-01-10': ['c1'] });
  });

  it('I8: misma secuencia con elapsedMs 200 vs 900.000 produce XP total idéntica', () => {
    const sequence: Array<{ grade: Grade; mode: 'lesson' | 'drill' | 'srs' | 'lesson_review'; isFirstAttempt: boolean; micro: boolean }> = [
      { grade: 'optimal', mode: 'lesson', isFirstAttempt: true, micro: true },
      { grade: 'acceptable', mode: 'lesson', isFirstAttempt: true, micro: false },
      { grade: 'suboptimal', mode: 'lesson', isFirstAttempt: true, micro: false },
      { grade: 'optimal', mode: 'drill', isFirstAttempt: true, micro: false },
      { grade: 'optimal', mode: 'srs', isFirstAttempt: true, micro: false },
      { grade: 'acceptable', mode: 'srs', isFirstAttempt: true, micro: false },
      { grade: 'suboptimal', mode: 'srs', isFirstAttempt: true, micro: false },
      { grade: 'optimal', mode: 'lesson_review', isFirstAttempt: true, micro: false },
      { grade: 'optimal', mode: 'lesson', isFirstAttempt: false, micro: false },
    ];

    const totalWithElapsed = (elapsedMs: number): number =>
      sequence.reduce((total, step, index) => {
        const record = makeDecisionRecord({
          id: `seq-${index}`,
          grade: step.grade,
          score: step.grade === 'optimal' ? 1 : step.grade === 'acceptable' ? 0.85 : 0,
          mode: step.mode,
          isFirstAttempt: step.isFirstAttempt,
          elapsedMs,
        });
        const xp = xpForDecision({
          grade: record.grade,
          mode: record.mode,
          isFirstAttempt: record.isFirstAttempt,
          microQuestionBonusEligible: step.micro,
        });
        return total + xp;
      }, 0);

    const fast = totalWithElapsed(200);
    const slow = totalWithElapsed(900000);
    expect(fast).toBe(slow);
    expect(fast).toBe(12 + 6 + 0 + 10 + 8 + 5 + 0 + 0 + 0);
  });
});
