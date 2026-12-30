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
        written: true,
        idea: 'Toda mano sigue el mismo camino: dos cartas para cada uno, tres cartas comunes, una más, una última y el descubrimiento; y puede terminar antes si todos se retiran.',
        sections: [
          {
            heading: 'El camino de toda mano',
            body: [
              'Toda mano recorre el mismo camino, siempre en el mismo orden. No importa cuántos jugadores haya ni cuánto se apueste: las etapas son siempre las mismas cinco, de principio a fin.',
              'El orden es fijo porque reparte la información de a poco: primero tenés tus dos cartas, después aparecen cartas que todos comparten, y recién al final se ve lo que cada uno tenía. Ir de menos a más información es lo que hace que cada decisión importe.',
            ],
          },
          {
            heading: 'Paso a paso: las cinco etapas',
            body: [
              'Etapa uno, el reparto: cada jugador recibe dos cartas propias, boca abajo. Nadie ve las de los demás y todavía no hay cartas en el medio.',
              'Etapa dos, las tres cartas comunes: se colocan tres cartas en el medio, visibles para todos. Es la primera vez que tus cartas se mezclan con cartas que son de todos por igual.',
              'Etapa tres, la cuarta carta común. Etapa cuatro, la quinta carta común: con ella el medio queda completo, con cinco cartas. A partir de ahí no aparecen más cartas.',
              'Etapa cinco, el descubrimiento: los que quedaron en la mano muestran sus cartas y se comparan las cinco mejores de cada uno, como viste en la lección anterior.',
            ],
          },
          {
            heading: 'Las cartas del medio son de todos',
            body: [
              'Las cinco cartas del medio no pertenecen a nadie: las usa cualquiera que siga en la mano. Si tu carta es buena pero el medio te da una mano mejor a todos, todos juegan esa.',
              'Por eso cada uno arma su mano con siete cartas a la vista: sus dos propias y las cinco comunes. Las comunes no juegan "contra" las tuyas: son material compartido para armar las cinco mejores.',
            ],
          },
          {
            heading: 'El descubrimiento: quién compara qué',
            body: [
              'Cuando la quinta carta común está en el medio, la etapa de las cartas terminó. Los jugadores que no se retiraron muestran sus dos cartas y cada uno arma su mejor mano de cinco con las siete que tiene a la vista.',
              'Ahí se aplica lo de las lecciones anteriores: primero se mira la categoría de cada uno y después la carta de apoyo; si las cinco mejores quedan idénticas, el bote se divide.',
              'Quien ya se retiró no compara nada: perdió la mano antes, sin importar las cartas que tenía.',
            ],
          },
          {
            heading: 'La mano puede terminar antes',
            body: [
              'No todas las manos llegan al descubrimiento. Si en cualquier etapa todos los jugadores menos uno se retiran, la mano termina ahí mismo.',
              'El ganador se lleva el bote sin mostrar sus cartas, igual que en la primera lección: da igual cuáles tenía, porque no quedó nadie con quien comparar.',
              'Ese final anticipado es tan normal como el descubrimiento: buena parte de las manos termina antes, porque alguien convence a todos los demás de retirarse.',
            ],
          },
          {
            heading: 'Lo que viene',
            body: [
              'En cada etapa de este camino, antes de que aparezca la siguiente carta, hay una ronda donde todos deciden por turno si siguen en la mano o se retiran, y cuántas fichas agregan al bote.',
              'Esas cuatro rondas son la próxima lección: la etapa y la ronda son el mismo momento visto desde dos lugares, una mirada a las cartas y otra a las fichas.',
            ],
          },
        ],
        mistake:
          'Creer que la mano siempre llega al descubrimiento: si todos se retiran antes, la mano termina ahí y el ganador no muestra nada. Y confundir a quién pertenecen las cartas del medio: son de todos por igual, no del que apostó más.',
        exercises: [
          {
            q: 'Poné en orden las etapas que salieron mezcladas: descubrimiento · quinta carta común · reparto · tres cartas comunes · cuarta carta común.',
            a: [
              'El camino siempre empieza igual: primero cada jugador recibe sus dos cartas propias.',
              'Después las cartas del medio aparecen de a tres, de una y de una; recién al final se muestran las cartas.',
              'Respuesta: reparto → tres cartas comunes → cuarta carta común → quinta carta común → descubrimiento.',
            ],
          },
          {
            q: 'Contá cartas: justo después del reparto, ¿cuántas cartas propias tenés y cuántas hay en el medio? Cuando el medio está completo, ¿cuántas cartas tenés a la vista en total?',
            a: [
              'Al repartir: dos cartas propias y nada en el medio todavía.',
              'Al completarse el medio: cinco cartas comunes; sumando tus dos propias, siete a la vista.',
              'Respuesta: después del reparto, dos propias y cero en el medio; al final, siete cartas a la vista (cinco comunes y dos propias).',
            ],
          },
          {
            q: 'En una mano narrada: cada uno recibió dos cartas; después se pusieron tres en el medio; después, una más. ¿En qué etapa está la mano y qué falta para el descubrimiento?',
            a: [
              'Ya pasaron dos etapas del medio: primero las tres cartas comunes y después la cuarta.',
              'Falta la quinta carta común para que el medio quede completo; recién después viene el descubrimiento.',
              'Respuesta: está después de la cuarta carta común: falta una carta en el medio y después se juega el descubrimiento.',
            ],
          },
          {
            q: '¿Puede terminar una mano sin que haya descubrimiento? Explicá cómo, con un ejemplo.',
            a: [
              'Si en una etapa todos menos uno se retiran, no queda nadie para comparar cartas.',
              'Ejemplo: se pusieron las tres cartas comunes, dos jugadores se retiran y el tercero queda solo: gana el bote ahí, sin mostrar.',
              'Respuesta: sí. La mano termina antes del descubrimiento y el último en quedarse gana sin mostrar sus cartas.',
            ],
          },
        ],
      },
      {
        id: 'c01l05',
        chapter: 1,
        num: 5,
        title: 'Las cuatro rondas de apuestas',
        minutes: 12,
        written: true,
        idea: 'Cada etapa de cartas se intercala con una ronda donde todos deciden por turno: pasar, igualar, subir o retirarse; quien no se retira sigue en la mano.',
        sections: [
          {
            heading: 'Una ronda detrás de cada carta',
            body: [
              'El camino de la mano que viste en la lección anterior se intercala con rondas de decisiones: después de cada etapa de cartas, todos los que siguen en la mano eligen qué hacer con sus fichas. Son cuatro rondas, una por cada etapa.',
              'La etapa mira las cartas y la ronda mira las fichas: son el mismo momento visto desde dos lugares. Mientras las cartas avanzan, las fichas se mueven del bolsillo de cada jugador hacia el bote.',
            ],
          },
          {
            heading: 'Las cuatro rondas en orden',
            body: [
              'Primera ronda: todavía no hay cartas en el medio; cada uno decide con sus dos cartas propias en la mano.',
              'Segunda ronda: llega después de las tres cartas comunes, cuando todos ya vieron la primera tanda de cartas compartidas.',
              'Tercera ronda: después de la cuarta carta común. Cuarta ronda: después de la quinta, con el medio completo.',
              'Después de la cuarta ronda no hay más decisiones: si quedan dos o más jugadores, viene el descubrimiento y se comparan las manos.',
            ],
          },
          {
            heading: 'Las cuatro decisiones',
            body: [
              'Pasar: no poner fichas y seguir en la mano. Solo está disponible cuando nadie apuesta en esa ronda; es la forma de avanzar sin arriesgar nada más.',
              'Igualar: poner la misma cantidad que puso el último que apostó. Es la decisión que mantiene la ronda viva y te deja en la mano.',
              'Subir: poner más que el último que apostó. Obliga a los demás a decidir de nuevo, ahora frente a una cantidad mayor.',
              'Retirarse: salir de la mano. Ya no volvés a jugar en ella y perdés las fichas que habías puesto antes; el bote queda para los que siguen.',
            ],
          },
          {
            heading: 'Quién empieza a decidir',
            body: [
              'Nadie decide todo junto: hay un orden fijo para hablar. Siempre hay un primer decisor y los demás le siguen en esa secuencia, una decisión tras otra.',
              'Ese orden no es siempre el mismo: cambia según la etapa, y la regla que lo define la vas a ver completo en el capítulo 2. Por ahora alcanzá con saber que existe y que nadie salta su turno.',
            ],
          },
          {
            heading: 'La ronda termina cuando todos se ponen de acuerdo',
            body: [
              'La ronda no termina con la primera decisión: sigue hasta que todos los que quedaron en la mano hagan lo mismo —pasar cuando nadie apuesta, o igualar cuando hay apuesta— o se retiren. Recién ahí se reparte la siguiente etapa de cartas.',
              'Por eso una mano puede terminar en cualquier ronda: si todos menos uno se retiran, el último gana el bote sin mostrar sus cartas, igual que viste al principio del curso.',
              'Ejemplo: en la segunda ronda Ana subió, Bruno igualó y Carla se retiró. Como ya no quedan decisiones pendientes, la ronda cierra y viene la cuarta carta común con Ana y Bruno en la mano.',
            ],
          },
        ],
        mistake:
          'Confundir pasar con retirarse: pasar te deja en la mano sin poner fichas nuevas, retirarte te saca de la mano para siempre. Y creer que la ronda termina apenas alguien apuesta: sigue hasta que todos igualen o se retiren.',
        exercises: [
          {
            q: 'Poné en orden las cuatro rondas: después de la cuarta carta común · con solo las cartas propias · después de la quinta carta común · después de las tres cartas comunes.',
            a: [
              'Cada ronda viene después de su etapa de cartas: la primera, antes de que haya cartas en el medio.',
              'Después viene la de las tres comunes, después la de la cuarta y al final la de la quinta.',
              'Respuesta: con solo las cartas propias → después de las tres cartas comunes → después de la cuarta carta común → después de la quinta carta común.',
            ],
          },
          {
            q: 'Mano narrada: todos recibieron dos cartas, se pusieron tres en el medio, Ana subió, Bruno igualó y Carla se retiró. ¿En qué ronda estamos y quiénes siguen en la mano?',
            a: [
              'Las tres cartas comunes ya están en el medio, así que estamos en la segunda ronda.',
              'Carla se retiró y perdió su lugar; Ana y Bruno igualaron sus decisiones, así que la ronda queda cerrada.',
              'Respuesta: segunda ronda; siguen en la mano Ana y Bruno.',
            ],
          },
          {
            q: 'En una ronda, vos apostaste y los demás igualaron todos. ¿Sigue la ronda o termina?',
            a: [
              'Todos igualaron la misma cantidad: no queda nadie pendiente de decidir.',
              'La ronda se cierra cuando todos hacen lo mismo o se retiran; acá todos igualaron.',
              'Respuesta: termina la ronda y sigue la mano con la siguiente etapa de cartas.',
            ],
          },
          {
            q: '¿Cuál de estas cuatro decisiones te deja en la mano sin poner fichas nuevas: igualar, pasar, subir o retirarse?',
            a: [
              'Igualar y subir ponen fichas en el bote; retirarse te saca de la mano.',
              'Pasar avanza sin agregar fichas, pero solo está disponible cuando nadie apuesta.',
              'Respuesta: pasar.',
            ],
          },
          {
            q: 'Ana subió en la segunda ronda y te toca decidir a vos. ¿Podés pasar? ¿Qué opciones te quedan?',
            a: [
              'Pasar solo está disponible cuando nadie apuesta en la ronda; Ana apostó, así que esa puerta está cerrada.',
              'Te quedan tres caminos: igualar la cantidad de Ana, subir más que ella, o retirarte de la mano.',
              'Respuesta: no podés pasar; te quedan igualar, subir o retirarse.',
            ],
          },
        ],
        bridge:
          'Para seguir: en la lección «El precio del bote» vas a aprender a decidir cuánto pagar en cada ronda.',
      },
      {
        id: 'c01l06',
        chapter: 1,
        num: 6,
        title: 'Fichas, ciegas, apuestas y el bote',
        minutes: 13,
        written: true,
        idea: 'Las fichas son la plata de la mesa: hay que ponerlas para jugar —las ciegas arrancan el bote— y nadie puede meter más de lo que tiene enfrente.',
        sections: [
          {
            heading: 'Fichas: la plata de la mesa',
            body: [
              'Las fichas representan plata real. Las llevas del bolsillo al sentarte y, desde ahí, solo se juega con lo que hay enfrente sobre la mesa: la plata del bolsillo no entra en las manos.',
              'Por eso cada mano tiene un techo natural: nadie puede apostar más fichas de las que tiene delante. Si se le acaban, su participación en esa mano terminó ahí.',
            ],
          },
          {
            heading: 'Por qué hay ciegas',
            body: [
              'Si nadie pusiera fichas antes de recibir cartas, nadie jugaría: todos esperarían cartas buenas gratis y la mano se caería siempre. Para evitarlo, dos jugadores ponen una cantidad mínima antes del reparto: son las ciegas.',
              'La primera es chica y la segunda es grande, el doble de la chica. Las pone en orden dos jugadores distintos, y ese orden rota entre los jugadores mano a mano; el capítulo 2 lo ve en detalle.',
              'Ese dinero ya arranca en el medio: el bote nace con las ciegas, así que siempre hay algo por qué jugar desde el primer segundo de la mano.',
            ],
          },
          {
            heading: 'El bote',
            body: [
              'El bote es el montón de fichas que se junta en el medio: las ciegas, las apuestas de cada ronda y todo lo que los jugadores fueron agregando mientras la mano avanzaba.',
              'Lo gana el de la mejor mano en el descubrimiento, o el último en quedarse si todos los demás se retiraron. Nadie más puede llevárselo: hasta que la mano termina, el bote es territorio en disputa.',
            ],
          },
          {
            heading: 'Apuesta, subir e igualar, en fichas',
            body: [
              'Apostar es poner fichas para seguir jugando y tener la chance de ganar lo que hay en el medio. Igualar es poner exactamente la misma cantidad que puso el último que apostó; subir es poner más.',
              'Ejemplo: el bote tiene 800 fichas y Ana apuesta 300. Para igualar, ponés 300 y seguís en la mano con la misma cantidad que ella en juego. Si subís a 600, ahora es Ana quien decide si iguala tu subida o se retira.',
              'En cada ronda la cuenta es simple: quién puso cuánto y cuánto te cuesta seguir. Los números finos de cuánto conviene apostar los vas a ver después; acá alcanza con seguir el movimiento de las fichas.',
            ],
          },
          {
            heading: 'Todo apuesta: el tope de cada uno',
            body: [
              'Si querés apostar todo lo que tenés, se llama todo apuesta: ponés la totalidad de tus fichas y no te queda nada más para poner en el resto de la mano.',
              'El bote desigual se resuelve por partes. Ejemplo: Ana tiene 2.000 fichas y hace todo apuesta; vos tenés 600 e igualás con tus 600. Los dos compiten por la parte igualada: 800 de cada uno. Los 1.400 que Ana puso de más —porque nadie alcanzaba a igualarlos— le vuelven a ella.',
              'Nadie pierde plata porque otro tenga más: la parte que todos pudieron igualar se juega entre todos; lo demás se devuelve a quien puso de más. Así el juego sigue siendo parejo aunque los montos no lo sean.',
            ],
          },
        ],
        mistake:
          'Creer que podés meter más fichas de las que tenés enfrente, o que la plata del bolsillo entra en la mano. Y confundir igualar con subir: igualar imita la cantidad puesta, subir la aumenta y obliga a los demás a decidir de nuevo.',
        exercises: [
          {
            q: '¿Por qué las ciegas se ponen antes de recibir las cartas y no después?',
            a: [
              'Si fuera después o opcional, todos esperarían cartas buenas sin poner nada y no habría juego.',
              'Las ciegas garantizan que siempre haya fichas en el medio desde el inicio de la mano.',
              'Respuesta: para que siempre haya fichas en juego y nadie pueda esperar gratis cartas buenas.',
            ],
          },
          {
            q: 'Tenés 1.500 fichas enfrente. ¿Cuánto es lo máximo que podés poner en una apuesta?',
            a: [
              'La regla de la mesa: solo entra lo que está sobre la mesa, no lo del bolsillo.',
              'Al llegar a ese tope no te queda más: sería todo apuesta.',
              'Respuesta: 1.500 fichas, tu total. Si las pones todas, es todo apuesta.',
            ],
          },
          {
            q: 'El bote tiene 800 fichas y Ana apuesta 300. ¿Cuánto ponés para igualarla y seguir en la mano?',
            a: [
              'Igualar significa poner la misma cantidad que puso el último que apostó.',
              'El bote de 800 no cambia tu decisión: es lo que ya está en juego, no lo que te cuesta seguir.',
              'Respuesta: 300 fichas.',
            ],
          },
          {
            q: 'Ana hace todo apuesta con 2.000 fichas y vos igualás con tus 600. ¿Cuánto se devuelve a Ana y por cuánto compiten los dos?',
            a: [
              'La parte igualada es la que los dos pudieron cubrir: 600 de Ana contra tus 600.',
              'De Ana, 600 entran a esa parte y los 1.400 restantes no son igualados por nadie.',
              'Respuesta: se devuelven 1.400 fichas a Ana y los dos compiten por un bote de 1.200.',
            ],
          },
          {
            q: 'Mano: las ciegas pusieron 100 y 200, Ana igualó 200, vos igualaste 200 y Carla se retiró sin poner nada más. ¿Cuánto hay en el bote y quién puede llevárselo?',
            a: [
              'Sumá todo lo que quedó en el medio: 100 de la ciega chica, 200 de la grande, 200 de Ana y 200 tuyos.',
              'Carla se retiró, así que ya no compite: el bote queda entre Ana y vos.',
              'Respuesta: 700 fichas en el bote; lo gana Ana o vos, según el descubrimiento —o uno solo si el otro se retira—.',
            ],
          },
        ],
        bridge:
          'Para seguir: en la lección «Cuánto apostar» vas a aprender a decidir el tamaño de cada apuesta.',
      },
      {
        id: 'c01l07',
        chapter: 1,
        num: 7,
        title: 'Una mano completa, de principio a fin',
        minutes: 12,
        written: true,
        idea: 'Una mano de cuatro jugadores narrada paso a paso, con fichas reales en cada ronda: el lector aplica todo lo anterior y encuentra el error escondido en la narración.',
        sections: [
          {
            heading: 'La mesa y los cuatro jugadores',
            body: [
              'Cuatro jugadores alrededor de la mesa: Ana, Bruno, Carla y Diego. Ana pone la ciega chica de 100 fichas y Bruno la ciega grande de 200; con eso el bote arranca en 300 antes de que nadie reciba cartas.',
              'El reparto les da a cada uno dos cartas propias: Ana recibe A♠ J♦, Bruno K♣ Q♣, Carla 9♥ 9♠ y Diego 7♦ 3♣. Nadie ve las cartas de los demás; hasta acá, solo vos sabés lo que tenés.',
              'La mano que sigue se narra ronda por ronda. Mirá cada decisión con la mirada de las lecciones anteriores: las cartas, las etapas, las fichas y el bote.',
            ],
          },
          {
            heading: 'Primera ronda: con solo las cartas propias',
            body: [
              'Todavía no hay cartas en el medio. Carla apuesta 300; Diego, con 7♦ 3♣, se retira de inmediato. Ana iguala hasta 300 y Bruno también: los tres quedan con la misma cantidad en juego.',
              'El bote queda en 900 fichas: 300 de Carla más 300 de Ana más 300 de Bruno. Diego no puso nada en esta ronda porque salió antes de igualar.',
              'Ojo con lo que cada uno cree que tiene: con solo las cartas propias, Carla tiene par de nueves y los demás ni siquiera eso. Pero nadie lo sabe todavía, ni siquiera Carla: las cartas del medio están por venir.',
            ],
          },
          {
            heading: 'Segunda ronda: las tres cartas comunes',
            body: [
              'Llegan las tres cartas comunes: Q♦ 8♣ 4♠. Ana pasa; Bruno apuesta 400; Carla iguala 400; Ana, que pasó antes, ahora se retira. Quedan Bruno y Carla.',
              'El bote pasa a 1.700 fichas: los 900 de antes más 400 de Bruno y 400 de Carla.',
              'Mirá las manos nuevas: la dama de la mesa se une a la Q♣ de Bruno y le forma par de damas con rey de apoyo. Las nueves de Carla siguen siendo par de nueves. Ana, con A♠ J♦, se quedó con carta alta y por eso se retiró.',
            ],
          },
          {
            heading: 'Tercera y cuarta ronda',
            body: [
              'Cuarta carta común: 2♣. No cambia nada para nadie. Bruno apuesta 700 y Carla iguala 700; el bote sube a 3.100 fichas.',
              'Quinta carta común: J♥. La mano de Ana habría mejorado —su jota forma par— pero Ana ya no está: se retiró en la segunda ronda. Bruno apuesta 1.000 y Carla iguala 1.000. El bote queda en 5.100 fichas.',
              'El medio está completo y no quedan decisiones: con Bruno y Carla en la mano, toca el descubrimiento.',
            ],
          },
          {
            heading: 'El descubrimiento, con un error escondido',
            body: [
              'Bruno muestra K♣ Q♣: con la Q♦ de la mesa arma par de damas, con el rey como carta de apoyo. Carla muestra 9♥ 9♠: par de nueves. Las dos manos son de la misma categoría —pareja— pero las damas son más altas que las nueves.',
              'Gana Bruno y se lleva el bote de 5.100 fichas. Hasta acá, todo lo que viste en las lecciones anteriores, aplicado en una mano real.',
              'Pero el narrador de esta mano escribió algo equivocado: «Carla gana, porque sus dos nueves forman par y Bruno solo tiene una dama». Encontrá el error: la Q♣ de Bruno también forma par —se une a la Q♦ de la mesa— y un par de damas le gana a un par de nueves. No gana quien tiene más cartas iguales, gana la categoría más alta.',
            ],
          },
          {
            heading: 'La variante: ganar sin mostrar',
            body: [
              'Ahora la misma mano con un final distinto: en la tercera ronda, tras la apuesta de 700 de Bruno, Carla se retira en vez de igualar.',
              'La mano termina ahí: Bruno gana el bote sin mostrar sus cartas, igual que viste en la primera lección. Da lo mismo cuáles tenía, porque no quedó nadie con quien comparar.',
              'Una misma mano puede terminar de dos formas: con cartas sobre la mesa o con todos retirados. Los dos caminos pagan igual: el bote es del último que queda en pie.',
            ],
          },
        ],
        mistake:
          'Creer que gana quien tiene más cartas iguales en la mano, o leer la narración sin verificarla: el error del narrador era dar por ganadora a Carla con par de nueves contra un par de damas que Bruno armaba con la mesa. Comparar siempre las cinco mejores de cada uno, categoría por categoría.',
        exercises: [
          {
            q: 'En el descubrimiento de la mano narrada, ¿quién gana y con qué mano de cinco?',
            a: [
              'Bruno: par de damas —la Q♣ suya con la Q♦ de la mesa— con rey de apoyo. Carla: par de nueves.',
              'Ambas son categoría pareja; en la comparación, las damas son más altas que las nueves.',
              'Respuesta: gana Bruno con par de damas, y se lleva el bote de 5.100 fichas.',
            ],
          },
          {
            q: 'El narrador escribió: «Carla gana, porque sus dos nueves forman par y Bruno solo tiene una dama». ¿Cuál es el error?',
            a: [
              'La Q♣ de Bruno también forma par: se une a la Q♦ que está en el medio, así que Bruno tiene par, no una dama suelta.',
              'Además, un par de damas está más arriba que un par de nueves en el orden de las diez manos.',
              'Respuesta: el error es doble: Bruno también tiene par y, encima, su par es más alto; gana Bruno.',
            ],
          },
          {
            q: '¿Cuánto hay en el bote al final de la segunda ronda, cuando Ana se retira?',
            a: [
              'Al cierre de la primera ronda el bote tenía 900 fichas.',
              'En la segunda, Bruno y Carla pusieron 400 cada uno y Ana no agregó nada al retirarse.',
              'Respuesta: 1.700 fichas (900 + 400 + 400).',
            ],
          },
          {
            q: 'En la tercera ronda Bruno apuesta 700. ¿Qué opciones le quedan a Carla y qué pasa con el bote si iguala?',
            a: [
              'Carla no puede pasar: hay una apuesta en la ronda. Le quedan igualar 700 o retirarse de la mano.',
              'Si iguala, el bote suma 700 de Bruno y 700 suyos sobre los 1.700 que ya había.',
              'Respuesta: le quedan igualar o retirarse; si iguala, el bote queda en 3.100 fichas.',
            ],
          },
          {
            q: 'En la variante, Carla se retira en la tercera ronda. ¿Quién gana, cuánto y hay descubrimiento?',
            a: [
              'Sin descubrimiento: no queda nadie con quien comparar cartas.',
              'Bruno es el último en quedarse, así que gana todo lo acumulado hasta ese momento sin mostrar sus cartas.',
              'Respuesta: gana Bruno el bote sin mostrar, y no hay descubrimiento.',
            ],
          },
        ],
        bridge:
          'Para seguir: en «Repaso y examen del capítulo» cerrás el capítulo con una autoevaluación y un examen corto.',
      },
      {
        id: 'c01l08',
        chapter: 1,
        num: 8,
        title: 'Repaso y examen del capítulo',
        minutes: 6,
        written: true,
        idea: 'Si respondés estas nueve preguntas, el capítulo está aprendido; si dudás en alguna, volvé a esa lección antes de seguir.',
        sections: [
          {
            heading: 'Checklist: qué deberías poder hacer',
            body: [
              'Lección 1.1: explicás las dos formas de ganar una mano —la mejor mano en el descubrimiento o el último en quedarse si todos los demás se retiran— y sabés de dónde sale el bote. Lección 1.2: nombrás las diez manos en orden, de la escalera real a la carta alta.',
              'Lección 1.3: de siete cartas armás la mejor mano de cinco, sabés qué carta de apoyo desempata y cuándo un empate divide el bote. Lección 1.4: contás las cinco etapas en orden y sabés que las cartas del medio son de todos.',
              'Lección 1.5: nombrás las cuatro rondas y las cuatro decisiones —pasar, igualar, subir, retirarse—. Lección 1.6: explicás por qué existen las ciegas, cuánto puede llevarse el ganador y por qué nadie puede meter más fichas de las que tiene enfrente.',
              'Lección 1.7: seguís una mano completa ronda por ronda y encontrás el error escondido en la narración. Si alguna de estas frases te suena ajena, esa es la lección a la que hay que volver antes de rendir.',
            ],
          },
          {
            heading: 'Cómo rendir el examen',
            body: [
              'Son nueve preguntas con la respuesta plegable. Respondé antes de abrir cada respuesta: el valor del examen está en intentarlo primero, no en leer la solución.',
              'Si acertás sin dudar, esa pregunta está aprendida. Si dudás o te equivocás, marcála y volvé a la lección correspondiente; no hace falta repetir el capítulo entero, solo esa parte.',
              'El examen no tiene prisa ni nota: es un diagnóstico para saber dónde seguir. Podés rendirlo hoy y volver a rendirlo cuando termines el curso entero, para comparar.',
            ],
          },
          {
            heading: 'Lo que cubre el examen',
            body: [
              'Las nueve preguntas recorren el capítulo entero: el orden de las diez manos, la carta de apoyo y los empates, las cinco etapas, las cuatro rondas, las ciegas, el bote, el tope de las fichas y una mano completa narrada.',
              'Ninguna pregunta sale de lo que se explicó en las lecciones anteriores. Si alguna te toma por sorpresa, esa es una señal de que falta práctica en esa lección, no de que falte memoria.',
            ],
          },
          {
            heading: 'Después del capítulo',
            body: [
              'Cuando respondas las nueve sin mirar, el capítulo 1 está cerrado: ya sabés qué es el póker, cómo se gana una mano y cómo se juega una entera, de principio a fin.',
              'En el capítulo 2 aprendés quién decide primero en cada ronda: el orden de apuestas, las posiciones alrededor de la mesa y por qué importa ser el último en hablar.',
            ],
          },
        ],
        mistake:
          'Rendir el examen leyendo las respuestas de una: solo mide lo que sabés si respondés antes de abrir la plegada. Y pasar de capítulo con una pregunta sin responder: cada duda señala la lección exacta a la que hay que volver.',
        exercises: [
          {
            q: 'Ordená de más a menos fuerte: par, escalera de color, trío, color.',
            a: [
              'En el orden de las diez manos, la escalera de color está arriba de todo este grupo y el par, abajo.',
              'Entre color y trío va primero el trío: a la escalera de color solo la supera la escalera real.',
              'Respuesta: escalera de color → trío → color → par.',
            ],
          },
          {
            q: 'Vos tenés A♠ J♦ y tu rival A♥ K♣; en la mesa hay A♦ 9♣ 5♥ 2♠ 8♦. ¿Quién gana? Y si las cinco mejores de los dos quedaran idénticas, ¿qué pasaría?',
            a: [
              'Los dos tienen par de ases con la carta de la mesa; manda la carta de apoyo: tu rival tiene un rey y vos una jota.',
              'Si las cinco mejores fueran idénticas, no habría ganador de ninguna de las dos.',
              'Respuesta: gana tu rival con el rey de apoyo; si las cinco quedaran idénticas, el bote se divide.',
            ],
          },
          {
            q: 'Nombrá las cinco etapas de una mano, en orden.',
            a: [
              'Empieza el reparto con dos cartas propias para cada uno; después las cartas del medio aparecen de a tres, de una y de una.',
              'Cuando el medio queda completo con cinco cartas, viene el descubrimiento, donde se comparan las manos.',
              'Respuesta: reparto → tres cartas comunes → cuarta carta común → quinta carta común → descubrimiento.',
            ],
          },
          {
            q: '¿Cuáles son las cuatro decisiones de una ronda y cuál te deja en la mano sin poner fichas nuevas?',
            a: [
              'Las cuatro son pasar, igualar, subir y retirarse; cada una responde a un momento distinto de la ronda.',
              'Pasar avanza sin fichas nuevas, pero solo está disponible cuando nadie apuesta en esa ronda.',
              'Respuesta: pasar, igualar, subir y retirarse; la que no pone fichas nuevas es pasar.',
            ],
          },
          {
            q: '¿Para qué existen las ciegas y cuánto ponen la ciega chica y la grande?',
            a: [
              'Sin ciegas nadie pondría fichas antes de ver cartas y la mano no arrancaría nunca: todos esperarían gratis.',
              'La chica pone una cantidad mínima y la grande el doble de esa, y ese turno rota entre los jugadores.',
              'Respuesta: existen para que siempre haya fichas en el bote desde el inicio; la grande pone el doble que la chica.',
            ],
          },
          {
            q: 'Las ciegas pusieron 50 y 100. Ana apuesta 100, vos igualás 100 y Carla se retira sin agregar nada. ¿Cuánto hay en el bote?',
            a: [
              'Sumá todo lo que quedó en el medio: 50 de la ciega chica, 100 de la grande, 100 de Ana y 100 tuyos.',
              'Carla no agregó fichas al retirarse, así que no entra en la suma.',
              'Respuesta: 350 fichas.',
            ],
          },
          {
            q: '¿Qué pasa cuando alguien hace todo apuesta con más fichas de las que los demás pueden igualar?',
            a: [
              'La parte que todos pudieron cubrir se juega entre quienes la igualaron, con la misma cantidad de cada uno.',
              'Lo que el jugador puso de más —porque nadie alcanzaba a igualarlo— le vuelve a él.',
              'Respuesta: el bote se divide en partes: la igualada se compite y el resto se devuelve a quien puso de más.',
            ],
          },
          {
            q: '¿Cuáles son las dos formas de ganar una mano? Dá un ejemplo de cada una.',
            a: [
              'Una es con la mejor mano de cinco en el descubrimiento; la otra es cuando todos los demás se retiran.',
              'Ejemplo de la segunda: en cualquier ronda todos se retiran menos uno, y ese gana el bote sin mostrar sus cartas.',
              'Respuesta: ganar con la mejor mano en el descubrimiento, o ganar porque todos los demás se retiraron.',
            ],
          },
          {
            q: 'En la mano de la lección anterior, el narrador escribió: «Carla gana con par de nueves porque Bruno solo tiene una dama». ¿Es correcto?',
            a: [
              'No: la Q♣ de Bruno se une a la Q♦ de la mesa y le forma par de damas; no tiene una dama suelta.',
              'Además, un par de damas le gana a un par de nueves en el orden de las diez manos.',
              'Respuesta: no es correcto; gana Bruno con par de damas.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'c02',
    num: 2,
    title: 'Mesa, ciegas, botón y acciones',
    summary: 'En qué asiento estás, en qué orden se habla en cada ronda y qué decisiones existen.',
    lessons: [
      {
        id: 'c02l01',
        chapter: 2,
        num: 1,
        title: 'El asiento que manda: el botón',
        minutes: 10,
        written: true,
        idea: 'Una ficha marca el botón: rota cada mano y quien la tiene actúa último tras las tres cartas comunes — ver antes de decidir es la ventaja.',
        sections: [
          {
            heading: 'Qué es el botón',
            body: [
              'En la mesa hay una ficha redonda con la letra D que descansa frente a un asiento. Ese disco es el botón: no es un premio ni un título, es una marca que dice en qué asiento estás jugando esa mano.',
              'La ficha identifica a un jugador durante toda la mano: quien la tiene enfrente es «el del botón». De ese asiento se calcula todo lo demás de la mesa, desde dónde van las ciegos hasta quién cierra cada ronda.',
              'Nadie es dueño del botón. En cada mano nueva la ficha pasa al asiento siguiente, así que cada uno ocupa ese lugar solo unas manos por noche. Por eso el botón se llama el asiento que manda: manda distinto en cada mano.',
            ],
          },
          {
            heading: 'La ficha rota en cada mano',
            body: [
              'La rotación sigue siempre el mismo sentido: el de las agujas del reloj. En una mesa de seis asientos, si en la mano 1 la ficha está frente a Ana, en la mano 2 estará frente a Bruno —el siguiente en ese sentido— y en la mano 3 frente a Carla.',
              'Los jugadores no se mueven de silla: el que viaja es la ficha. Por eso, a lo largo de una noche, cada uno termina sentado en el botón más o menos la misma cantidad de veces. Nadie se queda con la ventaja para siempre.',
              'Fijarse dónde está la ficha es lo primero que conviene hacer al sentarse a una mesa nueva. Con esa sola mirada ya sabés quién manda en la mano que está por repartirse.',
            ],
          },
          {
            heading: 'Las ciegos arrancan desde el botón',
            body: [
              'Ya sabés de la lección «Fichas, ciegas, apuestas y el bote» qué son las ciegos: las dos fichas que ponen dos jugadores antes del reparto para que siempre haya algo que ganar. Acá las ubicás en el mapa: son los dos asientos que siguen al botón en sentido de aguja del reloj.',
              'Ejemplo con la misma mesa: la ficha está frente a Ana. Entonces Bruno pone la ciega chica y Carla la ciega grande. Si la ficha rota, las ciegos rotan con ella: nunca son siempre las mismas dos personas.',
              'Ese es otro motivo por el que el botón manda: las ciegos se calculan desde su asiento. Cuando la ficha se mueve, se mueve también quién paga cada mano.',
            ],
          },
          {
            heading: 'Actuar último: la ventaja del botón',
            body: [
              'En cada ronda que se juega con cartas comunes en la mesa —las tres de una vez, después la cuarta y al final la quinta—, el botón es el último en hablar. Es la única posición desde la que decidís viendo antes qué hicieron todos los demás: mirás y recién entonces elegís.',
              'Ejemplo: con tres cartas comunes en la mesa, Bruno decide sin saber qué harán Carla ni Ana; Carla decide viendo a Bruno; Ana, que está en el botón, ve a los dos y recién ahí elige. Quien cierra la ronda tiene la última palabra y la información más completa.',
              'La ventaja no son las cartas: es llegar al momento de decidir con más datos que los demás. Una mano común bien usada desde el botón rinde más que la misma mano jugada en un asiento donde tenés que elegir antes de ver qué hacen los otros.',
            ],
          },
        ],
        mistake:
          'Confundir el botón con el jugador que reparte las cartas, o con el más experimentado de la mesa, y quedarse mirando a la persona en vez de la ficha. El botón es una marca que rota cada mano: lo que importa es el asiento que ocupa en esta mano, no quién lo tiene.',
        exercises: [
          {
            q: 'Mesa de seis asientos. En sentido de aguja del reloj el orden es Ana → Bruno → Carla → Diego → Elena → Federico, y la ficha D está frente a Carla. ¿Quién tiene el botón y quiénes ponen las ciegos?',
            a: [
              'El botón es el asiento frente al que descansa la ficha: con la D enfrente, el botón es Carla.',
              'Las ciegos son los dos asientos que siguen a la ficha en el mismo sentido: Diego pone la ciega chica y Elena la ciega grande.',
              'Respuesta: el botón es Carla; ciega chica Diego y ciega grande Elena.',
            ],
          },
          {
            q: 'En la mano 1 la ficha está frente a Ana (orden en sentido de aguja del reloj: Ana → Bruno → Carla → Diego → Elena → Federico). ¿Dónde estará el botón en la mano 2 y en la mano 3?',
            a: [
              'Cada mano nueva mueve la ficha un asiento, siempre en el mismo sentido de las agujas del reloj.',
              'Mano 2: la ficha pasa de Ana a Bruno. Mano 3: de Bruno a Carla.',
              'Respuesta: en la mano 2 el botón es Bruno y en la mano 3 es Carla.',
            ],
          },
          {
            q: 'Mano 1: la ficha está frente a Diego, que es el último en hablar en cada ronda con cartas comunes. En la mano 2, ¿quién gana esa ventaja de cerrar las rondas y quién la pierde?',
            a: [
              'La ventaja de actuar último la tiene el asiento de la ficha, y la ficha avanza un asiento en sentido de aguja del reloj.',
              'En la mano 2 la ficha está frente a Elena: ella pasa a ser la última en hablar y Diego deja de serlo.',
              'Respuesta: gana la ventaja Elena y la pierde Diego.',
            ],
          },
          {
            q: 'Con tres cartas comunes en la mesa, todos los demás deciden antes que Ana, que está en el botón. ¿Qué gana Ana con eso y qué le habría pasado en cualquier otro asiento?',
            a: [
              'Ana decide mirando lo que ya hicieron los demás: entra a la ronda con toda la información y cierra ella.',
              'En cualquier otro asiento habría tenido que elegir antes de ver alguna de esas decisiones, adivinando.',
              'Respuesta: gana decidir con información completa; en otro asiento habría decidido sin ver a los demás.',
            ],
          },
        ],
        bridge:
          'Para seguir: en la lección «El botón manda» vas a aplicar esta idea en la mesa, decidiendo desde el botón con las tres cartas comunes ya repartidas.',
      },
      {
        id: 'c02l02',
        chapter: 2,
        num: 2,
        title: 'Quién habla primero: el orden de apuestas',
        minutes: 12,
        written: true,
        idea: 'Cada ronda sigue un orden fijo: antes de las tres cartas comunes arranca el primer asiento y cierra la ciega grande; con cartas en la mesa arrancan las ciegos y cierra el botón.',
        sections: [
          {
            heading: 'Un orden fijo para hablar',
            body: [
              'En la lección «Las cuatro rondas de apuestas» viste que las decisiones se toman una tras otra y que nadie salta su turno. Ese orden es el orden de apuestas: la fila en la que se habla cada ronda, conocida por todos y siempre igual dentro de una misma ronda.',
              'La fila se cuenta a partir del botón: la ficha que viste en la lección anterior marca el punto de referencia de la mesa, y desde su asiento se cuentan los demás asientos en sentido de aguja del reloj. Por eso, en la misma mesa, mover la ficha cambia quién habla antes y quién habla después.',
              'Solo una cosa cambia de una ronda a otra: en qué momento de la mano se hace la pregunta. La ronda que sigue al reparto tiene su propia fila, y las rondas con cartas en el medio tienen otra distinta. Son dos filas y se aprenden de memoria.',
            ],
          },
          {
            heading: 'La primera ronda: arranca el primer asiento',
            body: [
              'La primera ronda es la que viene después del reparto, con solo las dos cartas propias en la mano y todavía nada en el medio. Ahí arranca el primer asiento: el que queda inmediatamente después de la ciega grande, contando en sentido de aguja del reloj.',
              'Después le siguen los asientos del medio y el corte, en ese mismo sentido; después el botón; después la ciega chica; y por último la ciega grande, que cierra la ronda. La fila completa es: primer asiento → asientos del medio → corte → botón → ciega chica → ciega grande.',
              'Las ciegos cierran esta primera ronda. Pusieron sus fichas antes del reparto sin preguntar, y recién cuando todos los demás decidieron llega el momento de que respondan: cierran con la información más completa de la ronda.',
            ],
          },
          {
            heading: 'Con cartas en el medio: arrancan las ciegos',
            body: [
              'En las rondas siguientes —la que llega con las tres cartas comunes, después la de la cuarta carta común y al final la de la quinta— la fila se da vuelta en los extremos: arranca la ciega chica, le sigue la ciega grande, después vienen el primer asiento, los asientos del medio y el corte, y cierra el botón.',
              'Es la misma fila de siempre con los dos extremos cruzados: las ciegos pasan del final al principio y el botón pasa del principio al final. El medio de la fila no se mueve. Por eso el botón es el asiento que manda: en cada ronda con cartas en el medio es el último en decidir, con todas las decisiones anteriores ya sobre la mesa.',
              'Ejemplo con la mesa de la lección anterior —Ana en el botón, Bruno ciega chica, Carla ciega grande, Diego primer asiento, Elena asiento del medio y Federico corte—: en la primera ronda hablan Diego, Elena, Federico, Ana, Bruno y Carla; con las tres cartas comunes hablan Bruno, Carla, Diego, Elena, Federico y Ana.',
            ],
          },
          {
            heading: 'Llegar tarde a decidir',
            body: [
              'Quien habla primero decide sin haber visto nada de los demás; quien habla al final ya vio todas las decisiones anteriores a la suya. Nadie decide con información completa: siempre queda la decisión de los que siguen después en la fila. Lo que cambia es cuánta información tenés cuando te toca elegir.',
              'Por eso conviene saber dónde estás antes de decidir: si quedan asientos por hablar, falta información; si no queda ninguno, tenés la ronda entera a la vista. Preguntarte «¿quién ya habló y quién falta?» antes de elegir es suficiente para no perder el hilo de la mano.',
              'Cada asiento gana la última palabra en alguna ronda y la pierde en otra. La ciega grande cierra la primera y el botón cierra las demás: por eso en la lección anterior el botón era el asiento con más ventaja, y por eso también lo es llegar al final de cualquier fila.',
            ],
          },
        ],
        mistake:
          'Creer que el orden es el mismo en las cuatro rondas, o que el botón habla primero en todas. Los extremos se cruzan: en la primera ronda arranca el primer asiento y cierra la ciega grande; en las demás arranca la ciega chica y cierra el botón. Y es común pensar que la ciega grande arranca la mano por ser la que pone más fichas: es, en cambio, la última en decidir la primera ronda.',
        exercises: [
          {
            q: 'Mesa de seis asientos: Ana en el botón, Bruno ciega chica, Carla ciega grande, Diego primer asiento, Elena asiento del medio y Federico corte. En la ronda que sigue al reparto, ¿quién decide primero y quién cierra?',
            a: [
              'Esa ronda arranca en el primer asiento, el que sigue a la ciega grande, y avanza en sentido de aguja del reloj: Diego, Elena, Federico, Ana, Bruno y Carla.',
              'La ciega grande es la última de la fila, así que cierra la ronda.',
              'Respuesta: decide primero Diego y cierra Carla.',
            ],
          },
          {
            q: 'En la misma mesa, ¿quién decide primero y quién cierra la ronda que llega con las tres cartas comunes?',
            a: [
              'Con cartas en el medio la fila se da vuelta en los extremos: arranca en la ciega chica y termina en el botón.',
              'El orden completo es Bruno, Carla, Diego, Elena, Federico y Ana.',
              'Respuesta: decide primero Bruno y cierra Ana.',
            ],
          },
          {
            q: 'En la mano siguiente la ficha del botón pasó a Bruno. ¿Quién cierra la ronda que sigue al reparto y quién cierra la ronda con las tres cartas comunes?',
            a: [
              'Con el botón en Bruno, la ciega chica es Carla y la ciega grande es Diego; la primera ronda la cierra la ciega grande.',
              'Las rondas con cartas en el medio las cierra el botón, que ahora es Bruno.',
              'Respuesta: cierra la primera ronda Diego y cierra la de las tres cartas comunes Bruno.',
            ],
          },
          {
            q: 'En una ronda, los tres jugadores que hablan antes que vos se retiran todos. ¿Qué sabés en tu decisión que no sabían los que hablaron primero, y qué sigue sin saberse?',
            a: [
              'Sabés sus tres decisiones: ya están tomadas y son dato de la ronda en curso.',
              'Sigue sin saberse la de los que hablan después de vos: esa nunca la podés ver por adelantado.',
              'Respuesta: sabés las decisiones ya tomadas y falta la de los que siguen; por eso quien cierra la ronda tiene más información y quien abre, menos.',
            ],
          },
        ],
        bridge:
          'Para seguir: en la lección «Las cinco decisiones de una ronda» vas a ver qué opciones tenés cuando llega tu momento en la fila, vengas del asiento que vengas.',
      },
      {
        id: 'c02l03',
        chapter: 2,
        num: 3,
        title: 'Las cinco decisiones de una ronda',
        minutes: 12,
        written: true,
        idea: 'Cada decisión del póquer es una de cinco: pasar, apostar, igualar, subir o retirarse; cuál te toca depende de si alguien apostó antes en la ronda.',
        sections: [
          {
            heading: 'Cinco decisiones para un solo momento',
            body: [
              'En la lección «Las cuatro rondas de apuestas» viste cuatro decisiones: pasar, igualar, subir y retirarse. Hay una quinta —apostar— y las cinco juntas cubren todo lo que puede pasar cuando llega tu turno en la fila.',
              'La lista no crece: sea cual sea la etapa, el asiento o tu cantidad de fichas, tu decisión termina en una de esas cinco. Lo que cambia no es el menú, sino cuáles están abiertas en ese momento.',
              'La regla que abre o cierra cada puerta es una sola: si alguien ya apostó antes que vos en esta ronda. Nadie apostó → quedan dos caminos; alguien apostó → quedan tres.',
            ],
          },
          {
            heading: 'Cuando nadie apostó: pasar o apostar',
            body: [
              'Si nadie puso fichas antes que vos en la ronda, solo podés pasar o apostar. Pasar es avanzar sin poner nada, como viste en la lección anterior; apostar es poner fichas y dejar a los demás con la pregunta abierta.',
              'La primera apuesta de la ronda tiene nombre propio: es apostar. No existe «subir sin apuesta previa»: si nadie había puesto nada, poner fichas abre la ronda, sea la cantidad que sea.',
              'Ejemplo: en la primera ronda todavía no puso fichas nadie. Diego, a quien le toca, puede pasar o apostar; si Diego apuesta 10, la ronda deja de estar vacía y ya no se puede pasar.',
            ],
          },
          {
            heading: 'Cuando alguien ya apostó: igualar, subir o retirarse',
            body: [
              'Si antes que vos alguien puso fichas, pasar deja de estar disponible: no podés avanzar gratis mientras hay una apuesta sin respuesta. Te quedan tres caminos.',
              'Igualar es poner exactamente la misma cantidad que puso el último que apostó. Subir es poner más, superando lo que ya está sobre la mesa: cualquier apuesta previa hay que superarla. Retirarse es salir de la mano.',
              'Ejemplo: Ana apostó 20. Vos podés igualar con 20, subir a más de 20 o retirarte; pasar no está en la lista.',
            ],
          },
          {
            heading: 'Cómo se encadenan las cinco',
            body: [
              'Las decisiones se toman una por turno, en el orden de la lección anterior, y la ronda avanza hasta que todos hacen lo mismo o se retiran: pasar mientras nadie apuesta, o igualar cuando hay apuesta.',
              'Cada subir vuelve a abrir la pregunta para los que siguen: ahora hay que igualar la cantidad nueva, subir aún más o retirarse. Por eso una ronda encadena varias decisiones antes de cerrarse.',
              'Ejemplo: Diego pasa, Elena apuesta 10, Federico iguala, Ana sube a 30, Bruno iguala 30, Carla se retira, Diego iguala 30, Elena iguala 30 y Federico se retira. Nadie quedó sin responder la subida de Ana: la ronda cierra.',
            ],
          },
        ],
        mistake:
          'Llamar «subir» a la primera apuesta de la ronda: si nadie había apostado, poner fichas es apostar, aunque pongas el triple que nadie. Y creer que pasar sigue disponible cuando ya hay una apuesta: después de alguien que apostó solo quedan igualar, subir o retirarse.',
        exercises: [
          {
            q: 'Clasificá cada escena en una de las cinco decisiones: (a) nadie puso fichas y vos ponés 15; (b) nadie puso fichas y no ponés ninguna; (c) Bruno puso 20 y vos ponés 20; (d) Carla puso 20 y vos ponés 40; (e) la apuesta de Carla está sobre la mesa y salís de la mano.',
            a: [
              'La pregunta es la misma en las cinco escenas: ¿alguien apostó antes que vos en esta ronda?',
              'Sin apuesta previa hay dos caminos —pasar o apostar— y con apuesta previa, tres —igualar, subir o retirarse—.',
              'Respuesta: (a) apostar, (b) pasar, (c) igualar, (d) subir, (e) retirarse.',
            ],
          },
          {
            q: 'En una ronda ya apostó Ana. ¿Qué decisiones te quedan disponibles y por qué pasar no está entre ellas?',
            a: [
              'Pasar solo existe cuando nadie apuesta en la ronda; Ana puso fichas, así que esa puerta está cerrada.',
              'Te quedan las tres de la lista con apuesta previa: igualar su cantidad, subir más que ella o retirarte.',
              'Respuesta: te quedan igualar, subir o retirarse; pasar no está porque hay una apuesta sin respuesta.',
            ],
          },
          {
            q: 'Encontrá el error en esta frase: «Ana subió a 40 cuando nadie había apostado en la ronda».',
            a: [
              'Subir significa poner más que el último que apostó; si nadie apostó, no hay cantidad previa que superar.',
              'Lo que hizo Ana fue abrir la ronda con 40: eso se llama apostar, sea 40 o 4.000.',
              'Respuesta: el error es decir «subió»; Ana apostó 40, porque no había apuesta previa.',
            ],
          },
          {
            q: 'Diego pasó, Elena apostó 10 y Federico igualó. ¿Sigue la ronda? ¿Qué decisiones le quedan a Ana, a la que le toca ahora?',
            a: [
              'Elena y Federico pusieron lo mismo, pero la fila no terminó: siguen Ana, Bruno y Carla con decisión pendiente.',
              'A Ana la apuesta la tiene frente: no puede pasar y le quedan igualar con 10, subir a más de 10 o retirarse.',
              'Respuesta: sigue la ronda; a Ana le quedan igualar, subir o retirarse.',
            ],
          },
          {
            q: 'Primera ronda: Diego pasa, Elena apuesta 10, Federico iguala, Ana sube a 30, Bruno iguala 30, Carla se retira, Diego iguala 30, Elena iguala 30 y Federico se retira. ¿Se cierra la ronda?',
            a: [
              'Ana puso la cantidad más alta de la ronda: a partir de su subida, cada uno que habla debe igualar esa cantidad, subir más o retirarse.',
              'La fila avanzó hasta el final y volvió a empezar: todos los que siguen en la mano respondieron a la subida de Ana.',
              'Respuesta: sí, se cierra: todos igualaron 30 o se retiraron y no queda ninguna decisión pendiente.',
            ],
          },
        ],
      },
      {
        id: 'c02l04',
        chapter: 2,
        num: 4,
        title: 'Ciegas que rotan y sus opciones',
        minutes: 11,
        written: true,
        idea: 'Las ciegos no siempre las ponen los mismos: rotan con el botón, la chica completa lo que falta y la grande puede actuar cuando nadie subió.',
        sections: [
          {
            heading: 'Las ciegos rota con el botón',
            body: [
              'En la lección «Fichas, ciegas, apuestas y el bote» viste que la ciega chica pone una cantidad y la grande el doble, antes del reparto. Quién las pone no es siempre el mismo: las pone los dos asientos que siguen al botón.',
              'Primero está la ciega chica —el asiento inmediatamente después del botón, en sentido de aguja del reloj— y después la ciega grande. Como el botón pasa de asiento en cada mano, las ciegos también cambian cada mano: lo que hoy te toca a vos, mañana le toca al de al lado.',
              'Por eso nadie paga la ciega para siempre. Ejemplo con la mesa de siempre: con el botón en Ana, Bruno es ciega chica y Carla ciega grande; en la mano siguiente la ficha pasa a Bruno, así que Carla es la chica y Diego la grande.',
            ],
          },
          {
            heading: 'Cuánto pone cada una',
            body: [
              'La ciega chica pone la mitad de la grande. Con ciegos de 100 y 200, la chica aporta 100 y la grande 200: son las dos cantidades con las que arranca el bote de cada mano.',
              'La chica arranca corta. Cuando le toca decidir en la primera ronda puede completar la diferencia —poner otros 100 para igualar las 200 de la grande—, subir o retirarse. Completar es igualar desde una apuesta inicial más chica.',
              'Si el jugador de la chica se sienta recién en la mesa y la ciega le toca en una mano que ya arrancó —llega después—, la pone completa: los 200 enteros, no la mitad.',
            ],
          },
          {
            heading: 'La opción de la grande',
            body: [
              'La ciega grande ya puso sus 200 antes del reparto, y esa puesta no es una apuesta de la ronda: es su contribución inicial. Por eso, cuando todos igualan o pasan sin subir, ella sigue pudiendo pasar, porque no hay ninguna apuesta que responder.',
              'En esa situación solo tiene dos caminos: pasar —no agrega nada y mira las tres cartas comunes gratis— o subir, obligando a los demás a pagar más. Es el único caso en el que hay igualaciones en la mesa y aun así se puede pasar: las igualaciones fueron contra su ciega, no contra una apuesta.',
              'Ejemplo: todos igualaron los 200 de Carla, la grande. A Bruno le toca: Carla puede pasar o subir; si sube, vuelven a decidir todos los que estaban en la mano.',
            ],
          },
          {
            heading: 'El bote arranca con estas piezas',
            body: [
              'Con estas piezas ya está completo el arranque de cada mano: el botón marca el punto cero, la chica pone la mitad justo después de él, la grande el doble después de la chica, y con esas dos puestas el bote nace, como viste en la lección de fichas y bote.',
              'Ejemplo de arranque: botón en Ana y ciegos de 100 y 200. El bote tiene 300 fichas antes de repartir una carta, y la primera ronda empieza hablando el primer asiento, tal como muestra el orden de apuestas.',
            ],
          },
        ],
        mistake:
          'Creer que la ciega grande apuesta en la ronda o que la chica pone lo mismo que la grande. La puesta de la grande es anterior al reparto, por eso puede pasar cuando todos igualan sin subir; y la chica pone la mitad y completa la diferencia cuando le toca decidir.',
        exercises: [
          {
            q: 'La ficha del botón está en Ana. En la mano siguiente, ¿quién es ciega chica y quién ciega grande en la mesa de seis?',
            a: [
              'El botón pasa al siguiente asiento en sentido de aguja del reloj: en la mano siguiente está en Bruno.',
              'Las ciegos son los dos asientos que siguen al botón: Carla primero y Diego después.',
              'Respuesta: ciega chica Carla y ciega grande Diego.',
            ],
          },
          {
            q: 'Las ciegos son 100 y 200. ¿Cuánto pone la ciega chica en el reparto y cuánto agrega cuando le toca decidir para igualar a la grande?',
            a: [
              'La chica pone la mitad de la grande: en el reparto, 100.',
              'Para igualar las 200 de la grande le faltan 100: completa la diferencia y queda con 200 en juego.',
              'Respuesta: pone 100 en el reparto y agrega 100 más cuando le toca, completando hasta 200.',
            ],
          },
          {
            q: 'Todos igualaron sin subir hasta llegar a la ciega grande. ¿Qué puede hacer la grande y por qué pasar sigue disponible para ella?',
            a: [
              'Las igualaciones de los demás fueron contra su ciega: nadie hizo una apuesta en la ronda, así que no hay nada que responder.',
              'La grande ya puso sus 200 antes del reparto y su puesta no la obliga a agregar más.',
              'Respuesta: puede pasar o subir; pasar está disponible porque en la ronda no hubo apuestas, solo la ciega.',
            ],
          },
          {
            q: 'En la mano siguiente la ficha del botón pasó a Bruno. ¿Cuánto hay en el bote antes de repartir las cartas y quiénes lo pusieron?',
            a: [
              'El bote nace con las ciegos, como viste en la lección de fichas y bote.',
              'Con el botón en Bruno, la chica es Carla con 100 y la grande es Diego con 200.',
              'Respuesta: 300 fichas, que pusieron Carla con 100 y Diego con 200.',
            ],
          },
        ],
        bridge:
          'Para seguir: en la lección «Precio del bote» del capítulo 4 vas a usar estas cantidades para decidir cuánto pagar cuando alguien apuesta.',
      },
      {
        id: 'c02l05',
        chapter: 2,
        num: 5,
        title: 'Seis o nueve asientos: las posiciones',
        minutes: 12,
        written: true,
        idea: 'Las mesas se juegan con 6 o 9 asientos y cada asiento tiene nombre: del primer asiento al botón, la distancia al botón define tu posición.',
        sections: [
          {
            heading: 'Mesas de seis y de nueve',
            body: [
              'Las mesas se arman con distinta cantidad de asientos: las más comunes son de seis y de nueve, y también hay de ocho. La diferencia cambia cuántos rivales tenés enfrente, no las reglas: el reparto, las ciegas y las rondas son los mismos en todas.',
              'Con menos asientos hay menos rivales y las manos se resuelven más seguido entre pocos; con más, cada mano tiene más gente metida. Para lo que sigue, la cantidad importa solo porque los asientos del medio se acortan o se alargan.',
            ],
          },
          {
            heading: 'El mapa de asientos',
            body: [
              'Todos los asientos tienen nombre y el orden alrededor de la mesa es siempre el mismo. En sentido de aguja del reloj: ciega chica, ciega grande, primer asiento, asientos del medio, corte y botón; después vuelve a empezar.',
              'El primer asiento es el que sigue a la ciega grande. Los asientos del medio son todos los que quedan entre el primer asiento y el corte. El corte es el asiento a la derecha del botón, el que habla justo antes que él. Y el botón cierra, como ya viste en el orden de apuestas.',
              'Mismo nombre, distinta mesa: en la mesa de seis de siempre —Ana en el botón, Bruno ciega chica, Carla ciega grande, Diego primer asiento, Elena asiento del medio y Federico corte—, el tramo del medio es solo Elena. En una de nueve habría más asientos entre Diego y Federico, pero los nombres no cambian.',
            ],
          },
          {
            heading: 'Quién es el corte',
            body: [
              'El corte es el asiento a la derecha del botón: si el botón está en Ana, el corte es el asiento inmediato a su derecha, que en la mesa de siempre es Federico.',
              'En las dos filas de apuestas habla justo antes del botón: en la primera ronda, después de los asientos del medio; con cartas en el medio, después del último asiento del medio. En ambos casos, antes del botón.',
              'Es el último en hablar antes del botón, y el botón es el último de la fila. Por eso el corte ve casi toda la ronda antes de decidir: solo le falta la decisión del botón, que viene después de la suya.',
            ],
          },
          {
            heading: 'La posición se mide contra el botón',
            body: [
              'Con los nombres puestos, cualquier asiento se describe por su distancia al botón. El corte queda pegado al botón, el primer asiento queda del otro lado de la mesa y los asientos del medio están, como dice su nombre, en el medio.',
              'Esa distancia no es solo geográfica: es la que después va a decidir cuánta información tenés cuando te toca hablar. Saber en qué asiento estás y a cuántos pasos del botón es el primer paso para entender por qué unos asientos son mejores que otros.',
            ],
          },
        ],
        mistake:
          'Creer que «asiento del medio» es un asiento con nombre propio, o que el corte va después del botón. El medio es el tramo entre el primer asiento y el corte, y el corte habla justo antes del botón: después del botón en la fila vienen las ciegos.',
        exercises: [
          {
            q: 'Una mesa de nueve tiene ciega chica, ciega grande, primer asiento, cuatro asientos del medio, corte y botón. ¿Cuántos asientos en total y qué tramo ocupan los del medio?',
            a: [
              'Sumando todos los nombrados: dos ciegos, un primer asiento, cuatro del medio, un corte y un botón.',
              'El tramo del medio va del primer asiento hasta el corte, es decir, entre esos dos asientos.',
              'Respuesta: nueve asientos en total; los del medio ocupan el tramo entre el primer asiento y el corte.',
            ],
          },
          {
            q: 'Mesa de seis de siempre: Ana botón, Bruno chica, Carla grande, Diego primer asiento, Elena del medio y Federico corte. Si la ficha del botón pasa a Diego, ¿quiénes quedan en el asiento del medio y en el corte?',
            a: [
              'Con el botón en Diego, el orden sigue igual alrededor de la mesa: la chica es Elena, la grande Federico y el primer asiento Ana.',
              'El medio es el tramo entre el primer asiento —Ana— y el corte: en esa mesa solo queda Bruno en el medio.',
              'Respuesta: el asiento del medio es Bruno y el corte es Carla.',
            ],
          },
          {
            q: 'Ordená la primera ronda de una mesa de seis con estos nombres: ciega chica · corte · primer asiento · botón · ciega grande · asiento del medio.',
            a: [
              'La primera ronda arranca en el primer asiento y avanza en sentido de aguja del reloj hasta la ciega grande.',
              'El orden de los nombres alrededor de la mesa es: primer asiento, asientos del medio, corte, botón, ciega chica, ciega grande.',
              'Respuesta: primer asiento, asiento del medio, corte, botón, ciega chica, ciega grande.',
            ],
          },
          {
            q: 'Dos mesas vecinas: una de seis asientos y otra de nueve. ¿Cambian las reglas, las ciegas o las rondas al pasar de una a la otra?',
            a: [
              'Lo que cambia es la cantidad de asientos y, con ellos, la cantidad de rivales en cada mano.',
              'Las reglas —reparto, ciegas, filas de apuestas y rondas— son las mismas en las dos mesas.',
              'Respuesta: no cambia nada de eso; solo cambia cuántos rivales hay, porque los asientos del medio se acortan o se alargan.',
            ],
          },
        ],
      },
      {
        id: 'c02l06',
        chapter: 2,
        num: 6,
        title: 'Por qué importa la posición',
        minutes: 13,
        written: true,
        idea: 'Actuar último es una ventaja: ves qué hicieron los demás antes de decidir, y por eso cada asiento pide una mano más exigente cuanto antes habla.',
        sections: [
          {
            heading: 'La ventaja de decidir mirando',
            body: [
              'Dos jugadores pueden recibir la misma mano y aun así no estar en igualdad: quien decide después, mira primero. En la mesa de seis, Diego en el primer asiento y Ana en el botón reciben las mismas dos cartas.',
              'En la primera ronda Diego habla antes que nadie: no sabe si los demás van a pasar, apostar o igualar, así que elige con lo que tiene en la mano y nada más. Ana habla al final de la fila: ya vio qué hizo cada uno antes de tocar fichas.',
              'Las cartas son idénticas en los dos asientos; lo que cambia es lo que sabés cuando las usás. El que llega tarde a la decisión entra con datos y elige con menos dudas; el que llega temprano se juega la decisión a ciegas.',
            ],
          },
          {
            heading: 'Cuánto más exigente es cada asiento',
            body: [
              'De ahí sale la regla de exigencia: cuanto antes hablás, más fuerte debe ser tu mano; cuanto después, podés entrar con menos. No está escrita en las cartas: es una consecuencia de cuánta información llega a tus manos.',
              'Esa lista ya la viste en la lección «Manos y posición»: desde ciertos asientos solo se entra con las manos más fuertes y desde otros el abanico se abre. Acá está el porqué: no se trata de premiar un asiento, se trata de decidir con o sin datos.',
              'Ejemplo: la misma mano que justifica apostar desde el botón —Ana ya vio las decisiones de los demás— puede ser demasiado arriesgada desde el primer asiento, donde Diego no sabe todavía qué va a pasar detrás de él.',
            ],
          },
          {
            heading: 'Fuera de posición',
            body: [
              'Hay una zona incómoda en la mesa: la de quien decide antes de ver a los demás. Se dice que está fuera de posición, y incomoda porque obliga a adivinar: no sabés si detrás de vos alguien apuesta, iguala o se retira.',
              'Ejemplo: Diego, en el primer asiento, apuesta sin saber que Ana, en el botón, tiene intención de subir. Si pudiera esperar —que es justo lo que su asiento no le da—, vería la subida antes de poner sus fichas.',
              'Estar fuera de posición no prohíbe jugar: obliga a decidir con menos datos. Por eso, cuanto más temprano es tu asiento, más prudente tiene que ser la mano con la que entrás.',
            ],
          },
          {
            heading: 'Un nombre para todo: posición relativa',
            body: [
              'Las piezas del capítulo dicen lo mismo desde lugares distintos: el botón marca quién cierra, el orden de apuestas dice quién habla antes o después, y los asientos —primer asiento, medio, corte, ciegos— miden a cuántos pasos estás de ese cierre.',
              'Ese concepto tiene nombre: posición relativa. No es dónde está tu silla, es cuántos rivales hablan antes que vos y cuánta decisión viste antes de actuar. Con esa idea leés la mesa entera, no solo tu asiento.',
              'Ejemplo: con Ana en el botón, Federico en el corte tiene mejor posición que Diego en el primer asiento: a Federico le faltan menos decisiones por mirar antes de hablar.',
            ],
          },
        ],
        mistake:
          'Creer que la posición es solo la ubicación de la silla y que con una mano fuerte da igual desde dónde entrás. La posición mide cuánta información tenés antes de decidir: desde el botón la misma mano se juega con ventaja; desde el primer asiento, obliga a adivinar.',
        exercises: [
          {
            q: 'Diego recibe en el primer asiento la misma mano que Ana en el botón. Los dos quieren entrar a la mano. ¿Desde cuál conviene hacerlo y por qué?',
            a: [
              'Diego habla primero en la fila: no sabe si los demás van a pasar, apostar o igualar, así que decide solo con sus cartas.',
              'Ana habla al final: ya miró las decisiones de todos y recién entonces toca fichas.',
              'Respuesta: conviene desde el botón, porque Ana entra con las decisiones de los demás ya sobre la mesa.',
            ],
          },
          {
            q: 'Mano narrada: en la primera ronda todos pasaron hasta el corte, que apostó. ¿Desde qué asiento conviene entrar a esta mano y cuál es tu ventaja si estás en el botón?',
            a: [
              'Entrar antes de esa apuesta habría significado decidir a ciegas: nadie sabía que el corte iba a apostar.',
              'Desde el botón ya viste las pasadas anteriores y la apuesta del corte: entrás con el dato completo.',
              'Respuesta: conviene desde el botón, donde se entra mirando las decisiones en lugar de adivinarlas.',
            ],
          },
          {
            q: 'Explicá con tus palabras por qué el botón es el asiento que manda.',
            a: [
              'En cada ronda con cartas en el medio es el último en hablar: mira todas las decisiones antes de elegir.',
              'En la primera ronda solo le hablan después las ciegos; a todos los demás les va antes que a él.',
              'Respuesta: el botón manda porque decide con más información: casi toda la ronda habló antes que él.',
            ],
          },
          {
            q: 'Diego, en el primer asiento, apuesta sin saber que Ana, en el botón, va a subir. ¿Cómo se llama esa zona de la mesa y qué la hace incómoda?',
            a: [
              'Quien decide antes de ver a los demás está en la zona incómoda de la mesa: la de fuera de posición.',
              'La incomodidad es que obliga a adivinar: si Ana sube después, la apuesta de Diego queda expuesta.',
              'Respuesta: es estar fuera de posición, y es incómoda porque obliga a decidir sin haber visto a los demás.',
            ],
          },
          {
            q: 'El botón, el orden de apuestas y los asientos con sus nombres: ¿qué idea única une las tres piezas del capítulo?',
            a: [
              'Las tres describen cuántos rivales hablan antes que vos y cuánta decisión llega a ver antes de actuar.',
              'No es la silla donde estás sentado: es la distancia a ese cierre de la ronda.',
              'Respuesta: la posición relativa, cuánta información tenés antes de decidir.',
            ],
          },
        ],
        bridge:
          'Para seguir: en la lección «Apertura por posición» vas a usar esta ventaja para decidir con qué manos entrás desde cada asiento.',
      },
      {
        id: 'c02l07',
        chapter: 2,
        num: 7,
        title: 'Una mano completa desde el botón',
        minutes: 13,
        written: true,
        idea: 'Ahora narrá una mano entera mirando solo el asiento y el orden: cada decisión sale de dónde estás parado.',
        sections: [
          {
            heading: 'La mesa, vos en el botón y el reparto',
            body: [
              'Ana no se sentó esta vez: vos tomaste su lugar en el botón. La mesa queda así, en sentido de aguja del reloj: vos en el botón, Bruno ciega chica, Carla ciega grande, Diego primer asiento, Elena asiento del medio y Federico corte. Las ciegos son 100 y 200, como siempre en esta mesa.',
              'El reparto arranca con la ciega chica de Bruno y la ciega grande de Carla: el bote nace en 300. Vos recibís K♥ Q♥. Las cartas de los demás se verán cuando haga falta, porque la mano se cuenta primero por asientos y recién después por nombres.',
              'Para seguirla, acordate de las dos filas de la lección «Quién habla primero: el orden de apuestas»: la primera ronda arranca en el primer asiento y cierra la ciega grande; las rondas con cartas en el medio arrancan en la ciega chica y cierran el botón.',
            ],
          },
          {
            heading: 'Primera ronda: la fila del reparto',
            body: [
              'La fila completa, de principio a fin: primer asiento, asientos del medio, corte, botón, ciega chica y ciega grande. Traducido a nombres: Diego, Elena, Federico, vos, Bruno y Carla. Nadie salta su turno: cada decisión espera la anterior.',
              'Diego, el primer asiento, apuesta 300. Elena se retira. Federico iguala 300. A vos, el botón, te toca después de ver esas tres decisiones: subís a 800. Bruno se retira. Carla completa la diferencia con otros 600 sobre su ciega; Diego iguala los 800. La ronda cierra con tres jugadores en juego.',
              'En una sola ronda pasaron cuatro de las cinco decisiones de la lección «Las cinco decisiones de una ronda»: apostar, retirarse, igualar y subir. El bote quedó en 2.400: los 800 de Diego, los 800 tuyos y los 800 de Carla, que incluyen su ciega de 200.',
            ],
          },
          {
            heading: 'Las tres cartas comunes: el botón cierra',
            body: [
              'Llegan las tres cartas comunes: Q♠ 7♦ 2♣. La fila se da vuelta en los extremos: arranca la ciega chica, sigue la ciega grande, después el primer asiento, los medios, el corte y cierra el botón. De los que siguen en la mano hablan Carla, Diego, Federico y vos, en ese orden.',
              'Carla pasa. Diego pasa. Federico pasa. Te toca a vos, último: ya viste tres decisiones y apostás 600. Carla iguala; Diego y Federico se retiran. Quedan vos y Carla, y el bote sube a 3.600: los 2.400 de antes más 600 de cada uno.',
              'Con la Q♠ de la mesa y tu Q♥ formás par de damas, con el rey como carta de apoyo. Y notá lo que pasó: la quinta decisión —pasar— apareció tres veces en esta ronda, y la tuya fue la única apuesta, la última de la fila.',
            ],
          },
          {
            heading: 'Cuarta y quinta carta común',
            body: [
              'Cuarta carta común: 4♠. La fila vuelve a empezar en la ciega chica y a terminar en el botón, pero solo vos y Carla siguen en la mano: habla primero Carla y cerrás vos. Carla pasa y vos también pasás: nadie apostó, así que pasar está disponible.',
              'Quinta carta común: J♦. Carla pasa de nuevo. Vos, que decidís después, apostás 1.000; Carla iguala. El bote queda en 5.600 fichas. Tu apuesta salió después de ver su decisión: esa es la ventaja de la lección «Por qué importa la posición».',
              'En esta mano las cinco decisiones aparecieron todas: pasar, apostar, igualar, subir y retirarse. Y aparecieron repartidas según la fila: quien cierra la ronda eligió después de mirar, quien la abrió eligió a ciegas.',
            ],
          },
          {
            heading: 'El descubrimiento y el error del narrador',
            body: [
              'Mostrás K♥ Q♥: con la Q♠ de la mesa armás par de damas, con el rey de apoyo. Carla muestra 9♥ 9♠: par de nueves. Las dos son categoría pareja, pero las damas son más altas que las nueves: ganás vos y te llevás el bote de 5.600 fichas.',
              'Hasta acá la mano entera con las lecciones del capítulo en marcha: las ciegas que arrancaron el bote, el orden de las dos filas, las cinco decisiones y la ventaja de hablar al final.',
              'Pero el narrador de esta mano escribió: «En la primera ronda, el botón abrió apostando 300 fichas y el primer asiento igualó». Encontrá el error antes de seguir: mirá quién abre esa fila y quién era el botón en esta mano.',
            ],
          },
          {
            heading: 'La variante: la misma mano desde el primer asiento',
            body: [
              'Ahora la misma mano con un cambio de asientos: vos pasás al primer asiento y Diego toma el botón. Bruno, Carla, Elena y Federico quedan donde estaban. El reparto es el mismo, con tus mismas K♥ Q♥ y las mismas ciegos de 100 y 200.',
              'Todo se mueve con vos: en la primera ronda la fila arranca en tu asiento, así que abrís sin haber visto ninguna decisión —antes, en el botón, ya habías visto la apuesta de Diego, la retirada de Elena y la igualada de Federico—. Con cartas en el medio hablan primero Bruno y Carla, y recién después vos: Elena, Federico y Diego quedan detrás de tu decisión.',
              'Misma mano, mismos rivales, decisiones distintas: si en la quinta carta Carla apuesta, respondés antes de ver qué harán los tres que siguen, y aún pueden subir después de vos. Ese es todo el cambio: dónde estás parado decide cuánta información tenés.',
            ],
          },
        ],
        mistake:
          'Creer que la mano cambia de reglas según el asiento, o leer la narración sin seguir la fila: el error del narrador era hacer abrir la primera ronda al botón, que en esa fila es el cuarto en hablar. Las decisiones salen del orden, y el orden sale del botón.',
        exercises: [
          {
            q: 'En la mano original, ¿quién abre y quién cierra la primera ronda y la ronda con las tres cartas comunes?',
            a: [
              'Primera ronda: la fila arranca en el primer asiento y cierra en la ciega grande —abrió Diego y cerró Carla—.',
              'Con las tres cartas comunes: la fila arranca en la ciega chica y cierra en el botón —de los que siguen en la mano, abrió Carla y cerraste vos—.',
              'Respuesta: en la primera ronda abrió Diego y cerró Carla; con cartas en el medio abrió Carla y cerraste vos.',
            ],
          },
          {
            q: 'El narrador escribió: «En la primera ronda, el botón abrió apostando 300 fichas y el primer asiento igualó». ¿Cuál es el error?',
            a: [
              'La primera ronda arranca en el primer asiento: en esta mano abrió Diego, que era el primer asiento, con sus 300.',
              'El botón hablaba cuarto en esa fila —después de Diego, Elena y Federico— y su movimiento fue subir a 800, no abrir.',
              'Respuesta: el error es hacer hablar primero al botón; la primera ronda la abre el primer asiento y el botón subió después.',
            ],
          },
          {
            q: 'Compará la decisión de la quinta carta común en la mano original y en la variante: ¿qué cambia para vos?',
            a: [
              'Original, vos en el botón: Carla pasa y vos apostás 1.000 como última decisión de la ronda: ya no queda nadie detrás que pueda responder.',
              'Variante, vos en el primer asiento: si Carla apuesta, respondés antes de Elena, Federico y Diego, que pueden subir después de tu igualada.',
              'Respuesta: en el botón decidís al final, con todo visto y sin nadie detrás; en el primer asiento decidís antes de los demás y tu decisión puede recibir otra subida.',
            ],
          },
          {
            q: 'La cuarta carta común está en la mesa y la ronda empieza con Carla. Si Carla apuesta 600 en lugar de pasar, ¿qué decisiones te quedan y quién cierra?',
            a: [
              'Con una apuesta sobre la mesa ya no podés pasar: te quedan igualar 600 o retirarte de la mano.',
              'La fila con cartas en el medio cierra en el botón, que sos vos: después de tu decisión no queda nadie por hablar.',
              'Respuesta: te quedan igualar o retirarse, y cerrás la ronda vos porque el botón es el último en hablar.',
            ],
          },
        ],
        bridge:
          'Para seguir: en «Repaso y examen del capítulo» volvés sobre las siete lecciones anteriores —con esta mano como hilo— y cerrás el capítulo con el examen.',
      },
      {
        id: 'c02l08',
        chapter: 2,
        num: 8,
        title: 'Repaso y examen del capítulo',
        minutes: 6,
        written: true,
        idea: 'Si respondés estas nueve preguntas sin mirar, el capítulo 2 está aprendido; si dudás en alguna, volvé a esa lección antes de seguir.',
        sections: [
          {
            heading: 'Checklist: qué deberías poder hacer',
            body: [
              'Lección 2.1: explicás qué marca la ficha del botón, en qué sentido rota la mesa y por qué moverla cambia quién decide primero. Lección 2.2: nombrás las dos filas de habla —del primer asiento a la ciega grande antes de las tres cartas comunes, y de la ciega chica al botón con cartas en el medio—.',
              'Lección 2.3: nombrás las cinco decisiones —pasar, apostar, igualar, subir y retirarse— y sabés cuál está disponible en cada momento. Lección 2.4: explicás por qué rotan las ciegas, cuánto pone la chica y qué puede hacer la grande cuando todos igualan sin subir.',
              'Lección 2.5: dibujás el mapa de asientos de una mesa de seis y de nueve, con los mismos nombres y distinta cantidad de asientos del medio. Lección 2.6: explicás qué es la posición relativa y por qué el botón es la mejor posición de la mesa.',
              'Lección 2.7: seguís una mano entera desde el botón, ronda por ronda, y encontrás el error escondido en la narración. Si alguna de estas frases te suena ajena, esa es la lección a la que hay que volver antes de rendir.',
            ],
          },
          {
            heading: 'Cómo rendir el examen',
            body: [
              'Son nueve preguntas con la respuesta plegable. Respondé antes de abrir cada respuesta: el valor del examen está en intentarlo primero, no en leer la solución.',
              'Si acertás sin dudar, esa pregunta está aprendida. Si dudás o te equivocás, marcála y volvé a la lección correspondiente; no hace falta repetir el capítulo entero, solo esa parte.',
              'El examen no tiene prisa ni nota: es un diagnóstico para saber dónde seguir. Podés rendirlo hoy y volver a rendirlo cuando termines el curso entero, para comparar.',
            ],
          },
          {
            heading: 'Lo que cubre el examen',
            body: [
              'Las nueve preguntas recorren el capítulo entero: el botón y su rotación, las dos filas del orden de apuestas, las cinco decisiones, la rotación y las opciones de las ciegas, el mapa de asientos de seis y de nueve, la ventaja de posición y una mano completa narrada.',
              'Ninguna pregunta sale de lo que se explicó en las lecciones anteriores. Si alguna te toma por sorpresa, esa es una señal de que falta práctica en esa lección, no de que falte memoria.',
            ],
          },
          {
            heading: 'Después del capítulo',
            body: [
              'Cuando respondas las nueve sin mirar, el capítulo 2 está cerrado: ya sabés quién decide primero en cada ronda, qué significa cada decisión y por qué importa dónde estás sentado.',
              'En el capítulo 3, «Manos iniciales», aprendés qué manos jugar desde cada asiento: con lo que ya sabés de orden, decisiones y posición, ahora llega el momento de elegir con qué cartas entrás.',
            ],
          },
        ],
        mistake:
          'Rendir el examen leyendo las respuestas de una: solo mide lo que sabés si respondés antes de abrir la plegada. Y pasar de capítulo con una pregunta sin responder: cada duda señala la lección exacta a la que hay que volver.',
        exercises: [
          {
            q: '¿Qué marca la ficha del botón y en qué sentido se cuentan los asientos desde su asiento?',
            a: [
              'La ficha del botón marca el punto de referencia de la mesa: desde su asiento se cuentan todos los demás asientos.',
              'Ese conteo va en sentido de aguja del reloj, y la rotación de la ficha de mano en mano sigue el mismo sentido.',
              'Respuesta: marca el punto de referencia de la mesa y desde ahí se cuentan los asientos en sentido de aguja del reloj.',
            ],
          },
          {
            q: 'Nombrá las dos filas de habla: quién abre y quién cierra antes de las tres cartas comunes, y quién abre y quién cierra con cartas en el medio.',
            a: [
              'Antes de las tres cartas comunes la fila arranca en el primer asiento y cierra en la ciega grande.',
              'Con cartas en el medio la fila se da vuelta en los extremos: arranca en la ciega chica y cierra en el botón.',
              'Respuesta: primera ronda, del primer asiento a la ciega grande; rondas con cartas en el medio, de la ciega chica al botón.',
            ],
          },
          {
            q: 'Nombrá las cinco decisiones de una ronda y decí cuál no agrega fichas y cuál pone justo lo que falta para igualar.',
            a: [
              'Las cinco son pasar, apostar, igualar, subir y retirarse; cada una responde a un momento distinto de la ronda.',
              'Pasar avanza sin fichas nuevas y solo está disponible cuando nadie apostó; igualar pone sobre la mesa la misma cantidad que ya está en juego.',
              'Respuesta: pasar, apostar, igualar, subir y retirarse; no agrega fichas pasar, e igualar completa la cantidad que falta.',
            ],
          },
          {
            q: '¿En qué sentido rotan las ciegas, cuánto pone la chica y qué puede hacer la grande cuando todos igualan sin subir?',
            a: [
              'Rotan en sentido de aguja del reloj: la ficha avanza de asiento en asiento y las ciegos la siguen en el mismo orden.',
              'La chica pone la mitad de la grande —en esta mesa, 100 contra 200— y completa la diferencia cuando le toca decidir.',
              'La grande puede pasar o apostar: su puesta es anterior al reparto, así que cuando todos igualan sin subir, pasar sigue disponible para ella.',
              'Respuesta: rotan en sentido de aguja del reloj, la chica pone la mitad de la grande y la grande puede pasar o apostar en su opción.',
            ],
          },
          {
            q: 'Mesa de seis: Ana en el botón, Bruno ciega chica, Carla ciega grande, Diego primer asiento, Elena asiento del medio y Federico corte. Nombrá los asientos en sentido de aguja del reloj empezando en el botón.',
            a: [
              'Desde el botón: Ana, Bruno, Carla, Diego, Elena y Federico, y el ciclo se vuelve a cerrar en Ana.',
              'Los nombres no cambian de mano en mano; lo que cambia es dónde está la ficha del botón.',
              'Respuesta: botón, ciega chica, ciega grande, primer asiento, asiento del medio y corte.',
            ],
          },
          {
            q: 'Una mesa de nueve tiene ciega chica, ciega grande, primer asiento, cuatro asientos del medio, corte y botón. ¿Cuántos asientos hay en total y en qué se diferencia de una de seis?',
            a: [
              'Nueve en total: los cuatro asientos del medio ocupan el tramo entre el primer asiento y el corte.',
              'En la de seis ese tramo es solo un asiento —el de Elena—; las reglas, las ciegas y las rondas son las mismas en las dos.',
              'Respuesta: nueve asientos; la diferencia es cuántos asientos del medio hay entre el primer asiento y el corte.',
            ],
          },
          {
            q: '¿Qué es la posición relativa y por qué el botón es la mejor posición de la mesa?',
            a: [
              'La posición relativa no es dónde está tu silla: es cuántos rivales hablan antes que vos y cuánta decisión viste antes de actuar.',
              'El botón es la mejor posición porque con cartas en el medio cierra la fila: siempre decide después de ver más decisiones que las que ve su rival.',
              'Respuesta: posición relativa = cuánta información tenés antes de decidir; el botón es la mejor porque siempre decide al final.',
            ],
          },
          {
            q: 'El narrador de la mano de la 2.7 escribió: «En la primera ronda, el botón abrió apostando 300 fichas y el primer asiento igualó». ¿Es correcto?',
            a: [
              'No: la primera ronda arranca en el primer asiento; en esa mano abrió Diego con sus 300, desde su asiento.',
              'El botón hablaba cuarto en esa fila —después de Diego, Elena y Federico— y su movimiento fue subir a 800, no abrir.',
              'Respuesta: no es correcto; la primera ronda la abre el primer asiento y el botón subió después de tres decisiones.',
            ],
          },
          {
            q: 'En la primera ronda de la 2.7: Diego apuesta 300, Elena se retira, Federico iguala, vos subís a 800, Bruno se retira, Carla completa y Diego iguala. ¿Cuánto hay en el bote y quiénes siguen en la mano?',
            a: [
              'Siguen tres jugadores: Diego, vos y Carla, cada uno con 800 fichas comprometidas en la ronda.',
              'La ciega grande de 200 de Carla ya está contada dentro de su total, y la suma es 800 de los tres: 2.400 fichas.',
              'Respuesta: 2.400 fichas en el bote y siguen Diego, vos y Carla.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'c03',
    num: 3,
    title: 'Manos iniciales',
    summary: 'Qué son las manos iniciales, en qué bandas caen y por qué el asiento cambia el veredicto.',
    lessons: [
      {
        id: 'c03l01',
        chapter: 3,
        num: 1,
        title: 'La mano inicial y su primera decisión',
        minutes: 10,
        written: true,
        idea: 'Tus dos cartas propias son la mano inicial: con ellas decidís antes de que aparezca la primera carta común, y esa decisión es la que más se repite en el póker.',
        sections: [
          {
            heading: 'La mano inicial',
            body: [
              'En el reparto cada jugador recibe dos cartas propias. Esas dos son tu mano inicial: son tuyas, las ve solo vos y llegan al comienzo de la mano, antes de que haya una sola carta común en el medio.',
              'Se llaman iniciales porque de ellas sale todo lo demás: con ellas entrás o no en la mano, y recién después aparecen las cartas comunes que se mezclan con las de todos.',
              'A diferencia de las cartas del medio, que sirven para todos por igual, las iniciales son exclusivamente tuyas: nadie más puede usarlas para armar su mano.',
            ],
          },
          {
            heading: 'Dónde se toma la decisión',
            body: [
              'La primera ronda es la que ocurre con solo las cartas propias en la mano, antes de que aparezcan las tres cartas comunes. Ahí, y solo ahí, se toma la decisión de entrada: si tu mano inicial entra en la mano o no.',
              'El capítulo entero vive en esa ronda. Durante las lecciones que siguen vas a mirar tus dos cartas iniciales y a elegir entre entrar en la mano o retirarse; nada de lo que pase después cambia esa primera decisión.',
              'Ya conocés las cinco decisiones y el orden en que se dan en la ronda. Lo nuevo no es la mecánica: es con qué criterio mirar tus cartas para decidir.',
            ],
          },
          {
            heading: 'Por qué tanto cuidado',
            body: [
              'Casi todos los errores con los que un principiante pierde fichas ocurren en esa primera decisión: entrar con cartas que no darían para jugar, o seguir en una mano que no da para eso.',
              'Es fácil subestimar el momento porque todavía no hay nada en el medio: parece una apuesta chica, casi un trámite. Pero la primera ronda es la que más se repite en el póker: cada mano la atraviesa.',
              'Si ahí tomás decisiones cuidadas, el resto de la mano te resulta más fácil: ya partís de una mano que vale la pena jugar, en vez de intentar rescatar una que no daba.',
            ],
          },
          {
            heading: 'Los tres veredictos posibles',
            body: [
              'Con tu mano inicial hay tres veredictos. El primero: entrar en la mano, es decir, seguir jugando poniendo las fichas que haga falta. El segundo: retirarse, salir de la mano para siempre.',
              'El tercero es el que da todo el capítulo: entrar según el asiento. A veces la misma mano conviene jugarla desde un asiento y no desde otro, porque cambia quiénes hablan antes que vos y cuánta decisión vas a ver antes de actuar.',
              'Por ahora alcanza con saber que los tres existen. Las próximas lecciones te dan el criterio para elegir uno u otro con las cartas en la mano.',
            ],
          },
          {
            heading: 'Palabras de hoy',
            body: [
              'Mano inicial: las dos cartas propias que recibís en el reparto y que ve solo vos. Entrar en la mano: seguir jugando, poniendo las fichas que haga falta; lo opuesto es retirarse.',
              'Primera ronda: la ronda de decisiones que ocurre antes de que aparezcan las tres cartas comunes. Es donde se decide si tu mano inicial entra o se retira.',
            ],
          },
        ],
        mistake:
          'Tratar la primera ronda como un trámite: entrar en la mano con cualquier pareja de cartas para ver qué sale, y recién después darse cuenta de que la mano no daba. La decisión de entrada es la que más se repite en el póker y la que más fichas cuesta si se toma sin mirar.',
        exercises: [
          {
            q: 'En un reparto, Ana recibe K♠ J♦, Bruno 9♣ 3♠ y Carla A♥ A♠. ¿Cuál es la mano inicial de cada jugador y quién más ve esas cartas?',
            a: [
              'Cada jugador recibe dos cartas propias en el reparto; esas dos son la mano inicial de ese jugador.',
              'Son exclusivas: cada uno ve las suyas y nadie ve las de los demás.',
              'Respuesta: la mano inicial de Ana es K♠ J♦, la de Bruno 9♣ 3♠ y la de Carla A♥ A♠; las ve solo cada jugador en su propia mano.',
            ],
          },
          {
            q: 'Mano narrada: todos recibieron sus dos cartas, se pusieron tres cartas comunes en el medio, Ana apostó y Bruno igualó. ¿En qué momento se tomó la decisión de entrada de Ana?',
            a: [
              'La decisión de entrada se toma en la primera ronda, con solo las cartas propias en la mano y todavía sin cartas comunes.',
              'Cuando aparecieron las tres cartas comunes la mano ya estaba en su segunda ronda: la decisión de entrada había pasado.',
              'Respuesta: en la primera ronda, antes de que aparezcan las tres cartas comunes.',
            ],
          },
          {
            q: 'En una mano, Diego recibe 8♦ 4♣, iguala la ciega grande en la primera ronda y después se retira cuando aparecen las tres cartas comunes. ¿Cuál fue su decisión de entrada?',
            a: [
              'La decisión de entrada es la de la primera ronda: Diego igualó y siguió en la mano, así que ahí entró.',
              'Su retirada viene en una ronda posterior, cuando las cartas comunes ya estaban en el medio: es otra decisión, no la de entrada.',
              'Respuesta: su decisión de entrada fue entrar en la mano, igualando en la primera ronda.',
            ],
          },
          {
            q: 'Cuando recibís tus dos cartas propias y todavía no hay cartas en el medio, ¿cuántas cartas propias ves para decidir y cuántas cartas comunes existen?',
            a: [
              'En la primera ronda el medio está vacío: las tres cartas comunes todavía no aparecieron.',
              'Tus dos cartas iniciales son toda la información con la que contás para decidir en ese momento.',
              'Respuesta: ves tus dos cartas propias y todavía no existe ninguna carta común.',
            ],
          },
        ],
        bridge:
          'Para seguir: en la lección «Manos y posición» ya se ven ejemplos de manos fuertes y débiles; en este capítulo vas a aprender por qué lo son.',
      },
      {
        id: 'c03l02',
        chapter: 3,
        num: 2,
        title: 'De las manos fuertes a la papelera',
        minutes: 12,
        written: false,
      },
      {
        id: 'c03l03',
        chapter: 3,
        num: 3,
        title: 'Mismo palo, seguidas y manos dominadas',
        minutes: 13,
        written: false,
      },
      {
        id: 'c03l04',
        chapter: 3,
        num: 4,
        title: 'Rango: la lista con la que entrás',
        minutes: 11,
        written: false,
      },
      {
        id: 'c03l05',
        chapter: 3,
        num: 5,
        title: 'Rangos por posición',
        minutes: 13,
        written: false,
      },
      {
        id: 'c03l06',
        chapter: 3,
        num: 6,
        title: 'Subir en vez de pagar: la iniciativa',
        minutes: 12,
        written: false,
      },
      {
        id: 'c03l07',
        chapter: 3,
        num: 7,
        title: 'Una mano completa: ¿quién entra?',
        minutes: 13,
        written: false,
      },
      {
        id: 'c03l08',
        chapter: 3,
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
