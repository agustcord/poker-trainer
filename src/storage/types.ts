// Contratos de almacenamiento local (T4, §3.5 del plan maestro; v2 aditiva para Kicker R4).
// `StoragePort` es el puerto único: lo implementan el adaptador IndexedDB (`db.ts`) y el adaptador
// en memoria (`memoryAdapter.ts`), de modo que la lógica de UI/controlador sea testeable sin navegador.
//
// v2 agrega `hand_log`, `session_log` y `lesson_progress` sin tocar los registros v1
// (`decision_log`, `srs_cards`, `kv_meta` siguen intactos). Los backups v1 y v2 se aceptan.

import { z } from 'zod';
import {
  cardSchema,
  decisionRecordSchema,
  sourceTypeSchema,
  streetSchema,
  srsRecordSchema,
} from '../domain/schema';
import type { DecisionRecord, SrsRecord } from '../domain/types';

/** Claves canónicas de `kv_meta` (§3.5 + sesión Kicker v2). */
export const META_KEYS = {
  schemaVersion: 'schemaVersion',
  datasetHash: 'datasetHash',
  streakState: 'streakState',
  lessonProgress: 'lessonProgress',
  totalXp: 'totalXp',
  onboarded: 'onboarded',
  dailyConceptMicroBonus: 'dailyConceptMicroBonus',
  lessonRunCounters: 'lessonRunCounters',
  kickerSession: 'kickerSession',
} as const;

// `z.unknown()` acepta `undefined`, así que se exige explícitamente que `fsrsCard` esté presente.
const storedSrsCardSchema = srsRecordSchema.superRefine((card, ctx) => {
  if (card.fsrsCard === undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['fsrsCard'],
      message: 'fsrsCard es obligatorio en srs_cards',
    });
  }
});

// ---------------------------------------------------------------------------
// v2 — registros de la mesa Kicker (aditivos, no tocan los stores v1)
// ---------------------------------------------------------------------------

export const verdictSchema = z.enum(['acierto', 'ajuste', 'error']);
export const leakKeySchema = z.enum(['Pot odds', 'Valor perdido', 'Fold de más', 'Farol sin plan']);
export const actionTypeSchema = z.enum(['fold', 'check', 'call', 'raise']);

export const handLogDecisionSchema = z
  .object({
    street: streetSchema,
    verdict: verdictSchema,
    leak: leakKeySchema.nullable(),
    takenShort: actionTypeSchema,
    takenLabel: z.string().min(1),
    recommendedLabel: z.string().min(1),
    equityPct: z.number().int().min(0).max(100),
    potOddsPct: z.number().int().min(0).max(100),
    title: z.string().min(1),
    text: z.string().min(1),
    seal: sourceTypeSchema,
  })
  .strict();

export const handLogRecordSchema = z
  .object({
    handId: z.string().min(1),
    seed: z.number().int().min(0).max(0xffffffff),
    handNumber: z.number().int().min(1),
    heroCards: z.array(cardSchema).length(2),
    board: z.array(cardSchema).max(5),
    result: z.enum(['win', 'lose', 'split']),
    potDelta: z.number().int(),
    stackAfter: z.number().int().min(0),
    decisions: z.array(handLogDecisionSchema),
  })
  .strict();

export const sessionLogRecordSchema = z
  .object({
    sessionId: z.string().min(1),
    seed: z.number().int().min(0).max(0xffffffff),
    handsPlayed: z.number().int().min(0),
    good: z.number().int().min(0),
    adjust: z.number().int().min(0),
    error: z.number().int().min(0),
    stackStart: z.number().int().min(0),
    stackEnd: z.number().int().min(0),
  })
  .strict();

export const lessonProgressRecordSchema = z
  .object({
    lessonId: z.string().min(1),
    read: z.boolean(),
    quizDone: z.boolean(),
    quizCorrect: z.boolean(),
  })
  .strict();

export type HandLogDecisionRecord = z.infer<typeof handLogDecisionSchema>;
export type HandLogRecord = z.infer<typeof handLogRecordSchema>;
export type SessionLogRecord = z.infer<typeof sessionLogRecordSchema>;
export type LessonProgressRecord = z.infer<typeof lessonProgressRecordSchema>;

export const backupFileSchema = z
  .object({
    schemaVersion: z.union([z.literal(1), z.literal(2)]),
    exportedAt: z.string().min(1),
    decisionLog: z.array(decisionRecordSchema),
    srsCards: z.array(storedSrsCardSchema),
    handLog: z.array(handLogRecordSchema).optional(),
    sessionLog: z.array(sessionLogRecordSchema).optional(),
    lessonProgress: z.array(lessonProgressRecordSchema).optional(),
    meta: z.record(z.unknown()),
  })
  .strict();

export interface BackupFile {
  schemaVersion: 1 | 2;
  exportedAt: string;
  decisionLog: DecisionRecord[];
  srsCards: SrsRecord[];
  handLog: HandLogRecord[];
  sessionLog: SessionLogRecord[];
  lessonProgress: LessonProgressRecord[];
  meta: Record<string, unknown>;
}

export interface StoragePort {
  /** Todos los `DecisionRecord` válidos, ordenados por `timestamp` asc (desempate `id`). */
  getAllDecisionRecords(): Promise<DecisionRecord[]>;
  /** Valida contra zod antes de escribir; lanza si el registro no cumple el contrato. */
  putDecisionRecord(record: DecisionRecord): Promise<void>;
  /** `null` si no existe tarjeta para el concepto. */
  getSrsRecord(conceptId: string): Promise<SrsRecord | null>;
  putSrsRecord(record: SrsRecord): Promise<void>;
  /** Todas las tarjetas válidas, ordenadas por `conceptId` asc. */
  getAllSrsRecords(): Promise<SrsRecord[]>;
  /** `undefined` si la clave no existe. */
  getMeta(key: string): Promise<unknown>;
  setMeta(key: string, value: unknown): Promise<void>;
  /** v2: manos cerradas de la mesa Kicker, ordenadas por `handId` asc. */
  getAllHandLogs(): Promise<HandLogRecord[]>;
  putHandLog(record: HandLogRecord): Promise<void>;
  /** v2: resúmenes de sesión Kicker, ordenados por `sessionId` asc. */
  getAllSessionLogs(): Promise<SessionLogRecord[]>;
  putSessionLog(record: SessionLogRecord): Promise<void>;
  /** v2: progreso de lecciones; `null` si no existe. */
  getLessonProgress(lessonId: string): Promise<LessonProgressRecord | null>;
  putLessonProgress(record: LessonProgressRecord): Promise<void>;
  /** v2: todo el progreso de lecciones, ordenado por `lessonId` asc. */
  getAllLessonProgress(): Promise<LessonProgressRecord[]>;
  /** Snapshot completo validable/importable (schemaVersion 2). */
  exportAll(): Promise<BackupFile>;
  /** Valida con zod ANTES de escribir; si es inválido rechaza sin tocar los datos previos. */
  importAll(backup: BackupFile): Promise<void>;
}

export function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
