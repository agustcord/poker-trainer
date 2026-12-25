import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { initEquityEngine } from '../../src/engine/index';
import { buildCurriculum, canonicalJson } from '../../src/content/curriculum/generator';
import type { RfiChartsFile } from '../../src/content/curriculum/preflopRules';

const rfiCharts = JSON.parse(
  readFileSync(new URL('../../src/content/generated/rfi-charts.json', import.meta.url), 'utf8'),
) as RfiChartsFile;
const diskJson = readFileSync(new URL('../../src/content/generated/curriculum.json', import.meta.url), 'utf8');

describe('content/generator — determinismo byte a byte', () => {
  beforeAll(async () => {
    await initEquityEngine();
  });

  it('dos corridas del generador en memoria producen el mismo JSON byte a byte y coinciden con disco', () => {
    const first = canonicalJson(buildCurriculum(rfiCharts));
    const second = canonicalJson(buildCurriculum(rfiCharts));
    expect(second).toBe(first);
    expect(first).toBe(diskJson);
    expect(first.includes('GTO')).toBe(false);
    expect(first.endsWith('\n')).toBe(true);
  }, 180000);
});
