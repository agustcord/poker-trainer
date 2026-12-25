// T6 — Fixtures de test con spots REALES de `src/content/generated/curriculum.json`.
// Cubre 16 spots (12+ exigidos): chart preflop, pot odds (pago/retiro), outs, SPR, textura de rango,
// c-bet 33 y 75, bluff con fold equity, river exacto, turn y perfiles L11 (calling station) / L12 (nit).

import { expectedMicroOption } from '../../../content/curriculum/copyIds';
import type {
  ConceptDefinition,
  CurriculumFile,
  MicroQuestionRef,
  ProfileId,
  Spot,
} from '../../../domain/types';

// `?raw` evita que `tsc` infiera el tipo del JSON completo (2 MB) y evita `node:fs` en tests jsdom.
import curriculumRaw from '../../../content/generated/curriculum.json?raw';

export const curriculum = JSON.parse(curriculumRaw) as CurriculumFile;

export function spotById(id: string): Spot {
  const spot = curriculum.spots.find((s) => s.id === id);
  if (!spot) throw new Error(`fixture inexistente: ${id}`);
  return spot;
}

export function conceptById(id: string): ConceptDefinition {
  const concept = curriculum.concepts.find((c) => c.id === id);
  if (!concept) throw new Error(`concepto inexistente: ${id}`);
  return concept;
}

/** Micro-pregunta esperada del spot según el concepto del currículo (contrato de dominio). */
export function microQuestionForSpot(spot: Spot): MicroQuestionRef {
  return expectedMicroOption(conceptById(spot.conceptId), spot);
}

/** Primer spot del primer concepto de una lección (ej. `u4-l11`). */
export function spotFromLesson(lessonPrefix: string): Spot {
  const lesson = curriculum.lessons.find((l) => l.id.startsWith(lessonPrefix));
  if (!lesson) throw new Error(`lección inexistente: ${lessonPrefix}`);
  const conceptId = lesson.conceptIds[0];
  const spot = curriculum.spots.find((s) => s.conceptId === conceptId);
  if (!spot) throw new Error(`sin spot para la lección ${lessonPrefix}`);
  return spot;
}

export const FIXTURE_SPOTS: Spot[] = [
  // Unidad 1 — preflop chart (sourceType 'regla')
  spotById('c-manos-premium::v0'),
  spotById('c-rfi-co-btn::v0'),
  // Unidad 2 — pot odds, outs, SPR
  spotById('c-pot-odds-call-claro::v0'),
  spotById('c-pot-odds-fold-claro::v0'),
  spotById('c-outs-color::v0'),
  spotById('c-spr-bajo-valor::v0'),
  // Unidad 3 — textura, c-bet 33/75, bluff FE, river exacto, turn
  spotById('c-ventaja-rango-board-seco::v0'),
  spotById('c-tamano-segun-textura::v0'),
  spotById('c-tamano-segun-textura::v6'),
  spotById('c-cbet-bluff-seco::v0'),
  spotById('c-river-call-exacto::v0'),
  spotById('c-turn-valor-delgado::v0'),
  // Unidad 4 — perfiles L11 (calling station) y L12 (nit)
  spotById('c-cs-valor-moderado::v0'),
  spotById('c-cs-menos-bluff::v0'),
  spotById('c-nit-presion-en-su-rango::v0'),
  spotById('c-nit-respeto-a-su-valor::v0'),
];

export interface SpotProfileCombo {
  spot: Spot;
  profile: ProfileId;
}

/** Combinaciones reales `(spot, perfil permitido)`: 32 combos (>= 20 exigidos por el plan). */
export const REAL_COMBOS: SpotProfileCombo[] = FIXTURE_SPOTS.flatMap((spot) =>
  spot.allowedProfiles.map((profile) => ({ spot, profile })),
);
