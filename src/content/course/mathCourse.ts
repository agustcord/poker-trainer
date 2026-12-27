// Contenido del curso «Matemáticas del póker»: módulos con teoría breve y ejercicios
// con respuesta desarrollada. Es material de lectura aparte de las 17 lecciones.

export interface CourseExercise {
  /** Pregunta concreta con números enteros. */
  q: string;
  /** Desarrollo paso a paso; la última línea cierra con la respuesta final. */
  a: string[];
}

export interface CourseModule {
  /** 'm01' … 'm08'. */
  id: string;
  /** 1..8, coincide con el orden de lectura. */
  num: number;
  /** Título visible, máximo 42 caracteres. */
  title: string;
  /** Minutos de lectura estimados, entero 2..4. */
  minutes: number;
  /** Una línea de qué se aprende, máximo 105 caracteres, termina en punto. */
  summary: string;
  /** 2 a 4 párrafos de teoría, cada uno máximo 400 caracteres. Cuenta el porqué ANTES de la fórmula. */
  theory: string[];
  /** Fórmula o regla clave en una línea (opcional), p. ej. 'precio = pago ÷ bote final'. */
  formula?: string;
  /** Id de una de las 17 lecciones de src/game/lessons.ts con la que se conecta (opcional). */
  linkedTo?: string;
  /** 5 a 8 ejercicios con números enteros bonitos (botes de 100, pagos de 25/40/50…). */
  exercises: CourseExercise[];
}

export const COURSE_MODULES: readonly CourseModule[] = [
  {
    id: 'm01',
    num: 1,
    title: 'El precio del bote: fichas y porcentajes',
    minutes: 3,
    summary: 'Cómo calcular el precio del bote: tu pago dividido por el bote final, en porcentaje.',
    theory: [
      'Cuando te piden pagar, la pregunta es si te conviene. Para responder sin adivinar necesitás un número comparable con tu probabilidad de ganar: el precio del bote, que dice qué parte del bote final estás comprando con tu pago.',
      'El bote actual ya incluye la apuesta del rival que estás igualando, pero tus fichas todavía no están en el centro. Por eso el bote final suma también tu pago: esas fichas van a estar en el bote cuando termine la mano.',
      'El resultado es una fracción entre 0 y 1; multiplicala por 100 para pasarlo a porcentaje: 1/4 = 0,25 = 25%, 1/5 = 0,20 = 20%, 1/2 = 0,50 = 50%. Cada 4 manos jugadas así ganás el bote 1 de cada 4 veces, en promedio.',
      'Con el precio en la mano la decisión es simple y se ve en el módulo 04: si tu probabilidad de ganar alcanza el precio, igualás; si no, te retirás. Acá solo practicás el precio.',
    ],
    formula: 'precio = pago ÷ bote final; bote final = bote actual + tu pago',
    linkedTo: 'pot-odds',
    exercises: [
      {
        q: 'Hay 80 fichas en el bote y te piden 20 para igualar. ¿Cuál es el precio del bote?',
        a: ['Bote final = 80 + 20 = 100.', 'Precio = 20 ÷ 100 = 0,20.', 'Respuesta: 20%.'],
      },
      {
        q: 'Hay 100 fichas en el bote y te piden 25. ¿Cuál es el precio del bote?',
        a: ['Bote final = 100 + 25 = 125.', 'Precio = 25 ÷ 125 = 1/5 = 0,20.', 'Respuesta: 20%.'],
      },
      {
        q: 'Hay 150 fichas en el bote y te piden 50. ¿Cuál es el precio del bote?',
        a: ['Bote final = 150 + 50 = 200.', 'Precio = 50 ÷ 200 = 1/4 = 0,25.', 'Respuesta: 25%.'],
      },
      {
        q: 'Hay 60 fichas en el bote y te piden 40. ¿Cuál es el precio del bote? (Cuidado: ¿cuánto es el bote final?)',
        a: [
          'Bote final = 60 + 40 = 100.',
          'Precio = 40 ÷ 100 = 0,40.',
          'El error común es dividir 40 ÷ 60 ≈ 67%: eso ignora tu propio pago.',
          'Respuesta: 40%.',
        ],
      },
      {
        q: 'Hay 90 fichas en el bote y te piden 30. Otro rival dice «es solo el 33%». ¿Le da bien o mal? (Redondeá al entero.)',
        a: [
          'Bote final = 90 + 30 = 120.',
          'Precio = 30 ÷ 120 = 1/4 = 0,25.',
          'El 33% salió de dividir 30 ÷ 90: repartió solo por el bote previo.',
          'Respuesta: le da mal; el precio real es 25%.',
        ],
      },
      {
        q: 'Un rival apuesta 50 en un bote de 100 que ya incluye esa apuesta. Tu amigo dice «pagando 50 sobre 100 es 50%». ¿Está en lo correcto? Si no, ¿cuál es el precio real?',
        a: [
          'El bote de 100 ya incluye la apuesta de 50 del rival.',
          'Bote final = 100 + 50 = 150.',
          'Precio = 50 ÷ 150 = 1/3 ≈ 0,3333.',
          'Quien dijo 50% dividió por el bote previo sin sumar su propio pago.',
          'Respuesta: no; el precio real es 33,33%, aproximadamente un tercio.',
        ],
      },
      {
        q: 'Tenés que decidir entre dos mesas: en la A, bote de 200 y pago de 50; en la B, bote de 120 y pago de 40. ¿En cuál pagás menos porcentaje del bote?',
        a: [
          'Mesa A: bote final = 200 + 50 = 250; precio = 50 ÷ 250 = 1/5.',
          'Mesa B: bote final = 120 + 40 = 160; precio = 40 ÷ 160 = 1/4.',
          'Respuesta: en la mesa A, pagando el 20% frente al 25% de la B.',
        ],
      },
      {
        q: 'Tu mano gana el 30% de las veces. En la mesa hay 75 en el bote y te piden 25. ¿Igualás o te retirás?',
        a: [
          'Bote final = 75 + 25 = 100.',
          'Precio = 25 ÷ 100 = 25%.',
          'Tu probabilidad de ganar es 30%, que alcanza el precio de 25%.',
          'Respuesta: igualás; a la larga ganás más de lo que pagás.',
        ],
      },
    ],
  },
  {
    id: 'm02',
    num: 2,
    title: 'Contar cartas buenas: de dónde sale el 9',
    minutes: 3,
    summary: 'Contar las cartas que todavía pueden darte la mejor mano y de dónde sale el 9.',
    theory: [
      'Un proyecto es una mano incompleta que todavía puede mejorar: cuatro cartas de un palo y falta una, o una escalera a un hueco. Las cartas del mazo que, si salen, te dan la mejor mano se llaman cartas buenas; contarlas es el paso previo a cualquier probabilidad.',
      'Para el color la cuenta sale de los palos: hay 13 cartas de cada palo en el mazo y contás cuántas ya ves, en tu mano y en la mesa. Con K♥ J♥ y una mesa de Q♥ 8♥ 2♣ ves 4 corazones: 13 − 4 = 9 quedan en el mazo.',
      'Las escaleras cuentan por cartas: abierta por ambos lados completan 8 cartas (4 copias de cada uno de los dos números que faltan) y con un hueco en el medio solo 4. Una carta buena es limpia si solo te da la mejor mano a vos; si también puede completarle una mejor al rival, contá solo las limpias.',
      'Para pasar de ahí a probabilidad necesitás saber cuántas cartas quedan por venir: tras las tres primeras comunes quedan 52 − 5 = 47 y tras la cuarta 52 − 6 = 46. Ese número es el denominador del módulo siguiente.',
    ],
    formula: 'cartas buenas = 13 − (las cartas de ese palo que ya ves)',
    linkedTo: 'u2-l5-outs-y-equity',
    exercises: [
      {
        q: 'Tenés K♥ J♥ y la mesa muestra Q♥ 8♥ 2♣. ¿Cuántas cartas buenas tenés para color?',
        a: [
          'Corazones en tu mano: 2 (K♥ J♥). En la mesa: 2 (Q♥ 8♥).',
          'Visibles = 4. Quedan 13 − 4.',
          'Respuesta: 9 cartas buenas.',
        ],
      },
      {
        q: 'Llegaste a la cuarta carta común con A♥ 7♣ y la mesa muestra K♥ Q♥ 9♥ 2♦. ¿Cuántos corazones quedan en el mazo?',
        a: [
          'En tu mano: 1 (A♥). En la mesa: 3 (K♥ Q♥ 9♥). Visibles = 4.',
          'Quedan 13 − 4.',
          'Respuesta: 9 corazones.',
        ],
      },
      {
        q: 'Tenés 9♣ T♣ y la mesa muestra J♦ Q♠ 4♥. ¿Cuántas cartas buenas tenés para escalera? (Pensá las dos puntas.)',
        a: [
          'La escalera sale con una K (T-J-Q-K) o con una 8 (8-9-T-J-Q).',
          'Cada número tiene 4 copias en el mazo: 4 + 4 = 8.',
          'Respuesta: 8 cartas buenas.',
        ],
      },
      {
        q: 'Tenés A♠ K♦ y la mesa muestra Q♣ J♥ 2♠. ¿Cuántas cartas buenas tenés? (Ojo: es un hueco en el medio.)',
        a: [
          'Falta la T para T-J-Q-K-A: es un hueco en el medio.',
          'La T tiene 4 copias en el mazo.',
          'Respuesta: 4 cartas buenas.',
        ],
      },
      {
        q: 'Tras las tres primeras comunes, ¿cuántas cartas quedan en el mazo por venir? ¿Y tras la cuarta carta común?',
        a: [
          'Tras las tres primeras comunes: 52 − (2 tuyas + 3 de mesa) = 47.',
          'Tras la cuarta: 52 − (2 + 4) = 46.',
          'Respuesta: 47 cartas por venir, y 46 tras la cuarta.',
        ],
      },
      {
        q: 'Tu proyecto de color tiene 9 cartas buenas, pero 2 de ellas también le completan la mano mayor al rival. ¿Cuántas cartas buenas limpias contás?',
        a: ['9 cartas buenas − 2 que también le sirven al rival.', 'Respuesta: 7 cartas buenas limpias.'],
      },
      {
        q: 'Tenés 9♥ 8♥ y la mesa muestra 7♥ T♦ 2♥. Tenés dos proyectos a la vez (color y escalera). ¿Cuántas cartas buenas tenés en total? (Cuidado: no cuentes dos veces la misma carta.)',
        a: [
          'Color: ves 4 corazones (9♥ 8♥ 7♥ 2♥), quedan 13 − 4 = 9.',
          'Escalera: 6 o J, que suman 4 + 4 = 8, pero el 6♥ y el J♥ ya cuentan.',
          '9 + 8 − 2 = 15.',
          'Respuesta: 15 cartas buenas.',
        ],
      },
    ],
  },
  {
    id: 'm03',
    num: 3,
    title: 'La regla de las cartas buenas: ×4 y ×2',
    minutes: 4,
    summary: 'La regla ×4 y ×2 que convierte cartas buenas en probabilidad, y cuánto redondea.',
    theory: [
      'Contar cartas buenas no alcanza: hace falta la probabilidad de que salga al menos una antes de que termine la mano. Como cada carta buena puede aparecer en cada una de las dos cartas que faltan, el atajo multiplica: con dos cartas por salir, cartas buenas × 4; con una sola, × 2.',
      'Con una carta por salir la cuenta exacta es cartas buenas ÷ 46: 9 ÷ 46 = 19,57% frente al 18% de la regla. El ×2 queda siempre un poco abajo de la exacta, así que es conservador.',
      'Con dos cartas por salir la exacta es 1 − [(47 − buenas) × (46 − buenas)] ÷ (47 × 46): es la probabilidad de fallar las dos, restada de 1. Con 9 cartas buenas da 34,97% y la regla ×4 da 36%.',
      'Con pocas cartas buenas la regla se queda abajo y con muchas se pasa: con 15 promete 60% cuando la exacta da 54,12%. Usala como referencia rápida, no como verdad exacta.',
    ],
    formula: 'faltan dos cartas → cartas buenas × 4; falta una → cartas buenas × 2',
    linkedTo: 'u2-l5-outs-y-equity',
    exercises: [
      {
        q: 'Estás en la cuarta carta común y tenés 9 cartas buenas. ¿Qué probabilidad exacta de pegar tenés? ¿Y qué dice la regla ×2?',
        a: [
          'Exacta con una carta por salir: 9 ÷ 46 = 0,19565…',
          'Regla ×2: 9 × 2 = 18%.',
          'Respuesta: 19,57% exacta frente a 18% por regla (la regla queda abajo).',
        ],
      },
      {
        q: 'Estás en la cuarta carta común con 8 cartas buenas. ¿Probabilidad exacta? ¿Y la regla ×2?',
        a: ['Exacta: 8 ÷ 46 = 0,17391…', 'Regla ×2: 8 × 2 = 16%.', 'Respuesta: 17,39% exacta frente a 16% por regla.'],
      },
      {
        q: 'Estás en las tres primeras comunes con 4 cartas buenas (un hueco en el medio). ¿Probabilidad exacta? ¿Y la regla ×4?',
        a: [
          'Exacta: 1 − [(47 − 4) × (46 − 4)] ÷ (47 × 46) = 1 − 1806 ÷ 2162 = 356 ÷ 2162.',
          'Regla ×4: 4 × 4 = 16%.',
          'Respuesta: 16,47% exacta; la regla queda apenas abajo (16%).',
        ],
      },
      {
        q: 'Estás en las tres primeras comunes con 9 cartas buenas (tu color). Calculá la probabilidad exacta paso a paso y comparala con el 36% de la regla.',
        a: [
          'Cartas por venir: 47. Cartas malas: 47 − 9 = 38.',
          'Fallar las dos: (38 × 37) ÷ (47 × 46) = 1406 ÷ 2162 = 0,65032…',
          'Pegar al menos una: 1 − 0,65032… = 0,34967…',
          'Regla ×4: 9 × 4 = 36%.',
          'Respuesta: exacta 34,97% frente a 36% de la regla (se pasa ~1 punto).',
        ],
      },
      {
        q: 'Tenés 15 cartas buenas con dos cartas por salir (color + escalera abierta). ¿Probabilidad exacta? ¿Cuánto se pasa la regla ×4?',
        a: [
          'Malas = 47 − 15 = 32.',
          'Fallar las dos: (32 × 31) ÷ 2162 = 992 ÷ 2162 = 0,45883…',
          'Pegar: 1 − 0,45883… = 0,54116…',
          'Regla ×4: 15 × 4 = 60%.',
          'Respuesta: exacta 54,12%; la regla se pasa 5,88 puntos.',
        ],
      },
      {
        q: 'Con 6 cartas buenas y dos cartas por salir: ¿la regla ×4 se pasa o se queda corta? Compará con la exacta.',
        a: [
          'Malas = 47 − 6 = 41. Fallar las dos: (41 × 40) ÷ 2162 = 1640 ÷ 2162 = 0,75855…',
          'Pegar: 1 − 0,75855… = 0,24144…',
          'Regla ×4: 6 × 4 = 24%.',
          'Respuesta: exacta 24,14%; la regla queda 0,14 puntos abajo (no se pasa).',
        ],
      },
      {
        q: 'Tu precio del bote es 35% y tenés 9 cartas buenas con dos cartas por salir. La regla dice 36% (alcanza → igualar). Con la probabilidad exacta, ¿igualás o te retirás?',
        a: [
          'La exacta con 9 cartas buenas y dos cartas por salir es 34,97%.',
          'Tu precio del bote es 35%.',
          '34,97% < 35%: apenas por 0,03 puntos.',
          'Respuesta: te retirás; la regla ×4 (36%) habría dicho igualar.',
        ],
      },
      {
        q: 'Tu precio del bote es 40% con dos cartas por salir. ¿Cuántas cartas buenas necesitás según la regla ×4? ¿Y según la probabilidad exacta? (Probá 10 y 11.)',
        a: [
          'Regla ×4: 40 ÷ 4 = 10 cartas buenas (10 × 4 = 40%).',
          'Exacta con 10: 1 − (37 × 36) ÷ 2162 = 38,39% < 40%: no alcanza.',
          'Exacta con 11: 1 − (36 × 35) ÷ 2162 = 41,72% ≥ 40%: alcanza.',
          'Respuesta: la regla pide 10, pero la exacta pide 11 cartas buenas.',
        ],
      },
    ],
  },
  {
    id: 'm04',
    num: 4,
    title: 'Precio contra probabilidad: a la larga',
    minutes: 4,
    summary: 'Comparar tu probabilidad de ganar con el precio y entender el valor esperado.',
    theory: [
      'Ya tenés dos números: el precio del bote (módulo 01) y tu probabilidad de ganar (módulos 02 y 03). La comparación es simple: si tu probabilidad alcanza o supera el precio, igualás; si no, te retirás.',
      'Por qué funciona a la larga: una sola mano no respeta las probabilidades, porque podés ganar con la peor mano o perder con la mejor. Las cuentas se cumplen sobre muchas decisiones iguales. Igualás 50 a un bote final de 200 (precio 25%) con una mano que gana el 40%: en 100 manos pagás 5000 y ganás 8000, quedando en +3000.',
      'El valor esperado es el promedio por mano de esa decisión, sin jugar las 100: (probabilidad de ganar × lo que ganás si ganás) − (probabilidad de perder × lo que perdés si perdés). Ganás el bote actual y perdés tu pago: con 40% de probabilidad, 0,40 × 150 − 0,60 × 50 = +30 por mano.',
      'Si tu probabilidad es justo el precio, el valor esperado es 0: ni sumás ni perdés a la larga. Por eso la regla usa «alcanza o supera»: cualquier probabilidad arriba del precio suma fichas en promedio.',
    ],
    formula: 'si tu probabilidad ≥ precio → igualás; si no, te retirás',
    linkedTo: 'u2-l4-pot-odds',
    exercises: [
      {
        q: 'Hay 150 fichas en el bote y te piden 50. Tu mano gana el 30% de las veces. ¿Igualás o te retirás?',
        a: ['Precio = 50 ÷ (150 + 50) = 25%.', 'Tu probabilidad es 30%, que alcanza el precio.', 'Respuesta: igualás.'],
      },
      {
        q: 'Hay 160 fichas en el bote y te piden 40. Tu mano gana el 15% de las veces. ¿Igualás o te retirás?',
        a: ['Precio = 40 ÷ (160 + 40) = 20%.', 'Tu probabilidad es 15%, por debajo del precio.', 'Respuesta: te retirás.'],
      },
      {
        q: 'Bote de 150, pago de 50 (precio 25%) y tu mano gana exactamente el 25%. ¿Qué pasa con tu valor esperado por mano?',
        a: [
          'EV = 0,25 × 150 − 0,75 × 50 = 37,5 − 37,5.',
          'Respuesta: 0 por mano: a la larga no ganás ni perdés.',
        ],
      },
      {
        q: 'Igualás 50 a un bote final de 200 en 100 manos idénticas y tu mano gana el 40% de las veces. ¿Cuánto ganás o perdés en total?',
        a: [
          'Pagás 50 × 100 = 5000 fichas.',
          'Ganás 40 botes × 200 = 8000 fichas.',
          '8000 − 5000 = +3000.',
          'Respuesta: ganás +3000 fichas en 100 manos.',
        ],
      },
      {
        q: 'Mismas 100 manos (pago 50, bote final 200), pero tu mano gana el 15%. ¿Resultado total?',
        a: [
          'Pagás 5000. Ganás 15 botes × 200 = 3000.',
          '3000 − 5000 = −2000.',
          'Respuesta: perdés 2000 fichas en 100 manos.',
        ],
      },
      {
        q: 'Tu mano gana el 36% de las veces. En 250 manos iguales, ¿a cuántas ganadas te podés esperar?',
        a: ['36% de 250 = 0,36 × 250.', 'Respuesta: 90 manos ganadas (promedio esperado, no una garantía).'],
      },
      {
        q: 'Bote de 150, pago de 50, tu mano gana el 30%. Calculá el valor esperado de igualar esa mano.',
        a: ['EV = (0,30 × 150) − (0,70 × 50) = 45 − 35.', 'Respuesta: +10 fichas por mano.'],
      },
      {
        q: 'Dos apuestas para igualar con las mismas 1000 fichas: A) bote actual 75, pago 25, tu mano gana 30%. B) bote actual 350, pago 50, tu mano gana 15%. ¿Cuál tiene mejor valor esperado por mano?',
        a: [
          'A) Precio = 25 ÷ 100 = 25%; EV = 0,30 × 75 − 0,70 × 25 = +5.',
          'B) Precio = 50 ÷ 400 = 12,5%; EV = 0,15 × 350 − 0,85 × 50 = +10.',
          'Respuesta: B; vale el doble de valor esperado por mano.',
        ],
      },
    ],
  },
  {
    id: 'm05',
    num: 5,
    title: 'Tamaño de apuesta: mitad y tres cuartos',
    minutes: 3,
    summary: 'Mitad del bote ofrece 25% y tres cuartos ofrece 30%: cómo elegir el tamaño.',
    theory: [
      'Cuando vos apuestás, el que decide después es el rival: él calcula su propio precio con el bote y tu apuesta. Desde su punto de vista, el precio que le ofrecés es tu apuesta dividida por el bote más dos veces tu apuesta.',
      'El 2 aparece porque el bote final sumaría tu apuesta y la apuesta con la que él te iguale si te iguala. Con bote P y apuesta P/2, él paga P/2 para un bote final de 2P: (P/2) ÷ 2P = 25%. Con apuesta 3P/4, él paga 3P/4 para un bote final de 5P/2: (3P/4) ÷ (5P/2) = 30%.',
      'Dos tamaños redondos funcionan así con cualquier bote: la mitad le ofrece siempre 25% y los tres cuartos siempre 30%. Apostar más encarece el precio: las manos que apenas llegaban al 25% se retiran y las que igualan pagan más.',
      'Apostar de menos le regala la entrada: 10 en un bote de 90 le cuestan 10 ÷ 110 ≈ 9%, casi gratis para cualquier proyecto. Por eso la base es la mitad del bote, acercándose a tres cuartos cuando hay proyectos en la mesa.',
    ],
    formula: 'precio ofrecido = apuesta ÷ (bote + 2 × apuesta)',
    linkedTo: 'tamano',
    exercises: [
      {
        q: 'Hay 100 fichas en el bote. ¿Cuánto apostás si querés la mitad del bote? ¿Y los tres cuartos?',
        a: ['Mitad: 100 ÷ 2 = 50.', 'Tres cuartos: 100 × 3 ÷ 4 = 75.', 'Respuesta: 50 y 75.'],
      },
      {
        q: 'Hay 120 fichas en el bote. ¿Cuánto es la mitad y los tres cuartos?',
        a: ['Mitad: 120 ÷ 2 = 60.', 'Tres cuartos: 120 × 3 ÷ 4 = 90.', 'Respuesta: 60 y 90.'],
      },
      {
        q: 'Bote de 80, apostás 40 (la mitad). ¿Qué precio le ofrecés al rival?',
        a: [
          'Él pagaría 40 para un bote final de 80 + 40 + 40 = 160.',
          'Precio = 40 ÷ 160.',
          'Respuesta: 25%, siempre la mitad del bote.',
        ],
      },
      {
        q: 'Bote de 100, apostás 75 (tres cuartos). ¿Qué precio le ofrecés al rival?',
        a: [
          'Él pagaría 75 para un bote final de 100 + 75 + 75 = 250.',
          'Precio = 75 ÷ 250.',
          'Respuesta: 30%, siempre los tres cuartos.',
        ],
      },
      {
        q: 'Bote de 90 y apostás solo 10. ¿Qué precio le ofrecés? ¿Es un buen tamaño para cobrar o le regalás la entrada?',
        a: [
          'Él pagaría 10 para un bote final de 90 + 10 + 10 = 110.',
          'Precio = 10 ÷ 110 = 0,0909…',
          'Respuesta: ≈ 9%; le regalás la entrada a cualquier proyecto.',
        ],
      },
      {
        q: 'Bote de 200. ¿Cuánto apostás para ofrecerle exactamente 25%? ¿Y para ofrecerle 30%?',
        a: [
          'Para 25%: 200 ÷ 2 = 100 (comprobación: 100 ÷ (200 + 200) = 25%).',
          'Para 30%: 200 × 3 ÷ 4 = 150 (comprobación: 150 ÷ (200 + 300) = 30%).',
          'Respuesta: 100 para el 25% y 150 para el 30%.',
        ],
      },
      {
        q: 'Bote de 140 y querés ofrecerle 25% de precio. ¿Cuánto apostás?',
        a: [
          'Buscás B tal que B ÷ (140 + 2B) = 25%.',
          'B = 0,25 × (140 + 2B) → 0,5B = 35 → B = 70.',
          'Respuesta: 70, la mitad del bote (70 ÷ 280 = 25%).',
        ],
      },
      {
        q: 'Tu rival tiene una mano que gana el 25% contra la tuya, con bote de 100. Con tu apuesta de la mitad (50) él paga 50 para un bote final de 200: precio 25%, justo su probabilidad. ¿Cuánto tenés que apostar para que su 25% ya no le alcance?',
        a: [
          'Con la mitad (50) él está en el límite: 50 ÷ 200 = 25%, justo su probabilidad.',
          'Con tres cuartos (75): él pagaría 75 para un bote final de 250 → precio 30% > 25%.',
          'Respuesta: 75; su 25% ya no le alcanza y se retira.',
        ],
      },
    ],
  },
  {
    id: 'm06',
    num: 6,
    title: 'Fichas sobre bote: cuándo comprometer todo',
    minutes: 3,
    summary: 'La razón entre tus fichas restantes y el bote mide cuándo compensa meterlas todas.',
    theory: [
      'No todas las decisiones de seguir son iguales: si tus fichas restantes son muy chiquitas respecto al bote, meterlas todas de una puede ser lo correcto, porque el bote ya es grande a tu escala. Esa relación se mide con una división.',
      'La razón fichas-bote es tus fichas restantes divididas por las fichas del bote. Te dice cuántas veces el bote podés ganar y cuántas veces podés perder con tu pila: por eso se llama razón de compromiso.',
      'Con menos de 2, tu pila entera es menos que la mitad de lo que ya hay en el bote: el bote te iguala fácil y ganás de una, así que con mano fuerte comprometete. Entre 2 y 10 está la zona gris: solo la mano fuerte justifica meter todo.',
      'Con más de 10 y mano media, pasá y cuidá tu pila: solo te igualan las manos mejores. Con 900 fichas sobre un bote de 40 la razón es 22,5: arriesgás más de 22 veces el bote con una mano que no aguanta esa presión.',
    ],
    formula: 'razón fichas-bote = fichas restantes ÷ fichas del bote',
    linkedTo: 'u2-l6-spr-y-compromiso',
    exercises: [
      {
        q: 'Hay 100 fichas en el bote y te quedan 150. ¿Cuál es tu razón fichas-bote? ¿Está por debajo de 2?',
        a: ['150 ÷ 100 = 1,5.', 'Respuesta: 1,5; sí, por debajo de 2 (zona de compromiso con mano fuerte).'],
      },
      {
        q: 'Hay 100 fichas en el bote y te quedan 300. ¿Cuál es la razón? ¿Está entre 2 y 10?',
        a: ['300 ÷ 100 = 3.', 'Respuesta: 3; sí, está entre 2 y 10: la zona gris.'],
      },
      {
        q: 'Hay 50 fichas en el bote y te quedan 600. ¿Cuál es la razón? ¿Superior a 10?',
        a: ['600 ÷ 50 = 12.', 'Respuesta: 12; supera 10.'],
      },
      {
        q: 'Hay 40 fichas en el bote y te quedan 900. Tenés un diez de par medio y un rival apuesta fuerte en cada ronda. ¿Qué hacés?',
        a: [
          '900 ÷ 40 = 22,5: mucho más de 10.',
          'Meter 900 para un bote de 40 solo te igualan las manos que te ganan.',
          'Respuesta: te pasás (no igualás): pasar controla la pérdida.',
        ],
      },
      {
        q: 'Tu razón fichas-bote es exactamente 2 y hay 150 en el bote. ¿Cuántas fichas te quedan?',
        a: ['150 × 2 = 300.', 'Comprobación: 300 ÷ 150 = 2.', 'Respuesta: 300 fichas.'],
      },
      {
        q: 'Tu razón fichas-bote es exactamente 10 y hay 120 en el bote. ¿Cuántas fichas te quedan?',
        a: ['120 × 10 = 1200.', 'Comprobación: 1200 ÷ 120 = 10.', 'Respuesta: 1200 fichas.'],
      },
      {
        q: 'Hay 200 en el bote y te quedan 100 (razón 0,5) con una mano muy fuerte. Te comprometés: apostás tus 100 y el rival te iguala. ¿Cuánto arriesgás y qué bote final se arma? ¿Cuánto ganás neto si te llevás el bote?',
        a: [
          'Arriesgás tus 100.',
          'Bote final = 200 + 100 (tuya) + 100 (rival) = 400.',
          'Te llevás 400 habiendo puesto 100: ganancia neta = +300.',
          'Respuesta: arriesgás 100, se arma un bote de 400 y ganás neto +300.',
        ],
      },
      {
        q: 'Hay 100 en el bote y te quedan 150. Tenés un proyecto de color con 9 cartas buenas y dos cartas por salir, y el rival apuesta 50. ¿Igualás? Y si igualás, tu razón quedará en (150 − 50) ÷ bote final: ¿te comprometerías después con cualquier mano fuerte que te quede?',
        a: [
          'Precio = 50 ÷ (100 + 50 + 50) = 50 ÷ 200 = 25%.',
          'Tu probabilidad: 9 × 4 = 36% (exacta 34,97%) ≥ 25%.',
          'Después de pagar: bote = 200 y te quedan 100 → razón = 100 ÷ 200 = 0,5.',
          'Respuesta: igualás; y con razón 0,5 (< 2) te comprometerías con mano fuerte.',
        ],
      },
    ],
  },
  {
    id: 'm07',
    num: 7,
    title: 'Combinaciones: cuántas manos quedan',
    minutes: 3,
    summary: 'Contar cuántas manos puede tener el rival con las combinaciones y el total de 1326.',
    theory: [
      'El rango es el conjunto de manos que un rival puede tener según cómo jugó, pero cada par de cartas se reparte de varias formas. Una combinación es una forma concreta de repartir dos cartas: «par de reyes» no es una mano, son seis.',
      'Con cuatro palos en el mazo: un par exacto elige 2 palos de 4, así que 4 × 3 ÷ 2 = 6 combinaciones. Dos números distintos, como A-K, dan 4 × 4 = 16: cuatro del mismo palo y doce de distinto palo.',
      'El total de manos iniciales es 52 × 51 ÷ 2 = 1326, porque el orden no importa. La probabilidad de que el rival tenga algo es sus combinaciones divididas por 1326: un rango de 18 combinaciones te sale 1 vez cada ~74 manos.',
      'Si ya ves una carta en la mesa, el rival no la tiene y las combinaciones que la usaban desaparecen. Con un rey visible, KK baja de 6 a 3 combinaciones y A-K de 16 a 12.',
    ],
    formula: 'probabilidad = combinaciones del rival ÷ 1326',
    linkedTo: 'u3-l7-rango-y-textura',
    exercises: [
      {
        q: '¿Cuántas manos iniciales distintas existen de dos cartas en un mazo de 52?',
        a: ['52 × 51 ÷ 2 = 1326.', 'Se divide por 2 porque el orden no importa.', 'Respuesta: 1326 combinaciones.'],
      },
      {
        q: '¿Cuántas combinaciones forman un par de ases (AA)?',
        a: ['De 4 ases elegís 2: 4 × 3 ÷ 2 = 6.', 'Respuesta: 6 combinaciones.'],
      },
      {
        q: '¿Cuántas combinaciones tiene la mano A-K? ¿De ellas, cuántas son del mismo palo y cuántas de distinto palo?',
        a: [
          'A elige palo (4) y K elige palo (4): 4 × 4 = 16.',
          'Del mismo palo: 4. De distinto palo: 16 − 4 = 12.',
          'Respuesta: 16 en total, 4 del mismo palo y 12 de distinto.',
        ],
      },
      {
        q: 'Si el rival solo jugaría cualquier par (de 2 a as), ¿cuántas combinaciones tiene su rango? (13 números posibles.)',
        a: ['13 números × 6 combinaciones cada uno = 78.', '78 ÷ 1326 ≈ 5,88%.', 'Respuesta: 78 combinaciones.'],
      },
      {
        q: '¿Cuántas combinaciones contienen al menos un as? (Par de ases + as con cada uno de los otros 12 números.)',
        a: [
          'Par de ases: 6. As con otro número: 12 números × 16 = 192.',
          '6 + 192 = 198.',
          'Respuesta: 198 combinaciones (≈ 14,93% de las 1326).',
        ],
      },
      {
        q: 'Un rival muy selectivo solo puede tener AA, KK o QQ. ¿Cuántas combinaciones tiene su rango? ¿Y con qué probabilidad aproximada te sale una de esas manos si él reparte al azar?',
        a: [
          '3 pares × 6 = 18 combinaciones.',
          '18 ÷ 1326 = 0,01357…',
          'Respuesta: 18 combinaciones, ≈ 1,36% (unas 13 manos de cada 1000).',
        ],
      },
      {
        q: 'En la mesa hay un rey (K♦). ¿Cuántas combinaciones de KK y de A-K quedan para el rival? (Ya no puede tener la K♦.)',
        a: [
          'Quedan 3 reyes: KK = 3 × 2 ÷ 2 = 3 (antes eran 6).',
          'A-K: 4 ases × 3 reyes = 12 (antes eran 16).',
          'Respuesta: 3 de KK y 12 de A-K.',
        ],
      },
    ],
  },
  {
    id: 'm08',
    num: 8,
    title: 'Examen final: diez preguntas',
    minutes: 4,
    summary: 'Diez preguntas que mezclan todo el curso, con el desarrollo completo de cada una.',
    theory: [
      'El examen mezcla los siete módulos: precio del bote, cartas buenas, reglas de aproximación, comparación con tu probabilidad, valor esperado, tamaño de apuesta y razón fichas-bote.',
      'Respondé cada pregunta sin mirar y después compará con el desarrollo: cada respuesta muestra la cuenta completa, paso a paso, y no solo el número final.',
      'Si alguna cuenta te sale distinta, revisá primero el bote final (tu pago siempre se suma) y después el denominador: 47 cartas por venir cuando faltan dos por salir y 46 cuando falta una.',
    ],
    formula: 'decisión: si tu probabilidad alcanza el precio, igualás; si no, te retirás',
    linkedTo: 'pot-odds',
    exercises: [
      {
        q: '(Módulo 1) Hay 240 fichas en el bote y te piden 60 para igualar. ¿Cuál es el precio del bote?',
        a: ['Bote final = 240 + 60 = 300.', 'Precio = 60 ÷ 300 = 1/5.', 'Respuesta: 20%.'],
      },
      {
        q: '(Módulo 2) Tenés 9♥ 2♦ y la mesa muestra A♥ K♥ 4♥ 7♣ (cuarta carta común). ¿Cuántas cartas buenas tenés para color?',
        a: [
          'Corazones visibles: 1 (tu 9♥) + 3 (A♥ K♥ 4♥) = 4.',
          'Quedan 13 − 4.',
          'Respuesta: 9 cartas buenas.',
        ],
      },
      {
        q: '(Módulo 3) Estás en la cuarta carta común con 8 cartas buenas. ¿Cuál es tu probabilidad exacta de pegar? ¿Y qué dice la regla ×2?',
        a: ['Exacta: 8 ÷ 46 = 0,17391…', 'Regla ×2: 8 × 2 = 16%.', 'Respuesta: 17,39% exacta frente a 16% por regla.'],
      },
      {
        q: '(Módulos 1–4, caso de la lección) Tenés K♥ J♥, la mesa muestra Q♥ 8♥ 2♣, hay 150 fichas en el bote y te piden 50. Calculá: (a) el precio, (b) tus cartas buenas, (c) tu probabilidad por regla, (d) tu probabilidad exacta, (e) tu decisión.',
        a: [
          '(a) Precio: bote final = 150 + 50 = 200 → 50 ÷ 200 = 25%.',
          '(b) Cartas buenas: 2 en tu mano + 2 en la mesa = 4 visibles → 13 − 4 = 9.',
          '(c) Regla: 9 × 4 = 36% (faltan dos cartas por salir).',
          '(d) Exacta: 1 − (38 × 37) ÷ 2162 = 0,34967… = 34,97%.',
          '(e) 34,97% ≥ 25%.',
          'Respuesta: precio 25%, 9 cartas buenas, 36% por regla, 34,97% exacta: igualás.',
        ],
      },
      {
        q: '(Módulo 4) Bote de 150, pago de 50, tu mano gana el 40%. ¿Cuál es el valor esperado de igualar? ¿Cuánto ganás o perdés en 100 manos iguales?',
        a: [
          'EV = (0,40 × 150) − (0,60 × 50) = 60 − 30 = +30 por mano.',
          'En 100 manos: +3000.',
          'Respuesta: +30 por mano y +3000 en 100 manos.',
        ],
      },
      {
        q: '(Módulo 5) Bote de 160. ¿Cuánto apostás con la mitad del bote y con los tres cuartos? ¿Qué precio le ofrecés al rival con cada tamaño?',
        a: [
          'Mitad: 160 ÷ 2 = 80 → precio ofrecido = 80 ÷ (160 + 160) = 25%.',
          'Tres cuartos: 160 × 3 ÷ 4 = 120 → precio ofrecido = 120 ÷ (160 + 240) = 30%.',
          'Respuesta: 80 ofrece 25% y 120 ofrece 30%.',
        ],
      },
      {
        q: '(Módulo 6) Hay 60 fichas en el bote y te quedan 450. ¿Cuál es tu razón fichas-bote? Estás en la zona gris: ¿con qué tipo de mano te comprometés y con cuál no?',
        a: [
          '450 ÷ 60 = 7,5: entre 2 y 10, la zona gris.',
          'Respuesta: razón 7,5; con mano fuerte te comprometés y con mano media no.',
        ],
      },
      {
        q: '(Módulo 7) Un rival selectivo solo puede tener AA o KK, y en la mesa hay un rey. ¿Cuántas combinaciones le quedan en total? ¿Con qué probabilidad aproximada está en ese rango?',
        a: [
          'AA sigue completo: 6 combinaciones.',
          'KK: quedan 3 reyes → 3 × 2 ÷ 2 = 3. Total = 6 + 3 = 9.',
          '9 ÷ 1326 = 0,00678…',
          'Respuesta: 9 combinaciones, ≈ 0,68% (1 de cada ~147 manos).',
        ],
      },
    ],
  },
];

export function getModule(id: string): CourseModule | undefined {
  return COURSE_MODULES.find((module) => module.id === id);
}
