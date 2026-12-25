// T8 (ani-devops) — Helpers e2e: carga del currículo generado en Node, selección dinámica de
// botones óptimos/subóptimos por spot+perfil y siembra directa de IndexedDB en el contexto del
// navegador (API nativa, sin importar módulos TS de la app dentro de page.evaluate).
// Patrón anti-race (§5 T8 bloque 4b): `await page.goto('/')` → esperar app montada →
// `await seedDatabase(page, ...)` → `await page.reload()`.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

export type ButtonId = 'fold' | 'call' | 'bet33' | 'bet75' | 'raise';
export type ProfileId = 'base' | 'calling_station' | 'nit';
export type Grade = 'optimal' | 'acceptable' | 'suboptimal';
export type Coverage = 'en_arbol' | 'fuera_de_arbol';
export type SourceType = 'regla' | 'regla_probabilidad' | 'ajuste_supuesto';

export interface ButtonOutcome {
  button: ButtonId;
  enabled: boolean;
  disabledReason?: string;
  pokerAmountBB?: number;
  sublabel: string;
  coverage?: Coverage;
  grade?: Grade;
  score?: 0 | 0.85 | 1;
  isBest?: boolean;
  offTreeNoticeCopyId?: string;
}

export interface ProfileAdjustment {
  profile: Exclude<ProfileId, 'base'>;
  villainRange: string;
  equity: number;
  method: 'exact' | 'mc';
  samples: number;
  ci95Low: number;
  ci95High: number;
  sourceType: 'ajuste_supuesto';
  buttonOverrides: Partial<Record<ButtonId, Pick<ButtonOutcome, 'grade' | 'score' | 'isBest'>>>;
}

export interface Spot {
  id: string;
  conceptId: string;
  variantIndex: number;
  seed: number;
  nSimulations: number;
  sourceType: SourceType;
  ruleId: string;
  heroHand: [string, string];
  board: string[];
  street: 'preflop' | 'flop' | 'turn' | 'river';
  heroPosition: string;
  villainPosition: string;
  potTotalAtDecisionBB: number;
  callAmountBB: number;
  effectiveStackBB: number;
  scriptHistory: string[];
  villainRange: string;
  villainRangeLabelCopyId: string;
  textureClass: 'seca' | 'mojada' | 'mixta';
  rangeAdvantageBoard: 'hero' | 'villain' | 'neutral';
  allowedProfiles: ProfileId[];
  initialProfile: ProfileId;
  profiles: Partial<Record<Exclude<ProfileId, 'base'>, ProfileAdjustment>>;
  equity: number;
  method: 'exact' | 'mc';
  samples: number;
  ci95Low: number;
  ci95High: number;
  potOddsRequired: number;
  spr: number;
  evCallShowdownBB: number;
  buttonOutcomes: ButtonOutcome[];
  metricsPriority: Array<'equity' | 'potOdds' | 'spr'>;
  motivoCopyId: string;
  consecuenciaCopyId: string;
  difficulty: 1 | 2 | 3;
}

export interface LessonDefinition {
  id: string;
  unitId: string;
  order: number;
  conceptIds: string[];
  slots: Array<{ slotIndex: number; conceptId: string; hasMicroQuestion: boolean }>;
}

export interface CurriculumFile {
  schemaVersion: 1;
  generatedBy: string;
  lessons: LessonDefinition[];
  concepts: Array<{ id: string; ruleId: string; microQuestionId: string }>;
  spots: Spot[];
}

export interface DecisionRecord {
  id: string;
  sessionId: string;
  mode: 'lesson' | 'lesson_review' | 'srs' | 'drill';
  lessonId?: string;
  conceptId: string;
  spotId: string;
  variantIndex: number;
  ruleId: string;
  timestamp: number;
  profile: ProfileId;
  position: string;
  street: string;
  textureClass: string;
  errorCategory: 'overfold' | 'overcall' | 'overaggression' | 'sizing' | null;
  leakGroupKey: string;
  chosenButton: ButtonId;
  bestButtons: ButtonId[];
  grade: Grade;
  score: 0 | 0.85 | 1;
  difficulty: 1 | 2 | 3;
  isFirstAttempt: boolean;
  coverage: Coverage;
  xpAwarded: number;
  elapsedMs: number;
  microQuestion: 'correct' | 'wrong' | 'skipped' | 'none';
  markedForReview: boolean;
  seal: SourceType;
  equity: number;
  potOdds: number;
  spr: number;
  datasetHash: string;
}

export interface SrsRecord {
  conceptId: string;
  fsrsCard: {
    due: string;
    stability: number;
    difficulty: number;
    scheduled_days: number;
    learning_steps: number;
    reps: number;
    lapses: number;
    state: number;
    last_review?: string;
  };
  dueMs: number;
  lastVariantId: string | null;
  reviewCount: number;
  marked: boolean;
}

export interface StreakState {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  freezes: number;
  activityDates: string[];
}

export interface SeedPayload {
  decisionLog?: DecisionRecord[];
  srsCards?: SrsRecord[];
  meta?: Record<string, unknown>;
  onboardedMirror?: boolean;
}

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
export const CURRICULUM = JSON.parse(
  readFileSync(resolve(ROOT, 'src', 'content', 'generated', 'curriculum.json'), 'utf8'),
) as CurriculumFile;
export const MANIFEST = JSON.parse(
  readFileSync(resolve(ROOT, 'src', 'content', 'generated', 'curriculum.manifest.json'), 'utf8'),
) as { sha256: string; counts: { lessons: number; concepts: number; spots: number } };
export const DATASET_HASH = MANIFEST.sha256;
export const ONBOARDED_STORAGE_KEY = 'poker_trainer_onboarded_v1';
export const DB_NAME = 'poker_trainer_db';

export const SPOT_BY_ID = new Map(CURRICULUM.spots.map((spot) => [spot.id, spot]));
export const LESSON_BY_ID = new Map(CURRICULUM.lessons.map((lesson) => [lesson.id, lesson]));

export function spotById(id: string): Spot {
  const spot = SPOT_BY_ID.get(id);
  if (!spot) throw new Error(`Spot inexistente en curriculum.json: "${id}"`);
  return spot;
}

/** Outcome efectivo con overrides del perfil activo (misma regla que FeedbackPanel / sessionController). */
export function effectiveOutcome(spot: Spot, profile: ProfileId, button: ButtonId): ButtonOutcome | undefined {
  const base = spot.buttonOutcomes.find((o) => o.button === button);
  if (!base) return undefined;
  if (profile === 'base') return base;
  const override = spot.profiles[profile]?.buttonOverrides?.[button];
  return override ? { ...base, ...override } : base;
}

/** Botón óptimo (`optimal` y `isBest !== false`) para el spot y perfil concretos. */
export function getOptimalButtonForSpot(spot: Spot, profile: ProfileId = 'base'): ButtonId {
  const candidates = spot.buttonOutcomes
    .map((o) => effectiveOutcome(spot, profile, o.button))
    .filter((o): o is ButtonOutcome => o !== undefined && o.enabled && o.coverage === 'en_arbol');
  const preferred =
    candidates.find((o) => o.grade === 'optimal' && o.isBest !== false) ??
    candidates.find((o) => o.grade === 'optimal') ??
    candidates.find((o) => o.grade === 'acceptable' && o.isBest !== false) ??
    candidates.find((o) => o.grade === 'acceptable');
  if (!preferred) throw new Error(`Sin botón óptimo/aceptable para ${spot.id} con perfil ${profile}`);
  return preferred.button;
}

/** Botón habilitado, en árbol y `suboptimal` para el spot y perfil concretos. */
export function getSuboptimalButtonForSpot(spot: Spot, profile: ProfileId = 'base'): ButtonId {
  const candidate = spot.buttonOutcomes
    .map((o) => effectiveOutcome(spot, profile, o.button))
    .find((o) => o !== undefined && o.enabled && o.coverage === 'en_arbol' && o.grade === 'suboptimal');
  if (!candidate) throw new Error(`Sin botón suboptimal para ${spot.id} con perfil ${profile}`);
  return candidate.button;
}

export const BUTTON_TESTID: Record<ButtonId, string> = {
  fold: 'btn-fold',
  call: 'btn-call',
  bet33: 'btn-bet33',
  bet75: 'btn-bet75',
  raise: 'btn-raise',
};

export const SEAL_LABELS = [
  'Regla',
  'Regla + probabilidad',
  'Ajuste direccional a un supuesto',
] as const;

/** `YYYY-MM-DD` con día local (idéntico al cálculo de `sessionController.toLocalISODate`). */
export function toLocalISODate(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function localDateOffset(days: number, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return toLocalISODate(d);
}

/** Construye un `DecisionRecord` válido contra `decisionRecordSchema` (zod) desde un `Spot`. */
export function makeDecisionRecord(
  spot: Spot,
  overrides: Partial<DecisionRecord> = {},
): DecisionRecord {
  const button: ButtonId = overrides.chosenButton ?? getOptimalButtonForSpot(spot, overrides.profile ?? 'base');
  const outcome = effectiveOutcome(spot, overrides.profile ?? 'base', button);
  const grade: Grade = overrides.grade ?? outcome?.grade ?? 'optimal';
  const score: 0 | 0.85 | 1 = overrides.score ?? (grade === 'optimal' ? 1 : grade === 'acceptable' ? 0.85 : 0);
  const errorCategory: DecisionRecord['errorCategory'] =
    overrides.errorCategory !== undefined
      ? overrides.errorCategory
      : grade === 'suboptimal'
        ? button === 'fold'
          ? 'overfold'
          : button === 'call'
            ? 'overcall'
            : 'overaggression'
        : null;
  const profile = overrides.profile ?? 'base';
  const street = overrides.street ?? spot.street;
  const record: DecisionRecord = {
    id: `seed:${spot.id}:${overrides.timestamp ?? 0}:${Math.random().toString(36).slice(2, 8)}`,
    sessionId: `seed-session-${spot.id}`,
    mode: 'drill',
    conceptId: spot.conceptId,
    spotId: spot.id,
    variantIndex: spot.variantIndex,
    ruleId: spot.ruleId,
    timestamp: Date.now(),
    profile,
    position: spot.heroPosition,
    street,
    textureClass: spot.textureClass,
    errorCategory,
    leakGroupKey: `calle:${street}:${errorCategory ?? 'none'}`,
    chosenButton: button,
    bestButtons: [getOptimalButtonForSpot(spot, profile)],
    grade,
    score,
    difficulty: spot.difficulty,
    isFirstAttempt: true,
    coverage: 'en_arbol',
    xpAwarded: grade === 'optimal' ? 10 : grade === 'acceptable' ? 6 : 0,
    elapsedMs: 0,
    microQuestion: 'none',
    markedForReview: false,
    seal: profile === 'base' ? spot.sourceType : 'ajuste_supuesto',
    equity: spot.equity,
    potOdds: spot.potOddsRequired,
    spr: spot.spr,
    datasetHash: DATASET_HASH,
    ...overrides,
  };
  return record;
}

/** Tarjeta SRS válida para `srsRecordSchema` y `deserializeCard` (ts-fsrs@6.0.1). */
export function makeSrsRecord(
  conceptId: string,
  options: {
    dueMs: number;
    lastVariantId?: string | null;
    reviewCount?: number;
    marked?: boolean;
    lastReviewMs?: number;
  },
): SrsRecord {
  const card: SrsRecord['fsrsCard'] = {
    due: new Date(options.dueMs).toISOString(),
    stability: 0,
    difficulty: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: options.reviewCount ?? 1,
    lapses: 0,
    state: 0,
  };
  if (options.lastReviewMs !== undefined) {
    card.last_review = new Date(options.lastReviewMs).toISOString();
  }
  return {
    conceptId,
    fsrsCard: card,
    dueMs: options.dueMs,
    lastVariantId: options.lastVariantId ?? null,
    reviewCount: options.reviewCount ?? 1,
    marked: options.marked ?? false,
  };
}

/** Escribe directamente en IndexedDB `poker_trainer_db` v1 desde el contexto del navegador. */
export async function seedDatabase(page: Page, payload: SeedPayload): Promise<void> {
  await page.evaluate(
    async ({ dbName, decisionLog, srsCards, meta, onboardedMirror, onboardedKey }) => {
      const db = await new Promise<IDBDatabase>((resolvePromise, rejectPromise) => {
        const request = indexedDB.open(dbName, 1);
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains('decision_log')) {
            const store = database.createObjectStore('decision_log', { keyPath: 'id' });
            store.createIndex('by_concept', 'conceptId', { unique: false });
            store.createIndex('by_timestamp', 'timestamp', { unique: false });
            store.createIndex('by_profile', 'profile', { unique: false });
            store.createIndex('by_leak_key', 'leakGroupKey', { unique: false });
          }
          if (!database.objectStoreNames.contains('srs_cards')) {
            database.createObjectStore('srs_cards', { keyPath: 'conceptId' });
          }
          if (!database.objectStoreNames.contains('kv_meta')) {
            database.createObjectStore('kv_meta', { keyPath: 'key' });
          }
        };
        request.onsuccess = () => resolvePromise(request.result);
        request.onerror = () => rejectPromise(request.error ?? new Error('indexedDB.open falló'));
      });

      await new Promise<void>((resolvePromise, rejectPromise) => {
        const tx = db.transaction(['decision_log', 'srs_cards', 'kv_meta'], 'readwrite');
        const decisions = tx.objectStore('decision_log');
        const srs = tx.objectStore('srs_cards');
        const kv = tx.objectStore('kv_meta');
        // No se limpia decision_log/srs_cards si no se pasan: permite sembrar solo meta.
        if (decisionLog !== undefined) {
          decisions.clear();
          for (const record of decisionLog) decisions.put(record);
        }
        if (srsCards !== undefined) {
          srs.clear();
          for (const card of srsCards) srs.put(card);
        }
        if (meta !== undefined) {
          for (const [key, value] of Object.entries(meta)) kv.put({ key, value });
        }
        tx.oncomplete = () => resolvePromise();
        tx.onerror = () => rejectPromise(tx.error ?? new Error('transacción de seed falló'));
        tx.onabort = () => rejectPromise(tx.error ?? new Error('transacción de seed abortada'));
      });
      db.close();
      if (onboardedMirror === true) localStorage.setItem(onboardedKey, '1');
      if (onboardedMirror === false) localStorage.removeItem(onboardedKey);
      // La app persiste la ruta en el hash; al sembrar `onboarded: true` se normaliza a `#/map`
      // sin disparar hashchange (replaceState) para que el reload arranque desde el Mapa.
      if (onboardedMirror === true) {
        window.history.replaceState(null, '', '#/map');
      }
    },
    {
      dbName: DB_NAME,
      decisionLog: payload.decisionLog,
      srsCards: payload.srsCards,
      meta: payload.meta,
      onboardedMirror: payload.onboardedMirror,
      onboardedKey: ONBOARDED_STORAGE_KEY,
    },
  );
}

/** Lee `kv_meta` desde IndexedDB (para verificar persistencia tras recarga). */
export async function readMeta(page: Page, key: string): Promise<unknown> {
  return page.evaluate(
    async ({ dbName, metaKey }) => {
      const db = await new Promise<IDBDatabase>((resolvePromise, rejectPromise) => {
        const request = indexedDB.open(dbName, 1);
        request.onsuccess = () => resolvePromise(request.result);
        request.onerror = () => rejectPromise(request.error ?? new Error('indexedDB.open falló'));
      });
      const value = await new Promise<unknown>((resolvePromise, rejectPromise) => {
        const tx = db.transaction('kv_meta', 'readonly');
        const req = tx.objectStore('kv_meta').get(metaKey);
        req.onsuccess = () => resolvePromise(req.result && typeof req.result === 'object' ? (req.result as { value?: unknown }).value : undefined);
        req.onerror = () => rejectPromise(req.error ?? new Error('kv_meta.get falló'));
      });
      db.close();
      return value;
    },
    { dbName: DB_NAME, metaKey: key },
  );
}
