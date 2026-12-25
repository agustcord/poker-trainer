// T6 (ani-frontend) — Sello honesto del criterio (`Regla`, `Regla + probabilidad`,
// `Ajuste direccional a un supuesto`) con leyenda en `title`. El literal «GTO» no existe en `SourceType`.

import { UI_COPY } from '../../content/copy/ui.es';
import type { SourceType } from '../../domain/types';
import { TESTID } from '../dataTestIds';

export interface SealBadgeProps {
  sourceType: SourceType;
}

export function SealBadge({ sourceType }: SealBadgeProps) {
  return (
    <span
      className={`seal-badge seal-badge--${sourceType}`}
      data-testid={TESTID.feedbackSeal}
      data-source-type={sourceType}
      title={UI_COPY.sealLegend[sourceType]}
    >
      <span className="seal-badge__dot" aria-hidden="true" />
      {UI_COPY.seals[sourceType]}
    </span>
  );
}
