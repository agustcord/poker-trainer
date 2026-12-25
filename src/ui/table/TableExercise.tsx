// T6 (ani-frontend) — Mesa de ejercicio vertical mobile-first (contrato `TableExerciseProps` de §3.3).
// - Cronómetro interno con `performance.now()` SOLO para `elapsedMs` (dato estadístico, sin presión).
// - 5 botones de mano siempre presentes en el orden `fold, call, bet33, bet75, raise`.
// - Al commitear: `onCommitDecision` se llama 1 sola vez (guard) y `FeedbackPanel` se monta
//   síncronamente en el mismo render, ANTES de cualquier desenlace.
// - `coverage === 'fuera_de_arbol'`: «Reintentar decisión» limpia el commit local sin emitir `onNext`.

import { useEffect, useRef, useState } from 'react';
import '../../styles/table.css';
import { TITLE_COPY } from '../../content/copy/rules.es';
import { UI_COPY } from '../../content/copy/ui.es';
import type { ButtonId, MicroQuestionRef, ProfileId, Spot } from '../../domain/types';
import { BUTTON_TESTID, TESTID } from '../dataTestIds';
import { formatBB } from '../format';
import { PlayingCard } from '../components/PlayingCard';
import { ProfileChip } from '../components/ProfileChip';
import { FeedbackPanel } from './FeedbackPanel';
import { MicroQuestionBox, type MicroQuestionResult } from './MicroQuestionBox';

export interface DecisionCommitPayload {
  button: ButtonId;
  elapsedMs: number;
  microQuestionResult: 'correct' | 'wrong' | 'skipped' | 'none';
}

export interface TableExerciseProps {
  spot: Spot;
  activeProfile: ProfileId;
  mode: 'lesson' | 'lesson_review' | 'srs' | 'drill';
  microQuestion?: MicroQuestionRef | null;
  allowReviewButton?: boolean;
  onCommitDecision: (payload: DecisionCommitPayload) => void;
  onNext: () => void;
  onToggleProfile?: (p: ProfileId) => void;
  onMarkReview: (spotId: string) => void;
  onExit?: () => void;
}

const BUTTON_ORDER: ButtonId[] = ['fold', 'call', 'bet33', 'bet75', 'raise'];

/** Rótulos de mesa que T5 todavía no expone como claves (microcopy neutro, provisional para T7). */
const TABLE_LABELS = {
  hero: 'Tú',
  villain: 'Rival',
  pot: 'Pozo',
  effectiveStack: 'Stack efectivo',
  heroCards: 'Tus cartas',
  board: 'Board',
  boardEmpty: 'Sin cartas en el board',
  history: 'Historial de la mano',
  villainRange: 'Rango rival',
  handActions: 'Acciones de la mano',
} as const;

export function TableExercise(props: TableExerciseProps) {
  const {
    spot,
    activeProfile,
    mode,
    microQuestion,
    allowReviewButton = true,
    onCommitDecision,
    onNext,
    onToggleProfile,
    onMarkReview,
  } = props;

  const startedAtRef = useRef<number>(performance.now());
  const committedRef = useRef(false);

  // La decisión y la micro-pregunta llevan el `spot.id` al que pertenecen: si el padre cambia de
  // spot, el estado viejo deja de aplicar en el mismo render (sin feedback obsoleto ni parpadeo).
  const [decision, setDecision] = useState<{ spotId: string; button: ButtonId } | null>(null);
  const [micro, setMicro] = useState<{ spotId: string; picked: string | null }>({
    spotId: spot.id,
    picked: null,
  });

  const committed = decision !== null && decision.spotId === spot.id;
  const chosenButton = decision !== null && decision.spotId === spot.id ? decision.button : null;
  const microPicked = micro.spotId === spot.id ? micro.picked : null;

  useEffect(() => {
    // Spot nuevo: se limpia la decisión/micro y arranca el cronómetro de `elapsedMs`.
    committedRef.current = false;
    setDecision(null);
    setMicro({ spotId: spot.id, picked: null });
    startedAtRef.current = performance.now();
  }, [spot.id]);

  useEffect(() => {
    // Perfil nuevo: si todavía no se commiteó, se limpia la micro-pregunta. Si ya se commiteó,
    // la decisión registrada se mantiene hasta «Siguiente decisión» (no se cambia un resultado).
    if (!committedRef.current) {
      setMicro({ spotId: spot.id, picked: null });
    }
    startedAtRef.current = performance.now();
  }, [activeProfile, spot.id]);

  const microQuestionResult: MicroQuestionResult = !microQuestion || microPicked === null
    ? 'none'
    : microPicked === 'skipped'
      ? 'skipped'
      : microPicked === microQuestion.expectedOptionId
        ? 'correct'
        : 'wrong';

  function handleButtonClick(button: ButtonId) {
    if (committedRef.current) return;
    const outcome = spot.buttonOutcomes.find((o) => o.button === button);
    if (!outcome || !outcome.enabled) return;
    const elapsedMs = Math.max(0, performance.now() - startedAtRef.current);
    committedRef.current = true;
    onCommitDecision({ button, elapsedMs, microQuestionResult });
    setDecision({ spotId: spot.id, button });
  }

  function handleMicroPick(optionId: string) {
    if (microPicked !== null) return;
    setMicro({ spotId: spot.id, picked: optionId });
  }

  function handleMicroSkip() {
    if (microPicked !== null) return;
    setMicro({ spotId: spot.id, picked: 'skipped' });
  }

  function handleRetry() {
    // Fuera de árbol: rehabilita los botones sin emitir `onNext` (permite elegir otra acción).
    committedRef.current = false;
    setDecision(null);
    startedAtRef.current = performance.now();
  }

  const primaryLabel = (button: ButtonId): string => {
    if (button === 'call') {
      return spot.callAmountBB === 0 ? UI_COPY.buttons.pass : UI_COPY.buttons.call;
    }
    return UI_COPY.buttons[button];
  };

  const orderedOutcomes = BUTTON_ORDER.map((button) =>
    spot.buttonOutcomes.find((o) => o.button === button),
  );
  const rangeLabel = TITLE_COPY[spot.villainRangeLabelCopyId] ?? spot.villainRange;

  return (
    <main
      className="table-exercise"
      data-testid={TESTID.tableScreen}
      data-spot-id={spot.id}
      data-concept-id={spot.conceptId}
      data-mode={mode}
      data-profile={activeProfile}
    >
      <header className="table-header">
        <p className="table-positions">
          <span className="table-positions__hero">
            {TABLE_LABELS.hero}: {spot.heroPosition}
          </span>
          <span className="table-positions__villain">
            {TABLE_LABELS.villain}: {spot.villainPosition}
          </span>
        </p>
        <div className="table-figures">
          <span className="pot-chip" aria-hidden="true" />
          <p className="table-figure table-figure--pot" data-testid={TESTID.potAmount}>
            {TABLE_LABELS.pot}: {formatBB(spot.potTotalAtDecisionBB)} bb
          </p>
          <p className="table-figure table-figure--stack" data-testid={TESTID.effectiveStack}>
            {TABLE_LABELS.effectiveStack}: {formatBB(spot.effectiveStackBB)} bb
          </p>
        </div>
      </header>

      <section className="table-hand" aria-label={TABLE_LABELS.heroCards}>
        <h2 className="table-section-title">{TABLE_LABELS.heroCards}</h2>
        <div className="card-row" data-testid={TESTID.heroCards}>
          {spot.heroHand.map((card) => (
            <PlayingCard key={card} card={card} />
          ))}
        </div>
      </section>

      <section className="table-board" aria-label={TABLE_LABELS.board}>
        <h2 className="table-section-title">{TABLE_LABELS.board}</h2>
        <div className="card-row" data-testid={TESTID.boardCards}>
          {spot.board.length === 0 ? (
            <span className="board-empty">{TABLE_LABELS.boardEmpty}</span>
          ) : (
            spot.board.map((card) => <PlayingCard key={card} card={card} />)
          )}
        </div>
      </section>

      <section className="table-history" aria-label={TABLE_LABELS.history}>
        <h2 className="table-section-title">{TABLE_LABELS.history}</h2>
        <ul className="history-list" data-testid={TESTID.scriptHistory}>
          {spot.scriptHistory.map((line, index) => (
            <li key={`${index}-${line}`} className="history-list__item">
              {line}
            </li>
          ))}
        </ul>
      </section>

      <p className="villain-range" title={spot.villainRange}>
        <span className="villain-range__label">{TABLE_LABELS.villainRange}:</span> {rangeLabel}
      </p>

      <ProfileChip
        activeProfile={activeProfile}
        allowedProfiles={spot.allowedProfiles}
        street={spot.street}
        onToggle={onToggleProfile}
      />

      {microQuestion && (!committed || microPicked !== null) && (
        <MicroQuestionBox
          microQuestion={microQuestion}
          picked={microPicked}
          onPick={handleMicroPick}
          onSkip={handleMicroSkip}
        />
      )}

      <div className="hand-buttons" role="group" aria-label={TABLE_LABELS.handActions}>
        {orderedOutcomes.map((outcome) => {
          if (!outcome) return null;
          const label = primaryLabel(outcome.button);
          const disabled = !outcome.enabled || committed;
          return (
            <button
              key={outcome.button}
              type="button"
              className={`hand-button hand-button--${outcome.button}`}
              data-testid={BUTTON_TESTID[outcome.button]}
              data-sub-label={outcome.sublabel}
              data-enabled={outcome.enabled ? 'true' : 'false'}
              aria-label={`${label}: ${outcome.sublabel}`}
              title={outcome.enabled ? undefined : outcome.disabledReason}
              disabled={disabled}
              onClick={() => handleButtonClick(outcome.button)}
            >
              <span className="hand-button__label">{label}</span>
              <span className="hand-button__sub">{outcome.sublabel}</span>
            </button>
          );
        })}
      </div>

      {committed && chosenButton !== null && (
        <FeedbackPanel
          spot={spot}
          activeProfile={activeProfile}
          chosenButton={chosenButton}
          allowReviewButton={allowReviewButton}
          onNext={onNext}
          onMarkReview={onMarkReview}
          onRetry={handleRetry}
        />
      )}
    </main>
  );
}
