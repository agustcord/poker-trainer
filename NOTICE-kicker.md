# NOTICE — Kicker Poker Coach

Aviso de procedencia del artefacto **Kicker**, incorporado a este repositorio como base de la
superficie de juego y de la experiencia de la app.

## Origen

- **Artefacto de origen:** proyecto `tutor_poker` (prototipo «Kicker»), fuera de este repositorio.
- **Autoría:** generado por otro agente para el Capitán con OpenCodeDesign. El artefacto original
  no incluía archivo de licencia ni repositorio Git.
- **Adopción:** se adopta **con autorización explícita del Capitán**, quien lo señaló como la base
  preferida para terminar el proyecto y aprobó el plan de adopción.

## Integridad del original adoptado

SHA-256 de los archivos del artefacto de origen en el momento de la adopción (snapshot de
referencia conservado fuera de este repositorio):

| Archivo de origen | Tamaño | SHA-256 |
|---|---|---|
| `App.jsx` | 170.530 B | `cd4b952640c08d15be2f6b769cd31a488921e226c6be21bd02f16a736250a6e8` |
| `DESIGN.md` | 7.092 B | `0f02645ec8aec16b58fc21b3f122795e12412151c42cf789636da284c755e99b` |

El original no se modifica: se conserva intacto como referencia de comparación.

## Qué se adoptó

- **Experiencia y superficie de juego:** las cuatro pantallas de Kicker —**Jugar · Revisar ·
  Progreso · Aprender**—, la mesa de 4 asientos con calles y stacks que arrastran, el dock de
  acciones y el coach en vivo.
- **Coach de mesa:** lógica de consejo y evaluación de decisiones por umbrales de equidad contra el
  precio del bote, con veredicto por decisión (acierto / ajuste / error) y las cuatro fugas de
  sesión (Pot odds, Valor perdido, Fold de más, Farol sin plan).
- **Personajes:** los tres jugadores heurísticos locales (Nora, Viktor, Máximo) con sus estilos.
- **Lecciones:** las cinco lecciones de Kicker con su quiz.
- **Estética:** paleta, tipografías y tokens visuales, documentados en `DESIGN.md`.

## Qué se reemplazó por motor propio

El artefacto de origen traía un motor de juego duplicado e independiente. En este repositorio ese
motor **no** se adopta; se sustituye por el motor determinista propio:

| En el origen | En este repositorio |
|---|---|
| Evaluador de manos propio | Evaluador del motor de este repositorio (`poker-extval`) |
| Equidad estimada con `Math.random` | Equidad estimada por Monte Carlo **sembrada** y determinista |
| Mazo barajado con `Math.random` | Mazo barajado con generador sembrado; streams separados para mazo, bots y equidad |
| Decisiones de bots con azar no reproducible | Decisiones deterministas derivadas de la semilla de la mano |

Consecuencia: el azar que percibe el jugador se conserva, pero una misma sesión y un mismo número
de mano reproducen la misma mano (auditable y testeable).

## Tipografías de terceros

Se incorporan localmente como WOFF2 (subset latin), sin peticiones a CDN en tiempo de ejecución:

- **Fraunces** — pesos 500, 600, 700 — **SIL Open Font License 1.1** — texto en
  `public/fonts/OFL-Fraunces.txt`
- **DM Sans** — pesos 400, 500, 600, 700 — **SIL Open Font License 1.1** — texto en
  `public/fonts/OFL-DMSans.txt`

## Honestidad de la app (descargos que se conservan)

El coach no es un solver ni pretende equilibrio GTO: enseña reglas de umbral sobre una equidad
estimada por Monte Carlo contra rangos aleatorios, con margen declarado. Los bots son heurísticos
locales; no son jugadores reales.
