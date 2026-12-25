// T7 (ani-frontend) — Pantalla de Repaso SRS (`srs-review-screen` con `data-due-count`): muestra la
// próxima tarjeta vencida y permite practicarla. La práctica en sí la monta `App` como `children`
// (necesita el `TableExercise` con `mode="srs"` y el estado de la corrida), de modo que el nodo
// `srs-review-screen` y su `data-due-count` están siempre presentes en la ruta de repaso.
//
// Sin fecha límite artificial: si no hay tarjetas vencidas se muestra el estado vacío honesto de
// `UI_COPY.emptyStates.review`.

import type { ReactNode } from 'react';
import { TITLE_COPY } from '../../content/copy/rules.es';
import { UI_COPY } from '../../content/copy/ui.es';
import type { SrsRecord } from '../../domain/types';
import { TESTID } from '../dataTestIds';
import type { Route } from '../navigation';
import { CURRICULUM, type AppState } from '../sessionController';

export interface ReviewScreenProps {
  state: AppState;
  dueCount: number;
  nextCard: SrsRecord | null;
  dueCards: SrsRecord[];
  onStartCard: (card: SrsRecord) => void;
  onNavigate: (route: Route) => void;
  /** Práctica SRS en curso (la monta `App`); si está presente reemplaza la lista. */
  children?: ReactNode;
}

function conceptTitle(conceptId: string): string {
  const concept = CURRICULUM.concepts.find((item) => item.id === conceptId);
  if (!concept) return conceptId;
  return TITLE_COPY[concept.titleCopyId] ?? conceptId;
}

export function ReviewScreen({
  dueCount,
  nextCard,
  dueCards,
  onStartCard,
  onNavigate,
  children,
}: ReviewScreenProps) {
  return (
    <div
      className="review-screen"
      data-testid={TESTID.srsReviewScreen}
      data-due-count={dueCount}
    >
      {children ?? (
        <main className="screen review-screen__body">
          <header className="screen-header">
            <h1 className="screen-title">{UI_COPY.srsReviewTitle}</h1>
            <p className="review-screen__count">
              {dueCount === 0
                ? 'Sin repasos pendientes'
                : `${dueCount} ${dueCount === 1 ? 'tarjeta vencida' : 'tarjetas vencidas'}`}
            </p>
          </header>

          {nextCard === null ? (
            <section className="review-empty" data-testid="srs-empty">
              <p className="review-empty__text">{UI_COPY.emptyStates.review}</p>
              <button
                type="button"
                className="screen-button"
                onClick={() => onNavigate({ name: 'map' })}
              >
                {UI_COPY.nav.map}
              </button>
            </section>
          ) : (
            <>
              <section className="srs-card" aria-labelledby="srs-next-title">
                <h2 id="srs-next-title" className="block-title">
                  Próxima tarjeta
                </h2>
                <p className="srs-card__concept">{conceptTitle(nextCard.conceptId)}</p>
                <p className="srs-card__meta">
                  {nextCard.marked ? 'Marcada para revisar' : 'Vencida por repetición espaciada'} ·
                  repasada {nextCard.reviewCount} {nextCard.reviewCount === 1 ? 'vez' : 'veces'}
                </p>
                <button
                  type="button"
                  className="screen-button screen-button--primary"
                  data-testid="srs-start-button"
                  onClick={() => onStartCard(nextCard)}
                >
                  Practicar esta tarjeta
                </button>
              </section>

              {dueCards.length > 1 && (
                <section className="srs-queue" aria-labelledby="srs-queue-title">
                  <h2 id="srs-queue-title" className="block-title">
                    También te esperan
                  </h2>
                  <ul className="srs-queue__list">
                    {dueCards.slice(1).map((card) => (
                      <li key={card.conceptId} className="srs-queue__item">
                        {conceptTitle(card.conceptId)}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </main>
      )}
    </div>
  );
}
