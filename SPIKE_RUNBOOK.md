# SPIKE_RUNBOOK.md — Medición de `poker-rangeman` en Worker (Desktop y Android real)

Este runbook explica cómo medir el Spike de 30 spots en el Worker (`src/dev/spike.worker.ts`) y cómo interpretar los umbrales del Circuit Breaker (R2 del plan maestro). El Spike solo se monta cuando la URL contiene `?spike=1` (`SpikePanel` se carga con `React.lazy`; en la carga normal la app muestra «Poker Trainer — scaffold OK»).

## 1. Qué mide el Spike

El Worker importa exports reales de `poker-rangeman@4.1.0` (`RangeManager` y `ready()`) y ejecuta 30 spots secuenciales midiendo cada uno con `performance.now()`:

- **10 preflop Monte Carlo con `N = 10.000`** iteraciones (ej. mano vs `AA-TT, AKs, AKo` o rangos ponderados).
- **10 flop** contra rangos anchos con pesos (`22+, A2s+:0.5, ATo+:0.75, KQs, QJs`, etc.). En `poker-bitvaljs` la equity postflop por `equitySync` es exacta y corre en el hilo del Worker propio (sin workers anidados).
- **5 turn** exactos.
- **5 river** exactos.

Mientras el Worker calcula, la UI corre un bucle `requestAnimationFrame` que mide en el hilo principal `maxFrameGapMs` (hueco máximo entre frames consecutivos) y actualiza un contador animado y una barra CSS. Al terminar muestra `<pre data-testid="spike-result">` con JSON: `{ userAgent, count, meanMs, p95Ms, maxMs, maxFrameGapMs, offlineOk, perSpotMs, modeRecommendation, p95PostflopMs, preflopMcMeanMs, perSpotDetails }`.

## 2. Resultado desktop ya medido en T1 (evidencia en disco)

Corrido con `npm run spike:desktop` (Chromium headless de Playwright contra `vite preview` en `http://127.0.0.1:4173`):

- `p95PostflopMs` (guardado también como `desktopP95Ms` en `benchmarks/circuit-breaker.json`): **3,30 ms**.
- `p95Ms` global de los 30 spots: **34 ms**; `preflopMcMeanMs`: **19,31 ms**.
- `maxFrameGapMs`: **16,70 ms** (60 fps estables, sin jank).
- `desktopPass: true`, `workerModeApprovedDesktop: true`, `preflopMcRequiresPrecomputed: false`.
- Offline PWA verificado en vivo con contexto offline de Playwright (`status=200`, servido por el Service Worker `dist/sw.js`, precaché de 12 entradas generada por `vite-plugin-pwa` en modo `generateSW`).

Por decisión segura del plan (§7 R2), `src/config/runtimeMode.json` permanece con `"equityMode": "precomputed"`: la UI del entrenador usa siempre el snapshot precomputado y validado en build para los 408 spots. El Worker queda aprobado en desktop para uso opcional de recálculo en vivo.

## 3. `[User Actions]` — Medición en Chrome Android real (2 minutos, NO bloquea T2)

> Esta verificación la realiza el Capitán en su teléfono físico. **No bloquea T2** porque `equityMode` por defecto ya es `"precomputed"` y cubre el 100% de los 408 spots sin recalcular en vivo.

1. En Windows (PowerShell o CMD), desde cualquier carpeta, construir y servir la PWA en la red local:
   - Construir: `npm --prefix "C:\Users\Jonatan Agustín\WorkBuddy AI\2026-12-24-17-12-33\poker-trainer" run build`
   - Servir en LAN (puerto 4173): `npm --prefix "C:\Users\Jonatan Agustín\WorkBuddy AI\2026-12-24-17-12-33\poker-trainer" run preview -- --host`
2. Descubrir la IP IPv4 de Windows con `ipconfig`: tomar «Dirección IPv4» del adaptador Wi-Fi (ejemplo: `192.168.1.50`).
3. Conectar el teléfono Android al **mismo Wi-Fi** que la PC. Abrir Chrome Android y entrar a:
   `http://<IP-IPv4-Windows>:4173/?spike=1` (ejemplo: `http://192.168.1.50:4173/?spike=1`).
   - Si Windows Firewall pregunta por Node.js, marcar **redes privadas** y permitir. Si el navegador muestra aviso de HTTP no seguro en red local, es esperado en LAN doméstica (el Spike solo mide el Worker; el offline PWA completo por SW requiere `localhost` o HTTPS).
4. Tocar el botón grande **«Correr Spike (30 spots)»**.
   - **Verificación visual del Capitán:** mientras corre, el contador de frames sube y la barra verde se desplaza sin congelarse ni dar saltos largos.
   - Esperar ~5–15 segundos a que aparezca el bloque de texto JSON con `count: 30`.
5. Tocar **«Descargar JSON»** (en Chrome Android queda en Descargas como `spike-poker-rangeman.json`) o **«Copiar JSON»** y pegarlo directamente en el chat de Recepcionista junto con el mensaje «Spike Android listo».
6. Cerrar en Windows la ventana/servidor de preview con `Ctrl+C` cuando termines (no dejar el puerto abierto).

## 4. Qué hace Recepcionista con el JSON de Android (umbrales y Circuit Breaker)

- Recepcionista guarda el JSON en `R\benchmarks\spike-android.json` (micro-entrega a `ani-devops` antes de T8, o en continuación de T1).
- **Meta Android (§7 R2):**
  - p95 postflop `< 200 ms` (20 spots postflop).
  - `maxFrameGapMs < 100 ms` sin jank perceptible.
- **Si supera umbral tras ajuste de exploración en vivo** (bajar N máximo en vivo de 10.000 a 5.000 *solo* para exploración en vivo, nunca cambiando las métricas precomputadas ni sus N=10.000 de los spots):
  - `equityMode` permanece / se fija en `"precomputed"` en `src/config/runtimeMode.json`.
  - El Worker queda solo para benchmark o uso opcional, sin MC bloqueante en el hilo principal ni en el feedback del alumno.
  - Circuit Breaker cumplido sin cronjob humano y sin cambiar reglas de evaluación de `Spot`.

## 5. Reproducir desktop localmente por comando

- Script único (compila, levanta `vite preview` en `127.0.0.1:4173`, corre Chromium, prueba offline SW real con red desconectada, corre los 30 spots, cierra navegador y preview, y escribe `benchmarks/spike-desktop.json` y `benchmarks/circuit-breaker.json`):
  - `npx --prefix "C:\Users\Jonatan Agustín\WorkBuddy AI\2026-12-24-17-12-33\poker-trainer" tsx "C:\Users\Jonatan Agustín\WorkBuddy AI\2026-12-24-17-12-33\poker-trainer\scripts\run-spike-desktop.ts"`
- Fallback R4 si Chromium de Playwright fallara: añadir `--channel=chrome` al final (usa Chrome instalado en `C:\Program Files\Google\Chrome\Application\chrome.exe`).
