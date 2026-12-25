// Helpers de formato numérico de la mesa (portados de Kicker `App.jsx` L53–60).

import { BB } from './types';

export const round5 = (n: number): number => Math.max(5, Math.round(n / 5) * 5);

export const fmt = (n: number): string => {
  const v = Math.round(Math.abs(Number(n) || 0));
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

export const signed = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`;

export const fmtBB = (n: number): string =>
  `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n / BB).toFixed(1).replace('.', ',')} BB`;

export const pct = (v: number): string => `${Math.round(v * 100)}%`;
