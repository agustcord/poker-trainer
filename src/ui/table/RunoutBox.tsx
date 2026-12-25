// T6 (ani-frontend) — Desenlace simulado («Ver cómo terminó»).
// Se monta SOLO cuando `showRunout === true` (en `FeedbackPanel`): antes de eso no existe ningún
// nodo `runout-result` en el documento. `simulateRunout` es pura y determinista por
// `spot.id + chosenButton`; su resultado jamás entra a `grade`, XP, habilidad ni SRS.

import { useMemo } from 'react';
import { simulateRunout, type RunoutOutcome } from '../../engine/runout';
import { UI_COPY } from '../../content/copy/ui.es';
import type { ButtonId, Spot } from '../../domain/types';
import { TESTID } from '../dataTestIds';
import { PlayingCard } from '../components/PlayingCard';

const OUTCOME_TEXT: Record<RunoutOutcome, string> = {
  win: 'Ganabas el bote en este runout',
  tie: 'Empatabas el bote',
  lose: 'Perdías el bote en este runout',
};

export interface RunoutBoxProps {
  spot: Spot;
  chosenButton: ButtonId;
}

export function RunoutBox({ spot, chosenButton }: RunoutBoxProps) {
  const result = useMemo(() => simulateRunout(spot, chosenButton), [spot, chosenButton]);

  return (
    <section className="runout" aria-label="Desenlace simulado">
      <div className="runout__result" data-testid={TESTID.runoutResult}>
        <h3 className="runout__title">Desenlace simulado</h3>
        <p className="runout__label">Mano rival revelada</p>
        <div className="card-row" data-testid="runout-villain-hand">
          {result.villainHand.map((card) => (
            <PlayingCard key={card} card={card} />
          ))}
        </div>
        <p className="runout__label">Board final</p>
        <div className="card-row" data-testid="runout-final-board">
          {result.finalBoard.map((card) => (
            <PlayingCard key={card} card={card} />
          ))}
        </div>
        <p className="runout__outcome" data-outcome={result.outcome}>
          {OUTCOME_TEXT[result.outcome]}
        </p>
      </div>
      <p className="runout__disclaimer" data-testid={TESTID.runoutDisclaimer}>
        {UI_COPY.runoutDisclaimer}
      </p>
    </section>
  );
}
