// Pantalla Jugar: cabecera compacta de 1 línea, mesa ancha con cartas grandes, banner de feedback
// inmediato entre mesa y dock, y CoachCard post-acción a la derecha (sin sugerencias pre-acción).
// R8/R9: temporizador del héroe (12 s, UI/sesión de interfaz, nunca lógica de juego): despacha la
// misma PlayerAction conservadora (pasar si no hay apuesta; retirarse si la hay; nunca subir),
// se pausa con la pestaña oculta, con la ayuda desplegada o con el foco en el slider de subida,
// y se desactiva con el interruptor persistido `kickerTimerOn`.

import { useEffect, useRef, useState, type Ref } from 'react';
import type { Advice } from '../../game/coach';
import { fmt } from '../../game/format';
import { HERO, type Decision, type GameState, type PlayerAction } from '../../game/types';
import { TESTID } from '../dataTestIds';
import { ActionDock } from './ActionDock';
import { CoachCard } from './CoachCard';
import { FeedbackBanner } from './FeedbackBanner';
import { PokerTable } from './PokerTable';

export const HERO_TIMER_SECONDS = 12;

/** Pausa del temporizador: pestaña oculta, ayuda/modal abierta o foco en el slider de subida. */
function isTimerPaused(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.hidden) return true;
  if (document.querySelector('[data-testid="coach-details"][open], [role="dialog"][aria-modal="true"]')) {
    return true;
  }
  const active = document.activeElement as HTMLElement | null;
  return Boolean(active && active.id === 'raise-slider');
}

export interface HeroTimerProps {
  game: GameState;
  heroTurn: boolean;
  timerOn: boolean;
  nowMs: () => number;
  onAction: (action: PlayerAction) => void;
}

/** Cuenta atrás de 12 s del turno del héroe; reloj derivado de `nowMs` (sin azar). */
export function HeroTimer({ game, heroTurn, timerOn, nowMs, onAction }: HeroTimerProps) {
  const [remaining, setRemaining] = useState(HERO_TIMER_SECONDS);
  const deadlineRef = useRef<number | null>(null);
  const pausedAtRef = useRef<number | null>(null);
  const firedKeyRef = useRef<string>('');
  const toCallRef = useRef(0);
  const key = `${game.id}:${game.street}:${game.log.length}:${game.actor}`;
  const hero = game.players[HERO];
  toCallRef.current = Math.max(0, game.currentBet - hero.bet);
  const active = heroTurn && timerOn;

  useEffect(() => {
    if (!active) {
      deadlineRef.current = null;
      pausedAtRef.current = null;
      setRemaining(HERO_TIMER_SECONDS);
      return;
    }
    deadlineRef.current = nowMs() + HERO_TIMER_SECONDS * 1000;
    pausedAtRef.current = null;
    setRemaining(HERO_TIMER_SECONDS);

    const tick = () => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;
      const now = nowMs();
      if (isTimerPaused()) {
        if (pausedAtRef.current === null) pausedAtRef.current = now;
        return;
      }
      if (pausedAtRef.current !== null) {
        deadlineRef.current = deadline + (now - pausedAtRef.current);
        pausedAtRef.current = null;
        return;
      }
      const left = deadline - now;
      if (left <= 0) {
        deadlineRef.current = null;
        setRemaining(0);
        if (firedKeyRef.current === key) return;
        firedKeyRef.current = key;
        // Política conservadora: pasar si no hay nada que pagar, retirarse si lo hay; nunca subir.
        onAction({ type: toCallRef.current === 0 ? 'check' : 'fold' });
        return;
      }
      setRemaining(Math.max(1, Math.ceil(left / 1000)));
    };

    const intervalId = window.setInterval(tick, 200);
    const onVisibility = () => {
      if (document.hidden && pausedAtRef.current === null) pausedAtRef.current = nowMs();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [active, key, nowMs, onAction]);

  if (!active) return null;
  const pct = Math.max(0, Math.min(100, (remaining / HERO_TIMER_SECONDS) * 100));
  return (
    <span
      className={`hero-timer ${remaining <= 5 ? 'is-low' : ''}`}
      data-testid="hero-timer"
      role="timer"
      aria-live="off"
      aria-label={`Temporizador de turno: ${remaining} segundos`}
    >
      <span className="hero-timer__num">{remaining}</span>
      <span className="hero-timer__unit">s</span>
      <span className="hero-timer__bar" aria-hidden="true">
        <span className="hero-timer__fill" style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

export interface PlayScreenProps {
  game: GameState;
  heroTurn: boolean;
  busy: boolean;
  advice: Advice | null;
  lastDecision: Decision | null;
  showHint: boolean;
  timerOn: boolean;
  nowMs: () => number;
  onAskHint: () => void;
  onAction: (action: PlayerAction) => void;
  onNextHand: () => void;
  onReview: () => void;
  headingRef?: Ref<HTMLHeadingElement>;
  dockTitleRef?: Ref<HTMLHeadingElement>;
  coachTitleRef?: Ref<HTMLHeadingElement>;
}

export function PlayScreen({
  game,
  heroTurn,
  busy,
  advice,
  lastDecision,
  showHint,
  timerOn,
  nowMs,
  onAskHint,
  onAction,
  onNextHand,
  onReview,
  headingRef,
  dockTitleRef,
  coachTitleRef,
}: PlayScreenProps) {
  return (
    <section
      id="jugar"
      data-screen="jugar"
      data-testid={TESTID.pantallaJugar}
      data-hand-number={game.handNo}
      data-phase={game.phase}
      className="screen screen--jugar"
      aria-labelledby="jugar-title"
    >
      <div className="play-bar">
        <div className="play-bar__main">
          <h1 id="jugar-title" className="play-bar__title" tabIndex={-1} ref={headingRef}>
            Mesa de práctica
          </h1>
          <span className="play-bar__sep" aria-hidden="true">
            ·
          </span>
          <span className="play-bar__meta">
            Ciegas {fmt(game.sb)} / {fmt(game.bb)}
          </span>
          <span className="play-bar__sep" aria-hidden="true">
            ·
          </span>
          <span className="play-bar__meta" data-testid={TESTID.handNumber}>
            Mano {game.handNo}
          </span>
        </div>
      </div>
      <div className="play-grid">
        <div className="table-wrap">
          <PokerTable game={game} />
          <FeedbackBanner
            game={game}
            heroTurn={heroTurn}
            lastDecision={lastDecision}
            advice={advice}
            showHint={showHint}
            onAskHint={onAskHint}
          />
          <ActionDock
            game={game}
            heroTurn={heroTurn}
            busy={busy}
            onAction={onAction}
            onNextHand={onNextHand}
            onReview={onReview}
            titleRef={dockTitleRef}
            timer={
              <HeroTimer
                game={game}
                heroTurn={heroTurn}
                timerOn={timerOn}
                nowMs={nowMs}
                onAction={onAction}
              />
            }
          />
        </div>
        <aside className="play-side" aria-label="Coach de la mesa">
          <CoachCard
            game={game}
            heroTurn={heroTurn}
            advice={advice}
            lastDecision={lastDecision}
            showHint={showHint}
            titleRef={coachTitleRef}
          />
        </aside>
      </div>
    </section>
  );
}
