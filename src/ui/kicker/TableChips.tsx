// Kicker R6 — fichas dibujadas sobre el tapete (sin imágenes externas ni aleatoriedad).
// `decomposeChips` es puro y determinista: descompone un monto en fichas [1000, 500, 100, 20, 5]
// de forma codiciosa descendente. Cada pila se topea (5 discos por asiento, 7 en el bote) y, si el
// monto no queda representado, se agrega una pastilla numérica para no perder fidelidad.
// El monto real siempre vive en `data-amount` y el texto accesible en el asiento / rótulo del bote:
// las fichas son refuerzo visual y van `aria-hidden`.

import { totalCommitted } from '../../game/betting';
import { fmt } from '../../game/format';
import type { GameState } from '../../game/types';
import { TESTID, seatChips } from '../dataTestIds';

export const CHIP_DENOMS = [1000, 500, 100, 20, 5] as const;
export type ChipDenom = (typeof CHIP_DENOMS)[number];

/** Tope de discos por pila: apuesta de un asiento y bote central. */
export const SEAT_CHIP_CAP = 5;
export const POT_CHIP_CAP = 7;

/** Etiqueta corta del disco (el valor sigue disponible en `data-value`). */
const CHIP_TEXT: Readonly<Record<number, string>> = {
  1000: '1k',
  500: '500',
  100: '100',
  20: '20',
  5: '5',
};

/**
 * Descompone `amount` en fichas de [1000, 500, 100, 20, 5], de mayor a menor.
 * Determinista y sin azar; `cap` corta la pila sin alterar el orden.
 */
export function decomposeChips(amount: number, cap: number = Number.POSITIVE_INFINITY): ChipDenom[] {
  const out: ChipDenom[] = [];
  let left = Math.max(0, Math.floor(Number(amount) || 0));
  for (const denom of CHIP_DENOMS) {
    while (left >= denom && out.length < cap) {
      out.push(denom);
      left -= denom;
    }
  }
  return out;
}

function chipSum(chips: readonly number[]): number {
  return chips.reduce((acc, n) => acc + n, 0);
}

interface ChipStackProps {
  amount: number;
  cap: number;
  testId: string;
  layout: 'seat' | 'pot';
}

function ChipStack({ amount, cap, testId, layout }: ChipStackProps) {
  const full = decomposeChips(amount);
  const shown = full.slice(0, cap);
  const needsPill = amount > 0 && (full.length > cap || chipSum(shown) < amount);
  const pill = needsPill ? <span className="chip-pill">{fmt(amount)}</span> : null;
  const discs = shown.map((denom, i) => (
    <span key={`${denom}-${i}`} className={`chip chip--${denom}`} data-value={denom}>
      <span className="chip__value">{CHIP_TEXT[denom]}</span>
    </span>
  ));
  return (
    <div
      className={`${layout}-chips`}
      data-testid={testId}
      data-amount={amount}
      data-chips={shown.length}
      aria-hidden="true"
    >
      {/* En la pila vertical la pastilla va arriba y sólo el disco superior muestra su valor. */}
      {layout === 'seat' ? pill : null}
      {discs}
      {layout === 'pot' ? pill : null}
    </div>
  );
}

/** Pila de fichas de un asiento: se monta dentro de `.seat` para anclarse a su pod. */
export function SeatChips({ seat, amount }: { seat: number; amount: number }) {
  return <ChipStack amount={amount} cap={SEAT_CHIP_CAP} testId={seatChips(seat)} layout="seat" />;
}

/** Pila del bote: se monta junto al rótulo del bote, dentro de `.table-meta`. */
export function TableChips({ game }: { game: GameState }) {
  return <ChipStack amount={totalCommitted(game)} cap={POT_CHIP_CAP} testId={TESTID.potChips} layout="pot" />;
}
