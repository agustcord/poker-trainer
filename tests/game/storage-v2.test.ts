import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { getAdvice } from '../../src/game/coach';
import {
  createSession,
  handLogOf,
  nextHand,
  playHeroAction,
  resumeSession,
  sessionLogOf,
  sessionSnapshot,
  stepNpc,
  type SessionState,
} from '../../src/game/session';
import { legalActions } from '../../src/game/betting';
import { createIndexedDbStorage } from '../../src/storage/db';
import {
  loadKickerSession,
  saveKickerSession,
} from '../../src/storage/kickerSession';
import {
  DB_VERSION,
  SCHEMA_VERSION,
  ensureSchemaVersion,
  exportBackup,
  importBackup,
  parseBackupFile,
} from '../../src/storage/migrations';
import { createMemoryStorage } from '../../src/storage/memoryAdapter';
import type {
  HandLogRecord,
  LessonProgressRecord,
  SessionLogRecord,
  StoragePort,
} from '../../src/storage/types';
import { BASE_TIMESTAMP, makeDecisionRecord, makeSrsRecord } from '../storage/fixtures';

let counter = 0;
const usedNames: string[] = [];
const openHandles: Array<{ close(): void }> = [];

function uniqueDbName(): string {
  counter += 1;
  const name = `poker_trainer_k1_v2_${counter}`;
  usedNames.push(name);
  return name;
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
  while (openHandles.length > 0) openHandles.pop()?.close();
  while (usedNames.length > 0) await deleteDb(usedNames.pop() as string);
});

/** Siembra una base IndexedDB versión 1 (sólo stores v1) y la cierra antes de migrar a v2. */
async function seedV1Database(
  name: string,
  decisions: ReturnType<typeof makeDecisionRecord>[],
  srs: ReturnType<typeof makeSrsRecord>[],
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      const d = db.createObjectStore('decision_log', { keyPath: 'id' });
      d.createIndex('by_concept', 'conceptId', { unique: false });
      d.createIndex('by_timestamp', 'timestamp', { unique: false });
      d.createIndex('by_profile', 'profile', { unique: false });
      d.createIndex('by_leak_key', 'leakGroupKey', { unique: false });
      db.createObjectStore('srs_cards', { keyPath: 'conceptId' });
      db.createObjectStore('kv_meta', { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(['decision_log', 'srs_cards', 'kv_meta'], 'readwrite');
      for (const r of decisions) tx.objectStore('decision_log').put(r);
      for (const c of srs) tx.objectStore('srs_cards').put(c);
      tx.objectStore('kv_meta').put({ key: 'schemaVersion', value: 1 });
      tx.objectStore('kv_meta').put({ key: 'totalXp', value: 321 });
      tx.objectStore('kv_meta').put({ key: 'onboarded', value: true });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('seed v1 tx error'));
      };
    };
    req.onerror = () => reject(req.error ?? new Error('seed v1 open error'));
  });
}

/** Juega una mano completa y devuelve sesión cerrada + siguiente abierta con snapshot real. */
function playOneRealHand(seed: number): { closed: SessionState; open: SessionState } {
  let s = createSession({ seed });
  while (s.game.phase === 'betting') {
    if (s.game.actor === 0) {
      const advice = getAdvice(s.game);
      const leg = legalActions(s.game, 0);
      const action =
        advice.action === 'raise' && leg.canRaise
          ? { type: 'raise' as const, amount: advice.sizing ?? leg.minRaiseTo }
          : advice.action === 'call' && leg.canCall
            ? { type: 'call' as const }
            : leg.toCall > 0
              ? { type: 'fold' as const }
              : { type: 'check' as const };
      s = playHeroAction(s, action);
    } else {
      s = stepNpc(s);
    }
  }
  const closed = s;
  return { closed, open: nextHand(closed) };
}

describe('storage v2 — migración aditiva v1→v2, stores nuevos, backups y reanudación', () => {
  it('DB_VERSION y SCHEMA_VERSION son 2 y una base v1 sembrada migra sin perder ni reescribir registros v1', async () => {
    expect(DB_VERSION).toBe(2);
    expect(SCHEMA_VERSION).toBe(2);
    const name = uniqueDbName();
    const decisions = [
      makeDecisionRecord({ id: 'v1-d1', timestamp: BASE_TIMESTAMP + 10 }),
      makeDecisionRecord({ id: 'v1-d2', timestamp: BASE_TIMESTAMP, conceptId: 'c-rfi-utg-hj' }),
    ];
    const srs = [
      makeSrsRecord({ conceptId: 'c-manos-premium' }),
      makeSrsRecord({ conceptId: 'c-rfi-utg-hj' }),
    ];
    await seedV1Database(name, decisions, srs);

    const v2 = createIndexedDbStorage({ dbName: name });
    openHandles.push(v2);
    const afterDecisions = await v2.getAllDecisionRecords();
    const afterSrs = await v2.getAllSrsRecords();
    expect(afterDecisions).toHaveLength(2);
    expect(afterSrs).toHaveLength(2);
    for (const original of decisions) expect(afterDecisions).toContainEqual(original);
    for (const original of srs) expect(afterSrs).toContainEqual(original);
    expect(await v2.getMeta('totalXp')).toBe(321);
    expect(await v2.getMeta('onboarded')).toBe(true);
    expect(await v2.getMeta('schemaVersion')).toBe(2);

    // Stores v2 presentes y vacíos al migrar.
    expect(await v2.getAllHandLogs()).toEqual([]);
    expect(await v2.getAllSessionLogs()).toEqual([]);
    expect(await v2.getAllLessonProgress()).toEqual([]);
    await ensureSchemaVersion(v2);
    expect(await v2.getMeta('schemaVersion')).toBe(2);
  });

  it('hand_log, session_log y lesson_progress escriben, persisten al reabrir y guardan la sesión en curso en kv_meta', async () => {
    const name = uniqueDbName();
    const { closed, open } = playOneRealHand(8080);
    const handLog = handLogOf(closed) as HandLogRecord;
    const sessionLog = sessionLogOf(closed) as SessionLogRecord;
    const lesson: LessonProgressRecord = { lessonId: 'pot-odds', read: true, quizDone: true, quizCorrect: true };

    const first = createIndexedDbStorage({ dbName: name });
    await first.putHandLog(handLog);
    await first.putSessionLog(sessionLog);
    await first.putLessonProgress(lesson);
    await saveKickerSession(first, sessionSnapshot(open));
    first.close();

    // Nueva instancia sobre la misma DB: persistencia real en IndexedDB (no en memoria del objeto).
    const second = createIndexedDbStorage({ dbName: name });
    openHandles.push(second);
    expect(await second.getAllHandLogs()).toEqual([handLog]);
    expect(await second.getAllSessionLogs()).toEqual([sessionLog]);
    expect(await second.getAllLessonProgress()).toEqual([lesson]);
    expect(await second.getLessonProgress('inexistente')).toBeNull();

    const restoredSnap = await loadKickerSession(second);
    expect(restoredSnap).toEqual(sessionSnapshot(open));
    const resumed = resumeSession(restoredSnap as NonNullable<typeof restoredSnap>);
    expect(resumed.handNumber).toBe(open.handNumber);
    expect(resumed.sessionSeed).toBe(open.sessionSeed);
    expect(resumed.game.players.map((p) => p.hole)).toEqual(open.game.players.map((p) => p.hole));
  });

  it('export/import ida y vuelta (v2) conserva todos los stores y meta, en IndexedDB y en memoria', async () => {
    const name = uniqueDbName();
    const destName = uniqueDbName();
    const { closed, open } = playOneRealHand(9090);
    const src = createIndexedDbStorage({ dbName: name });
    openHandles.push(src);
    await src.putDecisionRecord(makeDecisionRecord({ id: 'exp-d1' }));
    await src.putSrsRecord(makeSrsRecord({ conceptId: 'c-manos-premium' }));
    await src.putHandLog(handLogOf(closed) as HandLogRecord);
    await src.putSessionLog(sessionLogOf(closed) as SessionLogRecord);
    await src.putLessonProgress({ lessonId: 'valor', read: true, quizDone: false, quizCorrect: false });
    await src.setMeta('totalXp', 555);
    await saveKickerSession(src, sessionSnapshot(open));

    const nowMs = Date.UTC(2026, 11, 25, 20, 0, 0);
    const exported = await exportBackup(src, nowMs);
    expect(exported.schemaVersion).toBe(2);
    // Viaje por archivo JSON real.
    const roundTrippedJson: unknown = JSON.parse(JSON.stringify(exported));
    const parsed = parseBackupFile(roundTrippedJson);
    expect(parsed).toEqual(exported);

    const dst = createIndexedDbStorage({ dbName: destName });
    openHandles.push(dst);
    await importBackup(dst, roundTrippedJson);
    expect(await dst.getAllDecisionRecords()).toEqual(await src.getAllDecisionRecords());
    expect(await dst.getAllSrsRecords()).toEqual(await src.getAllSrsRecords());
    expect(await dst.getAllHandLogs()).toEqual(await src.getAllHandLogs());
    expect(await dst.getAllSessionLogs()).toEqual(await src.getAllSessionLogs());
    expect(await dst.getAllLessonProgress()).toEqual(await src.getAllLessonProgress());
    expect(await dst.getMeta('totalXp')).toBe(555);

    const reExported = await exportBackup(dst, nowMs);
    expect(reExported).toEqual(exported);

    // Ida y vuelta también con el adapter de memoria.
    const mem = createMemoryStorage();
    await importBackup(mem, roundTrippedJson);
    expect(await exportBackup(mem, nowMs)).toEqual(exported);
  });

  it('parseBackupFile e importBackup aceptan backups v1 y v2 sin perder registros v1, y rechazan versión 3 sin escribir', async () => {
    const v1Raw = {
      schemaVersion: 1,
      exportedAt: new Date(BASE_TIMESTAMP).toISOString(),
      decisionLog: [makeDecisionRecord({ id: 'old-1' }), makeDecisionRecord({ id: 'old-2', timestamp: BASE_TIMESTAMP + 1 })],
      srsCards: [makeSrsRecord({ conceptId: 'c-manos-premium' })],
      meta: { schemaVersion: 1, totalXp: 42 },
    };
    const parsedV1 = parseBackupFile(v1Raw);
    expect(parsedV1.decisionLog).toHaveLength(2);
    expect(parsedV1.srsCards).toHaveLength(1);
    expect(parsedV1.handLog).toEqual([]);
    expect(parsedV1.sessionLog).toEqual([]);
    expect(parsedV1.lessonProgress).toEqual([]);
    expect(parsedV1.meta.totalXp).toBe(42);

    const dest: StoragePort = createMemoryStorage();
    await dest.putDecisionRecord(makeDecisionRecord({ id: 'preexistente-que-debe-sobrevivir-a-error' }));

    // Import v1 en base v2 vacía: todos los registros v1 del backup quedan legibles.
    await importBackup(dest, v1Raw);
    const ids = (await dest.getAllDecisionRecords()).map((r) => r.id).sort();
    expect(ids).toEqual(['old-1', 'old-2']);
    expect(await dest.getSrsRecord('c-manos-premium')).not.toBeNull();
    expect(await dest.getMeta('totalXp')).toBe(42);

    // Backup v2 explícito también aceptado por parseBackupFile.
    const v2Parsed = parseBackupFile({
      ...v1Raw,
      schemaVersion: 2,
      handLog: [],
      sessionLog: [],
      lessonProgress: [{ lessonId: 'farol', read: false, quizDone: false, quizCorrect: false }],
      meta: { ...v1Raw.meta, schemaVersion: 2 },
    });
    expect(v2Parsed.lessonProgress).toHaveLength(1);

    // Rechazo de versión futura SIN tocar los datos previos de la base destino.
    await expect(importBackup(dest, { ...v1Raw, schemaVersion: 3 })).rejects.toThrow(/Backup inválido/);
    await expect(
      importBackup(dest, { ...v1Raw, meta: { ...v1Raw.meta, schemaVersion: 3 } }),
    ).rejects.toThrow(/dbVersionMismatch/);
    expect((await dest.getAllDecisionRecords()).map((r) => r.id).sort()).toEqual(['old-1', 'old-2']);
  });
});
