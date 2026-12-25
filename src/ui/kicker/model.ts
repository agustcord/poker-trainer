// Modelos de vista y helpers de formato compartidos por las pantallas Kicker (K2).
// Sin lógica de motor: solo presentación sobre los tipos de `src/game`.

import type { SourceType } from '../../engine/types';
import { codeToCard, rankText } from '../../game/deck';
import { fmt, signed } from '../../game/format';
import type { Card, LeakKey, Street, Suit, Verdict } from '../../game/types';
import type { HandLogRecord } from '../../storage/types';

export const SUIT_SYMBOL: Record<Suit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
export const SUIT_NAME: Record<Suit, string> = {
  s: 'picas',
  h: 'corazones',
  d: 'diamantes',
  c: 'tréboles',
};

export const STREET_LABEL: Record<Street, string> = {
  preflop: 'Pre-flop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
};

export function cardLabel(c: Card): string {
  return `${rankText(c.r)} de ${SUIT_NAME[c.s]}`;
}

export type KickerTab = 'jugar' | 'revisar' | 'progreso' | 'aprender';
export type KickerRoute = KickerTab | 'desafios';

export function routeFromHash(hash: string): KickerRoute {
  const clean = (hash || '').replace(/^#/, '').replace(/^\//, '');
  if (clean === 'aprender/desafios') return 'desafios';
  if (clean === 'revisar') return 'revisar';
  if (clean === 'progreso') return 'progreso';
  if (clean === 'aprender') return 'aprender';
  if (clean === 'jugar' || clean === '') return 'jugar';
  return 'jugar';
}

export function hashForRoute(route: KickerRoute): string {
  return route === 'desafios' ? '#/aprender/desafios' : `#/${route}`;
}

export function stampClass(verdict: Verdict): string {
  if (verdict === 'acierto') return 'stamp stamp--good';
  if (verdict === 'error') return 'stamp stamp--bad';
  return 'stamp stamp--mid';
}

export function verdictWord(verdict: Verdict): string {
  if (verdict === 'acierto') return 'Acierto';
  if (verdict === 'error') return 'Error';
  return 'Ajuste';
}

export function feedbackClass(verdict: Verdict): string {
  if (verdict === 'acierto') return 'v-good';
  if (verdict === 'error') return 'v-bad';
  return 'v-mid';
}

export function timelineClass(verdict: Verdict): string {
  if (verdict === 'acierto') return 'is-good';
  if (verdict === 'error') return 'is-bad';
  return 'is-mid';
}

export function netClass(n: number): string {
  return n > 0 ? 'is-win' : n < 0 ? 'is-lose' : 'is-even';
}

export function signedFmt(n: number): string {
  return signed(n);
}

export function handNumberLabel(n: number): string {
  return `Mano ${fmt(n)}`;
}

export interface ReviewDecisionItem {
  id: string;
  street: Street;
  verdict: Verdict;
  leak: LeakKey | null;
  title: string;
  text: string;
  takenLabel: string;
  recommendedLabel: string;
  equityPct: number;
  potOddsPct: number;
  seal: SourceType;
}

export interface ReviewHandItem {
  id: string;
  handNo: number;
  sample: boolean;
  heroCards: Card[];
  board: Card[];
  net: number;
  reason: string;
  headline: string;
  decisions: ReviewDecisionItem[];
}

/** Convierte un registro persistido `hand_log` en el modelo de Revisión (determinista tras recargar). */
export function reviewHandFromLog(log: HandLogRecord): ReviewHandItem {
  const board = log.board.map(codeToCard);
  const resultLabel =
    log.result === 'win'
      ? `Ganaste la mano (${signed(log.potDelta)} netos)`
      : log.result === 'lose'
        ? `Cerraste con ${signed(log.potDelta)} netos`
        : `Bote dividido (${signed(log.potDelta)} netos)`;
  return {
    id: log.handId,
    handNo: log.handNumber,
    sample: false,
    heroCards: log.heroCards.map(codeToCard),
    board,
    net: log.potDelta,
    reason: board.length === 5 ? 'showdown' : 'fold',
    headline: resultLabel,
    decisions: log.decisions.map((d, i) => ({
      id: `${log.handId}-d${i + 1}`,
      street: d.street,
      verdict: d.verdict,
      leak: d.leak,
      title: d.title,
      text: d.text,
      takenLabel: d.takenLabel,
      recommendedLabel: d.recommendedLabel,
      equityPct: d.equityPct,
      potOddsPct: d.potOddsPct,
      seal: d.seal,
    })),
  };
}

const C = (r: number, s: Suit): Card => ({ r, s });

/** Bloque de ejemplo de K: solo se muestra cuando no hay manos reales cerradas. */
export const DEMO_HANDS: readonly ReviewHandItem[] = [
  {
    id: 'demo-1',
    handNo: 1,
    sample: true,
    heroCards: [C(14, 's'), C(12, 's')],
    board: [C(14, 'd'), C(8, 's'), C(3, 's'), C(2, 'h'), C(13, 'c')],
    net: 145,
    reason: 'showdown',
    headline: 'Ganaste con pareja de ases',
    decisions: [],
  },
  {
    id: 'demo-2',
    handNo: 2,
    sample: true,
    heroCards: [C(7, 'h'), C(7, 'd')],
    board: [C(13, 's'), C(9, 'c'), C(4, 'd'), C(2, 's'), C(11, 'h')],
    net: -45,
    reason: 'fold',
    headline: 'Fold en el turn',
    decisions: [],
  },
  {
    id: 'demo-3',
    handNo: 3,
    sample: true,
    heroCards: [C(13, 'd'), C(11, 'd')],
    board: [C(12, 'c'), C(10, 's'), C(4, 'h'), C(14, 'd'), C(2, 'c')],
    net: 260,
    reason: 'showdown',
    headline: 'Ganaste con escalera al as',
    decisions: [],
  },
];

export const DEMO_DECISIONS: readonly (ReviewDecisionItem & { handId: string })[] = [
  {
    id: 'demo-d1', handId: 'demo-1', street: 'preflop', verdict: 'acierto', leak: null,
    title: 'Subida por valor',
    text: 'A♠Q♠ domina desde el botón. Subir aísla a los rivales y te da iniciativa para apostar el flop.',
    takenLabel: 'Subí a 60', recommendedLabel: 'Subir a 60', equityPct: 64, potOddsPct: 25, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d2', handId: 'demo-1', street: 'flop', verdict: 'acierto', leak: null,
    title: 'Apuesta de valor',
    text: 'Tenés top pair con kicker alto. Apostar cobra a peores ases, parejas medias y proyectos de color.',
    takenLabel: 'Aposté 60', recommendedLabel: 'Apostar 65', equityPct: 71, potOddsPct: 0, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d3', handId: 'demo-1', street: 'river', verdict: 'error', leak: 'Valor perdido',
    title: 'Valor perdido en el river',
    text: 'Con top pair y el rival sin subir, el check regala una calle de valor. Apostar cobra a manos peores que te pagan.',
    takenLabel: 'Pasé', recommendedLabel: 'Apostar 120', equityPct: 86, potOddsPct: 0, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d4', handId: 'demo-2', street: 'preflop', verdict: 'acierto', leak: null,
    title: 'Igualar barato',
    text: 'Con pareja media y posición, pagar 20 para ver el flop mantiene el bote controlado.',
    takenLabel: 'Igualé 20', recommendedLabel: 'Igualar 20', equityPct: 52, potOddsPct: 28, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d5', handId: 'demo-2', street: 'flop', verdict: 'error', leak: 'Pot odds',
    title: 'Call sin pot odds',
    text: 'Tu equity estimada (26%) no llegaba al precio del bote (29%). Pagar en un board con K quema fichas a largo plazo.',
    takenLabel: 'Igualé 35', recommendedLabel: 'Retirarse', equityPct: 26, potOddsPct: 29, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d6', handId: 'demo-2', street: 'turn', verdict: 'acierto', leak: null,
    title: 'Fold correcto',
    text: 'Seguir pagando sin mejorar no era rentable: 18% de equity contra un precio del 24%. Buen fold, sin culpa.',
    takenLabel: 'Me retiré', recommendedLabel: 'Retirarse', equityPct: 18, potOddsPct: 24, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d7', handId: 'demo-3', street: 'preflop', verdict: 'acierto', leak: null,
    title: 'Check gratis',
    text: 'Desde la ciega grande nadie subió: ver el flop gratis con K♦J♦ es estándar. No hay que inflar el bote fuera de posición.',
    takenLabel: 'Pasé', recommendedLabel: 'Pasar', equityPct: 34, potOddsPct: 0, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d8', handId: 'demo-3', street: 'turn', verdict: 'acierto', leak: null,
    title: 'Subida con la escalera',
    text: 'La A completa tu escalera al as. Subir cobra a pares, dobles parejas y proyectos; el rival paga con manos peores.',
    takenLabel: 'Subí a 180', recommendedLabel: 'Subir a 180', equityPct: 93, potOddsPct: 20, seal: 'regla_probabilidad',
  },
];
