// @vitest-environment jsdom
// Puente de descubrimiento para `npm test` (necesidad real de configuración heredada).
//
// Los tests de integración de T7 viven en `src/ui/screens/__tests__/` (contrato del plan maestro
// §T7). El `vitest.config.ts` de T1 limita `include` a `tests/**/*.test.{ts,tsx}`, así que este
// archivo —que NO edita la config ajena— importa esos tests para que la suite de `npm test` los
// ejecute de verdad (mismo patrón que el puente de T6 en `tests/ui/table-components.test.ts`).
// Cuando T1/T8 amplíe `include` a `src/**/__tests__/*.test.{ts,tsx}`, este puente debe eliminarse
// para no ejecutar los mismos tests dos veces.

import '../../src/ui/screens/__tests__/navigation.test';
import '../../src/ui/screens/__tests__/session-controller.test';
import '../../src/ui/screens/__tests__/app-flow.test';
