// Cuaderno del coach de Kicker — feedback POST-ACCIÓN.
// Nunca recomienda antes de actuar salvo que el usuario pida una pista explícita (`ask-hint`).
// Fuente única de verdad del veredicto: última decisión del héroe en `session.decisions`.

import type { ReactNode, Ref } from 'react';
import { seatLabel, totalCommitted } from '../../game/betting';
import {
  COACH_ASSUMPTION_TEXT,
  COACH_DISCLAIMERS,
  sealForAdvice,
  type Advice,
} from '../../game/coach';
import { handName } from '../../game/eval';
import { fmt } from '../../game/format';
import { ASSUMPTION_SEAL } from '../../game/seals';
import { HERO, type Decision, type GameState } from '../../game/types';
import { SealBadge } from '../components/SealBadge';
import { TESTID } from '../dataTestIds';
import { Icon, type IconName } from './Icon';
import { plainConcept, plainVisible, stampClass, verdictWord } from './model';

export interface LastFeedbackState {
  decision: Decision;
}

export function verdictIcon(verdict: Decision['verdict']): IconName {
  if (verdict === 'acierto') return 'checkCircle';
  if (verdict === 'ajuste') return 'hint';
  return 'alertCircle';
}

/** Datos objetivos de mesa (contexto, nunca conclusión de qué botón tocar). */
export function heroTableContext(game: GameState): {
  handLabel: string;
  potLabel: string;
  toCallLabel: string;
} {
  const p = game.players[HERO];
  const pot = totalCommitted(game);
  const toCall = Math.max(0, game.currentBet - p.bet);
  const cat = handName(p.hole, game.community);
  return {
    handLabel: cat,
    potLabel: `Bote: ${fmt(pot)} fichas`,
    toCallLabel:
      toCall > 0
        ? `Te piden ${fmt(Math.min(toCall, p.stack))} fichas para seguir`
        : 'Sin apuesta rival en esta calle',
  };
}

export function NeutralCoachState({ game, heroTurn }: { game: GameState; heroTurn: boolean }): JSX.Element {
  const ctx = heroTableContext(game);
  const complete = game.phase === 'complete';
  let lead: string;
  if (complete) lead = 'Mano cerrada.';
  else if (heroTurn) lead = `Tenés ${ctx.handLabel}.`;
  else if (game.actor != null) lead = `${seatLabel(game.actor)} está decidiendo.`;
  else lead = 'Repartiendo la mano…';

  return (
    <div className="coach-neutral" data-testid="coach-neutral">
      <div className="coach-neutral__lead">{lead}</div>
      {!complete && (
        <ul className="coach-context-list">
          <li>{ctx.potLabel}</li>
          <li>{ctx.toCallLabel}</li>
        </ul>
      )}
      <p className="coach-neutral__note">El coach analiza tu jugada cuando la hacés.</p>
    </div>
  );
}

export function HintBlock({ advice }: { advice: Advice }): JSX.Element {
  return (
    <div className="coach-hint" data-testid="coach-hint">
          <div className="coach-hint__label">
            <Icon name="hint" size={16} /> Pista pedida: {plainVisible(advice.label)}
          </div>
          <p className="coach-hint__concept">Concepto: {plainVisible(plainConcept(advice.concept))}.</p>
      <div className="coach-seal-row">
        <SealBadge sourceType={sealForAdvice()} />
      </div>
    </div>
  );
}

export function FeedbackBlock({ decision }: { decision: Decision }): JSX.Element {
  return (
    <div className="feedback" data-testid={TESTID.ultimaJugada}>
      <div className="feedback__label">Última jugada · {verdictWord(decision.verdict)}</div>
      <div className={`feedback__card ${feedbackToneClass(decision.verdict)}`}>
        <div className="feedback__top">
          <div className="feedback__title">{plainVisible(decision.title)}</div>
          <span className={stampClass(decision.verdict)}>{verdictWord(decision.verdict)}</span>
        </div>
        <p className="feedback__text">{plainVisible(decision.text)}</p>
        <div className="feedback__moves">
          <span className="move-chip">Hiciste: {plainVisible(decision.takenLabel)}</span>
          <span className="move-chip">Mejor opción: {plainVisible(decision.recommendedLabel)}</span>
        </div>
        <div className="coach-seal-row" data-testid={TESTID.ultimaJugadaSeal}>
          <SealBadge sourceType={decision.seal || sealForAdvice()} />
        </div>
      </div>
    </div>
  );
}

function feedbackToneClass(verdict: Decision['verdict']): string {
  if (verdict === 'acierto') return 'v-good';
  if (verdict === 'error') return 'v-bad';
  return 'v-mid';
}

export interface CoachCardProps {
  game: GameState;
  heroTurn: boolean;
  advice: Advice | null;
  lastDecision: Decision | null;
  showHint: boolean;
  titleRef?: Ref<HTMLHeadingElement>;
}

export function CoachCard({
  game,
  heroTurn,
  advice,
  lastDecision,
  showHint,
  titleRef,
}: CoachCardProps): JSX.Element {
  let body: ReactNode;
  if (showHint && advice) {
    body = (
      <>
        <HintBlock advice={advice} />
        {lastDecision && lastDecision.handId === game.id && <FeedbackBlock decision={lastDecision} />}
      </>
    );
  } else if (lastDecision && lastDecision.handId === game.id) {
    body = <FeedbackBlock decision={lastDecision} />;
  } else {
    body = <NeutralCoachState game={game} heroTurn={heroTurn} />;
  }

  return (
    <section className="coach" aria-label="Cuaderno del coach" data-testid={TESTID.coachCard}>
      <div className="coach-head">
        <div>
          <div className="coach-kicker">Cuaderno del coach</div>
          <h2 className="coach-title" ref={titleRef} tabIndex={-1}>
            Análisis de tu jugada
          </h2>
        </div>
        <span className="coach-mode-tag">Después de actuar</span>
      </div>
      <div className="coach-body">{body}</div>
      <details className="coach-details" data-testid="coach-details">
        <summary>Cómo calcula el coach</summary>
        <div className="coach-details__body">
          <p>{COACH_DISCLAIMERS.notGto}</p>
          <p>{COACH_DISCLAIMERS.bots}</p>
          <p>{COACH_DISCLAIMERS.equity}</p>
          <p>{COACH_ASSUMPTION_TEXT}</p>
          <div className="coach-seal-row">
            <SealBadge sourceType={ASSUMPTION_SEAL} />
          </div>
        </div>
      </details>
    </section>
  );
}
