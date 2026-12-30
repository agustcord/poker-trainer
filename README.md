# Entrenador de Póker

Aplicación web en español para practicar decisiones de póker: lecciones guiadas,
mesas interactivas, repaso espaciado y seguimiento del progreso.

## Cómo ejecutarlo

```bash
npm install
npm run dev
npm run verify
```

`npm run verify` ejecuta tipado, lint, contenido, tests, build, recursos offline y e2e.

## Alcance

- **Local-first:** el progreso se guarda en el navegador; no requiere backend ni cuenta.
- **PWA instalable:** puede instalarse y funcionar sin conexión.
- **Aprender:** 3 pestañas (*Lecciones*, *Curso inicial* y *Curso de matemáticas*): 17 lecciones cortas en orden pedagógico (`LESSON_ORDER`) con ejemplo en mesa y mini-reto; el capítulo 1 del **Curso inicial** completo con 8 lecciones escritas `c01l01..c01l08` (1.1–1.8, `src/content/course/introCourse.ts`) y un examen de 9 preguntas en la lección 1.8, más el capítulo 2 completo —2.1 «El asiento que manda: el botón» (`c02l01`), 2.2 «Quién habla primero: el orden de apuestas» (`c02l02`), 2.3 «Las cinco decisiones de una ronda» (`c02l03`), 2.4 «Ciegas que rotan y sus opciones» (`c02l04`), 2.5 «Seis o nueve asientos: las posiciones» (`c02l05`), 2.6 «Por qué importa la posición» (`c02l06`), 2.7 «Una mano completa desde el botón» (`c02l07`) y 2.8 «Repaso y examen del capítulo» (`c02l08`), navegables con chips de capítulo—, más el capítulo 3 en curso —3.1 «La mano inicial y su primera decisión» (`c03l01`) escrita y 3.2 a 3.8 planificadas—; y un curso de matemáticas de 8 módulos con ejercicios y respuestas desarrolladas y marcado de leídas propio (contador, persistencia y retomada, `src/content/course/mathCourse.ts`).

## Licencias

Dependencias y avisos de terceros: `DEPENDENCIES.md` y `THIRD_PARTY_NOTICES.txt`.
