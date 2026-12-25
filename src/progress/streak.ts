// Racha diaria y Streak Freezes (§1.4), puro y testeable con fechas sintéticas YYYY-MM-DD.
// Reglas exactas:
//  - Día activo: sesión completada con >= 5 decisiones evaluadas en modo lesson/drill/srs
//    (`isStreakActiveSession`; el controlador llama a `applyActivityDay` solo cuando se cumple).
//  - Arranca con 2 freezes, tope 2 (`MAX_FREEZES`).
//  - Al faltar días calendario cerrados se consume 1 freeze por día (máx. 2 días cubiertos).
//    Si los días faltantes superan los freezes disponibles, se consumen todos los freezes y la
//    racha se reinicia (el día de hoy vuelve a arrancar en 1).
//  - El día cubierto por freeze protege la racha pero NO suma +1: racha 5 + 1 día salteado con
//    2 freezes → tras reconciliar sigue 5 y freezes 1; con actividad de hoy → racha 6, freezes 1.
//  - El día `todayISO` en curso nunca cuenta como perdido.
//  - Recupera +1 freeze cada 7 días activos consecutivos (cuando la racha alcanza múltiplos de 7),
//    con tope 2.
//  - `lastActiveDate` actúa como ancla de reconciliación: puede quedar en un día cubierto por
//    freeze (ayer) tras `previewStreakAtDate`, para que reconciliar y luego registrar actividad no
//    consuma dos veces el mismo freeze. `activityDates` solo contiene días con actividad real.
//  - Invariantes: 0 <= freezes <= 2; activityDates ordenadas, únicas, YYYY-MM-DD reales, máx. 400.

import type { DecisionRecord, StreakState } from '../domain/types';

export const MAX_FREEZES = 2;
export const FREEZE_RECOVERY_STREAK_STEP = 7;
export const MAX_ACTIVITY_DATES = 400;
export const STREAK_ACTIVE_MIN_DECISIONS = 5;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export function isValidISODate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
  );
}

export function assertValidISODate(value: string, label = 'fecha'): void {
  if (!isValidISODate(value)) {
    throw new Error(`fecha inválida (${label}): "${value}" (se espera YYYY-MM-DD real)`);
  }
}

function isoToUtcMs(dateISO: string): number {
  const year = Number(dateISO.slice(0, 4));
  const month = Number(dateISO.slice(5, 7));
  const day = Number(dateISO.slice(8, 10));
  return Date.UTC(year, month - 1, day);
}

function utcMsToISO(ms: number): string {
  const date = new Date(ms);
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Suma (o resta) días calendario a una fecha YYYY-MM-DD usando aritmética UTC. */
export function addDaysISO(dateISO: string, days: number): string {
  assertValidISODate(dateISO, 'fecha');
  return utcMsToISO(isoToUtcMs(dateISO) + Math.trunc(days) * DAY_MS);
}

function daysBetweenISO(fromISO: string, toISO: string): number {
  return Math.round((isoToUtcMs(toISO) - isoToUtcMs(fromISO)) / DAY_MS);
}

function clampFreezes(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_FREEZES, Math.max(0, Math.trunc(value)));
}

export function createInitialStreakState(): StreakState {
  return {
    currentStreak: 0,
    longestStreak: 0,
    lastActiveDate: null,
    freezes: MAX_FREEZES,
    activityDates: [],
  };
}

function mergeActivityDates(dates: string[], dateISO: string): string[] {
  if (dates.includes(dateISO)) return dates;
  const next = [...dates, dateISO].sort();
  return next.length > MAX_ACTIVITY_DATES ? next.slice(next.length - MAX_ACTIVITY_DATES) : next;
}

function normalizeState(state: StreakState): StreakState {
  if (state.lastActiveDate !== null) {
    assertValidISODate(state.lastActiveDate, 'lastActiveDate');
  }
  const unique = new Set<string>();
  for (const date of state.activityDates) {
    assertValidISODate(date, 'activityDates');
    unique.add(date);
  }
  const sorted = [...unique].sort();
  const trimmed =
    sorted.length > MAX_ACTIVITY_DATES ? sorted.slice(sorted.length - MAX_ACTIVITY_DATES) : sorted;
  const currentStreak = Math.max(0, Math.trunc(state.currentStreak));
  const longestStreak = Math.max(currentStreak, Math.trunc(state.longestStreak));
  return {
    currentStreak,
    longestStreak,
    lastActiveDate: state.lastActiveDate,
    freezes: clampFreezes(state.freezes),
    activityDates: trimmed,
  };
}

/**
 * Estado al abrir la app un día `todayISO` sin registrar actividad todavía: reconcilia los días
 * completos ya cerrados anteriores a hoy consumiendo freezes (o reiniciando la racha a 0 si no
 * alcanzan). El día en curso nunca cuenta como perdido.
 */
export function previewStreakAtDate(state: StreakState, todayISO: string): StreakState {
  assertValidISODate(todayISO, 'todayISO');
  const base = normalizeState(state);
  if (base.lastActiveDate === null) return base;

  const dayDiff = daysBetweenISO(base.lastActiveDate, todayISO);
  if (dayDiff <= 1) return base;

  const missedClosedDays = dayDiff - 1;
  const covered = Math.min(missedClosedDays, base.freezes);
  const freezesLeft = base.freezes - covered;
  const streakBroken = missedClosedDays > base.freezes;
  const currentStreak = streakBroken ? 0 : base.currentStreak;
  return {
    currentStreak,
    longestStreak: Math.max(base.longestStreak, currentStreak),
    lastActiveDate: addDaysISO(todayISO, -1),
    freezes: clampFreezes(freezesLeft),
    activityDates: base.activityDates,
  };
}

/** Registra actividad en `todayISO` (día activo) y devuelve el estado nuevo (no muta el recibido). */
export function applyActivityDay(state: StreakState, todayISO: string): StreakState {
  assertValidISODate(todayISO, 'todayISO');
  const base = normalizeState(state);

  if (base.activityDates.includes(todayISO)) {
    return base;
  }

  if (base.lastActiveDate === null) {
    return {
      currentStreak: 1,
      longestStreak: Math.max(base.longestStreak, 1),
      lastActiveDate: todayISO,
      freezes: clampFreezes(base.freezes),
      activityDates: mergeActivityDates(base.activityDates, todayISO),
    };
  }

  const dayDiff = daysBetweenISO(base.lastActiveDate, todayISO);
  // Fecha histórica anterior (o igual) al ancla: backfill sin alterar la racha actual.
  if (dayDiff <= 0) {
    return {
      ...base,
      activityDates: mergeActivityDates(base.activityDates, todayISO),
    };
  }

  const missedClosedDays = Math.max(0, dayDiff - 1);
  const covered = Math.min(missedClosedDays, base.freezes);
  let freezes = base.freezes - covered;
  let currentStreak: number;
  if (missedClosedDays > base.freezes) {
    currentStreak = 1;
  } else {
    currentStreak = base.currentStreak + 1;
  }

  if (currentStreak > 0 && currentStreak % FREEZE_RECOVERY_STREAK_STEP === 0) {
    freezes = Math.min(MAX_FREEZES, freezes + 1);
  }

  return {
    currentStreak,
    longestStreak: Math.max(base.longestStreak, currentStreak),
    lastActiveDate: todayISO,
    freezes: clampFreezes(freezes),
    activityDates: mergeActivityDates(base.activityDates, todayISO),
  };
}

/**
 * Criterio de día activo para racha: sesión completada con >= 5 decisiones evaluadas
 * (`coverage === 'en_arbol'`) en modo lesson, drill o srs.
 */
export function isStreakActiveSession(records: DecisionRecord[]): boolean {
  let evaluated = 0;
  for (const record of records) {
    if (
      record.coverage === 'en_arbol' &&
      (record.mode === 'lesson' || record.mode === 'drill' || record.mode === 'srs')
    ) {
      evaluated += 1;
    }
  }
  return evaluated >= STREAK_ACTIVE_MIN_DECISIONS;
}
