// Contratos de dominio (T3). Los tipos base son los de `src/engine/types.ts` (fuente única creada en T2);
// acá se re-exportan y se declaran las extensiones de dominio que el plan §3.2 asigna a T3:
//   - `VariantSpec.curationExpectation` (expectativa de curación comprobada por el validador CI)
//   - `ConceptDefinition.microQuestionId` (familia de micro-pregunta del concepto)
// El literal `'GTO aproximada'` no existe en `SourceType`: es imposible emitirlo sin romper tipos.

import type { ButtonId, LessonDefinition, Spot } from '../engine/types';

export type {
  Street,
  ProfileId,
  ButtonId,
  SourceType,
  Grade,
  Coverage,
  Position,
  TextureClass,
  ErrorCategory,
  MetricKey,
  EquityMethod,
  Score,
  RuleId,
  MetricBadge,
  ButtonOutcome,
  FoldEquityAssumption,
  ProfileAdjustment,
  MicroQuestionRef,
  Spot,
  LessonDefinition,
  DecisionRecord,
  SrsRecord,
  StreakState,
} from '../engine/types';

/**
 * Expectativa de curación por variante. No es un override del motor: el generador calcula la regla
 * con el motor real y el validador CI exige que el outcome coincida con esta expectativa. Si la equity
 * calculada contradice la lección, falla el validador y se corrige la tupla (pozo/rango/mano/board).
 */
export interface CurationExpectation {
  /** Botón que debe quedar `optimal` e `isBest` en el perfil base. */
  expectOptimalButton?: ButtonId;
  /** Botones que deben quedar `acceptable` e `isBest` (zona límite declarada). */
  expectAcceptableButtons?: ButtonId[];
}

export interface VariantSpec {
  variantIndex: number;
  params: Record<string, string | number | string[]>;
  curationExpectation?: CurationExpectation;
}

export interface ConceptDefinition {
  id: string;
  titleCopyId: string;
  themeGroup: LessonDefinition['themeGroup'];
  ruleId: string;
  microQuestionId: string;
  variantSpecs: VariantSpec[]; // exactamente 12 specs
}

export interface CurriculumFile {
  schemaVersion: 1;
  generatedBy: string;
  lessons: LessonDefinition[]; // exactamente 12
  concepts: ConceptDefinition[]; // exactamente 34
  spots: Spot[]; // exactamente 408 (34 * 12)
}
