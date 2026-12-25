// Contratos de almacenamiento local (T4, §3.5 del plan maestro).
// `StoragePort` es el puerto único: lo implementan el adaptador IndexedDB (`db.ts`) y el adaptador
// en memoria (`memoryAdapter.ts`), de modo que la lógica de UI/controlador sea testeable sin navegador.

import { z } from 'zod';
import { decisionRecordSchema, srsRecordSchema } from '../domain/schema';
import type { DecisionRecord, SrsRecord } from '../domain/types';

/** Claves canónicas de `kv_meta` (§3.5). */
export const META_KEYS = {
  schemaVersion: 'schemaVersion',
  datasetHash: 'datasetHash',
  streakState: 'streakState',
  lessonProgress: 'lessonProgress',
  totalXp: 'totalXp',
  onboarded: 'onboarded',
  dailyConceptMicroBonus: 'dailyConceptMicroBonus',
  lessonRunCounters: 'lessonRunCounters',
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

export const backupFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    exportedAt: z.string().min(1),
    decisionLog: z.array(decisionRecordSchema),
    srsCards: z.array(storedSrsCardSchema),
    meta: z.record(z.unknown()),
  })
  .strict();

export interface BackupFile {
  schemaVersion: 1;
  exportedAt: string;
  decisionLog: DecisionRecord[];
  srsCards: SrsRecord[];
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
  /** Snapshot completo validable/importable (schemaVersion 1). */
  exportAll(): Promise<BackupFile>;
  /** Valida con zod ANTES de escribir; si es inválido rechaza sin tocar los datos previos. */
  importAll(backup: BackupFile): Promise<void>;
}

export function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
