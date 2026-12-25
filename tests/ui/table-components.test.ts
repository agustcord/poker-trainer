// @vitest-environment jsdom
// Puente de descubrimiento para `npm test`.
//
// Los tests de componentes de T6 viven en `src/ui/table/__tests__/` (contrato del plan maestro §T6).
// El `vitest.config.ts` creado en T1 limita `include` a `tests/**/*.test.{ts,tsx}`, así que este
// archivo —que NO edita la config ajena— importa esos tests para que la suite de `npm test` los
// ejecute de verdad. Cuando T1 amplíe `include` a `src/**/__tests__/*.test.{ts,tsx}`, este puente
// debe eliminarse para no ejecutar los mismos tests dos veces.
// Reportado como bug de T1 en el cierre de T6 (no se toca `vitest.config.ts` por frontera de rol).

import '../../src/ui/table/__tests__/table-exercise.test';
import '../../src/ui/table/__tests__/feedback-panel.test';
