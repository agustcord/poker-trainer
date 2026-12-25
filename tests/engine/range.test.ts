import { describe, it, expect } from 'vitest';
import { RangeEmptyError, buildWeightedCombos } from '../../src/engine/range';

describe('engine/range — buildWeightedCombos', () => {
  it('AA sin bloqueantes = 6 combos con peso 1 y suma normalizada 1', () => {
    const wc = buildWeightedCombos('AA', ['7s', '2d'], []);
    expect(wc.totalRawWeight).toBe(6);
    expect(wc.entries).toHaveLength(6);
    expect(wc.weights).toHaveLength(1326);
    let sum = 0;
    for (const e of wc.entries) sum += e.weight;
    expect(Math.abs(sum - 1)).toBeLessThan(1e-12);
    for (const e of wc.entries) expect(Math.abs(e.weight - 1 / 6)).toBeLessThan(1e-12);
  });

  it('con As en heroHand, AA baja de 6 a 3 combos con peso > 0', () => {
    const wc = buildWeightedCombos('AA', ['As', 'Kd'], []);
    expect(wc.entries).toHaveLength(3);
    expect(wc.totalRawWeight).toBe(3);
    for (const e of wc.entries) {
      expect(e.cards).not.toContain('As');
      expect(e.weight).toBeGreaterThan(0);
    }
  });

  it('aplica bloqueantes de board y hero combinados', () => {
    const wc = buildWeightedCombos('AA', ['7s', '2d'], ['As', 'Kd', '2c']);
    expect(wc.entries).toHaveLength(3);
    for (const e of wc.entries) {
      for (const c of e.cards) {
        expect(['7s', '2d', 'As', 'Kd', '2c']).not.toContain(c);
      }
    }
  });

  it('normaliza rangos con pesos (:0.5) y conserva la proporción', () => {
    const wc = buildWeightedCombos('AA:0.5,KK', ['7s', '2d'], []);
    expect(wc.totalRawWeight).toBe(9); // 6*0.5 + 6*1
    const aa = wc.entries.filter((e) => e.cards[0][0] === 'A' && e.cards[1][0] === 'A');
    const kk = wc.entries.filter((e) => e.cards[0][0] === 'K' && e.cards[1][0] === 'K');
    expect(aa).toHaveLength(6);
    expect(kk).toHaveLength(6);
    for (const e of aa) expect(Math.abs(e.weight - 0.5 / 9)).toBeLessThan(1e-12);
    for (const e of kk) expect(Math.abs(e.weight - 1 / 9)).toBeLessThan(1e-12);
  });

  it('si el rango queda vacío tras bloqueantes lanza RangeEmptyError capturable (nunca NaN)', () => {
    expect(() => buildWeightedCombos('AA', ['As', 'Ah'], ['Ad', 'Ac', '2s'])).toThrow(RangeEmptyError);
    try {
      buildWeightedCombos('AA', ['As', 'Ah'], ['Ad', 'Ac', '2s']);
    } catch (err) {
      expect(err).toBeInstanceOf(RangeEmptyError);
      expect((err as RangeEmptyError).code).toBe('RANGE_EMPTY');
    }
  });

  it('weights (Float64Array 1326) coincide con entries y suma 1', () => {
    const wc = buildWeightedCombos('22+,A2s+,KJs+', ['As', 'Kd'], ['Kh', '7d', '2c']);
    let sum = 0;
    for (let i = 0; i < wc.weights.length; i++) sum += wc.weights[i];
    expect(Math.abs(sum - 1)).toBeLessThan(1e-12);
    let entrySum = 0;
    for (const e of wc.entries) {
      entrySum += e.weight;
      expect(e.weight).toBeGreaterThan(0);
      expect(e.weight).toBeLessThanOrEqual(1);
      for (const c of e.cards) {
        expect(['As', 'Kd', 'Kh', '7d', '2c']).not.toContain(c);
      }
    }
    expect(Math.abs(entrySum - 1)).toBeLessThan(1e-12);
  });

  it('valida heroHand y board (cartas inválidas, duplicados o solapamiento)', () => {
    expect(() => buildWeightedCombos('AA', ['As'], [])).toThrow();
    expect(() => buildWeightedCombos('AA', ['As', 'As'], [])).toThrow();
    expect(() => buildWeightedCombos('AA', ['As', 'Kd'], ['As', '7d', '2c'])).toThrow();
    expect(() => buildWeightedCombos('AA', ['As', 'Kd'], ['7d', '7d', '2c'])).toThrow();
    expect(() => buildWeightedCombos('AA', ['As', 'Kd'], ['1x', '7d', '2c'])).toThrow();
  });
});
