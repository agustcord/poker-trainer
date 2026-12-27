import { describe, expect, it } from 'vitest';
import { COURSE_MODULES, getModule } from '../../src/content/course/mathCourse';
import { LESSONS } from '../../src/game/lessons';

/** Texto visible de un módulo: todo lo que la UI puede mostrar. */
function visibleText(module: (typeof COURSE_MODULES)[number]): string {
  const parts = [
    module.title,
    module.summary,
    ...module.theory,
    module.formula ?? '',
    ...module.exercises.flatMap((exercise) => [exercise.q, ...exercise.a]),
  ];
  return parts.join(' ');
}

const JERGA_PATTERNS: RegExp[] = [
  /\bGTO\b/i,
  /\bsolver\b/i,
  /\bSPR\b/,
  /Δ\s*EV/i,
  /\bpot\s*odds\b/i,
  /\b(board|flop|turn|river|preflop|multiway|showdown)\b/i,
  /\b(c-bet|3-bet|all-in|check|call|fold)\b/i,
  /\bbarra\b|\bequidad\b/i,
  /\b(outs|equity|stack|pre-flop|postflop|calling station|nit)\b/i,
];

const LESSON_IDS = LESSONS.map((lesson) => lesson.id);

describe('content/course/mathCourse — estructura', () => {
  it('tiene 8 módulos con ids m01..m08 y num 1..8 en orden, sin duplicados', () => {
    expect(COURSE_MODULES).toHaveLength(8);
    expect(COURSE_MODULES.map((m) => m.id)).toEqual([
      'm01', 'm02', 'm03', 'm04', 'm05', 'm06', 'm07', 'm08',
    ]);
    expect(COURSE_MODULES.map((m) => m.num)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(new Set(COURSE_MODULES.map((m) => m.id)).size).toBe(8);
  });

  it('getModule devuelve el módulo por id y undefined para uno desconocido', () => {
    expect(getModule('m01')?.num).toBe(1);
    expect(getModule('m08')?.num).toBe(8);
    expect(getModule('m09')).toBeUndefined();
    expect(getModule('')).toBeUndefined();
  });

  it('cada módulo respeta títulos, resumen, minutos, teoría y ejercicios', () => {
    for (const module of COURSE_MODULES) {
      expect(module.title.length, `${module.id} title`).toBeLessThanOrEqual(42);
      expect(module.title.trim().length, `${module.id} title`).toBeGreaterThan(0);
      expect(module.summary.length, `${module.id} summary`).toBeLessThanOrEqual(105);
      expect(module.summary.endsWith('.'), `${module.id} summary`).toBe(true);
      expect(Number.isInteger(module.minutes), `${module.id} minutes`).toBe(true);
      expect(module.minutes, `${module.id} minutes`).toBeGreaterThanOrEqual(2);
      expect(module.minutes, `${module.id} minutes`).toBeLessThanOrEqual(4);

      expect(module.theory.length, `${module.id} theory`).toBeGreaterThanOrEqual(2);
      expect(module.theory.length, `${module.id} theory`).toBeLessThanOrEqual(4);
      for (const paragraph of module.theory) {
        expect(paragraph.trim().length, `${module.id} theory párrafo`).toBeGreaterThan(0);
        expect(paragraph.length, `${module.id} theory párrafo`).toBeLessThanOrEqual(400);
      }

      expect(module.exercises.length, `${module.id} exercises`).toBeGreaterThanOrEqual(5);
      expect(module.exercises.length, `${module.id} exercises`).toBeLessThanOrEqual(8);
      for (const exercise of module.exercises) {
        expect(exercise.q.trim().length, `${module.id} q`).toBeGreaterThan(0);
        expect(exercise.a.length, `${module.id} a`).toBeGreaterThanOrEqual(2);
        for (const line of exercise.a) {
          expect(line.trim().length, `${module.id} línea de respuesta`).toBeGreaterThan(0);
        }
        expect(exercise.a[exercise.a.length - 1], `${module.id} respuesta final`).toMatch(/^Respuesta:/);
      }
    }
  });

  it('linkedTo, cuando existe, es una de las 17 lecciones reales', () => {
    for (const module of COURSE_MODULES) {
      if (module.linkedTo === undefined) continue;
      expect(LESSON_IDS, `${module.id} linkedTo`).toContain(module.linkedTo);
    }
  });
});

describe('content/course/mathCourse — jerga cero en el texto visible', () => {
  it('ningún módulo contiene palabras prohibidas', () => {
    for (const module of COURSE_MODULES) {
      const text = visibleText(module);
      for (const pattern of JERGA_PATTERNS) {
        expect(pattern.test(text), `${module.id} / ${pattern.source}`).toBe(false);
      }
      expect(text.toLowerCase()).not.toContain('pozo');
    }
  });
});

describe('content/course/mathCourse — cuentas verificadas', () => {
  it('m01 — precio del bote', () => {
    const text = visibleText(getModule('m01')!);
    expect(text).toContain('25%');
    expect(text).toContain('40%');
    expect(text).toContain('33,33%');
  });

  it('m02 — contar cartas buenas', () => {
    const text = visibleText(getModule('m02')!);
    expect(text).toContain('13 − 4');
    expect(text).toContain('47');
    expect(text).toContain('15 cartas buenas');
  });

  it('m03 — regla ×4 y ×2 vs probabilidad exacta', () => {
    const text = visibleText(getModule('m03')!);
    expect(text).toContain('34,97');
    expect(text).toContain('36%');
    expect(text).toContain('17,39');
  });

  it('m04 — precio contra probabilidad y valor esperado', () => {
    const text = visibleText(getModule('m04')!);
    expect(text).toContain('+3000');
    expect(text).toContain('90 manos ganadas');
    expect(text).toContain('+10 fichas por mano');
  });

  it('m05 — tamaño de apuesta', () => {
    const text = visibleText(getModule('m05')!);
    expect(text).toContain('25%');
    expect(text).toContain('30%');
    expect(text).toContain('10 ÷ 110');
  });

  it('m06 — razón fichas-bote', () => {
    const text = visibleText(getModule('m06')!);
    expect(text).toContain('22,5');
    expect(text).toContain('1,5');
    expect(text).toContain('0,5');
  });

  it('m07 — combinaciones', () => {
    const text = visibleText(getModule('m07')!);
    expect(text).toContain('1326');
    expect(text).toContain('198');
    expect(text).toContain('78 combinaciones');
  });

  it('m08 — examen final', () => {
    const text = visibleText(getModule('m08')!);
    expect(text).toContain('20%');
    expect(text).toContain('34,97');
    expect(text).toContain('1326');
    expect(text).toContain('0,68');
  });
});
