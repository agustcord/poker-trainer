// Tests de persistencia IndexedDB real API sobre fake-indexeddb (importado directo acá; vitest.config.ts no se toca).
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createIndexedDbStorage, getAppStorage, setAppStorage } from '../../src/storage/db';
import { createMemoryStorage } from '../../src/storage/memoryAdapter';
import { ensureSchemaVersion, exportBackup, importBackup } from '../../src/storage/migrations';
import type { BackupFile } from '../../src/storage/types';
import { BASE_TIMESTAMP, makeDecisionRecord, makeSrsRecord } from './fixtures';

let dbCounter = 0;
const usedNames: string[] = [];

function uniqueDbName(): string {
  dbCounter += 1;
  const name = `poker_trainer_db_test_${dbCounter}`;
  usedNames.push(name);
  return name;
}

function openRaw(name: string, version?: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = version === undefined ? indexedDB.open(name) : indexedDB.open(name, version);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('openRaw error'));
  });
}

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

afterEach(async () => {
  while (usedNames.length > 0) {
    const name = usedNames.pop() as string;
    await deleteDb(name);
  }
});

describe('IndexedDB adapter — esquema v1 exacto (§3.5)', () => {
  it('crea stores v1 + v2 aditivos con los índices exactos y siembra schemaVersion 2', async () => {
    const dbName = uniqueDbName();
    const storage = createIndexedDbStorage({ dbName });
    expect(await storage.getMeta('schemaVersion')).toBe(2);
    storage.close();

    const raw = await openRaw(dbName);
    expect(Array.from(raw.objectStoreNames).sort()).toEqual([
      'decision_log',
      'hand_log',
      'kv_meta',
      'lesson_progress',
      'session_log',
      'srs_cards',
    ]);
    const handTx = raw.transaction('hand_log', 'readonly');
    expect(handTx.objectStore('hand_log').keyPath).toBe('handId');
    const sessionTx = raw.transaction('session_log', 'readonly');
    expect(sessionTx.objectStore('session_log').keyPath).toBe('sessionId');
    const lessonTx = raw.transaction('lesson_progress', 'readonly');
    expect(lessonTx.objectStore('lesson_progress').keyPath).toBe('lessonId');
    const tx = raw.transaction('decision_log', 'readonly');
    const store = tx.objectStore('decision_log');
    expect(store.keyPath).toBe('id');
    expect(Array.from(store.indexNames).sort()).toEqual([
      'by_concept',
      'by_leak_key',
      'by_profile',
      'by_timestamp',
    ]);
    expect(store.index('by_concept').keyPath).toBe('conceptId');
    expect(store.index('by_timestamp').keyPath).toBe('timestamp');
    expect(store.index('by_profile').keyPath).toBe('profile');
    expect(store.index('by_leak_key').keyPath).toBe('leakGroupKey');
    const srsTx = raw.transaction('srs_cards', 'readonly');
    expect(srsTx.objectStore('srs_cards').keyPath).toBe('conceptId');
    const metaTx = raw.transaction('kv_meta', 'readonly');
    expect(metaTx.objectStore('kv_meta').keyPath).toBe('key');
    raw.close();
  });

  it('el nombre por defecto de la base es poker_trainer_db', () => {
    const storage = createIndexedDbStorage();
    expect(storage.dbName).toBe('poker_trainer_db');
    usedNames.push('poker_trainer_db');
  });
});

describe('IndexedDB adapter — persistencia real sobre fake-indexeddb', () => {
  it('escribe un DecisionRecord válido y lo devuelve igual tras reabrir el storage', async () => {
    const dbName = uniqueDbName();
    const record = makeDecisionRecord({
      id: 'rec-idb-1',
      timestamp: BASE_TIMESTAMP + 1234,
      bestButtons: ['call', 'raise'],
      errorCategory: 'overcall',
      leakGroupKey: 'calle:river:overcall',
    });
    const first = createIndexedDbStorage({ dbName });
    await first.putDecisionRecord(record);
    first.close();

    const reopened = createIndexedDbStorage({ dbName });
    const all = await reopened.getAllDecisionRecords();
    expect(all).toEqual([record]);
    expect(all[0].bestButtons).toEqual(['call', 'raise']);
    reopened.close();
  });

  it('ignora registros inválidos al leer (no rompe la app) y devuelve solo los válidos ordenados', async () => {
    const dbName = uniqueDbName();
    const storage = createIndexedDbStorage({ dbName });
    const valid = makeDecisionRecord({ id: 'rec-valido', timestamp: BASE_TIMESTAMP + 5 });
    await storage.putDecisionRecord(valid);
    storage.close();

    const raw = await openRaw(dbName);
    await new Promise<void>((resolve, reject) => {
      const tx = raw.transaction('decision_log', 'readwrite');
      tx.objectStore('decision_log').put({ id: 'rec-corrupto', grade: 'inventado' });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('put raw error'));
    });
    raw.close();

    const reopened = createIndexedDbStorage({ dbName });
    const all = await reopened.getAllDecisionRecords();
    expect(all.map((r) => r.id)).toEqual(['rec-valido']);
    reopened.close();
  });

  it('SRS y meta: get/put persisten entre instancias y getAllSrsRecords ordena por conceptId', async () => {
    const dbName = uniqueDbName();
    const s1 = createIndexedDbStorage({ dbName });
    expect(await s1.getSrsRecord('c-x')).toBeNull();
    expect(await s1.getMeta('totalXp')).toBeUndefined();
    const recA = makeSrsRecord({ conceptId: 'c-a', dueMs: BASE_TIMESTAMP + 10, reviewCount: 2 });
    const recZ = makeSrsRecord({ conceptId: 'c-z', dueMs: BASE_TIMESTAMP, marked: true });
    await s1.putSrsRecord(recZ);
    await s1.putSrsRecord(recA);
    await s1.setMeta('totalXp', 150);
    await s1.setMeta('streakState', { currentStreak: 4, longestStreak: 4, lastActiveDate: '2026-01-04', freezes: 2, activityDates: ['2026-01-01'] });
    s1.close();

    const s2 = createIndexedDbStorage({ dbName });
    expect(await s2.getSrsRecord('c-a')).toEqual(recA);
    expect((await s2.getAllSrsRecords()).map((r) => r.conceptId)).toEqual(['c-a', 'c-z']);
    expect(await s2.getMeta('totalXp')).toBe(150);
    expect(await s2.getMeta('streakState')).toEqual({
      currentStreak: 4,
      longestStreak: 4,
      lastActiveDate: '2026-01-04',
      freezes: 2,
      activityDates: ['2026-01-01'],
    });
    s2.close();
  });

  it('importar backup con schemaVersion 99 lanza error y no borra los registros previos', async () => {
    const dbName = uniqueDbName();
    const storage = createIndexedDbStorage({ dbName });
    const previo = makeDecisionRecord({ id: 'rec-previo' });
    await storage.putDecisionRecord(previo);

    const invalido = {
      schemaVersion: 99,
      exportedAt: new Date(BASE_TIMESTAMP).toISOString(),
      decisionLog: [],
      srsCards: [],
      meta: {},
    } as unknown as BackupFile;

    await expect(storage.importAll(invalido)).rejects.toThrow(/schemaVersion/);
    await expect(importBackup(storage, invalido)).rejects.toThrow(/schemaVersion/);
    expect(await storage.getAllDecisionRecords()).toEqual([previo]);
    storage.close();

    const reopened = createIndexedDbStorage({ dbName });
    expect(await reopened.getAllDecisionRecords()).toEqual([previo]);
    reopened.close();
  });

  it('exportBackup → importBackup reemplaza el contenido completo de la DB de forma atómica', async () => {
    const origenName = uniqueDbName();
    const origen = createIndexedDbStorage({ dbName: origenName });
    await origen.putDecisionRecord(makeDecisionRecord({ id: 'rec-export' }));
    await origen.putSrsRecord(makeSrsRecord({ conceptId: 'c-export', reviewCount: 4 }));
    await origen.setMeta('totalXp', 77);
    const backup = await exportBackup(origen, BASE_TIMESTAMP);
    origen.close();

    const destinoName = uniqueDbName();
    const destino = createIndexedDbStorage({ dbName: destinoName });
    await destino.putDecisionRecord(makeDecisionRecord({ id: 'rec-viejo' }));
    await destino.putSrsRecord(makeSrsRecord({ conceptId: 'c-viejo' }));
    await destino.setMeta('totalXp', 1);
    await importBackup(destino, JSON.parse(JSON.stringify(backup)));

    const records = await destino.getAllDecisionRecords();
    expect(records.map((r) => r.id)).toEqual(['rec-export']);
    expect((await destino.getAllSrsRecords()).map((r) => r.conceptId)).toEqual(['c-export']);
    expect(await destino.getMeta('totalXp')).toBe(77);
    expect(await destino.getMeta('schemaVersion')).toBe(2);
    destino.close();
  });

  it('ensureSchemaVersion deja schemaVersion 2 en una DB recién creada y rechaza meta schemaVersion 3', async () => {
    const dbName = uniqueDbName();
    const storage = createIndexedDbStorage({ dbName });
    await ensureSchemaVersion(storage);
    expect(await storage.getMeta('schemaVersion')).toBe(2);
    await storage.setMeta('schemaVersion', 3);
    await expect(ensureSchemaVersion(storage)).rejects.toThrow(/dbVersionMismatch/);
    storage.close();
  });

  it('abrir una DB existente con versión superior falla con dbVersionMismatch sin borrar datos', async () => {
    const dbName = uniqueDbName();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(dbName, 3);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('otra_cosa', { keyPath: 'id' });
      };
      req.onsuccess = () => {
        req.result.close();
        resolve();
      };
      req.onerror = () => reject(req.error ?? new Error('open v3 error'));
    });

    const storage = createIndexedDbStorage({ dbName });
    await expect(storage.getAllDecisionRecords()).rejects.toThrow(/dbVersionMismatch/);

    const raw = await openRaw(dbName);
    expect(Array.from(raw.objectStoreNames)).toEqual(['otra_cosa']);
    raw.close();
  });
});

describe('getAppStorage — singleton inyectable', () => {
  it('permite inyectar un storage en tests y vuelve al default IndexedDB al limpiar', () => {
    const mem = createMemoryStorage();
    setAppStorage(mem);
    expect(getAppStorage()).toBe(mem);
    setAppStorage(null);
    const def = getAppStorage();
    expect(def).not.toBe(mem);
    expect(getAppStorage()).toBe(def);
    setAppStorage(null);
  });
});
