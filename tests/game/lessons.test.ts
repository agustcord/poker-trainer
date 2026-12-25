import { describe, expect, it } from 'vitest';
import { TITLE_COPY } from '../../src/content/copy/rules.es';
import { CURRICULUM_LESSONS as R_CURRICULUM_LESSONS } from '../../src/content/curriculum/concepts';
import { LEAKS } from '../../src/game/coach';
import {
  CURRICULUM_LESSONS,
  KICKER_LESSONS,
  LESSONS,
  getLesson,
} from '../../src/game/lessons';

describe('lessons — 5 de Kicker + 12 de R con quiz de 3 opciones y exactamente 1 correcta', () => {
  it('reúne exactamente las 5 lecciones de Kicker y las 12 lecciones del currículo de R en un solo listado', () => {
    expect(KICKER_LESSONS).toHaveLength(5);
    expect(CURRICULUM_LESSONS).toHaveLength(12);
    expect(LESSONS).toHaveLength(17);

    expect(KICKER_LESSONS.map((l) => l.id)).toEqual([
      'pot-odds',
      'posicion',
      'valor',
      'farol',
      'tamano',
    ]);
    for (const l of KICKER_LESSONS) expect(l.source).toBe('kicker');

    const rIds = R_CURRICULUM_LESSONS.map((l) => l.id);
    expect(CURRICULUM_LESSONS.map((l) => l.id)).toEqual(rIds);
    for (let i = 0; i < CURRICULUM_LESSONS.length; i++) {
      const lesson = CURRICULUM_LESSONS[i];
      const rDef = R_CURRICULUM_LESSONS[i];
      expect(lesson.source).toBe('poker-trainer');
      expect(lesson.title).toBe(TITLE_COPY[rDef.titleCopyId as keyof typeof TITLE_COPY]);
    }

    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(17);
  });

  it('cada lección está bien formada (contenido completo, pasos no vacíos, sin duplicados de id)', () => {
    for (const lesson of LESSONS) {
      expect(lesson.id.trim().length).toBeGreaterThan(0);
      expect(lesson.title.trim().length).toBeGreaterThan(0);
      expect(lesson.tag.trim().length).toBeGreaterThan(0);
      expect(lesson.summary.trim().length).toBeGreaterThan(0);
      expect(lesson.idea.trim().length).toBeGreaterThan(0);
      expect(lesson.example.trim().length).toBeGreaterThan(0);
      expect(lesson.mistake.trim().length).toBeGreaterThan(0);
      expect(Number.isInteger(lesson.minutes) && lesson.minutes > 0).toBe(true);
      expect(Array.isArray(lesson.steps)).toBe(true);
      expect(lesson.steps.length).toBeGreaterThanOrEqual(2);
      for (const step of lesson.steps) expect(step.trim().length).toBeGreaterThan(0);
      expect(getLesson(lesson.id)).toBe(lesson);
    }
  });

  it('cada quiz tiene pregunta, 3 opciones distintas y exactamente 1 respuesta correcta válida', () => {
    for (const lesson of LESSONS) {
      const { quiz } = lesson;
      expect(quiz.question.trim().length, lesson.id).toBeGreaterThan(0);
      expect(quiz.explain.trim().length, lesson.id).toBeGreaterThan(0);
      expect(quiz.options).toHaveLength(3);
      for (const opt of quiz.options) expect(opt.trim().length).toBeGreaterThan(0);
      // 3 opciones distintas: no hay ambigüedad sobre cuál opción es la correcta.
      expect(new Set(quiz.options.map((o) => o.trim())).size, lesson.id).toBe(3);
      expect([0, 1, 2]).toContain(quiz.answer);
      expect(Number.isInteger(quiz.answer)).toBe(true);
      const correctOptions = quiz.options.filter((_, idx) => idx === quiz.answer);
      expect(correctOptions, lesson.id).toHaveLength(1);
    }
  });

  it('las 4 fugas de Kicker sugieren lecciones existentes en el lector único', () => {
    const leakKeys = Object.keys(LEAKS);
    expect(leakKeys).toHaveLength(4);
    for (const def of Object.values(LEAKS)) {
      expect(getLesson(def.lesson), `lección sugerida para ${def.label}`).toBeDefined();
    }
  });
});
