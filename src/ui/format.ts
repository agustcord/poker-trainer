// T6 (ani-frontend) — Wrappers puros de formato para la UI.
// Re-exporta los formateadores deterministas del motor (sin ICU) y arma las variables de
// interpolación que exige `src/content/copy/format.ts` (tokens: {equity} {potOdds} {spr} {fe} {bet}).

import { formatBB, formatPct } from '../engine/metrics';
import { interpolateCopy, type CopyVars } from '../content/copy/format';
import type { Spot } from '../domain/types';

export { formatBB, formatPct };
export type { CopyVars };

/**
 * Variables de plantilla para un spot: los números SIEMPRE salen del motor/datos del nodo.
 * - `equityOverride` permite usar la equity del `ProfileAdjustment` cuando hay perfil activo.
 * - `{fe}` sale de `spot.foldEquityAssumption.feBreakeven` cuando el nodo la declara.
 * - `{bet}` sale del riesgo declarado (`foldEquityAssumption.riskBB`) o del monto de la apuesta mayor.
 */
export function copyVarsForSpot(spot: Spot, equityOverride?: number): CopyVars {
  const equity = equityOverride ?? spot.equity;
  const fe = spot.foldEquityAssumption;
  const betSourceBB = fe
    ? fe.riskBB
    : (spot.buttonOutcomes.find((o) => o.button === 'bet75' && o.pokerAmountBB !== undefined) ??
        spot.buttonOutcomes.find((o) => o.button === 'bet33' && o.pokerAmountBB !== undefined))?.pokerAmountBB;
  const vars: CopyVars = {
    equityPct: formatPct(equity),
    potOddsPct: formatPct(spot.potOddsRequired),
    spr: formatBB(spot.spr),
  };
  if (fe) vars.fePct = formatPct(fe.feBreakeven);
  if (betSourceBB !== undefined) vars.betBB = `${formatBB(betSourceBB)} bb`;
  return vars;
}

/** Interpola una plantilla de `rules.es.ts` con los números del spot (nunca deja llaves crudas). */
export function interpolateForSpot(template: string, spot: Spot, equityOverride?: number): string {
  return interpolateCopy(template, copyVarsForSpot(spot, equityOverride));
}
