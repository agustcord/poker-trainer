import { describe, expect, it } from 'vitest';
import {
  CONCEPT_TITLE_COPY_IDS,
  CONSECUENCIA_COPY_IDS,
  DISABLED_REASONS,
  DISABLED_REASON_VALUES,
  FOLD_EQUITY_ASSUMPTION_COPY_IDS,
  LESSON_TITLE_COPY_IDS,
  MICRO_QUESTION_IDS,
  MICRO_QUESTION_OPTIONS,
  MOTIVO_COPY_IDS,
  TITLE_COPY_IDS,
  VILLAIN_RANGE_LABEL_COPY_IDS,
  expectedMicroOption,
} from '../../src/content/curriculum/copyIds';
import type { ConceptDefinition, Spot } from '../../src/domain/types';

const ALL_ID_LISTS: Record<string, readonly string[]> = {
  MOTIVO_COPY_IDS,
  CONSECUENCIA_COPY_IDS,
  LESSON_TITLE_COPY_IDS,
  CONCEPT_TITLE_COPY_IDS,
  TITLE_COPY_IDS,
  VILLAIN_RANGE_LABEL_COPY_IDS,
  FOLD_EQUITY_ASSUMPTION_COPY_IDS,
};

describe('content/copyIds — catálogo de IDs', () => {
  it('todos los IDs son snake_case no vacíos y únicos dentro de cada lista', () => {
    for (const [name, list] of Object.entries(ALL_ID_LISTS)) {
      expect(list.length, name).toBeGreaterThan(0);
      expect(new Set(list).size, `${name} duplicados`).toBe(list.length);
      for (const id of list) {
        expect(id, `${name}:${id}`).toMatch(/^[a-z][a-z0-9_]*$/);
      }
    }
  });

  it('catálogo de títulos cubre 12 lecciones y 34 conceptos', () => {
    expect(LESSON_TITLE_COPY_IDS).toHaveLength(12);
    expect(CONCEPT_TITLE_COPY_IDS).toHaveLength(34);
    expect(TITLE_COPY_IDS).toHaveLength(46);
  });

  it('catálogo de motivos/consecuencias cubre las 10 reglas', () => {
    expect(MOTIVO_COPY_IDS).toHaveLength(10);
    expect(CONSECUENCIA_COPY_IDS).toHaveLength(10);
  });

  it('tabla fija de disabledReason tiene exactamente 4 constantes cortas en español', () => {
    expect(DISABLED_REASON_VALUES).toHaveLength(4);
    expect(new Set(DISABLED_REASON_VALUES).size).toBe(4);
    for (const value of DISABLED_REASON_VALUES) {
      expect(value.length).toBeGreaterThan(8);
      expect(value.length).toBeLessThanOrEqual(60);
    }
    expect(DISABLED_REASONS.FOLD_NO_BET).toBe('No hay apuesta rival para retirarte');
  });

  it('micro-preguntas: 4 familias con opciones exactas del contrato', () => {
    expect([...MICRO_QUESTION_IDS]).toEqual(['mq_drivers', 'mq_range_strength', 'mq_position', 'mq_texture']);
    expect([...MICRO_QUESTION_OPTIONS.mq_drivers]).toEqual(['valor', 'pot_odds', 'fold_equity']);
    expect([...MICRO_QUESTION_OPTIONS.mq_range_strength]).toEqual(['fuerte', 'medio', 'debil']);
    expect([...MICRO_QUESTION_OPTIONS.mq_position]).toEqual(['favorece', 'perjudica', 'neutral']);
    expect([...MICRO_QUESTION_OPTIONS.mq_texture]).toEqual(['hero', 'villain', 'neutral']);
  });
});

describe('expectedMicroOption — mapeo exacto desde campos del spot', () => {
  const baseSpot = {
    id: 'x::v0',
    expectedDriver: 'pot_odds',
    villainRangeTier: 'medio',
    positionAdvantage: 'favorece',
    rangeAdvantageBoard: 'hero',
  } as unknown as Spot;

  it('cada familia lee su campo correspondiente', () => {
    const conceptOf = (microQuestionId: string) => ({ microQuestionId }) as Pick<ConceptDefinition, 'microQuestionId'>;
    expect(expectedMicroOption(conceptOf('mq_drivers'), baseSpot)).toEqual({
      microQuestionId: 'mq_drivers',
      expectedOptionId: 'pot_odds',
    });
    expect(expectedMicroOption(conceptOf('mq_range_strength'), baseSpot)).toEqual({
      microQuestionId: 'mq_range_strength',
      expectedOptionId: 'medio',
    });
    expect(expectedMicroOption(conceptOf('mq_position'), baseSpot)).toEqual({
      microQuestionId: 'mq_position',
      expectedOptionId: 'favorece',
    });
    expect(expectedMicroOption(conceptOf('mq_texture'), baseSpot)).toEqual({
      microQuestionId: 'mq_texture',
      expectedOptionId: 'hero',
    });
  });

  it('lanza si la familia es desconocida, falta el campo o el valor no es opción', () => {
    const conceptOf = (microQuestionId: string) => ({ microQuestionId }) as Pick<ConceptDefinition, 'microQuestionId'>;
    expect(() => expectedMicroOption(conceptOf('mq_otra'), baseSpot)).toThrow(/desconocido/);
    const withoutDriver = { ...baseSpot, expectedDriver: undefined } as unknown as Spot;
    expect(() => expectedMicroOption(conceptOf('mq_drivers'), withoutDriver)).toThrow(/sin campo/);
    const invalidTier = { ...baseSpot, villainRangeTier: 'inmenso' } as unknown as Spot;
    expect(() => expectedMicroOption(conceptOf('mq_range_strength'), invalidTier)).toThrow(/no es opción/);
  });
});
