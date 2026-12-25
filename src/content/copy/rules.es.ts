// T5 (ani-normal) — Copy de reglas en español neutro.
//
// TRATAMIENTO (declarado, consistente en todo el set `src/content/copy/`):
//   voseo suave latinoamericano con sujeto implícito: «te conviene», «podés», «elegí», «contá».
//   Impersonal neutro para describir la regla de la situación: «la equity se compara con…».
//   Sin «usted», sin «tú», sin jerga innecesaria, sin emojis, sin signos de apertura de relleno.
//
// REGLAS DE REDACCIÓN (duras, verificadas por `tests/copy/`):
//   1. Ningún string de `MOTIVO_COPY` ni `CONSECUENCIA_COPY` contiene dígitos literales (`/\d/`).
//      Los números los aporta el motor y los formatea la UI; acá sólo hay tokens de la lista blanca.
//   2. Tokens permitidos (lista blanca cerrada): {equity} {potOdds} {spr} {fe} {bet}.
//      Se sustituyen con `interpolateCopy` de `./format.ts`.
//   3. `motivo` y `consecuencia` son plantillas por `rule_id`: describen LA REGLA DE LA SITUACIÓN
//      y la acción que sigue el cálculo, NUNCA «pagaste bien» ni «te equivocaste». El acierto o el
//      error puntual lo comunica `FeedbackPanel` con `UI_COPY.feedbackHeadings` según el `grade`.
//      Por eso un mismo motivo sirve para feedback positivo y para corrección.
//   4. `motivo.length <= 140` y `consecuencia.length <= 140` sobre la plantilla base.
//   5. Nada de promesas de rentabilidad garantizada ni de «GTO»: los sellos viven en `ui.es.ts`.
//
// Claves: se cubre el catálogo completo de `src/content/curriculum/copyIds.ts`
// (10 motivos y 10 consecuencias). El currículo generado hoy emite 8 de cada 10 como
// `spot.motivoCopyId`/`spot.consecuenciaCopyId`; `motivo_profile_cs`/`motivo_profile_nit` y sus
// consecuencias existen porque el catálogo los declara y los perfiles (`R_PROFILE_CS`/`R_PROFILE_NIT`)
// los usan cuando el perfil activo ajusta el criterio del nodo.

/** Tokens de plantilla permitidos en `motivo` y `consecuencia` (lista blanca cerrada). */
export const COPY_TOKENS = ['equity', 'potOdds', 'spr', 'fe', 'bet'] as const;

export type CopyToken = (typeof COPY_TOKENS)[number];

/**
 * Motivo por `motivoCopyId`: explica la regla del nodo y qué acción la sigue.
 * Sin dígitos literales; longitud máxima 140 caracteres sobre la plantilla.
 */
export const MOTIVO_COPY: Record<string, string> = {
  motivo_preflop_chart:
    'Chart educativo simplificado: la mano entra o no en la apertura según su posición, y esa es la acción que sigue la regla.',
  motivo_pot_odds_call:
    'Tu equity ({equity}) se mide contra la que pide el pozo ({potOdds}); la banda de tolerancia marca si pagar o retirarse sigue el cálculo.',
  motivo_outs_equity:
    'Contá los outs limpios, sin doble conteo, y compará la equity ({equity}) con la que pide el pozo ({potOdds}): ahí sale la acción correcta.',
  motivo_spr_commit:
    'Con SPR de {spr} el stack que queda pesa más que el pozo: la equity de {equity} decide si conviene comprometerlo o cuidarlo.',
  motivo_cbet_size:
    'El tamaño de la apuesta sigue la textura: chico en board seco para que te paguen, grande en board mojado para cobrar caro cada carta.',
  motivo_bluff_fe:
    'El farol necesita fold equity: si el rival se retira más que el punto de equilibrio ({fe}), apostar {bet} es lo que sigue el cálculo.',
  motivo_range_texture:
    'La ventaja de rango del board fija el plan: si es tuya, se apuesta chico; si es del rival, se paga solo con equity ({equity}) suficiente.',
  motivo_profile_cs:
    'Contra un calling station el rango rival llega más ancho: el valor se cobra más fino y los faroles sin fold equity se recortan.',
  motivo_profile_nit:
    'Contra un nit el rango de agresión es más fuerte: pagar exige más equity ({equity}) y su pasividad acotada habilita presión medida.',
  motivo_river_exact:
    'En el river ya no quedan cartas por salir: la equity de {equity} es exacta y se compara con la de {potOdds} que pide el pozo.',
};

/**
 * Consecuencia por `consecuenciaCopyId`: qué sigue en la mano o en el hábito, sin prometer
 * dinero futuro exacto. Sin dígitos literales; longitud máxima 140 caracteres.
 */
export const CONSECUENCIA_COPY: Record<string, string> = {
  consecuencia_preflop_chart:
    'Abrir fuera del chart suma manos marginales que después obligan a decisiones difíciles y fuera de posición.',
  consecuencia_pot_odds_call:
    'Pagar sin la equity suficiente regala fichas a la larga; retirarse con equity de sobra deja valor sobre la mesa.',
  consecuencia_outs_equity:
    'Contar outs de más infla la expectativa y convierte un retiro correcto en una paga cara; contar de menos desperdicia valor.',
  consecuencia_spr_commit:
    'Con el stack corto frente al pozo no queda margen para especular: o te comprometés con la equity adecuada o pagás por ver.',
  consecuencia_cbet_size:
    'Apostar de más en board seco arriesga fichas de gusto; apostar de menos en board mojado deja al rival barato para mejorar.',
  consecuencia_bluff_fe:
    'Un farol sin fold equity suficiente cuesta fichas cuando el rival sigue; repetir ese patrón es una fuga fácil de detectar.',
  consecuencia_range_texture:
    'Ignorar la ventaja de rango del board lleva a pagar de más cuando el rival la tiene y a desperdiciar valor cuando la tenés.',
  consecuencia_profile_cs:
    'Insistir con faroles contra un rival que no se retira es quemar fichas; el valor fino es el camino que sí rinde.',
  consecuencia_profile_nit:
    'Pagarle sin respetar su rango fuerte es regalarle valor; presionarlo de más cuando muestra fuerza termina en pagos caros.',
  consecuencia_river_exact:
    'En el river no hay carta que corrija el error: la decisión se juzga por la equity exacta frente a lo que pide el pozo.',
};

/**
 * Títulos y etiquetas (`TITLE_COPY`): títulos de las 12 lecciones, de los 34 conceptos,
 * etiquetas legibles de rango rival (`villainRangeLabelCopyId`) y etiquetas de perfil.
 * Cubre el catálogo completo de `copyIds.ts` (46 títulos + 10 etiquetas de rango + 3 perfiles).
 */
export const TITLE_COPY: Record<string, string> = {
  // Lecciones
  title_lesson_u1_l1: 'Manos y posición',
  title_lesson_u1_l2: 'Apertura por posición',
  title_lesson_u1_l3: 'Defensa y 3-bet',
  title_lesson_u2_l4: 'Pot odds: pagar o retirarse',
  title_lesson_u2_l5: 'Outs y equity',
  title_lesson_u2_l6: 'SPR y compromiso',
  title_lesson_u3_l7: 'Rango y textura',
  title_lesson_u3_l8: 'C-bet de valor y de farol',
  title_lesson_u3_l9: 'Defensa postflop',
  title_lesson_u3_l10: 'Turn y river acotado',
  title_lesson_u4_l11: 'Rival calling station',
  title_lesson_u4_l12: 'Rival nit',

  // Conceptos — Unidad 1
  title_concept_manos_premium: 'Manos premium: cuándo abrir',
  title_concept_manos_jugables: 'Manos jugables según posición',
  title_concept_manos_descarte: 'Manos de descarte',
  title_concept_rfi_utg_hj: 'Apertura desde UTG y HJ',
  title_concept_rfi_co_btn: 'Apertura desde CO y BTN',
  title_concept_rfi_sb: 'Apertura desde SB',
  title_concept_call_vs_open: 'Pagar una apertura rival',
  title_concept_3bet_valor_bluff: '3-bet de valor y de farol',
  title_concept_fold_vs_3bet: 'Defenderse de un 3-bet',

  // Conceptos — Unidad 2
  title_concept_pot_odds_call_claro: 'Pot odds: pago claro',
  title_concept_pot_odds_fold_claro: 'Pot odds: retiro claro',
  title_concept_pot_odds_zona_limite: 'Pot odds: zona límite',
  title_concept_outs_color: 'Outs limpios de color',
  title_concept_outs_escalera_dirty: 'Outs de escalera y outs sucios',
  title_concept_regla_dos_y_cuatro: 'Regla mental de outs a equity',
  title_concept_spr_bajo_valor: 'SPR bajo: comprometer por valor',
  title_concept_spr_alto_cautela: 'SPR alto: cautela con mano débil',
  title_concept_spr_compromiso: 'SPR medio: punto de compromiso',

  // Conceptos — Unidad 3
  title_concept_ventaja_rango_board_seco: 'Ventaja de rango en board seco',
  title_concept_board_mojado_equity: 'Board mojado: cuánta equity hace falta',
  title_concept_tamano_segun_textura: 'Tamaño de apuesta según textura',
  title_concept_cbet_valor_seco: 'C-bet de valor en board seco',
  title_concept_cbet_bluff_seco: 'C-bet de farol en board seco',
  title_concept_cbet_mojada_proteccion: 'C-bet grande en board mojado',
  title_concept_defensa_cbet_por_odds: 'Defender la c-bet según pot odds',
  title_concept_bluff_catcher_acotado: 'Bluff catcher: cuándo pagar',
  title_concept_subir_por_valor_vs_odds: 'Subir por valor con SPR corto',
  title_concept_turn_valor_delgado: 'Turn: valor delgado',
  title_concept_turn_fold_a_odds: 'Turn: retirarse si las odds no alcanzan',
  title_concept_river_call_exacto: 'River: pago con equity exacta',

  // Conceptos — Unidad 4
  title_concept_cs_valor_moderado: 'Valor más fino contra calling station',
  title_concept_cs_menos_bluff: 'Menos faroles contra calling station',
  title_concept_nit_presion_en_su_rango: 'Presionar el rango acotado del nit',
  title_concept_nit_respeto_a_su_valor: 'Respetar la agresión del nit',

  // Etiquetas legibles de rango rival
  range_label_chart_open: 'Rango de apertura del chart',
  range_label_vs_open: 'Rango de apertura rival',
  range_label_threebet: 'Rango de 3-bet',
  range_label_value_tight: 'Rango de valor ajustado',
  range_label_medium: 'Rango medio',
  range_label_wide_weak: 'Rango ancho con manos débiles',
  range_label_polarized: 'Rango polarizado',
  range_label_cs_wide: 'Rango ancho de calling station',
  range_label_nit_strong: 'Rango fuerte de nit',
  range_label_bluff_catcher: 'Rango de bluff catcher',

  // Etiquetas de perfil (mismos textos que `UI_COPY.profiles`)
  'profileLabel.base': 'Base (criterio general)',
  'profileLabel.calling_station': 'Calling station',
  'profileLabel.nit': 'Nit',
};

/**
 * Etiquetas cortas de las suposiciones de fold equity (`foldEquityAssumption.copyId`).
 * Se muestran junto al sello cuando un farol se apoya en un supuesto declarado.
 */
export const FOLD_EQUITY_ASSUMPTION_COPY: Record<string, string> = {
  fe_assumption_bet33: 'Supuesto: el rival se retira lo suficiente frente a una apuesta chica.',
  fe_assumption_bet75: 'Supuesto: el rival se retira lo suficiente frente a una apuesta grande.',
};
