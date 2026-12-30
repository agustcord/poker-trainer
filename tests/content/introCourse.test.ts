import { describe, expect, it } from 'vitest';
import {
  INTRO_CHAPTERS,
  INTRO_LESSONS,
  firstWrittenIntroLesson,
  getIntroLesson,
  type IntroLesson,
} from '../../src/content/course/introCourse';

/** Texto visible de una lección: todo lo que la UI puede mostrar. */
function visibleText(lesson: IntroLesson): string {
  const parts = [
    lesson.title,
    lesson.idea ?? '',
    ...(lesson.sections ?? []).flatMap((section) => [section.heading, ...section.body]),
    lesson.mistake ?? '',
    ...(lesson.exercises ?? []).flatMap((exercise) => [exercise.q, ...exercise.a]),
    lesson.bridge ?? '',
  ];
  return parts.join(' ');
}

// Mismas prohibiciones que el curso de matemáticas más el barrido visible del e2e
// (e2e/kicker-experience.spec.ts → PLAIN_MODE_JARGON): la lección escrita tiene que
// poder mostrarse con el desarrollo de los ejercicios revelado.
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

const WRITTEN = INTRO_LESSONS.filter((lesson) => lesson.written);

describe('content/course/introCourse — estructura', () => {
  it('el capítulo 1 tiene 8 lecciones c01l01..c01l08 en orden, sin duplicados', () => {
    const c01 = INTRO_CHAPTERS.find((chapter) => chapter.id === 'c01');
    expect(c01, 'capítulo c01').toBeDefined();
    expect(c01!.lessons.map((l) => l.id)).toEqual([
      'c01l01', 'c01l02', 'c01l03', 'c01l04', 'c01l05', 'c01l06', 'c01l07', 'c01l08',
    ]);
    expect(c01!.lessons.map((l) => l.num)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(c01!.lessons.every((l) => l.chapter === 1)).toBe(true);
    expect(new Set(INTRO_LESSONS.map((l) => l.id)).size).toBe(INTRO_LESSONS.length);
  });

  it('capítulo 2 completo: 8 lecciones c02l01..c02l08 en orden y las 8 están escritas', () => {
    const c02 = INTRO_CHAPTERS.find((chapter) => chapter.id === 'c02');
    expect(c02, 'capítulo c02').toBeDefined();
    expect(c02!.lessons.map((l) => l.id)).toEqual([
      'c02l01', 'c02l02', 'c02l03', 'c02l04', 'c02l05', 'c02l06', 'c02l07', 'c02l08',
    ]);
    expect(c02!.lessons.map((l) => l.num)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(c02!.lessons.every((l) => l.chapter === 2)).toBe(true);
    expect(c02!.lessons.filter((l) => l.written).map((l) => l.id)).toEqual([
      'c02l01',
      'c02l02',
      'c02l03',
      'c02l04',
      'c02l05',
      'c02l06',
      'c02l07',
      'c02l08',
    ]);
  });

  it('capítulo 3 en curso: 8 lecciones c03l01..c03l08 en orden y solo la 3.1 escrita', () => {
    const c03 = INTRO_CHAPTERS.find((chapter) => chapter.id === 'c03');
    expect(c03, 'capítulo c03').toBeDefined();
    expect(c03!.lessons.map((l) => l.id)).toEqual([
      'c03l01', 'c03l02', 'c03l03', 'c03l04', 'c03l05', 'c03l06', 'c03l07', 'c03l08',
    ]);
    expect(c03!.lessons.map((l) => l.num)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(c03!.lessons.every((l) => l.chapter === 3)).toBe(true);
    expect(c03!.lessons.filter((l) => l.written).map((l) => l.id)).toEqual(['c03l01']);
  });

  it('capítulos y lecciones respetan títulos, resumen y minutos', () => {
    for (const chapter of INTRO_CHAPTERS) {
      expect(chapter.title.length, `${chapter.id} title`).toBeLessThanOrEqual(42);
      expect(chapter.summary.length, `${chapter.id} summary`).toBeLessThanOrEqual(105);
      expect(chapter.summary.endsWith('.'), `${chapter.id} summary`).toBe(true);
    }
    for (const lesson of INTRO_LESSONS) {
      expect(lesson.title.length, `${lesson.id} title`).toBeLessThanOrEqual(42);
      expect(lesson.title.trim().length, `${lesson.id} title`).toBeGreaterThan(0);
      expect(Number.isInteger(lesson.minutes), `${lesson.id} minutes`).toBe(true);
      expect(lesson.minutes, `${lesson.id} minutes`).toBeGreaterThanOrEqual(6);
      expect(lesson.minutes, `${lesson.id} minutes`).toBeLessThanOrEqual(15);
    }
  });

  it('al menos la lección 1.1 está escrita, con idea, secciones, error y ejercicios', () => {
    expect(WRITTEN.length).toBeGreaterThanOrEqual(1);
    expect(WRITTEN[0]!.id).toBe('c01l01');
    for (const lesson of WRITTEN) {
      expect(lesson.idea?.trim() ?? '', `${lesson.id} idea`).not.toBe('');
      expect(lesson.idea!.length, `${lesson.id} idea`).toBeLessThanOrEqual(180);

      expect(lesson.sections!.length, `${lesson.id} sections`).toBeGreaterThanOrEqual(3);
      expect(lesson.sections!.length, `${lesson.id} sections`).toBeLessThanOrEqual(6);
      for (const section of lesson.sections!) {
        expect(section.heading.trim().length, `${lesson.id} heading`).toBeGreaterThan(0);
        expect(section.body.length, `${lesson.id} body`).toBeGreaterThanOrEqual(1);
        expect(section.body.length, `${lesson.id} body`).toBeLessThanOrEqual(4);
        for (const paragraph of section.body) {
          expect(paragraph.trim().length, `${lesson.id} párrafo`).toBeGreaterThan(0);
          expect(paragraph.length, `${lesson.id} párrafo`).toBeLessThanOrEqual(400);
        }
      }

      expect(lesson.mistake?.trim() ?? '', `${lesson.id} mistake`).not.toBe('');

      expect(lesson.exercises!.length, `${lesson.id} exercises`).toBeGreaterThanOrEqual(3);
      // Excepción del examen: la lección 8 de cada capítulo es el examen de cierre
      // y el plan (CAP01-ESTRUCTURA.md) le asigna 8–10 preguntas plegables.
      const maxExercises = lesson.num === 8 ? 10 : 5;
      expect(lesson.exercises!.length, `${lesson.id} exercises`).toBeLessThanOrEqual(maxExercises);
      for (const exercise of lesson.exercises!) {
        expect(exercise.q.trim().length, `${lesson.id} q`).toBeGreaterThan(0);
        expect(exercise.a.length, `${lesson.id} a`).toBeGreaterThanOrEqual(2);
        for (const line of exercise.a) {
          expect(line.trim().length, `${lesson.id} línea de respuesta`).toBeGreaterThan(0);
        }
        expect(exercise.a[exercise.a.length - 1], `${lesson.id} respuesta final`).toMatch(
          /^Respuesta:/,
        );
      }
    }
  });

  it('las lecciones planificadas todavía no llevan contenido a medias', () => {
    for (const lesson of INTRO_LESSONS.filter((l) => !l.written)) {
      expect(lesson.idea, `${lesson.id} idea`).toBeUndefined();
      expect(lesson.sections, `${lesson.id} sections`).toBeUndefined();
      expect(lesson.mistake, `${lesson.id} mistake`).toBeUndefined();
      expect(lesson.exercises, `${lesson.id} exercises`).toBeUndefined();
    }
  });

  it('getIntroLesson devuelve la lección por id y undefined para una desconocida', () => {
    expect(getIntroLesson('c01l01')?.num).toBe(1);
    expect(getIntroLesson('c01l08')?.num).toBe(8);
    expect(getIntroLesson('c01l09')).toBeUndefined();
    expect(getIntroLesson('')).toBeUndefined();
    expect(firstWrittenIntroLesson().written).toBe(true);
  });
});

describe('content/course/introCourse — jerga cero en el texto visible', () => {
  it('ninguna lección escrita contiene palabras prohibidas', () => {
    for (const lesson of WRITTEN) {
      const text = visibleText(lesson);
      for (const pattern of JERGA_PATTERNS) {
        expect(pattern.test(text), `${lesson.id} / ${pattern.source}`).toBe(false);
      }
      expect(text.toLowerCase()).not.toContain('pozo');
    }
  });

  it('los títulos visibles de las pestañas no traen jerga (mismo barrido que el e2e)', () => {
    const plain =
      /\b(SPR|3-bet|pot odds|outs|equity|c-bet|postflop|calling station|nit|flop|turn|river|board|showdown|stack|all-in|pre-flop)\b/i;
    for (const lesson of INTRO_LESSONS) {
      expect(plain.test(lesson.title), `${lesson.id} title`).toBe(false);
    }
  });
});
