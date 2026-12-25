// T6 (ani-frontend) — Panel de corrección/refuerzo que aparece tras elegir acción y ANTES de
// cualquier desenlace. Orden DOM: encabezado → sello → mejor opción → motivo → métricas (máx. 2
// números) → consecuencia → acciones → (opcional) desenlace simulado plegable.
//
// - Feedback positivo con motivo también al acertar (`optimal`/`acceptable`).
// - `coverage === 'fuera_de_arbol'`: sólo aviso honesto, 0 métricas y botón «Reintentar decisión».
// - Perfil activo: combina `buttonOutcomes` con `profiles[perfil].buttonOverrides`; si el override
//   cambia el `grade`, el sello pasa a `ajuste_supuesto` y las métricas usan la equity del ajuste.
// - Anti-*resulting*: el `grade` mostrado no depende del runout; el desenlace se monta recién al
//   pulsar «Ver cómo terminó» y el botón queda deshabilitado tras el primer click.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CONSECUENCIA_COPY, MOTIVO_COPY } from '../../content/copy/rules.es';
import { UI_COPY } from '../../content/copy/ui.es';
import type {
  ButtonId,
  ButtonOutcome,
  Grade,
  MetricKey,
  ProfileAdjustment,
  ProfileId,
  SourceType,
  Spot,
} from '../../domain/types';
import { TESTID, metricTestId } from '../dataTestIds';
import { formatBB, formatPct, interpolateForSpot } from '../format';
import { SealBadge } from '../components/SealBadge';
import { RunoutBox } from './RunoutBox';

export interface FeedbackPanelProps {
  spot: Spot;
  activeProfile: ProfileId;
  chosenButton: ButtonId;
  /** default true: muestra el botón «Marcar para revisar». */
  allowReviewButton?: boolean;
  onNext: () => void;
  onMarkReview: (spotId: string) => void;
  /** Sólo se usa en `fuera_de_arbol`: limpia el commit local y rehabilita los botones de la mano. */
  onRetry?: () => void;
}

function adjustmentFor(spot: Spot, profile: ProfileId): ProfileAdjustment | undefined {
  if (profile === 'base') return undefined;
  return spot.profiles[profile];
}

/** Outcome efectivo del botón: base + override del perfil activo (si existe). */
function effectiveOutcome(spot: Spot, profile: ProfileId, base: ButtonOutcome): ButtonOutcome {
  const adjustment = adjustmentFor(spot, profile);
  const override = adjustment?.buttonOverrides?.[base.button];
  return override ? { ...base, ...override } : base;
}

function amountFromSublabel(sublabel: string, amountBB?: number): string {
  const match = /([0-9]+(?:[.,][0-9]+)?\s*bb)/.exec(sublabel);
  if (match) return match[1];
  if (amountBB !== undefined) return `${formatBB(amountBB)} bb`;
  return sublabel;
}

/** Nombre legible de la acción usando el sublabel/monto declarado en el nodo (no inventa tamaños). */
function bestActionLabel(spot: Spot, outcome: ButtonOutcome): string {
  switch (outcome.button) {
    case 'fold':
      return UI_COPY.buttons.fold;
    case 'call':
      return spot.callAmountBB === 0 ? UI_COPY.buttons.pass : UI_COPY.buttons.call;
    case 'bet33':
      return `Apuesta 33% (${amountFromSublabel(outcome.sublabel, outcome.pokerAmountBB)})`;
    case 'bet75':
      return `Apuesta 75% (${amountFromSublabel(outcome.sublabel, outcome.pokerAmountBB)})`;
    case 'raise':
      return `Subir a ${amountFromSublabel(outcome.sublabel, outcome.pokerAmountBB)}`;
  }
}

function profileCopySuffix(profile: ProfileId): 'cs' | 'nit' | null {
  if (profile === 'calling_station') return 'cs';
  if (profile === 'nit') return 'nit';
  return null;
}

export function FeedbackPanel({
  spot,
  activeProfile,
  chosenButton,
  allowReviewButton = true,
  onNext,
  onMarkReview,
  onRetry,
}: FeedbackPanelProps) {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const markedRef = useRef(false);
  const [marked, setMarked] = useState(false);
  const [showRunout, setShowRunout] = useState(false);

  useEffect(() => {
    headingRef.current?.focus();
  }, [spot.id, chosenButton]);

  const baseOutcome = useMemo(
    () => spot.buttonOutcomes.find((o) => o.button === chosenButton),
    [spot, chosenButton],
  );

  if (!baseOutcome) return null;

  const adjustment = adjustmentFor(spot, activeProfile);
  const override = adjustment?.buttonOverrides?.[chosenButton];
  const outcome = effectiveOutcome(spot, activeProfile, baseOutcome);
  const gradeChanged = override?.grade !== undefined && override.grade !== baseOutcome.grade;
  const isOffTree = outcome.coverage === 'fuera_de_arbol';
  const grade: Grade = outcome.grade ?? 'suboptimal';
  const gradeAttr = isOffTree ? 'off_tree' : grade;
  const seal: SourceType = gradeChanged && adjustment ? adjustment.sourceType : spot.sourceType;

  const equityValue = adjustment ? adjustment.equity : spot.equity;
  const metricKeys: MetricKey[] = isOffTree ? [] : spot.metricsPriority.slice(0, 2);
  const metricDisplay: Record<MetricKey, string> = {
    equity: formatPct(equityValue),
    potOdds: formatPct(spot.potOddsRequired),
    spr: formatBB(spot.spr),
  };

  const suffix = gradeChanged ? profileCopySuffix(activeProfile) : null;
  const motivoTemplate =
    (suffix ? MOTIVO_COPY[`motivo_profile_${suffix}`] : undefined) ?? MOTIVO_COPY[spot.motivoCopyId] ?? '';
  const consecuenciaTemplate =
    (suffix ? CONSECUENCIA_COPY[`consecuencia_profile_${suffix}`] : undefined) ??
    CONSECUENCIA_COPY[spot.consecuenciaCopyId] ??
    '';
  const motivoText = motivoTemplate ? interpolateForSpot(motivoTemplate, spot, equityValue) : '';
  const consecuenciaText = consecuenciaTemplate
    ? interpolateForSpot(consecuenciaTemplate, spot, equityValue)
    : '';

  const effectiveOutcomes = spot.buttonOutcomes.map((o) => effectiveOutcome(spot, activeProfile, o));
  const inTree = effectiveOutcomes.filter((o) => o.enabled && o.coverage === 'en_arbol');
  const optimal = inTree.filter((o) => o.grade === 'optimal');
  const acceptableBest = inTree.filter((o) => o.grade === 'acceptable' && o.isBest);
  const acceptable = inTree.filter((o) => o.grade === 'acceptable');
  const bestList = optimal.length > 0 ? optimal : acceptableBest.length > 0 ? acceptableBest : acceptable;
  const bestLabel =
    optimal.length > 0 ? UI_COPY.feedbackLabels.bestAction : UI_COPY.feedbackLabels.acceptableZone;
  const bestActionText = bestList.map((o) => bestActionLabel(spot, o)).join(' / ');

  const heading = isOffTree ? UI_COPY.feedbackHeadings.offTree : UI_COPY.feedbackHeadings[grade];

  function handleMarkReview() {
    if (markedRef.current) return;
    markedRef.current = true;
    setMarked(true);
    onMarkReview(spot.id);
  }

  function handleRevealRunout() {
    if (showRunout) return;
    setShowRunout(true);
  }

  function handleRetry() {
    onRetry?.();
  }

  return (
    <section
      className="feedback-panel"
      data-testid={TESTID.feedbackPanel}
      data-grade={gradeAttr}
      data-button={chosenButton}
      data-profile={activeProfile}
      aria-labelledby={headingId}
    >
      <h2
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
        className="feedback-heading"
        data-testid="feedback-heading"
      >
        {heading}
      </h2>

      <div className="feedback-seal-row">
        <SealBadge sourceType={seal} />
      </div>

      {!isOffTree && (
        <div className="feedback-block">
          <h3 className="feedback-label">{bestLabel}</h3>
          <p className="feedback-best-action" data-testid={TESTID.feedbackBestAction}>
            {bestActionText}
          </p>
        </div>
      )}

      {!isOffTree && (
        <div className="feedback-block">
          <h3 className="feedback-label">{UI_COPY.feedbackLabels.motivo}</h3>
          <p className="feedback-text" data-testid={TESTID.feedbackMotivo}>
            {motivoText}
          </p>
        </div>
      )}

      <div className="feedback-block">
        <h3 className="feedback-label">{UI_COPY.feedbackLabels.metrics}</h3>
        <div className="feedback-metrics" data-testid={TESTID.feedbackMetrics}>
          {metricKeys.map((key) => (
            <div key={key} className="metric-badge" data-testid={metricTestId(key)}>
              <span className="metric-badge__label">{UI_COPY.metricLabels[key]}</span>
              <span className="metric-badge__value">{metricDisplay[key]}</span>
            </div>
          ))}
        </div>
      </div>

      {!isOffTree && (
        <div className="feedback-block">
          <h3 className="feedback-label">{UI_COPY.feedbackLabels.consecuencia}</h3>
          <p className="feedback-text" data-testid={TESTID.feedbackConsecuencia}>
            {consecuenciaText}
          </p>
        </div>
      )}

      {isOffTree && (
        <div className="off-tree-panel" data-testid={TESTID.offTreePanel}>
          <p className="off-tree-panel__body">{UI_COPY.offTreeBody}</p>
          <button type="button" className="action-button action-button--secondary" onClick={handleRetry}>
            {UI_COPY.actions.retryDecision}
          </button>
        </div>
      )}

      <div className="feedback-actions">
        {allowReviewButton && (
          <button
            type="button"
            className="action-button action-button--ghost"
            data-testid={TESTID.btnMarkReview}
            disabled={marked}
            onClick={handleMarkReview}
          >
            {marked ? UI_COPY.actions.markedReview : UI_COPY.actions.markReview}
          </button>
        )}
        {!isOffTree && (
          <button
            type="button"
            className="action-button action-button--secondary"
            data-testid={TESTID.btnRevealRunout}
            disabled={showRunout}
            onClick={handleRevealRunout}
          >
            {UI_COPY.runoutButtonLabel}
          </button>
        )}
        <button
          type="button"
          className="action-button action-button--primary"
          data-testid={TESTID.btnNextSpot}
          onClick={onNext}
        >
          {UI_COPY.actions.next}
        </button>
      </div>

      {showRunout && !isOffTree && <RunoutBox spot={spot} chosenButton={chosenButton} />}
    </section>
  );
}
