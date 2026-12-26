// Coach de mesa de Kicker (portado de `App.jsx` L46–51 y L546–705) alimentado por la equidad
// determinista de `equityTable.ts`. El veredicto es POR DECISIÓN (acción tomada vs recomendada),
// nunca por el resultado de la mano: invertir el ganador no cambia veredicto, fuga ni estrellas.

import { EQUITY_CI95_LABEL, EQUITY_CI95_PP, EQUITY_DISCLAIMER, EQUITY_ITERATIONS, estimateEquityTable } from './equityTable';
import { bestRaiseTo, totalCommitted } from './betting';
import { fmt } from './format';
import { ASSUMPTION_SEAL, TABLE_ADVICE_SEAL, sealLabel } from './seals';
import { eqSeedFor } from './seeds';
import { HERO, type ActionType, type GameState, type LeakKey, type Verdict } from './types';

export interface LeakDefinition {
  label: string;
  short: string;
  lesson: string;
  text: string;
}

/** Las 4 fugas de sesión de Kicker (K L46–51), con la lección sugerida de Kicker. */
export const LEAKS: Record<LeakKey, LeakDefinition> = {
  'Pot odds': {
    label: 'Pagar sin pot odds',
    short: 'Pot odds',
    lesson: 'pot-odds',
    text: 'Igualaste apuestas cuyo precio no compensaba tu equidad estimada.',
  },
  'Valor perdido': {
    label: 'Valor perdido',
    short: 'Valor perdido',
    lesson: 'valor',
    text: 'Dejaste de apostar con manos rentables y regalaste calles para cobrar.',
  },
  'Fold de más': {
    label: 'Foldear de más',
    short: 'Fold de más',
    lesson: 'pot-odds',
    text: 'Te retiraste en spots donde tu equidad justificaba seguir.',
  },
  'Farol sin plan': {
    label: 'Farol sin plan',
    short: 'Farol sin plan',
    lesson: 'farol',
    text: 'Invertiste fichas con poco respaldo de valor o de proyecto.',
  },
};

/** Los 3 descargos de Kicker: criterio didáctico (ver `notGto`), bots heurísticos y equidad estimada. */
export const COACH_DISCLAIMERS = {
  notGto: 'Criterio didáctico con reglas y umbrales: no es GTO ni una salida de solver.',
  bots: 'Bots heurísticos locales. No son jugadores reales.',
  equity: EQUITY_DISCLAIMER,
} as const;

/** Supuesto declarado del consejo: rango aleatorio / heads-up, con el margen de la estimación. */
export const COACH_ASSUMPTION_TEXT =
  'Supuesto declarado: los rivales juegan manos al azar y la equidad es una estimación (±4 pp), no un cálculo exacto.';

export interface Advice {
  action: ActionType;
  label: string;
  sizing: number | null;
  sizingVerb: string;
  concept: string;
  reason: string;
  equity: number;
  equityPct: number;
  potOdds: number;
  potOddsPct: number;
  toCall: number;
  pot: number;
  opp: number;
  allInCall: boolean;
  iterations: number;
  ci95Pp: number;
  ci95Label: string;
  seal: typeof TABLE_ADVICE_SEAL;
  sealLabel: string;
  assumptionSeal: typeof ASSUMPTION_SEAL;
  assumptionSealLabel: string;
  assumptionText: string;
  disclaimer: string;
}

/** Sello de procedencia del consejo de mesa: `Regla + probabilidad`. */
export function sealForAdvice(): typeof TABLE_ADVICE_SEAL {
  return TABLE_ADVICE_SEAL;
}

/** Consejo de mesa para el asiento indicado (por defecto el héroe). Determinista y memoizable. */
export function getAdvice(g: GameState, seat: number = HERO): Advice {
  const p = g.players[seat];
  const opp = Math.max(1, g.players.filter((q) => q.seat !== seat && !q.folded).length);
  const toCall = Math.max(0, g.currentBet - p.bet);
  const pot = totalCommitted(g);
  const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;
  const equity = estimateEquityTable({
    hole: p.hole,
    board: g.community,
    numOpp: opp,
    iterations: EQUITY_ITERATIONS,
    seed: eqSeedFor(g.seed, g.street, seat),
  });
  const eq = Math.round(equity * 100);
  const po = Math.round(potOdds * 100);
  const headsUp = opp === 1;
  const maxTo = p.bet + p.stack;
  const canRaise = maxTo > g.currentBet;
  let action: ActionType = 'check';
  let sizing: number | null = null;
  let sizingVerb = '';
  let reason = '';
  let concept = '';
  const strongThreshold = headsUp ? 0.64 : opp === 2 ? 0.52 : 0.44;
  const valueThreshold = headsUp ? 0.59 : opp === 2 ? 0.47 : 0.4;
  const openThreshold = g.street === 'preflop' ? (headsUp ? 0.58 : opp === 2 ? 0.46 : 0.38) : valueThreshold;

  if (toCall === 0) {
    if (canRaise && equity >= openThreshold) {
      action = 'raise';
      if (g.street === 'preflop') {
        sizing = bestRaiseTo(g, p, Math.max(pot, g.bb * 2), 1.0);
        sizingVerb = 'Subir a';
        concept = 'Subida por valor';
        reason = `Con ${eq}% de equidad estimada frente a ${opp} rival${opp > 1 ? 'es' : ''}, tienes valor suficiente para subir. Un tamaño de ${fmt(sizing)} cobra a manos peores y le quita el flop gratis a los proyectos.`;
      } else {
        const frac = g.street === 'river' ? 0.68 : 0.55;
        sizing = bestRaiseTo(g, p, Math.max(pot, g.bb * 2), frac);
        sizingVerb = 'Apostar';
        concept = 'Apuesta por valor';
        reason = `Con ${eq}% de equidad estimada frente a ${opp} rival${opp > 1 ? 'es' : ''}, apostar es rentable. Un tamaño de ${fmt(sizing)} (≈ ${Math.round(frac * 100)}% del bote) cobra a manos peores y a proyectos.`;
      }
    } else {
      action = 'check';
      concept = 'Control de bote';
      if (g.street === 'preflop') {
        reason = `Estás en la ciega grande y nadie subió: ver el flop es gratis. Con ${eq}% de equidad frente a ${opp} rival${opp > 1 ? 'es' : ''} no hace falta inflar el bote.`;
      } else {
        reason = `Sin apuesta previa y con ${eq}% de equidad (${opp} rival${opp > 1 ? 'es' : ''}), no hay valor suficiente para apostar. Pasa y controla el bote.`;
      }
    }
  } else {
    const allInCall = p.stack <= toCall;
    if (equity < potOdds + 0.01) {
      action = 'fold';
      concept = 'Pot odds';
      reason = `Tu equidad estimada (${eq}%) queda por debajo del precio del bote (${po}%). Pagar ${fmt(Math.min(toCall, p.stack))} pierde fichas a largo plazo: retírate.`;
    } else if (!allInCall && canRaise && equity >= strongThreshold) {
      action = 'raise';
      const frac = g.street === 'river' ? 0.72 : g.street === 'preflop' ? 0.8 : 0.62;
      sizing = bestRaiseTo(g, p, pot + toCall, frac);
      sizingVerb = 'Subir a';
      concept = 'Subida por valor';
      reason = `Tu equidad (${eq}%) no solo paga el precio del bote (${po}%): supera el umbral de valor frente a ${opp} rival${opp > 1 ? 'es' : ''}. Sube a ${fmt(sizing)} para cobrarle a proyectos y manos peores.`;
    } else {
      action = 'call';
      concept = 'Pot odds';
      const callAmt = Math.min(toCall, p.stack);
      if (allInCall) {
        reason = `Tu equidad (${eq}%) supera el precio del bote (${po}%). No quedan fichas para subir: igualar all-in por ${fmt(callAmt)} es rentable.`;
      } else {
        reason = `Tu equidad (${eq}%) supera el precio del bote (${po}%): igualar ${fmt(callAmt)} es rentable a largo plazo. No llegas al umbral para subir por valor, así que controla el tamaño del bote.`;
      }
    }
  }

  let label = '';
  if (action === 'fold') label = 'Retirarse';
  else if (action === 'check') label = 'Pasar';
  else if (action === 'call') label = `Igualar ${fmt(Math.min(toCall, p.stack))}`;
  else label = `${sizingVerb} ${fmt(sizing as number)}`;

  return {
    action,
    label,
    sizing,
    sizingVerb,
    concept,
    reason,
    equity,
    equityPct: eq,
    potOdds,
    potOddsPct: po,
    toCall,
    pot,
    opp,
    allInCall: toCall > 0 && p.stack <= toCall,
    iterations: EQUITY_ITERATIONS,
    ci95Pp: EQUITY_CI95_PP,
    ci95Label: EQUITY_CI95_LABEL,
    seal: sealForAdvice(),
    sealLabel: sealLabel(TABLE_ADVICE_SEAL),
    assumptionSeal: ASSUMPTION_SEAL,
    assumptionSealLabel: sealLabel(ASSUMPTION_SEAL),
    assumptionText: COACH_ASSUMPTION_TEXT,
    disclaimer: COACH_DISCLAIMERS.equity,
  };
}

export interface DecisionEvaluation {
  verdict: Verdict;
  title: string;
  text: string;
  leak: LeakKey | null;
  takenShort: ActionType;
  takenLabel: string;
  coachLine: string;
  seal: typeof TABLE_ADVICE_SEAL;
  assumptionSeal: typeof ASSUMPTION_SEAL;
}

/**
 * Evalúa una decisión del héroe comparando la acción tomada con la recomendada.
 * Depende solo de (acción tomada, monto, consejo, estado en el momento de decidir): no mira
 * `g.result` ni el resultado de la mano (anti-resulting).
 */
export function evaluateDecision(
  g: GameState,
  taken: ActionType,
  amount: number,
  advice: Advice,
): DecisionEvaluation {
  const p = g.players[HERO];
  const toCall = Math.max(0, g.currentBet - p.bet);
  const eq = advice.equityPct;
  const po = advice.potOddsPct;
  const takenShort = taken;
  let takenLabel = '';
  if (taken === 'fold') takenLabel = 'Me retiré';
  else if (taken === 'check') takenLabel = 'Pasé';
  else if (taken === 'call') {
    const amt = Math.min(toCall, p.stack);
    takenLabel = amt >= p.stack && amt > 0 ? `All-in ${fmt(amt)}` : `Igualé ${fmt(amt)}`;
  } else {
    takenLabel = g.street === 'preflop' || toCall > 0 ? `Subí a ${fmt(amount)}` : `Aposté ${fmt(amount)}`;
  }
  let verdict: Verdict = 'ajuste';
  let title = 'Jugada distinta, sin pérdida clara';
  let text = `Tu mano tiene ${eq}% de probabilidad de ganar y tu jugada difiere de la sugerida, pero no regala fichas de forma clara.`;
  let leak: LeakKey | null = null;
  const coachLine = `Mejor opción: ${advice.label}`;
  const rec = advice.action;

  if (takenShort === rec) {
    verdict = 'acierto';
    if (rec === 'raise') {
      title = g.street === 'preflop' || toCall > 0 ? 'Bien: subiste con mano fuerte' : 'Bien: apostaste para cobrar';
      if (advice.sizing && Math.abs(amount - advice.sizing) / Math.max(1, advice.sizing) > 0.4) {
        text = `Tu mano tiene ${eq}% de probabilidad de ganar y tu jugada cobra a manos peores. Apostaste un monto distinto al sugerido, pero la idea es buena.`;
      } else {
        text = `Tu mano tiene ${eq}% de probabilidad de ganar, un buen respaldo. Cobrás fichas a manos peores y apurás a los proyectos.`;
      }
    } else if (rec === 'call') {
      title = advice.allInCall ? 'Bien: pagaste todo con ventaja' : 'Bien: pagaste con buen precio';
      text = `Tu mano tiene ${eq}% de chances de ganar y seguir te pedía al menos ${po}%. Como supera ese precio, pagar gana fichas a la larga.`;
    } else if (rec === 'check') {
      title = g.street === 'preflop' && toCall === 0 ? 'Bien: viste la mesa gratis' : 'Bien: cuidaste el bote';
      text =
        toCall === 0 && g.street === 'preflop'
          ? `Nadie subió en tu ciega y tu mano tiene ${eq}% de probabilidad de ganar. Pasar sin poner fichas era lo correcto.`
          : `Con ${eq}% de probabilidad de ganar y sin apuesta rival, pasar evita agrandar el bote con mano modesta.`;
    } else {
      title = 'Bien: te retiraste a tiempo';
      text = `Tu probabilidad de ganar (${eq}%) era menor que el ${po}% que pedía el precio del bote. Retirarte ahorra fichas.`;
    }
  } else if (rec === 'check' && takenShort === 'raise') {
    if (eq < 36 && g.street !== 'preflop') {
      verdict = 'error';
      leak = 'Farol sin plan';
      title = 'Apostaste fuerte sin mano para bancarlo';
      text = `Tu mano solo tiene ${eq}% de probabilidad de ganar y no respalda una apuesta tan grande. Pasar controlaba el bote sin arriesgar de más.`;
    } else {
      verdict = 'ajuste';
      title = 'Jugada discutible, no grave';
      text = `Tu mano tiene ${eq}% de probabilidad de ganar: pasar era más seguro, pero apostar se defiende si tenés un plan claro para las próximas rondas.`;
    }
  } else if (rec === 'check' && takenShort === 'fold') {
    verdict = 'error';
    leak = 'Fold de más';
    title = 'Te fuiste cuando pasar era gratis';
    text = `Nadie te pidió fichas para seguir y pasar no costaba nada. Al retirarte con ${eq}% de probabilidad de ganar regalaste tu chance de pelear el bote.`;
  } else if (rec === 'fold' && (takenShort === 'call' || takenShort === 'raise')) {
    verdict = 'error';
    leak = takenShort === 'call' ? 'Pot odds' : 'Farol sin plan';
    title = takenShort === 'call' ? 'Pagaste caro para tus chances' : 'Subiste sin mano para bancarlo';
    text =
      takenShort === 'call'
        ? `Tu mano tiene ${eq}% de probabilidad de ganar y seguir te pedía al menos ${po}%. Igualar con precio desfavorable pierde fichas a la larga.`
        : `Tu mano tiene ${eq}% de probabilidad de ganar y el precio pedía ${po}%. Subir aquí arriesga mucho sin respaldo suficiente.`;
  } else if (rec === 'call' && takenShort === 'fold') {
    verdict = 'error';
    leak = 'Fold de más';
    title = 'Te fuiste cuando podías seguir barato';
    text = `Tu mano tiene ${eq}% de chances de ganar y seguir te pedía al menos ${po}%. Como superabas ese precio, retirarte regaló valor.`;
  } else if (rec === 'call' && takenShort === 'raise') {
    verdict = 'ajuste';
    title = 'Subida agresiva, no grave';
    text = `Tu ${eq}% de probabilidad de ganar alcanzaba para igualar el precio de ${po}%, pero no para subir por valor. Inflar el bote con mano media arriesga de más.`;
  } else if (rec === 'raise' && takenShort === 'check') {
    verdict = 'error';
    leak = 'Valor perdido';
    title = 'Dejaste de cobrar con buena mano';
    text = `Con ${eq}% de probabilidad de ganar tu mano estaba por delante y podía cobrar. Pasar dejó sobre la mesa las fichas que manos peores te habrían pagado.`;
  } else if (rec === 'raise' && takenShort === 'call') {
    verdict = 'ajuste';
    title = 'Pagaste, pero podías cobrar más';
    text = `Igualar es aceptable con ${eq}% de probabilidad de ganar, pero tu mano daba para subir y cobrar más a manos peores. No es un error grave.`;
  } else if (rec === 'raise' && takenShort === 'fold') {
    verdict = 'error';
    leak = 'Fold de más';
    title = 'Te fuiste con una mano fuerte';
    text = `Tu probabilidad de ganar (${eq}%) daba para apostar o subir y cobrar valor. Al retirarte entregaste un bote que podías pelear con ventaja.`;
  } else {
    verdict = 'ajuste';
  }
  return {
    verdict,
    title,
    text,
    leak,
    takenShort,
    takenLabel,
    coachLine,
    seal: TABLE_ADVICE_SEAL,
    assumptionSeal: ASSUMPTION_SEAL,
  };
}

/** Estrellas por decisión: solo depende del veredicto (nunca del resultado de la mano). */
export const STARS_BY_VERDICT: Record<Verdict, 0 | 1 | 2> = {
  acierto: 2,
  ajuste: 1,
  error: 0,
};

export function starsForVerdict(verdict: Verdict): 0 | 1 | 2 {
  return STARS_BY_VERDICT[verdict];
}
