import { describe, it, expect } from 'vitest';
import { auditRfiCharts, isValidRfiPattern, computeBugBBDetected } from '../scripts/audit-rfi';

const VALID_SHA = 'a'.repeat(40);

function validPayload() {
  return {
    source: 'lo2cin4/preflop-opening-ranges',
    license: 'MIT',
    commitSha: VALID_SHA,
    bugBBDetected: true,
    excludedPositions: ['BB'],
    assumptions: 'test',
    positions: {
      UTG: ['55+', 'AKs'],
      HJ: ['55+', 'AKo'],
      CO: ['44', 'A2s+'],
      BTN: ['22', 'KQo'],
      SB: ['AA', 'KQs'],
    },
  };
}

describe('auditRfiCharts — función pura de auditoría', () => {
  it('acepta el control positivo válido con las 5 posiciones exactas y sin BB', () => {
    const res = auditRfiCharts(validPayload(), VALID_SHA);
    expect(res).toEqual({ ok: true, errors: [] });
  });

  it('mutación negativa: rechaza si se incluye la clave BB en positions', () => {
    const bad = validPayload();
    (bad.positions as Record<string, unknown>).BB = ['AA'];
    const res = auditRfiCharts(bad, VALID_SHA);
    expect(res.ok).toBe(false);
    expect(res.errors.join(' ')).toMatch(/BB/);
  });

  it('mutación negativa: rechaza incluso si BB viniera con bugBBDetected=false', () => {
    const bad = validPayload();
    bad.bugBBDetected = false;
    (bad.positions as Record<string, unknown>).BB = ['22'];
    expect(auditRfiCharts(bad, VALID_SHA).ok).toBe(false);
  });

  it('mutación negativa: rechaza array vacío en una posición', () => {
    const bad = validPayload();
    bad.positions.SB = [];
    const res = auditRfiCharts(bad, VALID_SHA);
    expect(res.ok).toBe(false);
    expect(res.errors.join(' ')).toMatch(/SB/);
  });

  it('mutación negativa: rechaza falta de posición obligatoria (UTG)', () => {
    const bad = validPayload();
    delete (bad.positions as Record<string, unknown>).UTG;
    expect(auditRfiCharts(bad, VALID_SHA).ok).toBe(false);
  });

  it('mutación negativa: rechaza patrón inválido', () => {
    const bad = validPayload();
    bad.positions.HJ = ['ZZ+', 'KAo'];
    expect(auditRfiCharts(bad, VALID_SHA).ok).toBe(false);
  });

  it('mutación negativa: rechaza commitSha inválido o distinto de PROVENANCE', () => {
    const bad = validPayload();
    bad.commitSha = '1234';
    expect(auditRfiCharts(bad).ok).toBe(false);
    expect(auditRfiCharts(validPayload(), 'b'.repeat(40)).ok).toBe(false);
  });

  it('valida patrones canónicos y detecta SB==BB en fuente cruda', () => {
    expect(isValidRfiPattern('55+')).toBe(true);
    expect(isValidRfiPattern('A2s+')).toBe(true);
    expect(isValidRfiPattern('KQo')).toBe(true);
    expect(isValidRfiPattern('AAs')).toBe(false);
    expect(isValidRfiPattern('')).toBe(false);
    expect(computeBugBBDetected({ SB: ['AA', '55+'], BB: ['55+', 'AA'] })).toBe(true);
    expect(computeBugBBDetected({ SB: ['AA'], BB: ['22'] })).toBe(false);
  });
});
