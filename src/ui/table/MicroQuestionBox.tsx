// T6 (ani-frontend) — Micro-pregunta de un toque: 3 opciones + «Omitir».
// Al primer toque el estado queda fijado: muestra la nota (`correctNote`/`wrongNote`, ya redactadas
// por T5 sin revelar la acción óptima) y deshabilita SOLO las opciones de la micro-pregunta.
// Nunca habilita ni bloquea los botones de la mano.

import { MICRO_QUESTION_COPY } from '../../content/copy/microQuestions.es';
import { UI_COPY } from '../../content/copy/ui.es';
import type { MicroQuestionRef } from '../../domain/types';
import { TESTID, microQuestionOptionTestId } from '../dataTestIds';

export type MicroQuestionResult = 'correct' | 'wrong' | 'skipped' | 'none';

export interface MicroQuestionBoxProps {
  microQuestion: MicroQuestionRef;
  /** Opción elegida (`optionId`), `'skipped'` si se omitió, o `null` si sigue abierta. */
  picked: string | null;
  onPick: (optionId: string) => void;
  onSkip: () => void;
}

export function MicroQuestionBox({ microQuestion, picked, onPick, onSkip }: MicroQuestionBoxProps) {
  const copy = MICRO_QUESTION_COPY[microQuestion.microQuestionId];
  if (!copy) return null;

  const locked = picked !== null;
  const wasCorrect = picked === microQuestion.expectedOptionId;
  const note = wasCorrect ? copy.correctNote : copy.wrongNote;

  return (
    <section
      className="micro-question"
      data-testid={TESTID.microQuestion}
      data-locked={locked ? 'true' : 'false'}
      aria-labelledby="micro-question-title"
    >
      <h3 id="micro-question-title" className="micro-question__title">
        {UI_COPY.microQuestionTitle}
      </h3>
      <p className="micro-question__hint">{UI_COPY.microQuestionHint}</p>
      <p className="micro-question__question">{copy.question}</p>
      <div className="micro-question__options" role="group" aria-label={copy.question}>
        {Object.entries(copy.options).map(([optionId, label]) => {
          const isPicked = picked === optionId;
          const isExpected = optionId === microQuestion.expectedOptionId;
          const state = !locked ? 'open' : isExpected ? 'correct' : isPicked ? 'wrong' : 'idle';
          return (
            <button
              key={optionId}
              type="button"
              className={`micro-option micro-option--${state}`}
              data-testid={microQuestionOptionTestId(optionId)}
              data-option-id={optionId}
              data-state={state}
              aria-pressed={isPicked}
              disabled={locked}
              onClick={() => onPick(optionId)}
            >
              {label}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="micro-question__skip"
        data-testid={TESTID.microQuestionSkip}
        disabled={locked}
        onClick={onSkip}
      >
        {UI_COPY.actions.skip}
      </button>
      {locked && (
        <p className="micro-question__note" role="status" data-note={wasCorrect ? 'correct' : 'wrong'}>
          {note}
        </p>
      )}
    </section>
  );
}
