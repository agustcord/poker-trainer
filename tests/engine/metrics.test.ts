import { describe, it, expect } from 'vitest';
import {
  betBB,
  computeMetrics,
  feBreakeven,
  formatBB,
  formatPct,
} from '../../src/engine/metrics';

describe('engine/metrics — computeMetrics', () => {
  it('potOddsRequired = call/(pot+call); 0 si callAmountBB === 0', () => {
    const m = computeMetrics({
      potTotalAtDecisionBB: 30,
      callAmountBB: 10,
      effectiveStackBB: 90,
      equity: 0.5,
    });
    expect(m.potOddsRequired).toBeCloseTo(0.25, 12);
    expect(m.spr).toBeCloseTo(3, 12);
    expect(m.evCallShowdownBB).toBeCloseTo(0.5 * 40 - 10, 12);
    const checked = computeMetrics({
      potTotalAtDecisionBB: 20,
      callAmountBB: 0,
      effectiveStackBB: 80,
      equity: 0.3,
    });
    expect(checked.potOddsRequired).toBe(0);
    expect(checked.spr).toBeCloseTo(4, 12);
    expect(checked.evCallShowdownBB).toBeCloseTo(0.3 * 20, 12);
  });

  it('EV de call negativo cuando equity < pot odds', () => {
    const m = computeMetrics({
      potTotalAtDecisionBB: 30,
      callAmountBB: 10,
      effectiveStackBB: 90,
      equity: 0.2,
    });
    expect(m.evCallShowdownBB).toBeCloseTo(0.2 * 40 - 10, 12);
    expect(m.evCallShowdownBB).toBeLessThan(0);
  });

  it('rechaza entradas fuera de dominio (pot <= 0, equity fuera de [0,1], NaN)', () => {
    expect(() =>
      computeMetrics({ potTotalAtDecisionBB: 0, callAmountBB: 5, effectiveStackBB: 50, equity: 0.5 }),
    ).toThrow();
    expect(() =>
      computeMetrics({ potTotalAtDecisionBB: 10, callAmountBB: -1, effectiveStackBB: 50, equity: 0.5 }),
    ).toThrow();
    expect(() =>
      computeMetrics({ potTotalAtDecisionBB: 10, callAmountBB: 2, effectiveStackBB: 50, equity: 1.2 }),
    ).toThrow();
    expect(() =>
      computeMetrics({ potTotalAtDecisionBB: 10, callAmountBB: 2, effectiveStackBB: 50, equity: NaN }),
    ).toThrow();
  });
});

describe('engine/metrics — helpers deterministas', () => {
  it('feBreakeven = risk/(pot+risk)', () => {
    expect(feBreakeven(10, 30)).toBeCloseTo(0.25, 12);
    expect(feBreakeven(0, 10)).toBe(0);
    expect(feBreakeven(5, 0)).toBe(1);
  });

  it('formatPct usa coma decimal y no depende de ICU', () => {
    expect(formatPct(0.5)).toBe('50,0 %');
    expect(formatPct(0.1234)).toBe('12,3 %');
    expect(formatPct(1)).toBe('100,0 %');
    expect(formatPct(0)).toBe('0,0 %');
    expect(formatPct(0.825)).toBe('82,5 %');
  });

  it('formatBB recorta ceros redundantes y usa coma decimal', () => {
    expect(formatBB(0)).toBe('0');
    expect(formatBB(2.5)).toBe('2,5');
    expect(formatBB(6.25)).toBe('6,25');
    expect(formatBB(10)).toBe('10');
    expect(formatBB(0.5)).toBe('0,5');
    expect(formatBB(1.234)).toBe('1,23');
    expect(formatBB(-1.5)).toBe('-1,5');
  });

  it('betBB aplica la fórmula de §3.4 redondeando a 0,5 bb con mínimo 1 bb', () => {
    expect(betBB(10, 0.33)).toBe(3.5);
    expect(betBB(10, 0.75)).toBe(7.5);
    expect(betBB(2, 0.33)).toBe(1);
    expect(betBB(100, 0.75)).toBe(75);
    expect(betBB(1, 0.33)).toBe(1);
  });
});
