// Vocabulario de sellos de procedencia: los literales exactos viven en `src/content/copy/ui.es.ts`
// y acá solo se mapean por `SourceType` (no se reescriben).

import { UI_COPY } from '../content/copy/ui.es';
import type { SourceType } from '../engine/types';

export const SEAL_LABELS: Record<SourceType, string> = {
  regla: UI_COPY.seals.regla,
  regla_probabilidad: UI_COPY.seals.regla_probabilidad,
  ajuste_supuesto: UI_COPY.seals.ajuste_supuesto,
};

export const SEAL_LEGENDS: Record<SourceType, string> = {
  regla: UI_COPY.sealLegend.regla,
  regla_probabilidad: UI_COPY.sealLegend.regla_probabilidad,
  ajuste_supuesto: UI_COPY.sealLegend.ajuste_supuesto,
};

export function sealLabel(source: SourceType): string {
  return SEAL_LABELS[source];
}

export function sealLegend(source: SourceType): string {
  return SEAL_LEGENDS[source];
}

/** Sello del consejo de mesa: regla de umbral sobre equidad estimada. */
export const TABLE_ADVICE_SEAL: SourceType = 'regla_probabilidad';
/** Sello del supuesto declarado cuando el consejo asume rango aleatorio. */
export const ASSUMPTION_SEAL: SourceType = 'ajuste_supuesto';
