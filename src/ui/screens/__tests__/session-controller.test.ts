// @vitest-environment node
// T7 — Tests del controlador de sesión (lógica pura/async, sin DOM):
// corrida determinista, resolución de outcome por perfil, XP, SRS, racha, cierre de lección y
// descripción de fugas.

import { describe, expect, it } from 'vitest';
import type { DecisionRecord, SrsRecord, Spot } from '../../../domain/types';
import { createSrsCard } from '../../../srs/scheduler';
import { createMemoryStorage } from '../../../storage/memoryAdapter';
import { META_KEYS } from '../../../storage/types';
import {
  CURRICULUM,
  DATASET_HASH,
  buildDrillRun,
  buildLessonSlots,
  buildSrsRun,
  createEmptyAppState,
  describeLeak,
  finalizeLesson,
  loadAppState,
  markForReview,
  recordDecision,
  resolveButtonOutcome,
  startLessonRun,
  toLocalISODate,
  type AppState,
  type RunState,
} from '../../sessionController';

const NOW = new Date(2026, 0, 15, 23, 30).getTime();
const TODAY = '2026-01-15';

function firstSpotOfConcept(conceptId: string): Spot {
  const spot = CURRICULUM.spots.find((item) => item.conceptId === conceptId);
  if (!spot) throw new Error(`concepto sin spots: ${conceptId}`);
  return spot;
}

function enabledOutcome(spot: Spot, grade: 'optimal' | 'acceptable' | 'suboptimal') {
  return spot.buttonOutcomes.find(
    (outcome) => outcome.enabled && outcome.coverage === 'en_arbol' && outcome.grade === grade,
  );
}

describe('toLocalISODate — día local, no UTC', () => {
  it('23:30 hora local sigue siendo el mismo día calendario', () => {
    expect(toLocalISODate(new Date(2026, 0, 15, 23, 30))).toBe(TODAY);
    expect(toLocalISODate(new Date(2026, 0, 15, 0, 5))).toBe(TODAY);
    expect(toLocalISODate(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });

  it('usa los getters locales del Date (no toISOString)', () => {
    const date = new Date(2026, 0, 15, 23, 30);
    const expected = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
    expect(toLocalISODate(date)).toBe(expected);
  });
});

describe('buildLessonSlots — corrida determinista', () => {
  const lessonId = 'u1-l1-manos-y-posicion';

  it('9 slots, 3 micro-preguntas exactas en las posiciones 3, 6 y 9 y ningún spot repetido', () => {
    const slots = buildLessonSlots(CURRICULUM, lessonId, 1);
    expect(slots).toHaveLength(9);
    const withMicro = slots.filter((slot) => slot.microQuestion !== null);
    expect(withMicro.map((slot) => slot.slotIndex)).toEqual([3, 6, 9]);
    for (const slot of withMicro) {
      expect(slot.microQuestion?.microQuestionId).toBeTruthy();
      expect(slot.microQuestion?.expectedOptionId).toBeTruthy();
    }
    const ids = slots.map((slot) => slot.spot.id);
    expect(new Set(ids).size).toBe(9);
  });

  it('misma semilla → misma corrida; distinto runCounter → otra selección', () => {
    const a = buildLessonSlots(CURRICULUM, lessonId, 1).map((slot) => slot.spot.id);
    const b = buildLessonSlots(CURRICULUM, lessonId, 1).map((slot) => slot.spot.id);
    expect(b).toEqual(a);

    const runs = [1, 2, 3, 4, 5].map((counter) =>
      buildLessonSlots(CURRICULUM, lessonId, counter)
        .map((slot) => slot.spot.id)
        .join('|'),
    );
    expect(new Set(runs).size).toBeGreaterThan(1);
  });

  it('startLessonRun incrementa y persiste lessonRunCounters', async () => {
    const storage = createMemoryStorage();
    const state = createEmptyAppState();
    const first = await startLessonRun(storage, state, lessonId, NOW);
    expect(first.state.meta.lessonRunCounters[lessonId]).toBe(1);
    const second = await startLessonRun(storage, first.state, lessonId, NOW);
    expect(second.state.meta.lessonRunCounters[lessonId]).toBe(2);
    expect(await storage.getMeta(META_KEYS.lessonRunCounters)).toEqual({ [lessonId]: 2 });
    expect(second.run.slots).toHaveLength(9);
    expect(second.run.sessionId).toContain(':2:');
  });
});

describe('resolveButtonOutcome — perfil activo', () => {
  it('perfil base devuelve el outcome tal cual; perfil con override aplica grade/score/isBest', () => {
    const spot = CURRICULUM.spots.find(
      (item) =>
        item.allowedProfiles.length > 1 &&
        item.profiles.calling_station !== undefined &&
        Object.keys(item.profiles.calling_station.buttonOverrides ?? {}).length > 0,
    ) as Spot;
    expect(spot).toBeTruthy();

    const baseCall = spot.buttonOutcomes.find((outcome) => outcome.button === 'call');
    expect(resolveButtonOutcome(spot, 'base', 'call')).toEqual(baseCall);

    const adjustment = spot.profiles.calling_station!;
    const overrideEntry = Object.entries(adjustment.buttonOverrides)[0];
    expect(overrideEntry).toBeTruthy();
    const [button, override] = overrideEntry as [keyof typeof adjustment.buttonOverrides, NonNullable<typeof overrideEntry[1]>];
    const resolved = resolveButtonOutcome(spot, 'calling_station', button);
    expect(resolved?.grade).toBe(override.grade);
    expect(resolved?.score).toBe(override.score);
    expect(resolved?.isBest).toBe(override.isBest);
  });
});

function makeDrillRun(spot: Spot, profile: 'base' | 'calling_station' | 'nit' = 'base'): RunState {
  return buildDrillRun([spot], 'test', 'test', profile, NOW);
}

describe('recordDecision — XP, SRS y fuera de árbol', () => {
  it('optimal en lesson: +10 XP, first attempt, sello y campos derivados correctos', async () => {
    const storage = createMemoryStorage();
    const state = createEmptyAppState();
    const spot = firstSpotOfConcept('c-manos-premium');
    const optimal = enabledOutcome(spot, 'optimal')!;
    const result = await recordDecision({
      state,
      storage,
      run: makeDrillRun(spot),
      spot,
      slotIndex: 1,
      profile: 'base',
      mode: 'lesson',
      chosenButton: optimal.button,
      elapsedMs: 1234,
      microQuestionResult: 'none',
      nowMs: NOW,
    });
    expect(result.skippedScoring).toBe(false);
    const record = result.record!;
    expect(record.grade).toBe('optimal');
    expect(record.score).toBe(1);
    expect(record.xpAwarded).toBe(10);
    expect(record.isFirstAttempt).toBe(true);
    expect(record.coverage).toBe('en_arbol');
    expect(record.errorCategory).toBeNull();
    expect(record.leakGroupKey).toBe(`calle:${spot.street}:none`);
    expect(record.seal).toBe(spot.sourceType);
    expect(record.datasetHash).toBe(DATASET_HASH);
    expect(result.state.meta.totalXp).toBe(10);
    expect(await storage.getMeta(META_KEYS.totalXp)).toBe(10);
    expect(await storage.getAllDecisionRecords()).toHaveLength(1);
  });

  it('suboptimal en lesson: 0 XP, errorCategory y tarjeta SRS en Again', async () => {
    const storage = createMemoryStorage();
    const state = createEmptyAppState();
    const spot = firstSpotOfConcept('c-manos-premium');
    const wrong = enabledOutcome(spot, 'suboptimal')!;
    const result = await recordDecision({
      state,
      storage,
      run: makeDrillRun(spot),
      spot,
      slotIndex: 1,
      profile: 'base',
      mode: 'lesson',
      chosenButton: wrong.button,
      elapsedMs: 500,
      microQuestionResult: 'none',
      nowMs: NOW,
    });
    const record = result.record!;
    expect(record.grade).toBe('suboptimal');
    expect(record.xpAwarded).toBe(0);
    expect(record.errorCategory).not.toBeNull();
    expect(record.leakGroupKey).toBe(`calle:${spot.street}:${record.errorCategory}`);

    const card = await storage.getSrsRecord(spot.conceptId);
    expect(card).not.toBeNull();
    expect(card!.reviewCount).toBe(1);
    expect(card!.lastVariantId).toBe(spot.id);
    expect(card!.dueMs).toBeGreaterThan(NOW);
    expect(card!.marked).toBe(false);
  });

  it('micro-pregunta correcta: +2 XP una sola vez por conceptId y día calendario local', async () => {
    const storage = createMemoryStorage();
    const state = createEmptyAppState();
    const spot = firstSpotOfConcept('c-manos-premium');
    const optimal = enabledOutcome(spot, 'optimal')!;

    const first = await recordDecision({
      state,
      storage,
      run: makeDrillRun(spot),
      spot,
      slotIndex: 1,
      profile: 'base',
      mode: 'lesson',
      chosenButton: optimal.button,
      elapsedMs: 100,
      microQuestionResult: 'correct',
      nowMs: NOW,
    });
    expect(first.record!.xpAwarded).toBe(12);
    expect(first.state.meta.dailyConceptMicroBonus[TODAY]).toEqual([spot.conceptId]);

    const second = await recordDecision({
      state: first.state,
      storage,
      run: makeDrillRun(spot),
      spot,
      slotIndex: 2,
      profile: 'base',
      mode: 'lesson',
      chosenButton: optimal.button,
      elapsedMs: 100,
      microQuestionResult: 'correct',
      nowMs: NOW,
    });
    expect(second.record!.xpAwarded).toBe(10);
    expect(second.state.meta.dailyConceptMicroBonus[TODAY]).toEqual([spot.conceptId]);
  });

  it('repetición del mismo slot en la corrida: isFirstAttempt false y 0 XP', async () => {
    const storage = createMemoryStorage();
    const state = createEmptyAppState();
    const spot = firstSpotOfConcept('c-manos-premium');
    const optimal = enabledOutcome(spot, 'optimal')!;
    const run: RunState = { ...makeDrillRun(spot), attemptedSlotIndexes: [1] };
    const result = await recordDecision({
      state,
      storage,
      run,
      spot,
      slotIndex: 1,
      profile: 'base',
      mode: 'lesson',
      chosenButton: optimal.button,
      elapsedMs: 100,
      microQuestionResult: 'none',
      nowMs: NOW,
    });
    expect(result.record!.isFirstAttempt).toBe(false);
    expect(result.record!.xpAwarded).toBe(0);
  });

  it('lesson_review nunca da XP ni toca SRS', async () => {
    const storage = createMemoryStorage();
    const state = createEmptyAppState();
    const spot = firstSpotOfConcept('c-manos-premium');
    const optimal = enabledOutcome(spot, 'optimal')!;
    const result = await recordDecision({
      state,
      storage,
      run: makeDrillRun(spot),
      spot,
      slotIndex: 100,
      profile: 'base',
      mode: 'lesson_review',
      chosenButton: optimal.button,
      elapsedMs: 100,
      microQuestionResult: 'none',
      nowMs: NOW,
    });
    expect(result.record!.xpAwarded).toBe(0);
    expect(result.record!.isFirstAttempt).toBe(false);
    expect(await storage.getAllSrsRecords()).toHaveLength(0);
  });

  it('fuera_de_arbol: no guarda registro, no da XP, no toca SRS ni habilidad', async () => {
    const storage = createMemoryStorage();
    const state = createEmptyAppState();
    const base = firstSpotOfConcept('c-manos-premium');
    const offTreeButton = base.buttonOutcomes.find((outcome) => outcome.enabled)!.button;
    const spot: Spot = {
      ...base,
      buttonOutcomes: base.buttonOutcomes.map((outcome) =>
        outcome.button === offTreeButton
          ? {
              button: outcome.button,
              enabled: true,
              sublabel: outcome.sublabel,
              coverage: 'fuera_de_arbol' as const,
              offTreeNoticeCopyId: 'off_tree_notice',
            }
          : outcome,
      ),
    };
    const result = await recordDecision({
      state,
      storage,
      run: makeDrillRun(spot),
      spot,
      slotIndex: 1,
      profile: 'base',
      mode: 'lesson',
      chosenButton: offTreeButton,
      elapsedMs: 100,
      microQuestionResult: 'none',
      nowMs: NOW,
    });
    expect(result.skippedScoring).toBe(true);
    expect(result.record).toBeNull();
    expect(result.state.meta.totalXp).toBe(0);
    expect(await storage.getAllDecisionRecords()).toHaveLength(0);
    expect(await storage.getAllSrsRecords()).toHaveLength(0);
  });

  it('modo srs: acertar da +8 XP y agenda Good; el perfil no base sella ajuste_supuesto', async () => {
    const storage = createMemoryStorage();
    const state = createEmptyAppState();
    const spot = CURRICULUM.spots.find(
      (item) => item.allowedProfiles.includes('nit') && item.street !== 'preflop',
    ) as Spot;
    const optimal = enabledOutcome(spot, 'optimal')!;
    const card: SrsRecord = {
      ...createSrsCard(spot.conceptId, NOW),
      marked: true,
    };
    const run = buildSrsRun(card, NOW);
    const result = await recordDecision({
      state,
      storage,
      run,
      spot,
      slotIndex: 1,
      profile: 'nit',
      mode: 'srs',
      chosenButton: optimal.button,
      elapsedMs: 100,
      microQuestionResult: 'none',
      nowMs: NOW,
    });
    expect(result.record!.xpAwarded).toBe(8);
    expect(result.record!.seal).toBe('ajuste_supuesto');
    expect(result.record!.isFirstAttempt).toBe(true);
    const updated = await storage.getSrsRecord(spot.conceptId);
    expect(updated!.marked).toBe(false);
    expect(updated!.reviewCount).toBe(1);
    expect(updated!.lastVariantId).toBe(spot.id);
  });

  it('día activo: al llegar a 5 decisiones evaluadas se registra la racha del día local', async () => {
    const storage = createMemoryStorage();
    let state: AppState = createEmptyAppState();
    const spot = firstSpotOfConcept('c-manos-premium');
    const optimal = enabledOutcome(spot, 'optimal')!;
    const slots = CURRICULUM.spots.filter((item) => item.conceptId === spot.conceptId).slice(0, 5);

    for (let index = 0; index < slots.length; index++) {
      const result = await recordDecision({
        state,
        storage,
        run: {
          ...makeDrillRun(slots[index]),
          sessionRecords: state.records.filter((record) => record.sessionId === 'drill:test:' + NOW),
        },
        spot: slots[index],
        slotIndex: index + 1,
        profile: 'base',
        mode: 'lesson',
        chosenButton: optimal.button,
        elapsedMs: 100,
        microQuestionResult: 'none',
        nowMs: NOW + index * 1000,
      });
      state = result.state;
    }
    expect(state.meta.streakState.currentStreak).toBe(1);
    expect(state.meta.streakState.activityDates).toContain(TODAY);
    expect(await storage.getMeta(META_KEYS.streakState)).toEqual(state.meta.streakState);
  });
});

describe('finalizeLesson — cierre de lección', () => {
  it('marca la lección, da +10 XP la primera vez del día y agenda Good sólo lo no fallado', async () => {
    const storage = createMemoryStorage();
    const state = createEmptyAppState();
    const lessonId = 'u1-l1-manos-y-posicion';
    const { run, state: started } = await startLessonRun(storage, state, lessonId, NOW);

    let current = started;
    let activeRun = run;
    for (let index = 0; index < run.slots.length; index++) {
      const slot = run.slots[index];
      const fail = index === 0;
      const outcome = fail ? enabledOutcome(slot.spot, 'suboptimal')! : enabledOutcome(slot.spot, 'optimal')!;
      const result = await recordDecision({
        state: current,
        storage,
        run: activeRun,
        spot: slot.spot,
        slotIndex: slot.slotIndex,
        profile: activeRun.activeProfile,
        mode: 'lesson',
        chosenButton: outcome.button,
        elapsedMs: 200,
        microQuestionResult: 'none',
        nowMs: NOW + index * 1000,
      });
      current = result.state;
      activeRun = {
        ...activeRun,
        sessionRecords: [...activeRun.sessionRecords, result.record!],
        attemptedSlotIndexes: [...activeRun.attemptedSlotIndexes, slot.slotIndex],
      };
    }

    const finalized = await finalizeLesson({
      storage,
      state: current,
      lessonId,
      sessionRecords: activeRun.sessionRecords,
      nowMs: NOW + 9000,
    });

    expect(finalized.xpAwarded).toBe(10);
    expect(finalized.reviewQueue).toEqual([run.slots[0].conceptId]);
    expect(finalized.progressEntry.completedCount).toBe(1);
    expect(finalized.progressEntry.lastCompletedDate).toBe(TODAY);
    expect(finalized.state.meta.totalXp).toBe(current.meta.totalXp + 10);
    expect(await storage.getMeta(META_KEYS.lessonProgress)).toEqual({
      [lessonId]: finalized.progressEntry,
    });

    const cards = await storage.getAllSrsRecords();
    const failedConceptId = run.slots[0].conceptId;
    const failedCard = cards.find((card) => card.conceptId === failedConceptId);
    expect(failedCard).toBeDefined();
    // El concepto fallado ya quedó en `Again` durante la corrida (1 sola calificación, sin `Good`
    // encima al cerrar la lección); los conceptos acertados quedaron agendados con `Good`.
    expect(failedCard!.reviewCount).toBe(1);
    const goodCards = cards.filter((card) => card.conceptId !== failedConceptId);
    expect(goodCards.length).toBeGreaterThan(0);
    for (const card of goodCards) {
      expect(card.reviewCount).toBe(1);
      expect(card.dueMs).toBeGreaterThan(NOW);
    }
  });

  it('segunda completura el mismo día no vuelve a dar los +10 XP', async () => {
    const storage = createMemoryStorage();
    const state = createEmptyAppState();
    const lessonId = 'u1-l1-manos-y-posicion';
    const { run, state: started } = await startLessonRun(storage, state, lessonId, NOW);
    const records: DecisionRecord[] = [];
    for (const slot of run.slots) {
      const outcome = enabledOutcome(slot.spot, 'optimal')!;
      records.push({
        id: `seed-${slot.slotIndex}`,
        sessionId: run.sessionId,
        mode: 'lesson',
        lessonId,
        conceptId: slot.conceptId,
        spotId: slot.spot.id,
        variantIndex: slot.spot.variantIndex,
        ruleId: slot.spot.ruleId,
        timestamp: NOW,
        profile: 'base',
        position: slot.spot.heroPosition,
        street: slot.spot.street,
        textureClass: slot.spot.textureClass,
        errorCategory: null,
        leakGroupKey: `calle:${slot.spot.street}:none`,
        chosenButton: outcome.button,
        bestButtons: [outcome.button],
        grade: 'optimal',
        score: 1,
        difficulty: slot.spot.difficulty,
        isFirstAttempt: true,
        coverage: 'en_arbol',
        xpAwarded: 10,
        elapsedMs: 100,
        microQuestion: 'none',
        markedForReview: false,
        seal: slot.spot.sourceType,
        equity: slot.spot.equity,
        potOdds: slot.spot.potOddsRequired,
        spr: slot.spot.spr,
        datasetHash: DATASET_HASH,
      });
    }
    const first = await finalizeLesson({
      storage,
      state: started,
      lessonId,
      sessionRecords: records,
      nowMs: NOW,
    });
    expect(first.xpAwarded).toBe(10);
    const second = await finalizeLesson({
      storage,
      state: first.state,
      lessonId,
      sessionRecords: records,
      nowMs: NOW + 1000,
    });
    expect(second.xpAwarded).toBe(0);
    expect(second.progressEntry.completedCount).toBe(2);
  });
});

describe('loadAppState — reconciliación de racha y hash del dataset', () => {
  it('reconcilia la racha al día local, la persiste y actualiza datasetHash', async () => {
    const storage = createMemoryStorage();
    await storage.setMeta(META_KEYS.streakState, {
      currentStreak: 5,
      longestStreak: 5,
      lastActiveDate: '2026-01-13',
      freezes: 2,
      activityDates: ['2026-01-13'],
    });
    await storage.setMeta(META_KEYS.datasetHash, 'hash-viejo');

    const state = await loadAppState(storage, NOW);
    expect(state.meta.streakState.currentStreak).toBe(5);
    expect(state.meta.streakState.freezes).toBe(1);
    expect(state.meta.streakState.lastActiveDate).toBe('2026-01-14');
    expect(state.meta.datasetHash).toBe(DATASET_HASH);
    expect(await storage.getMeta(META_KEYS.datasetHash)).toBe(DATASET_HASH);
    expect(await storage.getMeta(META_KEYS.streakState)).toEqual(state.meta.streakState);
    expect(state.meta.onboarded).toBe(false);
  });

  it('lee el progreso persistido y no rompe con meta corrupta', async () => {
    const storage = createMemoryStorage();
    await storage.setMeta(META_KEYS.onboarded, true);
    await storage.setMeta(META_KEYS.totalXp, 120);
    await storage.setMeta(META_KEYS.lessonProgress, { basura: { nope: true } });
    await storage.setMeta(META_KEYS.lessonRunCounters, 'no-es-un-mapa');

    const state = await loadAppState(storage, NOW);
    expect(state.meta.onboarded).toBe(true);
    expect(state.meta.totalXp).toBe(120);
    expect(state.meta.lessonProgress).toEqual({});
    expect(state.meta.lessonRunCounters).toEqual({});
    expect(state.meta.streakState.currentStreak).toBe(0);
  });
});

describe('markForReview — «Marcar para revisar»', () => {
  it('crea la tarjeta con dueMs = nowMs, marked true y marca los registros de la sesión', async () => {
    const storage = createMemoryStorage();
    const spot = firstSpotOfConcept('c-manos-premium');
    const optimal = enabledOutcome(spot, 'optimal')!;
    const baseState = createEmptyAppState();
    const run0 = makeDrillRun(spot);
    const recorded = await recordDecision({
      state: baseState,
      storage,
      run: run0,
      spot,
      slotIndex: 1,
      profile: 'base',
      mode: 'lesson',
      chosenButton: optimal.button,
      elapsedMs: 100,
      microQuestionResult: 'none',
      nowMs: NOW,
    });
    const runWithRecord: RunState = { ...run0, sessionRecords: [recorded.record!] };

    const result = await markForReview(storage, recorded.state, runWithRecord, spot.conceptId, NOW);
    const card = await storage.getSrsRecord(spot.conceptId);
    expect(card).not.toBeNull();
    expect(card!.marked).toBe(true);
    expect(card!.dueMs).toBe(NOW);
    expect(result.run.sessionRecords[0].markedForReview).toBe(true);
    expect(result.state.records[0].markedForReview).toBe(true);
    const persisted = await storage.getAllDecisionRecords();
    expect(persisted[0].markedForReview).toBe(true);
  });
});

describe('describeLeak — descripción determinista en español', () => {
  it('arma una frase legible por dimensión, valor y categoría', () => {
    expect(
      describeLeak({
        leakGroupKey: 'calle:river:overfold',
        dimension: 'calle',
        value: 'river',
        errorCategory: 'overfold',
        n: 8,
        suboptimal: 5,
        tasaError: 0.625,
        score: 1.7,
        status: 'activa',
      }),
    ).toBe('Calle: river — te retirás de más');

    expect(
      describeLeak({
        leakGroupKey: 'perfil:calling_station:sizing',
        dimension: 'perfil',
        value: 'calling_station',
        errorCategory: 'sizing',
        n: 4,
        suboptimal: 2,
        tasaError: 0.5,
        score: 1,
        status: 'en_observacion',
      }),
    ).toBe('Perfil: calling station — elegís mal el tamaño de apuesta (en observación)');
  });
});

describe('corpus real: 30 combinaciones spot × perfil', () => {
  it('hay al menos 30 combinaciones válidas y cada botón habilitado tiene grade resoluble', () => {
    const combos: Array<{ spot: Spot; profile: 'base' | 'calling_station' | 'nit' }> = [];
    for (const spot of CURRICULUM.spots) {
      for (const profile of spot.allowedProfiles) {
        combos.push({ spot, profile });
      }
    }
    expect(combos.length).toBeGreaterThanOrEqual(30);
    for (const combo of combos.slice(0, 30)) {
      const enabled = combo.spot.buttonOutcomes.filter((outcome) => outcome.enabled);
      expect(enabled.length).toBeGreaterThan(0);
      for (const outcome of enabled) {
        const resolved = resolveButtonOutcome(combo.spot, combo.profile, outcome.button);
        expect(resolved).toBeDefined();
        if (resolved!.coverage === 'en_arbol') {
          expect(resolved!.grade).toBeDefined();
        }
      }
    }
  });
});
