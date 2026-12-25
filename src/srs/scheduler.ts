// Adaptador propio sobre `ts-fsrs@6.0.1` (única dependencia del algoritmo SRS).
// Firmas reales verificadas en node_modules/ts-fsrs/dist/index.d.mts (v6.0.1) antes de importar:
//   - export declare const fsrs: (params?: Partial<FSRSParameters>) => FSRS;
//   - export declare function createEmptyCard(now?: DateInput): Card;   // DateInput = Date | number | string
//   - FSRS.next(card: CardInput | Card, now: DateInput, grade: Grade): RecordLogItem; // { card: Card; log: ReviewLog }
//   - export declare enum Rating { Manual = 0, Again = 1, Hard = 2, Good = 3, Easy = 4 }
//   - interface Card { due: Date; stability: number; difficulty: number; scheduled_days: number;
//                      learning_steps: number; reps: number; lapses: number; state: State; last_review?: Date }
//   - interface FSRSParameters { request_retention; maximum_interval; w; enable_fuzz: boolean; ... }
//     `enable_fuzz` EXISTE en 6.0.1 (default_enable_fuzz = false) y se fija en false explícitamente
//     para que los intervalos sean 100% reproducibles con `nowMs` fijo (sin aleatoriedad externa).
// Verificado en runtime bajo Node v22.23.4 pese al aviso EBADENGINE (ts-fsrs declara node>=24).

import { createEmptyCard, fsrs, Rating, type Card, type FSRS, type Grade } from 'ts-fsrs';
import { z } from 'zod';
import type { SrsRecord } from '../domain/types';

export type SrsGrade = 'again' | 'good';

export interface SerializedFsrsCard {
  due: string;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: string;
}

const serializedCardSchema = z
  .object({
    due: z.string().min(1),
    stability: z.number().finite(),
    difficulty: z.number().finite(),
    scheduled_days: z.number().finite(),
    learning_steps: z.number().finite(),
    reps: z.number().int(),
    lapses: z.number().int(),
    state: z.number().int(),
    last_review: z.string().min(1).optional(),
  })
  .strict();

const FSRS_OPTIONS = { enable_fuzz: false } as const;

let schedulerInstance: FSRS | null = null;

function getScheduler(): FSRS {
  if (schedulerInstance === null) {
    schedulerInstance = fsrs(FSRS_OPTIONS);
  }
  return schedulerInstance;
}

/** Convierte un `Card` real (fechas `Date`) al formato persistible con fechas ISO string. */
export function serializeCard(card: Card): SerializedFsrsCard {
  const serialized: SerializedFsrsCard = {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
  };
  if (card.last_review instanceof Date) {
    serialized.last_review = card.last_review.toISOString();
  }
  return serialized;
}

/** Inverso de `serializeCard`: valida forma y devuelve un `Card` con fechas `Date` reales. */
export function deserializeCard(data: unknown): Card {
  const parsed = serializedCardSchema.safeParse(data);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join(' | ');
    throw new Error(`Tarjeta FSRS serializada inválida: ${detail}`);
  }
  const value = parsed.data;
  const due = new Date(value.due);
  if (Number.isNaN(due.getTime())) {
    throw new Error(`Tarjeta FSRS serializada inválida: due "${value.due}" no es fecha ISO`);
  }
  let lastReview: Date | undefined;
  if (value.last_review !== undefined) {
    lastReview = new Date(value.last_review);
    if (Number.isNaN(lastReview.getTime())) {
      throw new Error(`Tarjeta FSRS serializada inválida: last_review "${value.last_review}" no es fecha ISO`);
    }
  }
  const card: Card = {
    due,
    stability: value.stability,
    difficulty: value.difficulty,
    scheduled_days: value.scheduled_days,
    learning_steps: value.learning_steps,
    reps: value.reps,
    lapses: value.lapses,
    state: value.state as Card['state'],
  };
  if (lastReview !== undefined) {
    card.last_review = lastReview;
  }
  return card;
}

function assertFiniteNow(nowMs: number): void {
  if (!Number.isFinite(nowMs)) {
    throw new Error(`nowMs debe ser un número finito (recibió ${String(nowMs)})`);
  }
}

/** Crea el registro SRS inicial de un concepto: tarjeta FSRS nueva, vence ya (`dueMs = nowMs`). */
export function createSrsCard(conceptId: string, nowMs: number): SrsRecord {
  assertFiniteNow(nowMs);
  const card = createEmptyCard(new Date(nowMs));
  return {
    conceptId,
    fsrsCard: serializeCard(card),
    dueMs: card.due.getTime(),
    lastVariantId: null,
    reviewCount: 0,
    marked: false,
  };
}

/**
 * Califica una tarjeta (`again` → `Rating.Again`, `good` → `Rating.Good`) y devuelve un registro
 * nuevo (no muta el recibido) con `dueMs` numérico y `fsrsCard` serializado con fechas ISO.
 */
export function gradeSrsCard(rec: SrsRecord, grade: SrsGrade, nowMs: number): SrsRecord {
  assertFiniteNow(nowMs);
  const card = deserializeCard(rec.fsrsCard);
  const rating: Grade = grade === 'again' ? Rating.Again : Rating.Good;
  const result = getScheduler().next(card, new Date(nowMs), rating);
  return {
    ...rec,
    fsrsCard: serializeCard(result.card),
    dueMs: result.card.due.getTime(),
    reviewCount: rec.reviewCount + 1,
  };
}
