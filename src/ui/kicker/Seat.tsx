// Asiento de la mesa Kicker (Tú, Nora, Viktor, Máximo) con retrato local en public/avatars.
// R8: pod vertical —avatar circular parejo sobre el riel y nameplate oscuro colgando debajo—
// con la etiqueta NPC retirada del visual (sigue en `aria-label` y en `data-*`), las cartas del
// héroe fuera del pod (a su lado) y el monto apostado visible en `.seat__bet`, fuera de la pila
// decorativa `aria-hidden` `.seat-chips`. Se conservan clases, `data-*`, testids y contratos.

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
  const npcSuffix = meta.npc ? ', NPC' : '';

  return (
    <div
      className={`seat ${seatPositionClass(seat)} ${active ? 'is-active' : ''} ${folded ? 'is-folded' : ''} ${winner ? 'is-winner' : ''} ${revealNpc ? 'seat--revealed' : ''}`}
      style={seatColorStyle}
      data-seat={seat}
      data-stack={p.stack}
      data-bet={p.bet}
      aria-label={`${meta.name}${npcSuffix}, ${fmt(p.stack)} fichas, posición ${position}`}
    >
      {active && isHero && <span className="seat__flag seat__flag--turn">Tu turno</span>}
      {active && !isHero && (
        <span className="seat__flag seat__flag--think" aria-hidden="true">
          Pensando…
        </span>
      )}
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
            <span className="pos-badge">{position}</span>
          </div>
          <div className="seat__stack">
            {fmt(p.stack)} <span>fichas</span>
          </div>
          <div className={`seat__last ${lastClass}`}>{lastText}</div>
        </div>
      </div>
      {isHero && (
        <div className="seat__cards seat__cards--hero" data-testid="hero-cards">
          {p.hole.map((c, i) => (
            <KickerCard key={i} card={c} size="lg" folded={folded} />
          ))}
        </div>
      )}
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
      {p.bet > 0 && (
        <span className="seat__bet" data-testid={`seat-bet-${seat}`}>
          {fmt(p.bet)}
        </span>
      )}
    </div>
  );
}
