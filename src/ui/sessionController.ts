// T7 (ani-frontend) — Controlador de sesión: estado de la app, corridas de lección/drill/SRS,
// registro de decisiones, XP, racha, SRS y descripción de fugas.
// Lógica pura/testeable separada de JSX: no importa React ni toca el DOM.
//
// Decisiones declaradas (para que QA pueda auditarlas):
//  - `isFirstAttempt`: en `lesson`/`drill` es true solo la primera evaluación de ese `slotIndex`
//    dentro de la corrida; en `lesson_review` siempre false; en `srs` es el primer intento de esa
//    tarjeta en la sesión (el plan pide XP de SRS en el primer intento del día por tarjeta y
//    `xpForDecision` solo paga SRS con `isFirstAttempt === true`; el registro queda con
//    `mode: 'srs'`, así que ni `computeWindowedSkill` ni el repaso de lección lo mezclan).
//  - `off_tree`: no se guarda en `decision_log`, no otorga XP, no toca SRS ni habilidad.
//  - La lección queda COMPLETADA al responder los 9 slots (`finalizeLesson`); el repaso final es
//    gratis, opcional y nunca un peaje (el botón «Salir del repaso» cierra sin penalización).
//  - Un `conceptId` tiene 1 sola tarjeta SRS: si hubo `suboptimal` en la lección prevalece `Again`;
//    los conceptos acertados se agendan con `Good` recién al completar la lección.

import { z } from 'zod';
import curriculumRaw from '../content/generated/curriculum.json?raw';
import manifestRaw from '../content/generated/curriculum.manifest.json?raw';
import { expectedMicroOption } from '../content/curriculum/copyIds';
import { parseCurriculum, streakStateSchema } from '../domain/schema';
import type {
  ButtonId,
  ButtonOutcome,
  CurriculumFile,
  DecisionRecord,
  Grade,
  MicroQuestionRef,
  ProfileId,
  Score,
  SrsRecord,
  Spot,
  StreakState,
} from '../domain/types';
import { createMulberry32, fnv1a32, shuffleInPlace } from '../engine/rng';
import { buildLeakGroupKey, deriveErrorCategory, type LeakGroup } from '../progress/leaks';
import {
  applyActivityDay,
  createInitialStreakState,
  isStreakActiveSession,
  previewStreakAtDate,
} from '../progress/streak';
import { canAwardLessonCompletionXp, canAwardMicroBonus, xpForDecision } from '../progress/xp';
import { createSrsCard, gradeSrsCard } from '../srs/scheduler';
import {
  buildEndOfLessonQueue,
  getDueSrsCards,
  markConceptForReview,
  pickReviewVariant,
} from '../srs/reviewQueue';
import { META_KEYS, type StoragePort } from '../storage/types';

// ---------------------------------------------------------------------------
// Currículo y manifiesto (datos ya validados por T3; se parsean una sola vez)
// ---------------------------------------------------------------------------

export const CURRICULUM: CurriculumFile = parseCurriculum(JSON.parse(curriculumRaw));

interface CurriculumManifestLike {
  sha256: string;
  counts: { lessons: number; concepts: number; spots: number };
}

export const MANIFEST: CurriculumManifestLike = JSON.parse(manifestRaw) as CurriculumManifestLike;

/** Hash del dataset vigente: se guarda en `kv_meta.datasetHash` y en cada `DecisionRecord`. */
export const DATASET_HASH: string = MANIFEST.sha256;

/** Espejo en localStorage del flag `onboarded` para lectura síncrona inicial sin parpadeo. */
export const ONBOARDED_STORAGE_KEY = 'poker_trainer_onboarded_v1';

export const LESSON_SLOT_COUNT = 9;
export const DRILL_SIZE = 6;
export const LESSON_COMPLETION_XP = 10;

// ---------------------------------------------------------------------------
// Fechas locales (nunca `toISOString()`: en Argentina el día UTC cambia a las 21:00)
// ---------------------------------------------------------------------------

/** `YYYY-MM-DD` con año/mes/día LOCALES del dispositivo. */
export function toLocalISODate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayLocalISO(nowMs: number): string {
  return toLocalISODate(new Date(nowMs));
}

// ---------------------------------------------------------------------------
// Estado de la app
// ---------------------------------------------------------------------------

export interface LessonProgressEntry {
  completedCount: number;
  bestScorePct: number;
  lastCompletedDate: string;
}

export interface MetaState {
  onboarded: boolean;
  streakState: StreakState;
  lessonProgress: Record<string, LessonProgressEntry>;
  totalXp: number;
  dailyConceptMicroBonus: Record<string, string[]>;
  lessonRunCounters: Record<string, number>;
  datasetHash: string;
}

export interface AppState {
  meta: MetaState;
  records: DecisionRecord[];
  srsCards: SrsRecord[];
}

const dateISOSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const lessonProgressEntrySchema = z
  .object({
    completedCount: z.number().int().min(0),
    bestScorePct: z.number().finite(),
    lastCompletedDate: dateISOSchema,
  })
  .strict();
const lessonProgressSchema = z.record(lessonProgressEntrySchema);
const dailyMicroBonusSchema = z.record(z.array(z.string()));
const runCountersSchema = z.record(z.number().int().min(0));

function parseStreakState(raw: unknown): StreakState {
  const parsed = streakStateSchema.safeParse(raw);
  return parsed.success ? (parsed.data as StreakState) : createInitialStreakState();
}

function parseLessonProgress(raw: unknown): Record<string, LessonProgressEntry> {
  const parsed = lessonProgressSchema.safeParse(raw);
  return parsed.success ? parsed.data : {};
}

function parseDailyMicroBonus(raw: unknown): Record<string, string[]> {
  const parsed = dailyMicroBonusSchema.safeParse(raw);
  return parsed.success ? parsed.data : {};
}

function parseRunCounters(raw: unknown): Record<string, number> {
  const parsed = runCountersSchema.safeParse(raw);
  return parsed.success ? parsed.data : {};
}

function parseTotalXp(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? Math.trunc(raw) : 0;
}

export function createEmptyAppState(): AppState {
  return {
    meta: {
      onboarded: false,
      streakState: createInitialStreakState(),
      lessonProgress: {},
      totalXp: 0,
      dailyConceptMicroBonus: {},
      lessonRunCounters: {},
      datasetHash: DATASET_HASH,
    },
    records: [],
    srsCards: [],
  };
}

/**
 * Carga el estado completo desde `storage`:
 *  - lee meta (`onboarded`, `streakState`, `lessonProgress`, `totalXp`, `dailyConceptMicroBonus`,
 *    `lessonRunCounters`, `datasetHash`), registros y tarjetas SRS;
 *  - reconcilia la racha al día local actual con `previewStreakAtDate` y la persiste si cambió;
 *  - actualiza `kv_meta.datasetHash` al hash del manifiesto vigente.
 */
export async function loadAppState(storage: StoragePort, nowMs: number): Promise<AppState> {
  const [
    onboardedRaw,
    streakRaw,
    lessonProgressRaw,
    totalXpRaw,
    dailyRaw,
    countersRaw,
    datasetHashRaw,
    records,
    srsCards,
  ] = await Promise.all([
    storage.getMeta(META_KEYS.onboarded),
    storage.getMeta(META_KEYS.streakState),
    storage.getMeta(META_KEYS.lessonProgress),
    storage.getMeta(META_KEYS.totalXp),
    storage.getMeta(META_KEYS.dailyConceptMicroBonus),
    storage.getMeta(META_KEYS.lessonRunCounters),
    storage.getMeta(META_KEYS.datasetHash),
    storage.getAllDecisionRecords(),
    storage.getAllSrsRecords(),
  ]);

  const todayISO = todayLocalISO(nowMs);
  const storedStreak = parseStreakState(streakRaw);
  let streakState = storedStreak;
  try {
    streakState = previewStreakAtDate(storedStreak, todayISO);
  } catch {
    streakState = storedStreak;
  }
  if (JSON.stringify(streakState) !== JSON.stringify(storedStreak)) {
    await storage.setMeta(META_KEYS.streakState, streakState);
  }
  if (datasetHashRaw !== DATASET_HASH) {
    await storage.setMeta(META_KEYS.datasetHash, DATASET_HASH);
  }

  return {
    meta: {
      onboarded: onboardedRaw === true,
      streakState,
      lessonProgress: parseLessonProgress(lessonProgressRaw),
      totalXp: parseTotalXp(totalXpRaw),
      dailyConceptMicroBonus: parseDailyMicroBonus(dailyRaw),
      lessonRunCounters: parseRunCounters(countersRaw),
      datasetHash: DATASET_HASH,
    },
    records,
    srsCards,
  };
}

/** Persiste `onboarded: true` en `kv_meta` y el espejo de localStorage. */
export async function persistOnboarded(storage: StoragePort): Promise<void> {
  await storage.setMeta(META_KEYS.onboarded, true);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(ONBOARDED_STORAGE_KEY, '1');
    } catch {
      // Modo privado / storage bloqueado: el flag de `kv_meta` sigue siendo la fuente de verdad.
    }
  }
}

/** Lee el espejo síncrono de localStorage (solo para el arranque sin parpadeo). */
export function readOnboardedMirror(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(ONBOARDED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Resolución de outcome efectivo (misma regla que `FeedbackPanel` de T6)
// ---------------------------------------------------------------------------

/**
 * `ButtonOutcome` efectivo: base + `spot.profiles[profile].buttonOverrides[button]` para `grade`,
 * `score` e `isBest`. Contrato verificado en tests: el `data-grade` que muestra `TableExercise`
 * coincide con el `grade` que persiste el controlador en 30 combinaciones spot × perfil.
 */
export function resolveButtonOutcome(
  spot: Spot,
  profile: ProfileId,
  button: ButtonId,
): ButtonOutcome | undefined {
  const base = spot.buttonOutcomes.find((outcome) => outcome.button === button);
  if (!base) return undefined;
  if (profile === 'base') return base;
  const override = spot.profiles[profile]?.buttonOverrides?.[button];
  return override ? { ...base, ...override } : base;
}

function effectiveOutcomes(spot: Spot, profile: ProfileId): ButtonOutcome[] {
  const resolved: ButtonOutcome[] = [];
  for (const base of spot.buttonOutcomes) {
    resolved.push(resolveButtonOutcome(spot, profile, base.button) ?? base);
  }
  return resolved;
}

const SCORE_BY_GRADE: Record<Grade, Score> = {
  optimal: 1,
  acceptable: 0.85,
  suboptimal: 0,
};

/** Botones `isBest` / mejor acción del nodo con el perfil activo (misma prioridad que la UI). */
export function bestButtonsFor(spot: Spot, profile: ProfileId): ButtonId[] {
  const outcomes = effectiveOutcomes(spot, profile);
  const inTree = outcomes.filter((o) => o.enabled && o.coverage === 'en_arbol');
  const optimal = inTree.filter((o) => o.grade === 'optimal');
  if (optimal.length > 0) return optimal.map((o) => o.button);
  const acceptableBest = inTree.filter((o) => o.grade === 'acceptable' && o.isBest === true);
  if (acceptableBest.length > 0) return acceptableBest.map((o) => o.button);
  return inTree.filter((o) => o.grade === 'acceptable').map((o) => o.button);
}

// ---------------------------------------------------------------------------
// Corridas (lección / drill / SRS)
// ---------------------------------------------------------------------------

export interface RunSlot {
  slotIndex: number;
  spot: Spot;
  microQuestion: MicroQuestionRef | null;
  conceptId: string;
  profile: ProfileId;
}

export type RunKind = 'lesson' | 'drill' | 'srs';
export type RunMode = 'lesson' | 'lesson_review' | 'srs' | 'drill';
export type RunPhase = 'running' | 'review' | 'done';

export interface RunState {
  kind: RunKind;
  sessionId: string;
  lessonId?: string;
  leakKey?: string;
  label?: string;
  slots: RunSlot[];
  index: number;
  activeProfile: ProfileId;
  committed: boolean;
  attemptedSlotIndexes: number[];
  sessionRecords: DecisionRecord[];
  phase: RunPhase;
  reviewQueue: string[];
  reviewSlot: RunSlot | null;
  reviewAttempts: Record<string, number>;
  reviewLastVariant: Record<string, string>;
  doneMessage: string | null;
  srsReviewedConceptIds: string[];
}

function spotsByConceptIndex(curriculum: CurriculumFile): Map<string, Spot[]> {
  const index = new Map<string, Spot[]>();
  for (const spot of curriculum.spots) {
    const list = index.get(spot.conceptId);
    if (list) list.push(spot);
    else index.set(spot.conceptId, [spot]);
  }
  for (const list of index.values()) {
    list.sort((a, b) => a.variantIndex - b.variantIndex || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
  return index;
}

/**
 * Construye los 9 slots de una corrida de lección de forma determinista:
 * `createMulberry32(fnv1a32(lessonId + ':' + runCounter))` baraja los spots de cada `conceptId`
 * y se toma 1 spot distinto por slot sin repetir `spot.id` en toda la corrida. Cada slot con
 * `hasMicroQuestion === true` (posiciones 3, 6 y 9) arma su `MicroQuestionRef` con
 * `expectedMicroOption(concept, spot)`.
 */
export function buildLessonSlots(
  curriculum: CurriculumFile,
  lessonId: string,
  runCounter: number,
): RunSlot[] {
  const lesson = curriculum.lessons.find((item) => item.id === lessonId);
  if (!lesson) throw new Error(`buildLessonSlots: lección inexistente "${lessonId}"`);
  const rng = createMulberry32(fnv1a32(`${lessonId}:${runCounter}`));
  const conceptIndex = new Map(curriculum.concepts.map((concept) => [concept.id, concept]));
  const byConcept = spotsByConceptIndex(curriculum);
  const usedSpotIds = new Set<string>();
  const slots: RunSlot[] = [];

  for (const lessonSlot of lesson.slots) {
    const pool = (byConcept.get(lessonSlot.conceptId) ?? []).filter((spot) => !usedSpotIds.has(spot.id));
    if (pool.length === 0) {
      throw new Error(
        `buildLessonSlots: sin variantes libres para "${lessonSlot.conceptId}" en "${lessonId}"`,
      );
    }
    const shuffled = shuffleInPlace([...pool], rng);
    const spot = shuffled[0];
    usedSpotIds.add(spot.id);
    const concept = conceptIndex.get(lessonSlot.conceptId);
    const microQuestion =
      lessonSlot.hasMicroQuestion && concept ? expectedMicroOption(concept, spot) : null;
    slots.push({
      slotIndex: lessonSlot.slotIndex,
      spot,
      microQuestion,
      conceptId: lessonSlot.conceptId,
      profile: spot.initialProfile,
    });
  }
  return slots;
}

/** Incrementa `lessonRunCounters[lessonId]` y persiste; devuelve la corrida lista para jugar. */
export async function startLessonRun(
  storage: StoragePort,
  state: AppState,
  lessonId: string,
  nowMs: number,
  curriculum: CurriculumFile = CURRICULUM,
): Promise<{ state: AppState; run: RunState }> {
  const lessonRunCounters = { ...state.meta.lessonRunCounters };
  const runCounter = (lessonRunCounters[lessonId] ?? 0) + 1;
  lessonRunCounters[lessonId] = runCounter;
  await storage.setMeta(META_KEYS.lessonRunCounters, lessonRunCounters);

  const slots = buildLessonSlots(curriculum, lessonId, runCounter);
  const run: RunState = {
    kind: 'lesson',
    sessionId: `lesson:${lessonId}:${runCounter}:${nowMs}`,
    lessonId,
    slots,
    index: 0,
    activeProfile: slots[0]?.profile ?? 'base',
    committed: false,
    attemptedSlotIndexes: [],
    sessionRecords: [],
    phase: 'running',
    reviewQueue: [],
    reviewSlot: null,
    reviewAttempts: {},
    reviewLastVariant: {},
    doneMessage: null,
    srsReviewedConceptIds: [],
  };
  return {
    state: { ...state, meta: { ...state.meta, lessonRunCounters } },
    run,
  };
}

/** Slots del drill de fuga (6 decisiones, `microQuestion = null` por contrato del MVP). */
export function buildDrillSlots(spots: Spot[], requestedProfile: ProfileId): RunSlot[] {
  return spots.map((spot, position) => ({
    slotIndex: position + 1,
    spot,
    microQuestion: null,
    conceptId: spot.conceptId,
    profile: spot.allowedProfiles.includes(requestedProfile) ? requestedProfile : spot.initialProfile,
  }));
}

export function buildDrillRun(
  spots: Spot[],
  leakKey: string,
  label: string,
  profile: ProfileId,
  nowMs: number,
): RunState {
  const slots = buildDrillSlots(spots, profile);
  return {
    kind: 'drill',
    sessionId: `drill:${leakKey}:${nowMs}`,
    leakKey,
    label,
    slots,
    index: 0,
    activeProfile: slots[0]?.profile ?? 'base',
    committed: false,
    attemptedSlotIndexes: [],
    sessionRecords: [],
    phase: 'running',
    reviewQueue: [],
    reviewSlot: null,
    reviewAttempts: {},
    reviewLastVariant: {},
    doneMessage: null,
    srsReviewedConceptIds: [],
  };
}

/** Slot de repaso SRS para una tarjeta vencida (variante rotada por `pickReviewVariant`). */
export function buildSrsSlot(
  card: SrsRecord,
  curriculum: CurriculumFile,
  slotIndex: number,
): RunSlot {
  const variants = curriculum.spots.filter((spot) => spot.conceptId === card.conceptId);
  const spot = pickReviewVariant(card.conceptId, variants, card.lastVariantId, card.reviewCount);
  return {
    slotIndex,
    spot,
    microQuestion: null,
    conceptId: spot.conceptId,
    profile: spot.initialProfile,
  };
}

export function buildSrsRun(card: SrsRecord, nowMs: number, curriculum: CurriculumFile = CURRICULUM): RunState {
  const slot = buildSrsSlot(card, curriculum, 1);
  return {
    kind: 'srs',
    sessionId: `srs:${card.conceptId}:${nowMs}`,
    slots: [slot],
    index: 0,
    activeProfile: slot.profile,
    committed: false,
    attemptedSlotIndexes: [],
    sessionRecords: [],
    phase: 'running',
    reviewQueue: [],
    reviewSlot: null,
    reviewAttempts: {},
    reviewLastVariant: {},
    doneMessage: null,
    srsReviewedConceptIds: [],
  };
}

/** Slot visible ahora mismo (running → `slots[index]`, review → `reviewSlot`). */
export function currentRunSlot(run: RunState): RunSlot | null {
  if (run.phase === 'review') return run.reviewSlot;
  if (run.phase === 'done') return null;
  return run.slots[run.index] ?? null;
}

/** Modo con el que se monta `TableExercise` para el slot actual. */
export function currentRunMode(run: RunState): RunMode {
  if (run.phase === 'review') return 'lesson_review';
  if (run.kind === 'lesson') return 'lesson';
  if (run.kind === 'drill') return 'drill';
  return 'srs';
}

/** Slot de repaso final para un `conceptId`, con rotación de variante entre intentos. */
export function buildReviewSlot(run: RunState, conceptId: string, curriculum: CurriculumFile): RunSlot {
  const variants = curriculum.spots.filter((spot) => spot.conceptId === conceptId);
  const attempts = run.reviewAttempts[conceptId] ?? 0;
  const lastVariantId = run.reviewLastVariant[conceptId] ?? null;
  const spot = pickReviewVariant(conceptId, variants, lastVariantId, attempts);
  return {
    slotIndex: 100,
    spot,
    microQuestion: null,
    conceptId,
    profile: spot.initialProfile,
  };
}

/** Tarjetas vencidas ahora (`dueMs <= nowMs`), ordenadas por vencimiento (T4). */
export function dueSrsCards(state: AppState, nowMs: number): SrsRecord[] {
  return getDueSrsCards(state.srsCards, nowMs);
}

// ---------------------------------------------------------------------------
// Registro de una decisión
// ---------------------------------------------------------------------------

export interface RecordDecisionInput {
  state: AppState;
  storage: StoragePort;
  run: RunState;
  spot: Spot;
  slotIndex: number;
  profile: ProfileId;
  mode: RunMode;
  chosenButton: ButtonId;
  elapsedMs: number;
  microQuestionResult: 'correct' | 'wrong' | 'skipped' | 'none';
  nowMs: number;
}

export interface RecordDecisionResult {
  skippedScoring: boolean;
  record: DecisionRecord | null;
  state: AppState;
}

function upsertSrsCard(cards: SrsRecord[], next: SrsRecord): SrsRecord[] {
  const filtered = cards.filter((card) => card.conceptId !== next.conceptId);
  filtered.push(next);
  filtered.sort((a, b) => (a.conceptId < b.conceptId ? -1 : a.conceptId > b.conceptId ? 1 : 0));
  return filtered;
}

function withMarkedForReview(records: DecisionRecord[], conceptId: string): DecisionRecord[] {
  return records.map((record) =>
    record.conceptId === conceptId && !record.markedForReview
      ? { ...record, markedForReview: true }
      : record,
  );
}

/**
 * Procesa el commit de una decisión (llamado desde `onCommitDecision` de `TableExercise`).
 *  - `fuera_de_arbol`: no guarda registro, no da XP, no toca SRS ni habilidad → `skippedScoring`.
 *  - `en_arbol`: arma el `DecisionRecord`, persiste en `decision_log`, actualiza `srs_cards`
 *    (`suboptimal` → `Again`; `srs` + acierto → `Good`), XP, bonus diario de micro-pregunta y
 *    racha (día activo al llegar a 5 decisiones evaluadas en la sesión).
 */
export async function recordDecision(input: RecordDecisionInput): Promise<RecordDecisionResult> {
  const { state, storage, run, spot, slotIndex, profile, mode, chosenButton, nowMs } = input;
  const outcome = resolveButtonOutcome(spot, profile, chosenButton);
  if (!outcome || !outcome.enabled) {
    return { skippedScoring: true, record: null, state };
  }
  if (outcome.coverage === 'fuera_de_arbol') {
    return { skippedScoring: true, record: null, state };
  }

  const grade: Grade = outcome.grade ?? 'suboptimal';
  const score: Score = SCORE_BY_GRADE[grade];
  const bestButtons = bestButtonsFor(spot, profile);
  const errorCategory = deriveErrorCategory(chosenButton, bestButtons, effectiveOutcomes(spot, profile));
  const todayISO = todayLocalISO(nowMs);
  const adjustment = profile === 'base' ? undefined : spot.profiles[profile];
  const seal = profile !== 'base' && adjustment ? 'ajuste_supuesto' : spot.sourceType;
  const equity = adjustment ? adjustment.equity : spot.equity;

  const isFirstAttempt =
    mode === 'lesson' || mode === 'drill'
      ? !run.attemptedSlotIndexes.includes(slotIndex)
      : mode === 'srs'
        ? !run.srsReviewedConceptIds.includes(spot.conceptId)
        : false;

  let dailyMap = state.meta.dailyConceptMicroBonus;
  let microBonusEligible = false;
  if (
    (mode === 'lesson' || mode === 'drill') &&
    input.microQuestionResult === 'correct' &&
    canAwardMicroBonus(dailyMap, spot.conceptId, todayISO)
  ) {
    microBonusEligible = true;
    dailyMap = { ...dailyMap, [todayISO]: [...(dailyMap[todayISO] ?? []), spot.conceptId] };
  }

  const xpAwarded = xpForDecision({
    grade,
    mode,
    isFirstAttempt,
    microQuestionBonusEligible: microBonusEligible,
  });

  const record: DecisionRecord = {
    id: `${run.sessionId}:${run.sessionRecords.length}:${slotIndex}:${spot.id}`,
    sessionId: run.sessionId,
    mode,
    ...(run.lessonId ? { lessonId: run.lessonId } : {}),
    conceptId: spot.conceptId,
    spotId: spot.id,
    variantIndex: spot.variantIndex,
    ruleId: spot.ruleId,
    timestamp: nowMs,
    profile,
    position: spot.heroPosition,
    street: spot.street,
    textureClass: spot.textureClass,
    errorCategory,
    leakGroupKey: buildLeakGroupKey('calle', spot.street, errorCategory),
    chosenButton,
    bestButtons,
    grade,
    score,
    difficulty: spot.difficulty,
    isFirstAttempt,
    coverage: 'en_arbol',
    xpAwarded,
    elapsedMs: Math.max(0, Math.round(input.elapsedMs)),
    microQuestion: input.microQuestionResult,
    markedForReview: false,
    seal,
    equity,
    potOdds: spot.potOddsRequired,
    spr: spot.spr,
    datasetHash: DATASET_HASH,
  };

  await storage.putDecisionRecord(record);

  // --- SRS ---
  let srsCards = state.srsCards;
  const needsAgain = grade === 'suboptimal';
  const needsGood = !needsAgain && mode === 'srs';
  if (needsAgain || needsGood) {
    const existing = await storage.getSrsRecord(spot.conceptId);
    const base = existing ?? createSrsCard(spot.conceptId, nowMs);
    const graded = gradeSrsCard(base, needsAgain ? 'again' : 'good', nowMs);
    const next: SrsRecord = {
      ...graded,
      lastVariantId: spot.id,
      // `Again` preserva `marked`; acertar una tarjeta marcada la desmarca.
      marked: needsAgain ? (existing?.marked ?? false) : false,
    };
    await storage.putSrsRecord(next);
    srsCards = upsertSrsCard(srsCards, next);
  }

  // --- meta: XP, bonus diario, racha ---
  const totalXp = state.meta.totalXp + xpAwarded;
  if (xpAwarded !== 0) {
    await storage.setMeta(META_KEYS.totalXp, totalXp);
  }
  if (microBonusEligible) {
    await storage.setMeta(META_KEYS.dailyConceptMicroBonus, dailyMap);
  }

  let streakState = state.meta.streakState;
  const sessionRecords = [...run.sessionRecords, record];
  if (
    isStreakActiveSession(sessionRecords) &&
    !streakState.activityDates.includes(todayISO)
  ) {
    try {
      const nextStreak = applyActivityDay(streakState, todayISO);
      if (JSON.stringify(nextStreak) !== JSON.stringify(streakState)) {
        await storage.setMeta(META_KEYS.streakState, nextStreak);
        streakState = nextStreak;
      }
    } catch {
      // Fecha local inválida (reloj roto): la racha no se toca y la decisión ya quedó guardada.
    }
  }

  const nextState: AppState = {
    meta: { ...state.meta, totalXp, dailyConceptMicroBonus: dailyMap, streakState },
    records: [...state.records, record],
    srsCards,
  };
  return { skippedScoring: false, record, state: nextState };
}

/**
 * «Marcar para revisar»: crea/actualiza la tarjeta SRS con `marked = true` y `dueMs = nowMs`
 * (función real de T4) y marca `markedForReview: true` en los registros de esa sesión.
 */
export async function markForReview(
  storage: StoragePort,
  state: AppState,
  run: RunState,
  conceptId: string,
  nowMs: number,
): Promise<{ state: AppState; run: RunState }> {
  const card = await markConceptForReview(storage, conceptId, nowMs);
  const srsCards = upsertSrsCard(state.srsCards, card);

  const sessionRecords = withMarkedForReview(run.sessionRecords, conceptId);
  const markedIds = new Set<string>();
  for (const record of sessionRecords) {
    if (record.markedForReview) {
      await storage.putDecisionRecord(record);
      markedIds.add(record.id);
    }
  }
  const records = state.records.map((record) =>
    markedIds.has(record.id) && !record.markedForReview ? { ...record, markedForReview: true } : record,
  );

  return {
    state: { ...state, records, srsCards },
    run: { ...run, sessionRecords },
  };
}

// ---------------------------------------------------------------------------
// Cierre de lección
// ---------------------------------------------------------------------------

export interface FinalizeLessonInput {
  storage: StoragePort;
  state: AppState;
  lessonId: string;
  sessionRecords: DecisionRecord[];
  nowMs: number;
}

export interface FinalizeLessonResult {
  state: AppState;
  xpAwarded: number;
  reviewQueue: string[];
  progressEntry: LessonProgressEntry;
}

/**
 * Cierre de lección (se llama al responder el 9.º slot, antes del repaso final):
 *  - marca `lessonProgress[lessonId]` (desbloquea la siguiente lección con `completedCount >= 1`);
 *  - +10 XP de lección si es la primera del día calendario local (`canAwardLessonCompletionXp`);
 *  - agenda con `Rating.Good` los conceptos acertados que NO tuvieron ningún `suboptimal` en la
 *    lección (los fallados ya quedaron en `Again` al fallar);
 *  - devuelve la cola del repaso final (`buildEndOfLessonQueue`), que es gratis y opcional.
 */
export async function finalizeLesson(input: FinalizeLessonInput): Promise<FinalizeLessonResult> {
  const { storage, state, lessonId, sessionRecords, nowMs } = input;
  const todayISO = todayLocalISO(nowMs);
  const lessonRecords = sessionRecords.filter(
    (record) => record.mode === 'lesson' && record.coverage === 'en_arbol',
  );

  const prevEntry = state.meta.lessonProgress[lessonId];
  const xpAwarded = canAwardLessonCompletionXp(prevEntry, todayISO) ? LESSON_COMPLETION_XP : 0;

  const totalScore = lessonRecords.reduce((acc, record) => acc + record.score, 0);
  const scorePct =
    lessonRecords.length > 0 ? Math.round((100 * totalScore) / lessonRecords.length) : 0;
  const progressEntry: LessonProgressEntry = {
    completedCount: (prevEntry?.completedCount ?? 0) + 1,
    bestScorePct: Math.max(prevEntry?.bestScorePct ?? 0, scorePct),
    lastCompletedDate: todayISO,
  };
  const lessonProgress = { ...state.meta.lessonProgress, [lessonId]: progressEntry };
  await storage.setMeta(META_KEYS.lessonProgress, lessonProgress);

  const totalXp = state.meta.totalXp + xpAwarded;
  if (xpAwarded !== 0) {
    await storage.setMeta(META_KEYS.totalXp, totalXp);
  }

  // SRS: `Good` solo para conceptos sin ningún `suboptimal` en esta lección.
  const reviewQueue = buildEndOfLessonQueue(lessonRecords);
  const failed = new Set(reviewQueue);
  const answeredConcepts: string[] = [];
  for (const record of lessonRecords) {
    if (!answeredConcepts.includes(record.conceptId)) answeredConcepts.push(record.conceptId);
  }
  let srsCards = state.srsCards;
  for (const conceptId of answeredConcepts) {
    if (failed.has(conceptId)) continue;
    const existing = await storage.getSrsRecord(conceptId);
    const base = existing ?? createSrsCard(conceptId, nowMs);
    const lastRecord = [...lessonRecords].reverse().find((record) => record.conceptId === conceptId);
    const graded = gradeSrsCard(base, 'good', nowMs);
    const next: SrsRecord = {
      ...graded,
      lastVariantId: lastRecord ? lastRecord.spotId : base.lastVariantId,
      marked: existing?.marked ?? false,
    };
    await storage.putSrsRecord(next);
    srsCards = upsertSrsCard(srsCards, next);
  }

  return {
    state: {
      ...state,
      meta: { ...state.meta, lessonProgress, totalXp },
      srsCards,
    },
    xpAwarded,
    reviewQueue,
    progressEntry,
  };
}

// ---------------------------------------------------------------------------
// Descripción legible de fugas (mapa local determinista, sin LLM)
// ---------------------------------------------------------------------------

const DIMENSION_LABELS: Record<LeakGroup['dimension'], string> = {
  calle: 'Calle',
  posicion: 'Posición',
  textura: 'Textura',
  perfil: 'Perfil',
};

const VALUE_LABELS: Record<string, string> = {
  preflop: 'preflop',
  flop: 'flop',
  turn: 'turn',
  river: 'river',
  UTG: 'UTG',
  HJ: 'HJ',
  CO: 'CO',
  BTN: 'BTN',
  SB: 'SB',
  BB: 'BB',
  seca: 'seca',
  mojada: 'mojada',
  mixta: 'mixta',
  base: 'perfil base',
  calling_station: 'calling station',
  nit: 'nit',
};

const CATEGORY_LABELS: Record<NonNullable<LeakGroup['errorCategory']>, string> = {
  overfold: 'te retirás de más',
  overcall: 'pagás de más',
  overaggression: 'agredís de más',
  sizing: 'elegís mal el tamaño de apuesta',
};

/** Frase determinista en español para una fuga (`dimensión: valor — categoría [estado]`). */
export function describeLeak(leak: LeakGroup): string {
  const dimension = DIMENSION_LABELS[leak.dimension];
  const value = VALUE_LABELS[leak.value] ?? leak.value;
  const category = CATEGORY_LABELS[leak.errorCategory];
  const status = leak.status === 'en_observacion' ? ' (en observación)' : '';
  return `${dimension}: ${value} — ${category}${status}`;
}

/** Perfil sugerido para un drill de fuga (si la fuga es por perfil, se practica con ese perfil). */
export function drillProfileFor(leak: LeakGroup): ProfileId {
  if (leak.dimension === 'perfil') {
    if (leak.value === 'calling_station') return 'calling_station';
    if (leak.value === 'nit') return 'nit';
    return 'base';
  }
  return 'base';
}
