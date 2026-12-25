// XP: fórmula exacta §1.4. Ninguna función acepta `elapsedMs` (I8: el tiempo jamás entra a la fórmula).
//  - primer intento en lesson/drill: optimal +10, acceptable +6, suboptimal +0
//  - micro-pregunta correcta elegible (+2) una sola vez por conceptId por día calendario local
//  - completar lección por primera vez en el día: +10
//  - srs primer intento del día por tarjeta: optimal +8, acceptable +5, suboptimal +0
//  - lesson_review y off_tree: siempre +0 (off_tree lo garantiza el controlador, acá no hay modo off_tree)
//  - nunca XP negativa

import type { Grade } from '../domain/types';
import { assertValidISODate } from './streak';

export type XpMode = 'lesson' | 'lesson_review' | 'srs' | 'drill';

export interface XpForDecisionInput {
  grade: Grade;
  mode: XpMode;
  isFirstAttempt: boolean;
  microQuestionBonusEligible: boolean;
}

export interface LessonProgressEntry {
  completedCount: number;
  bestScorePct: number;
  lastCompletedDate: string;
}

export const XP_LESSON_BY_GRADE: Record<Grade, number> = {
  optimal: 10,
  acceptable: 6,
  suboptimal: 0,
};

export const XP_SRS_BY_GRADE: Record<Grade, number> = {
  optimal: 8,
  acceptable: 5,
  suboptimal: 0,
};

export const MICRO_QUESTION_BONUS_XP = 2;
export const LESSON_COMPLETION_XP = 10;

/**
 * XP de una decisión. La micro-pregunta suma su +2 en `lesson`/`drill` cuando
 * `microQuestionBonusEligible` es true (el llamador ya verificó el tope diario por concepto con
 * `canAwardMicroBonus`); error u omisión llegan con `false` y suman 0 (nunca resta).
 */
export function xpForDecision(input: XpForDecisionInput): number {
  const { grade, mode, isFirstAttempt, microQuestionBonusEligible } = input;
  if (mode === 'lesson_review') return 0;
  if (mode === 'srs') {
    return isFirstAttempt ? XP_SRS_BY_GRADE[grade] : 0;
  }
  const base = isFirstAttempt ? XP_LESSON_BY_GRADE[grade] : 0;
  const microBonus = microQuestionBonusEligible ? MICRO_QUESTION_BONUS_XP : 0;
  return base + microBonus;
}

/** +10 XP por completar la lección: solo si no se completó ya en la fecha calendario local `todayISO`. */
export function canAwardLessonCompletionXp(
  lessonProgress: LessonProgressEntry | undefined | null,
  todayISO: string,
): boolean {
  assertValidISODate(todayISO, 'todayISO');
  if (lessonProgress === undefined || lessonProgress === null) return true;
  return lessonProgress.lastCompletedDate !== todayISO;
}

/**
 * `dailyConceptMicroBonus` es `Record<YYYY-MM-DD, conceptId[]>` (clave `dailyConceptMicroBonus`
 * de `kv_meta`): el bonus de micro-pregunta se otorga una sola vez por conceptId por día.
 */
export function canAwardMicroBonus(
  dailyMap: Record<string, string[]> | undefined | null,
  conceptId: string,
  todayISO: string,
): boolean {
  assertValidISODate(todayISO, 'todayISO');
  const awardedToday = dailyMap?.[todayISO] ?? [];
  return !awardedToday.includes(conceptId);
}
