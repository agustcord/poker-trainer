// Spike T1 de poker-rangeman en Web Worker ES propio (sin workers anidados: equitySync usa useWorkers=false).
// Exports reales verificados en node_modules/poker-rangeman/index.d.ts y src/rangeManager.js:
//   - export class RangeManager { constructor(input, deadCards?); equitySync(villain, boardCards?, options?): EquityResult }
//   - export function ready(): Promise<void>  (carga poker-bitvaljs y poker-extval antes de equitySync)
import { RangeManager, ready } from 'poker-rangeman';

export type SpikeStreet = 'preflop' | 'flop' | 'turn' | 'river';

interface SpikeSpotSpec {
  street: SpikeStreet;
  hero: string;
  villain: string;
  board: string[];
  iterations: number;
}

const WIDE_WEIGHTED = '22+, A2s+:0.5, ATo+:0.75, KQs, QJs';
const WIDE_MEDIUM = '33+, A2s+, K8s+, ATo+, KJo';
const PREMIUM = 'TT+, AKs, AKo';
const TIGHT_WEIGHTED = 'AA:0.5, KK:0.5, QQ, JJ:0.75, AKs:0.5';

export const SPIKE_SPOTS: SpikeSpotSpec[] = [
  // 10 preflop MC N=10.000
  { street: 'preflop', hero: 'AsKd', villain: 'AA-TT, AKs, AKo', board: [], iterations: 10000 },
  { street: 'preflop', hero: 'AhAs', villain: WIDE_WEIGHTED, board: [], iterations: 10000 },
  { street: 'preflop', hero: 'KhQd', villain: WIDE_MEDIUM, board: [], iterations: 10000 },
  { street: 'preflop', hero: 'Ts9s', villain: '22+, A2s+, KTs+, QJs', board: [], iterations: 10000 },
  { street: 'preflop', hero: 'JhTc', villain: PREMIUM, board: [], iterations: 10000 },
  { street: 'preflop', hero: '8c8d', villain: 'AQ+, JJ+', board: [], iterations: 10000 },
  { street: 'preflop', hero: 'Ac5c', villain: TIGHT_WEIGHTED, board: [], iterations: 10000 },
  { street: 'preflop', hero: '7h6h', villain: WIDE_WEIGHTED, board: [], iterations: 10000 },
  { street: 'preflop', hero: 'QdJc', villain: 'KQs+, AA-QQ', board: [], iterations: 10000 },
  { street: 'preflop', hero: '9s9h', villain: WIDE_MEDIUM, board: [], iterations: 10000 },
  // 10 flop vs rangos anchos con pesos (exacto en poker-bitvaljs)
  { street: 'flop', hero: 'AsKh', villain: WIDE_WEIGHTED, board: ['Qd', 'Jd', '2c'], iterations: 10000 },
  { street: 'flop', hero: 'AhKd', villain: '22+, A2s+, ATo+', board: ['Kh', '7d', '2c'], iterations: 10000 },
  { street: 'flop', hero: '9s8s', villain: '22+, A2s+, K9s+, QJo', board: ['Ts', '7s', '3d'], iterations: 10000 },
  { street: 'flop', hero: 'AcQd', villain: TIGHT_WEIGHTED, board: ['Qh', '9d', '4c'], iterations: 10000 },
  { street: 'flop', hero: 'Td9d', villain: WIDE_WEIGHTED, board: ['7d', '5c', '2s'], iterations: 10000 },
  { street: 'flop', hero: 'KsJs', villain: '44+, A2s+, KJo+', board: ['Kd', '5s', '2h'], iterations: 10000 },
  { street: 'flop', hero: 'QcJh', villain: '22+, A2s+, KTo+', board: ['Qs', 'Th', '3d'], iterations: 10000 },
  { street: 'flop', hero: '6h6c', villain: PREMIUM, board: ['Kh', '7s', '2d'], iterations: 10000 },
  { street: 'flop', hero: 'AdTh', villain: WIDE_MEDIUM, board: ['As', '8d', '3c'], iterations: 10000 },
  { street: 'flop', hero: '5s5d', villain: WIDE_WEIGHTED, board: ['Jc', '7h', '2s'], iterations: 10000 },
  // 5 turn
  { street: 'turn', hero: 'AsKh', villain: WIDE_WEIGHTED, board: ['Qd', 'Jd', '2c', '3s'], iterations: 10000 },
  { street: 'turn', hero: 'AhKd', villain: '22+, A2s+, ATo+', board: ['Kh', '7d', '2c', '9h'], iterations: 10000 },
  { street: 'turn', hero: '9s8s', villain: WIDE_MEDIUM, board: ['Ts', '7s', '3d', '2s'], iterations: 10000 },
  { street: 'turn', hero: 'AcQd', villain: TIGHT_WEIGHTED, board: ['Qh', '9d', '4c', 'Js'], iterations: 10000 },
  { street: 'turn', hero: 'Td9d', villain: '22+, A2s+, KTs+', board: ['7d', '5c', '2s', 'Kd'], iterations: 10000 },
  // 5 river exactos
  { street: 'river', hero: 'AsKh', villain: WIDE_WEIGHTED, board: ['Qd', 'Jd', '2c', '3s', '8h'], iterations: 10000 },
  { street: 'river', hero: 'AhKd', villain: '22+, A2s+, ATo+', board: ['Kh', '7d', '2c', '9h', '4s'], iterations: 10000 },
  { street: 'river', hero: '9s8s', villain: WIDE_MEDIUM, board: ['Ts', '7s', '3d', '2s', 'Jh'], iterations: 10000 },
  { street: 'river', hero: 'AcQd', villain: TIGHT_WEIGHTED, board: ['Qh', '9d', '4c', 'Js', '2d'], iterations: 10000 },
  { street: 'river', hero: 'Td9d', villain: '22+, A2s+, KTs+', board: ['7d', '5c', '2s', 'Kd', '6c'], iterations: 10000 },
];

export interface SpikeSpotDetail {
  index: number;
  street: SpikeStreet;
  ms: number;
  equity: number | null;
  method: 'mc' | 'exact';
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

async function runSpike(): Promise<void> {
  await ready();
  const details: SpikeSpotDetail[] = [];
  for (let i = 0; i < SPIKE_SPOTS.length; i++) {
    const spot = SPIKE_SPOTS[i];
    const rm = new RangeManager(spot.hero);
    const t0 = performance.now();
    const res = rm.equitySync(spot.villain, spot.board, { iterations: spot.iterations });
    const ms = performance.now() - t0;
    details.push({
      index: i,
      street: spot.street,
      ms,
      equity: res.equity,
      method: spot.street === 'preflop' ? 'mc' : 'exact',
    });
    self.postMessage({ type: 'progress', done: i + 1, total: SPIKE_SPOTS.length });
  }

  const allMs = details.map((d) => d.ms);
  const postflopMs = details.filter((d) => d.street !== 'preflop').map((d) => d.ms).sort((a, b) => a - b);
  const preflopMs = details.filter((d) => d.street === 'preflop').map((d) => d.ms);
  const meanMs = allMs.reduce((a, b) => a + b, 0) / allMs.length;
  const sortedAll = [...allMs].sort((a, b) => a - b);
  const p95Ms = percentile(sortedAll, 95);
  const maxMs = Math.max(...allMs);
  const p95PostflopMs = percentile(postflopMs, 95);
  const preflopMcMeanMs = preflopMs.reduce((a, b) => a + b, 0) / preflopMs.length;

  self.postMessage({
    type: 'done',
    stats: {
      count: details.length,
      meanMs,
      p95Ms,
      maxMs,
      p95PostflopMs,
      preflopMcMeanMs,
      perSpotMs: allMs,
      perSpotDetails: details,
    },
  });
}

self.onmessage = (ev: MessageEvent) => {
  const data = ev.data as { type?: string } | null;
  if (data?.type === 'run') {
    runSpike().catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      self.postMessage({ type: 'error', message });
    });
  }
};
