// PRNG determinista del motor. Cero Math.random / Date.now: todo se deriva de semillas explícitas.

export type Rng = () => number;

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** FNV-1a de 32 bits sobre unidades UTF-16 del string. Devuelve uint32. */
export function fnv1a32(str: string): number {
  let hash = FNV_OFFSET_BASIS;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}

/** Mulberry32: PRNG rápido y determinista que devuelve floats en [0,1). */
export function createMulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Índice entero uniforme en [0, length) usando el PRNG dado. */
export function pickIndex(rng: Rng, length: number): number {
  if (!Number.isInteger(length) || length <= 0) {
    throw new Error(`pickIndex: length inválido (${length})`);
  }
  const idx = Math.floor(rng() * length);
  return idx >= length ? length - 1 : idx;
}

/**
 * Índice por peso acumulado (cumulative[i] = suma de pesos hasta i inclusive, último = 1).
 * Ignora tramos de peso 0: nunca devuelve un índice cuyo tramo tenga ancho 0.
 */
export function pickWeightedIndex(rng: Rng, cumulative: Float64Array): number {
  const n = cumulative.length;
  if (n === 0) throw new Error('pickWeightedIndex: arreglo vacío');
  const total = cumulative[n - 1];
  if (!(total > 0)) throw new Error('pickWeightedIndex: peso total <= 0');
  const target = rng() * total;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cumulative[mid] > target) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** Fisher-Yates in-place determinista (de atrás hacia adelante). Devuelve el mismo arreglo. */
export function shuffleInPlace<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = pickIndex(rng, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}
