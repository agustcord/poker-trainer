import { beforeAll, describe, expect, it } from 'vitest';
import { RangeManager } from 'poker-rangeman';
import { compareHands } from 'poker-extval';
import { evaluateEquity } from '../../src/engine/equity';
import { initEquityEngine } from '../../src/engine/equityBackend';
import { RangeEmptyError, buildWeightedCombos } from '../../src/engine/range';

const FULL_DECK: string[] = [];
for (const r of '23456789TJQKA') for (const s of 'shdc') FULL_DECK.push(r + s);

/** Enumeración bruta de referencia (solo para tests): equity exacta de hero vs un rango dado. */
function bruteForceEquity(hero: [string, string], board: string[], range: string): number {
  const wc = buildWeightedCombos(range, hero, board);
  const used = new Set([...hero, ...board]);
  const remainingDeck = FULL_DECK.filter((c) => !used.has(c));
  const need = 5 - board.length;
  let weighted = 0;
  for (const entry of wc.entries) {
    const deck = remainingDeck.filter((c) => c !== entry.cards[0] && c !== entry.cards[1]);
    let sum = 0;
    let count = 0;
    if (need === 1) {
      for (const c of deck) {
        const r = compareHands(hero, entry.cards, [...board, c]);
        sum += r > 0 ? 1 : r < 0 ? 0 : 0.5;
        count++;
      }
    } else {
      for (let i = 0; i < deck.length; i++) {
        for (let j = i + 1; j < deck.length; j++) {
          const r = compareHands(hero, entry.cards, [...board, deck[i], deck[j]]);
          sum += r > 0 ? 1 : r < 0 ? 0 : 0.5;
          count++;
        }
      }
    }
    weighted += entry.weight * (sum / count);
  }
  return weighted;
}

beforeAll(async () => {
  await initEquityEngine();
});

describe('engine/equity — Monte Carlo sembrado preflop', () => {
  it('AA vs KK preflop N=20.000 seed fija → equity en [0.78, 0.85] con method mc', () => {
    const res = evaluateEquity({
      heroHand: ['As', 'Ah'],
      board: [],
      villainRange: 'KK',
      seed: 12345,
      maxSimulations: 20000,
    });
    expect(res.method).toBe('mc');
    expect(res.samples).toBe(20000);
    expect(res.seed).toBe(12345);
    expect(res.equity).toBeGreaterThanOrEqual(0.78);
    expect(res.equity).toBeLessThanOrEqual(0.85);
    expect(res.ci95Low).toBeGreaterThan(0);
    expect(res.ci95Low).toBeLessThanOrEqual(res.equity);
    expect(res.ci95High).toBeGreaterThanOrEqual(res.equity);
    expect(res.ci95High).toBeLessThanOrEqual(1);
  });

  it('dos llamadas con el mismo input son bit-idénticas (Object.is)', () => {
    const input = {
      heroHand: ['As', 'Kd'] as [string, string],
      board: [] as string[],
      villainRange: '22+,A2s+,KJs+',
      seed: 777,
      maxSimulations: 3000,
    };
    const a = evaluateEquity(input);
    const b = evaluateEquity(input);
    expect(Object.is(a.equity, b.equity)).toBe(true);
    expect(Object.is(a.ci95Low, b.ci95Low)).toBe(true);
    expect(Object.is(a.ci95High, b.ci95High)).toBe(true);
    expect(Object.is(a.samples, b.samples)).toBe(true);
    expect(Object.is(a.seed, b.seed)).toBe(true);
  });

  it('semillas distintas producen equity distinta en MC', () => {
    const base = {
      heroHand: ['Qc', 'Qd'] as [string, string],
      board: [] as string[],
      villainRange: 'AA-TT,AKs,AKo',
      maxSimulations: 2000,
    };
    const equities = [1, 2, 3, 4, 5].map((seed) => evaluateEquity({ ...base, seed }).equity);
    expect(new Set(equities).size).toBeGreaterThan(1);
  });

  it('el IC 95% sigue la fórmula max(0, eq-1.96SE) / min(1, eq+1.96SE)', () => {
    const res = evaluateEquity({
      heroHand: ['7s', '6s'],
      board: [],
      villainRange: 'AA-TT',
      seed: 4242,
      maxSimulations: 5000,
    });
    const se = Math.sqrt((res.equity * (1 - res.equity)) / res.samples);
    expect(Math.abs(res.ci95Low - Math.max(0, res.equity - 1.96 * se))).toBeLessThan(1e-15);
    expect(Math.abs(res.ci95High - Math.min(1, res.equity + 1.96 * se))).toBeLessThan(1e-15);
  });
});

describe('engine/equity — river exacto', () => {
  it('hero con escalera ya formada vs 2 manos perdedoras → equity === 1 exacto', () => {
    const res = evaluateEquity({
      heroHand: ['As', 'Kd'],
      board: ['Qd', 'Jc', 'Ts', '2h', '7c'],
      villainRange: '33,44',
      seed: 99,
      maxSimulations: 10000,
    });
    expect(res.method).toBe('exact');
    expect(res.equity).toBe(1);
    expect(res.ci95Low).toBe(1);
    expect(res.ci95High).toBe(1);
    expect(res.samples).toBe(12);
  });

  it('hero que pierde siempre en river → equity === 0 exacto', () => {
    const res = evaluateEquity({
      heroHand: ['2c', '3d'],
      board: ['Qd', 'Jc', 'Ts', '9h', '7c'],
      villainRange: 'AA',
      seed: 5,
      maxSimulations: 10000,
    });
    expect(res.method).toBe('exact');
    expect(res.equity).toBe(0);
    expect(res.ci95Low).toBe(0);
    expect(res.ci95High).toBe(0);
  });

  it('river ponderado coincide con RangeManager.equitySync (librería) a 1e-12', () => {
    const board = ['Kh', '7d', '2c', '9s', '3h'];
    const res = evaluateEquity({
      heroHand: ['As', 'Kd'],
      board,
      villainRange: 'QQ:0.5,JJ',
      seed: 1,
      maxSimulations: 10000,
    });
    const lib = new RangeManager('AsKd').equitySync('QQ:0.5,JJ', board);
    expect(lib.equity).not.toBeNull();
    expect(Math.abs(res.equity - (lib.equity as number))).toBeLessThan(1e-12);
    expect(res.method).toBe('exact');
    expect(res.ci95Low).toBe(res.equity);
    expect(res.ci95High).toBe(res.equity);
  });
});

describe('engine/equity — flop y turn exactos', () => {
  it('flop exacto coincide con enumeración bruta propia (<1e-9) y declara method exact', () => {
    const board = ['Kh', '7d', '2c'];
    const res = evaluateEquity({
      heroHand: ['As', 'Kd'],
      board,
      villainRange: 'QQ',
      seed: 3,
      maxSimulations: 10000,
    });
    const brute = bruteForceEquity(['As', 'Kd'], board, 'QQ');
    expect(res.method).toBe('exact');
    expect(Math.abs(res.equity - brute)).toBeLessThan(1e-9);
    expect(res.ci95Low).toBe(res.equity);
    expect(res.ci95High).toBe(res.equity);
    expect(res.samples).toBe(6);
  });

  it('turn exacto coincide con enumeración bruta propia (<1e-9)', () => {
    const board = ['Kh', '7d', '2c', '9s'];
    const res = evaluateEquity({
      heroHand: ['As', 'Kd'],
      board,
      villainRange: 'QQ,JJ',
      seed: 4,
      maxSimulations: 10000,
    });
    const brute = bruteForceEquity(['As', 'Kd'], board, 'QQ,JJ');
    expect(res.method).toBe('exact');
    expect(Math.abs(res.equity - brute)).toBeLessThan(1e-9);
    expect(res.samples).toBe(12);
  });
});

describe('engine/equity — validación y errores', () => {
  it('rango totalmente bloqueado propaga RangeEmptyError', () => {
    expect(() =>
      evaluateEquity({
        heroHand: ['As', 'Ah'],
        board: ['Ad', 'Ac', '2s'],
        villainRange: 'AA',
        seed: 1,
        maxSimulations: 100,
      }),
    ).toThrow(RangeEmptyError);
  });

  it('rechaza boards de tamaño inválido, cartas duplicadas y maxSimulations inválido', () => {
    expect(() =>
      evaluateEquity({
        heroHand: ['As', 'Kd'],
        board: ['2c'],
        villainRange: 'AA',
        seed: 1,
        maxSimulations: 100,
      }),
    ).toThrow();
    expect(() =>
      evaluateEquity({
        heroHand: ['As', 'Kd'],
        board: ['2c', '3c'],
        villainRange: 'AA',
        seed: 1,
        maxSimulations: 100,
      }),
    ).toThrow();
    expect(() =>
      evaluateEquity({
        heroHand: ['As', 'Kd'],
        board: ['As', '3c', '4d'],
        villainRange: 'AA',
        seed: 1,
        maxSimulations: 100,
      }),
    ).toThrow();
    expect(() =>
      evaluateEquity({
        heroHand: ['As', 'Kd'],
        board: [],
        villainRange: 'AA',
        seed: 1,
        maxSimulations: 0,
      }),
    ).toThrow();
    expect(() =>
      evaluateEquity({
        heroHand: ['As', 'Kd'],
        board: [],
        villainRange: 'AA',
        seed: 1,
        maxSimulations: 10.5,
      }),
    ).toThrow();
  });
});
