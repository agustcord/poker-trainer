// Adaptador en memoria de `StoragePort`: determinista, limpio por instancia y sin efectos externos.
// Se usa en tests unitarios de controlador/UI y como referencia de comportamiento del adaptador IndexedDB.

import { decisionRecordSchema, srsRecordSchema } from '../domain/schema';
import type { DecisionRecord, SrsRecord } from '../domain/types';
import { SCHEMA_VERSION, parseBackupFile } from './migrations';
import {
  compareStrings,
  handLogRecordSchema,
  lessonProgressRecordSchema,
  sessionLogRecordSchema,
  type BackupFile,
  type HandLogRecord,
  type LessonProgressRecord,
  type SessionLogRecord,
  type StoragePort,
} from './types';

function cloneJson<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

function issuesDetail(error: { issues: Array<{ path: Array<string | number>; message: string }> }): string {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join(' | ');
}

function parseDecisionRecord(record: DecisionRecord): DecisionRecord {
  const result = decisionRecordSchema.safeParse(record);
  if (!result.success) throw new Error(`Registro de decisión inválido: ${issuesDetail(result.error)}`);
  return result.data as DecisionRecord;
}

function parseSrsRecord(record: SrsRecord): SrsRecord {
  const result = srsRecordSchema.safeParse(record);
  if (!result.success) throw new Error(`Tarjeta SRS inválida: ${issuesDetail(result.error)}`);
  return result.data as SrsRecord;
}

function parseHandLog(record: HandLogRecord): HandLogRecord {
  const result = handLogRecordSchema.safeParse(record);
  if (!result.success) throw new Error(`Registro de mano inválido: ${issuesDetail(result.error)}`);
  return result.data;
}

function parseSessionLog(record: SessionLogRecord): SessionLogRecord {
  const result = sessionLogRecordSchema.safeParse(record);
  if (!result.success) throw new Error(`Registro de sesión inválido: ${issuesDetail(result.error)}`);
  return result.data;
}

function parseLessonProgress(record: LessonProgressRecord): LessonProgressRecord {
  const result = lessonProgressRecordSchema.safeParse(record);
  if (!result.success) throw new Error(`Progreso de lección inválido: ${issuesDetail(result.error)}`);
  return result.data;
}

export function createMemoryStorage(): StoragePort {
  let decisions = new Map<string, DecisionRecord>();
  let srsCards = new Map<string, SrsRecord>();
  let meta = new Map<string, unknown>();
  let handLogs = new Map<string, HandLogRecord>();
  let sessionLogs = new Map<string, SessionLogRecord>();
  let lessonProgress = new Map<string, LessonProgressRecord>();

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

    async getAllHandLogs(): Promise<HandLogRecord[]> {
      return [...handLogs.values()]
        .map((record) => cloneJson(record))
        .sort((a, b) => compareStrings(a.handId, b.handId));
    },

    async putHandLog(record: HandLogRecord): Promise<void> {
      const valid = parseHandLog(record);
      handLogs.set(valid.handId, cloneJson(valid));
    },

    async getAllSessionLogs(): Promise<SessionLogRecord[]> {
      return [...sessionLogs.values()]
        .map((record) => cloneJson(record))
        .sort((a, b) => compareStrings(a.sessionId, b.sessionId));
    },

    async putSessionLog(record: SessionLogRecord): Promise<void> {
      const valid = parseSessionLog(record);
      sessionLogs.set(valid.sessionId, cloneJson(valid));
    },

    async getLessonProgress(lessonId: string): Promise<LessonProgressRecord | null> {
      const record = lessonProgress.get(lessonId);
      return record ? cloneJson(record) : null;
    },

    async putLessonProgress(record: LessonProgressRecord): Promise<void> {
      const valid = parseLessonProgress(record);
      lessonProgress.set(valid.lessonId, cloneJson(valid));
    },

    async getAllLessonProgress(): Promise<LessonProgressRecord[]> {
      return [...lessonProgress.values()]
        .map((record) => cloneJson(record))
        .sort((a, b) => compareStrings(a.lessonId, b.lessonId));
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
        handLog: [...handLogs.values()]
          .map((record) => cloneJson(record))
          .sort((a, b) => compareStrings(a.handId, b.handId)),
        sessionLog: [...sessionLogs.values()]
          .map((record) => cloneJson(record))
          .sort((a, b) => compareStrings(a.sessionId, b.sessionId)),
        lessonProgress: [...lessonProgress.values()]
          .map((record) => cloneJson(record))
          .sort((a, b) => compareStrings(a.lessonId, b.lessonId)),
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
      const nextHandLogs = new Map<string, HandLogRecord>();
      for (const record of parsed.handLog) {
        nextHandLogs.set(record.handId, cloneJson(record));
      }
      const nextSessionLogs = new Map<string, SessionLogRecord>();
      for (const record of parsed.sessionLog) {
        nextSessionLogs.set(record.sessionId, cloneJson(record));
      }
      const nextLessonProgress = new Map<string, LessonProgressRecord>();
      for (const record of parsed.lessonProgress) {
        nextLessonProgress.set(record.lessonId, cloneJson(record));
      }
      decisions = nextDecisions;
      srsCards = nextSrs;
      meta = nextMeta;
      handLogs = nextHandLogs;
      sessionLogs = nextSessionLogs;
      lessonProgress = nextLessonProgress;
    },
  };
}
