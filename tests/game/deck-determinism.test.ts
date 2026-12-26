import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '../../src/engine/rng';
import { FULL_DECK, cardKey, deckHash, freshDeck } from '../../src/game/deck';
import { handSeedFor } from '../../src/game/seeds';
import { createSession, handHash, makeHand } from '../../src/game/session';

describe('deck determinista — 52 cartas únicas y reproducible por semilla', () => {
  it('FULL_DECK tiene 52 cartas únicas (13 rangos × 4 palos)', () => {
    expect(FULL_DECK).toHaveLength(52);
    expect(new Set(FULL_DECK.map(cardKey)).size).toBe(52);
    expect(new Set(FULL_DECK.map((c) => c.s)).size).toBe(4);
    expect(new Set(FULL_DECK.map((c) => c.r)).size).toBe(13);
  });

  it('freshDeck con la misma semilla produce el mismo mazo en dos corridas', () => {
    const a = freshDeck(createMulberry32(123456));
    const b = freshDeck(createMulberry32(123456));
    expect(a).toEqual(b);
    expect(deckHash(a)).toBe(deckHash(b));
    expect(new Set(a.map(cardKey)).size).toBe(52);
  });

  it('freshDeck con semilla distinta produce mazos distintos', () => {
    const a = freshDeck(createMulberry32(1));
    const b = freshDeck(createMulberry32(2));
    expect(deckHash(a)).not.toBe(deckHash(b));
  });

  it('handSeedFor es determinista y cambia con la sesión o el número de mano', () => {
    expect(handSeedFor(20260101, 1)).toBe(handSeedFor(20260101, 1));
    expect(handSeedFor(20260101, 1)).not.toBe(handSeedFor(20260101, 2));
    expect(handSeedFor(20260101, 1)).not.toBe(handSeedFor(20260102, 1));
    expect(Number.isInteger(handSeedFor(20260101, 1))).toBe(true);
    expect(handSeedFor(20260101, 1)).toBeGreaterThanOrEqual(0);
    expect(handSeedFor(20260101, 1)).toBeLessThanOrEqual(0xffffffff);
  });

  it('misma handSeed → misma mano y mismo hash en 2 corridas; handSeed distinta → mazos distintos', () => {
    const seed = handSeedFor(777, 1);
    const h1 = makeHand({ id: 'h-1', handNo: 1, dealer: 0, seed });
    const h2 = makeHand({ id: 'h-1', handNo: 1, dealer: 0, seed });
    expect(h1.deck).toEqual(h2.deck);
    expect(h1.players.map((p) => p.hole)).toEqual(h2.players.map((p) => p.hole));
    expect(handHash(h1)).toBe(handHash(h2));

    const other = makeHand({ id: 'h-1', handNo: 1, dealer: 0, seed: handSeedFor(777, 2) });
    expect(handHash(other)).not.toBe(handHash(h1));
  });

  it('misma sesión + mismo número de mano → misma mano (hash estable)', () => {
    const s1 = createSession({ seed: 4242, sessionId: 's-a' });
    const s2 = createSession({ seed: 4242, sessionId: 's-a' });
    expect(handHash(s1.game)).toBe(handHash(s2.game));
    expect(s1.game.deck).toEqual(s2.game.deck);
    const s3 = createSession({ seed: 4243, sessionId: 's-b' });
    expect(handHash(s3.game)).not.toBe(handHash(s1.game));
  });
});
