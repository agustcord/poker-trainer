import { describe, expect, it } from 'vitest';
import type { StreakState } from '../../src/domain/types';
import {
  MAX_FREEZES,
  addDaysISO,
  applyActivityDay,
  createInitialStreakState,
  isStreakActiveSession,
  isValidISODate,
  previewStreakAtDate,
} from '../../src/progress/streak';
import { makeDecisionRecord } from '../storage/fixtures';

function applyDays(state: StreakState, dates: string[]): StreakState {
  return dates.reduce((current, date) => applyActivityDay(current, date), state);
}

const JAN_1_TO_5 = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05'];

describe('streak — validación de fechas y estado inicial', () => {
  it('createInitialStreakState arranca con 2 freezes, racha 0 y sin actividad', () => {
    expect(createInitialStreakState()).toEqual({
      currentStreak: 0,
      longestStreak: 0,
      lastActiveDate: null,
      freezes: 2,
      activityDates: [],
    });
    expect(MAX_FREEZES).toBe(2);
  });

  it('valida YYYY-MM-DD real: acepta 2024-02-29 y rechaza 2026-02-30, 2026-02-29 y formatos raros', () => {
    expect(isValidISODate('2026-01-01')).toBe(true);
    expect(isValidISODate('2024-02-29')).toBe(true);
    expect(isValidISODate('2026-02-29')).toBe(false);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('2026-13-01')).toBe(false);
    expect(isValidISODate('20260101')).toBe(false);
    expect(isValidISODate('2026-1-1')).toBe(false);
    expect(() => applyActivityDay(createInitialStreakState(), '2026-02-30')).toThrow(/fecha/i);
    expect(() => previewStreakAtDate(createInitialStreakState(), '2026-02-30')).toThrow(/fecha/i);
    expect(() => applyActivityDay(createInitialStreakState(), '2026-13-01')).toThrow(/fecha/i);
  });

  it('addDaysISO suma y resta días calendario reales', () => {
    expect(addDaysISO('2026-01-01', 1)).toBe('2026-01-02');
    expect(addDaysISO('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDaysISO('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDaysISO('2024-02-28', 1)).toBe('2024-02-29');
  });
});

describe('streak — actividad consecutiva y freezes (§1.4)', () => {
  it('primer día activo → racha 1 y longest 1', () => {
    const state = applyActivityDay(createInitialStreakState(), '2026-01-01');
    expect(state).toEqual({
      currentStreak: 1,
      longestStreak: 1,
      lastActiveDate: '2026-01-01',
      freezes: 2,
      activityDates: ['2026-01-01'],
    });
  });

  it('5 días consecutivos 2026-01-01..05 → racha 5, longest 5, freezes intactos', () => {
    const state = applyDays(createInitialStreakState(), JAN_1_TO_5);
    expect(state.currentStreak).toBe(5);
    expect(state.longestStreak).toBe(5);
    expect(state.lastActiveDate).toBe('2026-01-05');
    expect(state.freezes).toBe(2);
    expect(state.activityDates).toEqual(JAN_1_TO_5);
  });

  it('racha 5 + 1 día salteado con 2 freezes: preview deja racha 5 y freezes 1; actividad de hoy → racha 6, freezes 1', () => {
    const state5 = applyDays(createInitialStreakState(), JAN_1_TO_5);

    const preview = previewStreakAtDate(state5, '2026-01-07');
    expect(preview.currentStreak).toBe(5);
    expect(preview.longestStreak).toBe(5);
    expect(preview.freezes).toBe(1);
    expect(preview.lastActiveDate).toBe('2026-01-06');
    // el día cubierto por freeze NO se agrega como actividad
    expect(preview.activityDates).toEqual(JAN_1_TO_5);

    const after = applyActivityDay(preview, '2026-01-07');
    expect(after.currentStreak).toBe(6);
    expect(after.longestStreak).toBe(6);
    expect(after.freezes).toBe(1);
    expect(after.lastActiveDate).toBe('2026-01-07');
    expect(after.activityDates).toEqual([...JAN_1_TO_5, '2026-01-07']);

    // Camino directo (sin preview) converge al mismo estado
    expect(applyActivityDay(state5, '2026-01-07')).toEqual(after);
  });

  it('4 días salteados con 2 freezes → la racha vuelve a 1 por la actividad de hoy y freezes 0', () => {
    const state5 = applyDays(createInitialStreakState(), JAN_1_TO_5);

    const preview = previewStreakAtDate(state5, '2026-01-10');
    expect(preview.currentStreak).toBe(0);
    expect(preview.freezes).toBe(0);
    expect(preview.longestStreak).toBe(5);
    expect(preview.lastActiveDate).toBe('2026-01-09');

    const after = applyActivityDay(preview, '2026-01-10');
    expect(after.currentStreak).toBe(1);
    expect(after.longestStreak).toBe(5);
    expect(after.freezes).toBe(0);
    expect(after.activityDates).toEqual([...JAN_1_TO_5, '2026-01-10']);

    const direct = applyActivityDay(state5, '2026-01-10');
    expect(direct).toEqual(after);
  });

  it('3 días salteados con 2 freezes: cubre 2 y reinicia racha al día actual (freezes 0, racha 1)', () => {
    const state5 = applyDays(createInitialStreakState(), JAN_1_TO_5);
    const after = applyActivityDay(state5, '2026-01-09');
    expect(after.currentStreak).toBe(1);
    expect(after.freezes).toBe(0);
  });

  it('2 días salteados con 2 freezes: ambos cubiertos y hoy suma +1 (racha 6, freezes 0)', () => {
    const state5 = applyDays(createInitialStreakState(), JAN_1_TO_5);
    const after = applyActivityDay(state5, '2026-01-08');
    expect(after.currentStreak).toBe(6);
    expect(after.freezes).toBe(0);
  });

  it('el día en curso (todayISO) nunca cuenta como perdido: preview del mismo día o del día siguiente no cambia nada', () => {
    const state5 = applyDays(createInitialStreakState(), JAN_1_TO_5);
    expect(previewStreakAtDate(state5, '2026-01-05')).toEqual(state5);
    expect(previewStreakAtDate(state5, '2026-01-06')).toEqual(state5);
    // idempotencia del preview
    const once = previewStreakAtDate(state5, '2026-01-07');
    expect(previewStreakAtDate(once, '2026-01-07')).toEqual(once);
  });

  it('registrar dos veces el mismo día es no-op', () => {
    const state5 = applyDays(createInitialStreakState(), JAN_1_TO_5);
    expect(applyActivityDay(state5, '2026-01-05')).toEqual(state5);
  });

  it('recupera +1 freeze cada 7 días activos consecutivos con tope 2', () => {
    const base: StreakState = {
      currentStreak: 6,
      longestStreak: 6,
      lastActiveDate: '2026-01-06',
      freezes: 0,
      activityDates: ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05', '2026-01-06'],
    };
    const day7 = applyActivityDay(base, '2026-01-07');
    expect(day7.currentStreak).toBe(7);
    expect(day7.freezes).toBe(1);

    let state = day7;
    for (let day = 8; day <= 13; day++) {
      state = applyActivityDay(state, `2026-01-${String(day).padStart(2, '0')}`);
    }
    expect(state.currentStreak).toBe(13);
    expect(state.freezes).toBe(1);

    state = applyActivityDay(state, '2026-01-14');
    expect(state.currentStreak).toBe(14);
    expect(state.freezes).toBe(2);

    for (let day = 15; day <= 21; day++) {
      state = applyActivityDay(state, `2026-01-${String(day).padStart(2, '0')}`);
    }
    expect(state.currentStreak).toBe(21);
    expect(state.freezes).toBe(2);
  });

  it('backfill de una fecha histórica anterior no altera la racha actual', () => {
    const state = applyDays(createInitialStreakState(), ['2026-01-03', '2026-01-04', '2026-01-05']);
    expect(state.currentStreak).toBe(3);
    const backfilled = applyActivityDay(state, '2026-01-01');
    expect(backfilled.currentStreak).toBe(3);
    expect(backfilled.lastActiveDate).toBe('2026-01-05');
    expect(backfilled.freezes).toBe(2);
    expect(backfilled.activityDates).toEqual(['2026-01-01', '2026-01-03', '2026-01-04', '2026-01-05']);
  });

  it('property sobre 500 días sintéticos: freezes ∈ [0,2], racha coherente, fechas ordenadas y únicas', () => {
    let seed = 987654321;
    const nextRand = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    let state = createInitialStreakState();
    for (let i = 0; i < 500; i++) {
      const date = addDaysISO('2026-01-01', i);
      state = previewStreakAtDate(state, date);
      expect(state.freezes).toBeGreaterThanOrEqual(0);
      expect(state.freezes).toBeLessThanOrEqual(2);
      if (nextRand() < 0.55) {
        state = applyActivityDay(state, date);
      }
      expect(Number.isInteger(state.freezes)).toBe(true);
      expect(state.freezes).toBeGreaterThanOrEqual(0);
      expect(state.freezes).toBeLessThanOrEqual(2);
      expect(state.currentStreak).toBeGreaterThanOrEqual(0);
      expect(state.longestStreak).toBeGreaterThanOrEqual(state.currentStreak);
      expect(state.activityDates.length).toBeLessThanOrEqual(400);
      expect(new Set(state.activityDates).size).toBe(state.activityDates.length);
      expect([...state.activityDates].sort()).toEqual(state.activityDates);
      for (const activityDate of state.activityDates) {
        expect(isValidISODate(activityDate)).toBe(true);
      }
      if (state.lastActiveDate !== null) {
        expect(isValidISODate(state.lastActiveDate)).toBe(true);
      }
    }
  });
});

describe('streak — criterio de día activo (sesión con >= 5 decisiones evaluadas)', () => {
  it('cuenta decisiones en_arbol de lesson/drill/srs y exige al menos 5', () => {
    const fiveLesson = Array.from({ length: 5 }, (_, i) =>
      makeDecisionRecord({ id: `s-${i}`, mode: 'lesson', coverage: 'en_arbol' }),
    );
    expect(isStreakActiveSession(fiveLesson)).toBe(true);
    expect(isStreakActiveSession(fiveLesson.slice(0, 4))).toBe(false);
    expect(isStreakActiveSession(fiveLesson.map((r) => ({ ...r, mode: 'drill' as const })))).toBe(true);
    expect(isStreakActiveSession(fiveLesson.map((r) => ({ ...r, mode: 'srs' as const })))).toBe(true);
    expect(isStreakActiveSession(fiveLesson.map((r) => ({ ...r, mode: 'lesson_review' as const })))).toBe(false);
    expect(
      isStreakActiveSession([
        ...fiveLesson.slice(0, 4),
        makeDecisionRecord({ id: 's-off', mode: 'lesson', coverage: 'fuera_de_arbol' }),
      ]),
    ).toBe(false);
  });
});
