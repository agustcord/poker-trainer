// Mesa Kicker completa: fieltro ovalado amplio, 4 asientos con retratos, bote y board protagonista.

import { totalCommitted } from '../../game/betting';
import { fmt } from '../../game/format';
import { HERO, SEATS, type GameState } from '../../game/types';
import { TESTID } from '../dataTestIds';
import { BoardRow } from './KickerCard';
import { Seat } from './Seat';
import { STREET_LABEL } from './model';

export interface PokerTableProps {
  game: GameState;
}

export function PokerTable({ game }: PokerTableProps) {
  const pot = totalCommitted(game);
  const complete = game.phase === 'complete';
  const street = STREET_LABEL[game.street] || game.street;
  const heroStack = game.players[HERO].stack;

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
      <div className="table-center">
        <div className="table-meta">
          <span className="street-chip">{street}</span>
          <span className="pot-chip" data-testid={TESTID.potAmount}>
            Bote {fmt(pot)}
          </span>
          {complete && game.result && (
            <span className="table-result-chip">{game.result.heroWon > 0 ? 'Bote ganado' : 'Mano cerrada'}</span>
          )}
        </div>
        <BoardRow board={game.community} size="board" placeholderCount={5} />
      </div>
    </div>
  );
}
