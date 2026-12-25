// Indicador de habilidad: ventana móvil ponderada W=20 sobre decisiones de primera vez en árbol (§1.4).
// Fórmula: con n >= 5, H = round(100 * Σ(w_i * s_i) / Σ(w_i)), w_i = difficulty (1,2,3),
// s_i = 1 (optimal) / 0.85 (acceptable) / 0 (suboptimal). Con n < 5 → skill null («Muestra chica»).
// Nunca interviene tiempo, ni repasos (isFirstAttempt=false), ni off_tree.

import type { DecisionRecord, Grade, LessonDefinition, ProfileId } from '../domain/types';

export type ThemeGroup = LessonDefinition['themeGroup'];

export interface SkillResult {
  n: number;
  skill: number | null;
  insufficient: boolean;
}

/** Índice mínimo del currículo que necesita el agrupador por tema (`CurriculumFile` es asignable). */
export interface CurriculumSkillIndex {
  concepts: Array<{ id: string; themeGroup: ThemeGroup }>;
}

export const SKILL_WINDOW = 20;
export const SKILL_MIN_SAMPLE = 5;

const THEME_GROUPS: ThemeGroup[] = [
  'preflop',
  'pot_odds_outs',
  'spr',
  'cbet_texturas',
  'turn_river',
];

const PROFILE_IDS: ProfileId[] = ['base', 'calling_station', 'nit'];

const SCORE_BY_GRADE: Record<Grade, number> = {
  optimal: 1,
  acceptable: 0.85,
  suboptimal: 0,
};

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Ventana móvil ponderada de las últimas W=20 decisiones válidas del conjunto recibido. */
export function computeWindowedSkill(records: DecisionRecord[]): SkillResult {
  const windowRecords = records
    .filter(
      (record) =>
        record.isFirstAttempt === true &&
        record.coverage === 'en_arbol' &&
        (record.mode === 'lesson' || record.mode === 'drill'),
    )
    .sort((a, b) => a.timestamp - b.timestamp || compareStrings(a.id, b.id))
    .slice(-SKILL_WINDOW);

  const n = windowRecords.length;
  if (n < SKILL_MIN_SAMPLE) {
    return { n, skill: null, insufficient: true };
  }

  let weightedScore = 0;
  let totalWeight = 0;
  for (const record of windowRecords) {
    const weight = record.difficulty;
    weightedScore += weight * SCORE_BY_GRADE[record.grade];
    totalWeight += weight;
  }
  const skill = totalWeight > 0 ? Math.round((100 * weightedScore) / totalWeight) : null;
  return { n, skill, insufficient: false };
}

/** Habilidad por `themeGroup` del currículo; los conceptos desconocidos se ignoran. */
export function computeSkillByTheme(
  records: DecisionRecord[],
  curriculum: CurriculumSkillIndex,
): Record<ThemeGroup, SkillResult> {
  const themeByConcept = new Map<string, ThemeGroup>();
  for (const concept of curriculum.concepts) {
    themeByConcept.set(concept.id, concept.themeGroup);
  }
  const grouped: Record<ThemeGroup, DecisionRecord[]> = {
    preflop: [],
    pot_odds_outs: [],
    spr: [],
    cbet_texturas: [],
    turn_river: [],
  };
  for (const record of records) {
    const theme = themeByConcept.get(record.conceptId);
    if (theme !== undefined) {
      grouped[theme].push(record);
    }
  }
  const result = {} as Record<ThemeGroup, SkillResult>;
  for (const theme of THEME_GROUPS) {
    result[theme] = computeWindowedSkill(grouped[theme]);
  }
  return result;
}

/**
 * Habilidad postflop (`street !== 'preflop'`) separada por perfil activo (`base`, `calling_station`,
 * `nit`), cada perfil con su propia ventana W=20. `_curriculum` se conserva en la firma por
 * simetría con el plan; el agrupador por perfil no necesita el índice de temas.
 */
export function computeSkillByProfile(
  records: DecisionRecord[],
  _curriculum?: CurriculumSkillIndex,
): Record<ProfileId, SkillResult> {
  const grouped: Record<ProfileId, DecisionRecord[]> = {
    base: [],
    calling_station: [],
    nit: [],
  };
  for (const record of records) {
    if (record.street === 'preflop') continue;
    grouped[record.profile].push(record);
  }
  const result = {} as Record<ProfileId, SkillResult>;
  for (const profile of PROFILE_IDS) {
    result[profile] = computeWindowedSkill(grouped[profile]);
  }
  return result;
}
