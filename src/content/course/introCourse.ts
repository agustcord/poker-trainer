// Contenido del «Curso inicial» de póker: capítulos con lecciones largas (10–15 min)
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
    summary: 'Qué es una mano, las dos formas de ganarla y por qué el póker se mide en muchas manos.',
    lessons: [
      {
        id: 'c01l01',
        chapter: 1,
        num: 1,
        title: 'Qué es el póker y cómo se gana una mano',
        minutes: 10,
        written: true,
        idea: 'Gana quien se lleva el bote: o con la mejor mano al final, o haciendo que los demás se retiren.',
        sections: [
          {
            heading: 'Cada mano es una historia corta',
            body: [
              'En el póker se juega mano por mano. Cada mano empieza con un reparto de cartas y termina cuando alguien se lleva el bote: el montón de fichas que se junta en el medio de la mesa.',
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
              'Por eso el póker se mide en cientos de manos, no en una. La promesa del juego es simple: si en cada mano tomás la decisión que más plata te deja en promedio, el resultado a favor se acaba apareciendo.',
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
              'Respuesta: no. Perdiste esa vez, pero la decisión estaba bien hecha: el póker se mide en cientos de manos.',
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
        written: true,
        idea: 'Gana la categoría más alta de las diez manos: si los dos quedan en la misma, se compara la altura y, si empatan del todo, el bote se divide.',
        sections: [
          {
            heading: 'Una sola regla ordena todo',
            body: [
              'Cada mano termina con una pregunta: ¿quién tiene la mejor mano? Para responderla se usan diez categorías, ordenadas de la más fuerte a la más débil. Ese orden no cambia nunca: es la misma regla en todas las mesas y en todos los juegos.',
              'Si dos jugadores llegan al final con categorías distintas, gana el de la categoría más alta. Si quedaron en la misma categoría, recién ahí se mira qué tan alta es la mano dentro de esa categoría. Y si queda exactamente igual, el bote se divide en dos.',
              'El orden completo se aprende de memoria en esta lección: son diez nombres cortos y son la base de todo lo que viene después en el curso.',
            ],
          },
          {
            heading: 'Las cinco más fuertes',
            body: [
              '1. Escalera real: cinco cartas seguidas del mismo palo, de la diez al rey. Es la única mano que no puede ser vencida por ninguna otra.',
              '2. Escalera de color: cinco cartas seguidas del mismo palo que no llegan hasta la diez. Le gana a cualquier color y a cualquier trío.',
              '3. Póker: cuatro cartas del mismo número. 4. Full: un trío y un par; entre dos full gana el del trío más alto, porque el par no decide nada.',
              '5. Color: cinco cartas del mismo palo, en cualquier orden. Entre dos colores gana el más alto; si el más alto coincide, se mira la segunda y así hasta la quinta.',
            ],
          },
          {
            heading: 'Las cinco más débiles',
            body: [
              '6. Escalera: cinco cartas seguidas de palos distintos. Entre dos escaleras gana la que termina más arriba: la escalera al rey le gana a la al nueve.',
              '7. Trío: tres cartas del mismo número. Entre dos tríos gana el más alto; las otras dos cartas no cuentan para nada.',
              '8. Dos pares: dos parejas distintas. Se mira primero el par más alto y después el segundo; si los dos coinciden, gana la carta suelta.',
              '9. Pareja: dos cartas del mismo número; gana el par más alto y después la carta más alta que le quede a cada uno. 10. Carta alta: ninguna de las anteriores.',
            ],
          },
          {
            heading: 'De tus siete cartas solo cuentan cinco',
            body: [
              'Al final de la mano cada jugador tiene siete cartas a la vista: sus dos propias y las cinco de la mesa. Nadie juega con más de cinco: de esas siete se elige la mejor combinación de cinco que se pueda armar.',
              'Tus dos cartas no son obligatorias. Si las cinco de la mesa ya arman algo mejor que lo que suman las tuyas, tu mano se arma entera en la mesa y tus cartas no aportan nada.',
              'Ejemplo: si las cinco de la mesa son A♠ K♠ Q♠ J♠ 10♠, cualquiera en la mano tiene una escalera real, aunque solo tenga cartas mediocres. Como los dos tienen exactamente la misma mano, el bote se divide.',
            ],
          },
          {
            heading: 'La categoría manda, no la carta más alta',
            body: [
              'La confusión más común de los principiantes es mirar solo la carta más alta. La comparación siempre empieza por la categoría: recién cuando los dos están en la misma categoría se desempata por altura.',
              'Ejemplo: Ana termina con un par de ases y Luis con un color. Ana tiene las cartas más altas de las dos, pero Luis tiene una categoría más fuerte: gana Luis y el par de ases no lo salva.',
              'Si los dos tienen color, gana el del color más alto; si el más alto coincide, se compara la segunda carta y así hasta la quinta. Así se resuelve cualquier empate dentro de la misma categoría.',
            ],
          },
          {
            heading: 'Cómo se lee una mano en tres pasos',
            body: [
              'Paso 1: mirá tus dos cartas y las cinco de la mesa. Paso 2: preguntate qué categorías podés armar: ¿trío? ¿color? ¿escalera? ¿dos pares? ¿pareja?',
              'Paso 3: elegí la más fuerte de las que puedas armar con cinco cartas. Si no podés armar ninguna de las diez, jugás con tu carta más alta. Después comparás con la que pueda tener tu rival.',
              'Al principio este recorrido es lento y se hace con la tabla a la vista. Con el tiempo la categoría te va a saltar a la vista: por eso conviene memorizar el orden de las diez manos.',
            ],
          },
        ],
        mistake:
          'Creer que la carta más alta gana la mano: un par de ases le pierde a un color porque el color está más arriba en el orden. Primero se mira la categoría de cada uno y recién adentro de la misma categoría se mira la altura.',
        exercises: [
          {
            q: 'Poné en orden, de más fuerte a más débil: color, dos pares, escalera real, full y trío.',
            a: [
              'Ubicá cada categoría en la lista de las diez manos: escalera real es la primera y carta alta la última.',
              'Full está cuarto y color quinto; trío séptimo y dos pares octavo.',
              'Respuesta: escalera real, full, color, trío, dos pares.',
            ],
          },
          {
            q: 'Las cinco cartas de la mesa son K♠ K♦ K♥ 9♠ 9♣ y tus dos cartas son 2♣ 3♦. ¿Qué mano tenés al final y qué aportan tus cartas?',
            a: [
              'Tus dos cartas se suman a las cinco de la mesa: son siete en total, pero solo pueden contar cinco.',
              'Con las cinco de la mesa ya hay tres reyes y dos nueves: eso es un full, sin ayuda de tus cartas.',
              'Respuesta: tenés un full y tus cartas no aportan nada, porque la mano ya está completa en la mesa.',
            ],
          },
          {
            q: 'Jugador A terminó con dos pares, ases y dieces. Jugador B terminó con un color al diez. ¿Quién gana el bote?',
            a: [
              'Los dos tienen categorías distintas, así que no hace falta comparar carta por carta: manda la categoría más alta.',
              'En el orden de las diez manos, el color está en el quinto lugar y dos pares en el octavo.',
              'Respuesta: gana jugador B, porque el color está más arriba que dos pares.',
            ],
          },
          {
            q: 'Las cinco cartas de la mesa son A♠ K♠ Q♠ J♠ 10♠. Vos tenés 2♣ 3♦ y tu rival tiene cualquier par de cartas. ¿Qué mano tenés y qué pasa con el bote?',
            a: [
              'Las cinco cartas de la mesa son del mismo palo y siguen en orden: eso ya es una escalera real, la mano más fuerte que existe.',
              'Tu rival también arma la escalera real con esas mismas cinco cartas, aunque sus dos cartas sean las peores del mazo.',
              'Respuesta: tenés escalera real y el bote se divide, porque los dos tienen exactamente la misma mano.',
            ],
          },
          {
            q: 'Tus cartas son J♦ J♣ y las de la mesa son J♠ 4♥ 7♣ 2♦ K♠. ¿Qué mano tenés? Si tu rival terminó con un color, ¿gana él o vos?',
            a: [
              'Con tus dos jotas y la de la mesa tenés tres jotas del mismo número: eso es un trío.',
              'Pero un color está en el quinto lugar del orden y un trío en el séptimo.',
              'Respuesta: tenés un trío y perdés: gana el color de tu rival.',
            ],
          },
        ],
      },
      {
        id: 'c01l03',
        chapter: 1,
        num: 3,
        title: 'Empates, kickers y la mejor de cinco',
        minutes: 13,
        written: true,
        idea: 'Cada jugador arma su mejor mano con cinco de las siete cartas que ve: si esas cinco quedan idénticas, el bote se divide; si no, desempata la carta de apoyo más alta.',
        sections: [
          {
            heading: 'Siete cartas, la mano de cinco',
            body: [
              'Al final de la mano cada jugador tiene siete cartas: sus dos propias y las cinco de la mesa. De ahí arma la mejor mano de cinco cartas que pueda. Esas cinco pueden salir de cualquier combinación: las siete tuyas son un menú, no una obligación.',
              'Hay tres formas de armarla: con tus dos cartas y tres de la mesa, con una tuya y cuatro de la mesa, o solo con las cinco de la mesa. Si tus cartas no mejoran nada, tu mano es exactamente la misma que la de todos los demás.',
              'Ejemplo: en la mesa hay un par de reyes y vos no tenés ningún rey, ni tu rival. Los dos juegan el mismo par de la mesa y ninguna de sus dos cartas entra en la mano final.',
            ],
          },
          {
            heading: 'Cuándo se empata de verdad',
            body: [
              'Dos jugadores empatan cuando sus cinco mejores cartas quedan idénticas: mismos números, mismos palos, mismas alturas. No basta con que tengan la misma categoría: tienen que ser las mismas cinco cartas.',
              'Si las cinco son idénticas, no hay ganador: el bote se divide por partes iguales entre los que empataron.',
              'Y si las cinco no son idénticas pero siguen en la misma categoría, ahí sí se desempata carta por carta, de la más alta a la más baja. Esa carta que entra en la comparación cuando todo lo otro coincide es la carta de apoyo, o kicker en la mesa.',
            ],
          },
          {
            heading: 'La carta de apoyo desempata',
            body: [
              'Ejemplo completo: vos tenés A♠10♣ y tu rival A♥K♦, y en la mesa hay A♦7♣4♥2♠9♦. Los dos tienen par de ases, porque el as de la mesa se suma al as de cada uno.',
              'Como el par es el mismo, se mira qué carta de apoyo le queda a cada uno: vos un diez, tu rival un rey. El rey es más alto que el diez, así que gana tu rival.',
              'Con dos pares pasa igual, en dos pasos: primero se comparan los pares más altos, después el segundo par y recién al final la carta de apoyo. Con trío, escalera o color se usa el mismo método: comparar de arriba hacia abajo hasta que alguien se diferencie.',
            ],
          },
          {
            heading: 'Empate exacto: el bote se divide',
            body: [
              'Ejemplo de empate real: en la mesa hay 9♠9♦4♣J♥2♠. Vos tenés J♦5♣ y tu rival J♣3♦. Los dos arman dos pares idénticos: nueves y jotas, con el cuatro de la mesa como carta de apoyo.',
              'Las cinco mejores son exactamente las mismas en los dos casos, así que el bote se divide. Que tus cartas fueran "mejores" no cambia nada: la mano final con la que se compara es idéntica.',
              'El empate exacto es más común de lo que parece: cuando la mesa es fuerte por sí sola, todos terminan con manos parecidas y el bote se reparte.',
            ],
          },
          {
            heading: 'Tres trampas al comparar',
            body: [
              'Trampa uno: contar más de cinco cartas. La mano final tiene cinco exactas. Si para ganar necesitás seis, no ganás: elegí las cinco mejores y compará esas.',
              'Trampa dos: mirar solo tus cartas propias. Las cinco de la mesa también son tuyas: si tus cartas no entran en la mano final, todos juegan lo mismo y el resultado es un empate parejo.',
              'Trampa tres: creer en el empate casi empate. O las cinco mejores son idénticas y se divide el bote, o no lo son y gana uno. No hay punto medio: la comparación es exacta.',
              'Caso que confunde: en la mesa hay Q♠Q♦Q♣7♥2♠. Vos tenés 7♦3♣ y tu rival K♦K♥. Los dos tienen full —trío de damas con par— pero el par de reyes del rival le gana a tu par de sietes: se compara el trío primero, que queda igual, y después el par.',
            ],
          },
          {
            heading: 'Lo que viene: contar cartas',
            body: [
              'Más adelante del curso vas a hacer algo nuevo: en vez de comparar manos ya terminadas, vas a contar cuántas cartas de la mesa todavía pueden mejorar la tuya antes de decidir cuánto apostar.',
              'Para eso va a servir este ejercicio de armar y comparar cinco cartas de siete. Por ahora no hace falta nada más: seguí comparando despacio, carta por carta.',
            ],
          },
        ],
        mistake:
          'Comparar las cartas propias de uno contra las del otro en vez de las cinco mejores de cada uno: un par de ases en la mano pierde contra un trío que arma la mesa, y si tus cinco mejores quedan idénticas a las del rival, el bote se divide aunque tus cartas parezcan más fuertes.',
        exercises: [
          {
            q: 'Mesa: K♠ K♦ 7♣ 3♥ 2♠. Vos tenés K♥ 9♦ y tu rival A♣ A♥. ¿Quién gana la mano? Parece que ganan los ases, pero mirá las cinco mejores de cada uno.',
            a: [
              'Vos tenés tres reyes: los dos de la mesa y el tuyo. Con el nueve de apoyo, tu mano es un trío de reyes.',
              'Tu rival tiene par de ases. Un trío está más arriba que un par en el orden de las diez manos.',
              'Respuesta: ganás vos: trío de reyes contra par de ases.',
            ],
          },
          {
            q: 'Mesa: 9♠ 9♦ 4♣ J♥ 2♠. Vos tenés J♦ 5♣ y tu rival J♣ 3♦. ¿Hay empate o gana alguno?',
            a: [
              'Los dos arman dos pares con las mismas cartas: nueves y jotas; el cuatro de la mesa es la carta de apoyo en los dos casos.',
              'Las cinco mejores quedan idénticas: mismos números y mismos palos.',
              'Respuesta: empate exacto: el bote se divide entre los dos.',
            ],
          },
          {
            q: 'Mesa: A♦ 7♣ 4♥ 2♠ 9♦. Vos tenés A♠ 10♣ y tu rival A♥ K♦. ¿Quién gana y por qué?',
            a: [
              'Ambos tienen par de ases: el as de la mano con el as de la mesa. Las otras cartas de la mesa son iguales para los dos.',
              'Como el par coincide, manda la carta de apoyo: vos tenés un diez y tu rival un rey.',
              'Respuesta: gana tu rival, porque el rey de apoyo es más alto que tu diez.',
            ],
          },
          {
            q: 'Mesa: Q♠ Q♦ Q♣ 7♥ 2♠. Vos tenés 7♦ 3♣ y tu rival K♦ K♥. Los dos tienen full. ¿Quién se lleva el bote?',
            a: [
              'Vos tenés trío de damas con par de sietes; tu rival, trío de damas con par de reyes. El trío es igual en los dos casos.',
              'Entre dos full con el mismo trío, gana el par más alto: reyes contra sietes.',
              'Respuesta: gana tu rival: su full de reyes le gana a tu full de sietes.',
            ],
          },
          {
            q: 'Mesa: K♦ Q♠ J♣ 10♥ 9♠. Vos tenés 2♣ 3♦ y tu rival A♥ 4♣. ¿Qué pasa con el bote?',
            a: [
              'Las cinco de la mesa ya forman una escalera al rey: vos la jugás entera y tus cartas no suman nada.',
              'Tu rival arma esa misma escalera, pero le sobra un as: con el as y las cartas altas de la mesa forma A-K-Q-J-10, una escalera un paso más arriba.',
              'Respuesta: no hay empate: gana tu rival con la escalera al as.',
            ],
          },
        ],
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
