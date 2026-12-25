// T6 (ani-frontend) — Carta de póker accesible: rango legible (`10` para `T`), símbolo del palo
// con color rojo/negro y `aria-label` hablado en español («As de espadas»).

const RANK_NAMES: Record<string, string> = {
  A: 'As',
  K: 'Rey',
  Q: 'Dama',
  J: 'Jota',
  T: 'Diez',
  '10': 'Diez',
  '9': 'Nueve',
  '8': 'Ocho',
  '7': 'Siete',
  '6': 'Seis',
  '5': 'Cinco',
  '4': 'Cuatro',
  '3': 'Tres',
  '2': 'Dos',
};

const SUIT_SYMBOLS: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const SUIT_NAMES: Record<string, string> = {
  s: 'espadas',
  h: 'corazones',
  d: 'diamantes',
  c: 'tréboles',
};
const RED_SUITS = new Set(['h', 'd']);

export interface PlayingCardProps {
  /** Notación de carta del dominio: rango + palo, ej. `As`, `Td`, `7h`. */
  card: string;
  /** Sólo para `RunoutBox` antes de revelar; dentro de `RunoutBox` montado ya está revelado. */
  faceDown?: boolean;
}

interface ParsedCard {
  rank: string;
  suit: string;
}

function parseCard(card: string): ParsedCard | null {
  if (typeof card !== 'string' || card.length < 2) return null;
  const suit = card.slice(-1).toLowerCase();
  const rank = card.slice(0, -1).toUpperCase();
  if (!(suit in SUIT_SYMBOLS) || !(rank in RANK_NAMES)) return null;
  return { rank, suit };
}

export function PlayingCard({ card, faceDown = false }: PlayingCardProps) {
  if (faceDown) {
    return (
      <span className="card card--back" role="img" aria-label="Carta boca abajo" data-card="back">
        <span className="card__back-mark" aria-hidden="true">
          ?
        </span>
      </span>
    );
  }

  const parsed = parseCard(card);
  if (!parsed) {
    return (
      <span className="card card--unknown" role="img" aria-label={`Carta desconocida ${card}`}>
        <span className="card__rank">{card}</span>
      </span>
    );
  }

  const displayRank = parsed.rank === 'T' ? '10' : parsed.rank === '10' ? '10' : parsed.rank;
  const symbol = SUIT_SYMBOLS[parsed.suit];
  const colorClass = RED_SUITS.has(parsed.suit) ? 'card--red' : 'card--black';
  const label = `${RANK_NAMES[parsed.rank]} de ${SUIT_NAMES[parsed.suit]}`;

  return (
    <span className={`card ${colorClass}`} role="img" aria-label={label} data-card={card}>
      <span className="card__corner" aria-hidden="true">
        <span className="card__rank">{displayRank}</span>
        <span className="card__suit">{symbol}</span>
      </span>
      <span className="card__pip" aria-hidden="true">
        {symbol}
      </span>
      <span className="card__corner card__corner--bottom" aria-hidden="true">
        <span className="card__rank">{displayRank}</span>
        <span className="card__suit">{symbol}</span>
      </span>
    </span>
  );
}
