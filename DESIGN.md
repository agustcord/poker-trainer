---
version: alpha
name: Kicker Poker Coach
description: Entrenador de Texas Hold'em que juega contigo, te da consejo en vivo y marca errores mientras aprendés.
colors:
  background: "#0b1210"
  surface: "#111b18"
  surfaceRaised: "#16231f"
  surfaceSoft: "#1c2b26"
  text: "#f3ede0"
  textMuted: "#9ba9a1"
  accent: "#f2b35c"
  accentInk: "#1b1408"
  paper: "#f3ecdd"
  paperRaised: "#fbf6ec"
  ink: "#1d2824"
  inkMuted: "#55645d"
  felt: "#175444"
  feltDeep: "#0d2b23"
  rail: "#34251b"
  success: "#6dd6a4"
  danger: "#ff7867"
  warning: "#f2c14e"
  border: "#263530"
typography:
  display:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: 44px
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.02em"
  heading:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  body:
    fontFamily: "'DM Sans', system-ui, sans-serif"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'DM Sans', system-ui, sans-serif"
    fontSize: 11px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.12em"
  metric:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: 38px
    fontWeight: 600
    lineHeight: 1
rounded:
  card: 20px
  control: 12px
  pill: 999px
  cardFace: 9px
spacing:
  unit: 8px
  gutter: 20px
  section: 28px
components:
  primaryButton:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accentInk}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: 12px
    height: 48px
  secondaryButton:
    backgroundColor: "{colors.surfaceSoft}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: 12px
    height: 48px
  coachCard:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.card}"
    padding: 22px
  playingCard:
    backgroundColor: "{colors.paperRaised}"
    textColor: "{colors.ink}"
    typography: "{typography.metric}"
    rounded: "{rounded.cardFace}"
    width: 54px
    height: 76px
---

## Overview

Kicker es una mesa de práctica de Texas Hold'em de cuatro jugadores (vos contra tres NPC) con un cuaderno de coach que vive al lado de la mesa. La dirección visual es **club nocturno + papel de entrenador**: oscuro verde profundo para la mesa y el shell, con un panel de papel marfil que concentra la lectura pedagógica. El acento ámbar señala acción y turno; verde y coral señalan acierto y error.

## Colors

- `background` / `surface` / `surfaceRaised`: shell, tarjetas y docks. La elevación se hace por luminosidad y borde, no por sombras pesadas.
- `felt` / `feltDeep` / `rail`: fieltro de la mesa y riel de madera. El fieltro se deriva con `color-mix` para admitir el tweak `feltColor`.
- `paper` / `paperRaised` / `ink` / `inkMuted`: cuaderno del coach y tarjetas de lección. El texto sobre papel siempre es tinta oscura.
- `accent`: CTA primaria, slider, foco y jugada activa. Se expone como tweak `accentColor`.
- `success`, `danger`, `warning`: veredictos (acierto, error, ajuste) y estados de stack. No se usan como único indicador: siempre llevan texto o ícono.

## Typography

- Display y títulos: **Fraunces** (serif editorial, cálida). Se usa en títulos de pantalla, titulares del coach y métricas grandes.
- UI y cuerpo: **DM Sans**. Etiquetas en mayúsculas con tracking positivo; nunca tracking negativo en texto pequeño.
- Números de fichas y cartas: DM Sans con `font-variant-numeric: tabular-nums`.
- Fallbacks: Georgia para serif, system-ui para sans.
- **Fuentes locales (self-hosted, sin CDN):** Fraunces y DM Sans se sirven como archivos WOFF2 propios desde `public/fonts/` — `fraunces-500.woff2`, `fraunces-600.woff2`, `fraunces-700.woff2`, `dmsans-400.woff2`, `dmsans-500.woff2`, `dmsans-600.woff2`, `dmsans-700.woff2` (subset latin) — declarados con `@font-face` propio y `font-display: swap`. La app **no** hace ninguna petición a Google Fonts ni a ningún CDN en tiempo de ejecución: cero requests externos, y las fuentes quedan disponibles offline. Licencias en `public/fonts/OFL-Fraunces.txt` y `public/fonts/OFL-DMSans.txt` (SIL Open Font License 1.1).

## Layout

- Desktop (> 960px): sidebar fijo de 248px + contenido fluido. Mesa a la izquierda y cuaderno del coach de 360px a la derecha en Jugar.
- Tablet/móvil (<= 960px): navegación inferior fija de cuatro destinos, con `padding-bottom` suficiente para no tapar contenido. La mesa pasa a formato más cuadrado y el coach se apila debajo.
- La barra de acciones vive debajo de la mesa, nunca flotando sobre las cartas. Los botones táctiles miden al menos 44px.
- Densidad: `--density` escala paddings y gaps principales; el tweak `density` va de 0.9 a 1.12.

## Elevation & Depth

- Sin glassmorphism. Superficies opacas con bordes de 1px (`border`) y sombras suaves solo en la mesa y el dock de acciones.
- La mesa tiene riel de madera con brillo interior y fieltro con textura sutil de puntos; las cartas proyectan una sombra corta y legible.
- El foco de teclado es un anillo ámbar de 2px con offset de 2px; los encabezados enfocados programáticamente no muestran anillo.

## Shapes

- Tarjetas de UI: 20px. Controles: 12px. Pills y chips: 999px. Naipes: 9px.
- La mesa es una elipse suavizada por `border-radius: 46% / 42%`, con el riel como borde grueso.
- Los sellos de veredicto del coach son rectángulos ligeramente rotados (-2deg) con borde de 1.5px, imitando un sello de goma.

## Components

- **Mesa (`PokerTable`)**: cuatro asientos (Tú abajo, Nora izquierda, Viktor arriba, Máximo derecha), botón de dealer, ciegas, apuestas actuales, bote, cartas comunitarias y estado de la calle. El asiento activo lleva anillo ámbar; los retirados bajan opacidad; los ganadores llevan marca "Ganó".
- **Naipe (`PlayingCard`)**: crema con esquinas de rango y palo; rojo para corazones/diamantes, tinta para picas/tréboles. Dorso con marca K para cartas ocultas. Tamaños sm/md/board/lg.
- **Cuaderno del coach (`CoachCard`)**: papel marfil. Muestra recomendación (o pregunta si el modo "Después" está activo), barra de equidad vs precio del bote, porqué y descargo de responsabilidad. Debajo, el bloque "Última jugada" con sello Acierto/Error/Ajuste. En modo "Después" oculta la recomendación hasta que el jugador actúa.
- **Dock de acciones (`ActionDock`)**: contexto de la decisión, slider de subida con atajos, botones Retirarse / Pasar o Igualar / Subir o Apostar. En turno NPC muestra estado de espera; al cerrar la mano muestra el resultado y dos CTA: **Siguiente mano** y **Revisar esta mano** — no hay ningún botón de recarga manual en el dock. La recarga de fichas es automática: al iniciar la mano siguiente, todo jugador (incluido el héroe) que quede con stack por debajo de la ciega grande vuelve a 1000 fichas de práctica (`App.jsx` L3080–3092: `p.stack < BB ? START_STACK : p.stack`, con `BB = 20` y `START_STACK = 1000`), sin costo ni acción del jugador. El resultado en mesa lo avisa en texto: «Tu stack quedó por debajo de la ciega grande: la próxima mano arranca con 1.000 fichas de práctica».
- **Revisión**: detalle de mano con timeline de decisiones (calle, jugada tomada, recomendación, veredicto y explicación) e historial seleccionable.
- **Progreso**: KPIs de sesión, mapa de fugas con lección sugerida, balance por mano y ruta de aprendizaje.
- **Aprender**: selector de **3 pestañas: Lecciones | Curso inicial | Curso de matemáticas** (`src/ui/kicker/LearnScreen.tsx:148,157,166`). En *Lecciones*, la lista de las 17 en el orden pedagógico fijado por `LESSON_ORDER` (`src/game/lessons.ts`, asentado como contrato en `tests/game/lessons.test.ts`: preflop primero, el método de contar cartas antes de «El precio del bote» y «Faroles», cada lección solo usa conceptos ya presentados) + lector con idea clave, ejemplo de mesa, mini reto de una pregunta y CTA para ir a practicar. En *Curso inicial*, el capítulo 1 completo con **8 lecciones escritas `c01l01..c01l08`** (1.1–1.8, `src/content/course/introCourse.ts`, vista `IntroCourseView.tsx`): idea clave, secciones de desarrollo, error típico y **ejercicios plegables** con respuesta desarrollada que arrancan cerrados al cambiar de lección, más un **examen de 9 preguntas** en la lección 1.8 «Repaso y examen del capítulo», y el **capítulo 2 completo** —2.1 «El asiento que manda: el botón» (`c02l01`), 2.2 «Quién habla primero: el orden de apuestas» (`c02l02`), 2.3 «Las cinco decisiones de una ronda» (`c02l03`), 2.4 «Ciegas que rotan y sus opciones» (`c02l04`), 2.5 «Seis o nueve asientos: las posiciones» (`c02l05`), 2.6 «Por qué importa la posición» (`c02l06`), 2.7 «Una mano completa desde el botón» (`c02l07`) y 2.8 «Repaso y examen del capítulo» (`c02l08`)—, más el **capítulo 3 en curso** —3.1 «La mano inicial y su primera decisión» (`c03l01`) escrita, 3.2 a 3.8 planificadas—, navegado con **chips de capítulo** sobre la lista y con «Siguiente/Lección anterior» que cruzan de capítulo—; material de lectura con jerga cero y con **marcado de leídas** propio (contador por capítulo «N de M leídas» persistido en `lesson_progress`, sin XP). En *Curso de matemáticas*, 8 módulos (`src/content/course/mathCourse.ts`, vista `MathCourseView.tsx`) con la regla clave, teoría breve y **ejercicios plegables** cuyo desarrollo se revela al tocar, más el puente a la lección relacionada; material de lectura con jerga cero (los mismos regex que las lecciones, barre el e2e de modo 0 también con el desarrollo abierto) y con **marcado de leídas** propio —contador «N de M leídas», check + «Leída» por pestaña y retomada en el primer módulo no leído, persistido en `lesson_progress` con el mismo toggle del Curso inicial (`handleToggleRead`), sin XP—. La grilla de lecciones se oculta con `hidden` sin desmontarse para conservar lección activa y scroll al volver.

## Do's and Don'ts

- Do: mantener el coach en papel como único bloque claro grande; el resto permanece oscuro.
- Do: etiquetar los datos de ejemplo como "Sesión de ejemplo" y ofrecer Reiniciar sesión.
- Do: anunciar cambios de turno y veredictos en una región `aria-live` y administrar el foco al desaparecer controles.
- Don't: usar rojo/verde como único código de estado, ni copiar logos, telas o nombres propietarios de salas reales.
- Don't: inventar que el consejo es un solver GTO; la UI declara que la equidad es una estimación Monte Carlo contra rangos aleatorios.
- Don't: mostrar dinero real, pagos, cuentas ni funciones de red.
