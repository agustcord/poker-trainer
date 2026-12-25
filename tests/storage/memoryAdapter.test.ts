import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '../../src/storage/memoryAdapter';
import {
  DB_VERSION,
  SCHEMA_VERSION,
  ensureSchemaVersion,
  exportBackup,
  importBackup,
  parseBackupFile,
} from '../../src/storage/migrations';
import type { BackupFile } from '../../src/storage/types';
import { BASE_TIMESTAMP, makeDecisionRecord, makeSrsRecord } from './fixtures';

describe('memoryAdapter — StoragePort determinista y limpio por instancia', () => {
  it('dos instancias no comparten estado', async () => {
    const a = createMemoryStorage();
    const b = createMemoryStorage();
    await a.putDecisionRecord(makeDecisionRecord({ id: 'rec-a' }));
    expect(await a.getAllDecisionRecords()).toHaveLength(1);
    expect(await b.getAllDecisionRecords()).toHaveLength(0);
  });

  it('putDecisionRecord + getAllDecisionRecords ordena por timestamp asc y desempata por id', async () => {
    const s = createMemoryStorage();
    const r2 = makeDecisionRecord({ id: 'rec-b', timestamp: BASE_TIMESTAMP + 10 });
    const r1 = makeDecisionRecord({ id: 'rec-a', timestamp: BASE_TIMESTAMP + 10 });
    const r0 = makeDecisionRecord({ id: 'rec-z', timestamp: BASE_TIMESTAMP });
    await s.putDecisionRecord(r2);
    await s.putDecisionRecord(r1);
    await s.putDecisionRecord(r0);
    const all = await s.getAllDecisionRecords();
    expect(all.map((r) => r.id)).toEqual(['rec-z', 'rec-a', 'rec-b']);
    expect(all[0]).toEqual(r0);
  });

  it('putDecisionRecord rechaza un registro inválido contra zod sin escribirlo', async () => {
    const s = createMemoryStorage();
    const invalid = { ...makeDecisionRecord(), grade: 'perfecto' } as unknown as ReturnType<
      typeof makeDecisionRecord
    >;
    await expect(s.putDecisionRecord(invalid)).rejects.toThrow(/Registro de decisión inválido/);
    expect(await s.getAllDecisionRecords()).toHaveLength(0);
  });

  it('devuelve copias: mutar lo leído no altera el almacenamiento', async () => {
    const s = createMemoryStorage();
    const rec = makeDecisionRecord({ id: 'rec-copy' });
    await s.putDecisionRecord(rec);
    const [read] = await s.getAllDecisionRecords();
    read.bestButtons.push('fold');
    const [again] = await s.getAllDecisionRecords();
    expect(again.bestButtons).toEqual(['raise']);
  });

  it('SRS: getSrsRecord devuelve null si no existe, putSrsRecord guarda y getAllSrsRecords ordena por conceptId', async () => {
    const s = createMemoryStorage();
    expect(await s.getSrsRecord('c-manos-premium')).toBeNull();
    const b = makeSrsRecord({ conceptId: 'c-z', dueMs: BASE_TIMESTAMP + 5 });
    const a = makeSrsRecord({ conceptId: 'c-a', dueMs: BASE_TIMESTAMP });
    await s.putSrsRecord(b);
    await s.putSrsRecord(a);
    expect(await s.getSrsRecord('c-a')).toEqual(a);
    expect((await s.getAllSrsRecords()).map((r) => r.conceptId)).toEqual(['c-a', 'c-z']);
  });

  it('meta: getMeta devuelve undefined si falta y conserva valores arbitrarios JSON', async () => {
    const s = createMemoryStorage();
    expect(await s.getMeta('streakState')).toBeUndefined();
    await s.setMeta('streakState', { currentStreak: 3, freezes: 2 });
    await s.setMeta('totalXp', 120);
    expect(await s.getMeta('streakState')).toEqual({ currentStreak: 3, freezes: 2 });
    expect(await s.getMeta('totalXp')).toBe(120);
  });

  it('exportAll incluye schemaVersion 2 y copias aisladas del estado interno', async () => {
    const s = createMemoryStorage();
    await s.putDecisionRecord(makeDecisionRecord({ id: 'rec-exp' }));
    await s.putSrsRecord(makeSrsRecord({ conceptId: 'c-manos-premium' }));
    await s.setMeta('totalXp', 40);
    const backup = await s.exportAll();
    expect(backup.schemaVersion).toBe(2);
    expect(backup.exportedAt.length).toBeGreaterThan(0);
    expect(backup.decisionLog).toHaveLength(1);
    expect(backup.srsCards).toHaveLength(1);
    expect(backup.meta.schemaVersion).toBe(SCHEMA_VERSION);
    expect(backup.meta.totalXp).toBe(40);
    backup.decisionLog[0].chosenButton = 'fold';
    expect((await s.getAllDecisionRecords())[0].chosenButton).toBe('raise');
  });

  it('importAll reemplaza el estado completo de la instancia', async () => {
    const s = createMemoryStorage();
    await s.putDecisionRecord(makeDecisionRecord({ id: 'viejo' }));
    await s.setMeta('totalXp', 999);
    const backup: BackupFile = {
      schemaVersion: 1,
      exportedAt: new Date(BASE_TIMESTAMP).toISOString(),
      decisionLog: [makeDecisionRecord({ id: 'nuevo' })],
      srsCards: [makeSrsRecord({ conceptId: 'c-nuevo' })],
      handLog: [],
      sessionLog: [],
      lessonProgress: [],
      meta: { totalXp: 10 },
    };
    await s.importAll(backup);
    expect((await s.getAllDecisionRecords()).map((r) => r.id)).toEqual(['nuevo']);
    expect((await s.getAllSrsRecords()).map((r) => r.conceptId)).toEqual(['c-nuevo']);
    expect(await s.getMeta('totalXp')).toBe(10);
    expect(await s.getMeta('schemaVersion')).toBe(SCHEMA_VERSION);
  });

  it('importAll con schemaVersion 99 lanza error y deja intactos los datos previos', async () => {
    const s = createMemoryStorage();
    await s.putDecisionRecord(makeDecisionRecord({ id: 'previo' }));
    const invalido = {
      schemaVersion: 99,
      exportedAt: new Date(BASE_TIMESTAMP).toISOString(),
      decisionLog: [],
      srsCards: [],
      meta: {},
    } as unknown as BackupFile;
    await expect(s.importAll(invalido)).rejects.toThrow(/schemaVersion/);
    expect((await s.getAllDecisionRecords()).map((r) => r.id)).toEqual(['previo']);
  });
});

describe('migrations — DB_VERSION/SCHEMA_VERSION, exportBackup, importBackup, ensureSchemaVersion', () => {
  it('DB_VERSION y SCHEMA_VERSION son 2 (v2 aditiva de Kicker R4)', () => {
    expect(DB_VERSION).toBe(2);
    expect(SCHEMA_VERSION).toBe(2);
  });

  it('exportBackup fija exportedAt desde nowMs (determinista) y valida con zod', async () => {
    const s = createMemoryStorage();
    await s.putDecisionRecord(makeDecisionRecord({ id: 'rec-1' }));
    const nowMs = Date.UTC(2026, 2, 15, 12, 30, 0);
    const backup = await exportBackup(s, nowMs);
    expect(backup.exportedAt).toBe(new Date(nowMs).toISOString());
    expect(backup.schemaVersion).toBe(2);
    expect(backup.decisionLog).toHaveLength(1);
    const again = await exportBackup(s, nowMs);
    expect(again).toEqual(backup);
  });

  it('exportBackup → importBackup en otra instancia reproduce el mismo estado', async () => {
    const origen = createMemoryStorage();
    await origen.putDecisionRecord(makeDecisionRecord({ id: 'rec-x', timestamp: BASE_TIMESTAMP + 7 }));
    await origen.putSrsRecord(makeSrsRecord({ conceptId: 'c-x', reviewCount: 3 }));
    await origen.setMeta('lessonProgress', { 'u1-l1': { completedCount: 2, bestScorePct: 90, lastCompletedDate: '2026-01-01' } });
    const backup = await exportBackup(origen, BASE_TIMESTAMP);
    const destino = createMemoryStorage();
    await importBackup(destino, JSON.parse(JSON.stringify(backup)));
    expect(await destino.getAllDecisionRecords()).toEqual(await origen.getAllDecisionRecords());
    expect(await destino.getAllSrsRecords()).toEqual(await origen.getAllSrsRecords());
    expect(await destino.getMeta('lessonProgress')).toEqual(await origen.getMeta('lessonProgress'));
  });

  it('importBackup con schemaVersion 99 rechaza y no toca los datos previos', async () => {
    const s = createMemoryStorage();
    await s.putDecisionRecord(makeDecisionRecord({ id: 'intacto' }));
    const raw = {
      schemaVersion: 99,
      exportedAt: new Date(BASE_TIMESTAMP).toISOString(),
      decisionLog: [makeDecisionRecord({ id: 'no-debe-entrar' })],
      srsCards: [],
      meta: {},
    };
    await expect(importBackup(s, raw)).rejects.toThrow(/schemaVersion/);
    expect((await s.getAllDecisionRecords()).map((r) => r.id)).toEqual(['intacto']);
  });

  it('importBackup rechaza un registro de decisión corrupto dentro de un backup v1', async () => {
    const s = createMemoryStorage();
    await s.putDecisionRecord(makeDecisionRecord({ id: 'intacto-2' }));
    const raw = {
      schemaVersion: 1,
      exportedAt: new Date(BASE_TIMESTAMP).toISOString(),
      decisionLog: [{ ...makeDecisionRecord({ id: 'roto' }), grade: 'inventado' }],
      srsCards: [],
      meta: {},
    };
    await expect(importBackup(s, raw)).rejects.toThrow(/Backup inválido/);
    expect((await s.getAllDecisionRecords()).map((r) => r.id)).toEqual(['intacto-2']);
  });

  it('parseBackupFile rechaza schemaVersion no numérica o faltante', () => {
    expect(() => parseBackupFile({})).toThrow(/Backup inválido/);
    expect(() =>
      parseBackupFile({
        schemaVersion: '1',
        exportedAt: 'x',
        decisionLog: [],
        srsCards: [],
        meta: {},
      }),
    ).toThrow(/Backup inválido/);
  });

  it('ensureSchemaVersion escribe schemaVersion 2 en kv_meta si falta', async () => {
    const s = createMemoryStorage();
    await ensureSchemaVersion(s);
    expect(await s.getMeta('schemaVersion')).toBe(2);
  });

  it('ensureSchemaVersion rechaza una DB con schemaVersion superior sin borrar datos', async () => {
    const s = createMemoryStorage();
    await s.putDecisionRecord(makeDecisionRecord({ id: 'no-borrar' }));
    await s.setMeta('schemaVersion', 3);
    await expect(ensureSchemaVersion(s)).rejects.toThrow(/dbVersionMismatch/);
    expect((await s.getAllDecisionRecords()).map((r) => r.id)).toEqual(['no-borrar']);
  });
});
