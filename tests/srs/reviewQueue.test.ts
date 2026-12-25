import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '../../src/storage/memoryAdapter';
import { createSrsCard, gradeSrsCard } from '../../src/srs/scheduler';
import {
  applyReviewOutcome,
  buildEndOfLessonQueue,
  getDueSrsCards,
  markConceptForReview,
  pickReviewVariant,
  stepLessonReview,
} from '../../src/srs/reviewQueue';
import { BASE_TIMESTAMP, makeDecisionRecord, makeSrsRecord, makeSpot } from '../storage/fixtures';

describe('reviewQueue — cola de repaso al final de la lección', () => {
  it('buildEndOfLessonQueue devuelve conceptId únicos fallidos en orden de primer fallo', () => {
    const records = [
      makeDecisionRecord({ id: 'r1', conceptId: 'c1', grade: 'suboptimal', score: 0, timestamp: 10 }),
      makeDecisionRecord({ id: 'r2', conceptId: 'c2', grade: 'optimal', score: 1, timestamp: 20 }),
      makeDecisionRecord({ id: 'r3', conceptId: 'c1', grade: 'suboptimal', score: 0, timestamp: 30 }),
      makeDecisionRecord({ id: 'r4', conceptId: 'c2', grade: 'suboptimal', score: 0, timestamp: 40 }),
      makeDecisionRecord({ id: 'r5', conceptId: 'c2', grade: 'suboptimal', score: 0, timestamp: 50 }),
    ];
    expect(buildEndOfLessonQueue(records)).toEqual(['c1', 'c2']);
  });

  it('buildEndOfLessonQueue ignora acceptable y optimal, y devuelve [] si no hubo fallos', () => {
    const records = [
      makeDecisionRecord({ id: 'a', conceptId: 'c1', grade: 'acceptable', score: 0.85 }),
      makeDecisionRecord({ id: 'b', conceptId: 'c2', grade: 'optimal', score: 1 }),
    ];
    expect(buildEndOfLessonQueue(records)).toEqual([]);
  });

  it('secuencia exacta: entrada [c1,c2], falla c1 dos veces, luego acierta; acierta c2 → 4 pasos hasta length 0', () => {
    let queue = ['c1', 'c2'];
    queue = stepLessonReview(queue, 'c1', false);
    expect(queue).toEqual(['c2', 'c1']);
    queue = stepLessonReview(queue, 'c1', false);
    expect(queue).toEqual(['c2', 'c1']);
    queue = stepLessonReview(queue, 'c1', true);
    expect(queue).toEqual(['c2']);
    queue = stepLessonReview(queue, 'c2', true);
    expect(queue).toEqual([]);
    expect(queue).toHaveLength(0);
  });

  it('stepLessonReview es puro (no muta la cola recibida) y tolera cola vacía', () => {
    const original = ['c1', 'c2'];
    const next = stepLessonReview(original, 'c1', false);
    expect(original).toEqual(['c1', 'c2']);
    expect(next).not.toBe(original);
    expect(stepLessonReview([], 'c1', false)).toEqual([]);
    expect(stepLessonReview([], 'c1', true)).toEqual([]);
  });

  it('stepLessonReview no reencola conceptos ajenos a la cola (evita crecimiento infinito)', () => {
    const queue = ['c1'];
    expect(stepLessonReview(queue, 'ajeno', false)).toEqual(['c1']);
    expect(stepLessonReview(queue, 'ajeno', true)).toEqual(['c1']);
  });

  it('stepLessonReview quita una sola aparición cuando el concepto está repetido', () => {
    expect(stepLessonReview(['c1', 'c1', 'c2'], 'c1', true)).toEqual(['c1', 'c2']);
  });
});

describe('reviewQueue — SRS vencidas, variantes y marcado', () => {
  const NOW = BASE_TIMESTAMP + 1000;

  it('getDueSrsCards filtra dueMs <= nowMs, ordena por dueMs asc y desempata por conceptId', () => {
    const records = [
      makeSrsRecord({ conceptId: 'c-b', dueMs: 100 }),
      makeSrsRecord({ conceptId: 'c-a', dueMs: 100 }),
      makeSrsRecord({ conceptId: 'c-c', dueMs: 200 }),
      makeSrsRecord({ conceptId: 'c-d', dueMs: 50, marked: true }),
      makeSrsRecord({ conceptId: 'c-e', dueMs: 300 }),
      makeSrsRecord({ conceptId: 'c-f', dueMs: 300, marked: true }),
    ];
    const due = getDueSrsCards(records, 150);
    expect(due.map((r) => r.conceptId)).toEqual(['c-d', 'c-a', 'c-b']);
  });

  it('getDueSrsCards con markedOnly=true devuelve solo marcadas vencidas', () => {
    const records = [
      makeSrsRecord({ conceptId: 'c-a', dueMs: 100 }),
      makeSrsRecord({ conceptId: 'c-d', dueMs: 50, marked: true }),
      makeSrsRecord({ conceptId: 'c-f', dueMs: 300, marked: true }),
    ];
    expect(getDueSrsCards(records, 150, true).map((r) => r.conceptId)).toEqual(['c-d']);
    expect(getDueSrsCards(records, NOW).map((r) => r.conceptId)).toEqual(['c-d', 'c-a', 'c-f']);
  });

  it('pickReviewVariant con pool de 3: 30 llamadas consecutivas nunca repiten lastVariantId y recorren las 3 variantes', () => {
    const variants = [
      makeSpot({ conceptId: 'c-x', variantIndex: 2 }),
      makeSpot({ conceptId: 'c-x', variantIndex: 0 }),
      makeSpot({ conceptId: 'c-x', variantIndex: 1 }),
    ];
    let lastVariantId: string | null = null;
    const seen = new Set<string>();
    const picks: string[] = [];
    for (let reviewCount = 0; reviewCount < 30; reviewCount++) {
      const pick = pickReviewVariant('c-x', variants, lastVariantId, reviewCount);
      expect(pick.conceptId).toBe('c-x');
      if (lastVariantId !== null) {
        expect(pick.id).not.toBe(lastVariantId);
      }
      seen.add(pick.id);
      picks.push(pick.id);
      lastVariantId = pick.id;
    }
    expect(seen.size).toBe(3);
    // Rotación completa en orden de variantIndex ascendente (0 → 1 → 2 → 0...)
    expect(picks.slice(0, 4)).toEqual(['c-x::v0', 'c-x::v1', 'c-x::v2', 'c-x::v0']);
  });

  it('pickReviewVariant es determinista con las mismas entradas y filtra por conceptId', () => {
    const variants = [
      makeSpot({ conceptId: 'c-x', variantIndex: 0 }),
      makeSpot({ conceptId: 'c-x', variantIndex: 1 }),
      makeSpot({ conceptId: 'c-y', variantIndex: 0 }),
    ];
    const first = pickReviewVariant('c-x', variants, null, 1);
    expect(first.id).toBe('c-x::v1');
    expect(pickReviewVariant('c-x', variants, null, 1).id).toBe(first.id);
    expect(pickReviewVariant('c-x', variants, 'c-x::v1', 1).id).toBe('c-x::v0');
  });

  it('pickReviewVariant con una sola variante la devuelve siempre; con pool vacío lanza error', () => {
    const only = [makeSpot({ conceptId: 'c-solo', variantIndex: 0 })];
    expect(pickReviewVariant('c-solo', only, 'c-solo::v0', 0).id).toBe('c-solo::v0');
    expect(() => pickReviewVariant('c-solo', [], null, 0)).toThrow(/sin variantes/);
  });

  it('applyReviewOutcome mapea suboptimal → again y optimal/acceptable → good', () => {
    expect(applyReviewOutcome('suboptimal')).toBe('again');
    expect(applyReviewOutcome('optimal')).toBe('good');
    expect(applyReviewOutcome('acceptable')).toBe('good');
  });

  it('markConceptForReview crea tarjeta marcada con dueMs = nowMs si no existía', async () => {
    const storage = createMemoryStorage();
    const rec = await markConceptForReview(storage, 'c-nuevo', NOW);
    expect(rec.conceptId).toBe('c-nuevo');
    expect(rec.marked).toBe(true);
    expect(rec.dueMs).toBe(NOW);
    expect(rec.reviewCount).toBe(0);
    expect(await storage.getSrsRecord('c-nuevo')).toEqual(rec);
  });

  it('markConceptForReview conserva el historial FSRS previo (fsrsCard, reviewCount, lastVariantId)', async () => {
    const storage = createMemoryStorage();
    const base = createSrsCard('c-hist', NOW);
    const graded = gradeSrsCard(base, 'good', NOW);
    const withVariant = { ...graded, lastVariantId: 'c-hist::v4', marked: false, dueMs: NOW + 999999 };
    await storage.putSrsRecord(withVariant);

    const marked = await markConceptForReview(storage, 'c-hist', NOW);
    expect(marked.fsrsCard).toEqual(withVariant.fsrsCard);
    expect(marked.reviewCount).toBe(withVariant.reviewCount);
    expect(marked.lastVariantId).toBe('c-hist::v4');
    expect(marked.marked).toBe(true);
    expect(marked.dueMs).toBe(NOW);
    expect(await storage.getSrsRecord('c-hist')).toEqual(marked);
  });
});
