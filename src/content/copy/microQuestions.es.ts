// T5 (ani-normal) — Copy de micro-preguntas en español neutro (voseo suave, ver cabecera de rules.es.ts).
//
// Una micro-pregunta es de UN toque, sobre tres opciones y sin bloqueo de la mesa. Por eso:
//   - `options` tiene EXACTAMENTE las claves que espera el dominio (`MICRO_QUESTION_OPTIONS` de
//     `src/content/curriculum/copyIds.ts`), sin agregar ni quitar ninguna.
//   - Cada etiqueta de opción tiene 1 a 4 palabras y como máximo 35 caracteres.
//   - `correctNote` y `wrongNote` refuerzan el criterio (no la nota) y no llevan dígitos literales.
//   - La micro-pregunta nunca cambia el `grade` de la acción ni el XP de la decisión: el copy no
//     debe sugerir lo contrario.

export interface MicroQuestionCopy {
  /** Consigna de la micro-pregunta. */
  question: string;
  /** Etiqueta visible por cada `optionId` del dominio. */
  options: Record<string, string>;
  /** Refuerzo cuando la primera respuesta es correcta. */
  correctNote: string;
  /** Refuerzo cuando la respuesta es incorrecta u omitida. */
  wrongNote: string;
}

export const MICRO_QUESTION_COPY: Record<string, MicroQuestionCopy> = {
  mq_drivers: {
    question: '¿Qué factor manda en esta decisión?',
    options: {
      valor: 'Valor',
      pot_odds: 'Pot odds',
      fold_equity: 'Retiro del rival',
    },
    correctNote: 'Ese es el factor que decide la acción acá; lo vas a ver en el motivo del feedback.',
    wrongNote: 'Mirá el motivo del feedback: ahí se nombra el factor que decide esta jugada.',
  },
  mq_range_strength: {
    question: '¿Qué tan fuerte es el rango del rival en esta mano?',
    options: {
      fuerte: 'Fuerte',
      medio: 'Medio',
      debil: 'Débil',
    },
    correctNote: 'Bien: la fuerza del rango rival cambia cuánta equity te hace falta.',
    wrongNote: 'Repasá el rango rival: su fuerza es la que fija cuánta equity te hace falta.',
  },
  mq_position: {
    question: '¿La posición te favorece o te perjudica acá?',
    options: {
      favorece: 'Me favorece',
      perjudica: 'Me perjudica',
      neutral: 'Neutral',
    },
    correctNote: 'Correcto: hablar último da información y margen para elegir mejor.',
    wrongNote: 'La posición pesa: quien habla último decide con más información y margen.',
  },
  mq_texture: {
    question: '¿A qué rango favorece este board?',
    options: {
      hero: 'A mi rango',
      villain: 'Al rango rival',
      neutral: 'Parejo',
    },
    correctNote: 'Bien leído: la textura del board cambia quién tiene la ventaja de rango.',
    wrongNote: 'La textura decide la ventaja de rango: mirá quién conecta mejor con este board.',
  },
};
