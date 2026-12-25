// Tipos base únicos del motor y del dominio (fuente única para T3: src/domain/types.ts re-exporta desde aquí).
// Contratos tomados literalmente de §3.2 del plan maestro. SourceType es cerrado: NO existe literal GTO.

export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export type ProfileId = 'base' | 'calling_station' | 'nit';
export type ButtonId = 'fold' | 'call' | 'bet33' | 'bet75' | 'raise';
export type SourceType = 'regla' | 'regla_probabilidad' | 'ajuste_supuesto';
export type Grade = 'optimal' | 'acceptable' | 'suboptimal';
export type Coverage = 'en_arbol' | 'fuera_de_arbol';
export type Position = 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB';
export type TextureClass = 'seca' | 'mojada' | 'mixta';
export type ErrorCategory = 'overfold' | 'overcall' | 'overaggression' | 'sizing' | null;
export type MetricKey = 'equity' | 'potOdds' | 'spr';
export type EquityMethod = 'exact' | 'mc';
export type Score = 0 | 0.85 | 1;

export type RuleId =
  | 'R_PREFLOP_CHART'
  | 'R_POT_ODDS_CALL'
  | 'R_OUTS_EQUITY'
  | 'R_SPR_COMMIT'
  | 'R_CBET_SIZE'
  | 'R_BLUFF_FE'
  | 'R_RANGE_TEXTURE'
  | 'R_PROFILE_CS'
  | 'R_PROFILE_NIT'
  | 'R_RIVER_EXACT';

export interface MetricBadge {
  key: MetricKey;
  label: string;
  display: string;
  value: number;
}

export interface ButtonOutcome {
  button: ButtonId;
  enabled: boolean; // si false, disabledReason obligatorio non-empty
  disabledReason?: string; // copy key o texto corto explicativo; nunca botón habilitado sin salida
  pokerAmountBB?: number; // call chips, bet chips o raiseToBB declarado exacto en datos
  sublabel: string; // ej. "Apostar 2.3 bb", "Subir a 6.5 bb", "Pasar (0 bb)" — copy key + params
  coverage?: Coverage; // obligatorio si enabled=true
  grade?: Grade; // obligatorio si enabled=true y coverage='en_arbol'
  score?: Score; // 0, 0.85 u 1; obligatorio si coverage='en_arbol'
  isBest?: boolean; // true en todas las acciones que empatan en el mejor resultado de regla
  offTreeNoticeCopyId?: string; // obligatorio si coverage='fuera_de_arbol'
}

export interface FoldEquityAssumption {
  minFoldPct: number;
  potBB: number;
  riskBB: number;
  feBreakeven: number;
  copyId: string;
}

export interface ProfileAdjustment {
  profile: Exclude<ProfileId, 'base'>;
  villainRange: string; // rango+pesos ajustado al perfil en este nodo
  equity: number;
  method: EquityMethod;
  samples: number;
  ci95Low: number;
  ci95High: number;
  sourceType: 'ajuste_supuesto'; // inmutable por entrada
  buttonOverrides: Partial<Record<ButtonId, Pick<ButtonOutcome, 'grade' | 'score' | 'isBest'>>>;
}

export interface MicroQuestionRef {
  microQuestionId: string;
  expectedOptionId: string;
}

export interface Spot {
  id: string; // `${conceptId}::v${variantIndex}` único
  conceptId: string; // compartido por todas las variantes del concepto (base SRS y fugas)
  variantIndex: number; // 0..11
  seed: number; // uint32 fija derivada de fnv1a(`${conceptId}:${variantIndex}`)
  nSimulations: number; // 10000 en MC
  sourceType: SourceType; // INMUTABLE en el objeto; perfiles usan ProfileAdjustment.sourceType
  ruleId: string; // una de las 10 reglas de §4.3
  ruleParams: Record<string, number | string>; // thresholds, margin, minFoldPct, etc.
  foldEquityAssumption?: FoldEquityAssumption; // obligatorio si regla bluff recomienda bet/raise con equity < potOdds
  heroHand: [string, string]; // notación 'AsKd' ('s','h','d','c'; 'T' para 10)
  board: string[]; // 0 (preflop) o 3..5 cartas válidas sin duplicar heroHand
  street: Street;
  heroPosition: Position;
  villainPosition: Position;
  potTotalAtDecisionBB: number; // pozo total ANTES de que héroe actúe
  callAmountBB: number; // chips adicionales para igualar; 0 en checked-to; siempre < effectiveStackBB
  effectiveStackBB: number; // min(stackHeroDetras, stackVillainDetras)
  scriptHistory: string[]; // guion previo legible
  villainRange: string; // string parseable con pesos para perfil base
  villainRangeLabelCopyId: string;
  textureClass: TextureClass; // 'mixta' para preflop
  rangeAdvantageBoard: 'hero' | 'villain' | 'neutral';
  expectedDriver?: 'valor' | 'pot_odds' | 'fold_equity';
  villainRangeTier?: 'fuerte' | 'medio' | 'debil';
  positionAdvantage?: 'favorece' | 'perjudica' | 'neutral';
  allowedProfiles: ProfileId[];
  initialProfile: ProfileId;
  profiles: Partial<Record<Exclude<ProfileId, 'base'>, ProfileAdjustment>>;
  equity: number;
  method: EquityMethod;
  samples: number;
  ci95Low: number;
  ci95High: number;
  potOddsRequired: number;
  spr: number;
  evCallShowdownBB: number;
  buttonOutcomes: ButtonOutcome[]; // contiene SIEMPRE los 5 ButtonId exactamente 1 vez cada uno
  metricsPriority: MetricKey[]; // orden fijo; UI toma los primeros 2 (máx. 2 números)
  motivoCopyId: string;
  consecuenciaCopyId: string;
  difficulty: 1 | 2 | 3;
}

export interface LessonDefinition {
  id: string;
  unitId: string;
  order: number; // order 1..12
  titleCopyId: string;
  themeGroup: 'preflop' | 'pot_odds_outs' | 'spr' | 'cbet_texturas' | 'turn_river';
  conceptIds: string[]; // 3 conceptIds en L1–L10; 2 conceptIds en L11–L12
  slots: Array<{
    slotIndex: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
    conceptId: string;
    hasMicroQuestion: boolean;
  }>;
}

export interface VariantSpec {
  variantIndex: number;
  params: Record<string, string | number | string[]>;
}

export interface ConceptDefinition {
  id: string;
  titleCopyId: string;
  themeGroup: LessonDefinition['themeGroup'];
  ruleId: string;
  variantSpecs: VariantSpec[]; // exactamente 12 specs
}

export interface CurriculumFile {
  schemaVersion: 1;
  generatedBy: string;
  lessons: LessonDefinition[]; // exactamente 12
  concepts: ConceptDefinition[]; // exactamente 34
  spots: Spot[]; // exactamente 408 (34 * 12)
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
  position: Position;
  street: Street;
  textureClass: TextureClass;
  errorCategory: ErrorCategory;
  leakGroupKey: string;
  chosenButton: ButtonId;
  bestButtons: ButtonId[];
  grade: Grade;
  score: Score;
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
  fsrsCard: unknown;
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
