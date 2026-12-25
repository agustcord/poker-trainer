// Cuaderno del coach (papel marfil) de Kicker: consejo en vivo o modo «Después»,
// barra de equidad vs precio del bote con ±4 pp, sello Regla + probabilidad y «Última jugada».

import type { ReactNode, Ref } from 'react';
import { seatLabel } from '../../game/betting';
import {
  COACH_ASSUMPTION_TEXT,
  COACH_DISCLAIMERS,
  sealForAdvice,
  type Advice,
} from '../../game/coach';
import { EQUITY_CI95_LABEL } from '../../game/equityTable';
import { fmt } from '../../game/format';
import { HERO, type ActionType, type Decision, type GameState } from '../../game/types';
import { SealBadge } from '../components/SealBadge';
import { TESTID } from '../dataTestIds';
import { Icon } from './Icon';
import { STREET_LABEL, feedbackClass, stampClass, verdictWord } from './model';

export type CoachMode = 'live' | 'after';

export interface LastFeedbackState {
  decision: Decision;
  key: string;
  adviceAction: ActionType;
  adviceLabel: string;
  adviceConcept: string;
}

export function FeedbackBlock({ decision }: { decision: Decision }) {
  return (
    <div className="feedback" data-testid={TESTID.ultimaJugada}>
      <div className="feedback__label">Última jugada</div>
      <div className={`feedback__card ${feedbackClass(decision.verdict)}`}>
        <div className="feedback__top">
          <div className="feedback__title">{decision.title}</div>
          <span className={stampClass(decision.verdict)}>{verdictWord(decision.verdict)}</span>
        </div>
        <p className="feedback__text">{decision.text}</p>
        <div className="feedback__moves">
          <span className="move-chip">
            <span>Hiciste</span> {decision.takenLabel}
          </span>
          <span className="move-chip">
            <span>Coach</span> {decision.recommendedLabel}
          </span>
        </div>
        <div className="coach-seal-row" data-testid={TESTID.ultimaJugadaSeal}>
          <SealBadge sourceType={decision.seal || sealForAdvice()} />
        </div>
      </div>
    </div>
  );
}

function CoachAdvice({ advice, g }: { advice: Advice; g: GameState }) {
  return (
    <div>
      <div className="coach-seal-row" data-testid={TESTID.coachSeal}>
        <SealBadge sourceType={sealForAdvice()} />
      </div>
      <div className="advice__action">{advice.label}</div>
      <div className="advice__concept">{advice.concept}</div>
      <div
        className="equity-viz"
        data-testid={TESTID.equityBar}
        role="group"
        aria-label={`Equidad estimada ${advice.equityPct}% contra precio del bote ${advice.potOddsPct}%`}
      >
        <div className="meter-row">
          <span className="meter-label">Tu equidad</span>
          <span className="meter-track" aria-hidden="true">
            <span
              className="meter-fill meter-fill--eq"
              data-testid="equity-fill"
              style={{ width: `${Math.max(3, Math.min(100, advice.equityPct))}%` }}
            />
          </span>
          <span className="meter-val">{advice.equityPct}%</span>
        </div>
        <div className="meter-row">
          <span className="meter-label">Precio bote</span>
          <span className="meter-track" aria-hidden="true">
            <span
              className="meter-fill meter-fill--price"
              style={{ width: `${Math.max(3, Math.min(100, advice.potOddsPct))}%` }}
            />
          </span>
          <span className="meter-val">{advice.potOddsPct}%</span>
        </div>
        <div className="ci95-label">Estimación Monte Carlo ({EQUITY_CI95_LABEL} de margen IC95)</div>
      </div>
      <p className="advice__reason">{advice.reason}</p>
      <p className="advice__foot">
        {COACH_ASSUMPTION_TEXT} Calle actual: {STREET_LABEL[g.street].toLowerCase()}.
      </p>
    </div>
  );
}

export interface CoachCardProps {
  game: GameState;
  heroTurn: boolean;
  advice: Advice | null;
  mode: CoachMode;
  onModeChange: (mode: CoachMode) => void;
  lastFeedback: LastFeedbackState | null;
  currentKey: string;
  titleRef?: Ref<HTMLHeadingElement>;
}

export function CoachCard({
  game,
  heroTurn,
  advice,
  mode,
  onModeChange,
  lastFeedback,
  currentKey,
  titleRef,
}: CoachCardProps) {
  const complete = game.phase === 'complete';
  const showFeedback =
    Boolean(lastFeedback) &&
    lastFeedback!.decision.handId === game.id &&
    (lastFeedback!.key === currentKey || !heroTurn);
  const isExam = mode === 'after' && heroTurn && !showFeedback;
  const p = game.players[HERO];
  const toCall = Math.max(0, game.currentBet - p.bet);
  let body: ReactNode;

  if (mode === 'live') {
    if (heroTurn && advice) {
      body = (
        <>
          <CoachAdvice advice={advice} g={game} />
          {showFeedback && lastFeedback && <FeedbackBlock decision={lastFeedback.decision} />}
        </>
      );
    } else if (showFeedback && lastFeedback) {
      body = <FeedbackBlock decision={lastFeedback.decision} />;
    } else if (complete) {
      body = (
        <div className="coach-empty">
          <Icon name="card" size={18} />
          <span>Mano cerrada. El resultado está en la mesa y el detalle completo te espera en Revisar.</span>
        </div>
      );
    } else {
      body = (
        <div className="coach-thinking">
          <div className="coach-thinking__icon">
            <Icon name="clock" size={18} />
          </div>
          <div>
            <div className="coach-thinking__title">Observá la mesa</div>
            <p className="coach-thinking__text">
              {game.actor != null
                ? `${seatLabel(game.actor)} está decidiendo.`
                : 'Se están repartiendo las cartas.'}{' '}
              Mirá el bote, las apuestas y tu posición antes de que vuelva tu turno.
            </p>
          </div>
        </div>
      );
    }
  } else if (showFeedback && lastFeedback) {
    const d = lastFeedback.decision;
    body = (
      <>
        <FeedbackBlock decision={d} />
        <div className="coach-empty">
          <Icon name="spark" size={17} />
          <span>
            {lastFeedback.adviceAction === d.takenShort
              ? `Coincidiste con la recomendación del coach: ${lastFeedback.adviceLabel}.`
              : `La recomendación era: ${lastFeedback.adviceLabel}. ${lastFeedback.adviceConcept}.`}
          </span>
        </div>
      </>
    );
  } else if (isExam) {
    body = (
      <div className="coach-exam">
        <span className="stamp">Modo examen</span>
        <div className="coach-exam__q">¿Qué harías vos?</div>
        <p className="coach-exam__text">
          El coach esconde su recomendación hasta que actúes. Usá lo que ves: tu mano, el board, el bote y
          cuánto te cuesta seguir.
        </p>
        <div className="coach-exam__hint">
          <Icon name="info" size={16} />
          <span>
            {toCall > 0
              ? `Tenés que poner ${fmt(Math.min(toCall, p.stack))} para seguir.`
              : 'Nadie apostó: pasar es gratis.'}{' '}
            Decidí abajo y después compará.
          </span>
        </div>
      </div>
    );
  } else if (complete) {
    body = (
      <div className="coach-empty">
        <Icon name="card" size={18} />
        <span>Mano cerrada. Pasá a Revisar para comparar cada decisión con la recomendación del coach.</span>
      </div>
    );
  } else {
    body = (
      <div className="coach-thinking">
        <div className="coach-thinking__icon">
          <Icon name="clock" size={18} />
        </div>
        <div>
          <div className="coach-thinking__title">Modo examen activo</div>
          <p className="coach-thinking__text">
            {game.actor != null
              ? `${seatLabel(game.actor)} está decidiendo.`
              : 'Repartiendo cartas.'}{' '}
            Cuando sea tu turno vas a elegir sin ver la recomendación; al actuar se revela.
          </p>
        </div>
      </div>
    );
  }

  return (
    <section className="coach" aria-label="Cuaderno del coach" data-testid={TESTID.coachCard}>
      <div className="coach-head">
        <div>
          <div className="coach-kicker">Cuaderno del coach</div>
          <h2 className="coach-title" ref={titleRef} tabIndex={-1}>
            {mode === 'after' && isExam ? 'Tu lectura primero' : 'Qué conviene y por qué'}
          </h2>
        </div>
        <div className="seg" role="group" aria-label="Modo del coach">
          <button
            type="button"
            data-testid="coach-mode-live"
            aria-pressed={mode === 'live'}
            onClick={() => onModeChange('live')}
          >
            Mientras jugás
          </button>
          <button
            type="button"
            data-testid="coach-mode-after"
            aria-pressed={mode === 'after'}
            onClick={() => onModeChange('after')}
          >
            Después
          </button>
        </div>
      </div>
      <div className="coach-body">{body}</div>
      <div className="coach-disclaimers" aria-label="Supuestos y descargos del coach">
        <span>{COACH_DISCLAIMERS.notGto}</span>
        <span>{COACH_DISCLAIMERS.bots}</span>
        <span>{COACH_DISCLAIMERS.equity}</span>
      </div>
    </section>
  );
}
