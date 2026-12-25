// Adaptador en memoria de `StoragePort`: determinista, limpio por instancia y sin efectos externos.
// Se usa en tests unitarios de controlador/UI y como referencia de comportamiento del adaptador IndexedDB.

import { decisionRecordSchema, srsRecordSchema } from '../domain/schema';
import type { DecisionRecord, SrsRecord } from '../domain/types';
import { SCHEMA_VERSION, parseBackupFile } from './migrations';
import { compareStrings, type BackupFile, type StoragePort } from './types';

function cloneJson<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

function parseDecisionRecord(record: DecisionRecord): DecisionRecord {
  const result = decisionRecordSchema.safeParse(record);
  if (!result.success) {
    const detail = result.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join(' | ');
    throw new Error(`Registro de decisión inválido: ${detail}`);
  }
  return result.data as DecisionRecord;
}

function parseSrsRecord(record: SrsRecord): SrsRecord {
  const result = srsRecordSchema.safeParse(record);
  if (!result.success) {
    const detail = result.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join(' | ');
    throw new Error(`Tarjeta SRS inválida: ${detail}`);
  }
  return result.data as SrsRecord;
}

export function createMemoryStorage(): StoragePort {
  let decisions = new Map<string, DecisionRecord>();
  let srsCards = new Map<string, SrsRecord>();
  let meta = new Map<string, unknown>();

  return {
    async getAllDecisionRecords(): Promise<DecisionRecord[]> {
      return [...decisions.values()]
        .map((record) => cloneJson(record))
        .sort((a, b) => a.timestamp - b.timestamp || compareStrings(a.id, b.id));
    },

    async putDecisionRecord(record: DecisionRecord): Promise<void> {
      const valid = parseDecisionRecord(record);
      decisions.set(valid.id, cloneJson(valid));
    },

    async getSrsRecord(conceptId: string): Promise<SrsRecord | null> {
      const record = srsCards.get(conceptId);
      return record ? cloneJson(record) : null;
    },

    async putSrsRecord(record: SrsRecord): Promise<void> {
      const valid = parseSrsRecord(record);
      srsCards.set(valid.conceptId, cloneJson(valid));
    },

    async getAllSrsRecords(): Promise<SrsRecord[]> {
      return [...srsCards.values()]
        .map((record) => cloneJson(record))
        .sort((a, b) => compareStrings(a.conceptId, b.conceptId));
    },

    async getMeta(key: string): Promise<unknown> {
      return cloneJson(meta.get(key));
    },

    async setMeta(key: string, value: unknown): Promise<void> {
      meta.set(key, cloneJson(value));
    },

    async exportAll(): Promise<BackupFile> {
      const exportedMeta: Record<string, unknown> = {};
      for (const [key, value] of meta) {
        exportedMeta[key] = cloneJson(value);
      }
      exportedMeta.schemaVersion = exportedMeta.schemaVersion ?? SCHEMA_VERSION;
      return {
        schemaVersion: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        decisionLog: [...decisions.values()]
          .map((record) => cloneJson(record))
          .sort((a, b) => a.timestamp - b.timestamp || compareStrings(a.id, b.id)),
        srsCards: [...srsCards.values()]
          .map((record) => cloneJson(record))
          .sort((a, b) => compareStrings(a.conceptId, b.conceptId)),
        meta: exportedMeta,
      };
    },

    async importAll(backup: BackupFile): Promise<void> {
      // Valida y construye mapas nuevos completos antes de reemplazar: si algo falla, el estado previo queda intacto.
      const parsed = parseBackupFile(backup);
      const nextDecisions = new Map<string, DecisionRecord>();
      for (const record of parsed.decisionLog) {
        nextDecisions.set(record.id, cloneJson(record));
      }
      const nextSrs = new Map<string, SrsRecord>();
      for (const card of parsed.srsCards) {
        nextSrs.set(card.conceptId, cloneJson(card));
      }
      const nextMeta = new Map<string, unknown>();
      for (const [key, value] of Object.entries(parsed.meta)) {
        nextMeta.set(key, cloneJson(value));
      }
      decisions = nextDecisions;
      srsCards = nextSrs;
      meta = nextMeta;
    },
  };
}
