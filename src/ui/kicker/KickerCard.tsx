// Naipes de Kicker (KickerCard) y fila de board. No choca con ui/components/PlayingCard.tsx (Desafíos).
// R7-2: baraja local SVG CC0 de AustinGabriel/Public-Domain-and-CC0-Playing-Cards @ 3765067.
// El contrato del componente (props, role="img", aria-label, clases y data-testid) permanece intacto;
// el <img> es decorativo (alt="" + aria-hidden) y el nombre accesible vive en el contenedor.

import type { Card, Suit } from '../../game/types';
import { cardLabel } from './model';

export interface KickerCardProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: 'sm' | 'md' | 'board' | 'lg' | 'xl' | 'npc';
  ghost?: boolean;
  folded?: boolean;
  label?: string;
}

/** Mapeo de `cardLabel(card)` al nombre exacto del SVG de origen (con espacios). */
const RANK_ASSET: Record<number, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'jack',
  12: 'queen',
  13: 'king',
  14: 'ace',
};
const SUIT_ASSET: Record<Suit, string> = {
  s: 'spades',
  h: 'hearts',
  d: 'diamonds',
  c: 'clubs',
};

export const CARD_BACK_ASSET = 'card back blue.svg';

export function cardAssetName(card: Card): string {
  return `${RANK_ASSET[card.r]} of ${SUIT_ASSET[card.s]}.svg`;
}

const cardSrc = (asset: string): string => `${import.meta.env.BASE_URL}cards/${encodeURI(asset)}`;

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
        <img src={cardSrc(CARD_BACK_ASSET)} alt="" aria-hidden="true" decoding="async" />
      </span>
    );
  }
  if (ghost || !card) {
    return <span className={`card card--${size} card--ghost`} aria-hidden="true" />;
  }
  const red = card.s === 'h' || card.s === 'd';
  return (
    <span
      className={`card card--${size} ${red ? 'card--red' : 'card--black'} ${folded ? 'card--folded' : ''}`}
      role="img"
      aria-label={label || cardLabel(card)}
    >
      <img src={cardSrc(cardAssetName(card))} alt="" aria-hidden="true" decoding="async" />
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
