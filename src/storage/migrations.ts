// Versionado y backup/restore de la base local (§3.5; v2 aditiva R4).
// `DB_VERSION` es la versión de IndexedDB (onupgradeneeded); `SCHEMA_VERSION` es la versión lógica
// del contenido guardado en `kv_meta`. Abrir/importar algo de versión superior se rechaza con
// `dbVersionMismatch` en el mensaje, SIN borrar datos.
//
// v2 agrega stores aditivos (`hand_log`, `session_log`, `lesson_progress`); los registros v1
// (`decision_log`, `srs_cards`, `kv_meta`) no se reescriben. `parseBackupFile` acepta backups
// `schemaVersion` 1 y 2 y los normaliza a la versión lógica vigente.

import { backupFileSchema, type BackupFile, type StoragePort } from './types';

export const DB_VERSION = 2;
export const SCHEMA_VERSION = 2;

const MAX_ISSUES_IN_MESSAGE = 10;

function describeIssues(error: { issues: Array<{ path: Array<string | number>; message: string }> }): string {
  return error.issues
    .slice(0, MAX_ISSUES_IN_MESSAGE)
    .map((issue) => `${issue.path.length > 0 ? issue.path.join('.') : '(root)'}: ${issue.message}`)
    .join(' | ');
}

/**
 * Valida un backup crudo con zod (`schemaVersion` 1 o 2) y normaliza `meta.schemaVersion` y los
 * arreglos v2 (vacíos si el backup es v1). Lanza Error descriptivo si es inválido; nunca escribe.
 */
export function parseBackupFile(raw: unknown): BackupFile {
  const result = backupFileSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`Backup inválido (${result.error.issues.length} problemas): ${describeIssues(result.error)}`);
  }
  const parsed = result.data;
  const meta: Record<string, unknown> = { ...parsed.meta };
  const metaVersion = meta.schemaVersion;
  if (metaVersion !== undefined) {
    if (typeof metaVersion !== 'number' || !Number.isInteger(metaVersion) || metaVersion < 0) {
      throw new Error(`Backup inválido: meta.schemaVersion debe ser entero no negativo (recibió ${String(metaVersion)})`);
    }
    if (metaVersion > SCHEMA_VERSION) {
      throw new Error(`dbVersionMismatch: backup con meta.schemaVersion ${metaVersion} > ${SCHEMA_VERSION}`);
    }
    meta.schemaVersion = SCHEMA_VERSION;
  } else {
    meta.schemaVersion = SCHEMA_VERSION;
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: parsed.exportedAt,
    decisionLog: parsed.decisionLog as BackupFile['decisionLog'],
    srsCards: parsed.srsCards as unknown as BackupFile['srsCards'],
    handLog: (parsed.handLog ?? []) as BackupFile['handLog'],
    sessionLog: (parsed.sessionLog ?? []) as BackupFile['sessionLog'],
    lessonProgress: (parsed.lessonProgress ?? []) as BackupFile['lessonProgress'],
    meta,
  };
}

/**
 * Verifica/actualiza `schemaVersion` en `kv_meta`. Si la DB declara una versión superior a la
 * conocida, rechaza con `dbVersionMismatch` (no borra datos).
 */
export async function ensureSchemaVersion(storage: StoragePort): Promise<void> {
  const current = await storage.getMeta('schemaVersion');
  if (current === undefined) {
    await storage.setMeta('schemaVersion', SCHEMA_VERSION);
    return;
  }
  if (typeof current !== 'number' || !Number.isInteger(current) || current < 0) {
    throw new Error(`schemaVersion inválido en kv_meta: ${String(current)}`);
  }
  if (current > SCHEMA_VERSION) {
    throw new Error(`dbVersionMismatch: la base local está en schemaVersion ${current} y esta app conoce hasta ${SCHEMA_VERSION}`);
  }
  if (current < SCHEMA_VERSION) {
    await storage.setMeta('schemaVersion', SCHEMA_VERSION);
  }
}

/** Exporta todo con `exportedAt` derivado de `nowMs` (determinista para tests). */
export async function exportBackup(storage: StoragePort, nowMs: number): Promise<BackupFile> {
  const file = await storage.exportAll();
  const normalized = backupFileSchema.parse({
    ...file,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date(nowMs).toISOString(),
  });
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: normalized.exportedAt,
    decisionLog: normalized.decisionLog as BackupFile['decisionLog'],
    srsCards: normalized.srsCards as unknown as BackupFile['srsCards'],
    handLog: (normalized.handLog ?? []) as BackupFile['handLog'],
    sessionLog: (normalized.sessionLog ?? []) as BackupFile['sessionLog'],
    lessonProgress: (normalized.lessonProgress ?? []) as BackupFile['lessonProgress'],
    meta: normalized.meta,
  };
}

/**
 * Importa un backup crudo: valida zod (`schemaVersion` 1 o 2) antes de escribir nada.
 * Si la validación falla, lanza y la DB previa queda intacta.
 */
export async function importBackup(storage: StoragePort, raw: unknown): Promise<BackupFile> {
  const parsed = parseBackupFile(raw);
  await storage.importAll(parsed);
  return parsed;
}
