// Schemas zod de todos los contratos de dominio (§3.2 del plan maestro) y `parseCurriculum`.
// `parseCurriculum` falla con un error descriptivo que incluye el path zod de cada problema.

import { z } from 'zod';
import type { CurriculumFile } from './types';

const CARD_RE = /^[2-9TJQKA][shdc]$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const cardSchema = z
  .string()
  .regex(CARD_RE, 'Carta inválida (esperado rango 2..9,T,J,Q,K,A + palo s,h,d,c)');

export const streetSchema = z.enum(['preflop', 'flop', 'turn', 'river']);
export const profileIdSchema = z.enum(['base', 'calling_station', 'nit']);
export const buttonIdSchema = z.enum(['fold', 'call', 'bet33', 'bet75', 'raise']);
export const sourceTypeSchema = z.enum(['regla', 'regla_probabilidad', 'ajuste_supuesto']);
export const gradeSchema = z.enum(['optimal', 'acceptable', 'suboptimal']);
export const coverageSchema = z.enum(['en_arbol', 'fuera_de_arbol']);
export const positionSchema = z.enum(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
export const textureClassSchema = z.enum(['seca', 'mojada', 'mixta']);
export const errorCategorySchema = z.enum(['overfold', 'overcall', 'overaggression', 'sizing']).nullable();
export const metricKeySchema = z.enum(['equity', 'potOdds', 'spr']);
export const equityMethodSchema = z.enum(['exact', 'mc']);
export const scoreSchema = z.union([z.literal(0), z.literal(0.85), z.literal(1)]);
export const themeGroupSchema = z.enum(['preflop', 'pot_odds_outs', 'spr', 'cbet_texturas', 'turn_river']);
export const difficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);

const EXPECTED_SCORE_BY_GRADE: Record<'optimal' | 'acceptable' | 'suboptimal', 0 | 0.85 | 1> = {
  optimal: 1,
  acceptable: 0.85,
  suboptimal: 0,
};

export const metricBadgeSchema = z
  .object({
    key: metricKeySchema,
    label: z.string().min(1),
    display: z.string().min(1),
    value: z.number().finite(),
  })
  .strict();

export const buttonOutcomeSchema = z
  .object({
    button: buttonIdSchema,
    enabled: z.boolean(),
    disabledReason: z.string().min(1).optional(),
    pokerAmountBB: z.number().finite().optional(),
    sublabel: z.string().min(1),
    coverage: coverageSchema.optional(),
    grade: gradeSchema.optional(),
    score: scoreSchema.optional(),
    isBest: z.boolean().optional(),
    offTreeNoticeCopyId: z.string().min(1).optional(),
  })
  .strict()
  .superRefine((o, ctx) => {
    if (!o.enabled) {
      if (o.disabledReason === undefined || o.disabledReason.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['disabledReason'],
          message: `botón deshabilitado "${o.button}" requiere disabledReason no vacío`,
        });
      }
      return;
    }
    if (o.coverage === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['coverage'],
        message: `botón habilitado "${o.button}" requiere coverage`,
      });
      return;
    }
    if (o.coverage === 'en_arbol') {
      if (o.grade === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['grade'],
          message: `botón habilitado en árbol "${o.button}" requiere grade`,
        });
      }
      if (o.score === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['score'],
          message: `botón habilitado en árbol "${o.button}" requiere score`,
        });
      }
      if (o.grade !== undefined && o.score !== undefined && EXPECTED_SCORE_BY_GRADE[o.grade] !== o.score) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['score'],
          message: `score ${o.score} no corresponde al grade "${o.grade}" del botón "${o.button}"`,
        });
      }
    }
    if (o.coverage === 'fuera_de_arbol' && (o.offTreeNoticeCopyId === undefined || o.offTreeNoticeCopyId.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['offTreeNoticeCopyId'],
        message: `botón fuera de árbol "${o.button}" requiere offTreeNoticeCopyId`,
      });
    }
  });

export const foldEquityAssumptionSchema = z
  .object({
    minFoldPct: z.number().min(0).max(1),
    potBB: z.number().finite().positive(),
    riskBB: z.number().finite().positive(),
    feBreakeven: z.number().min(0).max(1),
    copyId: z.string().min(1),
  })
  .strict();

const buttonOverrideSchema = z
  .object({
    grade: gradeSchema.optional(),
    score: scoreSchema.optional(),
    isBest: z.boolean().optional(),
  })
  .strict();

export const profileAdjustmentSchema = z
  .object({
    profile: z.enum(['calling_station', 'nit']),
    villainRange: z.string().min(1),
    equity: z.number().min(0).max(1),
    method: equityMethodSchema,
    samples: z.number().int().min(1),
    ci95Low: z.number().min(0).max(1),
    ci95High: z.number().min(0).max(1),
    sourceType: z.literal('ajuste_supuesto'),
    buttonOverrides: z.record(buttonIdSchema, buttonOverrideSchema),
  })
  .strict();

export const microQuestionRefSchema = z
  .object({
    microQuestionId: z.string().min(1),
    expectedOptionId: z.string().min(1),
  })
  .strict();

const profilesSchema = z
  .object({
    calling_station: profileAdjustmentSchema.optional(),
    nit: profileAdjustmentSchema.optional(),
  })
  .strict();

function boardLengthForStreet(street: 'preflop' | 'flop' | 'turn' | 'river'): number {
  switch (street) {
    case 'preflop':
      return 0;
    case 'flop':
      return 3;
    case 'turn':
      return 4;
    case 'river':
      return 5;
  }
}

export const spotSchema = z
  .object({
    id: z.string().min(1),
    conceptId: z.string().min(1),
    variantIndex: z.number().int().min(0).max(11),
    seed: z.number().int().min(0).max(0xffffffff),
    nSimulations: z.number().int().min(1),
    sourceType: sourceTypeSchema,
    ruleId: z.string().min(1),
    ruleParams: z.record(z.union([z.number(), z.string()])),
    foldEquityAssumption: foldEquityAssumptionSchema.optional(),
    heroHand: z.tuple([cardSchema, cardSchema]),
    board: z.array(cardSchema).max(5),
    street: streetSchema,
    heroPosition: positionSchema,
    villainPosition: positionSchema,
    potTotalAtDecisionBB: z.number().finite().positive(),
    callAmountBB: z.number().finite().min(0),
    effectiveStackBB: z.number().finite().positive(),
    scriptHistory: z.array(z.string().min(1)),
    villainRange: z.string().min(1),
    villainRangeLabelCopyId: z.string().min(1),
    textureClass: textureClassSchema,
    rangeAdvantageBoard: z.enum(['hero', 'villain', 'neutral']),
    expectedDriver: z.enum(['valor', 'pot_odds', 'fold_equity']).optional(),
    villainRangeTier: z.enum(['fuerte', 'medio', 'debil']).optional(),
    positionAdvantage: z.enum(['favorece', 'perjudica', 'neutral']).optional(),
    allowedProfiles: z.array(profileIdSchema).min(1),
    initialProfile: profileIdSchema,
    profiles: profilesSchema,
    equity: z.number().min(0).max(1),
    method: equityMethodSchema,
    samples: z.number().int().min(1),
    ci95Low: z.number().min(0).max(1),
    ci95High: z.number().min(0).max(1),
    potOddsRequired: z.number().min(0).max(1),
    spr: z.number().min(0),
    evCallShowdownBB: z.number().finite(),
    buttonOutcomes: z.array(buttonOutcomeSchema).length(5),
    metricsPriority: z.array(metricKeySchema).min(1).max(3),
    motivoCopyId: z.string().min(1),
    consecuenciaCopyId: z.string().min(1),
    difficulty: difficultySchema,
  })
  .strict()
  .superRefine((s, ctx) => {
    const expectedBoardLen = boardLengthForStreet(s.street);
    if (s.board.length !== expectedBoardLen) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['board'],
        message: `board tiene ${s.board.length} cartas pero street "${s.street}" exige ${expectedBoardLen}`,
      });
    }
    const seen = new Set<string>([s.heroHand[0], s.heroHand[1]]);
    if (seen.size !== 2) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['heroHand'], message: 'heroHand repite carta' });
    }
    for (let i = 0; i < s.board.length; i++) {
      const c = s.board[i];
      if (seen.has(c)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['board', i],
          message: `carta "${c}" duplicada entre heroHand y board`,
        });
      }
      seen.add(c);
    }
    if (s.street === 'preflop' && s.textureClass !== 'mixta') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['textureClass'],
        message: 'preflop exige textureClass "mixta"',
      });
    }
    if (s.street !== 'preflop' && s.textureClass === 'mixta' && s.ruleId !== 'R_RANGE_TEXTURE') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['textureClass'],
        message: 'spot postflop no puede declarar textureClass "mixta" fuera de R_RANGE_TEXTURE',
      });
    }
    if (!(s.callAmountBB < s.effectiveStackBB)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['callAmountBB'],
        message: `nodo all-in prohibido: callAmountBB (${s.callAmountBB}) debe ser < effectiveStackBB (${s.effectiveStackBB})`,
      });
    }
    if (s.method === 'mc' && s.samples !== s.nSimulations) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['samples'],
        message: `method "mc" exige samples === nSimulations (${s.samples} vs ${s.nSimulations})`,
      });
    }
    if (s.method === 'exact' && (s.ci95Low !== s.equity || s.ci95High !== s.equity)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ci95Low'],
        message: 'method "exact" exige ci95Low === ci95High === equity',
      });
    }
    if (s.ci95Low > s.equity + 1e-12 || s.ci95High < s.equity - 1e-12) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ci95Low'],
        message: 'intervalo ci95 debe contener a equity',
      });
    }
    const buttons = s.buttonOutcomes.map((o) => o.button);
    if (new Set(buttons).size !== 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['buttonOutcomes'],
        message: `buttonOutcomes debe cubrir los 5 botones exactamente una vez (recibió: ${buttons.join(',')})`,
      });
    }
    if (!s.allowedProfiles.includes(s.initialProfile)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['initialProfile'],
        message: `initialProfile "${s.initialProfile}" no está en allowedProfiles`,
      });
    }
    for (const key of ['calling_station', 'nit'] as const) {
      const adj = s.profiles[key];
      if (adj !== undefined) {
        if (!s.allowedProfiles.includes(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['profiles', key],
            message: `profiles.${key} presente pero "${key}" no está en allowedProfiles`,
          });
        }
        if (adj.profile !== key) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['profiles', key, 'profile'],
            message: `profiles.${key}.profile debe ser "${key}"`,
          });
        }
      } else if (s.allowedProfiles.includes(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['profiles', key],
          message: `allowedProfiles incluye "${key}" pero profiles.${key} está vacío`,
        });
      }
    }
  });

export const lessonSlotSchema = z
  .object({
    slotIndex: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
      z.literal(7),
      z.literal(8),
      z.literal(9),
    ]),
    conceptId: z.string().min(1),
    hasMicroQuestion: z.boolean(),
  })
  .strict();

export const lessonDefinitionSchema = z
  .object({
    id: z.string().min(1),
    unitId: z.string().min(1),
    order: z.number().int().min(1).max(12),
    titleCopyId: z.string().min(1),
    themeGroup: themeGroupSchema,
    conceptIds: z.array(z.string().min(1)).min(2).max(3),
    slots: z.array(lessonSlotSchema).length(9),
  })
  .strict()
  .superRefine((l, ctx) => {
    for (let i = 0; i < l.slots.length; i++) {
      const slot = l.slots[i];
      if (slot.slotIndex !== i + 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['slots', i, 'slotIndex'],
          message: `slot ${i} debe tener slotIndex ${i + 1} (recibió ${slot.slotIndex})`,
        });
      }
      const shouldHaveMicro = slot.slotIndex === 3 || slot.slotIndex === 6 || slot.slotIndex === 9;
      if (slot.hasMicroQuestion !== shouldHaveMicro) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['slots', i, 'hasMicroQuestion'],
          message: `hasMicroQuestion debe ser ${String(shouldHaveMicro)} en slot ${slot.slotIndex}`,
        });
      }
      if (!l.conceptIds.includes(slot.conceptId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['slots', i, 'conceptId'],
          message: `slot ${slot.slotIndex} referencia "${slot.conceptId}" fuera de lesson.conceptIds`,
        });
      }
    }
    for (const cid of l.conceptIds) {
      if (!l.slots.some((s) => s.conceptId === cid)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['conceptIds'],
          message: `conceptId "${cid}" no aparece en ningún slot de la lección`,
        });
      }
    }
    if (new Set(l.conceptIds).size !== l.conceptIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['conceptIds'],
        message: 'conceptIds de la lección contiene duplicados',
      });
    }
  });

export const curationExpectationSchema = z
  .object({
    expectOptimalButton: buttonIdSchema.optional(),
    expectAcceptableButtons: z.array(buttonIdSchema).optional(),
  })
  .strict();

export const variantSpecSchema = z
  .object({
    variantIndex: z.number().int().min(0).max(11),
    params: z.record(z.union([z.string(), z.number(), z.array(z.string())])),
    curationExpectation: curationExpectationSchema.optional(),
  })
  .strict();

export const conceptDefinitionSchema = z
  .object({
    id: z.string().min(1),
    titleCopyId: z.string().min(1),
    themeGroup: themeGroupSchema,
    ruleId: z.string().min(1),
    microQuestionId: z.string().min(1),
    variantSpecs: z.array(variantSpecSchema).length(12),
  })
  .strict()
  .superRefine((c, ctx) => {
    for (let i = 0; i < c.variantSpecs.length; i++) {
      if (c.variantSpecs[i].variantIndex !== i) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['variantSpecs', i, 'variantIndex'],
          message: `variantSpecs[${i}] debe tener variantIndex ${i}`,
        });
      }
    }
  });

export const curriculumFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    generatedBy: z.string().min(1),
    lessons: z.array(lessonDefinitionSchema).length(12),
    concepts: z.array(conceptDefinitionSchema).length(34),
    spots: z.array(spotSchema).length(408),
  })
  .strict()
  .superRefine((c, ctx) => {
    const lessonIds = new Set<string>();
    for (let i = 0; i < c.lessons.length; i++) {
      const id = c.lessons[i].id;
      if (lessonIds.has(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lessons', i, 'id'],
          message: `lesson.id duplicado: "${id}"`,
        });
      }
      lessonIds.add(id);
    }
    const conceptIds = new Set<string>();
    for (let i = 0; i < c.concepts.length; i++) {
      const id = c.concepts[i].id;
      if (conceptIds.has(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['concepts', i, 'id'],
          message: `concept.id duplicado: "${id}"`,
        });
      }
      conceptIds.add(id);
    }
    const spotIds = new Set<string>();
    for (let i = 0; i < c.spots.length; i++) {
      const id = c.spots[i].id;
      if (spotIds.has(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['spots', i, 'id'],
          message: `spot.id duplicado: "${id}"`,
        });
      }
      spotIds.add(id);
    }
  });

export const decisionRecordSchema = z
  .object({
    id: z.string().min(1),
    sessionId: z.string().min(1),
    mode: z.enum(['lesson', 'lesson_review', 'srs', 'drill']),
    lessonId: z.string().min(1).optional(),
    conceptId: z.string().min(1),
    spotId: z.string().min(1),
    variantIndex: z.number().int().min(0).max(11),
    ruleId: z.string().min(1),
    timestamp: z.number().finite(),
    profile: profileIdSchema,
    position: positionSchema,
    street: streetSchema,
    textureClass: textureClassSchema,
    errorCategory: errorCategorySchema,
    leakGroupKey: z.string().min(1),
    chosenButton: buttonIdSchema,
    bestButtons: z.array(buttonIdSchema),
    grade: gradeSchema,
    score: scoreSchema,
    difficulty: difficultySchema,
    isFirstAttempt: z.boolean(),
    coverage: coverageSchema,
    xpAwarded: z.number().int(),
    elapsedMs: z.number().min(0),
    microQuestion: z.enum(['correct', 'wrong', 'skipped', 'none']),
    markedForReview: z.boolean(),
    seal: sourceTypeSchema,
    equity: z.number().min(0).max(1),
    potOdds: z.number().min(0).max(1),
    spr: z.number().min(0),
    datasetHash: z.string().min(1),
  })
  .strict();

export const srsRecordSchema = z
  .object({
    conceptId: z.string().min(1),
    fsrsCard: z.unknown(),
    dueMs: z.number().finite(),
    lastVariantId: z.string().nullable(),
    reviewCount: z.number().int().min(0),
    marked: z.boolean(),
  })
  .strict();

export const streakStateSchema = z
  .object({
    currentStreak: z.number().int().min(0),
    longestStreak: z.number().int().min(0),
    lastActiveDate: z.string().regex(DATE_RE, 'fecha YYYY-MM-DD inválida').nullable(),
    freezes: z.number().int().min(0).max(2),
    activityDates: z.array(z.string().regex(DATE_RE, 'fecha YYYY-MM-DD inválida')).max(400),
  })
  .strict()
  .superRefine((s, ctx) => {
    const unique = new Set(s.activityDates);
    if (unique.size !== s.activityDates.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['activityDates'],
        message: 'activityDates contiene fechas duplicadas',
      });
    }
    const sorted = [...s.activityDates].sort();
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i] !== s.activityDates[i]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['activityDates'],
          message: 'activityDates debe estar ordenado ascendente',
        });
        break;
      }
    }
    if (s.currentStreak > s.longestStreak) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['currentStreak'],
        message: 'currentStreak no puede superar longestStreak',
      });
    }
  });

/** Parsea y valida un currículo completo; lanza Error con paths zod si algo no cumple el contrato. */
export function parseCurriculum(json: unknown): CurriculumFile {
  const result = curriculumFileSchema.safeParse(json);
  if (!result.success) {
    const issues = result.error.issues;
    const details = issues
      .slice(0, 20)
      .map((issue) => `${issue.path.length > 0 ? issue.path.join('.') : '(root)'}: ${issue.message}`)
      .join(' | ');
    throw new Error(`Currículo inválido (${issues.length} problemas): ${details}`);
  }
  return result.data as CurriculumFile;
}
