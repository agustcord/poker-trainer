// Banner inmediato de feedback entre la mesa y el dock de acciones.
// Antes de actuar: franja neutra de estado/contexto (altura mínima reservada: botones no saltan).
// Después de actuar: veredicto grande, texto legible de alto contraste, comparación y sello.

import type { Advice } from '../../game/coach';
import { seatLabel } from '../../game/betting';
import { sealForAdvice } from '../../game/coach';
import type { Decision, GameState } from '../../game/types';
import { SealBadge } from '../components/SealBadge';
import { Icon } from './Icon';
import { bannerVerdictLabel, plainConcept, plainVisible } from './model';
import { heroTableContext, verdictIcon } from './CoachCard';

export interface FeedbackBannerProps {
  game: GameState;
  heroTurn: boolean;
  lastDecision: Decision | null;
  advice: Advice | null;
  showHint: boolean;
  onAskHint: () => void;
}

export function FeedbackBanner({
  game,
  heroTurn,
  lastDecision,
  advice,
  showHint,
  onAskHint,
}: FeedbackBannerProps): JSX.Element {
  const ctx = heroTableContext(game);
  const complete = game.phase === 'complete';
  const feedback =
    !showHint && lastDecision && lastDecision.handId === game.id ? lastDecision : null;

  if (feedback) {
    const v = feedback.verdict;
    const tone = v === 'acierto' ? 'is-good' : v === 'ajuste' ? 'is-mid' : 'is-bad';
    return (
      <section
        className={`feedback-banner ${tone}`}
        data-testid="feedback-banner"
        data-verdict={v}
        aria-label="Feedback de tu última jugada"
        aria-live="polite"
      >
        <div className="feedback-banner__topbar">
          <span className={`feedback-banner__pill ${tone}`}>
            <Icon name={verdictIcon(v)} size={16} />
            {bannerVerdictLabel(v)}
          </span>
          <SealBadge sourceType={feedback.seal || sealForAdvice()} />
        </div>
        <h3 className="feedback-banner__title" data-testid="verdict-title">
          {plainVisible(feedback.title)}
        </h3>
        <p className="feedback-banner__text">{plainVisible(feedback.text)}</p>
        <div className="feedback-banner__moves">
          <span>
            Hiciste: <b>{plainVisible(feedback.takenLabel)}</b>
          </span>
          <span className="feedback-banner__sep" aria-hidden="true">
            ·
          </span>
          <span>
            Mejor opción: <b>{plainVisible(feedback.recommendedLabel)}</b>
          </span>
        </div>
      </section>
    );
  }

  if (showHint && advice) {
    return (
      <section
        className="feedback-banner is-hint"
        data-testid="feedback-banner"
        data-state="hint"
        aria-label="Pista del coach"
      >
        <div className="feedback-banner__head">
          <span className="feedback-banner__pill is-hint">
            <Icon name="hint" size={17} /> Pista pedida
          </span>
          <h3 className="feedback-banner__title">Pista pedida: {plainVisible(advice.label)}</h3>
        </div>
        <p className="feedback-banner__text">
          Concepto: {plainConcept(advice.concept)}. El coach igual te analiza tu jugada cuando actués.
        </p>
      </section>
    );
  }

  let turnLead: string;
  if (complete) turnLead = 'Mano terminada.';
  else if (heroTurn) turnLead = `Tu turno · Tenés ${ctx.handLabel}.`;
  else if (game.actor != null) turnLead = `${seatLabel(game.actor)} está pensando.`;
  else turnLead = 'Repartiendo cartas…';

  return (
    <section
      className="feedback-banner is-neutral"
      data-testid="feedback-banner"
      data-state="neutral"
      aria-label="Estado de la mano"
      aria-live="polite"
    >
      <div className="feedback-banner__neutral-main">
        <div className="feedback-banner__status-title">{turnLead}</div>
        {!complete && (
          <p className="feedback-banner__status-context">
            {ctx.potLabel} · {ctx.toCallLabel}
          </p>
        )}
        <p className="feedback-banner__status-note">El coach analiza tu jugada cuando la hacés.</p>
      </div>
      {heroTurn && !complete && (
        <button
          type="button"
          className="btn btn-secondary ask-hint-btn"
          data-testid="ask-hint"
          onClick={onAskHint}
        >
          <Icon name="hint" size={16} /> Pedir una pista
        </button>
      )}
    </section>
  );
}
