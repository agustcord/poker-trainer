// Asiento de la mesa Kicker (Tú, Nora, Viktor, Máximo) con retrato local en public/avatars.
// Conserva clases .seat__npc, .pos-badge y .seat__last sin truncado por ellipsis.
// R6: los rivales muestran sus dos cartas (reversos en mano, destapadas en el destape) fuera del
// retrato y del nameplate, y su pila de fichas apostadas sobre el tapete. El botón de dealer ya no
// cuelga del avatar: vive en `PokerTable` como `.felt-dealer` sobre el tapete.

import { useState, type CSSProperties } from 'react';
import { positionOf } from '../../game/betting';
import { fmt } from '../../game/format';
import { HERO, SEATS, type GameState } from '../../game/types';
import { npcCards } from '../dataTestIds';
import { KickerCard } from './KickerCard';
import { SeatChips } from './TableChips';

const AVATAR_FILES = ['hero.webp', 'nora.webp', 'viktor.webp', 'maximo.webp'] as const;

function seatPositionClass(index: number): string {
  return ['seat--hero', 'seat--left', 'seat--top', 'seat--right'][index] || 'seat--top';
}

export interface SeatProps {
  game: GameState;
  seat: number;
}

export function Seat({ game, seat }: SeatProps) {
  const meta = SEATS[seat];
  const p = game.players[seat];
  const complete = game.phase === 'complete';
  const result = game.result;
  const active = game.phase === 'betting' && game.actor === seat;
  const winner = Boolean(complete && result && result.winnerSeats.includes(seat));
  const folded = p.folded;
  const showdownEntry =
    complete && result && result.reason === 'showdown'
      ? (result.showdown || []).find((s) => s.seat === seat)
      : null;
  const revealNpc = Boolean(showdownEntry) && !folded;
  const isHero = seat === HERO;
  const position = positionOf(game, seat);
  const last = p.lastAction;
  const lastClass = last ? `is-action ${last.kind === 'fold' ? 'is-fold' : ''}` : '';
  const lastText = last ? last.label : 'En mano';
  const seatColorStyle = { '--seat-color': meta.color } as CSSProperties;
  const [imgFailed, setImgFailed] = useState(false);
  const avatarSrc = `${import.meta.env.BASE_URL}avatars/${AVATAR_FILES[seat] ?? AVATAR_FILES[0]}`;

  return (
    <div
      className={`seat ${seatPositionClass(seat)} ${active ? 'is-active' : ''} ${folded ? 'is-folded' : ''} ${winner ? 'is-winner' : ''} ${revealNpc ? 'seat--revealed' : ''}`}
      style={seatColorStyle}
      data-seat={seat}
      data-stack={p.stack}
      data-bet={p.bet}
      aria-label={`${meta.name}, ${fmt(p.stack)} fichas, posición ${position}`}
    >
      {active && isHero && <span className="seat__flag seat__flag--turn">Tu turno</span>}
      {winner && <span className="seat__flag seat__flag--win">Ganó</span>}
      <div className="seat__pod">
        <div className="seat__avatar-wrap">
          <div className="seat__avatar" aria-hidden="true">
            {!imgFailed ? (
              <img
                className="seat__avatar-img"
                src={avatarSrc}
                alt=""
                width={64}
                height={64}
                decoding="async"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <span className="seat__avatar-initial">{meta.short}</span>
            )}
          </div>
        </div>
        <div className="seat__info">
          <div className="seat__name">
            <span>{meta.name}</span>
            {meta.npc && <span className="seat__npc">NPC</span>}
            <span className="pos-badge">{position}</span>
          </div>
          <div className="seat__stack">
            {fmt(p.stack)} <span>fichas</span>
          </div>
          <div className={`seat__last ${lastClass}`}>{lastText}</div>
        </div>
        {isHero && (
          <div className="seat__cards" data-testid="hero-cards">
            {p.hole.map((c, i) => (
              <KickerCard key={i} card={c} size="lg" folded={folded} />
            ))}
          </div>
        )}
      </div>
      {!isHero && !folded && (
        <div
          className="seat__cards seat__cards--npc"
          data-testid={npcCards(seat)}
          data-face-down={revealNpc ? 'false' : 'true'}
          role="group"
          aria-label={`Cartas de ${meta.name}`}
        >
          {p.hole.map((c, i) => (
            <KickerCard
              key={i}
              card={revealNpc ? c : undefined}
              faceDown={!revealNpc}
              size="npc"
            />
          ))}
        </div>
      )}
      <SeatChips seat={seat} amount={p.bet} />
    </div>
  );
}
