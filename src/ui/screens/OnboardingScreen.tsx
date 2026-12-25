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

/** Ilustraciones inline (sin assets remotos): cartas+fichas, sello+píldoras, dispositivo+candado. */
const ONBOARDING_ARTS = [
  <svg key="cards" viewBox="0 0 240 160" fill="none" aria-hidden="true">
    <rect x="36" y="34" width="64" height="92" rx="12" fill="#FFFFFF" stroke="#C9BCA6" strokeWidth="3" transform="rotate(-10 68 80)" />
    <rect x="78" y="26" width="64" height="92" rx="12" fill="#FFFFFF" stroke="#C9BCA6" strokeWidth="3" transform="rotate(8 110 72)" />
    <text x="92" y="54" fill="#C62828" fontSize="22" fontWeight="800" transform="rotate(8 110 72)">A</text>
    <text x="96" y="84" fill="#C62828" fontSize="26" transform="rotate(8 110 72)">♥</text>
    <text x="50" y="62" fill="#1F2933" fontSize="22" fontWeight="800" transform="rotate(-10 68 80)">K</text>
    <text x="52" y="92" fill="#1F2933" fontSize="26" transform="rotate(-10 68 80)">♠</text>
    <ellipse cx="176" cy="118" rx="28" ry="11" fill="#FFB020" stroke="#D98A00" strokeWidth="3" />
    <ellipse cx="176" cy="110" rx="28" ry="11" fill="#FF6B6B" stroke="#B91C1C" strokeWidth="3" />
    <ellipse cx="176" cy="102" rx="28" ry="11" fill="#1D4ED8" stroke="#1E3A8A" strokeWidth="3" />
    <ellipse cx="176" cy="94" rx="28" ry="11" fill="#FFF8EE" stroke="#C9BCA6" strokeWidth="3" />
  </svg>,
  <svg key="seal" viewBox="0 0 240 160" fill="none" aria-hidden="true">
    <rect x="28" y="26" width="184" height="108" rx="20" fill="#FFFFFF" stroke="#C9BCA6" strokeWidth="3" />
    <circle cx="72" cy="64" r="24" fill="#58CC02" stroke="#46A302" strokeWidth="4" />
    <path d="M61 64l8 8 15-17" stroke="#1F2933" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="108" y="46" width="84" height="18" rx="9" fill="#DBEAFE" stroke="#1D4ED8" strokeWidth="2" />
    <rect x="108" y="74" width="66" height="18" rx="9" fill="#FEF3C7" stroke="#FFB020" strokeWidth="2" />
    <rect x="48" y="104" width="144" height="16" rx="8" fill="#E8F8DC" stroke="#58CC02" strokeWidth="2" />
  </svg>,
  <svg key="device" viewBox="0 0 240 160" fill="none" aria-hidden="true">
    <rect x="70" y="18" width="100" height="126" rx="18" fill="#FFFFFF" stroke="#1F2933" strokeWidth="4" />
    <rect x="88" y="40" width="64" height="10" rx="5" fill="#58CC02" />
    <rect x="88" y="60" width="64" height="10" rx="5" fill="#FFB020" />
    <rect x="88" y="80" width="44" height="10" rx="5" fill="#E3D9C8" />
    <rect x="104" y="102" width="32" height="28" rx="7" fill="#FEF3C7" stroke="#92400E" strokeWidth="3" />
    <path d="M112 102v-6a8 8 0 0 1 16 0v6" stroke="#92400E" strokeWidth="3" strokeLinecap="round" />
    <circle cx="120" cy="115" r="3" fill="#92400E" />
  </svg>,
];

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
        <div
          className="onboarding-progress onboarding-dots"
          role="progressbar"
          aria-label={`Paso ${index + 1} de ${CARDS.length}`}
          aria-valuenow={index + 1}
          aria-valuemin={1}
          aria-valuemax={CARDS.length}
        >
          {CARDS.map((_, dotIndex) => (
            <span
              key={dotIndex}
              className={`onboarding-dot${dotIndex === index ? ' onboarding-dot--active' : dotIndex < index ? ' onboarding-dot--done' : ''}`}
            />
          ))}
        </div>
      </header>

      <article className="onboarding-card" aria-live="polite">
        <div className="onboarding-art">{ONBOARDING_ARTS[index]}</div>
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
