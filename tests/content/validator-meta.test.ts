import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCurriculum } from '../../src/domain/schema';
import type { CurriculumFile, Spot } from '../../src/domain/types';
import { validateCurriculum } from '../../scripts/validate-content';
import type { RfiChartsFile } from '../../src/content/curriculum/preflopRules';

const rawCurriculum = JSON.parse(
  readFileSync(new URL('../../src/content/generated/curriculum.json', import.meta.url), 'utf8'),
) as unknown;
const rawRfi = JSON.parse(
  readFileSync(new URL('../../src/content/generated/rfi-charts.json', import.meta.url), 'utf8'),
) as RfiChartsFile;

function freshCurriculum(): CurriculumFile {
  return parseCurriculum(JSON.parse(JSON.stringify(rawCurriculum)));
}

function freshRfi(): RfiChartsFile {
  return JSON.parse(JSON.stringify(rawRfi)) as RfiChartsFile;
}

function findSpot(curriculum: CurriculumFile, id: string): Spot {
  const spot = curriculum.spots.find((s) => s.id === id);
  if (!spot) throw new Error(`spot de prueba no encontrado: ${id}`);
  return spot;
}

// Meta-tests en rojo controlado: demuestran que el validador puede fallar (no solo decir OK).
// Se usa verifyEquity:false porque las corrupciones probadas se detectan con la recomputación de
// reglas y los invariantes de rango (el test principal de curriculum.test.ts valida equity completa).
const FAST = { verifyEquity: false };

describe('validateCurriculum — rechaza corrupciones (rojo controlado)', () => {
  it('rechaza un spot con grade alterado (optimal ↔ suboptimal)', () => {
    const curriculumA = freshCurriculum();
    const spotA = curriculumA.spots.find((s) =>
      s.buttonOutcomes.some((o) => o.enabled && o.coverage === 'en_arbol' && o.grade === 'optimal'),
    );
    expect(spotA).toBeDefined();
    const optimal = spotA?.buttonOutcomes.find((o) => o.enabled && o.grade === 'optimal');
    expect(optimal).toBeDefined();
    if (optimal) {
      optimal.grade = 'suboptimal';
      optimal.score = 0;
      optimal.isBest = false;
    }
    const resultA = validateCurriculum(curriculumA, freshRfi(), FAST);
    expect(resultA.ok).toBe(false);
    expect(resultA.errors.some((e) => e.includes(spotA?.id ?? '') && e.includes('buttonOutcomes no coinciden'))).toBe(true);

    const curriculumB = freshCurriculum();
    const spotB = curriculumB.spots.find((s) =>
      s.buttonOutcomes.some((o) => o.enabled && o.coverage === 'en_arbol' && o.grade === 'suboptimal'),
    );
    expect(spotB).toBeDefined();
    const suboptimal = spotB?.buttonOutcomes.find((o) => o.enabled && o.grade === 'suboptimal');
    expect(suboptimal).toBeDefined();
    if (suboptimal) {
      suboptimal.grade = 'optimal';
      suboptimal.score = 1;
      suboptimal.isBest = true;
    }
    const resultB = validateCurriculum(curriculumB, freshRfi(), FAST);
    expect(resultB.ok).toBe(false);
    expect(resultB.errors.some((e) => e.includes(spotB?.id ?? '') && e.includes('buttonOutcomes no coinciden'))).toBe(true);
  });

  it('rechaza un rango con combo bloqueado con peso > 0 (sin combos vivos)', () => {
    const curriculum = freshCurriculum();
    const spot = findSpot(curriculum, 'c-pot-odds-call-claro::v0');
    spot.heroHand = ['As', 'Kd'];
    spot.villainRange = 'AsKd:1';
    const result = validateCurriculum(curriculum, freshRfi(), FAST);
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((e) => e.includes(spot.id) && (e.includes('bloqueado') || e.includes('sin combos vivos'))),
    ).toBe(true);
  });

  it('rechaza un rango con combo explícito bloqueado aunque tenga otros combos vivos', () => {
    const curriculum = freshCurriculum();
    const spot = findSpot(curriculum, 'c-pot-odds-call-claro::v0');
    spot.heroHand = ['As', 'Kd'];
    spot.villainRange = 'AA,AsKd:1';
    const result = validateCurriculum(curriculum, freshRfi(), FAST);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes(spot.id) && e.includes('combo explícito bloqueado con peso > 0'))).toBe(true);
  });

  it('rechaza BB en rfi-charts.json y también un chartSetId RFI_BB', () => {
    const rfiWithBB = freshRfi();
    rfiWithBB.positions.BB = ['AA'];
    const resultRfi = validateCurriculum(freshCurriculum(), rfiWithBB, FAST);
    expect(resultRfi.ok).toBe(false);
    expect(resultRfi.errors.some((e) => e.includes('rfi-charts') && e.includes('BB'))).toBe(true);

    const curriculum = freshCurriculum();
    const spot = findSpot(curriculum, 'c-rfi-utg-hj::v0');
    spot.ruleParams.chartSetId = 'RFI_BB';
    const resultChart = validateCurriculum(curriculum, freshRfi(), FAST);
    expect(resultChart.ok).toBe(false);
    expect(resultChart.errors.some((e) => e.includes(spot.id) && e.includes('chartSetId inválido') && e.includes('BB'))).toBe(true);
  });

  it('rechaza bluff recomendado sin foldEquityAssumption', () => {
    const curriculum = freshCurriculum();
    const spot = findSpot(curriculum, 'c-cbet-bluff-seco::v0');
    expect(spot.ruleId).toBe('R_BLUFF_FE');
    expect(spot.foldEquityAssumption).toBeDefined();
    delete spot.foldEquityAssumption;
    const result = validateCurriculum(curriculum, freshRfi(), FAST);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes(spot.id) && e.includes('foldEquityAssumption'))).toBe(true);
  });

  it('rechaza foldEquityAssumption con minFoldPct menor al breakeven', () => {
    const curriculum = freshCurriculum();
    const spot = findSpot(curriculum, 'c-cbet-bluff-seco::v0');
    expect(spot.foldEquityAssumption).toBeDefined();
    if (spot.foldEquityAssumption) spot.foldEquityAssumption.minFoldPct = 0.1;
    const result = validateCurriculum(curriculum, freshRfi(), FAST);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes(spot.id) && e.includes('minFoldPct'))).toBe(true);
  });
});
