// Modelos de vista y helpers de formato compartidos por las pantallas Kicker (K2).
// Sin lógica de motor: solo presentación sobre los tipos de `src/game`.

import type { SourceType } from '../../engine/types';
import { codeToCard, rankText } from '../../game/deck';
import { fmt, signed } from '../../game/format';
import type { Lesson } from '../../game/lessons';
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
  preflop: 'Antes',
  flop: 'Tres comunes',
  turn: 'Cuarta común',
  river: 'Quinta común',
};

/**
 * Etiquetas llanas para mostrar en la UI del currículo. `CURRICULUM_LESSONS[i].title`
 * permanece intacto en datos (contrato `TITLE_COPY`); acá sólo se traduce lo visible
 * para quien arranca sin vocabulario técnico.
 */
export const PLAIN_LESSON_LABEL: Readonly<Record<string, string>> = {
  'u1-l1-manos-y-posicion': 'Qué manos jugar según tu asiento',
  'u1-l2-apertura-por-posicion': 'Cuánto subir al entrar según tu asiento',
  'u1-l3-defensa-y-3bet': 'Cuándo igualar o resubir a una subida',
  'u2-l4-pot-odds': 'Cuándo conviene igualar',
  'u2-l5-outs-y-equity': 'Cartas que te ayudan y cuánto valen',
  'u2-l6-spr-y-compromiso': 'Cuánto quedan tus fichas respecto del bote',
  'u3-l7-rango-y-textura': 'Cuánto apostar según las cartas comunes',
  'u3-l8-cbet-valor-y-bluff': 'Cuándo seguir apostando tras abrir',
  'u3-l9-defensa-postflop': 'Cómo responder a una apuesta rival',
  'u3-l10-turn-y-river-acotado': 'Qué cambia en la cuarta y quinta común',
  'u4-l11-calling-station': 'Rival que iguala de más',
  'u4-l12-nit': 'Rival muy cerrado',
};

/** Título llano de una lección; respeta `lesson.title` si no tiene traducción visible. */
export function displayTitle(lesson: Pick<Lesson, 'id' | 'title'>): string {
  return PLAIN_LESSON_LABEL[lesson.id] ?? lesson.title;
}

/**
 * Última capa de limpieza en la UI: los textos del motor/coach pueden llegar con
 * jerga inglesa incrustada (`All-in`, `showdown`, `flop`). Se traduce al mostrar,
 * sin tocar los datos ni los contratos de `src/game`.
 */
const PLAIN_VISIBLE_TERMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bcalling station\b/gi, 'rival que iguala de más'],
  [/\bpostflop\b/gi, 'después de las comunes'],
  [/\bshowdown\b/gi, 'destape'],
  [/\bpre-flop\b/gi, 'antes de las comunes'],
  [/\bpot odds\b/gi, 'precio del bote'],
  [/\ball-in\b/gi, 'todo'],
  [/\bstack\b/gi, 'fichas'],
  [/\bflop\b/gi, 'tres comunes'],
  [/\bturn\b/gi, 'cuarta común'],
  [/\briver\b/gi, 'quinta común'],
  [/\bboard\b/gi, 'cartas comunes'],
  [/\b3-bet\b/gi, 'resubida'],
  [/\bc-bet\b/gi, 'seguir apostando'],
  [/\bouts\b/gi, 'cartas que ayudan'],
  [/\bequity\b/gi, 'probabilidad de ganar'],
  [/\bSPR\b/g, 'fichas respecto del bote'],
  [/\bnit\b/gi, 'rival muy cerrado'],
];

export function plainVisible(text: string | null | undefined): string {
  if (!text) return '';
  let out = text;
  for (const [re, plain] of PLAIN_VISIBLE_TERMS) {
    out = out.replace(re, (match) =>
      match[0] === match[0].toUpperCase() ? plain.charAt(0).toUpperCase() + plain.slice(1) : plain,
    );
  }
  return out;
}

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

/** Traducción llana de conceptos internos del coach para no mostrar jerga en UI. */
export function plainConcept(concept: string): string {
  const map: Record<string, string> = {
    'Pot odds': 'Precio del bote',
    'Equidad': 'Probabilidad de ganar',
  };
  return map[concept] ?? concept;
}

/** Labels llanos de fugas conservando intactas las claves internas de `LeakKey`. */
export const LEAK_LABEL_PLAIN: Record<LeakKey, string> = {
  'Pot odds': 'Pagar sin buen precio',
  'Fold de más': 'Retirarse de más',
  'Valor perdido': 'Dejar de cobrar valor',
  'Farol sin plan': 'Farol sin respaldo',
};

export function plainLeakLabel(leak: LeakKey | null): string {
  return leak ? (LEAK_LABEL_PLAIN[leak] ?? leak) : '';
}

export const LEAK_TEXT_PLAIN: Record<LeakKey, string> = {
  'Pot odds': 'Pagaste apuestas cuyo precio no compensaba tu probabilidad de ganar.',
  'Fold de más': 'Te retiraste en situaciones donde tu probabilidad justificaba seguir.',
  'Valor perdido': 'Dejaste de apostar con manos fuertes y regalaste chances de cobrar.',
  'Farol sin plan': 'Pusiste fichas de más con poco respaldo de mano o proyecto.',
};

export function bannerVerdictLabel(verdict: Verdict): string {
  if (verdict === 'acierto') return 'Bien jugada';
  if (verdict === 'ajuste') return 'Se puede mejorar';
  return 'A corregir';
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
    headline: 'Te retiraste en la cuarta común',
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
    title: 'Bien: subiste con mano fuerte',
    text: 'A♠Q♠ es una mano fuerte desde el botón. Subir achica la mesa y te da iniciativa para las tres primeras cartas comunes.',
    takenLabel: 'Subí a 60', recommendedLabel: 'Subir a 60', equityPct: 64, potOddsPct: 25, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d2', handId: 'demo-1', street: 'flop', verdict: 'acierto', leak: null,
    title: 'Bien: apostaste para cobrar',
    text: 'Tenés par de ases con la mejor carta de apoyo. Apostar cobra fichas a manos peores que te siguen.',
    takenLabel: 'Aposté 60', recommendedLabel: 'Apostar 65', equityPct: 71, potOddsPct: 0, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d3', handId: 'demo-1', street: 'river', verdict: 'error', leak: 'Valor perdido',
    title: 'Dejaste de cobrar con buena mano',
    text: 'Tu mano ganaba el 86% de las veces y nadie había apostado. Pasar regaló fichas que manos peores te habrían pagado.',
    takenLabel: 'Pasé', recommendedLabel: 'Apostar 120', equityPct: 86, potOddsPct: 0, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d4', handId: 'demo-2', street: 'preflop', verdict: 'acierto', leak: null,
    title: 'Bien: pagaste con buen precio',
    text: 'Con un par medio y buena posición, poner 20 para ver las tres primeras cartas comunes mantuvo el bote chico y controlado.',
    takenLabel: 'Igualé 20', recommendedLabel: 'Igualar 20', equityPct: 52, potOddsPct: 28, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d5', handId: 'demo-2', street: 'flop', verdict: 'error', leak: 'Pot odds',
    title: 'Pagaste caro para tus chances',
    text: 'Tu probabilidad de ganar (26%) era menor que el 29% que pedía el precio del bote. Pagar ahí pierde fichas a la larga.',
    takenLabel: 'Igualé 35', recommendedLabel: 'Retirarse', equityPct: 26, potOddsPct: 29, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d6', handId: 'demo-2', street: 'turn', verdict: 'acierto', leak: null,
    title: 'Bien: te retiraste a tiempo',
    text: 'Con 18% de probabilidad de ganar y un precio del 24%, retirarte ahorró fichas. Buena decisión, sin culpa.',
    takenLabel: 'Me retiré', recommendedLabel: 'Retirarse', equityPct: 18, potOddsPct: 24, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d7', handId: 'demo-3', street: 'preflop', verdict: 'acierto', leak: null,
    title: 'Bien: viste la mesa gratis',
    text: 'Desde la ciega grande nadie subió: ver las tres comunes sin poner más fichas con K♦J♦ era lo correcto.',
    takenLabel: 'Pasé', recommendedLabel: 'Pasar', equityPct: 34, potOddsPct: 0, seal: 'regla_probabilidad',
  },
  {
    id: 'demo-d8', handId: 'demo-3', street: 'turn', verdict: 'acierto', leak: null,
    title: 'Bien: subiste con la escalera',
    text: 'Completaste escalera al as y estabas muy por delante (93%). Subir cobra a parejas y proyectos rivales.',
    takenLabel: 'Subí a 180', recommendedLabel: 'Subir a 180', equityPct: 93, potOddsPct: 20, seal: 'regla_probabilidad',
  },
];
