// T5 (ani-normal) — Copy de interfaz en español neutro (voseo suave, ver cabecera de rules.es.ts).
//
// Sellos honestos: `Regla`, `Regla + probabilidad` y `Ajuste direccional a un supuesto`.
// No se usa «GTO» en ningún sello: el criterio es didáctico y los supuestos están declarados.
// Nada de emojis, nada de promesas de rentabilidad garantizada.
//
// Las claves marcadas como «literal exacto» son contrato con T6/T7 y con los tests de `tests/copy/`.

export const UI_COPY = {
  /** Sello visible por `SourceType` (literales exactos). */
  seals: {
    regla: 'Regla',
    regla_probabilidad: 'Regla + probabilidad',
    ajuste_supuesto: 'Ajuste direccional a un supuesto',
  },

  /** Qué significa cada sello, en una línea, y por qué no se presenta como solución de solver. */
  sealLegend: {
    regla:
      'Regla: convención didáctica simplificada con supuestos declarados; no es una salida de solver, por eso no se presenta como solución óptima.',
    regla_probabilidad:
      'Regla + probabilidad: la regla del nodo se apoya en la equity calculada contra el rango rival, con método y muestra declarados.',
    ajuste_supuesto:
      'Ajuste direccional a un supuesto: el perfil activo cambia el rango rival según un supuesto declarado; indica una dirección, no un número exacto.',
  },

  /** Etiquetas legibles de perfil (mismos textos que `TITLE_COPY['profileLabel.*']`). */
  profiles: {
    base: 'Base (criterio general)',
    calling_station: 'Calling station',
    nit: 'Nit',
  },

  /** Literal exacto exigido por §4.1: va siempre visible bajo el chip de perfil. */
  profileDisclaimer:
    'El rival sigue el guion de este ejercicio; este perfil ajusta el criterio de la situación.',
  /** Versión corta para espacios reducidos; el texto completo sigue a un toque. */
  profileDisclaimerShort: 'El rival sigue el guion; el perfil ajusta el criterio.',

  /** Encabezado del feedback según `grade` (literales exactos). El motivo no repite el acierto. */
  feedbackHeadings: {
    optimal: '¡Bien jugado! Tu decisión coincide con el criterio del nodo.',
    acceptable: 'Zona límite: decisión aceptable dentro de la tolerancia.',
    suboptimal: 'Ojo acá: hay una opción mejor para este nodo.',
    offTree: 'Línea fuera del árbol de este ejercicio.',
  },

  /** Cuerpo del aviso cuando la línea elegida queda fuera del árbol simplificado. */
  offTreeBody:
    'Esta variante no estima números fuera de su árbol simplificado. No cambia tu indicador de habilidad ni tu XP. Podés reintentar o seguir.',

  /** Botón secundario del panel de feedback (literal exacto). */
  runoutButtonLabel: 'Ver cómo terminó',
  /** Aviso que acompaña al desenlace simulado (literal exacto). */
  runoutDisclaimer:
    'Un solo desenlace depende del azar de las cartas; tu nota ya se calculó con la decisión, no con el resultado.',

  /** Etiquetas de las acciones (literales exactos; `onboardingFinish` es adicional para T7). */
  actions: {
    markReview: 'Marcar para revisar',
    markedReview: 'Marcado para revisar',
    next: 'Siguiente decisión',
    skip: 'Omitir',
    retryDecision: 'Reintentar decisión',
    exitReview: 'Salir del repaso',
    startDrill: 'Practicar tanda (6 decisiones)',
    exportProgress: 'Exportar progreso',
    importProgress: 'Importar progreso',
    finishLessonReviewDone: 'Repaso completo: ya acertaste en todos los conceptos que fallaron.',
    onboardingFinish: 'Empezar a entrenar',
  },

  /** Etiquetas de los botones de la mesa (literales exactos). `pass` se usa en checked-to. */
  buttons: {
    fold: 'Retirarse',
    call: 'Igualar',
    pass: 'Pasar',
    bet33: '33%',
    bet75: '75%',
    raise: 'Subir',
  },

  /** Tres tarjetas de la pantalla de inicio: qué es, cómo leer la corrección y dónde viven los datos. */
  onboarding: [
    {
      title: 'Decisiones cortas, una por vez',
      body: 'Cada ejercicio es una decisión puntual sobre una mesa: elegís entre retirarte, igualar, apostar o subir, y enseguida ves por qué. Las lecciones se abren a medida que practicás y lo que fallás vuelve en el repaso.',
    },
    {
      title: 'Un sello y hasta dos números',
      body: 'Cada corrección trae un sello que dice de dónde sale el criterio y hasta dos números del nodo: equity, pot odds o SPR. El resultado de las cartas no es tu nota: la nota sale de la decisión, no del desenlace.',
    },
    {
      title: 'Tus datos quedan en este dispositivo',
      body: 'No hay cuenta ni servidor: el progreso se guarda acá. El rival sigue un guion de ejercicio y los supuestos están declarados, así que la app entrena criterio; no promete ganancias.',
    },
  ],

  /** Estados vacíos honestos (literales exactos). */
  emptyStates: {
    progress:
      'Todavía no hay suficientes decisiones medidas. Hacé tu primera lección para ver tu indicador por tema.',
    leaks:
      'Todavía no se detectan fugas repetidas (mínimo de muestra). Seguí practicando o hacé una tanda general.',
    review:
      'No tenés repasos pendientes por ahora. Cuando falles o marques un ejercicio, aparece acá.',
  },

  /** Títulos de las 4 unidades (literales exactos), indexados por `lesson.unitId`. */
  unitTitles: {
    u1: 'Unidad 1 Preflop y posición',
    u2: 'Unidad 2 Pot odds, outs y SPR',
    u3: 'Unidad 3 Postflop acotado: texturas y c-bet',
    u4: 'Unidad 4 Perfiles de rival: calling station y nit',
  },

  /** Nombres legibles de los 5 grupos de tema (literales exactos), indexados por `themeGroup`. */
  themeLabels: {
    preflop: 'Preflop',
    pot_odds_outs: 'Pot odds y outs',
    spr: 'SPR y compromiso',
    cbet_texturas: 'Texturas y c-bet',
    turn_river: 'Turn y river acotado',
  },

  /** Nombre legible del perfil base en las estadísticas (literal exacto). */
  skillBaselineLabel: 'Baseline (perfil base)',

  /** Racha y comodines (literales exactos). */
  streakLabels: {
    streak: 'Racha',
    freezes: 'Streak Freeze disponibles',
    freezeExplainer:
      'Si te salteás un día sin jugar, un Streak Freeze cubre ese día para cuidar tu racha. Tenés hasta 2.',
  },

  /** Etiquetas de las métricas del nodo (máximo dos visibles por feedback). */
  metricLabels: {
    equity: 'Equity vs rango rival',
    potOdds: 'Pot odds que pide el pozo',
    spr: 'SPR',
  },

  /** Rótulos del panel de corrección. */
  feedbackLabels: {
    bestAction: 'Mejor opción',
    motivo: 'Por qué',
    consecuencia: 'Qué sigue',
    metrics: 'Números del nodo',
    seal: 'Criterio',
    acceptableZone: 'Zona límite: opciones aceptables',
  },

  /** Encabezado y ayuda de la micro-pregunta (una sola respuesta, no toca la nota). */
  microQuestionTitle: 'Micro-pregunta',
  microQuestionHint: 'Una sola respuesta. No cambia tu nota ni el XP de la decisión.',

  /** Títulos de pantallas y paneles de repaso. */
  screenTitles: {
    map: 'Tu ruta de entrenamiento',
    review: 'Repaso',
    progress: 'Tu progreso y tus fugas',
    onboarding: 'Cómo funciona',
  },
  reviewLoopTitle: 'Repaso de lo que falló en esta lección',
  srsReviewTitle: 'Repaso pendiente',

  /** Navegación inferior. */
  nav: {
    map: 'Mapa',
    review: 'Repaso',
    progress: 'Progreso',
  },
} as const;
