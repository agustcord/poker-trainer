// Adaptador IndexedDB de `StoragePort` (§3.5): base `poker_trainer_db` versión 2 con stores
// v1 `decision_log` (índices by_concept, by_timestamp, by_profile, by_leak_key), `srs_cards`
// (keyPath conceptId) y `kv_meta` (keyPath key), más los stores v2 aditivos `hand_log`
// (keyPath handId), `session_log` (keyPath sessionId) y `lesson_progress` (keyPath lessonId).
// La migración v1→v2 es aditiva: no reescribe registros v1. Las transacciones se promisifican
// resolviendo en `oncomplete` y rechazando en `onerror`/`onabort`; toda lectura se valida con zod
// (los inválidos se ignoran en silencio para no romper la app).

import type { z } from 'zod';
import { decisionRecordSchema, srsRecordSchema } from '../domain/schema';
import type { DecisionRecord, SrsRecord } from '../domain/types';
import { DB_VERSION, SCHEMA_VERSION, parseBackupFile } from './migrations';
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

const DEFAULT_DB_NAME = 'poker_trainer_db';
const DECISION_STORE = 'decision_log';
const SRS_STORE = 'srs_cards';
const META_STORE = 'kv_meta';
const HAND_LOG_STORE = 'hand_log';
const SESSION_LOG_STORE = 'session_log';
const LESSON_PROGRESS_STORE = 'lesson_progress';
const ALL_STORES = [
  DECISION_STORE,
  SRS_STORE,
  META_STORE,
  HAND_LOG_STORE,
  SESSION_LOG_STORE,
  LESSON_PROGRESS_STORE,
] as const;

export interface IndexedDbStorageOptions {
  dbName?: string;
  idbFactory?: IDBFactory;
}

export interface IndexedDbStorage extends StoragePort {
  readonly dbName: string;
  /** Cierra la conexión abierta (los tests lo usan para simular «reabrir» y limpiar fake-indexeddb). */
  close(): void;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Error de request IndexedDB'));
  });
}

function transactionToPromise(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Error de transacción IndexedDB'));
    tx.onabort = () => reject(tx.error ?? new Error('Transacción IndexedDB abortada'));
  });
}

function metaRecordToValue(entry: unknown): { key: string; value: unknown } | null {
  if (entry === null || typeof entry !== 'object') return null;
  const candidate = entry as { key?: unknown; value?: unknown };
  if (typeof candidate.key !== 'string') return null;
  return { key: candidate.key, value: candidate.value };
}

function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join(' | ');
    throw new Error(`${label}: ${detail}`);
  }
  return parsed.data;
}

async function readAllValid<T>(db: IDBDatabase, storeName: string, schema: z.ZodType<T>): Promise<T[]> {
  const tx = db.transaction(storeName, 'readonly');
  const done = transactionToPromise(tx);
  const raw = await requestToPromise(tx.objectStore(storeName).getAll() as IDBRequest<unknown[]>);
  await done;
  const valid: T[] = [];
  for (const item of raw) {
    const parsed = schema.safeParse(item);
    if (parsed.success) valid.push(parsed.data);
  }
  return valid;
}

export function createIndexedDbStorage(options: IndexedDbStorageOptions = {}): IndexedDbStorage {
  const dbName = options.dbName ?? DEFAULT_DB_NAME;
  let dbPromise: Promise<IDBDatabase> | null = null;
  let dbInstance: IDBDatabase | null = null;

  function resolveFactory(): IDBFactory {
    if (options.idbFactory) return options.idbFactory;
    if (typeof indexedDB === 'undefined') {
      throw new Error(
        'IndexedDB no está disponible en este entorno; inyectá un StoragePort con setAppStorage() o usá createMemoryStorage().',
      );
    }
    return indexedDB;
  }

  function getDb(): Promise<IDBDatabase> {
    if (dbPromise) return dbPromise;
    const factory = resolveFactory();
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        request = factory.open(dbName, DB_VERSION);
      } catch (error) {
        reject(error instanceof Error ? error : new Error('No se pudo abrir IndexedDB'));
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(DECISION_STORE)) {
          const store = db.createObjectStore(DECISION_STORE, { keyPath: 'id' });
          store.createIndex('by_concept', 'conceptId', { unique: false });
          store.createIndex('by_timestamp', 'timestamp', { unique: false });
          store.createIndex('by_profile', 'profile', { unique: false });
          store.createIndex('by_leak_key', 'leakGroupKey', { unique: false });
        }
        if (!db.objectStoreNames.contains(SRS_STORE)) {
          db.createObjectStore(SRS_STORE, { keyPath: 'conceptId' });
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(HAND_LOG_STORE)) {
          db.createObjectStore(HAND_LOG_STORE, { keyPath: 'handId' });
        }
        if (!db.objectStoreNames.contains(SESSION_LOG_STORE)) {
          db.createObjectStore(SESSION_LOG_STORE, { keyPath: 'sessionId' });
        }
        if (!db.objectStoreNames.contains(LESSON_PROGRESS_STORE)) {
          db.createObjectStore(LESSON_PROGRESS_STORE, { keyPath: 'lessonId' });
        }
        const upgradeTx = request.transaction;
        if (upgradeTx) {
          upgradeTx.objectStore(META_STORE).put({ key: 'schemaVersion', value: SCHEMA_VERSION });
        }
      };
      request.onsuccess = () => {
        dbInstance = request.result;
        dbInstance.onversionchange = () => {
          dbInstance?.close();
          dbInstance = null;
          dbPromise = null;
        };
        resolve(dbInstance);
      };
      request.onerror = () => {
        const error = request.error;
        if (error && error.name === 'VersionError') {
          reject(
            new Error(
              `dbVersionMismatch: la base "${dbName}" existe con una versión superior a la conocida (${DB_VERSION})`,
            ),
          );
          return;
        }
        reject(error ?? new Error(`No se pudo abrir IndexedDB "${dbName}"`));
      };
      request.onblocked = () => reject(new Error(`IndexedDB "${dbName}" bloqueada por otra conexión abierta`));
    });
    dbPromise = opening;
    // Si la apertura falla, no cachear el rechazo: el próximo intento vuelve a abrir.
    opening.catch(() => {
      if (dbPromise === opening) dbPromise = null;
    });
    return opening;
  }

  return {
    dbName,

    close(): void {
      if (dbInstance) {
        dbInstance.close();
        dbInstance = null;
      }
      dbPromise = null;
    },

    async getAllDecisionRecords(): Promise<DecisionRecord[]> {
      const db = await getDb();
      const valid = await readAllValid(db, DECISION_STORE, decisionRecordSchema as unknown as z.ZodType<DecisionRecord>);
      valid.sort((a, b) => a.timestamp - b.timestamp || compareStrings(a.id, b.id));
      return valid;
    },

    async putDecisionRecord(record: DecisionRecord): Promise<void> {
      const valid = parseOrThrow(
        decisionRecordSchema as unknown as z.ZodType<DecisionRecord>,
        record,
        'Registro de decisión inválido',
      );
      const db = await getDb();
      const tx = db.transaction(DECISION_STORE, 'readwrite');
      const done = transactionToPromise(tx);
      tx.objectStore(DECISION_STORE).put(valid);
      await done;
    },

    async getSrsRecord(conceptId: string): Promise<SrsRecord | null> {
      const db = await getDb();
      const tx = db.transaction(SRS_STORE, 'readonly');
      const done = transactionToPromise(tx);
      const raw = await requestToPromise(tx.objectStore(SRS_STORE).get(conceptId) as IDBRequest<unknown>);
      await done;
      if (raw === undefined) return null;
      const parsed = srsRecordSchema.safeParse(raw);
      return parsed.success ? (parsed.data as SrsRecord) : null;
    },

    async putSrsRecord(record: SrsRecord): Promise<void> {
      const valid = parseOrThrow(srsRecordSchema as unknown as z.ZodType<SrsRecord>, record, 'Tarjeta SRS inválida');
      const db = await getDb();
      const tx = db.transaction(SRS_STORE, 'readwrite');
      const done = transactionToPromise(tx);
      tx.objectStore(SRS_STORE).put(valid);
      await done;
    },

    async getAllSrsRecords(): Promise<SrsRecord[]> {
      const db = await getDb();
      const valid = await readAllValid(db, SRS_STORE, srsRecordSchema as unknown as z.ZodType<SrsRecord>);
      valid.sort((a, b) => compareStrings(a.conceptId, b.conceptId));
      return valid;
    },

    async getMeta(key: string): Promise<unknown> {
      const db = await getDb();
      const tx = db.transaction(META_STORE, 'readonly');
      const done = transactionToPromise(tx);
      const raw = await requestToPromise(tx.objectStore(META_STORE).get(key) as IDBRequest<unknown>);
      await done;
      const entry = metaRecordToValue(raw);
      return entry ? entry.value : undefined;
    },

    async setMeta(key: string, value: unknown): Promise<void> {
      const db = await getDb();
      const tx = db.transaction(META_STORE, 'readwrite');
      const done = transactionToPromise(tx);
      tx.objectStore(META_STORE).put({ key, value });
      await done;
    },

    async getAllHandLogs(): Promise<HandLogRecord[]> {
      const db = await getDb();
      const valid = await readAllValid(db, HAND_LOG_STORE, handLogRecordSchema);
      valid.sort((a, b) => compareStrings(a.handId, b.handId));
      return valid;
    },

    async putHandLog(record: HandLogRecord): Promise<void> {
      const valid = parseOrThrow(handLogRecordSchema, record, 'Registro de mano inválido');
      const db = await getDb();
      const tx = db.transaction(HAND_LOG_STORE, 'readwrite');
      const done = transactionToPromise(tx);
      tx.objectStore(HAND_LOG_STORE).put(valid);
      await done;
    },

    async getAllSessionLogs(): Promise<SessionLogRecord[]> {
      const db = await getDb();
      const valid = await readAllValid(db, SESSION_LOG_STORE, sessionLogRecordSchema);
      valid.sort((a, b) => compareStrings(a.sessionId, b.sessionId));
      return valid;
    },

    async putSessionLog(record: SessionLogRecord): Promise<void> {
      const valid = parseOrThrow(sessionLogRecordSchema, record, 'Registro de sesión inválido');
      const db = await getDb();
      const tx = db.transaction(SESSION_LOG_STORE, 'readwrite');
      const done = transactionToPromise(tx);
      tx.objectStore(SESSION_LOG_STORE).put(valid);
      await done;
    },

    async getLessonProgress(lessonId: string): Promise<LessonProgressRecord | null> {
      const db = await getDb();
      const tx = db.transaction(LESSON_PROGRESS_STORE, 'readonly');
      const done = transactionToPromise(tx);
      const raw = await requestToPromise(tx.objectStore(LESSON_PROGRESS_STORE).get(lessonId) as IDBRequest<unknown>);
      await done;
      if (raw === undefined) return null;
      const parsed = lessonProgressRecordSchema.safeParse(raw);
      return parsed.success ? parsed.data : null;
    },

    async putLessonProgress(record: LessonProgressRecord): Promise<void> {
      const valid = parseOrThrow(lessonProgressRecordSchema, record, 'Progreso de lección inválido');
      const db = await getDb();
      const tx = db.transaction(LESSON_PROGRESS_STORE, 'readwrite');
      const done = transactionToPromise(tx);
      tx.objectStore(LESSON_PROGRESS_STORE).put(valid);
      await done;
    },

    async getAllLessonProgress(): Promise<LessonProgressRecord[]> {
      const db = await getDb();
      const valid = await readAllValid(db, LESSON_PROGRESS_STORE, lessonProgressRecordSchema);
      valid.sort((a, b) => compareStrings(a.lessonId, b.lessonId));
      return valid;
    },

    async exportAll(): Promise<BackupFile> {
      const db = await getDb();
      const tx = db.transaction([...ALL_STORES], 'readonly');
      const done = transactionToPromise(tx);
      const decisionsReq = requestToPromise(
        tx.objectStore(DECISION_STORE).getAll() as IDBRequest<unknown[]>,
      );
      const srsReq = requestToPromise(tx.objectStore(SRS_STORE).getAll() as IDBRequest<unknown[]>);
      const metaReq = requestToPromise(tx.objectStore(META_STORE).getAll() as IDBRequest<unknown[]>);
      const handReq = requestToPromise(tx.objectStore(HAND_LOG_STORE).getAll() as IDBRequest<unknown[]>);
      const sessionReq = requestToPromise(tx.objectStore(SESSION_LOG_STORE).getAll() as IDBRequest<unknown[]>);
      const lessonReq = requestToPromise(tx.objectStore(LESSON_PROGRESS_STORE).getAll() as IDBRequest<unknown[]>);
      const [rawDecisions, rawSrs, rawMeta, rawHands, rawSessions, rawLessons] = await Promise.all([
        decisionsReq,
        srsReq,
        metaReq,
        handReq,
        sessionReq,
        lessonReq,
      ]);
      await done;

      const decisionLog: DecisionRecord[] = [];
      for (const item of rawDecisions) {
        const parsed = decisionRecordSchema.safeParse(item);
        if (parsed.success) decisionLog.push(parsed.data as DecisionRecord);
      }
      decisionLog.sort((a, b) => a.timestamp - b.timestamp || compareStrings(a.id, b.id));

      const srsCards: SrsRecord[] = [];
      for (const item of rawSrs) {
        const parsed = srsRecordSchema.safeParse(item);
        if (parsed.success) srsCards.push(parsed.data as SrsRecord);
      }
      srsCards.sort((a, b) => compareStrings(a.conceptId, b.conceptId));

      const handLog: HandLogRecord[] = [];
      for (const item of rawHands) {
        const parsed = handLogRecordSchema.safeParse(item);
        if (parsed.success) handLog.push(parsed.data);
      }
      handLog.sort((a, b) => compareStrings(a.handId, b.handId));

      const sessionLog: SessionLogRecord[] = [];
      for (const item of rawSessions) {
        const parsed = sessionLogRecordSchema.safeParse(item);
        if (parsed.success) sessionLog.push(parsed.data);
      }
      sessionLog.sort((a, b) => compareStrings(a.sessionId, b.sessionId));

      const lessonProgress: LessonProgressRecord[] = [];
      for (const item of rawLessons) {
        const parsed = lessonProgressRecordSchema.safeParse(item);
        if (parsed.success) lessonProgress.push(parsed.data);
      }
      lessonProgress.sort((a, b) => compareStrings(a.lessonId, b.lessonId));

      const meta: Record<string, unknown> = {};
      for (const item of rawMeta) {
        const entry = metaRecordToValue(item);
        if (entry) meta[entry.key] = entry.value;
      }
      meta.schemaVersion = meta.schemaVersion ?? SCHEMA_VERSION;

      return {
        schemaVersion: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        decisionLog,
        srsCards,
        handLog,
        sessionLog,
        lessonProgress,
        meta,
      };
    },

    async importAll(backup: BackupFile): Promise<void> {
      // Validación zod completa ANTES de abrir la transacción: un backup inválido no toca la base.
      const parsed = parseBackupFile(backup);
      const db = await getDb();
      const tx = db.transaction([...ALL_STORES], 'readwrite');
      const done = transactionToPromise(tx);
      for (const name of ALL_STORES) tx.objectStore(name).clear();
      const decisionStore = tx.objectStore(DECISION_STORE);
      const srsStore = tx.objectStore(SRS_STORE);
      const metaStore = tx.objectStore(META_STORE);
      const handStore = tx.objectStore(HAND_LOG_STORE);
      const sessionStore = tx.objectStore(SESSION_LOG_STORE);
      const lessonStore = tx.objectStore(LESSON_PROGRESS_STORE);
      for (const record of parsed.decisionLog) decisionStore.put(record);
      for (const card of parsed.srsCards) srsStore.put(card);
      for (const record of parsed.handLog) handStore.put(record);
      for (const record of parsed.sessionLog) sessionStore.put(record);
      for (const record of parsed.lessonProgress) lessonStore.put(record);
      for (const [key, value] of Object.entries(parsed.meta)) metaStore.put({ key, value });
      await done;
    },
  };
}

let appStorage: StoragePort | null = null;

/** Storage de la app: IndexedDB en navegador; inyectable en tests con `setAppStorage`. */
export function getAppStorage(): StoragePort {
  if (appStorage === null) {
    appStorage = createIndexedDbStorage();
  }
  return appStorage;
}

/** Inyecta un StoragePort (tests) o vuelve al default IndexedDB pasando `null`. */
export function setAppStorage(storage: StoragePort | null): void {
  appStorage = storage;
}
