// Contenido del «Curso inicial» de póquer: capítulos con lecciones largas (10–15 min)
// de idea clave, desarrollo por secciones, error típico y ejercicios plegables con
// respuesta desarrollada. Convive con el curso de matemáticas dentro de Aprender y,
// a futuro, lo reemplaza absorbiendo su contenido. Estructura de tamaños y plantilla
// de lección: investigación local → ESTRUCTURA-GENERICA.md y CAP01-ESTRUCTURA.md.

export interface IntroExercise {
  /** Pregunta concreta con un escenario de cartas y fichas. */
  q: string;
  /** Desarrollo paso a paso; la última línea cierra con 'Respuesta: …'. */
  a: string[];
}

export interface IntroSection {
  /** Título corto de la sección, p. ej. 'Las dos formas de ganar'. */
  heading: string;
  /** Párrafos de la sección, cada uno máximo 400 caracteres. */
  body: string[];
}

export interface IntroLesson {
  /** 'c01l01' … capítulo + lección. */
  id: string;
  /** Capítulo al que pertenece, 1..8. */
  chapter: number;
  /** Número de lección dentro del capítulo, 1..8. */
  num: number;
  /** Título visible, máximo 42 caracteres. */
  title: string;
  /** Minutos de lectura + ejercicios estimados, entero 6..15. */
  minutes: number;
  /** false = planificada, todavía sin escribir (la vista la muestra deshabilitada). */
  written: boolean;
  /** Idea central en una frase (solo lecciones escritas). */
  idea?: string;
  /** 3 a 6 secciones de desarrollo (solo lecciones escritas). */
  sections?: IntroSection[];
  /** Error de principiante que la lección previene (solo lecciones escritas). */
  mistake?: string;
  /** 3 a 5 ejercicios plegables con respuesta (solo lecciones escritas). */
  exercises?: IntroExercise[];
  /** Puente opcional hacia una de las 17 lecciones, en texto plano. */
  bridge?: string;
}

export interface IntroChapter {
  /** 'c01' … 'c08'. */
  id: string;
  /** 1..8, coincide con el temario del Curso Inicial. */
  num: number;
  /** Título visible, máximo 42 caracteres. */
  title: string;
  /** Una línea de qué se aprende, máximo 105 caracteres, termina en punto. */
  summary: string;
  /** Lecciones del capítulo en orden de lectura. */
  lessons: IntroLesson[];
}

export const INTRO_CHAPTERS: IntroChapter[] = [
  {
    id: 'c01',
    num: 1,
    title: 'Cómo se juega una mano',
    summary: 'Qué es una mano, las dos formas de ganarla y por qué el póquer se mide en muchas manos.',
    lessons: [
      {
        id: 'c01l01',
        chapter: 1,
        num: 1,
        title: 'Qué es el póquer y cómo se gana una mano',
        minutes: 10,
        written: true,
        idea: 'Gana quien se lleva el bote: o con la mejor mano al final, o haciendo que los demás se retiren.',
        sections: [
          {
            heading: 'Cada mano es una historia corta',
            body: [
              'En el póquer se juega mano por mano. Cada mano empieza con un reparto de cartas y termina cuando alguien se lleva el bote: el montón de fichas que se junta en el medio de la mesa.',
              'Cada jugador recibe dos cartas propias, que ve solo él, y en el medio se colocan cartas que sirven para todos por igual. Con esa mezcla, cada uno arma la mejor mano que pueda y al final se comparan las manos.',
              'Las fichas que tenés sobre la mesa son tu plata en juego: es lo único que podés arriesgar en esa mano. Por eso cada decisión importa, porque mueve fichas tuyas hacia el bote o te las deja enfrente.',
            ],
          },
          {
            heading: 'Las dos formas de ganar',
            body: [
              'La primera forma es la más conocida: llegar al final de la mano, mostrar las cartas y tener la mano más fuerte. Ejemplo: Ana tiene un par de reyes y Luis un par de dieces. Se comparan las dos manos, gana la de Ana y ella se lleva el bote.',
              'La segunda forma es hacer que todos los demás se retiren. Ejemplo: Carla, Bruno y Diego juegan una mano. Bruno decide que no quiere seguir y se retira; Carla hace lo mismo. Diego queda solo en la mano y gana el bote.',
              'Como nadie quedó para comparar, Diego gana sin mostrar sus cartas: da igual cuáles tenía. Que se pueda ganar sin tener la mejor mano es la puerta de entrada a todo lo que viene después en el curso.',
            ],
          },
          {
            heading: 'Una mano no es la película completa',
            body: [
              'Podés jugar una mano lo mejor posible y aun así perderla: a veces la otra persona ya tenía cartas mejores, o aparece una carta al final que lo cambia todo. Y también podés ganar una mano jugando mal.',
              'Por eso el póquer se mide en cientos de manos, no en una. La promesa del juego es simple: si en cada mano tomás la decisión que más plata te deja en promedio, el resultado a favor se acaba apareciendo.',
              'A lo largo del curso vas a distinguir dos cosas que se confunden: qué decidís vos (la decisión) y qué pasó esa vez (el resultado). Una mano perdida no arruina nada si la decisión estaba bien hecha.',
            ],
          },
          {
            heading: 'Palabras de hoy',
            body: [
              'Mano: una partida completa, desde el reparto de cartas hasta que alguien se lleva el bote. Bote: el montón de fichas del medio, que se queda quien gana la mano.',
              'Fichas: la plata con la que jugás sobre la mesa. Cartas propias: las dos que recibe cada jugador y que solo él ve. Cartas de la mesa: las que se colocan en el medio y sirven para todos.',
              'Ganar sin mostrar: llevarse el bote porque todos los demás se retiraron, sin necesidad de comparar cartas.',
            ],
          },
        ],
        mistake:
          'Tratar cada mano como si fuera la última: entrar a jugar cartas mediocres porque sí y creer que ganar una mano prueba que jugaste bien. Si cada mano se vive como un todo o nada, el resultado de una sola mano te va a parecer mucho más importante de lo que es.',
        exercises: [
          {
            q: 'Ana y Luis llegan al final de una mano y muestran sus cartas. Ana tiene un par de reyes y Luis un par de dieces. ¿Quién se lleva el bote y por qué?',
            a: [
              'Los dos llegaron al final con las cartas a la vista, así que se compara qué mano es más fuerte.',
              'Par de reyes contra par de dieces: el par de reyes gana, porque un rey es más alto que un diez.',
              'Respuesta: gana Ana y se lleva el bote.',
            ],
          },
          {
            q: 'Bruno, Carla y Diego juegan una mano. Bruno se retira, después se retira Carla y Diego es el único que queda. ¿Tiene Diego que mostrar sus cartas?',
            a: [
              'Estar en la mano es seguir jugando; retirarse es salir de la mano. Si ya no queda nadie para comparar, no hay competencia.',
              'Diego gana el bote en el momento en que Carla se retira, porque no queda nadie más que juegue con él.',
              'Respuesta: no. Diego gana el bote sin mostrar sus cartas: esa es la segunda forma de ganar.',
            ],
          },
          {
            q: '¿Se puede ganar una mano sin tener la mejor carta de la mesa?',
            a: [
              'Pensá en la segunda forma de ganar: si todos los demás se retiran, la mano termina ahí.',
              'En ese caso ni siquiera se comparan cartas: gana el último que quedó en la mano, sea cual sea la suya.',
              'Respuesta: sí. Si todos los demás se retiran, ganás la mano sin importar tus cartas.',
            ],
          },
          {
            q: 'Perdiste una mano en la que tomaste la mejor decisión posible. ¿Eso significa que tu jugada estaba mal?',
            a: [
              'Una sola mano mezcla dos cosas: la calidad de tu decisión y el reparto que te tocó esa vez.',
              'Tu jugada se juzga por lo que te deja en promedio en muchas manos, no por lo que pasó una sola vez.',
              'Respuesta: no. Perdiste esa vez, pero la decisión estaba bien hecha: el póquer se mide en cientos de manos.',
            ],
          },
        ],
      },
      {
        id: 'c01l02',
        chapter: 1,
        num: 2,
        title: 'Las diez manos: el orden de quién gana',
        minutes: 12,
        written: false,
      },
      {
        id: 'c01l03',
        chapter: 1,
        num: 3,
        title: 'Empates, kickers y la mejor de cinco',
        minutes: 13,
        written: false,
      },
      {
        id: 'c01l04',
        chapter: 1,
        num: 4,
        title: 'Del reparto al descubrimiento',
        minutes: 12,
        written: false,
      },
      {
        id: 'c01l05',
        chapter: 1,
        num: 5,
        title: 'Las cuatro rondas de apuestas',
        minutes: 12,
        written: false,
      },
      {
        id: 'c01l06',
        chapter: 1,
        num: 6,
        title: 'Fichas, ciegas, apuestas y el bote',
        minutes: 13,
        written: false,
      },
      {
        id: 'c01l07',
        chapter: 1,
        num: 7,
        title: 'Una mano completa, de principio a fin',
        minutes: 12,
        written: false,
      },
      {
        id: 'c01l08',
        chapter: 1,
        num: 8,
        title: 'Repaso y examen del capítulo',
        minutes: 6,
        written: false,
      },
    ],
  },
];

/** Lecciones del curso en orden de lectura, aplanadas. */
export const INTRO_LESSONS: IntroLesson[] = INTRO_CHAPTERS.flatMap((chapter) => chapter.lessons);

/** Lección por id; undefined para uno desconocido. */
export function getIntroLesson(id: string): IntroLesson | undefined {
  return INTRO_LESSONS.find((lesson) => lesson.id === id);
}

/** Primera lección escrita: punto de entrada de la vista del curso. */
export function firstWrittenIntroLesson(): IntroLesson {
  return INTRO_LESSONS.find((lesson) => lesson.written) ?? INTRO_LESSONS[0];
}
