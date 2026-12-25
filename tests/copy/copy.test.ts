import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatBB, formatPct } from '../../src/engine/metrics';
import {
  CONCEPT_TITLE_COPY_IDS,
  CONSECUENCIA_COPY_IDS,
  FOLD_EQUITY_ASSUMPTION_COPY_IDS,
  LESSON_TITLE_COPY_IDS,
  MICRO_QUESTION_IDS,
  MICRO_QUESTION_OPTIONS,
  MOTIVO_COPY_IDS,
  TITLE_COPY_IDS,
  VILLAIN_RANGE_LABEL_COPY_IDS,
  expectedMicroOption,
} from '../../src/content/curriculum/copyIds';
import {
  CONSECUENCIA_COPY,
  FOLD_EQUITY_ASSUMPTION_COPY,
  MOTIVO_COPY,
  TITLE_COPY,
} from '../../src/content/copy/rules.es';
import { MICRO_QUESTION_COPY } from '../../src/content/copy/microQuestions.es';
import { COPY_TOKENS, interpolateCopy, tokensOf, type CopyVars } from '../../src/content/copy/format';
import { UI_COPY } from '../../src/content/copy/ui.es';
import type { ConceptDefinition, CurriculumFile, Spot } from '../../src/domain/types';

const curriculumPath = new URL('../../src/content/generated/curriculum.json', import.meta.url);
const curriculum = JSON.parse(readFileSync(curriculumPath, 'utf8')) as CurriculumFile;

const uniq = (values: string[]): string[] => [...new Set(values)].sort();

const MOTIVO_IDS_JSON = uniq(curriculum.spots.map((s) => s.motivoCopyId));
const CONSECUENCIA_IDS_JSON = uniq(curriculum.spots.map((s) => s.consecuenciaCopyId));
const TITLE_IDS_JSON = uniq([
  ...curriculum.lessons.map((l) => l.titleCopyId),
  ...curriculum.concepts.map((c) => c.titleCopyId),
]);
const RANGE_LABEL_IDS_JSON = uniq(curriculum.spots.map((s) => s.villainRangeLabelCopyId));
const MICRO_IDS_JSON = uniq(curriculum.concepts.map((c) => c.microQuestionId));
const RULE_IDS_JSON = uniq(curriculum.spots.map((s) => s.ruleId));

/** Un spot real por `ruleId` para probar la interpolación con valores típicos. */
const SPOT_BY_RULE: Record<string, Spot> = {};
for (const spot of curriculum.spots) {
  if (!SPOT_BY_RULE[spot.ruleId]) SPOT_BY_RULE[spot.ruleId] = spot;
}

function varsForSpot(spot: Spot): CopyVars {
  return {
    equityPct: formatPct(spot.equity),
    potOddsPct: formatPct(spot.potOddsRequired),
    spr: spot.spr.toFixed(1).replace('.', ','),
    fePct: formatPct(spot.foldEquityAssumption?.feBreakeven ?? 0.25),
    betBB: formatBB(2),
  };
}

const WHITESPACE_ONLY = /^\s*$/;
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function expectCleanString(label: string, value: string): void {
  expect(WHITESPACE_ONLY.test(value), `${label}: vacío o sólo espacios`).toBe(false);
  expect(value, `${label}: espacios en los bordes`).toBe(value.trim());
  expect(EMOJI.test(value), `${label}: contiene emoji`).toBe(false);
}

describe('copy — cobertura 100% de los IDs del currículo y del catálogo', () => {
  it('el currículo real tiene los IDs esperados (408 spots, 12 lecciones, 34 conceptos)', () => {
    expect(curriculum.spots).toHaveLength(408);
    expect(curriculum.lessons).toHaveLength(12);
    expect(curriculum.concepts).toHaveLength(34);
    expect(MOTIVO_IDS_JSON.length).toBeGreaterThan(0);
    expect(CONSECUENCIA_IDS_JSON.length).toBeGreaterThan(0);
    expect(RANGE_LABEL_IDS_JSON.length).toBeGreaterThan(0);
  });

  it('cada motivoCopyId del JSON está en MOTIVO_COPY', () => {
    for (const id of MOTIVO_IDS_JSON) {
      expect(MOTIVO_COPY, `falta motivo "${id}"`).toHaveProperty(id);
      expectCleanString(`MOTIVO_COPY.${id}`, MOTIVO_COPY[id]);
    }
  });

  it('cada consecuenciaCopyId del JSON está en CONSECUENCIA_COPY', () => {
    for (const id of CONSECUENCIA_IDS_JSON) {
      expect(CONSECUENCIA_COPY, `falta consecuencia "${id}"`).toHaveProperty(id);
      expectCleanString(`CONSECUENCIA_COPY.${id}`, CONSECUENCIA_COPY[id]);
    }
  });

  it('cada titleCopyId y villainRangeLabelCopyId del JSON está en TITLE_COPY', () => {
    for (const id of [...TITLE_IDS_JSON, ...RANGE_LABEL_IDS_JSON]) {
      expect(TITLE_COPY, `falta título/etiqueta "${id}"`).toHaveProperty(id);
      expectCleanString(`TITLE_COPY.${id}`, TITLE_COPY[id]);
    }
  });

  it('cada microQuestionId de los conceptos está en MICRO_QUESTION_COPY', () => {
    for (const id of MICRO_IDS_JSON) {
      expect(MICRO_QUESTION_COPY, `falta micro-pregunta "${id}"`).toHaveProperty(id);
    }
  });

  it('el catálogo completo de copyIds.ts queda cubierto (sin huecos ni valores vacíos)', () => {
    for (const id of MOTIVO_COPY_IDS) expectCleanString(`MOTIVO_COPY.${id}`, MOTIVO_COPY[id]);
    for (const id of CONSECUENCIA_COPY_IDS) {
      expectCleanString(`CONSECUENCIA_COPY.${id}`, CONSECUENCIA_COPY[id]);
    }
    for (const id of TITLE_COPY_IDS) expectCleanString(`TITLE_COPY.${id}`, TITLE_COPY[id]);
    for (const id of VILLAIN_RANGE_LABEL_COPY_IDS) {
      expectCleanString(`TITLE_COPY.${id}`, TITLE_COPY[id]);
    }
    for (const id of FOLD_EQUITY_ASSUMPTION_COPY_IDS) {
      expectCleanString(`FOLD_EQUITY_ASSUMPTION_COPY.${id}`, FOLD_EQUITY_ASSUMPTION_COPY[id]);
    }
    for (const id of MICRO_QUESTION_IDS) expect(MICRO_QUESTION_COPY, id).toHaveProperty(id);
    expect(LESSON_TITLE_COPY_IDS).toHaveLength(12);
    expect(CONCEPT_TITLE_COPY_IDS).toHaveLength(34);
  });

  it('etiquetas de perfil presentes en TITLE_COPY con los textos de UI_COPY.profiles', () => {
    expect(TITLE_COPY['profileLabel.base']).toBe(UI_COPY.profiles.base);
    expect(TITLE_COPY['profileLabel.calling_station']).toBe(UI_COPY.profiles.calling_station);
    expect(TITLE_COPY['profileLabel.nit']).toBe(UI_COPY.profiles.nit);
  });

  it('ningún valor de los diccionarios de reglas o títulos es whitespace-only', () => {
    const dicts: Array<[string, Record<string, string>]> = [
      ['MOTIVO_COPY', MOTIVO_COPY],
      ['CONSECUENCIA_COPY', CONSECUENCIA_COPY],
      ['TITLE_COPY', TITLE_COPY],
      ['FOLD_EQUITY_ASSUMPTION_COPY', FOLD_EQUITY_ASSUMPTION_COPY],
    ];
    for (const [name, dict] of dicts) {
      for (const [key, value] of Object.entries(dict)) {
        expect(typeof value, `${name}.${key}`).toBe('string');
        expectCleanString(`${name}.${key}`, value);
      }
    }
  });
});

describe('copy — longitudes y anti-alucinación numérica', () => {
  it('motivos y consecuencias: plantilla base <= 140 caracteres', () => {
    for (const [key, value] of Object.entries(MOTIVO_COPY)) {
      expect(value.length, `MOTIVO_COPY.${key} = ${value.length}`).toBeLessThanOrEqual(140);
    }
    for (const [key, value] of Object.entries(CONSECUENCIA_COPY)) {
      expect(value.length, `CONSECUENCIA_COPY.${key} = ${value.length}`).toBeLessThanOrEqual(140);
    }
  });

  it('cero dígitos literales en motivos y consecuencias', () => {
    for (const [key, value] of Object.entries(MOTIVO_COPY)) {
      expect(/\d/.test(value), `MOTIVO_COPY.${key} tiene dígitos: "${value}"`).toBe(false);
    }
    for (const [key, value] of Object.entries(CONSECUENCIA_COPY)) {
      expect(/\d/.test(value), `CONSECUENCIA_COPY.${key} tiene dígitos: "${value}"`).toBe(false);
    }
  });

  it('todo {token} pertenece a la lista blanca cerrada', () => {
    const allowed = ['bet', 'equity', 'fe', 'potOdds', 'spr'];
    expect([...COPY_TOKENS].sort()).toEqual(allowed);
    for (const value of [...Object.values(MOTIVO_COPY), ...Object.values(CONSECUENCIA_COPY)]) {
      for (const token of tokensOf(value)) {
        expect(allowed, `token no permitido en "${value}"`).toContain(token);
      }
    }
  });

  it('ninguna plantilla de motivo/consecuencia usa tokens que no existan (llaves sueltas)', () => {
    for (const value of [...Object.values(MOTIVO_COPY), ...Object.values(CONSECUENCIA_COPY)]) {
      const stripped = value.replace(/\{[^{}]*\}/g, '');
      expect(/[{}]/.test(stripped), `llave suelta en "${value}"`).toBe(false);
    }
  });

  it('interpolación con valores típicos: <= 175 caracteres y sin llaves residuales en los 408 spots', () => {
    expect(RULE_IDS_JSON.length).toBeGreaterThanOrEqual(8);
    for (const spot of curriculum.spots) {
      const vars = varsForSpot(spot);
      const motivo = interpolateCopy(MOTIVO_COPY[spot.motivoCopyId], vars);
      const consecuencia = interpolateCopy(CONSECUENCIA_COPY[spot.consecuenciaCopyId], vars);
      expect(/[{}]/.test(motivo), `motivo con llaves: ${spot.id}`).toBe(false);
      expect(/[{}]/.test(consecuencia), `consecuencia con llaves: ${spot.id}`).toBe(false);
      expect(motivo.length, `motivo interpolado de ${spot.id}`).toBeLessThanOrEqual(175);
      expect(consecuencia.length, `consecuencia interpolada de ${spot.id}`).toBeLessThanOrEqual(175);
    }
  });

  it('un spot real de cada ruleId interpola sin llaves (prueba por regla)', () => {
    for (const ruleId of RULE_IDS_JSON) {
      const spot = SPOT_BY_RULE[ruleId];
      const vars = varsForSpot(spot);
      expect(interpolateCopy(MOTIVO_COPY[spot.motivoCopyId], vars)).not.toMatch(/[{}]/);
      expect(interpolateCopy(CONSECUENCIA_COPY[spot.consecuenciaCopyId], vars)).not.toMatch(/[{}]/);
    }
  });

  it('interpolateCopy falla ruidosamente ante tokens desconocidos o valores faltantes', () => {
    const base: CopyVars = { equityPct: '40,0 %', potOddsPct: '25,0 %', spr: '3,0' };
    expect(interpolateCopy('Equity {equity} contra {potOdds}.', base)).toBe(
      'Equity 40,0 % contra 25,0 %.',
    );
    expect(() => interpolateCopy('Texto {inventado}', base)).toThrow(/token no permitido/);
    expect(() => interpolateCopy('Fold equity {fe}', base)).toThrow(/falta fePct/);
    expect(() => interpolateCopy('Apostar {bet}', base)).toThrow(/falta betBB/);
    expect(() => interpolateCopy('Llave suelta {', base)).toThrow(/llave suelta/);
    expect(interpolateCopy('Farol con {fe} y {bet}', { ...base, fePct: '30,0 %', betBB: '2,0 bb' })).toBe(
      'Farol con 30,0 % y 2,0 bb',
    );
  });
});

describe('copy — micro-preguntas: opciones exactas y coherencia con el dominio', () => {
  it('las claves de options son EXACTAMENTE el set permitido por familia', () => {
    for (const id of MICRO_QUESTION_IDS) {
      const expected = [...MICRO_QUESTION_OPTIONS[id]].sort();
      const actual = Object.keys(MICRO_QUESTION_COPY[id].options).sort();
      expect(actual, `opciones de ${id}`).toEqual(expected);
    }
  });

  it('cada expectedOptionId posible en los spots existe como clave de options', () => {
    for (const concept of curriculum.concepts as ConceptDefinition[]) {
      const spots = curriculum.spots.filter((s) => s.conceptId === concept.id);
      expect(spots.length, `concepto ${concept.id} sin spots`).toBeGreaterThan(0);
      for (const spot of spots) {
        const ref = expectedMicroOption(concept, spot);
        const copy = MICRO_QUESTION_COPY[ref.microQuestionId];
        expect(
          Object.keys(copy.options),
          `${concept.id}/${spot.id}: falta opción "${ref.expectedOptionId}"`,
        ).toContain(ref.expectedOptionId);
      }
    }
  });

  it('etiquetas de opción: 1 a 4 palabras y <= 35 caracteres; notas <= 110 sin dígitos', () => {
    for (const [id, copy] of Object.entries(MICRO_QUESTION_COPY)) {
      expectCleanString(`MICRO.${id}.question`, copy.question);
      expect(copy.question.length, `question de ${id}`).toBeLessThanOrEqual(140);
      for (const [optionId, label] of Object.entries(copy.options)) {
        expectCleanString(`MICRO.${id}.options.${optionId}`, label);
        expect(label.length, `${id}.${optionId} = ${label.length}`).toBeLessThanOrEqual(35);
        const words = label.split(/\s+/).length;
        expect(words, `${id}.${optionId}: ${words} palabras`).toBeGreaterThanOrEqual(1);
        expect(words, `${id}.${optionId}: ${words} palabras`).toBeLessThanOrEqual(4);
      }
      for (const [field, note] of [
        ['correctNote', copy.correctNote],
        ['wrongNote', copy.wrongNote],
      ] as const) {
        expectCleanString(`MICRO.${id}.${field}`, note);
        expect(note.length, `${id}.${field} = ${note.length}`).toBeLessThanOrEqual(110);
        expect(/\d/.test(note), `${id}.${field} tiene dígitos`).toBe(false);
      }
    }
  });
});

describe('copy — sellos honestos, disclaimer y textos de UI exigidos', () => {
  it('UI_COPY.seals tiene exactamente los tres literales permitidos', () => {
    expect(UI_COPY.seals.regla).toBe('Regla');
    expect(UI_COPY.seals.regla_probabilidad).toBe('Regla + probabilidad');
    expect(UI_COPY.seals.ajuste_supuesto).toBe('Ajuste direccional a un supuesto');
    expect(Object.keys(UI_COPY.seals).sort()).toEqual([
      'ajuste_supuesto',
      'regla',
      'regla_probabilidad',
    ]);
    for (const legend of Object.values(UI_COPY.sealLegend)) {
      expectCleanString('sealLegend', legend);
      expect(legend.length).toBeGreaterThan(40);
    }
    expect(Object.keys(UI_COPY.sealLegend).sort()).toEqual(Object.keys(UI_COPY.seals).sort());
  });

  it('ningún texto del copy usa los literales prohibidos de GTO', () => {
    const all = JSON.stringify({ UI_COPY, MOTIVO_COPY, CONSECUENCIA_COPY, TITLE_COPY, MICRO_QUESTION_COPY });
    expect(all).not.toContain('GTO aproximada');
    expect(all).not.toContain('GTO aprox.');
    expect(all).not.toContain('GTO');
  });

  it('profileDisclaimer es el literal exacto y los perfiles son los tres del contrato', () => {
    expect(UI_COPY.profileDisclaimer).toBe(
      'El rival sigue el guion de este ejercicio; este perfil ajusta el criterio de la situación.',
    );
    expect(UI_COPY.profiles).toEqual({
      base: 'Base (criterio general)',
      calling_station: 'Calling station',
      nit: 'Nit',
    });
    expectCleanString('profileDisclaimerShort', UI_COPY.profileDisclaimerShort);
    expect(UI_COPY.profileDisclaimerShort.length).toBeLessThan(UI_COPY.profileDisclaimer.length);
  });

  it('feedbackHeadings, offTreeBody, runout y actions conservan los literales exactos', () => {
    expect(UI_COPY.feedbackHeadings.optimal).toBe(
      '¡Bien jugado! Tu decisión coincide con el criterio del nodo.',
    );
    expect(UI_COPY.feedbackHeadings.acceptable).toBe(
      'Zona límite: decisión aceptable dentro de la tolerancia.',
    );
    expect(UI_COPY.feedbackHeadings.suboptimal).toBe(
      'Ojo acá: hay una opción mejor para este nodo.',
    );
    expect(UI_COPY.feedbackHeadings.offTree).toBe('Línea fuera del árbol de este ejercicio.');
    expect(UI_COPY.offTreeBody).toBe(
      'Esta variante no estima números fuera de su árbol simplificado. No cambia tu indicador de habilidad ni tu XP. Podés reintentar o seguir.',
    );
    expect(UI_COPY.runoutButtonLabel).toBe('Ver cómo terminó');
    expect(UI_COPY.runoutDisclaimer).toBe(
      'Un solo desenlace depende del azar de las cartas; tu nota ya se calculó con la decisión, no con el resultado.',
    );
    expect(UI_COPY.actions).toMatchObject({
      markReview: 'Marcar para revisar',
      markedReview: 'Marcado para revisar',
      next: 'Siguiente decisión',
      skip: 'Omitir',
      retryDecision: 'Reintentar decisión',
      exitReview: 'Salir del repaso',
      startDrill: 'Practicar tanda (6 decisiones)',
      exportProgress: 'Exportar progreso',
      importProgress: 'Importar progreso',
      finishLessonReviewDone:
        'Repaso completo: ya acertaste en todos los conceptos que fallaron.',
    });
  });

  it('buttons, themeLabels y unitTitles tienen los literales exactos y ninguna clave vacía', () => {
    expect(UI_COPY.buttons).toEqual({
      fold: 'Retirarse',
      call: 'Igualar',
      pass: 'Pasar',
      bet33: '33%',
      bet75: '75%',
      raise: 'Subir',
    });
    expect(UI_COPY.themeLabels).toEqual({
      preflop: 'Preflop',
      pot_odds_outs: 'Pot odds y outs',
      spr: 'SPR y compromiso',
      cbet_texturas: 'Texturas y c-bet',
      turn_river: 'Turn y river acotado',
    });
    expect(UI_COPY.unitTitles).toEqual({
      u1: 'Unidad 1 Preflop y posición',
      u2: 'Unidad 2 Pot odds, outs y SPR',
      u3: 'Unidad 3 Postflop acotado: texturas y c-bet',
      u4: 'Unidad 4 Perfiles de rival: calling station y nit',
    });
    expect(UI_COPY.skillBaselineLabel).toBe('Baseline (perfil base)');
    expect(UI_COPY.streakLabels.streak).toBe('Racha');
    expect(UI_COPY.streakLabels.freezes).toBe('Streak Freeze disponibles');
    expect(UI_COPY.streakLabels.freezeExplainer).toBe(
      'Si te salteás un día sin jugar, un Streak Freeze cubre ese día para cuidar tu racha. Tenés hasta 2.',
    );
    for (const dict of [UI_COPY.actions, UI_COPY.buttons, UI_COPY.themeLabels, UI_COPY.unitTitles]) {
      for (const [key, value] of Object.entries(dict)) {
        expectCleanString(`UI_COPY.${key}`, value);
      }
    }
  });

  it('onboarding tiene 3 tarjetas con title y body, y emptyStates las 3 claves exactas', () => {
    expect(UI_COPY.onboarding).toHaveLength(3);
    for (const card of UI_COPY.onboarding) {
      expectCleanString('onboarding.title', card.title);
      expectCleanString('onboarding.body', card.body);
      expect(card.body.length).toBeGreaterThan(60);
    }
    expect(UI_COPY.emptyStates).toEqual({
      progress:
        'Todavía no hay suficientes decisiones medidas. Hacé tu primera lección para ver tu indicador por tema.',
      leaks:
        'Todavía no se detectan fugas repetidas (mínimo de muestra). Seguí practicando o hacé una tanda general.',
      review:
        'No tenés repasos pendientes por ahora. Cuando falles o marques un ejercicio, aparece acá.',
    });
  });

  it('unitTitles y themeLabels cubren las unidades y temas reales del currículo', () => {
    for (const lesson of curriculum.lessons) {
      expect(Object.keys(UI_COPY.unitTitles), `unidad ${lesson.unitId}`).toContain(lesson.unitId);
      expect(Object.keys(UI_COPY.themeLabels), `tema ${lesson.themeGroup}`).toContain(
        lesson.themeGroup,
      );
    }
  });
});
