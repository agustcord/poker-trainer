import { describe, expect, it } from 'vitest';
import { cardSchema } from '../../src/domain/schema';
import { TITLE_COPY } from '../../src/content/copy/rules.es';
import { CURRICULUM_LESSONS as R_CURRICULUM_LESSONS } from '../../src/content/curriculum/concepts';
import { LEAKS } from '../../src/game/coach';
import {
  CURRICULUM_LESSONS,
  KICKER_LESSONS,
  LESSONS,
  getLesson,
} from '../../src/game/lessons';

const ALLOWED_TAGS = new Set([
  'Fundamento',
  'Manos iniciales',
  'Apuestas',
  'Rivales',
  'Precio del bote',
  'Fichas y bote',
  'Cartas comunes',
]);

const STEP_VERB_RE =
  /^(Acercate|Anotá|Apostá|Bajá|Buscá|Calculá|Clasificá|Compará|Comprometé|Confirmá|Controlá|Contá|Descartá|Dividí|Elegí|Estimá|Evitá|Fijate|Frená|Igualá|Jugá|Mirá|Multiplicá|Observá|Olvidate|Pagale|Pasá|Pensá|Recordá|Restá|Resubí|Retirate|Revisá|Subí|Sumá|Tomá|Ubicá|Usá)\s/;

/**
 * Cuerpo serializable sujeto a la regla de jerga cero. Los títulos de las 12 lecciones
 * del currículo son contrato fijo (`TITLE_COPY`, que incluye «Pot odds» y «SPR» en dos
 * títulos aprobados); por eso el chequeo de jerga cubre todo el cuerpo y los títulos
 * editables de Kicker, mientras que otro test verifica los `TITLE_COPY` exactos.
 */
function lessonBodyForJargonCheck(): string {
  const bodies = LESSONS.map((lesson) => ({
    tag: lesson.tag,
    summary: lesson.summary,
    idea: lesson.idea,
    steps: lesson.steps,
    example: lesson.example,
    mistake: lesson.mistake,
    quiz: lesson.quiz,
    teachLabel: lesson.exampleSetup?.teachLabel ?? '',
  }));
  const editableTitles = KICKER_LESSONS.map((l) => l.title);
  return JSON.stringify({ titles: editableTitles, bodies });
}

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
    // El orden de lectura intercala Kicker y currículo: cada lección solo usa conceptos
    // ya presentados (el método de cartas buenas va antes de «El precio del bote»).
    expect(LESSONS.map((l) => l.id)).toEqual([
      'posicion',
      'u1-l1-manos-y-posicion',
      'u1-l2-apertura-por-posicion',
      'u1-l3-defensa-y-3bet',
      'pot-odds',
      'u2-l5-outs-y-equity',
      'u2-l4-pot-odds',
      'valor',
      'tamano',
      'farol',
      'u2-l6-spr-y-compromiso',
      'u3-l7-rango-y-textura',
      'u3-l8-cbet-valor-y-bluff',
      'u3-l9-defensa-postflop',
      'u3-l10-turn-y-river-acotado',
      'u4-l11-calling-station',
      'u4-l12-nit',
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

describe('lessons — calidad pedagógica (clarify + cognitive-load + ux-writing)', () => {
  it('summary, idea, minutes y tags respetan presupuesto cognitivo y lenguaje llano', () => {
    for (const l of LESSONS) {
      expect(l.summary.length, `${l.id} summary`).toBeLessThanOrEqual(105);
      expect(l.idea.length, `${l.id} idea`).toBeLessThanOrEqual(140);
      expect(l.summary.trim(), l.id).not.toBe(l.title.trim());
      expect(l.summary.endsWith('.')).toBe(true);
      expect(l.idea.endsWith('.')).toBe(true);
      expect([2, 3, 4], `${l.id} minutes`).toContain(l.minutes);
      expect(ALLOWED_TAGS.has(l.tag), `${l.id} tag "${l.tag}"`).toBe(true);
    }
  });

  it('steps tiene entre 3 y 4 pasos, cada uno una acción breve que empieza con verbo', () => {
    for (const l of LESSONS) {
      expect(l.steps.length, l.id).toBeGreaterThanOrEqual(3);
      expect(l.steps.length, l.id).toBeLessThanOrEqual(4);
      for (const step of l.steps) {
        expect(step.length, `${l.id} step: ${step}`).toBeLessThanOrEqual(95);
        expect(step, `${l.id} step sin verbo inicial: ${step}`).toMatch(STEP_VERB_RE);
        expect(step.endsWith('.')).toBe(true);
      }
    }
  });

  it('example y mistake son breves y el quiz es situacional, balanceado y sin delatarse por largo', () => {
    for (const l of LESSONS) {
      expect(l.example.length, `${l.id} example`).toBeLessThanOrEqual(240);
      expect(l.mistake.length, `${l.id} mistake`).toBeLessThanOrEqual(240);

      const { quiz } = l;
      expect(quiz.question, `${l.id} pregunta situacional`).toContain('¿Qué hacés acá?');
      const sentences = quiz.explain.split('.').filter((s) => s.trim().length > 0);
      expect(sentences.length, `${l.id} explain de 1-2 frases: ${quiz.explain}`).toBeLessThanOrEqual(2);
      expect(quiz.explain.length, l.id).toBeLessThanOrEqual(220);

      const lengths = quiz.options.map((o) => o.length);
      const spread = Math.max(...lengths) - Math.min(...lengths);
      expect(spread, `${l.id} opciones con largo muy dispar: ${quiz.options.join(' | ')}`).toBeLessThanOrEqual(6);
      // El quiz no repite los números exactos del ejemplo para evitar respuesta por eco.
      expect(quiz.question).not.toBe(l.example);
    }

    const counts = [0, 1, 2].map((idx) => LESSONS.filter((l) => l.quiz.answer === idx).length);
    for (const idx of [0, 1, 2]) {
      expect(counts[idx], `posición ${idx} aparece ${counts[idx]} veces`).toBeGreaterThanOrEqual(3);
    }
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(3);
  });

  it('exampleSetup está en al menos 12 lecciones y tiene cartas válidas y cuentas coherentes', () => {
    const withSetup = LESSONS.filter((l) => l.exampleSetup !== undefined);
    expect(withSetup.length).toBeGreaterThanOrEqual(12);

    for (const l of withSetup) {
      const s = l.exampleSetup!;
      expect(s.hole).toHaveLength(2);
      for (const c of s.hole) expect(cardSchema.safeParse(c).success, `${l.id} hole ${c}`).toBe(true);
      expect([0, 3, 4, 5], `${l.id} board length`).toContain(s.board?.length ?? 0);
      const board = s.board ?? [];
      for (const c of board) expect(cardSchema.safeParse(c).success, `${l.id} board ${c}`).toBe(true);

      const all = [...s.hole, ...board];
      expect(new Set(all).size, `${l.id} cartas repetidas: ${all.join(',')}`).toBe(all.length);

      expect(Number.isFinite(s.pot) && s.pot > 0, l.id).toBe(true);
      expect(Number.isFinite(s.toCall) && s.toCall >= 0, l.id).toBe(true);
      expect(s.toCall, l.id).toBeLessThanOrEqual(s.pot);
      expect(s.teachLabel.trim().length, l.id).toBeGreaterThan(0);
      expect(s.teachLabel.length, l.id).toBeLessThanOrEqual(70);

      if (s.toCall === 0) {
        expect(s.neededPct, `${l.id} sin pago no tiene precio`).toBeUndefined();
      }
      if (s.neededPct !== undefined) {
        expect(s.toCall).toBeGreaterThan(0);
        const expected = Math.round((s.toCall / (s.pot + s.toCall)) * 100);
        expect(Math.abs(s.neededPct - expected), `${l.id} neededPct`).toBeLessThanOrEqual(1);
        expect(l.example.includes(`${s.neededPct}%`), `${l.id} example debe mencionar ${s.neededPct}%`).toBe(true);
      }
      if (s.winPct !== undefined) {
        expect(s.winPct).toBeGreaterThan(0);
        expect(s.winPct).toBeLessThan(100);
        expect(l.example.includes(`${s.winPct}%`), `${l.id} example debe mencionar ${s.winPct}%`).toBe(true);
      }
      // Coherencia lógica cuando ambos % están presentes: el texto no puede concluir al revés.
      if (s.winPct !== undefined && s.neededPct !== undefined) {
        const callConclusion = /conviene igualar|así que igualás|y seguís|y igualás/i.test(l.example);
        const foldConclusion = /te retirás|retirarte|así que te retirás/i.test(l.example);
        if (s.winPct > s.neededPct) {
          expect(callConclusion && !foldConclusion, `${l.id} conclusión incoherente: ${l.example}`).toBe(true);
        } else {
          expect(foldConclusion && !callConclusion, `${l.id} conclusión incoherente: ${l.example}`).toBe(true);
        }
      }
    }
  });

  it('0 jerga prohibida en cuerpo de lecciones y 0 referencias a barra o equidad', () => {
    const serialized = lessonBodyForJargonCheck();
    expect(serialized).not.toMatch(/\bGTO\b/i);
    expect(serialized).not.toMatch(/\bsolver\b/i);
    expect(serialized).not.toMatch(/\bSPR\b/);
    expect(serialized).not.toMatch(/Δ\s*EV/i);
    expect(serialized).not.toMatch(/\bpot\s*odds\b/i);
    expect(serialized).not.toMatch(/\b(board|flop|turn|river|preflop|multiway|showdown)\b/i);
    expect(serialized).not.toMatch(/\b(c-bet|3-bet|all-in|check|call|fold)\b/i);

    // R5-2 retiró la barra de equidad del UI: ningún cuerpo de lección puede mencionarla.
    expect(serialized).not.toMatch(/\bbarra\b|\bequidad\b/i);
    // Precio del bote siempre como término de referencia; bote en lugar de mezclar pozo/bote al azar.
    expect(serialized.toLowerCase()).not.toContain('pozo');
  });
});
