// Pantalla Jugar: cabecera compacta de 1 línea, mesa ancha con cartas grandes, banner de feedback
// inmediato entre mesa y dock, y CoachCard post-acción a la derecha (sin sugerencias pre-acción).

import type { Ref } from 'react';
import type { Advice } from '../../game/coach';
import { fmt } from '../../game/format';
import type { Decision, GameState, PlayerAction } from '../../game/types';
import { TESTID } from '../dataTestIds';
import { ActionDock } from './ActionDock';
import { CoachCard } from './CoachCard';
import { FeedbackBanner } from './FeedbackBanner';
import { PokerTable } from './PokerTable';

export interface PlayScreenProps {
  game: GameState;
  heroTurn: boolean;
  busy: boolean;
  advice: Advice | null;
  lastDecision: Decision | null;
  showHint: boolean;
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
          <span className="play-bar__meta">Ciegas {fmt(game.sb)} / {fmt(game.bb)}</span>
          <span className="play-bar__sep" aria-hidden="true">
            ·
          </span>
          <span className="play-bar__meta" data-testid={TESTID.handNumber}>
            Mano {game.handNo}
          </span>
        </div>
        <span className="play-bar__mode">El coach analiza después de actuar</span>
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
