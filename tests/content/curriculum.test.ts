import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { initEquityEngine } from '../../src/engine/index';
import { fnv1a32 } from '../../src/engine/rng';
import { parseCurriculum } from '../../src/domain/schema';
import type { CurriculumFile } from '../../src/domain/types';
import { expectedMicroOption } from '../../src/content/curriculum/copyIds';
import { validateCurriculum } from '../../scripts/validate-content';
import type { RfiChartsFile } from '../../src/content/curriculum/preflopRules';

const curriculumPath = new URL('../../src/content/generated/curriculum.json', import.meta.url);
const manifestPath = new URL('../../src/content/generated/curriculum.manifest.json', import.meta.url);
const rfiPath = new URL('../../src/content/generated/rfi-charts.json', import.meta.url);

const curriculumText = readFileSync(curriculumPath, 'utf8');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
  sha256: string;
  counts: { lessons: number; concepts: number; spots: number };
  sealCounts: Record<string, number>;
};
const rfiCharts = JSON.parse(readFileSync(rfiPath, 'utf8')) as RfiChartsFile;
const curriculum: CurriculumFile = parseCurriculum(JSON.parse(curriculumText));

const LESSON_IDS = [
  'u1-l1-manos-y-posicion',
  'u1-l2-apertura-por-posicion',
  'u1-l3-defensa-y-3bet',
  'u2-l4-pot-odds',
  'u2-l5-outs-y-equity',
  'u2-l6-spr-y-compromiso',
  'u3-l7-rango-y-textura',
  'u3-l8-cbet-valor-y-bluff',
  'u3-l9-defensa-postflop',
  'u3-l10-turn-y-river-acotado',
  'u4-l11-calling-station',
  'u4-l12-nit',
];

const CONCEPT_IDS = [
  'c-manos-premium', 'c-manos-jugables', 'c-manos-descarte',
  'c-rfi-utg-hj', 'c-rfi-co-btn', 'c-rfi-sb',
  'c-call-vs-open', 'c-3bet-valor-bluff', 'c-fold-vs-3bet',
  'c-pot-odds-call-claro', 'c-pot-odds-fold-claro', 'c-pot-odds-zona-limite',
  'c-outs-color', 'c-outs-escalera-dirty', 'c-regla-dos-y-cuatro',
  'c-spr-bajo-valor', 'c-spr-alto-cautela', 'c-spr-compromiso',
  'c-ventaja-rango-board-seco', 'c-board-mojado-equity', 'c-tamano-segun-textura',
  'c-cbet-valor-seco', 'c-cbet-bluff-seco', 'c-cbet-mojada-proteccion',
  'c-defensa-cbet-por-odds', 'c-bluff-catcher-acotado', 'c-subir-por-valor-vs-odds',
  'c-turn-valor-delgado', 'c-turn-fold-a-odds', 'c-river-call-exacto',
  'c-cs-valor-moderado', 'c-cs-menos-bluff',
  'c-nit-presion-en-su-rango', 'c-nit-respeto-a-su-valor',
];

describe('content/curriculum.json — estructura y contratos', () => {
  it('tiene exactamente 12 lecciones, 34 conceptos y 408 spots', () => {
    expect(curriculum.lessons).toHaveLength(12);
    expect(curriculum.concepts).toHaveLength(34);
    expect(curriculum.spots).toHaveLength(408);
    expect(curriculum.lessons.map((l) => l.id)).toEqual(LESSON_IDS);
    expect(curriculum.concepts.map((c) => c.id)).toEqual(CONCEPT_IDS);
  });

  it('cada lección tiene 9 slots con micro-pregunta exactamente en 3, 6 y 9', () => {
    for (const lesson of curriculum.lessons) {
      expect(lesson.slots, lesson.id).toHaveLength(9);
      expect(lesson.slots.map((s) => s.slotIndex), lesson.id).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      const microSlots = lesson.slots.filter((s) => s.hasMicroQuestion).map((s) => s.slotIndex);
      expect(microSlots, lesson.id).toEqual([3, 6, 9]);
      for (const slot of lesson.slots) {
        expect(lesson.conceptIds, `${lesson.id} slot ${slot.slotIndex}`).toContain(slot.conceptId);
      }
      if (lesson.order <= 10) {
        expect(lesson.conceptIds, lesson.id).toHaveLength(3);
        expect(lesson.slots.map((s) => s.conceptId)).toEqual([
          lesson.conceptIds[0], lesson.conceptIds[1], lesson.conceptIds[2],
          lesson.conceptIds[0], lesson.conceptIds[1], lesson.conceptIds[2],
          lesson.conceptIds[0], lesson.conceptIds[1], lesson.conceptIds[2],
        ]);
      } else {
        expect(lesson.conceptIds, lesson.id).toHaveLength(2);
        expect(lesson.slots.map((s) => s.conceptId)).toEqual([
          lesson.conceptIds[0], lesson.conceptIds[1], lesson.conceptIds[0], lesson.conceptIds[1],
          lesson.conceptIds[0], lesson.conceptIds[1], lesson.conceptIds[0], lesson.conceptIds[1],
          lesson.conceptIds[0],
        ]);
      }
    }
  });

  it('los conceptIds de lecciones no se solapan y cubren los 34 conceptos', () => {
    const seen = new Map<string, string>();
    for (const lesson of curriculum.lessons) {
      for (const cid of lesson.conceptIds) {
        expect(seen.has(cid), `${cid} repetido en ${seen.get(cid)} y ${lesson.id}`).toBe(false);
        seen.set(cid, lesson.id);
      }
    }
    expect(seen.size).toBe(34);
  });

  it('conteos por unidad exactos: U1=108, U2=108, U3=144, U4=48', () => {
    const lessonById = new Map(curriculum.lessons.map((l) => [l.id, l]));
    const conceptLesson = new Map<string, string>();
    for (const lesson of curriculum.lessons) {
      for (const cid of lesson.conceptIds) conceptLesson.set(cid, lesson.id);
    }
    const counts: Record<string, number> = {};
    for (const spot of curriculum.spots) {
      const lessonId = conceptLesson.get(spot.conceptId);
      expect(lessonId, spot.id).toBeDefined();
      const unitId = lessonById.get(lessonId as string)?.unitId;
      expect(unitId, spot.id).toBeDefined();
      counts[unitId as string] = (counts[unitId as string] ?? 0) + 1;
    }
    expect(counts).toEqual({ u1: 108, u2: 108, u3: 144, u4: 48 });
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(408);
  });

  it('cada concepto tiene 12 variantes con spot.id y seed deterministas', () => {
    const byConcept = new Map<string, string[]>();
    for (const spot of curriculum.spots) {
      const list = byConcept.get(spot.conceptId) ?? [];
      list.push(spot.id);
      byConcept.set(spot.conceptId, list);
      expect(spot.id).toBe(`${spot.conceptId}::v${spot.variantIndex}`);
      expect(spot.seed).toBe(fnv1a32(`${spot.conceptId}:${spot.variantIndex}`));
    }
    expect(byConcept.size).toBe(34);
    for (const concept of curriculum.concepts) {
      expect(concept.variantSpecs).toHaveLength(12);
      expect(byConcept.get(concept.id)).toHaveLength(12);
    }
    expect(new Set(curriculum.spots.map((s) => s.id)).size).toBe(408);
  });

  it('todos los spots tienen los campos de micro-pregunta y expectedMicroOption no lanza', () => {
    const conceptById = new Map(curriculum.concepts.map((c) => [c.id, c]));
    for (const spot of curriculum.spots) {
      expect(spot.expectedDriver, spot.id).toBeDefined();
      expect(spot.villainRangeTier, spot.id).toBeDefined();
      expect(spot.positionAdvantage, spot.id).toBeDefined();
      expect(spot.rangeAdvantageBoard, spot.id).toBeDefined();
      const concept = conceptById.get(spot.conceptId);
      expect(concept, spot.id).toBeDefined();
      const ref = expectedMicroOption(concept as (typeof curriculum.concepts)[number], spot);
      expect(ref.microQuestionId).toBe((concept as (typeof curriculum.concepts)[number]).microQuestionId);
      expect(ref.expectedOptionId.length).toBeGreaterThan(0);
    }
  });

  it('cobertura postflop >= 250 spots y >= 30 spots con perfiles poblados', () => {
    const postflop = curriculum.spots.filter((s) => s.street !== 'preflop');
    expect(postflop.length).toBeGreaterThanOrEqual(250);
    expect(postflop.length).toBe(300);
    const withProfiles = curriculum.spots.filter(
      (s) => s.profiles.calling_station !== undefined || s.profiles.nit !== undefined,
    );
    expect(withProfiles.length).toBeGreaterThanOrEqual(30);
    expect(withProfiles.length).toBe(192);
    for (const spot of withProfiles) {
      for (const adj of [spot.profiles.calling_station, spot.profiles.nit]) {
        if (!adj) continue;
        expect(adj.sourceType).toBe('ajuste_supuesto');
        expect(adj.villainRange).not.toBe(spot.villainRange);
        expect(adj.equity).toBeGreaterThanOrEqual(0);
        expect(adj.equity).toBeLessThanOrEqual(1);
      }
    }
  });

  it('L11/L12: los 24 concepto-variantes tienen el perfil principal con rango distinto al base', () => {
    const l11 = curriculum.spots.filter((s) =>
      ['c-cs-valor-moderado', 'c-cs-menos-bluff'].includes(s.conceptId),
    );
    const l12 = curriculum.spots.filter((s) =>
      ['c-nit-presion-en-su-rango', 'c-nit-respeto-a-su-valor'].includes(s.conceptId),
    );
    expect(l11).toHaveLength(24);
    expect(l12).toHaveLength(24);
    for (const spot of l11) {
      expect(spot.allowedProfiles).toEqual(['base', 'calling_station']);
      expect(spot.profiles.calling_station, spot.id).toBeDefined();
      expect(spot.profiles.calling_station?.villainRange, spot.id).not.toBe(spot.villainRange);
      expect(spot.profiles.nit, spot.id).toBeUndefined();
    }
    for (const spot of l12) {
      expect(spot.allowedProfiles).toEqual(['base', 'nit']);
      expect(spot.profiles.nit, spot.id).toBeDefined();
      expect(spot.profiles.nit?.villainRange, spot.id).not.toBe(spot.villainRange);
      expect(spot.profiles.calling_station, spot.id).toBeUndefined();
    }
  });

  it('L10 c-river-call-exacto: 12 variantes river, method exact y ci95Low === ci95High', () => {
    const riverSpots = curriculum.spots.filter((s) => s.conceptId === 'c-river-call-exacto');
    expect(riverSpots).toHaveLength(12);
    for (const spot of riverSpots) {
      expect(spot.street, spot.id).toBe('river');
      expect(spot.board, spot.id).toHaveLength(5);
      expect(spot.method, spot.id).toBe('exact');
      expect(spot.ci95Low, spot.id).toBe(spot.equity);
      expect(spot.ci95High, spot.id).toBe(spot.equity);
      expect(spot.ruleId, spot.id).toBe('R_RIVER_EXACT');
    }
  });

  it('no contiene la cadena prohibida GTO', () => {
    expect(curriculumText.includes('GTO')).toBe(false);
    expect(JSON.stringify(curriculum.spots).includes('GTO')).toBe(false);
  });

  it('SHA-256 del archivo en disco coincide con curriculum.manifest.json', () => {
    const hash = createHash('sha256').update(readFileSync(curriculumPath)).digest('hex');
    expect(manifest.sha256).toBe(hash);
    expect(manifest.counts).toEqual({ lessons: 12, concepts: 34, spots: 408 });
    expect(manifest.sealCounts).toEqual({ regla: 108, regla_probabilidad: 300, ajuste_supuesto: 336 });
  });
});

describe('content/curriculum.json — validador CI completo', () => {
  beforeAll(async () => {
    await initEquityEngine();
  });

  it('validateCurriculum devuelve ok:true y errors.length===0 sobre el archivo real', () => {
    const result = validateCurriculum(curriculum, rfiCharts);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.stats).toMatchObject({
      lessons: 12,
      concepts: 34,
      spots: 408,
      postflopSpots: 300,
      spotsWithProfiles: 192,
      profileAdjustments: 336,
    });
    expect(result.stats.unitSpotCounts).toEqual({ u1: 108, u2: 108, u3: 144, u4: 48 });
    expect(result.stats.sealCounts).toEqual({ regla: 108, regla_probabilidad: 300, ajuste_supuesto: 336 });
  }, 120000);
});
