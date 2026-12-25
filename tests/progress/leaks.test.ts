import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type {
  ButtonId,
  ButtonOutcome,
  CurriculumFile,
  DecisionRecord,
  Grade,
} from '../../src/domain/types';
import {
  buildLeakDrillPlan,
  computeLeaks,
  deriveErrorCategory,
  type LeakDrillTarget,
} from '../../src/progress/leaks';
import { makeDecisionRecord } from '../storage/fixtures';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 2, 1, 12, 0, 0);

const curriculum = JSON.parse(
  readFileSync(new URL('../../src/content/generated/curriculum.json', import.meta.url), 'utf8'),
) as CurriculumFile;

const CURRICULUM_CONCEPT_IDS = new Set(curriculum.concepts.map((concept) => concept.id));

const SCORE_BY_GRADE: Record<Grade, 0 | 0.85 | 1> = { optimal: 1, acceptable: 0.85, suboptimal: 0 };

function makeOutcomes(grades: Record<ButtonId, Grade>): ButtonOutcome[] {
  const buttons: ButtonId[] = ['fold', 'call', 'bet33', 'bet75', 'raise'];
  return buttons.map((button) => {
    const grade = grades[button];
    return {
      button,
      enabled: true,
      sublabel: `sublabel-${button}`,
      coverage: 'en_arbol' as const,
      grade,
      score: SCORE_BY_GRADE[grade],
      isBest: grade === 'optimal',
    };
  });
}

function riverOverfold(index: number, overrides: Partial<DecisionRecord> = {}): DecisionRecord {
  return makeDecisionRecord({
    id: `of-${String(index).padStart(3, '0')}`,
    mode: 'lesson',
    conceptId: 'c-river-call-exacto',
    spotId: `c-river-call-exacto::v${index % 12}`,
    variantIndex: index % 12,
    street: 'river',
    textureClass: 'seca',
    profile: 'base',
    position: 'BTN',
    chosenButton: 'fold',
    bestButtons: ['call'],
    grade: 'suboptimal',
    score: 0,
    errorCategory: 'overfold',
    leakGroupKey: 'calle:river:overfold',
    isFirstAttempt: true,
    coverage: 'en_arbol',
    timestamp: NOW - 1000 - index,
    ...overrides,
  });
}

function riverOptimal(index: number, overrides: Partial<DecisionRecord> = {}): DecisionRecord {
  return makeDecisionRecord({
    id: `ok-${String(index).padStart(3, '0')}`,
    mode: 'lesson',
    conceptId: 'c-river-call-exacto',
    spotId: `c-river-call-exacto::v${index % 12}`,
    variantIndex: index % 12,
    street: 'river',
    textureClass: 'seca',
    profile: 'base',
    position: 'BTN',
    chosenButton: 'call',
    bestButtons: ['call'],
    grade: 'optimal',
    score: 1,
    errorCategory: null,
    leakGroupKey: 'calle:river:none',
    isFirstAttempt: true,
    coverage: 'en_arbol',
    timestamp: NOW - 1000 - index,
    ...overrides,
  });
}

function turnOverfold(index: number, overrides: Partial<DecisionRecord> = {}): DecisionRecord {
  return makeDecisionRecord({
    id: `tof-${String(index).padStart(3, '0')}`,
    mode: 'drill',
    conceptId: 'c-turn-fold-a-odds',
    spotId: `c-turn-fold-a-odds::v${index % 12}`,
    variantIndex: index % 12,
    street: 'turn',
    textureClass: 'mojada',
    profile: 'nit',
    position: 'CO',
    chosenButton: 'fold',
    bestButtons: ['call'],
    grade: 'suboptimal',
    score: 0,
    errorCategory: 'overfold',
    leakGroupKey: 'calle:turn:overfold',
    isFirstAttempt: true,
    coverage: 'en_arbol',
    timestamp: NOW - 1000 - index,
    ...overrides,
  });
}

describe('leaks — deriveErrorCategory mecánica exacta', () => {
  it('overfold: eligió fold y la mejor acción no es fold', () => {
    const outcomes = makeOutcomes({
      fold: 'suboptimal',
      call: 'optimal',
      bet33: 'suboptimal',
      bet75: 'suboptimal',
      raise: 'suboptimal',
    });
    expect(deriveErrorCategory('fold', ['call'], outcomes)).toBe('overfold');
  });

  it('overcall: eligió call y la mejor acción no es call', () => {
    const outcomes = makeOutcomes({
      fold: 'suboptimal',
      call: 'suboptimal',
      bet33: 'suboptimal',
      bet75: 'suboptimal',
      raise: 'optimal',
    });
    expect(deriveErrorCategory('call', ['raise'], outcomes)).toBe('overcall');
  });

  it('overaggression: eligió bet75/raise y la mejor acción es fold o call', () => {
    const betOutcomes = makeOutcomes({
      fold: 'optimal',
      call: 'suboptimal',
      bet33: 'suboptimal',
      bet75: 'suboptimal',
      raise: 'suboptimal',
    });
    expect(deriveErrorCategory('bet75', ['fold'], betOutcomes)).toBe('overaggression');
    expect(deriveErrorCategory('bet33', ['fold'], betOutcomes)).toBe('overaggression');

    const callOutcomes = makeOutcomes({
      fold: 'suboptimal',
      call: 'optimal',
      bet33: 'suboptimal',
      bet75: 'suboptimal',
      raise: 'suboptimal',
    });
    expect(deriveErrorCategory('raise', ['call'], callOutcomes)).toBe('overaggression');
  });

  it('sizing: dirección apostar correcta pero el otro sizing es optimal', () => {
    const bet75Optimal = makeOutcomes({
      fold: 'suboptimal',
      call: 'suboptimal',
      bet33: 'suboptimal',
      bet75: 'optimal',
      raise: 'suboptimal',
    });
    expect(deriveErrorCategory('bet33', ['bet75'], bet75Optimal)).toBe('sizing');

    const bet33Optimal = makeOutcomes({
      fold: 'suboptimal',
      call: 'suboptimal',
      bet33: 'optimal',
      bet75: 'suboptimal',
      raise: 'suboptimal',
    });
    expect(deriveErrorCategory('bet75', ['bet33'], bet33Optimal)).toBe('sizing');
  });

  it('null en aciertos: optimal, acceptable o elegido dentro de bestButtons', () => {
    const optimal = makeOutcomes({
      fold: 'suboptimal',
      call: 'optimal',
      bet33: 'suboptimal',
      bet75: 'suboptimal',
      raise: 'suboptimal',
    });
    expect(deriveErrorCategory('call', ['call'], optimal)).toBeNull();

    const acceptable = makeOutcomes({
      fold: 'suboptimal',
      call: 'acceptable',
      bet33: 'suboptimal',
      bet75: 'suboptimal',
      raise: 'optimal',
    });
    expect(deriveErrorCategory('call', ['raise'], acceptable)).toBeNull();
    expect(deriveErrorCategory('raise', ['raise'], acceptable)).toBeNull();
    expect(deriveErrorCategory('fold', ['fold'], acceptable)).toBeNull();
  });

  it('bet33 cuando la mejor acción es raise no cae en overaggression ni sizing (null)', () => {
    const outcomes = makeOutcomes({
      fold: 'suboptimal',
      call: 'suboptimal',
      bet33: 'suboptimal',
      bet75: 'suboptimal',
      raise: 'optimal',
    });
    expect(deriveErrorCategory('bet33', ['raise'], outcomes)).toBeNull();
  });

  it('sin bestButtons explícitos usa isBest de los outcomes', () => {
    const outcomes = makeOutcomes({
      fold: 'suboptimal',
      call: 'optimal',
      bet33: 'suboptimal',
      bet75: 'suboptimal',
      raise: 'suboptimal',
    });
    expect(deriveErrorCategory('fold', [], outcomes)).toBe('overfold');
    expect(deriveErrorCategory('call', [], outcomes)).toBeNull();
  });
});

describe('leaks — computeLeaks ventana, umbrales y orden', () => {
  it('8 errores fold siendo mejor call en river/textura seca/perfil base → grupo overfold activo', () => {
    const records = Array.from({ length: 8 }, (_, i) => riverOverfold(i));
    const result = computeLeaks(records, NOW, curriculum);
    expect(result.leaks.length).toBeLessThanOrEqual(3);
    expect(result.leaks.length).toBeGreaterThanOrEqual(2);
    const overfold = result.leaks.find((leak) => leak.errorCategory === 'overfold');
    expect(overfold).toBeDefined();
    expect(result.leaks.map((leak) => leak.leakGroupKey)).toContain('calle:river:overfold');
    for (const leak of result.leaks) {
      expect(leak.status).toBe('activa');
      expect(leak.n).toBe(8);
      expect(leak.suboptimal).toBe(8);
      expect(leak.tasaError).toBe(1);
    }
  });

  it('un grupo con n=2 (2 errores) NO produce fuga activa ni observación', () => {
    const records = [riverOverfold(0), riverOverfold(1)];
    const result = computeLeaks(records, NOW, curriculum);
    expect(result.leaks).toEqual([]);
    expect(result.groups).toEqual([]);
  });

  it('n>=6 pero tasaError < 0.35 no es activa (queda en observación si n>=3)', () => {
    const records = [
      ...Array.from({ length: 3 }, (_, i) => riverOverfold(i)),
      ...Array.from({ length: 7 }, (_, i) => riverOptimal(10 + i)),
    ];
    const result = computeLeaks(records, NOW, curriculum);
    expect(result.groups.every((group) => group.status === 'en_observacion')).toBe(true);
    expect(result.groups.every((group) => group.n === 10 && group.suboptimal === 3)).toBe(true);
    expect(result.leaks.length).toBe(2);
    expect(result.leaks.every((leak) => leak.status === 'en_observacion')).toBe(true);
    expect(result.leaks.every((leak) => leak.tasaError < 0.35)).toBe(true);
  });

  it('n=6 con 3 suboptimal (tasaError 0.5) sí es activa', () => {
    const records = [
      ...Array.from({ length: 3 }, (_, i) => riverOverfold(i)),
      ...Array.from({ length: 3 }, (_, i) => riverOptimal(10 + i)),
    ];
    const result = computeLeaks(records, NOW, curriculum);
    expect(result.leaks.length).toBe(3);
    expect(result.leaks.every((leak) => leak.status === 'activa' && leak.n === 6)).toBe(true);
  });

  it('con 1 sola activa completa hasta 2 con la mejor «en observación» (orden tasaError desc, desempate clave)', () => {
    const records = Array.from({ length: 8 }, (_, i) =>
      riverOverfold(i, {
        textureClass: i < 4 ? 'seca' : 'mojada',
        profile: i < 4 ? 'base' : 'nit',
        position: i < 4 ? 'BTN' : 'CO',
      }),
    );
    const result = computeLeaks(records, NOW, curriculum);
    expect(result.leaks).toHaveLength(2);
    expect(result.leaks[0]).toMatchObject({
      leakGroupKey: 'calle:river:overfold',
      status: 'activa',
      n: 8,
    });
    expect(result.leaks[1]).toMatchObject({
      leakGroupKey: 'perfil:base:overfold',
      status: 'en_observacion',
      n: 4,
    });
    expect(result.groups.filter((group) => group.status === 'activa')).toHaveLength(1);
  });

  it('ordena activas por tasaError*sqrt(n) desc con desempate lexicográfico y tope 3', () => {
    const records = [
      ...Array.from({ length: 8 }, (_, i) => riverOverfold(i)),
      ...Array.from({ length: 2 }, (_, i) => riverOptimal(50 + i)),
      ...Array.from({ length: 6 }, (_, i) => turnOverfold(i)),
    ];
    const result = computeLeaks(records, NOW, curriculum);
    expect(result.groups).toHaveLength(8);
    expect(result.groups.slice(0, 4).map((group) => group.leakGroupKey)).toEqual([
      'calle:river:overfold',
      'perfil:base:overfold',
      'posicion:BTN:overfold',
      'textura:seca:overfold',
    ]);
    expect(result.groups.slice(4).map((group) => group.leakGroupKey)).toEqual([
      'calle:turn:overfold',
      'perfil:nit:overfold',
      'posicion:CO:overfold',
      'textura:mojada:overfold',
    ]);
    expect(result.groups[0].score).toBeCloseTo(0.8 * Math.sqrt(10), 10);
    expect(result.groups[4].score).toBeCloseTo(1 * Math.sqrt(6), 10);
    expect(result.leaks).toHaveLength(3);
    expect(result.leaks.map((leak) => leak.leakGroupKey)).toEqual([
      'calle:river:overfold',
      'perfil:base:overfold',
      'posicion:BTN:overfold',
    ]);
  });

  it('ventana de 30 días: excluye > 30 días, incluye el borde exacto y excluye timestamps futuros', () => {
    const oldRecords = Array.from({ length: 8 }, (_, i) =>
      riverOverfold(i, { timestamp: NOW - 30 * DAY - 1 - i }),
    );
    expect(computeLeaks(oldRecords, NOW, curriculum).leaks).toEqual([]);

    const boundaryRecords = Array.from({ length: 8 }, (_, i) =>
      riverOverfold(i, { timestamp: NOW - 30 * DAY }),
    );
    expect(computeLeaks(boundaryRecords, NOW, curriculum).leaks.length).toBeGreaterThanOrEqual(2);

    const futureRecords = Array.from({ length: 8 }, (_, i) =>
      riverOverfold(i, { timestamp: NOW + 1 + i }),
    );
    expect(computeLeaks(futureRecords, NOW, curriculum).leaks).toEqual([]);
  });

  it('solo cuenta decisiones isFirstAttempt=true y coverage en_arbol', () => {
    const repeats = Array.from({ length: 8 }, (_, i) =>
      riverOverfold(i, { isFirstAttempt: false }),
    );
    expect(computeLeaks(repeats, NOW, curriculum).leaks).toEqual([]);

    const offTree = Array.from({ length: 8 }, (_, i) =>
      riverOverfold(i, { coverage: 'fuera_de_arbol' }),
    );
    expect(computeLeaks(offTree, NOW, curriculum).leaks).toEqual([]);
  });

  it('sin datos suficientes devuelve estado vacío honesto (nunca fugas inventadas)', () => {
    expect(computeLeaks([], NOW, curriculum)).toEqual({ leaks: [], groups: [] });
    // 2 decisiones → n=2 < 3: ni activa ni observación
    expect(computeLeaks([riverOverfold(0), riverOverfold(1)], NOW, curriculum).leaks).toEqual([]);
    // 3 decisiones sin ningún error → sin categoría de error que reportar
    expect(
      computeLeaks([riverOptimal(0), riverOptimal(1), riverOptimal(2)], NOW, curriculum).leaks,
    ).toEqual([]);
  });
});

describe('leaks — buildLeakDrillPlan (6 decisiones)', () => {
  const riverLeak: LeakDrillTarget = {
    dimension: 'calle',
    value: 'river',
    errorCategory: 'overfold',
  };

  it('drill de leak calle:river:overfold → 6 spots distintos, todos river y con conceptId del currículo', () => {
    const drill = buildLeakDrillPlan(riverLeak, curriculum, [], 42);
    expect(drill).toHaveLength(6);
    expect(new Set(drill.map((spot) => spot.id)).size).toBe(6);
    for (const spot of drill) {
      expect(spot.street).toBe('river');
      expect(CURRICULUM_CONCEPT_IDS.has(spot.conceptId)).toBe(true);
    }
  });

  it('drill es determinista con la misma semilla y rota el orden con semillas distintas', () => {
    const a = buildLeakDrillPlan(riverLeak, curriculum, [], 7).map((spot) => spot.id);
    const b = buildLeakDrillPlan(riverLeak, curriculum, [], 7).map((spot) => spot.id);
    const c = buildLeakDrillPlan(riverLeak, curriculum, [], 8).map((spot) => spot.id);
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual([...c].sort());
    expect(a).not.toEqual(c);
  });

  it('excluye recentSpotIds y completa con spots del mismo errorCategory (fallback documentado)', () => {
    const strictIds = buildLeakDrillPlan(riverLeak, curriculum, [], 1).map((spot) => spot.id);
    const recent = strictIds.slice(0, 3);
    const drill = buildLeakDrillPlan(riverLeak, curriculum, recent, 5);
    expect(drill).toHaveLength(6);
    expect(new Set(drill.map((spot) => spot.id)).size).toBe(6);
    for (const spot of drill) {
      expect(recent).not.toContain(spot.id);
      expect(CURRICULUM_CONCEPT_IDS.has(spot.conceptId)).toBe(true);
    }
    // solo existen 6 spots river capaces de overfold: el resto viene del fallback por errorCategory
    expect(drill.some((spot) => spot.street !== 'river')).toBe(true);
  });

  it('drill para leak de perfil nit/overcall devuelve 6 spots que admiten perfil nit', () => {
    const drill = buildLeakDrillPlan(
      { dimension: 'perfil', value: 'nit', errorCategory: 'overcall' },
      curriculum,
      [],
      3,
    );
    expect(drill).toHaveLength(6);
    expect(new Set(drill.map((spot) => spot.id)).size).toBe(6);
    for (const spot of drill) {
      expect(spot.allowedProfiles).toContain('nit');
      expect(CURRICULUM_CONCEPT_IDS.has(spot.conceptId)).toBe(true);
    }
  });

  it('si el filtro estricto no alcanza, el fallback por errorCategory garantiza 6 spots (nunca <5 ni 0)', () => {
    const drill = buildLeakDrillPlan(
      { dimension: 'calle', value: 'river', errorCategory: 'sizing' },
      curriculum,
      [],
      11,
    );
    expect(drill).toHaveLength(6);
    expect(new Set(drill.map((spot) => spot.id)).size).toBe(6);
    for (const spot of drill) {
      expect(CURRICULUM_CONCEPT_IDS.has(spot.conceptId)).toBe(true);
    }
  });

  it('drill integrado: leak derivado de computeLeaks produce 6 spots válidos', () => {
    const records = Array.from({ length: 8 }, (_, i) => riverOverfold(i));
    const leak = computeLeaks(records, NOW, curriculum).leaks.find(
      (group) => group.leakGroupKey === 'calle:river:overfold',
    );
    expect(leak).toBeDefined();
    const drill = buildLeakDrillPlan(leak as LeakDrillTarget, curriculum, [], 99);
    expect(drill).toHaveLength(6);
    for (const spot of drill) {
      expect(CURRICULUM_CONCEPT_IDS.has(spot.conceptId)).toBe(true);
    }
  });
});
