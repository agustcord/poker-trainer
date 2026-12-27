// Mesa Kicker completa: fieltro ovalado proporcionado (1,85:1), 4 asientos con retratos, bote con
// fichas dibujadas, board protagonista y botón de dealer único apoyado sobre el tapete.

import { totalCommitted } from '../../game/betting';
import { fmt } from '../../game/format';
import { HERO, SEATS, type GameState } from '../../game/types';
import { TESTID } from '../dataTestIds';
import { BoardRow } from './KickerCard';
import { Seat } from './Seat';
import { TableChips } from './TableChips';
import { STREET_LABEL } from './model';

const DEALER_POSITION = ['hero', 'left', 'top', 'right'] as const;

export interface PokerTableProps {
  game: GameState;
}

export function PokerTable({ game }: PokerTableProps) {
  const pot = totalCommitted(game);
  const complete = game.phase === 'complete';
  const street = STREET_LABEL[game.street] || game.street;
  const heroStack = game.players[HERO].stack;
  const dealerName = SEATS[game.dealer]?.name ?? '';
  const dealerPosition = DEALER_POSITION[game.dealer] ?? 'top';

  return (
    <div
      className="poker-table"
      role="group"
      aria-label={`Mesa de póker, mano ${game.handNo}, ${street}`}
      data-hand-number={game.handNo}
      data-hero-stack={heroStack}
      data-phase={game.phase}
    >
      <div className="felt" aria-hidden="true" />
      {SEATS.map((s) => (
        <Seat key={s.seat} game={game} seat={s.seat} />
      ))}
      <span
        className={`felt-dealer felt-dealer--${dealerPosition}`}
        data-testid={TESTID.dealerButton}
        data-dealer={game.dealer}
        title={`Botón de ${dealerName}`}
        aria-label={`Botón de dealer: ${dealerName}`}
      >
        D
      </span>
      <div className="table-center">
        <div className="table-meta">
          <span className="street-chip">{street}</span>
          <span className="pot-chip" data-testid={TESTID.potAmount}>
            Bote {fmt(pot)}
          </span>
          <TableChips game={game} />
          {complete && game.result && (
            <span className="table-result-chip">{game.result.heroWon > 0 ? 'Bote ganado' : 'Mano cerrada'}</span>
          )}
        </div>
        <BoardRow board={game.community} size="board" placeholderCount={5} />
      </div>
    </div>
  );
}
