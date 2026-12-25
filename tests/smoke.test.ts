import { describe, it, expect } from 'vitest';
import runtimeMode from '../src/config/runtimeMode.json';
import rfi from '../src/content/generated/rfi-charts.json';

describe('scaffold smoke', () => {
  it('runtimeMode arranca en precomputed con presupuesto 200 ms', () => {
    expect(runtimeMode.equityMode).toBe('precomputed');
    expect(runtimeMode.maxSimulations).toBe(10000);
    expect(runtimeMode.spotBudgetMs).toBe(200);
  });

  it('rfi-charts generado no contiene posición BB y tiene las 5 posiciones permitidas', () => {
    expect('BB' in rfi.positions).toBe(false);
    expect(Object.keys(rfi.positions).sort()).toEqual(['BTN', 'CO', 'HJ', 'SB', 'UTG']);
    for (const pos of ['UTG', 'HJ', 'CO', 'BTN', 'SB'] as const) {
      expect(rfi.positions[pos].length).toBeGreaterThan(0);
    }
  });
});
