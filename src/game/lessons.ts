// Lecciones del lector único reescritas para enseñar sin jerga: una idea por lección,
// pasos breves que empiezan con verbo, ejemplo autocontenido con cuentas exactas y quiz situacional.
// Las 12 lecciones de `R` conservan `id` y `title` de `TITLE_COPY` por contrato de persistencia y tests.

import { TITLE_COPY } from '../content/copy/rules.es';

export interface LessonQuiz {
  question: string;
  options: [string, string, string];
  answer: 0 | 1 | 2;
  explain: string;
}

/** Datos estructurados del ejemplo para que la UI dibuje las cartas y la cuenta real. */
export interface LessonExampleSetup {
  /** Códigos de carta del motor (`cardCode`): rango `2..9,T,J,Q,K,A` + palo `s,h,d,c`. */
  hole: [string, string];
  /** Códigos de carta comunes (largo 0, 3, 4 o 5), sin repetirse entre mano y mesa. */
  board?: string[];
  /** Fichas que ya hay en el bote antes de tu decisión (incluye la apuesta rival a igualar). */
  pot: number;
  /** Fichas adicionales que tenés que poner para seguir (0 si nadie te apuesta). */
  toCall: number;
  /** Probabilidad de ganar aproximada del ejemplo, en %, si se menciona en el texto. */
  winPct?: number;
  /** Precio mínimo en % (aprox. `round(toCall / (pot + toCall) * 100)`), si `toCall > 0`. */
  neededPct?: number;
  /** Etiqueta corta y llana del punto que enseña el ejemplo. */
  teachLabel: string;
}

export interface Lesson {
  id: string;
  source: 'kicker' | 'poker-trainer';
  tag: string;
  title: string;
  minutes: number;
  summary: string;
  idea: string;
  steps: string[];
  example: string;
  mistake: string;
  quiz: LessonQuiz;
  exampleSetup?: LessonExampleSetup;
}

export const KICKER_LESSONS: readonly Lesson[] = [
  {
    id: 'pot-odds',
    source: 'kicker',
    tag: 'Fundamento',
    title: 'El precio del bote',
    minutes: 3,
    summary: 'Sabés enseguida si te conviene igualar una apuesta o retirarte sin hacer cuentas largas.',
    idea: 'Compará tu probabilidad de ganar con la parte del bote final que tenés que poner vos: si iguala o supera, igualá.',
    steps: [
      'Mirá cuántas fichas te piden para igualar y cuántas hay en el bote.',
      'Sumá tu pago al bote actual para saber cuál será el bote final.',
      'Dividí tu pago por el bote final y pasalo a porcentaje: es el precio del bote.',
      'Compará ese porcentaje con tu probabilidad de ganar para decidir si igualás.',
    ],
    example:
      'Hay 150 fichas en el bote y te piden 50 para igualar: necesitás 25% de un bote final de 200. Con A♠ 5♠ sobre K♠ 9♠ 2♦ ya se ven 4 picas: 13 − 4 = 9 picas te completan el color. Con dos cartas por salir, 9 × 4 = 36%, así que igualás.',
    mistake:
      'Es fácil igualar porque «ya pusiste mucho»: esas fichas ya son del bote. Una mano débil puede ganar y una buena perder; la regla rinde a la larga. El ×4 con dos cartas por salir —y ×2 con una— se ve en «Cartas que te ayudan y cuánto valen».',
    quiz: {
      question:
        'Hay 200 fichas en el bote y te piden 50 para igualar. Tu mano tiene 15% de probabilidad de ganar. ¿Qué hacés acá?',
      options: ['Igualar los 50 que piden', 'Retirarte y no poner más', 'Subir la apuesta a 200'],
      answer: 1,
      explain:
        'Retirarte es correcto: el precio del bote es 20% (50 sobre 250) y tu probabilidad de ganar es solo 15%. Igualar los 50 no llega al precio y pierde fichas a la larga.',
    },
    exampleSetup: {
      hole: ['As', '5s'],
      board: ['Ks', '9s', '2d'],
      pot: 150,
      toCall: 50,
      winPct: 36,
      neededPct: 25,
      teachLabel: '25% de precio: igualar conviene',
    },
  },
  {
    id: 'posicion',
    source: 'kicker',
    tag: 'Fundamento',
    title: 'El botón manda',
    minutes: 2,
    summary: 'Elegís mejores manos y controlás el bote cuando hablás después que tus rivales.',
    idea: 'Las ciegas se ponen antes de repartir; tras las tres cartas comunes el botón habla último: mirá qué hacen todos.',
    steps: [
      'Ubicá la ficha D: es el botón; después hablan la ciega pequeña, la grande y el primer asiento.',
      'Mirá cuántos rivales quedaron y qué hicieron antes de tu turno.',
      'Jugá más manos desde el botón y sé más exigente si actuás primero.',
    ],
    example:
      'Los dos asientos después del botón ponen las ciegas 10 y 20 antes de repartir. Con A♠ 8♠ en el botón ves que dos rivales pasan tras las tres cartas comunes: actuás último con información para apostar 50 o pasar.',
    mistake:
      'Es fácil jugar las mismas manos desde cualquier asiento, pero hablar primero con manos medias te obliga a adivinar y pierde fichas.',
    quiz: {
      question:
        'Tenés A♠ 8♠ y hablás primero después de las tres cartas comunes, con 100 en el bote. No sabés qué harán los dos rivales que faltan. ¿Qué hacés acá?',
      options: ['Apostar 80 de entrada', 'Pasar y ver qué hacen', 'Apostar todo de golpe'],
      answer: 1,
      explain:
        'Pasar te deja ver qué hacen los dos rivales sin poner fichas y cuida el bote con una pareja media. Apostar fuerte a ciegas arriesga más de lo necesario.',
    },
    exampleSetup: {
      hole: ['As', '8s'],
      board: ['Kd', '8c', '3h'],
      pot: 100,
      toCall: 0,
      teachLabel: 'Actuar último te da información',
    },
  },
  {
    id: 'valor',
    source: 'kicker',
    tag: 'Apuestas',
    title: 'Apostar para cobrar',
    minutes: 3,
    summary: 'Cobrás más fichas cuando tu mano es buena y dejás de regalar rondas gratis.',
    idea: 'Apostar por valor es esperar que te paguen manos peores: si eso pasa, apostá entre la mitad y tres cuartos del bote.',
    steps: [
      'Mirá tu mano y pensá qué manos más débiles te igualarían una apuesta.',
      'Apostá entre la mitad y tres cuartos del bote si hay varias manos peores.',
      'Pasá para cuidar el bote si tu mano es media y el bote ya es grande.',
    ],
    example:
      'Tenés A♠ Q♠ y en la mesa hay A♦ 8♣ 3♥, con 100 fichas en el bote y nadie apostó. Apostás 60 porque ases más débiles te igualan, y cobrás esas fichas extra si te pagan.',
    mistake:
      'Es fácil pasar en la última carta por miedo a perder, pero regalás las fichas que manos peores te habrían pagado.',
    quiz: {
      question:
        'En la última carta común tenés par de reyes con la mejor carta de apoyo y hay 120 fichas en el bote. El rival viene igualando con parejas más débiles y nadie apostó. ¿Qué hacés acá?',
      options: ['Apostar 70 por valor', 'Pasar para no arriesgar', 'Apostar 10 muy chico'],
      answer: 0,
      explain:
        'Apostar 70 cobra a las parejas menores que te igualan. Pasar regala esas fichas y apostar 10 apenas suma al bote.',
    },
    exampleSetup: {
      hole: ['As', 'Qs'],
      board: ['Ad', '8c', '3h'],
      pot: 100,
      toCall: 0,
      teachLabel: 'Apostar para cobrar a manos peores',
    },
  },
  {
    id: 'farol',
    source: 'kicker',
    tag: 'Apuestas',
    title: 'Faroles con respaldo',
    minutes: 3,
    summary: 'Elegís bien cuándo apostar con mano débil para no quemar fichas contra quien no se retira.',
    idea: 'Farolar es apostar con mano débil para ganar el bote sin que te igualen: funciona mejor si tu mano puede mejorar y quedan pocos rivales.',
    steps: [
      'Contá cuántas cartas del mazo te dan mano fuerte (el método en «Cartas que te ayudan»).',
      'Mirá cuántos rivales siguen: contra menos gente es más fácil que se retiren.',
      'Apostá solo si la historia de tus apuestas es creíble para el rival.',
      'Retirate sin dudar si te suben y tu proyecto no tiene buen precio.',
    ],
    example:
      'Tenés K♦ J♦ y en la mesa hay Q♣ 10♠ 4♥, con 100 fichas en el bote. Apostás 60: ganás si el rival se retira y, si te iguala, 8 cartas completan escalera (8 × 4 = 32%).',
    mistake:
      'Es fácil apostar fuerte con mano débil contra tres rivales, pero alguien suele tener buena mano. El farol depende de que el rival se retire: esa probabilidad es la que sostiene la apuesta.',
    quiz: {
      question:
        'Hay 90 fichas en el bote tras las tres cartas comunes y quedan dos rivales que te pagan seguido. Tenés 7♣ 2♦ sin proyecto. ¿Qué hacés acá?',
      options: ['Apostar 90 de farol puro', 'Apostar todo para asustar', 'Pasar y cuidar tus fichas'],
      answer: 2,
      explain:
        'Con 7♣ 2♦ sin proyecto solo ganás si todos se retiran, y dos rivales rara vez lo hacen juntos. Pasar evita perder más fichas en un bote difícil.',
    },
    exampleSetup: {
      hole: ['Kd', 'Jd'],
      board: ['Qc', 'Ts', '4h'],
      pot: 100,
      toCall: 0,
      teachLabel: 'Farol con proyecto: dos formas de ganar',
    },
  },
  {
    id: 'tamano',
    source: 'kicker',
    tag: 'Apuestas',
    title: 'Cuánto apostar',
    minutes: 2,
    summary: 'Elegís apuestas que cobran valor a manos peores sin regalar precio barato a los proyectos.',
    idea: 'Por valor apostá entre la mitad y tres cuartos del bote, y acercate a tres cuartos si hay proyectos.',
    steps: [
      'Calculá cuántas fichas hay en el bote antes de apostar.',
      'Apostá la mitad del bote como base cuando quieras cobrar valor.',
      'Acercate a tres cuartos del bote si la mesa tiene proyectos de color o escalera.',
      'Evitá apuestas mínimas: casi cualquier proyecto puede igualarlas barato.',
    ],
    example:
      'Hay 100 fichas en el bote y tenés K♠ Q♠ sobre K♥ 9♣ 4♦. Apostás 50: cobrás a manos peores y al rival le cuesta 50 entrar en un bote final de 200 (25%) para sus proyectos.',
    mistake:
      'Es tentador apostar 10 en un bote de 100 para no arriesgar, pero le regalás precio a los proyectos para que te ganen después.',
    quiz: {
      question:
        'En la mesa hay 9♥ 7♥ 2♣ (muchos proyectos de corazón) y un bote de 120 fichas. Tenés una pareja alta de ases y nadie apostó. ¿Qué hacés acá?',
      options: ['Apostar 15 muy barato', 'Apostar 85 por valor', 'Apostar 240 de golpe'],
      answer: 1,
      explain:
        'Apostar 85 (cerca de tres cuartos de 120) encarece los proyectos de corazón y cobra a peores manos. Apostar 15 les deja mejorar casi gratis.',
    },
    exampleSetup: {
      hole: ['Ks', 'Qs'],
      board: ['Kh', '9c', '4d'],
      pot: 100,
      toCall: 0,
      teachLabel: 'Apostar la mitad del bote por valor',
    },
  },
];

export const CURRICULUM_LESSONS: readonly Lesson[] = [
  {
    id: 'u1-l1-manos-y-posicion',
    source: 'poker-trainer',
    tag: 'Manos iniciales',
    title: TITLE_COPY.title_lesson_u1_l1,
    minutes: 3,
    summary: 'Elegís qué manos jugar según tu asiento para evitar entrar con desventaja.',
    idea: 'Cuanto antes actués, más fuerte debe ser tu mano: parejas y ases mandan; las del mismo palo o números seguidos suman cerca del botón.',
    steps: [
      'Ubicá tu asiento respecto al botón antes de mirar tus dos cartas.',
      'Elegí solo parejas altas y ases fuertes si sos de los primeros en hablar.',
      'Sumá manos del mismo palo o conectadas cuando te acerqués al botón.',
      'Retirate rápido con dos cartas bajas y desconectadas de distinto palo.',
    ],
    example:
      'Tenés A♠ Q♠ y podés entrar: desde el botón es mano para subir, y también desde asientos medios. Con 7♦ 2♣ te retirás desde casi cualquier asiento porque pierde valor.',
    mistake:
      'Es fácil jugar un as débil porque «es un as», pero con seis rivales detrás suele quedar segunda y te cuesta pagos caros.',
    quiz: {
      question:
        'Sos el primero en hablar después de las ciegas. Tenés K♠ 9♦ y seis rivales todavía no hablaron en un bote inicial de 30 fichas. ¿Qué hacés acá?',
      options: ['Retirarte sin dudar', 'Subir a 60 por valor', 'Igualar 20 para ver'],
      answer: 0,
      explain:
        'K♠ 9♦ de distinto palo juega mal contra seis rivales que aún pueden subir. Te retirás y ahorrás las fichas que pierde al quedar segunda.',
    },
    exampleSetup: {
      hole: ['As', 'Qs'],
      board: [],
      pot: 30,
      toCall: 20,
      teachLabel: 'Las mejores manos rinden desde cualquier asiento',
    },
  },
  {
    id: 'u1-l2-apertura-por-posicion',
    source: 'poker-trainer',
    tag: 'Manos iniciales',
    title: TITLE_COPY.title_lesson_u1_l2,
    minutes: 3,
    summary: 'Sabés con qué tamaño entrar y qué tan amplio jugar al acercarte al botón.',
    idea: 'Abrí subiendo a unas tres veces la ciega grande, pero solo con las manos que recomienda tu asiento.',
    steps: [
      'Fijate cuántos asientos quedan por detrás de vos antes de entrar.',
      'Usá la lista de manos de apertura de tu asiento como guía fija.',
      'Subí a un tamaño parejo, unas tres veces la ciega grande, sin cambiarlo por mano.',
      'Descartá la mano si queda fuera de la lista de tu posición.',
    ],
    example:
      'Las ciegas 10 y 20 ya están en el bote antes de repartir. La ciega grande vale 20 y abrís subiendo a 60. K♠ J♠ entra en la lista desde el botón, pero desde el primer asiento se descarta para no jugar a oscuras contra todos.',
    mistake:
      'Es común abrir manos medias desde los primeros asientos por aburrimiento: terminás jugando grande sin posición y perdiendo fichas.',
    quiz: {
      question:
        'Estás en el botón con J♦ 10♦ del mismo palo y nadie entró antes en el bote de 30 fichas (la ciega grande vale 20). ¿Qué hacés acá?',
      options: ['Igualar 20 sin subir', 'Subir a 60 para abrir', 'Retirarte de inmediato'],
      answer: 1,
      explain:
        'Desde el botón J♦ 10♦ del mismo palo es buena mano de apertura y actuás último después. Igualar sin subir regala entrada barata a las ciegas.',
    },
    exampleSetup: {
      hole: ['Ks', 'Js'],
      board: [],
      pot: 30,
      toCall: 20,
      teachLabel: 'Misma mano, distinta decisión según asiento',
    },
  },
  {
    id: 'u1-l3-defensa-y-3bet',
    source: 'poker-trainer',
    tag: 'Manos iniciales',
    title: TITLE_COPY.title_lesson_u1_l3,
    minutes: 3,
    summary: 'Respondés bien a una subida rival: igualás con manos útiles, resubís fuerte y descartás lo débil.',
    idea: 'Contra una subida, igualá solo si tu mano aguanta ver cartas o resubí con manos muy fuertes.',
    steps: [
      'Mirá desde qué asiento abrió el rival y cuánto subió.',
      'Resubí con parejas de reinas o más altas y ases con rey: le ganan a lo que suele abrir.',
      'Igualá con manos del mismo palo o parejas medias solo si el precio es razonable.',
      'Retirate con manos medias desconectadas fuera de posición.',
    ],
    example:
      'El bote tenía 30 y el rival subió a 60: hay 90 en el centro y te piden 60. Con Q♠ Q♥ resubís a 180 para cobrar valor; con 8♦ 6♣ te retirás sin pagar.',
    mistake:
      'Es fácil igualar fuera de posición solo porque la apuesta parece chica, pero después actuás primero y perdés fichas en rondas difíciles.',
    quiz: {
      question:
        'Un rival abre a 60. Tenés J♠ 9♦ de distinto palo y te piden 40 para igualar desde la ciega grande. ¿Qué hacés acá?',
      options: ['Igualar 40 sin posición', 'Resubir a 180 de farol', 'Retirarte y ahorrar 40'],
      answer: 2,
      explain:
        'J♠ 9♦ de distinto palo rinde mal fuera de posición contra una apertura: igualar termina costando más en las próximas rondas. Retirarte salva tus fichas.',
    },
    exampleSetup: {
      hole: ['Qs', 'Qh'],
      board: [],
      pot: 90,
      toCall: 60,
      teachLabel: 'Resubir por valor con mano fuerte',
    },
  },
  {
    id: 'u2-l4-pot-odds',
    source: 'poker-trainer',
    tag: 'Precio del bote',
    title: TITLE_COPY.title_lesson_u2_l4,
    minutes: 3,
    summary: 'Decidís con una cuenta rápida si el precio que te cobra el bote justifica igualar.',
    idea: 'El precio del bote cambia en cada mano: practicá la cuenta —pago sobre bote final— y comparala con tu probabilidad de ganar.',
    steps: [
      'Anotá cuánto tenés que poner y cuántas fichas hay en el bote, aunque el precio cambie.',
      'Sumá ese pago al bote actual para saber cuál será el bote final.',
      'Dividí tu pago por esa suma: ese porcentaje es el precio del bote.',
      'Igualá si tu probabilidad de ganar lo supera; si no, retirate.',
    ],
    example:
      'Hay 180 fichas en el bote (ya incluida la apuesta rival) y te piden 60: el bote final sería 240 y ponés 60, o sea 25%. Contra las manos con las que este rival apuesta, tu mano gana apenas el 12%: te retirás.',
    mistake:
      'Es común dividir tu pago solo por el bote previo y olvidarte de tu aporte: ese error achica el precio real y te hace igualar de más.',
    quiz: {
      question:
        'El bote previo era de 90, tu rival apuesta 30 y te piden 30 para igualar. Tu proyecto tiene 28% de probabilidad de ganar. ¿Qué hacés acá?',
      options: ['Igualar los 30 ahora', 'Subir a 120 de golpe', 'Retirarte de la mano'],
      answer: 0,
      explain:
        'Ponés 30 en un bote final de 150 (90 + 30 + 30), es decir 20%. Como tu 28% supera ese 20%, igualar es rentable a la larga.',
    },
    exampleSetup: {
      hole: ['7c', '6d'],
      board: ['Ah', 'Ks', 'Qd'],
      pot: 180,
      toCall: 60,
      winPct: 12,
      neededPct: 25,
      teachLabel: '12% de chances contra 25% de precio: retirate',
    },
  },
  {
    id: 'u2-l5-outs-y-equity',
    source: 'poker-trainer',
    tag: 'Precio del bote',
    title: TITLE_COPY.title_lesson_u2_l5,
    minutes: 3,
    summary: 'Calculás tus chances de mejorar en segundos para saber si conviene seguir pagando.',
    idea: 'Contá tus cartas buenas sin repetir: multiplicalas por 4 si faltan dos cartas comunes y por 2 si falta una.',
    steps: [
      'Contá cuántas cartas que no salieron te dan la mejor mano.',
      'Contá solo las cartas que te dan la mejor mano; si también le sirven al rival, no cuentan.',
      'Multiplicá por 4 tras las tres primeras cartas comunes, o por 2 tras la cuarta.',
      'Compará ese porcentaje con el precio del bote antes de igualar.',
    ],
    example:
      'Tenés K♥ J♥ sobre Q♥ 8♥ 2♣: 9 corazones libres dan color y 9 × 4 = 36%. Igualar cuesta 40 sobre un bote final de 160 (25%): como 36% supera 25%, conviene igualar.',
    mistake:
      'Es fácil contar cartas que ya salieron o que le completan color mayor al rival: inflar tus chances te hace pagar sin necesidad.',
    quiz: {
      question:
        'Tras la cuarta carta común (queda solo una por salir) tenés un proyecto abierto de escalera con 8 cartas buenas limpias. Hay 150 en el bote y te piden 50. ¿Qué hacés acá?',
      options: ['Igualar 50 por el bote', 'Retirarte y guardar 50', 'Subir la apuesta a 200'],
      answer: 1,
      explain:
        'Con una sola carta por salir, 8 × 2 da apenas 16%. Como igualar pide 25% (50 sobre un bote final de 200), retirarte ahorra fichas.',
    },
    exampleSetup: {
      hole: ['Kh', 'Jh'],
      board: ['Qh', '8h', '2c'],
      pot: 120,
      toCall: 40,
      winPct: 36,
      neededPct: 25,
      teachLabel: '9 cartas buenas: 36% contra 25% de precio',
    },
  },
  {
    id: 'u2-l6-spr-y-compromiso',
    source: 'poker-trainer',
    tag: 'Fichas y bote',
    title: TITLE_COPY.title_lesson_u2_l6,
    minutes: 3,
    summary: 'Decidís cuándo vale la pena poner todas tus fichas y cuándo cuidar tu pila con mano media.',
    idea: 'Si tus fichas restantes son pocas veces el bote y tenés buena mano, comprometete; si son muchas, no arriesgues todo.',
    steps: [
      'Dividí tus fichas restantes por las fichas del bote: esa razón mide tu compromiso.',
      'Apostá todas tus fichas si la razón da menos de 2 y tu mano es fuerte.',
      'Controlá el bote pasando cuando la razón supera 10 y tu mano es media.',
      'Pensá qué manos mejores te igualan: entre 2 y 10, comprometete solo con mano fuerte.',
    ],
    example:
      'Hay 100 en el bote y te quedan 150 fichas: tenés apenas 1,5 veces el bote detrás. Con un par de ases apostás lo que falta por valor y te comprometés con la mano.',
    mistake:
      'Es fácil meter toda la pila con una pareja media cuando te quedan muchas fichas, pero solo te igualan manos mejores y perdés mucho.',
    quiz: {
      question:
        'Hay 40 fichas en el bote y te quedan 900 detrás. Tenés un diez de par medio y un rival sube fuerte en cada ronda. ¿Qué hacés acá?',
      options: ['Apostar todas tus fichas', 'Igualar subidas grandes', 'Pasar y cuidar tus fichas'],
      answer: 2,
      explain:
        'Con 900 detrás y un bote de 40, arriesgar toda tu pila con un diez de par medio es demasiado. Pasar controla el tamaño de las pérdidas.',
    },
    exampleSetup: {
      hole: ['Ah', 'Ad'],
      board: ['Ks', '8h', '3c'],
      pot: 100,
      toCall: 0,
      teachLabel: 'Pocas fichas detrás: comprometete con fuerza',
    },
  },
  {
    id: 'u3-l7-rango-y-textura',
    source: 'poker-trainer',
    tag: 'Cartas comunes',
    title: TITLE_COPY.title_lesson_u3_l7,
    minutes: 3,
    summary: 'Adaptás tu tamaño de apuesta a las cartas comunes para no regalar mejoras baratas.',
    idea: 'En una mesa mojada —muchos proyectos posibles— apostá más fuerte; en una mesa seca, que casi no mejora, alcanza poco.',
    steps: [
      'Mirá si las tres cartas comunes tienen palos repetidos o cartas seguidas.',
      'Clasificá la mesa: seca si casi no hay proyectos, mojada si hay muchos.',
      'Apostá cerca de la mitad en mesa seca y cerca de tres cuartos en mesa mojada.',
      'Revisá el rango —manos que el rival puede jugar— y a quién favorecen estas cartas.',
    ],
    example:
      'Tenés K♠ K♦ y la mesa muestra 9♥ 7♥ 6♣ (dos corazones y cartas seguidas), con 100 en el bote. Apostás 75 en lugar de 30 para que los proyectos no mejoren barato. Favorece a quien ya juega muchos corazones y números seguidos.',
    mistake:
      'Es cómodo apostar siempre lo mismo en toda mesa, pero apostar poco en mesas mojadas deja que te superen por muy poco precio.',
    quiz: {
      question:
        'La mesa muestra A♦ 7♣ 2♠, tres cartas de palos distintos y separadas. Tenés un par de reyes y hay 100 fichas en el bote, sin apuestas previas. ¿Qué hacés acá?',
      options: ['Apostar 50 por valor', 'Apostar 95 por valor', 'Pasar y no arriesgar'],
      answer: 0,
      explain:
        'En una mesa seca como A♦ 7♣ 2♠, apostar la mitad del bote ya cobra a parejas medianas y controla el bote. Apostar 95 arriesga de más sin necesidad.',
    },
    exampleSetup: {
      hole: ['Ks', 'Kd'],
      board: ['9h', '7h', '6c'],
      pot: 100,
      toCall: 0,
      teachLabel: 'Mesa mojada: apostá más fuerte',
    },
  },
  {
    id: 'u3-l8-cbet-valor-y-bluff',
    source: 'poker-trainer',
    tag: 'Apuestas',
    title: TITLE_COPY.title_lesson_u3_l8,
    minutes: 3,
    summary: 'Sabés cuándo seguir apostando tras tu subida inicial para cobrar o llevar el bote.',
    idea: 'Apostá después de abrir si conectaste con la mesa, o en mesa seca que favorece tu rango aunque no conectaste.',
    steps: [
      'Recordá qué manos abre tu asiento y cuáles favorecen esa subida.',
      'Apostá por valor con un tamaño acorde a la mesa si conectaste fuerte.',
      'Apostá chico en mesa seca a tu favor aunque no hayas conectado.',
      'Frená el farol si la mesa está mojada o hay varios rivales.',
    ],
    example:
      'Abriste desde el botón y salen A♦ 8♠ 3♠, con 80 en el bote y un solo rival. Con Q♠ J♠ no tenés par, pero el as favorece tu apertura: apostás 25 de farol.',
    mistake:
      'Es fácil seguir apostando por inercia tras abrir en todas las mesas, pero en mesas mojadas te igualan y perdés el doble.',
    quiz: {
      question:
        'Abriste antes de las cartas comunes y salieron 9♥ 8♥ 7♦, con dos rivales que te pagan seguido. Tenés K♠ 4♣ sin par ni proyecto y hay 140 en el bote. ¿Qué hacés acá?',
      options: ['Apostar 75 de farol', 'Pasar sin apostar más', 'Apostar 140 del bote'],
      answer: 1,
      explain:
        'En una mesa mojada contra dos rivales tu K♠ 4♣ no mejora fácil ni asusta. Pasar evita regalar fichas con una mano débil.',
    },
    exampleSetup: {
      hole: ['Qs', 'Js'],
      board: ['Ad', '8s', '3s'],
      pot: 80,
      toCall: 0,
      teachLabel: 'Mesa seca a tu favor: apuesta chica creíble',
    },
  },
  {
    id: 'u3-l9-defensa-postflop',
    source: 'poker-trainer',
    tag: 'Precio del bote',
    title: TITLE_COPY.title_lesson_u3_l9,
    minutes: 3,
    summary: 'Defendés tu mano frente a una apuesta rival sin pagar de más ni retirarte por miedo.',
    idea: 'Frente a una apuesta rival, igualá solo si tu probabilidad de ganar supera el precio del bote.',
    steps: [
      'Calculá el precio del bote: tu pago dividido por el bote final.',
      'Estimá tu probabilidad: con mano hecha depende de las manos que el rival pueda tener.',
      'Igualá si superás ese precio y retirate si te quedás corto.',
      'Mirá qué tan fuerte juega este rival antes de seguir pagando.',
    ],
    example:
      'El bote junta 150 fichas con la apuesta rival incluida y te piden 50: el bote final sería 200 (25%). Con 9 corazones que completan tu color: 9 × 4 = 36%, así que igualás.',
    mistake:
      'Es común igualar una apuesta media «para no dejarse pasar por encima», pero con mano débil y mal precio cada igualada pierde fichas.',
    quiz: {
      question:
        'Hay 160 fichas en el bote y un rival apuesta 80. Tenés una pareja baja de seises y estimás 15% de probabilidad de ganar. ¿Qué hacés acá?',
      options: ['Igualar los 80 de apuesta', 'Subir la apuesta a 300', 'Retirarte sin poner más'],
      answer: 2,
      explain:
        'Igualar te pide 25% (80 sobre un bote final de 320) y tu mano solo llega a 15%. Retirarte corta una pérdida a la larga.',
    },
    exampleSetup: {
      hole: ['Ah', '5h'],
      board: ['Kh', '9h', '2d'],
      pot: 150,
      toCall: 50,
      winPct: 36,
      neededPct: 25,
      teachLabel: '36% de chances contra 25% de precio',
    },
  },
  {
    id: 'u3-l10-turn-y-river-acotado',
    source: 'poker-trainer',
    tag: 'Cartas comunes',
    title: TITLE_COPY.title_lesson_u3_l10,
    minutes: 3,
    summary: 'Ajustás tus decisiones en las dos últimas cartas comunes, cuando cambia el azar.',
    idea: 'En la última carta común ya no hay proyectos posibles: compará tu probabilidad de ganar con el precio del bote.',
    steps: [
      'Multiplicá por 2 tus cartas buenas cuando aparece la cuarta común.',
      'Olvidate de proyectos en la quinta carta común: tu mano ya está cerrada.',
      'Igualá apuestas rivales solo si tu probabilidad de ganar supera el precio del bote.',
      'Apostá por valor solo si manos más débiles todavía te pueden igualar.',
    ],
    example:
      'En la última carta común hay 150 fichas en el bote y te piden 50 para igualar: necesitás 25% (bote final 200). Tu par de reyes gana el 35% de las veces contra las manos que el rival pueda tener: así que igualás.',
    mistake:
      'Es fácil igualar en la última carta «porque falta una sola», pero el que tenía proyecto ya no puede mejorar: solo cuenta tu mano.',
    quiz: {
      question:
        'Llegaste a la cuarta carta común con un proyecto abierto de escalera (8 cartas buenas) y el bote actual junta 200 fichas. Te piden 100 para igualar. ¿Qué hacés acá?',
      options: ['Igualar 100 a ciegas', 'Retirarte de la mano', 'Subir a 300 de golpe'],
      answer: 1,
      explain:
        'Con una sola carta por salir tenés cerca de 16% (8 × 2) y el bote pide 33% (100 sobre 300). Igualar cuesta más de lo que ganás a la larga.',
    },
    exampleSetup: {
      hole: ['Kd', 'Qd'],
      board: ['Ks', '9c', '4h', '2d', '7s'],
      pot: 150,
      toCall: 50,
      winPct: 35,
      neededPct: 25,
      teachLabel: 'Última carta: 35% contra 25% de precio',
    },
  },
  {
    id: 'u4-l11-calling-station',
    source: 'poker-trainer',
    tag: 'Rivales',
    title: TITLE_COPY.title_lesson_u4_l11,
    minutes: 3,
    summary: 'Ganás más contra quien iguala de más apostando valor y dejando de lado el farol.',
    idea: 'Contra un rival que paga todo, apostá por valor con manos buenas y medias y casi no farolees.',
    steps: [
      'Observá si el rival iguala muchas apuestas y casi nunca se retira.',
      'Apostá por valor con parejas buenas y manos que le ganan a lo que paga.',
      'Bajá el tamaño de tus faroles o eliminalos directamente.',
      'Evitá subir de agresión por frustración: seguí cobrando a manos débiles.',
    ],
    example:
      'Tenés A♠ J♠ sobre J♦ 7♣ 3♥ y el bote es de 100. Frente a un rival que iguala con parejas de sietes o proyectos, apostás 70 por valor y evitás faroles.',
    mistake:
      'Es frustrante que te iguale con cualquier cosa, pero farolearle más solo le entrega tus fichas cuando te paga con mano peor.',
    quiz: {
      question:
        'Este rival te igualó las últimas cinco apuestas y casi nunca se retira. Ahora tenés A♠ 9♠ sobre 9♦ 4♣ 2♥, con 100 en el bote y sin apuesta previa. ¿Qué hacés acá?',
      options: ['Apostar 60 por valor', 'Pasar para atraparlo', 'Apostar 300 de golpe'],
      answer: 0,
      explain:
        'Como este rival iguala con manos peores, apostar 60 cobra valor directo. Pasar pierde esa ganancia y apostar 300 aleja a las manos que le ganás.',
    },
    exampleSetup: {
      hole: ['As', '9s'],
      board: ['9d', '4c', '2h'],
      pot: 100,
      toCall: 0,
      teachLabel: 'Contra quien paga mucho: cobrá valor',
    },
  },
  {
    id: 'u4-l12-nit',
    source: 'poker-trainer',
    tag: 'Rivales',
    title: TITLE_COPY.title_lesson_u4_l12,
    minutes: 3,
    summary: 'Sabés cuándo respetar al rival muy cerrado que solo sube con manos fuertes.',
    idea: 'Contra un rival que juega muy pocas manos, retirate ante su fuerza y presioná chico cuando muestra duda.',
    steps: [
      'Confirmá que el rival juega pocas manos y se retira seguido.',
      'Apostá chico para llevarte el bote si pasa en una mesa seca.',
      'Tomá como mano muy fuerte cualquier apuesta grande o resubida suya.',
      'Pagale esas apuestas solo con manos que superen ese nivel.',
    ],
    example:
      'En la última carta común hay 200 fichas en el bote (apuesta de 50 incluida) y te piden 50: el precio es 20% (50 sobre 250). Con un par medio frente a este rival tan cerrado, te retirás.',
    mistake:
      'Es fácil querer pagarle igual por orgullo cuando muestra fuerza, pero le igualás a un rango tan fuerte que perdés fichas de más.',
    quiz: {
      question:
        'Un rival que juega muy pocas manos ahora apuesta fuerte en una mesa con as y rey. Tenés J♥ J♦, hay 220 en el bote y te piden 120. ¿Qué hacés acá?',
      options: ['Igualar los 120 ahora', 'Subir a 400 a ciegas', 'Retirarte y ahorrar'],
      answer: 2,
      explain:
        'Que un rival tan cerrado apueste fuerte con as y rey en la mesa indica mano muy superior a J♥ J♦. Igualar 120 con tan poco respaldo pierde fichas.',
    },
    exampleSetup: {
      hole: ['8s', '8d'],
      board: ['Kh', 'Qc', '5s', '2d', '3c'],
      pot: 200,
      toCall: 50,
      neededPct: 20,
      teachLabel: 'Rival cerrado apuesta: respetá su fuerza',
    },
  },
];

/**
 * Orden pedagógico de lectura en el lector: intercala Kicker y currículo para que cada
 * lección solo use conceptos ya presentados (el método de cartas buenas, por ejemplo,
 * va antes de «El precio del bote»). Los arreglos de arriba solo fijan pertenencia.
 */
const LESSON_ORDER: readonly string[] = [
  'posicion',
  'u1-l1-manos-y-posicion',
  'u1-l2-apertura-por-posicion',
  'u1-l3-defensa-y-3bet',
  'pot-odds',
  'u2-l5-outs-y-equity',
  'u2-l4-pot-odds',
  'valor',
  'tamano',
  'farol',
  'u2-l6-spr-y-compromiso',
  'u3-l7-rango-y-textura',
  'u3-l8-cbet-valor-y-bluff',
  'u3-l9-defensa-postflop',
  'u3-l10-turn-y-river-acotado',
  'u4-l11-calling-station',
  'u4-l12-nit',
];

const LESSON_BY_ID = new Map(
  [...KICKER_LESSONS, ...CURRICULUM_LESSONS].map((lesson) => [lesson.id, lesson] as const),
);

function orderedLessons(): readonly Lesson[] {
  const seen = new Set<string>();
  const ordered: Lesson[] = [];
  for (const id of LESSON_ORDER) {
    const lesson = LESSON_BY_ID.get(id);
    if (!lesson || seen.has(id)) throw new Error(`LESSON_ORDER inválida: ${id}`);
    seen.add(id);
    ordered.push(lesson);
  }
  if (ordered.length !== LESSON_BY_ID.size) throw new Error('LESSON_ORDER no cubre todas las lecciones');
  return ordered;
}

export const LESSONS: readonly Lesson[] = orderedLessons();

export function getLesson(id: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id);
}
