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
- **Aprender:** 17 lecciones cortas en orden pedagógico (`LESSON_ORDER`) con ejemplo en mesa y mini-reto, más un curso de matemáticas de 8 módulos con ejercicios y respuestas desarrolladas (`src/content/course/mathCourse.ts`).

## Licencias

Dependencias y avisos de terceros: `DEPENDENCIES.md` y `THIRD_PARTY_NOTICES.txt`.
