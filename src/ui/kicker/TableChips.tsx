// Kicker R6 — fichas dibujadas sobre el tapete (sin imágenes externas ni aleatoriedad).
// `decomposeChips` y `capsFor` son puros y deterministas: descomponen un monto en fichas
// [1000, 500, 100, 20, 5] de forma codiciosa descendente, y fijan el tope de discos según
// viewport. Cada pila se topea y, si el monto no queda representado, se agrega una pastilla
// numérica para no perder fidelidad. El monto real siempre vive en `data-amount` y el texto
// accesible en el asiento / rótulo del bote: las fichas son refuerzo visual y van `aria-hidden`.

import { useEffect, useState } from 'react';
import { totalCommitted } from '../../game/betting';
import { fmt } from '../../game/format';
import type { GameState } from '../../game/types';
import { TESTID, seatChips } from '../dataTestIds';

export const CHIP_DENOMS = [1000, 500, 100, 20, 5] as const;
export type ChipDenom = (typeof CHIP_DENOMS)[number];

/** Topes de discos por pila, según viewport (móvil 3/4, escritorio 5/7). */
export interface ChipCaps {
  readonly seat: number;
  readonly pot: number;
}

/** Helper puro: dispositivo móvil (≤720px) → 3 discos por asiento y 4 en el bote. */
export function capsFor(isMobile: boolean): ChipCaps {
  return isMobile ? { seat: 3, pot: 4 } : { seat: 5, pot: 7 };
}

/** Topes de escritorio, conservados como constantes públicas para consumidores existentes. */
export const SEAT_CHIP_CAP = capsFor(false).seat;
export const POT_CHIP_CAP = capsFor(false).pot;

const MOBILE_QUERY = '(max-width:720px)';

/** Suscripción al breakpoint de mesa; sin `matchMedia` (SSR/tests) cae a escritorio. */
export function useChipCaps(): ChipCaps {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(MOBILE_QUERY).matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(MOBILE_QUERY);
    const onChange = (ev: MediaQueryListEvent) => setIsMobile(ev.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return capsFor(isMobile);
}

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
  // R7-C3: toda apuesta de asiento (>0) expone su monto en pastilla visible >=12px,
  // no sólo cuando la pila se topea; el bote conserva el criterio R6 (sólo al topearse).
  const needsPill = amount > 0 && (layout === 'seat' || full.length > cap || chipSum(shown) < amount);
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
  const { seat: cap } = useChipCaps();
  return <ChipStack amount={amount} cap={cap} testId={seatChips(seat)} layout="seat" />;
}

/** Pila del bote: se monta junto al rótulo del bote, dentro de `.table-meta`. */
export function TableChips({ game }: { game: GameState }) {
  const { pot: cap } = useChipCaps();
  return <ChipStack amount={totalCommitted(game)} cap={cap} testId={TESTID.potChips} layout="pot" />;
}
