// Naipes de Kicker (KickerCard) y fila de board. No choca con ui/components/PlayingCard.tsx (Desafíos).

import { rankText } from '../../game/deck';
import type { Card } from '../../game/types';
import { SUIT_SYMBOL, cardLabel } from './model';

export interface KickerCardProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: 'sm' | 'md' | 'board' | 'lg' | 'xl' | 'npc';
  ghost?: boolean;
  folded?: boolean;
  label?: string;
}

export function KickerCard({
  card,
  faceDown = false,
  size = 'md',
  ghost = false,
  folded = false,
  label,
}: KickerCardProps) {
  if (faceDown) {
    return (
      <span className={`card card--${size} card-back`} role="img" aria-label={label || 'Carta boca abajo'}>
        <span className="card-back__mark" aria-hidden="true">
          K
        </span>
      </span>
    );
  }
  if (ghost || !card) {
    return <span className={`card card--${size} card--ghost`} aria-hidden="true" />;
  }
  const red = card.s === 'h' || card.s === 'd';
  const symbol = SUIT_SYMBOL[card.s];
  return (
    <span
      className={`card card--${size} ${red ? 'card--red' : 'card--black'} ${folded ? 'card--folded' : ''}`}
      role="img"
      aria-label={label || cardLabel(card)}
    >
      <span className="card__corner card__corner--tl" aria-hidden="true">
        <b>{rankText(card.r)}</b>
        <i>{symbol}</i>
      </span>
      <span className="card__pip" aria-hidden="true">
        {symbol}
      </span>
      <span className="card__corner card__corner--br" aria-hidden="true">
        <b>{rankText(card.r)}</b>
        <i>{symbol}</i>
      </span>
    </span>
  );
}

export interface BoardRowProps {
  board?: readonly Card[];
  size?: 'sm' | 'md' | 'board' | 'lg' | 'xl' | 'npc';
  placeholderCount?: number;
  label?: string;
}

export function BoardRow({
  board = [],
  size = 'board',
  placeholderCount = 5,
  label = 'Cartas comunitarias',
}: BoardRowProps) {
  const slots: (Card | null)[] = [];
  for (let i = 0; i < placeholderCount; i++) slots.push(board[i] || null);
  return (
    <div className="board" role="group" aria-label={label}>
      {slots.map((c, i) => (
        <KickerCard key={i} card={c} size={size} ghost={!c} />
      ))}
    </div>
  );
}
