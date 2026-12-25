import { describe, expect, it } from 'vitest';
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs';
import {
  createSrsCard,
  deserializeCard,
  gradeSrsCard,
  serializeCard,
  type SerializedFsrsCard,
} from '../../src/srs/scheduler';
import { makeSrsRecord } from '../storage/fixtures';

const NOW = Date.UTC(2026, 0, 10, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

describe('scheduler — adaptador ts-fsrs@6.0.1', () => {
  it('createSrsCard crea tarjeta nueva con dueMs = nowMs, sin marcar y con fsrsCard serializado a ISO', () => {
    const card = createSrsCard('c-manos-premium', NOW);
    expect(card.conceptId).toBe('c-manos-premium');
    expect(card.dueMs).toBe(NOW);
    expect(card.marked).toBe(false);
    expect(card.reviewCount).toBe(0);
    expect(card.lastVariantId).toBeNull();
    const serialized = card.fsrsCard as SerializedFsrsCard;
    expect(typeof serialized.due).toBe('string');
    expect(new Date(serialized.due).getTime()).toBe(NOW);
    expect(serialized.reps).toBe(0);
    expect(() => JSON.stringify(card)).not.toThrow();
  });

  it('gradeSrsCard again deja dueMs finito >= nowMs, incrementa reviewCount y mantiene due ISO coherente', () => {
    const card = createSrsCard('c-1', NOW);
    const graded = gradeSrsCard(card, 'again', NOW);
    expect(Number.isFinite(graded.dueMs)).toBe(true);
    expect(graded.dueMs).toBeGreaterThanOrEqual(NOW);
    expect(graded.reviewCount).toBe(1);
    expect(graded.conceptId).toBe('c-1');
    const serialized = graded.fsrsCard as SerializedFsrsCard;
    expect(serialized.due).toBe(new Date(graded.dueMs).toISOString());
    expect(serialized.reps).toBe(1);
  });

  it('gradeSrsCard good programa más lejos que again y también es >= nowMs', () => {
    const card = createSrsCard('c-1', NOW);
    const again = gradeSrsCard(card, 'again', NOW);
    const good = gradeSrsCard(card, 'good', NOW);
    expect(good.dueMs).toBeGreaterThanOrEqual(NOW);
    expect(good.dueMs).toBeGreaterThan(again.dueMs);
    expect(good.reviewCount).toBe(1);
  });

  it('calificar dos veces con el mismo nowMs es determinista (enable_fuzz:false)', () => {
    const card = createSrsCard('c-1', NOW);
    expect(gradeSrsCard(card, 'again', NOW)).toEqual(gradeSrsCard(card, 'again', NOW));
    expect(gradeSrsCard(card, 'good', NOW)).toEqual(gradeSrsCard(card, 'good', NOW));
    expect(createSrsCard('c-1', NOW)).toEqual(createSrsCard('c-1', NOW));
  });

  it('serializeCard/deserializeCard round-trip conserva fechas como Date y reproduce el mismo dueMs al calificar', () => {
    const card = createSrsCard('c-1', NOW);
    const gradedOnce = gradeSrsCard(card, 'good', NOW);
    const raw = gradedOnce.fsrsCard;
    const deserialized = deserializeCard(raw);
    expect(deserialized.due).toBeInstanceOf(Date);
    expect(deserialized.due.getTime()).toBe(gradedOnce.dueMs);
    const reserialized = serializeCard(deserialized);
    expect(reserialized).toEqual(raw);

    const recFromRoundTrip = { ...gradedOnce, fsrsCard: reserialized };
    const laterNow = NOW + 3 * DAY;
    const direct = gradeSrsCard(gradedOnce, 'again', laterNow);
    const viaRoundTrip = gradeSrsCard(recFromRoundTrip, 'again', laterNow);
    expect(viaRoundTrip.dueMs).toBe(direct.dueMs);
    expect(viaRoundTrip).toEqual(direct);
  });

  it('la tarjeta sobrevive JSON.stringify/parse (persistencia) y califica igual', () => {
    const card = createSrsCard('c-1', NOW);
    const graded = gradeSrsCard(card, 'good', NOW);
    const persisted = JSON.parse(JSON.stringify(graded)) as typeof graded;
    const laterNow = NOW + 2 * DAY;
    expect(gradeSrsCard(persisted, 'good', laterNow).dueMs).toBe(
      gradeSrsCard(graded, 'good', laterNow).dueMs,
    );
  });

  it('deserializeCard rechaza formas inválidas', () => {
    expect(() => deserializeCard({ due: 'no-es-fecha' })).toThrow();
    expect(() => deserializeCard(null)).toThrow();
    expect(() => deserializeCard({})).toThrow();
  });

  it('deserializeCard acepta el Card real de ts-fsrs con last_review Date', () => {
    const scheduler = fsrs({ enable_fuzz: false });
    const empty = createEmptyCard(new Date(NOW));
    const { card } = scheduler.next(empty, new Date(NOW), Rating.Good);
    const serialized = serializeCard(card);
    expect(typeof serialized.last_review).toBe('string');
    const back = deserializeCard(serialized);
    expect(back.last_review).toBeInstanceOf(Date);
    expect(back.due.getTime()).toBe(card.due.getTime());
  });

  it('gradeSrsCard no muta el registro recibido', () => {
    const rec = makeSrsRecord({ conceptId: 'c-mut', fsrsCard: createSrsCard('c-mut', NOW).fsrsCard });
    const snapshot = JSON.stringify(rec);
    gradeSrsCard(rec, 'again', NOW);
    expect(JSON.stringify(rec)).toBe(snapshot);
  });
});
