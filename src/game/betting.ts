// Reglas de apuestas de la mesa (portadas de Kicker `App.jsx` L210–545): side pots, ciega mínima de
// subida, calles, `applyAction`, `proceed`, `bestRaiseTo` y showdown con el evaluador de `R`.
// Invariantes: pozo = Σ aportes; ningún stack queda negativo; acciones ilegales devuelven el estado.

import { findWinners, handName } from './eval';
import { fmt, round5 } from './format';
import { SEATS, type GameState, type PlayerAction, type Seat, type ShowdownEntry } from './types';

export function totalCommitted(g: GameState): number {
  let sum = 0;
  for (const p of g.players) sum += p.committed;
  return sum;
}

export function seatLabel(seat: number): string {
  return SEATS[seat]?.name ?? `Asiento ${seat + 1}`;
}

export function positionOf(g: GameState, seat: number): 'BTN' | 'SB' | 'BB' | 'UTG' {
  const d = g.dealer;
  if (seat === d) return 'BTN';
  if (seat === (d + 1) % 4) return 'SB';
  if (seat === (d + 2) % 4) return 'BB';
  return 'UTG';
}

export function cloneGame(g: GameState): GameState {
  return {
    ...g,
    deck: g.deck.map((c) => ({ r: c.r, s: c.s })),
    community: g.community.map((c) => ({ r: c.r, s: c.s })),
    players: g.players.map((p) => ({
      ...p,
      hole: p.hole.map((c) => ({ r: c.r, s: c.s })),
      lastAction: p.lastAction ? { ...p.lastAction } : null,
    })),
    result: g.result ? (JSON.parse(JSON.stringify(g.result)) as GameState['result']) : null,
    log: g.log.map((entry) => ({ ...entry })),
  };
}

export function commitChips(p: Seat, amount: number): number {
  const actual = Math.max(0, Math.min(amount, p.stack));
  p.stack -= actual;
  p.bet += actual;
  p.committed += actual;
  if (p.stack === 0) p.allIn = true;
  return actual;
}

export interface SidePot {
  amount: number;
  eligible: number[];
}

export function buildSidePots(players: readonly Seat[]): SidePot[] {
  const levels = [...new Set(players.map((p) => p.committed).filter((n) => n > 0))].sort((a, b) => a - b);
  const pots: SidePot[] = [];
  let prev = 0;
  for (const level of levels) {
    let amount = 0;
    const eligible: number[] = [];
    for (const p of players) {
      const part = Math.min(p.committed, level) - Math.min(p.committed, prev);
      if (part > 0) amount += part;
      if (!p.folded && p.committed >= level) eligible.push(p.seat);
    }
    if (amount > 0 && eligible.length > 0) pots.push({ amount, eligible });
    prev = level;
  }
  return pots;
}

export function finishByFold(g: GameState, winnerSeat: number): GameState {
  const totalPot = totalCommitted(g);
  const heroCommitted = g.players[0].committed;
  const w = g.players[winnerSeat];
  w.stack += totalPot;
  const heroWon = winnerSeat === 0 ? totalPot : 0;
  g.phase = 'complete';
  g.actor = null;
  g.result = {
    reason: 'fold',
    totalPot,
    winnerSeats: [winnerSeat],
    heroNet: heroWon - heroCommitted,
    heroWon,
    heroHandName: null,
    winners: [{ seat: winnerSeat, amount: totalPot, name: seatLabel(winnerSeat), handName: '', hole: null }],
    showdown: [],
    headline: `Gana ${seatLabel(winnerSeat)}: el resto se retiró`,
    subline:
      winnerSeat === 0 ? 'Te llevas el bote sin llegar al showdown.' : 'La mano se cerró antes del showdown.',
  };
  for (const p of g.players) {
    if (p.seat === winnerSeat) p.lastAction = { kind: 'win', label: 'Gana el bote' };
    else if (!p.folded) p.lastAction = { kind: 'check', label: 'Se retira' };
  }
  return g;
}

export function finishShowdown(g: GameState): GameState {
  if (g.community.length !== 5) {
    throw new Error(`finishShowdown exige 5 cartas comunitarias (recibió ${g.community.length})`);
  }
  const contenders = g.players.filter((p) => !p.folded);
  const names: Record<number, string> = {};
  for (const p of contenders) names[p.seat] = handName(p.hole, g.community);
  const pots = buildSidePots(g.players);
  const won: Record<number, number> = {};
  g.players.forEach((p) => {
    won[p.seat] = 0;
  });
  for (const pot of pots) {
    const eligible = pot.eligible.filter((seat) => !g.players[seat].folded);
    if (eligible.length === 0) continue;
    const eligibleContenders = eligible.map((seat) => ({ seat, hole: g.players[seat].hole }));
    const { winners } = findWinners(eligibleContenders, g.community);
    if (winners.length === 0) continue;
    const share = Math.floor(pot.amount / winners.length);
    let remainder = pot.amount - share * winners.length;
    winners.forEach((s) => {
      won[s] += share;
    });
    let step = 1;
    while (remainder > 0 && winners.length) {
      const s = winners[(g.dealer + step) % 4];
      const actualSeat = winners.find((w) => w === s) ?? winners[0];
      won[actualSeat] += 1;
      remainder -= 1;
      step++;
      if (step > 12) break;
    }
  }
  const totalPot = totalCommitted(g);
  let heroWon = 0;
  const showdown: ShowdownEntry[] = [];
  const winnersMap: Record<number, { seat: number; amount: number; name: string; handName: string; hole: GameState['players'][number]['hole'] }> = {};
  for (const p of g.players) {
    if (won[p.seat] > 0) {
      p.stack += won[p.seat];
      winnersMap[p.seat] = {
        seat: p.seat,
        amount: won[p.seat],
        name: seatLabel(p.seat),
        handName: names[p.seat] ?? '',
        hole: p.hole.map((c) => ({ r: c.r, s: c.s })),
      };
      if (p.seat === 0) heroWon = won[p.seat];
    }
  }
  for (const p of contenders) {
    showdown.push({
      seat: p.seat,
      name: seatLabel(p.seat),
      hole: p.hole.map((c) => ({ r: c.r, s: c.s })),
      handName: names[p.seat],
      won: won[p.seat] || 0,
    });
  }
  const winners = Object.values(winnersMap).sort((a, b) => b.amount - a.amount);
  const biggest = winners[0];
  const heroNet = heroWon - g.players[0].committed;
  let headline = '';
  if (winners.length === 1) {
    headline = `${biggest.seat === 0 ? 'Ganas tú' : `Gana ${biggest.name}`} con ${biggest.handName.toLowerCase()} · bote ${fmt(totalPot)}`;
  } else {
    const names2 = winners.map((w) => (w.seat === 0 ? 'tú' : w.name));
    headline = `Bote dividido entre ${names2.join(' y ')} · ${fmt(totalPot)}`;
  }
  g.phase = 'complete';
  g.actor = null;
  g.result = {
    reason: 'showdown',
    totalPot,
    winnerSeats: winners.map((w) => w.seat),
    heroNet,
    heroWon,
    heroHandName: g.players[0].folded ? null : names[0] ?? null,
    winners,
    showdown,
    headline,
    subline: heroWon > 0 ? `Cobras ${fmt(heroWon)} fichas del bote.` : 'Sin cobro en esta mano.',
  };
  for (const p of g.players) {
    if (p.folded) continue;
    if (won[p.seat] > 0) p.lastAction = { kind: 'win', label: `Gana ${fmt(won[p.seat])}` };
    else p.lastAction = { kind: 'show', label: names[p.seat] };
  }
  return g;
}

function drawCard(g: GameState): GameState['community'][number] {
  const card = g.deck.pop();
  if (!card) throw new Error('dealNextStreet: mazo agotado');
  return card;
}

export function dealNextStreet(g: GameState): GameState {
  if (g.street === 'preflop') {
    g.community.push(drawCard(g), drawCard(g), drawCard(g));
    g.street = 'flop';
  } else if (g.street === 'flop') {
    g.community.push(drawCard(g));
    g.street = 'turn';
  } else if (g.street === 'turn') {
    g.community.push(drawCard(g));
    g.street = 'river';
  }
  return g;
}

export function findNextActor(g: GameState, fromSeat: number): number | null {
  for (let step = 1; step <= 4; step++) {
    const seat = (fromSeat + step) % 4;
    const q = g.players[seat];
    if (!q || q.folded || q.allIn) continue;
    if (!q.acted || q.bet < g.currentBet) return seat;
  }
  return null;
}

export function nextActiveAfter(g: GameState, fromSeat: number): number | null {
  for (let step = 1; step <= 4; step++) {
    const seat = (fromSeat + step) % 4;
    const q = g.players[seat];
    if (q && !q.folded && !q.allIn) return seat;
  }
  return null;
}

export function proceed(g: GameState): GameState {
  const alive = g.players.filter((p) => !p.folded);
  if (alive.length === 1) return finishByFold(g, alive[0].seat);
  const next = findNextActor(g, g.actor ?? 0);
  if (next !== null) {
    g.actor = next;
    return g;
  }
  // La calle terminó: se juntan las apuestas.
  for (const p of g.players) {
    p.bet = 0;
    p.acted = false;
  }
  if (g.street === 'river') return finishShowdown(g);
  dealNextStreet(g);
  g.currentBet = 0;
  g.minRaise = g.bb;
  for (const p of g.players) {
    if (!p.folded) p.lastAction = null;
  }
  const canAct = g.players.filter((p) => !p.folded && !p.allIn);
  if (canAct.length <= 1) {
    while ((g.street as string) !== 'river') dealNextStreet(g);
    for (const p of g.players) p.bet = 0;
    return finishShowdown(g);
  }
  g.actor = nextActiveAfter(g, g.dealer);
  return g;
}

export interface LegalActions {
  toCall: number;
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  canRaise: boolean;
  callAmount: number;
  minRaiseTo: number;
  maxRaiseTo: number;
  isAllInCall: boolean;
}

/** Acciones legales del asiento indicado (para UI, bot y sonda de invariantes). */
export function legalActions(g: GameState, seat: number): LegalActions {
  const p = g.players[seat];
  const toCall = Math.max(0, g.currentBet - p.bet);
  const maxRaiseTo = p.bet + p.stack;
  const active = g.phase === 'betting' && g.actor === seat && !p.folded && !p.allIn;
  return {
    toCall,
    canFold: active,
    canCheck: active && toCall === 0,
    canCall: active && toCall > 0,
    canRaise: active && maxRaiseTo > g.currentBet,
    callAmount: Math.min(toCall, p.stack),
    minRaiseTo: Math.min(maxRaiseTo, g.currentBet + g.minRaise),
    maxRaiseTo,
    isAllInCall: active && toCall > 0 && p.stack <= toCall,
  };
}

export function bestRaiseTo(g: GameState, p: Seat, base: number, frac: number): number {
  const maxTo = p.bet + p.stack;
  const minFullTo = Math.min(maxTo, g.currentBet + g.minRaise);
  const raw = g.currentBet + Math.max(g.minRaise, round5(Math.max(g.bb, base * frac)));
  return Math.min(maxTo, Math.max(minFullTo, round5(raw)));
}

export function applyAction(state: GameState, seat: number, action: PlayerAction): GameState {
  if (!state || state.phase !== 'betting' || state.actor !== seat) return state;
  const g = cloneGame(state);
  const p = g.players[seat];
  if (!p || p.folded || p.allIn) return state;
  const toCall = Math.max(0, g.currentBet - p.bet);
  const type = action.type;

  if (type === 'fold') {
    p.folded = true;
    p.acted = true;
    p.lastAction = { kind: 'fold', label: 'Se retira' };
    g.log.push({ seat, text: 'se retira' });
  } else if (type === 'check') {
    if (toCall > 0) return state;
    p.acted = true;
    p.lastAction = { kind: 'check', label: 'Pasa' };
    g.log.push({ seat, text: 'pasa' });
  } else if (type === 'call') {
    const amt = Math.min(toCall, p.stack);
    commitChips(p, amt);
    p.acted = true;
    if (amt >= p.stack && p.stack === 0 && amt > 0) p.lastAction = { kind: 'call', label: `All-in ${fmt(amt)}` };
    else p.lastAction = { kind: 'call', label: `Iguala ${fmt(amt)}` };
    g.log.push({ seat, text: `iguala ${fmt(amt)}` });
  } else if (type === 'raise') {
    const maxTo = p.bet + p.stack;
    const minFullTo = g.currentBet + g.minRaise;
    if (maxTo <= g.currentBet) {
      // Sin fichas para subir: se convierte en igualar all-in.
      const amt = Math.min(toCall, p.stack);
      commitChips(p, amt);
      p.acted = true;
      p.lastAction = { kind: 'call', label: `All-in ${fmt(amt)}` };
      g.log.push({ seat, text: `va all-in por ${fmt(amt)}` });
    } else {
      const desired = Math.max(Number(action.amount) || minFullTo, g.currentBet + 5);
      let target = Math.min(Math.max(desired, Math.min(minFullTo, maxTo)), maxTo);
      target = Math.max(target, g.currentBet + 5 <= maxTo ? g.currentBet + 5 : maxTo);
      target = Math.min(target, maxTo);
      const prevBet = g.currentBet;
      const isFullRaise = target >= minFullTo;
      const paid = commitChips(p, target - p.bet);
      const actualTo = p.bet;
      if (actualTo > prevBet) {
        if (isFullRaise) g.minRaise = actualTo - prevBet;
        g.currentBet = actualTo;
        for (const q of g.players) {
          if (q.seat !== seat && !q.folded && !q.allIn) q.acted = false;
        }
      }
      p.acted = true;
      if (p.allIn) p.lastAction = { kind: 'raise', label: `All-in ${fmt(actualTo)}` };
      else if (g.street === 'preflop') p.lastAction = { kind: 'raise', label: `Sube a ${fmt(actualTo)}` };
      else p.lastAction = { kind: 'raise', label: `Apuesta ${fmt(actualTo)}` };
      g.log.push({ seat, text: p.allIn ? `va all-in a ${fmt(actualTo)}` : `sube a ${fmt(actualTo)} (${fmt(paid)})` });
    }
  } else {
    return state;
  }
  return proceed(g);
}
