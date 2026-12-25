// Pantalla principal Jugar: mesa + dock de acciones a la izquierda, cuaderno del coach y rivales a la derecha.

import type { CSSProperties, Ref } from 'react';
import type { Advice } from '../../game/coach';
import { fmt } from '../../game/format';
import { type GameState, type PlayerAction } from '../../game/types';
import { TESTID } from '../dataTestIds';
import { ActionDock } from './ActionDock';
import { CoachCard, type CoachMode, type LastFeedbackState } from './CoachCard';
import { Icon } from './Icon';
import { PokerTable } from './PokerTable';
import { SEATS } from '../../game/types';

export interface PlayScreenProps {
  game: GameState;
  heroTurn: boolean;
  busy: boolean;
  advice: Advice | null;
  coachMode: CoachMode;
  onModeChange: (mode: CoachMode) => void;
  lastFeedback: LastFeedbackState | null;
  currentKey: string;
  onAction: (action: PlayerAction) => void;
  onNextHand: () => void;
  onReview: () => void;
  headingRef?: Ref<HTMLHeadingElement>;
  dockTitleRef?: Ref<HTMLHeadingElement>;
  coachTitleRef?: Ref<HTMLHeadingElement>;
}

function RivalsNote() {
  return (
    <div className="side-note">
      <div className="side-note__title">
        <span>Rivales de práctica</span>
        <b>3 NPC</b>
      </div>
      {SEATS.filter((s) => s.npc).map((s) => (
        <div
          className="rival-row"
          key={s.name}
          style={{ '--seat-color': s.color } as CSSProperties}
        >
          <span className="rival-dot" aria-hidden="true" />
          <b>{s.name}</b>
          <span>{s.style}</span>
        </div>
      ))}
      <p className="side-note__foot">Bots heurísticos locales. No son jugadores reales ni imitan a una sala.</p>
    </div>
  );
}

export function PlayScreen({
  game,
  heroTurn,
  busy,
  advice,
  coachMode,
  onModeChange,
  lastFeedback,
  currentKey,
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
      className="screen"
      aria-labelledby="jugar-title"
    >
      <div className="screen-head">
        <div className="screen-head__text">
          <span className="eyebrow">Mesa de práctica</span>
          <h1 id="jugar-title" className="screen-title" tabIndex={-1} ref={headingRef}>
            Jugá, mirá por qué y corregí.
          </h1>
          <p className="screen-lede">
            Texas Hold&apos;em de cuatro asientos contra tres rivales con estilo propio. El coach te acompaña en
            cada decisión y después revisás qué salió bien.
          </p>
        </div>
        <div className="screen-head__side">
          <span className="pill pill-neutral" data-testid={TESTID.handNumber}>
            <Icon name="card" size={13} /> Mano {game.handNo}
          </span>
          <span className="pill pill-accent">
            Ciegas {fmt(game.sb)} / {fmt(game.bb)}
          </span>
        </div>
      </div>
      <div className="play-grid">
        <div className="table-wrap">
          <PokerTable game={game} />
          <ActionDock
            game={game}
            heroTurn={heroTurn}
            busy={busy}
            advice={advice}
            mode={coachMode}
            onAction={onAction}
            onNextHand={onNextHand}
            onReview={onReview}
            titleRef={dockTitleRef}
          />
        </div>
        <aside className="play-side" aria-label="Coach y rivales">
          <CoachCard
            game={game}
            heroTurn={heroTurn}
            advice={advice}
            mode={coachMode}
            onModeChange={onModeChange}
            lastFeedback={lastFeedback}
            currentKey={currentKey}
            titleRef={coachTitleRef}
          />
          <RivalsNote />
        </aside>
      </div>
    </section>
  );
}
