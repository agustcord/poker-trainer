import { describe, expect, it } from 'vitest';
import {
  EQUITY_CI95_LABEL,
  EQUITY_CI95_PP,
  EQUITY_DISCLAIMER,
  EQUITY_ITERATIONS,
  clearEquityCache,
  equityCacheKey,
  equityCacheSize,
  estimateEquityTable,
} from '../../src/game/equityTable';
import { cards } from './helpers';

describe('equityTable — Monte Carlo sembrado con compareShowdownHands', () => {
  it('misma semilla → resultado idéntico; limpiar caché no cambia el valor', () => {
    const params = {
      hole: cards('As', 'Ah'),
      board: [],
      numOpp: 1,
      iterations: 400,
      seed: 12345,
    };
    clearEquityCache();
    const a = estimateEquityTable(params);
    const b = estimateEquityTable(params);
    expect(a).toBe(b);
    clearEquityCache();
    const c = estimateEquityTable(params);
    expect(c).toBe(a);
  });

  it('AA contra 1 mano al azar con 400 iteraciones cae en [0,80; 0,90]', () => {
    clearEquityCache();
    const eq = estimateEquityTable({
      hole: cards('As', 'Ah'),
      board: [],
      numOpp: 1,
      iterations: EQUITY_ITERATIONS,
      seed: 12345,
    });
    expect(eq).toBeGreaterThanOrEqual(0.8);
    expect(eq).toBeLessThanOrEqual(0.9);
  });

  it('declara IC95 y texto llano de estimación contra manos al azar (±4 pp)', () => {
    expect(EQUITY_ITERATIONS).toBe(400);
    expect(EQUITY_CI95_PP).toBeGreaterThan(0);
    expect(EQUITY_CI95_PP).toBeLessThanOrEqual(5);
    expect(EQUITY_CI95_LABEL).toBe('±4 pp');
    expect(EQUITY_DISCLAIMER).toContain('±4 pp');
    expect(EQUITY_DISCLAIMER).toContain('manos al azar');
  });

  it('la memoización reutiliza la clave y no cambia el valor', () => {
    clearEquityCache();
    const params = { hole: cards('Kd', 'Kc'), board: cards('2s', '7h', '9d'), numOpp: 2, iterations: 200, seed: 99 };
    expect(equityCacheSize()).toBe(0);
    const first = estimateEquityTable(params);
    expect(equityCacheSize()).toBe(1);
    expect(equityCacheKey(params)).toBe(equityCacheKey({ ...params }));
    const second = estimateEquityTable(params);
    expect(second).toBe(first);
    expect(equityCacheSize()).toBe(1);
  });

  it('en el river con la mano máxima la equidad es 1 exacta', () => {
    clearEquityCache();
    const eq = estimateEquityTable({
      hole: cards('Th', '3d'),
      board: cards('Ah', 'Kh', 'Qh', 'Jh', '2c'),
      numOpp: 1,
      iterations: 50,
      seed: 7,
    });
    expect(eq).toBe(1);
  });

  it('AA contra 3 rivales tiene menos equidad que contra 1', () => {
    clearEquityCache();
    const vs1 = estimateEquityTable({ hole: cards('As', 'Ah'), board: [], numOpp: 1, iterations: 400, seed: 555 });
    clearEquityCache();
    const vs3 = estimateEquityTable({ hole: cards('As', 'Ah'), board: [], numOpp: 3, iterations: 400, seed: 555 });
    expect(vs3).toBeLessThan(vs1);
    expect(vs3).toBeGreaterThan(0.4);
  });

  it('numOpp 0 devuelve 1 y una semilla distinta da otro muestreo', () => {
    clearEquityCache();
    expect(estimateEquityTable({ hole: cards('As', 'Ah'), board: [], numOpp: 0, iterations: 400, seed: 1 })).toBe(1);
    const a = estimateEquityTable({ hole: cards('As', 'Ah'), board: [], numOpp: 1, iterations: 400, seed: 1 });
    const b = estimateEquityTable({ hole: cards('As', 'Ah'), board: [], numOpp: 1, iterations: 400, seed: 2 });
    expect(a).not.toBe(b);
  });
});
