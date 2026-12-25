// Fugas (leaks): categoría de error mecánica, agrupación por 4 dimensiones, ventana de 30 días,
// umbrales de activación y plan de drill de 6 decisiones (§1.4).
// Regla exacta:
//  - errorCategory: overfold (fold elegido y mejor no es fold), overcall (call elegido y mejor no es
//    call), overaggression (bet33/bet75/raise elegido y mejor es fold o call), sizing (dirección
//    apostar correcta con un sizing suboptimal y el otro sizing optimal), null en aciertos.
//  - Clave: `<dimension>:<valor>:<errorCategory>` para calle, posicion, textura y perfil.
//  - Grupo activo: n >= 6 decisiones isFirstAttempt en los últimos 30 días y tasaError = suboptimal/n
//    >= 0.35. Orden: tasaError * sqrt(n) desc, desempate lexicográfico por clave.
//  - Visibles hasta 3: si hay < 2 activos y existen grupos con n >= 3, se completan hasta 2 con
//    etiqueta «en observación» ordenados por tasaError desc (desempate clave). Sin grupos n >= 3 →
//    estado vacío honesto (lista vacía, nunca fugas inventadas).

import type {
  ButtonId,
  ButtonOutcome,
  DecisionRecord,
  ErrorCategory,
  ProfileId,
  Spot,
} from '../domain/types';

export type LeakDimension = 'calle' | 'posicion' | 'textura' | 'perfil';
export type LeakStatus = 'activa' | 'en_observacion';
export type NonNullErrorCategory = Exclude<ErrorCategory, null>;

export interface LeakGroup {
  leakGroupKey: string;
  dimension: LeakDimension;
  value: string;
  errorCategory: NonNullErrorCategory;
  n: number;
  suboptimal: number;
  tasaError: number;
  score: number;
  status: LeakStatus;
}

export interface LeaksResult {
  /** Hasta 3 grupos visibles: activas (score desc) y, si faltan, «en observación» (tasaError desc). */
  leaks: LeakGroup[];
  /** Todos los grupos con n >= 3 en la ventana (activas primero, luego observación) para diagnóstico. */
  groups: LeakGroup[];
}

/** Objetivo mínimo para construir un drill (un `LeakGroup` es asignable). */
export interface LeakDrillTarget {
  dimension: LeakDimension;
  value: string;
  errorCategory: NonNullErrorCategory;
}

export interface LeakCurriculumIndex {
  concepts: Array<{ id: string }>;
}

export interface LeakDrillCurriculum {
  spots: Spot[];
}

export const LEAK_WINDOW_DAYS = 30;
export const LEAK_WINDOW_MS = LEAK_WINDOW_DAYS * 24 * 60 * 60 * 1000;
export const LEAK_MIN_N_ACTIVE = 6;
export const LEAK_MIN_RATE_ACTIVE = 0.35;
export const LEAK_MIN_N_OBSERVATION = 3;
export const LEAK_MAX_VISIBLE = 3;
export const LEAK_MIN_ACTIVE_BEFORE_COMPLETING = 2;
export const LEAK_DRILL_SIZE = 6;

const DIMENSIONS: LeakDimension[] = ['calle', 'posicion', 'textura', 'perfil'];
const BET_BUTTONS: ButtonId[] = ['bet33', 'bet75', 'raise'];

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Categoría de error mecánica según §1.4; `null` en aciertos (optimal/acceptable o mejor acción). */
export function deriveErrorCategory(
  chosenButton: ButtonId,
  bestButtons: ButtonId[],
  spotOutcomes: ButtonOutcome[],
): ErrorCategory {
  const bests =
    bestButtons.length > 0
      ? bestButtons
      : spotOutcomes.filter((outcome) => outcome.isBest === true).map((outcome) => outcome.button);
  const chosenOutcome = spotOutcomes.find((outcome) => outcome.button === chosenButton);
  const isCorrect =
    chosenOutcome?.grade === 'optimal' ||
    chosenOutcome?.grade === 'acceptable' ||
    bests.includes(chosenButton);
  if (isCorrect) return null;

  if (chosenButton === 'fold' && !bests.includes('fold')) return 'overfold';
  if (chosenButton === 'call' && !bests.includes('call')) return 'overcall';

  if (BET_BUTTONS.includes(chosenButton)) {
    if (bests.length > 0 && bests.every((button) => button === 'fold' || button === 'call')) {
      return 'overaggression';
    }
    if (chosenButton === 'bet33' || chosenButton === 'bet75') {
      const otherSizing: ButtonId = chosenButton === 'bet33' ? 'bet75' : 'bet33';
      const otherOutcome = spotOutcomes.find((outcome) => outcome.button === otherSizing);
      if (bests.includes(otherSizing) || otherOutcome?.grade === 'optimal') return 'sizing';
    }
  }
  return null;
}

/** Clave de agrupación `<dimension>:<valor>:<errorCategory>` (`none` cuando no hay categoría). */
export function buildLeakGroupKey(
  dimension: LeakDimension,
  value: string,
  errorCategory: ErrorCategory,
): string {
  return `${dimension}:${value}:${errorCategory ?? 'none'}`;
}

function dimensionValue(record: DecisionRecord, dimension: LeakDimension): string {
  switch (dimension) {
    case 'calle':
      return record.street;
    case 'posicion':
      return record.position;
    case 'textura':
      return record.textureClass;
    case 'perfil':
      return record.profile;
  }
}

function dominantCategory(records: DecisionRecord[]): NonNullErrorCategory | null {
  const counts = new Map<NonNullErrorCategory, number>();
  for (const record of records) {
    if (record.errorCategory === null) continue;
    counts.set(record.errorCategory, (counts.get(record.errorCategory) ?? 0) + 1);
  }
  let best: NonNullErrorCategory | null = null;
  let bestCount = 0;
  for (const [category, count] of counts) {
    if (best === null || count > bestCount || (count === bestCount && category < best)) {
      best = category;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Agrupa decisiones `isFirstAttempt` en árbol de los últimos 30 días por cada dimensión. En cada
 * corte `dimension:valor`, `n` es el total de decisiones del corte y `tasaError = suboptimal / n`;
 * la categoría del grupo es la categoría de error dominante entre las decisiones suboptimal.
 */
export function computeLeaks(
  records: DecisionRecord[],
  nowMs: number,
  curriculum?: LeakCurriculumIndex,
): LeaksResult {
  const knownConcepts = curriculum ? new Set(curriculum.concepts.map((c) => c.id)) : null;
  const windowStart = nowMs - LEAK_WINDOW_MS;

  const eligible = records.filter(
    (record) =>
      record.isFirstAttempt === true &&
      record.coverage === 'en_arbol' &&
      record.timestamp >= windowStart &&
      record.timestamp <= nowMs &&
      (knownConcepts === null || knownConcepts.has(record.conceptId)),
  );

  const slices = new Map<
    string,
    { dimension: LeakDimension; value: string; records: DecisionRecord[] }
  >();
  for (const record of eligible) {
    for (const dimension of DIMENSIONS) {
      const value = dimensionValue(record, dimension);
      const sliceKey = `${dimension}|${value}`;
      let slice = slices.get(sliceKey);
      if (slice === undefined) {
        slice = { dimension, value, records: [] };
        slices.set(sliceKey, slice);
      }
      slice.records.push(record);
    }
  }

  const groups: LeakGroup[] = [];
  for (const slice of slices.values()) {
    const n = slice.records.length;
    if (n < LEAK_MIN_N_OBSERVATION) continue;
    const suboptimalRecords = slice.records.filter((record) => record.grade === 'suboptimal');
    const suboptimal = suboptimalRecords.length;
    if (suboptimal === 0) continue;
    const category = dominantCategory(suboptimalRecords);
    if (category === null) continue;
    const tasaError = suboptimal / n;
    const isActive = n >= LEAK_MIN_N_ACTIVE && tasaError >= LEAK_MIN_RATE_ACTIVE;
    groups.push({
      leakGroupKey: buildLeakGroupKey(slice.dimension, slice.value, category),
      dimension: slice.dimension,
      value: slice.value,
      errorCategory: category,
      n,
      suboptimal,
      tasaError,
      score: tasaError * Math.sqrt(n),
      status: isActive ? 'activa' : 'en_observacion',
    });
  }

  const active = groups
    .filter((group) => group.status === 'activa')
    .sort((a, b) => b.score - a.score || compareStrings(a.leakGroupKey, b.leakGroupKey));
  const observation = groups
    .filter((group) => group.status === 'en_observacion')
    .sort((a, b) => b.tasaError - a.tasaError || compareStrings(a.leakGroupKey, b.leakGroupKey));

  const visibleActive = active.slice(0, LEAK_MAX_VISIBLE);
  let leaks: LeakGroup[];
  if (visibleActive.length >= LEAK_MIN_ACTIVE_BEFORE_COMPLETING) {
    leaks = visibleActive;
  } else {
    const missing = LEAK_MIN_ACTIVE_BEFORE_COMPLETING - visibleActive.length;
    leaks = [...visibleActive, ...observation.slice(0, missing)];
  }

  return { leaks, groups: [...active, ...observation] };
}

function spotMatchesDimension(spot: Spot, dimension: LeakDimension, value: string): boolean {
  switch (dimension) {
    case 'calle':
      return spot.street === value;
    case 'posicion':
      return spot.heroPosition === value;
    case 'textura':
      return spot.textureClass === value;
    case 'perfil':
      return spot.allowedProfiles.includes(value as ProfileId);
  }
}

function spotCanProduceErrorCategory(spot: Spot, category: NonNullErrorCategory): boolean {
  const bests = spot.buttonOutcomes
    .filter((outcome) => outcome.isBest === true)
    .map((outcome) => outcome.button);
  for (const outcome of spot.buttonOutcomes) {
    if (outcome.enabled !== true || outcome.grade !== 'suboptimal') continue;
    if (deriveErrorCategory(outcome.button, bests, spot.buttonOutcomes) === category) return true;
  }
  return false;
}

function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) return 0;
  const mod = Math.trunc(seed) % 1_000_000_007;
  return mod < 0 ? mod + 1_000_000_007 : mod;
}

/**
 * Plan de drill de 6 decisiones para una fuga. Niveles de selección (en orden, se agotan antes de
 * pasar al siguiente; el fallback queda documentado acá):
 *  1) estricto: matchea dimensión/valor y el spot puede producir la `errorCategory`, sin recientes
 *  2) fallback por `errorCategory` en todo el currículo, sin recientes
 *  3) estricto incluyendo recientes
 *  4) fallback por `errorCategory` incluyendo recientes
 *  5) matchea dimensión/valor sin filtro de categoría (sin recientes, luego con recientes)
 *  6) cualquier spot del currículo
 * Dentro de cada nivel los candidatos se ordenan por `conceptId` asc, `variantIndex` asc, `id` asc y
 * se rotan con `seed` (así cambia la variante inicial y no siempre se ve el mismo tablero). Devuelve
 * siempre 6 spots distintos mientras el currículo tenga >= 6 spots (nunca 0 ni < 5).
 */
export function buildLeakDrillPlan(
  leak: LeakDrillTarget,
  curriculum: LeakDrillCurriculum,
  recentSpotIds: string[] = [],
  seed = 0,
): Spot[] {
  const recent = new Set(recentSpotIds);
  const category = leak.errorCategory;
  const bySpot = (a: Spot, b: Spot): number =>
    compareStrings(a.conceptId, b.conceptId) ||
    a.variantIndex - b.variantIndex ||
    compareStrings(a.id, b.id);

  const strictAll = curriculum.spots
    .filter(
      (spot) =>
        spotMatchesDimension(spot, leak.dimension, leak.value) &&
        spotCanProduceErrorCategory(spot, category),
    )
    .sort(bySpot);
  const categoryAll = curriculum.spots
    .filter((spot) => spotCanProduceErrorCategory(spot, category))
    .sort(bySpot);
  const dimensionAll = curriculum.spots
    .filter((spot) => spotMatchesDimension(spot, leak.dimension, leak.value))
    .sort(bySpot);
  const everything = [...curriculum.spots].sort(bySpot);

  const levels: Spot[][] = [
    strictAll.filter((spot) => !recent.has(spot.id)),
    categoryAll.filter((spot) => !recent.has(spot.id)),
    strictAll,
    categoryAll,
    dimensionAll.filter((spot) => !recent.has(spot.id)),
    dimensionAll,
    everything,
  ];

  const picked: Spot[] = [];
  const pickedIds = new Set<string>();
  for (const level of levels) {
    if (picked.length >= LEAK_DRILL_SIZE) break;
    const candidates = level.filter((spot) => !pickedIds.has(spot.id));
    if (candidates.length === 0) continue;
    const offset = normalizeSeed(seed) % candidates.length;
    const rotated = [...candidates.slice(offset), ...candidates.slice(0, offset)];
    for (const spot of rotated) {
      if (picked.length >= LEAK_DRILL_SIZE) break;
      picked.push(spot);
      pickedIds.add(spot.id);
    }
  }
  return picked;
}
