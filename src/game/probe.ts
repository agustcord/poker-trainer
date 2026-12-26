// Sonda de invariantes de la mesa Kicker (`npm run game:probe`).
// Corre `handsPerSeed` manos × `seeds` semillas con acciones del coach y de los NPC y verifica:
//   - conservación de fichas (Σ stacks + Σ aportes constante durante la mano; Σ stacks = total al cierre)
//   - stacks nunca negativos
//   - acciones legales (≤ stack, ≥ minRaise o all-in, check solo sin apuesta pendiente)
//   - decisiones del héroe evaluadas (veredicto, fuga, sello)
//   - hash determinista repetible (misma semilla → misma traza en dos pasadas)
//   - anti-resulting (invertir el resultado de la mano no cambia veredicto, fuga ni estrellas)
// El reporte no lleva fecha ni hora: dos corridas producen el mismo JSON.

import { cloneGame, legalActions, totalCommitted } from './betting';
import { LEAKS, evaluateDecision, getAdvice, starsForVerdict } from './coach';
import { clearEquityCache } from './equityTable';
import { fnv1a32 } from '../engine/rng';
import {
  createSession,
  handHash,
  handLogOf,
  nextHand,
  npcActionFor,
  playHeroAction,
  sessionTraceHash,
  stepNpc,
  type SessionState,
} from './session';
import { HERO, type GameState, type HandResult, type PlayerAction } from './types';

export interface ProbeOptions {
  handsPerSeed?: number;
  seeds?: number;
  seedBase?: number;
}

export interface ProbeViolation {
  seed: number;
  handNumber: number;
  check: string;
  detail: string;
}

export interface ProbeReport {
  probe: 'kicker-invariants';
  handsPerSeed: number;
  seeds: number;
  totalHands: number;
  heroDecisions: number;
  npcActions: number;
  violations: number;
  violationSamples: ProbeViolation[];
  checks: {
    chipConservation: boolean;
    stacksNonNegative: boolean;
    legalActions: boolean;
    heroDecisionsEvaluated: boolean;
    deterministicHash: boolean;
    antiResulting: boolean;
  };
  determinism: {
    seed: number;
    traceHashA: string;
    traceHashB: string;
    equal: boolean;
  };
  traceHash: string;
}

const MAX_ACTIONS_PER_HAND = 200;

function totalChips(g: GameState): number {
  let sum = 0;
  for (const p of g.players) sum += p.stack + p.committed;
  return sum;
}

function stackTotal(g: GameState): number {
  let sum = 0;
  for (const p of g.players) sum += p.stack;
  return sum;
}

function fakeOppositeResult(g: GameState): HandResult {
  return {
    reason: 'showdown',
    totalPot: totalCommitted(g),
    winnerSeats: [1, 2, 3],
    heroNet: -(g.players[HERO].committed + 500),
    heroWon: 0,
    heroHandName: null,
    winners: [{ seat: 1, amount: totalCommitted(g), name: 'Nora', handName: 'Pareja', hole: null }],
    showdown: [],
    headline: 'Resultado invertido por la sonda',
    subline: 'Solo para verificar anti-resulting.',
  };
}

function isLegalAction(g: GameState, seat: number, action: PlayerAction): string | null {
  const legal = legalActions(g, seat);
  if (!legal.canFold) return 'asiento sin turno activo';
  if (action.type === 'fold') return null;
  if (action.type === 'check') {
    if (legal.toCall > 0) return `check con apuesta pendiente (${legal.toCall})`;
    return null;
  }
  if (action.type === 'call') {
    if (legal.toCall <= 0) return 'call sin apuesta pendiente';
    return null;
  }
  if (action.type === 'raise') {
    if (!legal.canRaise) return 'raise sin fichas para subir';
    const amount = Number(action.amount);
    if (!Number.isFinite(amount)) return 'raise sin monto';
    if (amount > legal.maxRaiseTo) return `raise ${amount} > stack ${legal.maxRaiseTo}`;
    if (amount < legal.minRaiseTo && amount !== legal.maxRaiseTo) {
      return `raise ${amount} < minRaiseTo ${legal.minRaiseTo}`;
    }
    if (amount <= g.currentBet) return `raise ${amount} <= currentBet ${g.currentBet}`;
    return null;
  }
  return `tipo de acción desconocido: ${String(action.type)}`;
}

function heroActionFor(g: GameState, decisionIndex: number): PlayerAction {
  const advice = getAdvice(g, HERO);
  const legal = legalActions(g, HERO);
  // Cada 5.ª decisión del héroe se desvía de la recomendación para ejercitar ajustes/errores.
  if (decisionIndex > 0 && decisionIndex % 5 === 0) {
    if (advice.action !== 'fold' && legal.canFold) return { type: 'fold' };
    if (advice.action !== 'check' && legal.canCheck) return { type: 'check' };
    if (advice.action !== 'call' && legal.canCall) return { type: 'call' };
  }
  if (advice.action === 'raise') {
    return { type: 'raise', amount: advice.sizing ?? legal.minRaiseTo };
  }
  if (advice.action === 'call') return { type: 'call' };
  if (advice.action === 'fold') return { type: 'fold' };
  return { type: 'check' };
}

interface DecisionContext {
  game: GameState;
  action: PlayerAction;
  verdict: string;
  leak: string | null;
}

interface SeedRun {
  traceHash: string;
  heroDecisions: number;
  npcActions: number;
  violations: ProbeViolation[];
  checks: ProbeReport['checks'];
}

function runSeed(sessionSeed: number, seedIndex: number, hands: number): SeedRun {
  const violations: ProbeViolation[] = [];
  const checks: ProbeReport['checks'] = {
    chipConservation: true,
    stacksNonNegative: true,
    legalActions: true,
    heroDecisionsEvaluated: true,
    deterministicHash: true,
    antiResulting: true,
  };
  let heroDecisions = 0;
  let npcActions = 0;
  let traceAccumulator = `${sessionSeed}`;

  const addViolation = (check: keyof ProbeReport['checks'], handNumber: number, detail: string): void => {
    checks[check] = false;
    if (violations.length < 25) violations.push({ seed: seedIndex, handNumber, check, detail });
  };

  let session: SessionState = createSession({ seed: sessionSeed, sessionId: `probe-${seedIndex}` });

  for (let h = 0; h < hands; h++) {
    const handNumber = session.handNumber;
    const startChips = totalChips(session.game);
    const handHashStart = handHash(session.game);
    const contexts: DecisionContext[] = [];
    let steps = 0;

    while (session.game.phase === 'betting') {
      if (steps++ > MAX_ACTIONS_PER_HAND) {
        addViolation('legalActions', handNumber, 'la mano no terminó en 200 acciones');
        break;
      }
      const g = session.game;
      if (g.actor === null) {
        addViolation('legalActions', handNumber, 'fase betting sin actor');
        break;
      }
      if (g.actor === HERO) {
        const action = heroActionFor(g, session.decisions.length);
        const illegal = isLegalAction(g, HERO, action);
        if (illegal) {
          addViolation('legalActions', handNumber, `héroe: ${illegal}`);
        }
        const advice = getAdvice(g, HERO);
        const before = evaluateDecision(g, action.type, action.amount ?? 0, advice);
        const flipped = cloneGame(g);
        flipped.result = fakeOppositeResult(g);
        const after = evaluateDecision(flipped, action.type, action.amount ?? 0, advice);
        if (
          before.verdict !== after.verdict ||
          before.leak !== after.leak ||
          before.title !== after.title ||
          before.text !== after.text ||
          starsForVerdict(before.verdict) !== starsForVerdict(after.verdict)
        ) {
          addViolation('antiResulting', handNumber, 'el veredicto cambió al invertir el resultado');
        }
        const nextSession = playHeroAction(session, action);
        if (nextSession === session) {
          addViolation('legalActions', handNumber, `acción del héroe rechazada: ${action.type}`);
          break;
        }
        const decision = nextSession.decisions[nextSession.decisions.length - 1];
        if (!decision || decision.verdict !== before.verdict || decision.leak !== before.leak) {
          addViolation('heroDecisionsEvaluated', handNumber, 'decisión registrada distinta de la evaluada');
        } else {
          if (decision.seal !== 'regla_probabilidad') {
            addViolation('heroDecisionsEvaluated', handNumber, `sello inesperado: ${decision.seal}`);
          }
          if (decision.leak !== null && !(decision.leak in LEAKS)) {
            addViolation('heroDecisionsEvaluated', handNumber, `fuga desconocida: ${decision.leak}`);
          }
          if (decision.equityPct < 0 || decision.equityPct > 100) {
            addViolation('heroDecisionsEvaluated', handNumber, `equityPct fuera de rango: ${decision.equityPct}`);
          }
        }
        contexts.push({ game: cloneGame(g), action, verdict: before.verdict, leak: before.leak });
        heroDecisions += 1;
        session = nextSession;
      } else {
        const seat = g.actor;
        const legal = legalActions(g, seat);
        if (!legal.canFold) {
          addViolation('legalActions', handNumber, `NPC ${seat} sin turno activo`);
          break;
        }
        const npcAction = npcActionFor(g);
        const illegalNpc = isLegalAction(g, seat, npcAction);
        if (illegalNpc) {
          addViolation('legalActions', handNumber, `NPC ${seat}: ${illegalNpc}`);
        }
        const beforeGame = g;
        session = stepNpc(session);
        if (session.game === beforeGame) {
          addViolation('legalActions', handNumber, `acción NPC rechazada en asiento ${seat}`);
          break;
        }
        npcActions += 1;
      }

      const g2 = session.game;
      if (g2.phase === 'betting') {
        if (totalChips(g2) !== startChips) {
          addViolation(
            'chipConservation',
            handNumber,
            `fichas ${totalChips(g2)} ≠ ${startChips} tras la acción`,
          );
        }
      } else if (stackTotal(g2) !== startChips) {
        addViolation(
          'chipConservation',
          handNumber,
          `cierre con ${stackTotal(g2)} fichas ≠ ${startChips} al inicio`,
        );
      }
      for (const p of g2.players) {
        if (p.stack < 0) addViolation('stacksNonNegative', handNumber, `stack negativo en asiento ${p.seat}`);
      }
    }

    if (session.game.phase !== 'complete') {
      addViolation('legalActions', handNumber, 'la mano quedó sin cerrar');
      break;
    }
    const handLog = handLogOf(session);
    if (!handLog) {
      addViolation('heroDecisionsEvaluated', handNumber, 'mano cerrada sin handLog');
    } else if (handLog.decisions.length !== session.decisions.length) {
      addViolation('heroDecisionsEvaluated', handNumber, 'handLog.decisions no coincide con las decisiones');
    }
    // Anti-resulting con el resultado real ya conocido: recalcular cada decisión con la mano
    // completada (mismo estado pre-acción) no debe cambiar veredicto, fuga ni estrellas.
    for (const ctx of contexts) {
      const advice = getAdvice(ctx.game, HERO);
      const recomputed = evaluateDecision(ctx.game, ctx.action.type, ctx.action.amount ?? 0, advice);
      if (recomputed.verdict !== ctx.verdict || recomputed.leak !== ctx.leak) {
        addViolation('antiResulting', handNumber, 'el veredicto recalculado difiere del registrado');
      }
    }
    traceAccumulator = `${traceAccumulator}|${handHashStart}|${sessionTraceHash(session)}`;
    session = nextHand(session);
  }

  return {
    traceHash: fnv1a32(traceAccumulator).toString(16).padStart(8, '0'),
    heroDecisions,
    npcActions,
    violations,
    checks,
  };
}

/** Corre la sonda completa y devuelve el reporte (sin fecha/hora: determinista). */
export function runProbe(options: ProbeOptions = {}): ProbeReport {
  const handsPerSeed = options.handsPerSeed ?? 500;
  const seeds = options.seeds ?? 20;
  const seedBase = options.seedBase ?? 0x4b49434b; // 'KICK'
  const allViolations: ProbeViolation[] = [];
  const checks: ProbeReport['checks'] = {
    chipConservation: true,
    stacksNonNegative: true,
    legalActions: true,
    heroDecisionsEvaluated: true,
    deterministicHash: true,
    antiResulting: true,
  };
  let heroDecisions = 0;
  let npcActions = 0;
  let aggregate = 'probe';

  clearEquityCache();
  let firstRunTrace = '';
  for (let i = 0; i < seeds; i++) {
    const seed = (seedBase + i) >>> 0;
    const run = runSeed(seed, i, handsPerSeed);
    heroDecisions += run.heroDecisions;
    npcActions += run.npcActions;
    allViolations.push(...run.violations);
    for (const key of Object.keys(checks) as Array<keyof ProbeReport['checks']>) {
      if (!run.checks[key]) checks[key] = false;
    }
    if (i === 0) firstRunTrace = run.traceHash;
    aggregate = `${aggregate}|${i}:${run.traceHash}`;
  }

  // Repetición de la primera semilla con la caché de equidad vacía: misma traza esperada.
  clearEquityCache();
  const repeat = runSeed(seedBase >>> 0, 0, handsPerSeed);
  const equal = repeat.traceHash === firstRunTrace;
  if (!equal) checks.deterministicHash = false;

  const totalHands = handsPerSeed * seeds;
  const report: ProbeReport = {
    probe: 'kicker-invariants',
    handsPerSeed,
    seeds,
    totalHands,
    heroDecisions,
    npcActions,
    violations: allViolations.length,
    violationSamples: allViolations.slice(0, 25),
    checks,
    determinism: {
      seed: seedBase >>> 0,
      traceHashA: firstRunTrace,
      traceHashB: repeat.traceHash,
      equal,
    },
    traceHash: fnv1a32(aggregate).toString(16).padStart(8, '0'),
  };
  return report;
}

function parseArgs(argv: readonly string[]): ProbeOptions {
  const options: ProbeOptions = {};
  for (const arg of argv) {
    const m = /^--(hands|seeds|seed-base)=(\d+)$/.exec(arg);
    if (!m) continue;
    const value = Number(m[2]);
    if (m[1] === 'hands') options.handsPerSeed = value;
    else if (m[1] === 'seeds') options.seeds = value;
    else options.seedBase = value >>> 0;
  }
  return options;
}

const isMain = (() => {
  const entry = process.argv[1];
  if (!entry) return false;
  return entry.replace(/\\/g, '/').endsWith('/src/game/probe.ts');
})();

if (isMain) {
  const report = runProbe(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exit(report.violations === 0 ? 0 : 1);
}
