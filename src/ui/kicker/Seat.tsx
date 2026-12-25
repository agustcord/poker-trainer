// Asiento de la mesa Kicker (Tú, Nora, Viktor, Máximo). Conserva clases .seat__npc, .pos-badge y .seat__last.

import type { CSSProperties } from 'react';
import { positionOf } from '../../game/betting';
import { fmt } from '../../game/format';
import { HERO, SEATS, type GameState } from '../../game/types';
import { KickerCard } from './KickerCard';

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
  const showCards = isHero || revealNpc;
  const position = positionOf(game, seat);
  const last = p.lastAction;
  const lastClass = last ? `is-action ${last.kind === 'fold' ? 'is-fold' : ''}` : '';
  const lastText = last ? last.label : 'En mano';
  const seatColorStyle = { '--seat-color': meta.color } as CSSProperties;

  return (
    <div
      className={`seat ${seatPositionClass(seat)} ${active ? 'is-active' : ''} ${folded ? 'is-folded' : ''} ${winner ? 'is-winner' : ''} ${revealNpc ? 'seat--revealed' : ''}`}
      style={seatColorStyle}
      data-seat={seat}
      data-stack={p.stack}
      aria-label={`${meta.name}, stack ${fmt(p.stack)}, posición ${position}`}
    >
      {active && <span className="seat__flag seat__flag--turn">{isHero ? 'Tu turno' : 'Pensando'}</span>}
      {winner && <span className="seat__flag seat__flag--win">Ganó</span>}
      {p.bet > 0 && !complete && (
        <span className="seat__bet" aria-label={`Apuesta ${fmt(p.bet)} fichas`}>
          <i className="seat__chip" aria-hidden="true" />
          {fmt(p.bet)}
        </span>
      )}
      <div className="seat__pod">
        <div className="seat__avatar-wrap">
          <div className="seat__avatar" aria-hidden="true">
            {meta.short}
          </div>
          {seat === game.dealer && <span className="dealer-btn" title="Botón del dealer" aria-label="Dealer">D</span>}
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
        {(isHero || showCards) && (
          <div className="seat__cards" data-testid={isHero ? 'hero-cards' : undefined}>
            {p.hole.map((c, i) => (
              <KickerCard
                key={i}
                card={showCards ? c : undefined}
                size={isHero ? 'lg' : 'sm'}
                folded={folded}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
