# DEPENDENCIES.md — Versiones exactas y licencias (T1)

Generado leyendo `package-lock.json` (`packages["node_modules/<pkg>"]`) mediante `scripts/gen-deps-doc.mjs` y verificado con `npm ls --depth=0 --json` (exit 0). Todas las dependencias fueron instaladas con versiones fijas (`--save-exact`), sin `--force`.

Notas relevantes verificadas en vivo:
- `vite-plugin-pwa` quedó en la versión pin del plan: **0.21.1** (sus peerDependencies declaran `vite: ^3.1.0 || ^4.0.0 || ^5.0.0 || ^6.0.0`, por lo que resuelve limpio con `vite@6.0.7` sin conflictos de peer ni `--legacy-peer-deps`).
- `poker-rangeman@4.1.0` exige peer `poker-extval: ^6.1.0`; se instaló fijado `poker-extval@6.1.0` (MIT).
- `poker-rangeman` es ESM puro sin export default: exports reales usados `{ RangeManager, ready }` (también exporta `Range`, `Board`).
- Advertencia npm EBADENGINE observada (no bloquea instalación ni build/tests de T1): `ts-fsrs@6.0.1` declara `engines.node >= 24.0.0` mientras la PC tiene Node v22.23.4. T4 debe verificar imports de `ts-fsrs` en Vitest/Node; si fallara, aplica Circuit Breaker R6.
- Chromium de Playwright (`npx playwright install chromium`) descargó en el intento 1 (build v1148). Chrome del sistema también verificado en `C:\Program Files\Google\Chrome\Application\chrome.exe` como escape R4.

## Dependencias de runtime (dependencies)

| Paquete | Versión en package.json | Versión en package-lock.json | Licencia |
|---|---|---|---|
| `poker-bitvaljs` | `1.13.0` | `1.13.0` | MIT |
| `poker-extval` | `6.1.0` | `6.1.0` | MIT |
| `poker-rangeman` | `4.1.0` | `4.1.0` | MIT |
| `react` | `18.3.1` | `18.3.1` | MIT |
| `react-dom` | `18.3.1` | `18.3.1` | MIT |
| `ts-fsrs` | `6.0.1` | `6.0.1` | MIT |
| `zod` | `3.24.1` | `3.24.1` | MIT |

## DevDependencies (toolchain, tests, lint, build)

| Paquete | Versión en package.json | Versión en package-lock.json | Licencia |
|---|---|---|---|
| `@eslint/js` | `9.17.0` | `9.17.0` | MIT |
| `@playwright/test` | `1.49.1` | `1.49.1` | Apache-2.0 |
| `@testing-library/jest-dom` | `6.6.3` | `6.6.3` | MIT |
| `@testing-library/react` | `16.1.0` | `16.1.0` | MIT |
| `@testing-library/user-event` | `14.5.2` | `14.5.2` | MIT |
| `@types/node` | `22.20.8` | `22.20.8` | MIT |
| `@types/react` | `18.3.33` | `18.3.33` | MIT |
| `@types/react-dom` | `18.3.7` | `18.3.7` | MIT |
| `@vitejs/plugin-react` | `4.3.4` | `4.3.4` | MIT |
| `eslint` | `9.17.0` | `9.17.0` | MIT |
| `fake-indexeddb` | `6.0.0` | `6.0.0` | Apache-2.0 |
| `jsdom` | `25.0.1` | `25.0.1` | MIT |
| `tsx` | `4.19.2` | `4.19.2` | MIT |
| `typescript` | `5.6.3` | `5.6.3` | Apache-2.0 |
| `typescript-eslint` | `8.19.0` | `8.19.0` | MIT |
| `vite` | `6.0.7` | `6.0.7` | MIT |
| `vite-plugin-pwa` | `0.21.1` | `0.21.1` | MIT |
| `vitest` | `2.1.8` | `2.1.8` | MIT |

