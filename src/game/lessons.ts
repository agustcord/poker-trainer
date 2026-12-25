// Lecciones del lector único: las 5 lecciones de Kicker (textos aprobados, copiados verbatim de
// `App.jsx` L850–946) y las 12 lecciones de `R` (`curriculum.json` + `TITLE_COPY`) en el mismo
// formato: id, título, idea clave, ejemplo, error típico y quiz de 3 opciones con 1 correcta.

import { TITLE_COPY } from '../content/copy/rules.es';

export interface LessonQuiz {
  question: string;
  options: [string, string, string];
  answer: 0 | 1 | 2;
  explain: string;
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
}

export const KICKER_LESSONS: readonly Lesson[] = [
  {
    id: 'pot-odds',
    source: 'kicker',
    tag: 'Fundamento',
    title: 'Pot odds sin calculadora',
    minutes: 4,
    summary: 'El precio del bote te dice qué porcentaje de las veces tenés que ganar para que pagar sea rentable.',
    idea: 'Si tu equidad estimada es mayor que el precio del bote, igualar gana dinero a largo plazo. Si es menor, pierde.',
    steps: [
      'Mirá cuánto tenés que pagar para seguir (toCall).',
      'Sumá ese pago al bote que ya hay: ese es el bote final si igualás.',
      'Dividí tu pago por el bote final: ese porcentaje es el precio del bote.',
      'Compará ese número con tu equidad estimada. Si tu equity es mayor, la call es rentable.',
    ],
    example: 'Bote de 120, el rival apuesta 40. Si igualás, el bote final es 200 y ponés 40: 40 ÷ 200 = 20%. Necesitás ganar más del 20% de las veces.',
    mistake: 'Pagar solo porque “tenés una sensación” o porque “ya pusiste mucho”. Lo invertido antes ya no es tuyo: mirá solo el precio de ahora.',
    quiz: {
      question: 'El bote era de 120 y tu rival apuesta 40. Si igualás, el bote final será 200. ¿Qué equity mínima necesitás para que la call sea rentable?',
      options: ['15%', '20%', '33%'],
      answer: 1,
      explain: '40 ÷ 200 = 20%. Con más de 20% de equidad estimada, igualar es rentable a largo plazo.',
    },
  },
  {
    id: 'posicion',
    source: 'kicker',
    tag: 'Mesa',
    title: 'El botón manda',
    minutes: 3,
    summary: 'Actuar último después del flop te da información antes de decidir. La posición vale tanto como las cartas.',
    idea: 'El botón habla último en cada calle posterior al flop: ves qué hacen los demás antes de elegir.',
    steps: [
      'Ubicá el botón (D) en la mesa: marca al dealer y define las posiciones.',
      'Después del flop, el primer asiento a la izquierda del botón actúa primero; el botón actúa último.',
      'Con posición podés controlar el tamaño del bote y elegir si apostar por valor o pasar.',
      'Fuera de posición, sé más selectivo: las manos medias pierden valor cuando hablás primero.',
    ],
    example: 'Desde el botón ves que el rival pasa en el river. Con top pair, apostás por valor con más confianza que si tuvieras que hablar primero.',
    mistake: 'Jugar la misma gama de manos desde cualquier asiento. El mismo A♠8♠ vale mucho más en el botón que en UTG.',
    quiz: {
      question: '¿Qué asiento actúa último después del flop?',
      options: ['La ciega grande', 'El botón (dealer)', 'UTG, a la izquierda de la ciega grande'],
      answer: 1,
      explain: 'El botón es el último en hablar en flop, turn y river. Por eso la posición es una ventaja.',
    },
  },
  {
    id: 'valor',
    source: 'kicker',
    tag: 'Apuestas',
    title: 'Apuestas por valor',
    minutes: 4,
    summary: 'Cuando tu mano gana a manos peores que te pagarían, apostar es cómo cobrás. Pasar regala esa oportunidad.',
    idea: 'Apostá por valor con manos fuertes, normalmente entre 1/2 y 3/4 del bote. Si te pagan con peores, ganás; si se retiran, te llevás el bote.',
    steps: [
      'Preguntate: ¿qué manos peores me pagarían esta apuesta?',
      'Si hay varias, apostá por valor con un tamaño de mitad a tres cuartos del bote.',
      'En el river, con top pair o mejor, no regales el check: cobrá.',
      'Si el board es muy coordinado y el rival representa una mano mayor, ajustá y controlá.',
    ],
    example: 'Tenés A♠Q♠ en un board A♦8♠3♠. Parejas de ases peores, Ocho-Tres y proyectos de color pagan una apuesta de 1/2 bote. Apostar cobra.',
    mistake: 'Pasar el river con top pair cuando nadie apostó. Ese check deja de cobrar a todas las manos peores que habrían pagado.',
    quiz: {
      question: 'Tenés top pair en el river y nadie apostó antes. ¿Qué suele ser más rentable?',
      options: ['Pasar siempre para no arriesgar', 'Apostar por valor, por ejemplo 1/2 a 3/4 bote', 'Retirarte'],
      answer: 1,
      explain: 'Si manos peores te pagan, la apuesta gana dinero a largo plazo. Pasar con una mano fuerte desperdicia valor.',
    },
  },
  {
    id: 'farol',
    source: 'kicker',
    tag: 'Agresión',
    title: 'Faroles con equity',
    minutes: 5,
    summary: 'Un buen semi-farol tiene proyectos: puede ganar si te pagan y también si se retiran. El aire sin plan solo quema fichas.',
    idea: 'Farolear funciona mejor con equity de respaldo (proyectos de color o escalera) y en boards donde el rival muestra debilidad.',
    steps: [
      'Elegí manos con 6 o más outs: proyectos de color abiertos o escaleras.',
      'Contá la historia: si apostaste en flop y el board cambia, tu apuesta de turn debe tener sentido.',
      'Evitá farolear en botes multiway: con más rivales, alguien suele tener una mano hecha.',
      'Si te vuelven a subir, evaluá pot odds y retirate si tu proyecto no alcanza.',
    ],
    example: 'En Q♣10♠4♥ tenés K♦J♦: proyecto abierto de escalera y dos overcards. Apostar como semi-farol puede ganar el bote ahora o mejorar después.',
    mistake: 'Apostar el river con 7-2 sin proyecto “para representar”. Sin equity de respaldo, dependés solo de que el rival se retire.',
    quiz: {
      question: '¿Cuál es el mejor candidato para un semi-farol?',
      options: ['7-2 sin proyecto en un board seco', 'Un proyecto de color con dos overcards', 'Una pareja baja sin posibilidad de mejorar'],
      answer: 1,
      explain: 'El semi-farol combina dos formas de ganar: que el rival se retire o que completes tu proyecto.',
    },
  },
  {
    id: 'tamano',
    source: 'kicker',
    tag: 'Sizing',
    title: 'Cuánto apostar',
    minutes: 3,
    summary: 'El tamaño de tu apuesta cambia lo que el rival debe pagar y lo que representa tu mano. Ni mínimo tímido ni overbet sin motivo.',
    idea: 'Por valor, usá 1/2 a 3/4 del bote. En boards mojados con proyectos, acercate a 3/4 para cobrar caro. Las apuestas mínimas regalan precio.',
    steps: [
      'Calculá el bote que habrá después de tu apuesta para elegir el porcentaje.',
      'Apostá al menos la ciega grande si es una apuesta nueva.',
      'Con proyectos rivales, subí el tamaño hacia 3/4 del bote.',
      'Si tu mano es media y el bote ya es grande, controlá con check en vez de inflarlo.',
    ],
    example: 'Bote de 100 en el flop. Una apuesta de 50 a 75 es estándar: le da al rival un precio incómodo para proyectos y cobra a peores manos.',
    mistake: 'Apostar 10 en un bote de 100. Es barato para cualquier proyecto y no cobra valor real a las manos peores.',
    quiz: {
      question: 'Bote de 100 en el flop, querés apostar por valor. ¿Qué tamaño es el más estándar?',
      options: ['10 (10% del bote)', '55 (55% del bote)', '150 (150% del bote)'],
      answer: 1,
      explain: 'Entre 1/2 y 3/4 del bote es el rango habitual para valor: cobra a peores manos sin arriesgar de más.',
    },
  },
];

export const CURRICULUM_LESSONS: readonly Lesson[] = [
  {
    id: 'u1-l1-manos-y-posicion',
    source: 'poker-trainer',
    tag: 'Preflop',
    title: TITLE_COPY.title_lesson_u1_l1,
    minutes: 4,
    summary: 'La misma mano vale distinto según el asiento: desde las primeras posiciones abrís solo manos fuertes; desde el botón, más manos.',
    idea: 'Posición y fuerza de la mano van juntas: en UTG y HJ el rango de apertura es cerrado; en CO, BTN y SB se abre con más manos jugables.',
    steps: [
      'Mirá tu asiento antes de mirar las cartas: define cuántas manos podés abrir.',
      'Con manos premium (parejas altas, ases y reyes con kicker fuerte) abrí siempre.',
      'Con manos jugables de posición (conectores, ases suited) abrí desde CO, BTN o SB.',
      'Con manos de descarte (kickers bajos desconectados) te retirás sin dudar.',
    ],
    example: 'Con A♠Q♠ desde el botón abrís por valor; con 7♦2♣ desde UTG te retirás: la mano no aguanta una subida.',
    mistake: 'Abrir la misma gama de manos desde cualquier asiento: las manos medias fuera de posición pierden valor después del flop.',
    quiz: {
      question: '¿Con qué gama conviene abrir desde UTG?',
      options: ['Cualquier as con kicker bajo', 'Parejas altas y ases con kicker fuerte', '72o para balancear'],
      answer: 1,
      explain: 'UTG es la posición más cerrada: solo entran manos fuertes que aguantan la acción de los tres asientos que quedan detrás.',
    },
  },
  {
    id: 'u1-l2-apertura-por-posicion',
    source: 'poker-trainer',
    tag: 'Preflop',
    title: TITLE_COPY.title_lesson_u1_l2,
    minutes: 4,
    summary: 'El chart de apertura se abre a medida que te acercás al botón: UTG es la posición más cerrada y BTN/SB la más amplia.',
    idea: 'Abrir desde posiciones tardías te da iniciativa y posición después del flop; desde las primeras, el mismo chart exige más fuerza.',
    steps: [
      'Ubicá tu posición: UTG, HJ, CO, BTN o SB.',
      'Usá el chart de apertura de esa posición como guía del rango.',
      'Abrí con un tamaño estándar (por ejemplo 2,5 bb) para no regalar precio.',
      'Si la mano queda fuera del chart de tu asiento, te retirás.',
    ],
    example: 'K♠J♠ se abre desde CO y BTN, pero desde UTG queda fuera del chart: la misma mano cambia de decisión con el asiento.',
    mistake: 'Abrir manos marginales desde UTG solo porque “son del mismo palo”: fuera de posición el flop se vuelve difícil de jugar.',
    quiz: {
      question: '¿En qué posición podés abrir más manos?',
      options: ['UTG', 'BTN', 'HJ'],
      answer: 1,
      explain: 'El botón actúa último después del flop y tiene la posición a favor: por eso su rango de apertura es el más amplio.',
    },
  },
  {
    id: 'u1-l3-defensa-y-3bet',
    source: 'poker-trainer',
    tag: 'Preflop',
    title: TITLE_COPY.title_lesson_u1_l3,
    minutes: 4,
    summary: 'Frente a una apertura rival pagás manos que aguantan el flop o resubís por valor con las premium; las manos medias fuera de posición se descartan.',
    idea: 'La defensa frente a un open se reparte entre pagar (manos con buena realización) y resubir (3-bet de valor con premium).',
    steps: [
      'Compará la fuerza de tu mano con el rango de apertura del rival.',
      'Con premium (QQ+, AK) resubí (3-bet) por valor.',
      'Con manos jugables que aguantan el flop, pagá para ver el flop.',
      'Si el rival vuelve a subir (4-bet), respetá su rango fuerte y descartá las manos medias.',
    ],
    example: 'Frente a un open desde CO, con QQ resubís por valor; con A♠8♠ desde la ciega grande pagás para ver el flop.',
    mistake: 'Pagar fuera de posición con manos desconectadas solo porque “la apuesta es chica”: el flop llega con desventaja de posición.',
    quiz: {
      question: '¿Qué hacés con QQ frente a una apertura rival?',
      options: ['Retirarte siempre', 'Resubir (3-bet) por valor', 'Pagar y pasar en todas las calles'],
      answer: 1,
      explain: 'QQ está por delante de casi todo el rango de apertura: resubir por valor cobra a manos peores y toma iniciativa.',
    },
  },
  {
    id: 'u2-l4-pot-odds',
    source: 'poker-trainer',
    tag: 'Pot odds',
    title: TITLE_COPY.title_lesson_u2_l4,
    minutes: 4,
    summary: 'Comparás tu equidad estimada con el precio que pide el pozo: si tu equidad supera ese porcentaje, pagar es rentable; si no, te retirás.',
    idea: 'El precio del pozo es lo que pagás dividido por el pozo final. Si tu equidad estimada es mayor que ese número, igualar gana a largo plazo.',
    steps: [
      'Calculá cuánto tenés que pagar para igualar.',
      'Sumá ese pago al pozo actual: ese es el pozo final si igualás.',
      'Dividí tu pago por el pozo final: ese porcentaje es el precio del pozo.',
      'Compará con tu equidad estimada: si la supera, pagás; si no, te retirás.',
    ],
    example: 'El pozo es 120 y el rival apuesta 40: si igualás, el pozo final es 200 y ponés 40, así que el precio es 40 ÷ 200 = 20%. Con más de 20% de equidad, pagar es rentable.',
    mistake: 'Pagar solo porque “ya pusiste fichas”: lo invertido antes ya no es tuyo. La decisión mira solo el precio de ahora.',
    quiz: {
      question: 'Pozo de 120 y apuesta rival de 40. ¿Qué porcentaje de equidad pide el pozo?',
      options: ['20%', '33%', '40%'],
      answer: 0,
      explain: '40 ÷ (120 + 40 + 40) = 40 ÷ 200 = 20%. Con más de 20% de equidad estimada, igualar es rentable.',
    },
  },
  {
    id: 'u2-l5-outs-y-equity',
    source: 'poker-trainer',
    tag: 'Pot odds',
    title: TITLE_COPY.title_lesson_u2_l5,
    minutes: 4,
    summary: 'Contás tus outs limpios (sin doble conteo) y los convertís en equidad con la regla mental: en flop multiplicás por 4 y en turn por 2.',
    idea: 'Cada out limpio vale alrededor de 2% por carta que falta salir: con dos cartas por salir (flop) multiplicás por 4 y con una (turn) por 2.',
    steps: [
      'Identificá las cartas que mejoran tu mano a una mano ganadora.',
      'Descartá outs sucios: los que también completan una mano mayor del rival.',
      'Multiplicá los outs limpios por 4 en el flop o por 2 en el turn.',
      'Compará esa equidad con el precio del pozo para decidir si pagás.',
    ],
    example: 'Con proyecto abierto de color tenés 9 outs limpios: en el flop son ≈ 36% de equidad y en el turn ≈ 18%.',
    mistake: 'Contar de más cartas que ya están en el board o en tu mano: eso infla la equidad y convierte un retiro correcto en una paga cara.',
    quiz: {
      question: '¿Cuánta equidad aproximada te da un proyecto de color de 9 outs en el turn?',
      options: ['18%', '36%', '50%'],
      answer: 0,
      explain: 'En el turn queda una sola carta por salir: 9 outs × 2 ≈ 18% de equidad.',
    },
  },
  {
    id: 'u2-l6-spr-y-compromiso',
    source: 'poker-trainer',
    tag: 'SPR',
    title: TITLE_COPY.title_lesson_u2_l6,
    minutes: 4,
    summary: 'El SPR (stack detrás ÷ pozo) dice cuánto margen tenés: con SPR bajo te comprometés por valor; con SPR alto cuidás el stack con manos medias.',
    idea: 'Con SPR bajo el stack que queda pesa menos que el pozo y una mano fuerte se compromete; con SPR alto, apostar de más arriesga fichas sin necesidad.',
    steps: [
      'Dividí el stack que queda entre el tamaño del pozo para obtener el SPR.',
      'Con SPR bajo y mano fuerte, comprometé el stack por valor.',
      'Con SPR alto y mano media, controlá el tamaño del pozo.',
      'Revisá si tu mano aguanta una subida antes de comprometerte.',
    ],
    example: 'Pozo de 100 con 150 fichas detrás (SPR 1,5): con top pair estás comprometido. Pozo de 20 con 900 detrás (SPR 45): con pareja media conviene controlar.',
    mistake: 'Comprometer todo el stack con una mano media en un pozo chico: con SPR alto, una sola apuesta grande arriesga mucho por poco.',
    quiz: {
      question: '¿Qué significa un SPR alto?',
      options: ['Que conviene comprometer todo el stack', 'Que hay mucho stack detrás y conviene cautela', 'Que el pozo ya es más grande que el stack'],
      answer: 1,
      explain: 'SPR alto = mucho stack detrás frente al pozo: las manos medias no justifican comprometerlo.',
    },
  },
  {
    id: 'u3-l7-rango-y-textura',
    source: 'poker-trainer',
    tag: 'Texturas',
    title: TITLE_COPY.title_lesson_u3_l7,
    minutes: 4,
    summary: 'La textura del board y la ventaja de rango definen el plan: en board seco y con ventaja de rango apostás chico; en board mojado cobrás caro los proyectos.',
    idea: 'Un board seco tiene pocas combinaciones de proyectos; uno mojado conecta muchos proyectos. El tamaño de la apuesta sigue a la textura y a quién favorece el rango.',
    steps: [
      'Clasificá el board: seco (pocas conexiones) o mojado (muchos proyectos).',
      'Preguntate qué rango favorece: si tenés ventaja, apostá chico en seco.',
      'En board mojado, apostá más grande para cobrarle caro a los proyectos.',
      'Si el board favorece al rival, pagá solo con la equidad suficiente.',
    ],
    example: 'En K♠7♦2♣ (seco) la apuesta chica funciona; en Q♥J♥8♦ (mojado) la apuesta grande protege tu mano.',
    mistake: 'Apostar siempre el mismo tamaño sin mirar la textura: en board mojado una apuesta chica deja al rival barato para mejorar.',
    quiz: {
      question: '¿Qué tamaño suele convenir en un board mojado con proyectos?',
      options: ['Chico, 25% del pozo', 'Grande, cerca de 75% del pozo', 'Ninguno: siempre pasar'],
      answer: 1,
      explain: 'En boards mojados hay muchos proyectos: apostar grande les cobra un precio caro por seguir.',
    },
  },
  {
    id: 'u3-l8-cbet-valor-y-bluff',
    source: 'poker-trainer',
    tag: 'Texturas',
    title: TITLE_COPY.title_lesson_u3_l8,
    minutes: 4,
    summary: 'La c-bet de valor cobra a manos peores; la de farol en board seco aprovecha que el rival no conectó, con un tamaño chico.',
    idea: 'Después de abrir preflop, la apuesta del flop (c-bet) puede ser de valor (cobra a manos peores) o de farol (aprovecha un board que favorece tu rango).',
    steps: [
      'Mirá si el flop favorece tu rango de apertura o al del rival.',
      'Con mano fuerte, apostá por valor con un tamaño acorde a la textura.',
      'En board seco que favorece tu rango, apostá chico también con manos sin valor.',
      'En board mojado o multiway, reservá el farol: hay más manos que te pagan.',
    ],
    example: 'En A♦8♠3♠ con A♠Q♠ apostás por valor; en un board seco sin conexión, una apuesta chica de farol es creíble.',
    mistake: 'Farolear en boards mojados y multiway: es más probable que alguien tenga una mano hecha o un proyecto que te pague.',
    quiz: {
      question: '¿Cuándo tiene más sentido una c-bet de farol?',
      options: ['En board seco que favorece tu rango', 'En board mojado multiway', 'Cuando el rival resubió fuerte'],
      answer: 0,
      explain: 'En board seco el rival conecta menos veces: una apuesta chica se lleva el pozo con frecuencia.',
    },
  },
  {
    id: 'u3-l9-defensa-postflop',
    source: 'poker-trainer',
    tag: 'Texturas',
    title: TITLE_COPY.title_lesson_u3_l9,
    minutes: 4,
    summary: 'Para defender una c-bet mirás pot odds y cuánta equidad te queda: con proyecto suficiente pagás; con mano media y precio caro, te retirás.',
    idea: 'Enfrentar una c-bet es un problema de precio: tu equidad estimada contra el rango rival se compara con el precio que pide el pozo.',
    steps: [
      'Calculá el precio del pozo de la c-bet.',
      'Estimá tu equidad: outs limpios o mano hecha que aguanta.',
      'Pagá si tu equidad supera el precio; retirate si no alcanza.',
      'Con manos medias de bluff catcher, pagá solo si el rival apuesta mucho.',
    ],
    example: 'Frente a una c-bet de medio pozo necesitás más de 25% de equidad para pagar; un proyecto de color limpio la tiene.',
    mistake: 'Pagar la c-bet con cualquier pareja baja “porque ya invertí”: sin equidad suficiente, cada pago pierde fichas a largo plazo.',
    quiz: {
      question: 'Frente a una c-bet, ¿qué número comparás con tu equidad?',
      options: ['El stack total', 'El precio del pozo (pot odds)', 'La ciega grande'],
      answer: 1,
      explain: 'Defender una apuesta es comparar tu equidad estimada con el precio que pide el pozo.',
    },
  },
  {
    id: 'u3-l10-turn-y-river-acotado',
    source: 'poker-trainer',
    tag: 'Turn y river',
    title: TITLE_COPY.title_lesson_u3_l10,
    minutes: 4,
    summary: 'En turn y river las cartas por salir son pocas: con valor delgado apostá si te pagan manos peores; en river la equidad ya es exacta frente al pozo.',
    idea: 'En el river ya no hay cartas por salir: la equidad se vuelve exacta y se compara con el precio del pozo; en turn solo queda una carta y los proyectos valen menos.',
    steps: [
      'En turn, contá los outs que quedan y multiplicá por 2.',
      'Con valor delgado, apostá solo si manos peores te pagan.',
      'En river, compará tu equidad exacta con el precio del pozo.',
      'Si el precio del pozo supera tu equidad, te retirás.',
    ],
    example: 'En river con equity exacta de 35% frente a un pozo que pide 25%, pagar es rentable; si pide 45%, te retirás.',
    mistake: 'Pagar en el river con proyectos que ya no pueden completarse: sin cartas por salir, solo cuenta la mano que tenés.',
    quiz: {
      question: 'En el river, ¿por qué se dice que la equidad es exacta?',
      options: ['Porque ya no quedan cartas por salir', 'Porque el rival muestra sus cartas', 'Porque el pozo deja de crecer'],
      answer: 0,
      explain: 'En el river el board está completo: la mano está definida y no hay azar por salir.',
    },
  },
  {
    id: 'u4-l11-calling-station',
    source: 'poker-trainer',
    tag: 'Perfiles',
    title: TITLE_COPY.title_lesson_u4_l11,
    minutes: 4,
    summary: 'Contra un rival que paga mucho, el valor se cobra más fino y los faroles se recortan: no se retira lo suficiente.',
    idea: 'Un calling station llega al showdown con un rango ancho: apostar por valor rinde más y farolear rinde menos porque se retira poco.',
    steps: [
      'Reconocé al rival que paga mucho y casi no sube.',
      'Apostá por valor con manos medias y tamaños moderados.',
      'Recortá los faroles: sin fold equity no cobran.',
      'No intentes expulsarlo del pozo con apuestas chicas: pagará igual.',
    ],
    example: 'Contra una calling station apostás por valor con top pair y evitás faroles sin respaldo.',
    mistake: 'Insistir con faroles contra un rival que no se retira: es quemar fichas que el valor fino sí cobraría.',
    quiz: {
      question: '¿Qué ajuste conviene contra un calling station?',
      options: ['Más faroles y menos valor', 'Valor más fino y menos faroles', 'Retirarse de todas las manos'],
      answer: 1,
      explain: 'Si el rival paga demasiado, apostar por valor cobra más; si se retira poco, los faroles dejan de ser rentables.',
    },
  },
  {
    id: 'u4-l12-nit',
    source: 'poker-trainer',
    tag: 'Perfiles',
    title: TITLE_COPY.title_lesson_u4_l12,
    minutes: 4,
    summary: 'El nit solo agresiona con rangos fuertes: respetá su subida y pagá con más equidad; su pasividad acotada habilita presión medida.',
    idea: 'Un nit juega pocas manos y sube solo con lo mejor de su rango: cuando agrede, la equidad necesaria para pagar sube.',
    steps: [
      'Reconocé al rival que juega pocas manos y se retira mucho.',
      'Cuando sube, achicá su rango a manos fuertes y pagá con más equidad.',
      'Cuando pasa, podés presionar con apuestas chicas por su rango acotado.',
      'No pagues sus apuestas grandes con manos medias.',
    ],
    example: 'Si un nit sube en el river, su rango es fuerte: pagás solo con manos que le ganan a ese rango.',
    mistake: 'Pagarle sin respetar su rango fuerte o farolearlo de más cuando muestra fuerza: termina en pagos caros.',
    quiz: {
      question: '¿Cómo conviene responder a la agresión de un nit?',
      options: ['Pagar con cualquier pareja', 'Respetar su rango fuerte y pagar con más equidad', 'Farolear en todas las calles'],
      answer: 1,
      explain: 'El nit agrede con un rango fuerte: pagar exige más equidad que contra un rival más suelto.',
    },
  },
];

export const LESSONS: readonly Lesson[] = [...KICKER_LESSONS, ...CURRICULUM_LESSONS];

export function getLesson(id: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id);
}
