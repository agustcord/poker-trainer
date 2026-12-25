// Colas de repaso (final de lección y SRS diario), rotación determinista de variantes y marcado.
// Todo es puro salvo `markConceptForReview`, que persiste a través de `StoragePort`.

import type { DecisionRecord, Grade, SrsRecord, Spot } from '../domain/types';
import type { StoragePort } from '../storage/types';
import { compareStrings } from '../storage/types';
import { createSrsCard, type SrsGrade } from './scheduler';

export type { SrsGrade };

/**
 * Cola de repaso al final de la lección: `conceptId` únicos con `grade === 'suboptimal'`
 * en orden de primer fallo (timestamp asc, desempate id). No incluye `acceptable` (zona límite).
 */
export function buildEndOfLessonQueue(records: DecisionRecord[]): string[] {
  const failed = records
    .filter((record) => record.grade === 'suboptimal')
    .sort((a, b) => a.timestamp - b.timestamp || compareStrings(a.id, b.id));
  const queue: string[] = [];
  const seen = new Set<string>();
  for (const record of failed) {
    if (!seen.has(record.conceptId)) {
      seen.add(record.conceptId);
      queue.push(record.conceptId);
    }
  }
  return queue;
}

/**
 * Avanza la cola de repaso final sin mutar la recibida:
 *  - `passed === true`: quita 1 aparición del concepto (si está en la cola).
 *  - `passed === false`: quita 1 aparición y la reencola al final.
 * Si el concepto no está en la cola, la devuelve igual (no reencola conceptos ajenos, así nunca
 * crece indefinidamente ni entra en bucle). Cola vacía → `[]`. Nunca lanza.
 */
export function stepLessonReview(queue: string[], conceptAnswered: string, passed: boolean): string[] {
  const next = [...queue];
  const index = next.indexOf(conceptAnswered);
  if (index === -1) return next;
  next.splice(index, 1);
  if (!passed) next.push(conceptAnswered);
  return next;
}

/**
 * Tarjetas SRS vencidas (`dueMs <= nowMs`) ordenadas por `dueMs` asc y desempate `conceptId` asc.
 * Las marcadas con «marcar para revisar» quedan con `dueMs = nowMs` al marcarse, por lo que entran
 * por la condición de vencimiento; con `markedOnly = true` se filtra además `marked === true`.
 */
export function getDueSrsCards(records: SrsRecord[], nowMs: number, markedOnly = false): SrsRecord[] {
  return records
    .filter((record) => {
      const isDue = record.dueMs <= nowMs;
      if (markedOnly) return record.marked === true && isDue;
      return isDue;
    })
    .sort((a, b) => a.dueMs - b.dueMs || compareStrings(a.conceptId, b.conceptId));
}

/**
 * Elige variante de repaso para un concepto de forma determinista y rotativa.
 *
 * Ordena las variantes del concepto por `variantIndex` asc (desempate `id`), toma como índice de
 * partida `reviewCount % variantes.length` y avanza al siguiente candidato si coincide con
 * `lastVariantId`. Con `>= 2` variantes nunca devuelve `lastVariantId` y, al incrementarse
 * `reviewCount` en 1 por repaso, recorre TODAS las variantes en ciclo.
 *
 * Nota de diseño: el índice literal `reviewCount % candidates.length` sobre la lista ya filtrada
 * (`candidates = variantes sin lastVariantId`) se descartó porque con 3 variantes alterna solo 2
 * (v0 → v2 → v0 → v2...) y nunca presenta la tercera, incumpliendo el criterio del plan (línea 514:
 * «nunca devuelve lastVariantId ... y recorre las 3 variantes distintas»). Esta versión conserva el
 * índice modular determinista y la exclusión, y además garantiza cobertura completa del pool.
 */
export function pickReviewVariant(
  conceptId: string,
  variants: Spot[],
  lastVariantId: string | null,
  reviewCount: number,
): Spot {
  const sorted = variants
    .filter((variant) => variant.conceptId === conceptId)
    .sort((a, b) => a.variantIndex - b.variantIndex || compareStrings(a.id, b.id));
  if (sorted.length === 0) {
    throw new Error(`pickReviewVariant: sin variantes para el concepto "${conceptId}"`);
  }
  const normalizedCount = Number.isFinite(reviewCount) ? Math.max(0, Math.floor(reviewCount)) : 0;
  const start = normalizedCount % sorted.length;
  for (let offset = 0; offset < sorted.length; offset++) {
    const candidate = sorted[(start + offset) % sorted.length];
    if (sorted.length === 1 || candidate.id !== lastVariantId) return candidate;
  }
  return sorted[start];
}

/** Resultado de la primera respuesta del repaso → nota FSRS: fallar es `again`, acertar es `good`. */
export function applyReviewOutcome(grade: Grade): SrsGrade {
  return grade === 'suboptimal' ? 'again' : 'good';
}

/**
 * «Marcar para revisar»: crea la tarjeta si no existe o actualiza la existente dejando
 * `marked = true` y `dueMs = nowMs` (visible en la próxima pantalla de Repaso) SIN borrar el
 * historial FSRS previo (`fsrsCard`, `reviewCount`, `lastVariantId` se conservan).
 */
export async function markConceptForReview(
  storage: StoragePort,
  conceptId: string,
  nowMs: number,
): Promise<SrsRecord> {
  const existing = await storage.getSrsRecord(conceptId);
  const next: SrsRecord = existing
    ? { ...existing, marked: true, dueMs: nowMs }
    : { ...createSrsCard(conceptId, nowMs), marked: true, dueMs: nowMs };
  await storage.putSrsRecord(next);
  return next;
}
