import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CurriculumFile, DecisionRecord, Grade } from '../../src/domain/types';
import {
  computeSkillByProfile,
  computeSkillByTheme,
  computeWindowedSkill,
  type CurriculumSkillIndex,
} from '../../src/progress/skill';
import { BASE_TIMESTAMP, makeDecisionRecord } from '../storage/fixtures';

const SCORE_BY_GRADE: Record<Grade, 0 | 0.85 | 1> = { optimal: 1, acceptable: 0.85, suboptimal: 0 };

function recordWithGrade(
  index: number,
  grade: Grade,
  overrides: Partial<DecisionRecord> = {},
): DecisionRecord {
  return makeDecisionRecord({
    id: `r-${String(index).padStart(3, '0')}`,
    grade,
    score: SCORE_BY_GRADE[grade],
    timestamp: BASE_TIMESTAMP + index * 1000,
    ...overrides,
  });
}

const MINI_CURRICULUM: CurriculumSkillIndex = {
  concepts: [
    { id: 'c-pre', themeGroup: 'preflop' },
    { id: 'c-spr', themeGroup: 'spr' },
    { id: 'c-po', themeGroup: 'pot_odds_outs' },
    { id: 'c-cbet', themeGroup: 'cbet_texturas' },
    { id: 'c-turn', themeGroup: 'turn_river' },
  ],
};

const REAL_CURRICULUM = JSON.parse(
  readFileSync(new URL('../../src/content/generated/curriculum.json', import.meta.url), 'utf8'),
) as CurriculumFile;

describe('skill — ventana móvil ponderada W=20 (§1.4)', () => {
  it('fixture [1,1,1,0,0] con difficulty 1 → skill 60, n 5, insufficient false', () => {
    const records = ['optimal', 'optimal', 'optimal', 'suboptimal', 'suboptimal'].map((grade, i) =>
      recordWithGrade(i, grade as Grade, { difficulty: 1 }),
    );
    expect(computeWindowedSkill(records)).toEqual({ n: 5, skill: 60, insufficient: false });
  });

  it('con 4 registros válidos → insufficient true y skill null', () => {
    const records = Array.from({ length: 4 }, (_, i) => recordWithGrade(i, 'optimal'));
    expect(computeWindowedSkill(records)).toEqual({ n: 4, skill: null, insufficient: true });
  });

  it('sin registros → n 0, skill null, insufficient true', () => {
    expect(computeWindowedSkill([])).toEqual({ n: 0, skill: null, insufficient: true });
  });

  it('registros isFirstAttempt:false no alteran el resultado', () => {
    const base = ['optimal', 'optimal', 'optimal', 'suboptimal', 'suboptimal'].map((grade, i) =>
      recordWithGrade(i, grade as Grade),
    );
    const conRepes = [
      ...base,
      recordWithGrade(10, 'suboptimal', { isFirstAttempt: false }),
      recordWithGrade(11, 'suboptimal', { isFirstAttempt: false }),
    ];
    expect(computeWindowedSkill(conRepes)).toEqual({ n: 5, skill: 60, insufficient: false });
  });

  it('registros off_tree (coverage fuera_de_arbol) no alteran el resultado', () => {
    const base = ['optimal', 'optimal', 'optimal', 'suboptimal', 'suboptimal'].map((grade, i) =>
      recordWithGrade(i, grade as Grade),
    );
    const conOffTree = [
      ...base,
      recordWithGrade(10, 'suboptimal', { coverage: 'fuera_de_arbol' }),
      recordWithGrade(11, 'optimal', { coverage: 'fuera_de_arbol' }),
    ];
    expect(computeWindowedSkill(conOffTree)).toEqual({ n: 5, skill: 60, insufficient: false });
  });

  it('modos lesson_review y srs no entran a la ventana', () => {
    const base = ['optimal', 'optimal', 'optimal', 'suboptimal', 'suboptimal'].map((grade, i) =>
      recordWithGrade(i, grade as Grade),
    );
    const conOtrosModos = [
      ...base,
      recordWithGrade(10, 'suboptimal', { mode: 'lesson_review' }),
      recordWithGrade(11, 'suboptimal', { mode: 'srs' }),
      recordWithGrade(12, 'optimal', { mode: 'drill' }),
    ];
    // el drill (modo válido) sí entra: 4 optimal + 2 suboptimal con difficulty 1 → round(100*4/6) = 67
    expect(computeWindowedSkill(conOtrosModos)).toEqual({ n: 6, skill: 67, insufficient: false });
  });

  it('acceptable vale 0.85 (5 aceptables con difficulty 2 → 85)', () => {
    const records = Array.from({ length: 5 }, (_, i) =>
      recordWithGrade(i, 'acceptable', { difficulty: 2 }),
    );
    expect(computeWindowedSkill(records)).toEqual({ n: 5, skill: 85, insufficient: false });
  });

  it('pondera por difficulty: [3,1,1,1,1] con [optimal, suboptimal x4] → round(100*3/7) = 43', () => {
    const records = [
      recordWithGrade(0, 'optimal', { difficulty: 3 }),
      recordWithGrade(1, 'suboptimal', { difficulty: 1 }),
      recordWithGrade(2, 'suboptimal', { difficulty: 1 }),
      recordWithGrade(3, 'suboptimal', { difficulty: 1 }),
      recordWithGrade(4, 'suboptimal', { difficulty: 1 }),
    ];
    expect(computeWindowedSkill(records).skill).toBe(43);
  });

  it('ventana W=20: 10 optimal difficulty 3 + 10 suboptimal difficulty 1 → 100*30/40 = 75', () => {
    const records = [
      ...Array.from({ length: 10 }, (_, i) => recordWithGrade(i, 'optimal', { difficulty: 3 })),
      ...Array.from({ length: 10 }, (_, i) => recordWithGrade(10 + i, 'suboptimal', { difficulty: 1 })),
    ];
    expect(computeWindowedSkill(records)).toEqual({ n: 20, skill: 75, insufficient: false });
  });

  it('la decisión 21 más vieja queda fuera de la ventana', () => {
    const oldest = recordWithGrade(0, 'optimal', { difficulty: 3 });
    const latest20 = Array.from({ length: 20 }, (_, i) =>
      recordWithGrade(1 + i, 'suboptimal', { difficulty: 1 }),
    );
    expect(computeWindowedSkill([oldest, ...latest20])).toEqual({
      n: 20,
      skill: 0,
      insufficient: false,
    });
  });

  it('ordena por timestamp asc (desempate id) sin importar el orden de entrada', () => {
    const records = ['optimal', 'optimal', 'optimal', 'suboptimal', 'suboptimal'].map((grade, i) =>
      recordWithGrade(i, grade as Grade),
    );
    expect(computeWindowedSkill([...records].reverse())).toEqual({
      n: 5,
      skill: 60,
      insufficient: false,
    });

    const sameTimestamp = Array.from({ length: 21 }, (_, i) =>
      makeDecisionRecord({
        id: `t-${String(i).padStart(2, '0')}`,
        grade: i === 0 ? 'optimal' : 'suboptimal',
        score: i === 0 ? 1 : 0,
        difficulty: i === 0 ? 3 : 1,
        timestamp: BASE_TIMESTAMP,
      }),
    );
    // Desempate por id: 't-00' es el primero y queda fuera de las últimas 20
    expect(computeWindowedSkill(sameTimestamp)).toEqual({ n: 20, skill: 0, insufficient: false });
  });
});

describe('skill — agrupación por tema y por perfil', () => {
  it('computeSkillByTheme agrupa por themeGroup del currículo e ignora conceptos desconocidos', () => {
    const records = [
      ...Array.from({ length: 5 }, (_, i) =>
        recordWithGrade(i, 'optimal', { conceptId: 'c-pre' }),
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        recordWithGrade(10 + i, 'suboptimal', { conceptId: 'c-spr', mode: 'drill' }),
      ),
      recordWithGrade(30, 'suboptimal', { conceptId: 'c-desconocido' }),
    ];
    const byTheme = computeSkillByTheme(records, MINI_CURRICULUM);
    expect(byTheme.preflop).toEqual({ n: 5, skill: 100, insufficient: false });
    expect(byTheme.spr).toEqual({ n: 5, skill: 0, insufficient: false });
    expect(byTheme.pot_odds_outs).toEqual({ n: 0, skill: null, insufficient: true });
    expect(byTheme.cbet_texturas).toEqual({ n: 0, skill: null, insufficient: true });
    expect(byTheme.turn_river).toEqual({ n: 0, skill: null, insufficient: true });
  });

  it('computeSkillByTheme funciona con el currículo real (c-manos-premium → preflop, c-spr-bajo-valor → spr)', () => {
    const records = [
      ...Array.from({ length: 5 }, (_, i) =>
        recordWithGrade(i, 'optimal', { conceptId: 'c-manos-premium' }),
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        recordWithGrade(10 + i, 'suboptimal', { conceptId: 'c-spr-bajo-valor' }),
      ),
    ];
    const byTheme = computeSkillByTheme(records, REAL_CURRICULUM);
    expect(byTheme.preflop.skill).toBe(100);
    expect(byTheme.spr.skill).toBe(0);
  });

  it('computeSkillByProfile separa base/nit con ventana propia: 10 aciertos base y 10 errores nit → base 100, nit 0', () => {
    const baseRecords = Array.from({ length: 10 }, (_, i) =>
      recordWithGrade(i, 'optimal', { profile: 'base', street: 'flop', conceptId: 'c-cbet' }),
    );
    const nitRecords = Array.from({ length: 10 }, (_, i) =>
      recordWithGrade(20 + i, 'suboptimal', { profile: 'nit', street: 'river', conceptId: 'c-turn' }),
    );
    const result = computeSkillByProfile([...baseRecords, ...nitRecords], MINI_CURRICULUM);
    expect(result.base).toEqual({ n: 10, skill: 100, insufficient: false });
    expect(result.nit).toEqual({ n: 10, skill: 0, insufficient: false });
    expect(result.calling_station).toEqual({ n: 0, skill: null, insufficient: true });
  });

  it('computeSkillByProfile ignora preflop y usa las últimas 20 de cada perfil por separado', () => {
    const baseRecords = [
      ...Array.from({ length: 5 }, (_, i) =>
        recordWithGrade(i, 'suboptimal', { profile: 'base', street: 'flop' }),
      ),
      ...Array.from({ length: 20 }, (_, i) =>
        recordWithGrade(10 + i, 'optimal', { profile: 'base', street: 'turn' }),
      ),
    ];
    const preflopNit = Array.from({ length: 8 }, (_, i) =>
      recordWithGrade(40 + i, 'optimal', { profile: 'nit', street: 'preflop' }),
    );
    const result = computeSkillByProfile([...baseRecords, ...preflopNit], MINI_CURRICULUM);
    expect(result.base).toEqual({ n: 20, skill: 100, insufficient: false });
    expect(result.nit).toEqual({ n: 0, skill: null, insufficient: true });
  });
});
