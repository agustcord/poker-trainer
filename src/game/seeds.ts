// Derivación determinista de semillas y streams independientes por mano:
//   sessionSeed (32 bits) → handSeed = fnv1a32(`${sessionSeed}:${handNumber}`)
//   deckRng = createMulberry32(handSeed)                    (solo mazo)
//   npcRng  = createMulberry32(fnv1a32(`${handSeed}:npc`))  (solo decisiones NPC)
//   eqSeed  = fnv1a32(`${handSeed}:eq:${street}:${seat}`)   (solo equidad MC)
// Así el cálculo de equidad no altera el mazo ni las decisiones NPC.

import { createMulberry32, fnv1a32, type Rng } from '../engine/rng';

export function handSeedFor(sessionSeed: number, handNumber: number): number {
  return fnv1a32(`${sessionSeed >>> 0}:${handNumber}`);
}

export function deckRngFor(handSeed: number): Rng {
  return createMulberry32(handSeed >>> 0);
}

/** Stream NPC del orden de llamada `callIndex` dentro de la mano (mismo stream, avanzado). */
export function npcRngFor(handSeed: number, callIndex = 0): Rng {
  const rng = createMulberry32(fnv1a32(`${handSeed >>> 0}:npc`));
  for (let i = 0; i < callIndex; i++) rng();
  return rng;
}

export function eqSeedFor(handSeed: number, street: string, seat: number): number {
  return fnv1a32(`${handSeed >>> 0}:eq:${street}:${seat}`);
}
