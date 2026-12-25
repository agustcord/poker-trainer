// T7 (ani-frontend) — Onboarding de 3 tarjetas (`UI_COPY.onboarding`): qué es la app, cómo leer la
// corrección y dónde viven los datos. Nunca es un obstáculo: «Saltar introducción» hace lo mismo
// que terminar (persiste `onboarded: true` + espejo localStorage y navega al Mapa).

import { useState } from 'react';
import { UI_COPY } from '../../content/copy/ui.es';
import { TESTID } from '../dataTestIds';

export interface OnboardingScreenProps {
  onFinish: () => void | Promise<void>;
}

const CARDS = UI_COPY.onboarding;
const LAST_INDEX = CARDS.length - 1;

export function OnboardingScreen({ onFinish }: OnboardingScreenProps) {
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const card = CARDS[index];
  const isLast = index === LAST_INDEX;

  async function finish() {
    if (busy) return;
    setBusy(true);
    try {
      await onFinish();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="screen onboarding-screen" data-testid={TESTID.onboardingScreen}>
      <header className="screen-header">
        <h1 className="screen-title">{UI_COPY.screenTitles.onboarding}</h1>
        <p className="onboarding-progress">
          {index + 1} / {CARDS.length}
        </p>
      </header>

      <article className="onboarding-card" aria-live="polite">
        <h2 className="onboarding-card__title">{card.title}</h2>
        <p className="onboarding-card__body">{card.body}</p>
      </article>

      <div className="onboarding-actions">
        <button
          type="button"
          className="screen-button screen-button--primary"
          data-testid={TESTID.onboardingFinish}
          disabled={busy}
          onClick={() => {
            if (isLast) void finish();
            else setIndex(index + 1);
          }}
        >
          {isLast ? UI_COPY.actions.onboardingFinish : 'Siguiente'}
        </button>
        <button
          type="button"
          className="screen-button"
          data-testid="onboarding-skip"
          disabled={busy}
          onClick={() => void finish()}
        >
          Saltar introducción
        </button>
      </div>
    </main>
  );
}
