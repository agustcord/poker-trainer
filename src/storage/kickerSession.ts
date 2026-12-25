// Persistencia de la sesión Kicker en curso dentro de `kv_meta` (clave `kickerSession`):
// stack, número de mano, semilla de sesión, dealer y mano en curso, para reanudar al recargar.

import { z } from 'zod';
import { META_KEYS, type StoragePort } from './types';

export const kickerSessionSnapshotSchema = z
  .object({
    sessionId: z.string().min(1),
    sessionSeed: z.number().int().min(0).max(0xffffffff),
    handNumber: z.number().int().min(1),
    dealer: z.number().int().min(0).max(3),
    stacks: z.array(z.number().int().min(0)).length(4),
    handId: z.string().min(1),
  })
  .strict();

export type KickerSessionSnapshot = z.infer<typeof kickerSessionSnapshotSchema>;

export async function saveKickerSession(storage: StoragePort, snapshot: KickerSessionSnapshot): Promise<void> {
  const parsed = kickerSessionSnapshotSchema.parse(snapshot);
  await storage.setMeta(META_KEYS.kickerSession, parsed);
}

export async function loadKickerSession(storage: StoragePort): Promise<KickerSessionSnapshot | null> {
  const raw = await storage.getMeta(META_KEYS.kickerSession);
  if (raw === undefined || raw === null) return null;
  const parsed = kickerSessionSnapshotSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
