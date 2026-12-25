import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  L1_OPEN_BY_POSITION,
  L1_PREMIUM,
  L3_SETS,
  RFI_POSITIONS,
  expandHandClassSet,
  resolveChartClasses,
  type RfiChartsFile,
} from '../../src/content/curriculum/preflopRules';
import { ALL_HAND_CLASSES } from '../../src/engine/cards';

const rfiCharts = JSON.parse(
  readFileSync(new URL('../../src/content/generated/rfi-charts.json', import.meta.url), 'utf8'),
) as RfiChartsFile;

describe('content/preflopRules — expansión determinista de clases', () => {
  it("expandHandClassSet('55+') produce exactamente 10 clases de par (55..AA)", () => {
    const classes = expandHandClassSet('55+');
    expect(classes).toHaveLength(10);
    expect(classes).toEqual(['AA', 'KK', 'QQ', 'JJ', 'TT', '99', '88', '77', '66', '55']);
    expect(classes.every((c) => c.length === 2 && c[0] === c[1])).toBe(true);
  });

  it("expandHandClassSet('A2s+') produce exactamente 12 clases suited (A2s..AKs)", () => {
    const classes = expandHandClassSet('A2s+');
    expect(classes).toHaveLength(12);
    expect(classes).toEqual([
      'AKs',
      'AQs',
      'AJs',
      'ATs',
      'A9s',
      'A8s',
      'A7s',
      'A6s',
      'A5s',
      'A4s',
      'A3s',
      'A2s',
    ]);
  });

  it('rangos con guion y clases simples expanden en orden determinista de las 169 clases', () => {
    expect(expandHandClassSet('AA-TT')).toHaveLength(5);
    expect(expandHandClassSet('22+')).toHaveLength(13);
    expect(expandHandClassSet('AKo')).toEqual(['AKo']);
    const all = expandHandClassSet('22+,A2s+,K2s+,Q2s+,J2s+,T2s+,92s+,82s+,72s+,62s+,52s+,42s+,32s,A2o+,K2o+,Q2o+,J2o+,T2o+,92o+,82o+,72o+,62o+,52o+,42o+,32o');
    expect(all).toHaveLength(169);
    expect(new Set(all).size).toBe(169);
  });

  it('los sets curados de L1 y L3 son subconjuntos válidos de las 169 clases', () => {
    const all = new Set(ALL_HAND_CLASSES);
    for (const [pos, notation] of Object.entries(L1_OPEN_BY_POSITION)) {
      const classes = expandHandClassSet(notation);
      expect(classes.length, pos).toBeGreaterThan(10);
      for (const cls of classes) expect(all.has(cls), `${pos}:${cls}`).toBe(true);
    }
    const premium = expandHandClassSet(L1_PREMIUM);
    expect(premium).toContain('AA');
    expect(premium).toContain('AKs');
    for (const [id, notation] of Object.entries(L3_SETS)) {
      const classes = expandHandClassSet(notation);
      expect(classes.length, id).toBeGreaterThan(0);
      for (const cls of classes) expect(all.has(cls), `${id}:${cls}`).toBe(true);
    }
  });
});

describe('content/preflopRules — charts RFI auditados sin BB', () => {
  it('RFI_POSITIONS nunca incluye BB y rfi-charts.json no tiene BB', () => {
    expect(RFI_POSITIONS).not.toContain('BB');
    expect('BB' in rfiCharts.positions).toBe(false);
    expect(rfiCharts.bugBBDetected).toBe(true);
  });

  it('resolveChartClasses lee los 5 charts RFI del JSON', () => {
    for (const pos of RFI_POSITIONS) {
      const classes = resolveChartClasses(`RFI_${pos}`, rfiCharts);
      expect(classes.length, pos).toBeGreaterThan(20);
      expect(classes, pos).toContain('AA');
    }
    expect(resolveChartClasses('RFI_UTG', rfiCharts)).toContain('55');
    expect(resolveChartClasses('RFI_UTG', rfiCharts)).not.toContain('72o');
    expect(resolveChartClasses('RFI_SB', rfiCharts)).toContain('T9o');
  });

  it('resolveChartClasses rechaza BB como chart RFI (aunque se inyecte la clave)', () => {
    expect(() => resolveChartClasses('RFI_BB', rfiCharts)).toThrow(/BB/);
    const corrupted: RfiChartsFile = {
      ...rfiCharts,
      positions: { ...rfiCharts.positions, BB: ['AA'] },
    };
    expect(() => resolveChartClasses('RFI_UTG', corrupted)).toThrow(/BB/);
    expect(() => resolveChartClasses('L1_OPEN_BB', rfiCharts)).toThrow(/BB/);
  });

  it('resolveChartClasses resuelve sets L1 y L3 y falla con ids desconocidos', () => {
    expect(resolveChartClasses('L1_OPEN_BTN', rfiCharts)).toContain('A5s');
    expect(resolveChartClasses('L1_OPEN_BTN', rfiCharts)).not.toContain('72o');
    expect(resolveChartClasses('THREEBET_VALUE_BLUFF', rfiCharts)).toContain('A5s');
    expect(resolveChartClasses('VS_3BET_CALL', rfiCharts)).toContain('QQ');
    expect(() => resolveChartClasses('INEXISTENTE', rfiCharts)).toThrow(/desconocido/);
  });
});
