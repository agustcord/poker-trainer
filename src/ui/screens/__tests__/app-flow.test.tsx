// @vitest-environment jsdom
// T7 — Tests de integración de la app real (jsdom, `createMemoryStorage()` inyectado por
// `storageOverride` y reloj fijo por `initialNowMs`):
//  1. flujo lección completo de 9 decisiones con 1 error → repaso final → desbloqueo
//  2. mapa recién onboarded: 12 nodos, sólo la primera lección desbloqueada
//  3. drill de fuga con 6 decisiones exactas
//  4. import inválido: mensaje en pantalla y XP previo intacto
//  5. persistencia tras desmontar y volver a montar
//  6. rama `?spike=1` (harness de T1) sigue viva
//  7. contrato de scoring: `data-grade` mostrado === `grade` persistido en 30 combinaciones

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../../App';
import type { ButtonId, DecisionRecord, ProfileId, Spot } from '../../../domain/types';
import { createMemoryStorage } from '../../../storage/memoryAdapter';
import { META_KEYS, type StoragePort } from '../../../storage/types';
import { BUTTON_TESTID, TESTID } from '../../dataTestIds';
import {
  CURRICULUM,
  DATASET_HASH,
  buildDrillRun,
  createEmptyAppState,
  finalizeLesson,
  recordDecision,
  startLessonRun,
} from '../../sessionController';
import { TableExercise } from '../../table/TableExercise';

const NOW_MS = new Date(2026, 0, 15, 23, 30).getTime();

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

function renderApp(storage: StoragePort) {
  return render(<App storageOverride={storage} initialNowMs={() => NOW_MS} />);
}

function spotById(id: string): Spot {
  const spot = CURRICULUM.spots.find((item) => item.id === id);
  if (!spot) throw new Error(`spot inexistente en el currículo: ${id}`);
  return spot;
}

function outcomeFor(spot: Spot, grade: 'optimal' | 'acceptable' | 'suboptimal') {
  return spot.buttonOutcomes.find(
    (outcome) => outcome.enabled && outcome.coverage === 'en_arbol' && outcome.grade === grade,
  );
}

async function completeOnboarding(user: ReturnType<typeof userEvent.setup>) {
  const finish = await screen.findByTestId(TESTID.onboardingFinish);
  await user.click(finish);
  await user.click(screen.getByTestId(TESTID.onboardingFinish));
  await user.click(screen.getByTestId(TESTID.onboardingFinish));
  await screen.findByTestId(TESTID.mapScreen);
}

function seedLeakRecords(nowMs: number): DecisionRecord[] {
  const spots = CURRICULUM.spots.filter((spot) => spot.conceptId === 'c-river-call-exacto');
  const records: DecisionRecord[] = [];
  for (let index = 0; index < 8; index++) {
    const spot = spots[index % spots.length];
    records.push({
      id: `seed-leak-${index}`,
      sessionId: 'seed-session',
      mode: 'lesson',
      conceptId: spot.conceptId,
      spotId: spot.id,
      variantIndex: spot.variantIndex,
      ruleId: spot.ruleId,
      timestamp: nowMs - 60_000 + index,
      profile: 'base',
      position: 'BTN',
      street: 'river',
      textureClass: 'seca',
      errorCategory: 'overfold',
      leakGroupKey: 'calle:river:overfold',
      chosenButton: 'fold',
      bestButtons: ['call'],
      grade: 'suboptimal',
      score: 0,
      difficulty: 2,
      isFirstAttempt: true,
      coverage: 'en_arbol',
      xpAwarded: 0,
      elapsedMs: 1500,
      microQuestion: 'none',
      markedForReview: false,
      seal: 'regla_probabilidad',
      equity: 0.45,
      potOdds: 0.3,
      spr: 1.5,
      datasetHash: DATASET_HASH,
    });
  }
  return records;
}

describe('App — flujo de lección completo', () => {
  it('9 decisiones con 1 error: 3 micro-preguntas, repaso final y desbloqueo de la lección siguiente', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    renderApp(storage);
    await completeOnboarding(user);

    const lessons = [...CURRICULUM.lessons].sort((a, b) => a.order - b.order);
    const lesson1 = lessons[0];
    const lesson2 = lessons[1];
    expect(lesson1.id).toBe('u1-l1-manos-y-posicion');

    await user.click(screen.getByTestId(`lesson-node-${lesson1.id}`));
    await screen.findByTestId(TESTID.tableScreen);

    let microQuestions = 0;
    let failedConceptId: string | null = null;

    for (let slot = 0; slot < 9; slot++) {
      const table = await screen.findByTestId(TESTID.tableScreen);
      const spotId = table.getAttribute('data-spot-id');
      expect(spotId).toBeTruthy();
      const spot = spotById(spotId as string);

      if (screen.queryByTestId(TESTID.microQuestion)) microQuestions += 1;

      const outcome = slot === 0 ? outcomeFor(spot, 'suboptimal') : outcomeFor(spot, 'optimal');
      if (!outcome) throw new Error(`sin botón evaluable en el slot ${slot} (${spot.id})`);
      if (slot === 0) failedConceptId = spot.conceptId;

      await user.click(screen.getByTestId(BUTTON_TESTID[outcome.button]));
      await screen.findByTestId(TESTID.feedbackPanel);
      await user.click(screen.getByTestId(TESTID.btnNextSpot));

      if (slot < 8) {
        await waitFor(() => {
          const next = screen.getByTestId(TESTID.tableScreen);
          expect(next.getAttribute('data-spot-id')).not.toBe(spotId);
        });
      }
    }

    // Exactamente 3 micro-preguntas en la corrida (slots 3, 6 y 9).
    expect(microQuestions).toBe(3);

    // Repaso final con el concepto fallado.
    const reviewPanel = await screen.findByTestId(TESTID.reviewLoopPanel);
    expect(reviewPanel.getAttribute('data-pending-count')).toBe('1');
    const reviewTable = within(reviewPanel).getByTestId(TESTID.tableScreen);
    const reviewSpot = spotById(reviewTable.getAttribute('data-spot-id') as string);
    expect(reviewSpot.conceptId).toBe(failedConceptId);

    const reviewOptimal = outcomeFor(reviewSpot, 'optimal');
    expect(reviewOptimal).toBeTruthy();
    await user.click(screen.getByTestId(BUTTON_TESTID[reviewOptimal!.button]));
    await screen.findByTestId(TESTID.feedbackPanel);
    await user.click(screen.getByTestId(TESTID.btnNextSpot));

    await waitFor(() => {
      expect(screen.getByTestId(TESTID.reviewLoopPanel).getAttribute('data-pending-count')).toBe('0');
    });

    await user.click(screen.getByTestId('review-loop-back-to-map'));
    const map = await screen.findByTestId(TESTID.mapScreen);
    expect(within(map).getByTestId(`lesson-node-${lesson1.id}`).getAttribute('data-completed')).toBe(
      'true',
    );
    expect(within(map).getByTestId(`lesson-node-${lesson2.id}`).getAttribute('data-unlocked')).toBe(
      'true',
    );
  }, 30000);
});

describe('App — mapa', () => {
  it('recién onboarded: exactamente 12 nodos de lección y sólo la primera desbloqueada', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    renderApp(storage);
    await completeOnboarding(user);

    const map = await screen.findByTestId(TESTID.mapScreen);
    const nodes = map.querySelectorAll('[data-testid^="lesson-node-"]');
    expect(nodes.length).toBe(12);

    const lessons = [...CURRICULUM.lessons].sort((a, b) => a.order - b.order);
    lessons.forEach((lesson, index) => {
      const node = within(map).getByTestId(`lesson-node-${lesson.id}`) as HTMLButtonElement;
      if (index === 0) {
        expect(node.getAttribute('data-unlocked')).toBe('true');
        expect(node.disabled).toBe(false);
      } else {
        expect(node.getAttribute('data-unlocked')).toBe('false');
        expect(node.disabled).toBe(true);
      }
      expect(node.getAttribute('data-completed')).toBe('false');
    });

    // Racha y freezes visibles desde el arranque.
    expect(within(map).getByTestId(TESTID.streakCount).textContent).toBe('0');
    expect(within(map).getByTestId(TESTID.freezeCount).textContent).toBe('2');
  });

  it('las 3 pestañas de navegación están siempre disponibles y llevan a cada pantalla', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    renderApp(storage);
    await completeOnboarding(user);

    await user.click(screen.getByTestId(TESTID.navProgress));
    await screen.findByTestId(TESTID.progressScreen);

    await user.click(screen.getByTestId(TESTID.navReview));
    await screen.findByTestId(TESTID.srsReviewScreen);

    await user.click(screen.getByTestId(TESTID.navMap));
    await screen.findByTestId(TESTID.mapScreen);
  });
});

describe('App — drill de fuga', () => {
  it('desde Progreso: 1..3 fugas visibles, click en «Practicar tanda» y exactamente 6 decisiones', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    await storage.setMeta(META_KEYS.onboarded, true);
    for (const record of seedLeakRecords(NOW_MS)) {
      await storage.putDecisionRecord(record);
    }

    renderApp(storage);
    await screen.findByTestId(TESTID.mapScreen);
    await user.click(screen.getByTestId(TESTID.navProgress));

    const progress = await screen.findByTestId(TESTID.progressScreen);
    const leakItems = within(progress).getAllByTestId(TESTID.leakItem);
    expect(leakItems.length).toBeGreaterThanOrEqual(1);
    expect(leakItems.length).toBeLessThanOrEqual(3);
    expect(leakItems[0].getAttribute('data-leak-key')).toBeTruthy();

    await user.click(within(leakItems[0]).getByTestId(TESTID.leakDrillButton));
    await screen.findByTestId(TESTID.tableScreen);

    let decisions = 0;
    for (let step = 0; step < 6; step++) {
      const table = await screen.findByTestId(TESTID.tableScreen);
      const spot = spotById(table.getAttribute('data-spot-id') as string);
      const enabled = spot.buttonOutcomes.find((outcome) => outcome.enabled);
      if (!enabled) throw new Error(`spot sin botones habilitados: ${spot.id}`);

      await user.click(screen.getByTestId(BUTTON_TESTID[enabled.button as ButtonId]));
      await screen.findByTestId(TESTID.feedbackPanel);
      decisions += 1;
      await user.click(screen.getByTestId(TESTID.btnNextSpot));

      if (step < 5) {
        await waitFor(() => {
          const next = screen.getByTestId(TESTID.tableScreen);
          expect(next.getAttribute('data-spot-id')).not.toBe(spot.id);
        });
      }
    }

    expect(decisions).toBe(6);
    await screen.findByTestId('lesson-done');
  }, 30000);
});

describe('App — export / import de progreso', () => {
  it('un archivo inválido muestra el mensaje de error y conserva el XP previo', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    await storage.setMeta(META_KEYS.onboarded, true);
    await storage.setMeta(META_KEYS.totalXp, 50);

    renderApp(storage);
    await screen.findByTestId(TESTID.mapScreen);
    await user.click(screen.getByTestId(TESTID.navProgress));

    const progress = await screen.findByTestId(TESTID.progressScreen);
    expect(within(progress).getByTestId(TESTID.xpValue).textContent).toBe('50');

    const badFile = new File(['{"schemaVersion":2,"exportedAt":"2026-01-15T00:00:00.000Z"}'], 'malo.json', {
      type: 'application/json',
    });
    const input = within(progress).getByTestId(TESTID.importProgressInput) as HTMLInputElement;
    await user.upload(input, badFile);

    const message = await screen.findByTestId('import-message');
    expect(message.textContent).toContain('No se pudo importar');
    expect(screen.getByTestId(TESTID.xpValue).textContent).toBe('50');
  });

  it('round-trip: exportar un backup y reimportarlo en otra base conserva el progreso', async () => {
    const source = createMemoryStorage();
    await source.setMeta(META_KEYS.onboarded, true);
    await source.setMeta(META_KEYS.totalXp, 42);
    const backup = await source.exportAll();
    const serialized = JSON.stringify(backup);

    const target = createMemoryStorage();
    const parsed = JSON.parse(serialized) as typeof backup;
    await target.importAll(parsed);
    expect(await target.getMeta(META_KEYS.totalXp)).toBe(42);
    expect(await target.getMeta(META_KEYS.onboarded)).toBe(true);

    renderApp(target);
    await screen.findByTestId(TESTID.mapScreen);
    await userEvent.setup({ delay: null }).click(screen.getByTestId(TESTID.navProgress));
    expect((await screen.findByTestId(TESTID.xpValue)).textContent).toBe('42');
  });
});

describe('App — persistencia entre montajes', () => {
  it('desmontar y volver a montar con la misma base conserva XP y lección completada', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    await storage.setMeta(META_KEYS.onboarded, true);

    // Se siembra una lección completada con el controlador real (mismo camino que la app).
    const { run, state: started } = await startLessonRun(
      storage,
      createEmptyAppState(),
      'u1-l1-manos-y-posicion',
      NOW_MS,
    );
    let state = started;
    let activeRun = run;
    for (const slot of run.slots) {
      const outcome = outcomeFor(slot.spot, 'optimal');
      if (!outcome) throw new Error(`sin optimal en ${slot.spot.id}`);
      const result = await recordDecision({
        state,
        storage,
        run: activeRun,
        spot: slot.spot,
        slotIndex: slot.slotIndex,
        profile: activeRun.activeProfile,
        mode: 'lesson',
        chosenButton: outcome.button,
        elapsedMs: 150,
        microQuestionResult: 'none',
        nowMs: NOW_MS,
      });
      state = result.state;
      activeRun = {
        ...activeRun,
        sessionRecords: [...activeRun.sessionRecords, result.record!],
        attemptedSlotIndexes: [...activeRun.attemptedSlotIndexes, slot.slotIndex],
      };
    }
    const finalized = await finalizeLesson({
      storage,
      state,
      lessonId: 'u1-l1-manos-y-posicion',
      sessionRecords: activeRun.sessionRecords,
      nowMs: NOW_MS,
    });
    const expectedXp = String(finalized.state.meta.totalXp);
    expect(Number(expectedXp)).toBeGreaterThan(0);

    const first = renderApp(storage);
    await screen.findByTestId(TESTID.mapScreen);
    expect(
      screen.getByTestId('lesson-node-u1-l1-manos-y-posicion').getAttribute('data-completed'),
    ).toBe('true');
    await user.click(screen.getByTestId(TESTID.navProgress));
    expect((await screen.findByTestId(TESTID.xpValue)).textContent).toBe(expectedXp);
    first.unmount();

    window.history.replaceState(null, '', '/');
    renderApp(storage);
    await screen.findByTestId(TESTID.mapScreen);
    expect(
      screen.getByTestId('lesson-node-u1-l1-manos-y-posicion').getAttribute('data-completed'),
    ).toBe('true');
    await user.click(screen.getByTestId(TESTID.navProgress));
    expect((await screen.findByTestId(TESTID.xpValue)).textContent).toBe(expectedXp);
  });
});

describe('App — rama heredada ?spike=1', () => {
  it('monta el panel de benchmark de T1 con el botón run-spike', async () => {
    window.history.pushState({}, '', '/?spike=1');
    render(<App />);
    await screen.findByTestId('run-spike');
    expect(window.location.search).toContain('spike=1');
  });
});

describe('contrato de scoring TableExercise ↔ sessionController', () => {
  it('el data-grade mostrado coincide con el grade persistido en 30 combinaciones spot × perfil', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();

    const combos: Array<{ spot: Spot; profile: ProfileId }> = [];
    for (const spot of CURRICULUM.spots) {
      for (const profile of spot.allowedProfiles) combos.push({ spot, profile });
    }
    const step = Math.ceil(combos.length / 30);
    const sample = combos.filter((_, index) => index % step === 0).slice(0, 30);
    expect(sample.length).toBe(30);

    for (const { spot, profile } of sample) {
      const enabled = spot.buttonOutcomes.find((outcome) => outcome.enabled);
      expect(enabled).toBeDefined();
      const button = enabled!.button;

      const view = render(
        <TableExercise
          spot={spot}
          activeProfile={profile}
          mode="lesson"
          microQuestion={null}
          onCommitDecision={() => {}}
          onNext={() => {}}
          onMarkReview={() => {}}
        />,
      );
      await user.click(screen.getByTestId(BUTTON_TESTID[button]));
      const shown = screen.getByTestId(TESTID.feedbackPanel).getAttribute('data-grade');
      view.unmount();

      const result = await recordDecision({
        state: createEmptyAppState(),
        storage,
        run: buildDrillRun([spot], 'contrato', 'contrato', profile, NOW_MS),
        spot,
        slotIndex: 1,
        profile,
        mode: 'lesson',
        chosenButton: button,
        elapsedMs: 100,
        microQuestionResult: 'none',
        nowMs: NOW_MS,
      });

      if (shown === 'off_tree') {
        expect(result.skippedScoring).toBe(true);
      } else {
        expect(result.skippedScoring).toBe(false);
        expect(result.record?.grade).toBe(shown);
      }
    }
  }, 60000);
});
