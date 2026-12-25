import { describe, it, expect } from 'vitest';
import { compareHands } from 'poker-extval';
import { simulateRunout } from '../../src/engine/runout';
import { buildWeightedCombos } from '../../src/engine/range';
import { createMulberry32, fnv1a32, pickWeightedIndex, shuffleInPlace } from '../../src/engine/rng';
import type { ButtonId, Spot } from '../../src/engine/types';

function makeSpot(overrides: Partial<Spot> = {}): Spot {
  return {
    id: 'c-river-call-exacto::v3',
    conceptId: 'c-river-call-exacto',
    variantIndex: 3,
    seed: fnv1a32('c-river-call-exacto:3'),
    nSimulations: 10000,
    sourceType: 'regla_probabilidad',
    ruleId: 'R_RIVER_EXACT',
    ruleParams: { margin: 0.02 },
    heroHand: ['As', 'Kd'],
    board: ['Kh', '7d', '2c', '9s', '3h'],
    street: 'river',
    heroPosition: 'BTN',
    villainPosition: 'BB',
    potTotalAtDecisionBB: 10,
    callAmountBB: 5,
    effectiveStackBB: 60,
    scriptHistory: ['hero:bet 3.5 bb', 'villain:bet 5 bb'],
    villainRange: 'QQ:0.5,JJ,TT,99',
    villainRangeLabelCopyId: 'range.label.medio',
    textureClass: 'seca',
    rangeAdvantageBoard: 'neutral',
    allowedProfiles: ['base'],
    initialProfile: 'base',
    profiles: {},
    equity: 0.42,
    method: 'exact',
    samples: 18,
    ci95Low: 0.42,
    ci95High: 0.42,
    potOddsRequired: 5 / 15,
    spr: 6,
    evCallShowdownBB: 0.42 * 15 - 5,
    buttonOutcomes: [],
    metricsPriority: ['equity', 'potOdds'],
    motivoCopyId: 'motivo.river',
    consecuenciaCopyId: 'consecuencia.river',
    difficulty: 2,
    ...overrides,
  };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

const ALL_CARDS: string[] = [];
for (const r of '23456789TJQKA') for (const s of 'shdc') ALL_CARDS.push(r + s);

describe('engine/runout — simulateRunout', () => {
  it('board river completo: finalBoard idéntico al board (copia) y outcome coherente con compareHands', () => {
    const spot = makeSpot();
    const res = simulateRunout(spot, 'call');
    expect(res.finalBoard).toEqual(spot.board);
    expect(res.finalBoard).not.toBe(spot.board);
    expect(res.villainHand).toHaveLength(2);
    expect(res.villainHand[0]).not.toBe(res.villainHand[1]);
    for (const c of res.villainHand) expect(spot.board).not.toContain(c);
    for (const c of res.villainHand) expect(spot.heroHand).not.toContain(c);
    const cmp = compareHands(spot.heroHand, res.villainHand, res.finalBoard);
    expect(res.outcome).toBe(cmp > 0 ? 'win' : cmp < 0 ? 'lose' : 'tie');
  });

  it('50 llamadas repetidas producen JSON.stringify idéntico (determinismo)', () => {
    const spot = makeSpot({ board: ['Kh', '7d', '2c'], street: 'flop' });
    const first = JSON.stringify(simulateRunout(spot, 'bet33'));
    for (let i = 0; i < 50; i++) {
      expect(JSON.stringify(simulateRunout(spot, 'bet33'))).toBe(first);
    }
  });

  it('no muta el spot: deepFreeze + structuredClone previo vs JSON posterior (I6)', () => {
    const spot = deepFreeze(makeSpot({ board: ['Kh', '7d', '2c'], street: 'flop' }));
    const before = JSON.stringify(structuredClone(spot));
    const res = simulateRunout(spot, 'bet75');
    expect(['win', 'tie', 'lose']).toContain(res.outcome);
    expect(JSON.stringify(spot)).toBe(before);
  });

  it('sortea la mano rival con Mulberry32(fnv1a32(id + ":villain:" + button)) sobre el rango filtrado', () => {
    const spot = makeSpot({ board: [], street: 'preflop', villainRange: '22+,A2s+,KJs+:0.5' });
    const res = simulateRunout(spot, 'raise');
    const wc = buildWeightedCombos(spot.villainRange, spot.heroHand, spot.board);
    const cumulative = new Float64Array(wc.entries.length);
    let acc = 0;
    for (let i = 0; i < wc.entries.length; i++) {
      acc += wc.entries[i].weight;
      cumulative[i] = acc;
    }
    const rng = createMulberry32(fnv1a32(`${spot.id}:villain:raise`));
    const expected = wc.entries[pickWeightedIndex(rng, cumulative)].cards;
    expect(res.villainHand).toEqual(expected);
  });

  it('completa el board con el PRNG de mazo sin duplicar cartas (preflop, flop y turn)', () => {
    for (const spec of [
      { board: [] as string[], street: 'preflop' as const },
      { board: ['Kh', '7d', '2c'], street: 'flop' as const },
      { board: ['Kh', '7d', '2c', '9s'], street: 'turn' as const },
    ]) {
      const spot = makeSpot({ board: spec.board, street: spec.street });
      const res = simulateRunout(spot, 'call');
      expect(res.finalBoard).toHaveLength(5);
      expect(res.finalBoard.slice(0, spec.board.length)).toEqual(spec.board);
      expect(new Set(res.finalBoard).size).toBe(5);
      expect(new Set([...spot.heroHand, ...res.villainHand, ...res.finalBoard]).size).toBe(9);
      for (const c of res.finalBoard) expect(ALL_CARDS).toContain(c);
    }
  });

  it('el mazo se baraja con Mulberry32(fnv1a32(id + ":" + button)) Fisher-Yates', () => {
    const spot = makeSpot({ board: ['Kh', '7d', '2c'], street: 'flop' });
    const res = simulateRunout(spot, 'bet33');
    const used = new Set([...spot.heroHand, ...spot.board, ...res.villainHand]);
    const deck = ALL_CARDS.filter((c) => !used.has(c));
    shuffleInPlace(deck, createMulberry32(fnv1a32(`${spot.id}:bet33`)));
    expect(res.finalBoard).toEqual([...spot.board, ...deck.slice(0, 2)]);
  });

  it('detecta empate cuando el board es la mejor mano de ambos (escalera real en board)', () => {
    const spot = makeSpot({
      board: ['As', 'Ks', 'Qs', 'Js', 'Ts'],
      heroHand: ['2c', '3d'],
      villainRange: '4h5h',
    });
    const res = simulateRunout(spot, 'fold');
    expect(res.outcome).toBe('tie');
    // orden canónico de poker-rangeman: carta alta primero ('5h4h')
    expect(res.villainHand).toEqual(['5h', '4h']);
  });

  it('cada botón elige su propio runout determinista y devuelve arreglos frescos', () => {
    const spot = makeSpot({ board: ['Kh', '7d', '2c'], street: 'flop' });
    const buttons: ButtonId[] = ['fold', 'call', 'bet33', 'bet75', 'raise'];
    const serialized = buttons.map((b) => JSON.stringify(simulateRunout(spot, b)));
    expect(new Set(serialized).size).toBeGreaterThan(1);
    const res = simulateRunout(spot, 'call');
    res.finalBoard.push('As');
    res.villainHand[0] = 'Zz';
    expect(spot.board).toEqual(['Kh', '7d', '2c']);
    expect(spot.heroHand).toEqual(['As', 'Kd']);
  });
});
