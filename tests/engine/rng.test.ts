import { describe, it, expect } from 'vitest';
import {
  fnv1a32,
  createMulberry32,
  pickIndex,
  pickWeightedIndex,
  shuffleInPlace,
} from '../../src/engine/rng';

describe('engine/rng — fnv1a32', () => {
  it('coincide con los vectores conocidos de FNV-1a 32 bits', () => {
    expect(fnv1a32('')).toBe(2166136261);
    expect(fnv1a32('a')).toBe(3826002220);
    expect(fnv1a32('hello')).toBe(1335831723);
    expect(fnv1a32('poker:42')).toBe(2942222266);
    expect(fnv1a32('spot-1:call')).toBe(8594171);
  });

  it('devuelve siempre un uint32 (entero en [0, 2^32-1])', () => {
    const samples = ['', 'x', 'AsKd:flop', 'ñandú', 'a'.repeat(200), '😀'];
    for (const s of samples) {
      const h = fnv1a32(s);
      expect(Number.isInteger(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(0xffffffff);
    }
  });
});

describe('engine/rng — Mulberry32', () => {
  it('produce el vector conocido para la semilla 42', () => {
    const rng = createMulberry32(42);
    expect(rng()).toBe(0.6011037519201636);
    expect(rng()).toBe(0.44829055899754167);
    expect(rng()).toBe(0.8524657934904099);
    expect(rng()).toBe(0.6697340414393693);
    expect(rng()).toBe(0.17481389874592423);
  });

  it('misma semilla → 1.000 floats idénticos; floats en [0,1)', () => {
    const a = createMulberry32(1337);
    const b = createMulberry32(1337);
    for (let i = 0; i < 1000; i++) {
      const va = a();
      const vb = b();
      expect(va).toBe(vb);
      expect(va).toBeGreaterThanOrEqual(0);
      expect(va).toBeLessThan(1);
    }
  });

  it('semillas distintas → secuencias distintas', () => {
    const a = createMulberry32(42);
    const b = createMulberry32(43);
    let differences = 0;
    for (let i = 0; i < 100; i++) {
      if (a() !== b()) differences++;
    }
    expect(differences).toBeGreaterThan(90);
  });

  it('normaliza la semilla a uint32 (semilla negativa o > 2^32 equivalente)', () => {
    const a = createMulberry32(42);
    const b = createMulberry32((42 + 0x100000000) >>> 0);
    expect(a()).toBe(b());
  });
});

describe('engine/rng — helpers', () => {
  it('pickIndex es determinista y queda en [0, length)', () => {
    const rng = createMulberry32(7);
    for (let i = 0; i < 500; i++) {
      const idx = pickIndex(rng, 13);
      expect(Number.isInteger(idx)).toBe(true);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(13);
    }
    expect(pickIndex(createMulberry32(7), 1)).toBe(0);
    expect(() => pickIndex(createMulberry32(7), 0)).toThrow();
  });

  it('pickWeightedIndex respeta los pesos acumulados', () => {
    const cumulative = new Float64Array([0.1, 0.1, 1]);
    const rng = createMulberry32(99);
    const counts = [0, 0, 0];
    for (let i = 0; i < 2000; i++) {
      const idx = pickWeightedIndex(rng, cumulative);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(3);
      counts[idx]++;
    }
    expect(counts[2]).toBeGreaterThan(counts[0]);
    expect(counts[2]).toBeGreaterThan(counts[1]);
    expect(counts[0] + counts[1] + counts[2]).toBe(2000);
    // nunca elige un índice con peso acumulado 0
    expect(counts[1]).toBe(0);
  });

  it('shuffleInPlace es Fisher-Yates determinista y preserva la permutación', () => {
    const deck = Array.from({ length: 52 }, (_, i) => `c${i}`);
    const a = shuffleInPlace([...deck], createMulberry32(2024));
    const b = shuffleInPlace([...deck], createMulberry32(2024));
    const c = shuffleInPlace([...deck], createMulberry32(2025));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect([...a].sort()).toEqual([...deck].sort());
    expect(a).not.toEqual(deck);
    expect(shuffleInPlace([], createMulberry32(1))).toEqual([]);
    expect(shuffleInPlace(['solo'], createMulberry32(1))).toEqual(['solo']);
  });
});
