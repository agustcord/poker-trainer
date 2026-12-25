// Catálogo de copyIds de T3. T5 (ani-normal) es dueña exclusiva de los textos en `src/content/copy/`;
// acá solo se fijan los IDs que el currículo referencia y la tabla de 4 constantes de `disabledReason`
// (strings cortos en español neutro que coinciden con los que emite el motor de reglas de T2).
// Este módulo no importa `src/content/copy/` (T5 aún no existe).

import type { ConceptDefinition, MicroQuestionRef, Spot } from '../../domain/types';

export const MOTIVO_COPY_IDS = [
  'motivo_preflop_chart',
  'motivo_pot_odds_call',
  'motivo_outs_equity',
  'motivo_spr_commit',
  'motivo_cbet_size',
  'motivo_bluff_fe',
  'motivo_range_texture',
  'motivo_profile_cs',
  'motivo_profile_nit',
  'motivo_river_exact',
] as const;

export const CONSECUENCIA_COPY_IDS = [
  'consecuencia_preflop_chart',
  'consecuencia_pot_odds_call',
  'consecuencia_outs_equity',
  'consecuencia_spr_commit',
  'consecuencia_cbet_size',
  'consecuencia_bluff_fe',
  'consecuencia_range_texture',
  'consecuencia_profile_cs',
  'consecuencia_profile_nit',
  'consecuencia_river_exact',
] as const;

/** Mapeo literal ruleId → motivoCopyId (plantilla determinista por regla, §1.5). */
export const MOTIVO_COPY_ID_BY_RULE: Record<string, (typeof MOTIVO_COPY_IDS)[number]> = {
  R_PREFLOP_CHART: 'motivo_preflop_chart',
  R_POT_ODDS_CALL: 'motivo_pot_odds_call',
  R_OUTS_EQUITY: 'motivo_outs_equity',
  R_SPR_COMMIT: 'motivo_spr_commit',
  R_CBET_SIZE: 'motivo_cbet_size',
  R_BLUFF_FE: 'motivo_bluff_fe',
  R_RANGE_TEXTURE: 'motivo_range_texture',
  R_PROFILE_CS: 'motivo_profile_cs',
  R_PROFILE_NIT: 'motivo_profile_nit',
  R_RIVER_EXACT: 'motivo_river_exact',
};

export const CONSECUENCIA_COPY_ID_BY_RULE: Record<string, (typeof CONSECUENCIA_COPY_IDS)[number]> = {
  R_PREFLOP_CHART: 'consecuencia_preflop_chart',
  R_POT_ODDS_CALL: 'consecuencia_pot_odds_call',
  R_OUTS_EQUITY: 'consecuencia_outs_equity',
  R_SPR_COMMIT: 'consecuencia_spr_commit',
  R_CBET_SIZE: 'consecuencia_cbet_size',
  R_BLUFF_FE: 'consecuencia_bluff_fe',
  R_RANGE_TEXTURE: 'consecuencia_range_texture',
  R_PROFILE_CS: 'consecuencia_profile_cs',
  R_PROFILE_NIT: 'consecuencia_profile_nit',
  R_RIVER_EXACT: 'consecuencia_river_exact',
};

export const LESSON_TITLE_COPY_IDS = [
  'title_lesson_u1_l1',
  'title_lesson_u1_l2',
  'title_lesson_u1_l3',
  'title_lesson_u2_l4',
  'title_lesson_u2_l5',
  'title_lesson_u2_l6',
  'title_lesson_u3_l7',
  'title_lesson_u3_l8',
  'title_lesson_u3_l9',
  'title_lesson_u3_l10',
  'title_lesson_u4_l11',
  'title_lesson_u4_l12',
] as const;

export const CONCEPT_TITLE_COPY_IDS = [
  'title_concept_manos_premium',
  'title_concept_manos_jugables',
  'title_concept_manos_descarte',
  'title_concept_rfi_utg_hj',
  'title_concept_rfi_co_btn',
  'title_concept_rfi_sb',
  'title_concept_call_vs_open',
  'title_concept_3bet_valor_bluff',
  'title_concept_fold_vs_3bet',
  'title_concept_pot_odds_call_claro',
  'title_concept_pot_odds_fold_claro',
  'title_concept_pot_odds_zona_limite',
  'title_concept_outs_color',
  'title_concept_outs_escalera_dirty',
  'title_concept_regla_dos_y_cuatro',
  'title_concept_spr_bajo_valor',
  'title_concept_spr_alto_cautela',
  'title_concept_spr_compromiso',
  'title_concept_ventaja_rango_board_seco',
  'title_concept_board_mojado_equity',
  'title_concept_tamano_segun_textura',
  'title_concept_cbet_valor_seco',
  'title_concept_cbet_bluff_seco',
  'title_concept_cbet_mojada_proteccion',
  'title_concept_defensa_cbet_por_odds',
  'title_concept_bluff_catcher_acotado',
  'title_concept_subir_por_valor_vs_odds',
  'title_concept_turn_valor_delgado',
  'title_concept_turn_fold_a_odds',
  'title_concept_river_call_exacto',
  'title_concept_cs_valor_moderado',
  'title_concept_cs_menos_bluff',
  'title_concept_nit_presion_en_su_rango',
  'title_concept_nit_respeto_a_su_valor',
] as const;

export const TITLE_COPY_IDS = [...LESSON_TITLE_COPY_IDS, ...CONCEPT_TITLE_COPY_IDS] as const;

export const VILLAIN_RANGE_LABEL_COPY_IDS = [
  'range_label_chart_open',
  'range_label_vs_open',
  'range_label_threebet',
  'range_label_value_tight',
  'range_label_medium',
  'range_label_wide_weak',
  'range_label_polarized',
  'range_label_cs_wide',
  'range_label_nit_strong',
  'range_label_bluff_catcher',
] as const;

export const FOLD_EQUITY_ASSUMPTION_COPY_IDS = ['fe_assumption_bet33', 'fe_assumption_bet75'] as const;

/**
 * Tabla fija de 4 constantes en español neutro para `ButtonOutcome.disabledReason`.
 * Coinciden literalmente con los textos que emite `evaluateRule` de T2 (src/engine/rules.ts).
 */
export const DISABLED_REASONS = {
  FOLD_NO_BET: 'No hay apuesta rival para retirarte',
  RAISE_NOT_ALLOWED: 'Subida no permitida en este nodo',
  BET_SIZE_WHEN_FACING: 'Para subir, usá Subir (tamaño fijo del ejercicio)',
  BET_SIZE_PREFLOP: 'Apuesta de tamaño no disponible preflop',
} as const;

export const DISABLED_REASON_VALUES: readonly string[] = Object.values(DISABLED_REASONS);

export const MICRO_QUESTION_IDS = ['mq_drivers', 'mq_range_strength', 'mq_position', 'mq_texture'] as const;
export type MicroQuestionId = (typeof MICRO_QUESTION_IDS)[number];

/** Opciones exactas por familia de micro-pregunta (§ micro-paso 4 de T3). */
export const MICRO_QUESTION_OPTIONS: Record<MicroQuestionId, readonly string[]> = {
  mq_drivers: ['valor', 'pot_odds', 'fold_equity'],
  mq_range_strength: ['fuerte', 'medio', 'debil'],
  mq_position: ['favorece', 'perjudica', 'neutral'],
  mq_texture: ['hero', 'villain', 'neutral'],
};

export function isMicroQuestionId(value: string): value is MicroQuestionId {
  return (MICRO_QUESTION_IDS as readonly string[]).includes(value);
}

/**
 * Helper puro para T7: deriva `MicroQuestionRef` desde `concept.microQuestionId` y el campo
 * correspondiente del spot. Lanza si falta el campo o el valor no es una opción válida.
 */
export function expectedMicroOption(concept: Pick<ConceptDefinition, 'microQuestionId'>, spot: Spot): MicroQuestionRef {
  const id = concept.microQuestionId;
  if (!isMicroQuestionId(id)) {
    throw new Error(`expectedMicroOption: microQuestionId desconocido "${id}"`);
  }
  let expectedOptionId: string | undefined;
  switch (id) {
    case 'mq_drivers':
      expectedOptionId = spot.expectedDriver;
      break;
    case 'mq_range_strength':
      expectedOptionId = spot.villainRangeTier;
      break;
    case 'mq_position':
      expectedOptionId = spot.positionAdvantage;
      break;
    case 'mq_texture':
      expectedOptionId = spot.rangeAdvantageBoard;
      break;
  }
  if (expectedOptionId === undefined) {
    throw new Error(`expectedMicroOption: spot "${spot.id}" sin campo para "${id}"`);
  }
  const options = MICRO_QUESTION_OPTIONS[id];
  if (!options.includes(expectedOptionId)) {
    throw new Error(
      `expectedMicroOption: valor "${expectedOptionId}" no es opción de "${id}" (${options.join(', ')})`,
    );
  }
  return { microQuestionId: id, expectedOptionId };
}
