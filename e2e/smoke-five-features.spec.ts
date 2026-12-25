// T8 (ani-devops) — Smoke e2e de las 5 funciones mínimas + perfiles + PWA offline (§5 T8, G10–G18).
// 7 bloques como tests separados, sin `test.skip` condicional ni reintentos: cada fallo identifica
// la función exacta. Selectores estrictamente según contrato §3.6.

import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
  BUTTON_TESTID,
  CURRICULUM,
  SEAL_LABELS,
  effectiveOutcome,
  getOptimalButtonForSpot,
  getSuboptimalButtonForSpot,
  localDateOffset,
  makeDecisionRecord,
  makeSrsRecord,
  seedDatabase,
  spotById,
  type ButtonId,
  type ProfileId,
  type Spot,
  type StreakState,
} from './helpers/seedDb';

const LESSONS_SORTED = [...CURRICULUM.lessons].sort((a, b) => a.order - b.order);
const FIRST_LESSON = LESSONS_SORTED[0];
const SECOND_LESSON = LESSONS_SORTED[1];

async function waitForAppMounted(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      return page.locator('[data-testid="onboarding-screen"], [data-testid="map-screen"]').count();
    }, { timeout: 15_000 })
    .toBeGreaterThan(0);
}

async function finishOnboarding(page: Page): Promise<void> {
  await expect(page.getByTestId('onboarding-screen')).toBeVisible();
  for (let i = 0; i < 3; i++) {
    if (!(await page.getByTestId('onboarding-screen').isVisible())) break;
    await page.getByTestId('onboarding-finish').click();
  }
  await expect(page.getByTestId('map-screen')).toBeVisible();
}

/** Patrón anti-race: app montada → seed en IndexedDB → reload para que `loadAppState` lo lea. */
async function seedAndReload(
  page: Page,
  payload: Parameters<typeof seedDatabase>[1],
): Promise<void> {
  await page.goto('/');
  await waitForAppMounted(page);
  await seedDatabase(page, payload);
  await page.reload();
  await waitForAppMounted(page);
}

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth, 'sin scroll horizontal a 390 px').toBeLessThanOrEqual(
    overflow.innerWidth,
  );
}

async function assertActionButtonsLayout(page: Page): Promise<void> {
  const buttons = ['fold', 'call', 'bet33', 'bet75', 'raise'] as const;
  for (const button of buttons) {
    const locator = page.getByTestId(BUTTON_TESTID[button]);
    await expect(locator).toBeVisible();
    const box = await locator.boundingBox();
    expect(box, `bounding box de ${button}`).not.toBeNull();
    expect(box!.height, `altura táctil de ${button}`).toBeGreaterThanOrEqual(54);
    expect(box!.width, `ancho táctil de ${button}`).toBeGreaterThan(40);
  }
}

async function assertFeedbackBasics(
  page: Page,
  spot: Spot,
  profile: ProfileId,
  button: ButtonId,
): Promise<string> {
  await expect(page.getByTestId('feedback-panel')).toBeVisible();
  await expect(page.getByTestId('runout-result')).toHaveCount(0);
  const grade = await page.getByTestId('feedback-panel').getAttribute('data-grade');
  const expectedOutcome = effectiveOutcome(spot, profile, button);
  expect(grade).toBe(expectedOutcome?.coverage === 'fuera_de_arbol' ? 'off_tree' : expectedOutcome?.grade);
  expect(grade).not.toBeNull();

  const metricCount = await page.locator('[data-testid^="metric-"]').count();
  expect(metricCount).toBeLessThanOrEqual(2);

  const seal = (await page.getByTestId('feedback-seal').innerText()).trim();
  expect(SEAL_LABELS).toContain(seal);
  expect(seal).not.toContain('GTO');

  if (grade !== 'off_tree') {
    expect((await page.getByTestId('feedback-best-action').innerText()).trim().length).toBeGreaterThan(0);
    expect((await page.getByTestId('feedback-motivo').innerText()).trim().length).toBeGreaterThanOrEqual(20);
    expect((await page.getByTestId('feedback-consecuencia').innerText()).trim().length).toBeGreaterThan(0);
  }
  return grade!;
}

interface LessonPlayOptions {
  errorSlotIndexes: number[];
  checkLayoutAndMicro?: boolean;
  checkFeedback?: boolean;
  markReviewOnFirstError?: boolean;
  revealRunoutOnFirstError?: boolean;
}

interface LessonPlayResult {
  failedConceptIds: string[];
  failedSpotIdByConcept: Map<string, string>;
  failedConceptSlotCount: Map<string, number>;
  microQuestionsSeen: number;
  grades: string[];
}

/** Juega los 9 slots de la lección, sembrando errores en los índices indicados. */
async function playLessonNineSlots(
  page: Page,
  lessonId: string,
  options: LessonPlayOptions,
): Promise<LessonPlayResult> {
  const failedConceptIds: string[] = [];
  const failedSpotIdByConcept = new Map<string, string>();
  const failedConceptSlotCount = new Map<string, number>();
  const grades: string[] = [];
  let microQuestionsSeen = 0;
  let didMarkReview = false;
  let didRevealRunout = false;

  for (let slot = 0; slot < 9; slot++) {
    await expect(page.getByTestId('table-screen')).toBeVisible();
    const spotId = await page.getByTestId('table-screen').getAttribute('data-spot-id');
    expect(spotId, `spot del slot ${slot + 1} debe estar en curriculum.json`).toBeTruthy();
    const spot = spotById(spotId!);
    expect(await page.getByTestId('table-screen').getAttribute('data-concept-id')).toBe(spot.conceptId);

    if (options.checkLayoutAndMicro) {
      await assertNoHorizontalOverflow(page);
      await assertActionButtonsLayout(page);
      expect(await page.locator('[data-testid="hero-cards"] [data-card]').count()).toBe(2);
      expect((await page.getByTestId('pot-amount').innerText()).trim()).not.toBe('');
      expect((await page.getByTestId('effective-stack').innerText()).trim()).not.toBe('');

      for (const sizing of ['bet33', 'bet75'] as const) {
        const btn = page.getByTestId(BUTTON_TESTID[sizing]);
        const outcome = effectiveOutcome(spot, 'base', sizing);
        expect(await btn.getAttribute('data-enabled')).toBe(outcome?.enabled ? 'true' : 'false');
        expect(await btn.getAttribute('data-sub-label')).toBe(outcome?.sublabel);
        if (outcome?.enabled) {
          expect(outcome.sublabel).toContain('bb');
        } else {
          await expect(btn).toBeDisabled();
        }
      }
    }

    const hasMicro = slot === 2 || slot === 5 || slot === 8;
    if (hasMicro) {
      await expect(page.getByTestId('micro-question')).toBeVisible();
      microQuestionsSeen += 1;
      if (microQuestionsSeen === 1) {
        await page.getByTestId('micro-question-skip').click();
        await expect(page.getByTestId('micro-question-skip')).toBeDisabled();
      } else if (microQuestionsSeen === 2) {
        await page.locator('[data-testid^="micro-question-option-"]').first().click();
      }
    } else {
      await expect(page.getByTestId('micro-question')).toHaveCount(0);
    }

    const profile = ((await page.getByTestId('table-screen').getAttribute('data-profile')) ?? 'base') as ProfileId;
    const wantError = options.errorSlotIndexes.includes(slot);
    const button = wantError
      ? getSuboptimalButtonForSpot(spot, profile)
      : getOptimalButtonForSpot(spot, profile);

    await expect(page.getByTestId(BUTTON_TESTID[button])).toBeEnabled();
    await page.getByTestId(BUTTON_TESTID[button]).click();
    await expect(page.getByTestId('feedback-panel')).toBeVisible();

    if (wantError) {
      if (!failedConceptIds.includes(spot.conceptId)) failedConceptIds.push(spot.conceptId);
      failedSpotIdByConcept.set(spot.conceptId, spot.id);
      failedConceptSlotCount.set(
        spot.conceptId,
        (failedConceptSlotCount.get(spot.conceptId) ?? 0) + 1,
      );
    }

    const grade = options.checkFeedback
      ? await assertFeedbackBasics(page, spot, profile, button)
      : ((await page.getByTestId('feedback-panel').getAttribute('data-grade')) ?? '');
    grades.push(grade);

    if (wantError && options.markReviewOnFirstError && !didMarkReview) {
      await page.getByTestId('btn-mark-review').click();
      didMarkReview = true;
    }
    if (wantError && options.revealRunoutOnFirstError && !didRevealRunout) {
      await expect(page.getByTestId('runout-result')).toHaveCount(0);
      await page.getByTestId('btn-reveal-runout').click();
      await expect(page.getByTestId('runout-result')).toBeVisible();
      await expect(page.getByTestId('runout-disclaimer')).toBeVisible();
      expect(await page.getByTestId('feedback-panel').getAttribute('data-grade')).toBe(grade);
      didRevealRunout = true;
    }

    await page.getByTestId('btn-next-spot').click();
  }

  return { failedConceptIds, failedSpotIdByConcept, failedConceptSlotCount, microQuestionsSeen, grades };
}

test('Bloque 1 — Función 1: Mapa, 12 lecciones, desbloqueo, sin vidas y racha con Streak Freeze', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('onboarding-screen')).toBeVisible();
  await finishOnboarding(page);

  await expect(page.locator('[data-testid^="lesson-node-"]')).toHaveCount(12);
  const first = page.getByTestId(`lesson-node-${FIRST_LESSON.id}`);
  const second = page.getByTestId(`lesson-node-${SECOND_LESSON.id}`);
  await expect(first).toHaveAttribute('data-unlocked', 'true');
  await expect(first).toBeEnabled();
  await expect(second).toHaveAttribute('data-unlocked', 'false');
  await expect(second).toBeDisabled();
  await expect(page.getByTestId('nav-review')).toBeVisible();
  await expect(page.getByTestId('nav-progress')).toBeVisible();
  await expect(page.getByTestId('nav-map')).toBeVisible();
  await expect(page.getByTestId('streak-count')).toHaveText('0');
  await expect(page.getByTestId('freeze-count')).toHaveText('2');

  // Racha 5 con último día activo hace 2 días → 1 día cerrado perdido consume 1 freeze.
  const streak: StreakState = {
    currentStreak: 5,
    longestStreak: 5,
    lastActiveDate: localDateOffset(-2),
    freezes: 2,
    activityDates: [-6, -5, -4, -3, -2].map((d) => localDateOffset(d)),
  };
  await seedDatabase(page, {
    meta: { onboarded: true, streakState: streak },
    onboardedMirror: true,
  });
  await page.reload();
  await expect(page.getByTestId('map-screen')).toBeVisible();
  await expect(page.getByTestId('streak-count')).toHaveText('5');
  await expect(page.getByTestId('freeze-count')).toHaveText('1');
  // Sin vidas: todos los nodos siguen presentes y el primero operable.
  await expect(page.locator('[data-testid^="lesson-node-"]')).toHaveCount(12);
  await expect(first).toBeEnabled();
});

test('Bloque 2 — Función 2: Mesa, 5 botones táctiles, sin overflow y micro-pregunta 3 por lección', async ({
  page,
}) => {
  await seedAndReload(page, { meta: { onboarded: true }, onboardedMirror: true });
  await page.getByTestId(`lesson-node-${FIRST_LESSON.id}`).click();
  const result = await playLessonNineSlots(page, FIRST_LESSON.id, {
    errorSlotIndexes: [0, 1],
    checkLayoutAndMicro: true,
  });
  expect(result.microQuestionsSeen).toBe(3);
  expect(result.grades.length).toBe(9);
  await expect(page.getByTestId('review-loop-panel')).toBeVisible();
});

test('Bloque 3 — Función 3: Corrección antes del desenlace, ≤2 números, sellos y marcar para revisar', async ({
  page,
}) => {
  // L1 (sello Regla) para feedback por click, marcar y runout; L4 postflop para 2 métricas exactas.
  await seedAndReload(page, { meta: { onboarded: true }, onboardedMirror: true });
  await page.getByTestId(`lesson-node-${FIRST_LESSON.id}`).click();
  const result = await playLessonNineSlots(page, FIRST_LESSON.id, {
    errorSlotIndexes: [0, 1],
    checkFeedback: true,
    markReviewOnFirstError: true,
    revealRunoutOnFirstError: true,
  });
  expect(result.grades[0]).toBe('suboptimal');
  expect(result.grades.every((g) => g === 'optimal' || g === 'acceptable' || g === 'suboptimal')).toBe(true);

  // Verificación en SRS de que el concepto marcado quedó disponible para repaso inmediato.
  const markedConcept = result.failedConceptIds[0];
  const cards = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolvePromise, rejectPromise) => {
      const req = indexedDB.open('poker_trainer_db', 1);
      req.onsuccess = () => resolvePromise(req.result);
      req.onerror = () => rejectPromise(req.error);
    });
    const rows = await new Promise<Array<{ conceptId: string; marked: boolean; dueMs: number }>>(
      (resolvePromise, rejectPromise) => {
        const tx = db.transaction('srs_cards', 'readonly');
        const req = tx.objectStore('srs_cards').getAll();
        req.onsuccess = () => resolvePromise(req.result);
        req.onerror = () => rejectPromise(req.error);
      },
    );
    db.close();
    return rows;
  });
  const markedCard = cards.find((c) => c.conceptId === markedConcept);
  expect(markedCard, 'tarjeta SRS creada al marcar para revisar').toBeDefined();
  expect(markedCard!.marked).toBe(true);
  expect(markedCard!.dueMs).toBeLessThanOrEqual(Date.now());
  await page.getByTestId('nav-review').click();
  await expect(page.getByTestId('srs-review-screen')).toBeVisible();
  expect(Number(await page.getByTestId('srs-review-screen').getAttribute('data-due-count'))).toBeGreaterThanOrEqual(1);

  // Lección postflop L4: exactamente 2 métricas ['equity','potOdds'] en el primer spot.
  const lessonProgress = Object.fromEntries(
    LESSONS_SORTED.slice(0, 3).map((l) => [
      l.id,
      { completedCount: 1, bestScorePct: 100, lastCompletedDate: localDateOffset(0) },
    ]),
  );
  await seedDatabase(page, { meta: { onboarded: true, lessonProgress }, onboardedMirror: true });
  await page.reload();
  await expect(page.getByTestId('map-screen')).toBeVisible();
  const postflopLesson = LESSONS_SORTED[3];
  await page.getByTestId(`lesson-node-${postflopLesson.id}`).click();
  await expect(page.getByTestId('table-screen')).toBeVisible();
  const postflopSpotId = await page.getByTestId('table-screen').getAttribute('data-spot-id');
  const postflopSpot = spotById(postflopSpotId!);
  expect(postflopSpot.street).toBe('flop');
  expect(postflopSpot.metricsPriority).toEqual(['equity', 'potOdds']);
  const button = getOptimalButtonForSpot(postflopSpot, 'base');
  await page.getByTestId(BUTTON_TESTID[button]).click();
  await assertFeedbackBasics(page, postflopSpot, 'base', button);
  await expect(page.locator('[data-testid^="metric-"]')).toHaveCount(2);
  await expect(page.getByTestId('metric-equity')).toBeVisible();
  await expect(page.getByTestId('metric-potOdds')).toBeVisible();
});

test('Bloque 4 — Función 4: Repaso final gratis hasta acertar + SRS con variante distinta', async ({
  page,
}) => {
  await seedAndReload(page, { meta: { onboarded: true }, onboardedMirror: true });
  await page.getByTestId(`lesson-node-${FIRST_LESSON.id}`).click();
  // Slots 1 y 4 (índices 0 y 3) comparten `c-manos-premium`: 2 apariciones falladas del mismo
  // concepto para exigir rotación de variante en el repaso final.
  const played = await playLessonNineSlots(page, FIRST_LESSON.id, {
    errorSlotIndexes: [0, 3],
  });
  await expect(page.getByTestId('review-loop-panel')).toBeVisible();
  const pendingInitial = Number(
    await page.getByTestId('review-loop-panel').getAttribute('data-pending-count'),
  );
  expect(pendingInitial).toBe(played.failedConceptIds.length);
  expect(pendingInitial).toBeGreaterThan(0);

  let steps = 0;
  let testedVariantRotation = false;
  while (pendingInitial > 0) {
    const pendingNow = Number(
      await page.getByTestId('review-loop-panel').getAttribute('data-pending-count'),
    );
    if (pendingNow === 0) break;
    steps += 1;
    expect(steps).toBeLessThan(30);

    await expect(page.getByTestId('table-screen')).toBeVisible();
    const conceptId = await page.getByTestId('table-screen').getAttribute('data-concept-id');
    const spotId = await page.getByTestId('table-screen').getAttribute('data-spot-id');
    expect(played.failedConceptIds).toContain(conceptId);
    const spot = spotById(spotId!);
    expect(spot.conceptId).toBe(conceptId);
    expect(spotId).not.toBe(played.failedSpotIdByConcept.get(conceptId!));

    if (!testedVariantRotation && (played.failedConceptSlotCount.get(conceptId!) ?? 0) >= 2) {
      testedVariantRotation = true;
    }

    const button = getOptimalButtonForSpot(spot, 'base');
    await page.getByTestId(BUTTON_TESTID[button]).click();
    await expect(page.getByTestId('feedback-panel')).toBeVisible();
    expect(['optimal', 'acceptable']).toContain(
      await page.getByTestId('feedback-panel').getAttribute('data-grade'),
    );
    await page.getByTestId('btn-next-spot').click();
  }
  expect(steps).toBeGreaterThanOrEqual(pendingInitial);
  expect(testedVariantRotation).toBe(true);
  await expect(page.getByTestId('review-loop-panel')).toHaveAttribute('data-pending-count', '0');

  await page.getByTestId('review-loop-back-to-map').click();
  await expect(page.getByTestId('map-screen')).toBeVisible();
  await expect(page.getByTestId(`lesson-node-${FIRST_LESSON.id}`)).toHaveAttribute('data-completed', 'true');
  await expect(page.getByTestId(`lesson-node-${SECOND_LESSON.id}`)).toHaveAttribute('data-unlocked', 'true');
  await page.reload();
  await expect(page.getByTestId('map-screen')).toBeVisible();
  await expect(page.getByTestId(`lesson-node-${FIRST_LESSON.id}`)).toHaveAttribute('data-completed', 'true');
  await expect(page.getByTestId('freeze-count')).toHaveText('2');

  // (b) SRS con variante en día siguiente simulado.
  const conceptX = CURRICULUM.concepts[0].id;
  const variants = CURRICULUM.spots.filter((s) => s.conceptId === conceptX);
  expect(variants.length).toBeGreaterThanOrEqual(2);
  const yesterday = Date.now() - 24 * 60 * 60 * 1000;
  await seedDatabase(page, {
    srsCards: [
      makeSrsRecord(conceptX, {
        dueMs: yesterday,
        lastVariantId: variants[0].id,
        reviewCount: 1,
        marked: true,
        lastReviewMs: yesterday - 60_000,
      }),
    ],
    meta: { onboarded: true },
    onboardedMirror: true,
  });
  await page.reload();
  await expect(page.getByTestId('map-screen')).toBeVisible();
  await page.getByTestId('nav-review').click();
  await expect(page.getByTestId('srs-review-screen')).toBeVisible();
  expect(Number(await page.getByTestId('srs-review-screen').getAttribute('data-due-count'))).toBeGreaterThanOrEqual(1);
  await page.getByTestId('srs-start-button').click();
  await expect(page.getByTestId('table-screen')).toBeVisible();
  expect(await page.getByTestId('table-screen').getAttribute('data-concept-id')).toBe(conceptX);
  expect(await page.getByTestId('table-screen').getAttribute('data-spot-id')).not.toBe(
    variants[0].id,
  );
});

/** Semilla deliberada para ≥2 fugas activas y skill base > skill nit. */
function makeProgressSeedRecords() {
  const flopSpots = CURRICULUM.spots.filter(
    (s) => s.street === 'flop' && s.allowedProfiles.includes('base'),
  );
  const riverNitSpots = CURRICULUM.spots.filter(
    (s) => s.street === 'river' && s.allowedProfiles.includes('nit'),
  );
  expect(flopSpots.length).toBeGreaterThan(16);
  expect(riverNitSpots.length).toBeGreaterThanOrEqual(10);
  const now = Date.now();
  const records = [];
  for (let i = 0; i < 10; i++) {
    records.push(
      makeDecisionRecord(riverNitSpots[i], {
        profile: 'nit',
        grade: 'suboptimal',
        chosenButton: 'fold',
        errorCategory: 'overfold',
        timestamp: now - 500_000 + i * 1000,
      }),
    );
  }
  for (let i = 0; i < 10; i++) {
    records.push(
      makeDecisionRecord(flopSpots[i], {
        profile: 'base',
        grade: 'optimal',
        errorCategory: null,
        timestamp: now - 400_000 + i * 1000,
      }),
    );
  }
  for (let i = 0; i < 6; i++) {
    records.push(
      makeDecisionRecord(flopSpots[10 + i], {
        profile: 'base',
        grade: 'suboptimal',
        chosenButton: 'call',
        errorCategory: 'overcall',
        timestamp: now - 300_000 + i * 1000,
      }),
    );
  }
  return records;
}

async function answerFirstDrillSpotAndReadXp(
  context: BrowserContext,
  delayMs: number,
): Promise<number> {
  const page = await context.newPage();
  await seedDatabaseOnFreshPage(page);
  await page.getByTestId('nav-progress').click();
  await expect(page.getByTestId('progress-screen')).toBeVisible();
  const xpBefore = Number(await page.getByTestId('xp-value').innerText());
  await page.getByTestId('leak-drill-button').first().click();
  await expect(page.getByTestId('table-screen')).toBeVisible();
  const spotId = await page.getByTestId('table-screen').getAttribute('data-spot-id');
  const spot = spotById(spotId!);
  const profile = ((await page.getByTestId('table-screen').getAttribute('data-profile')) ?? 'base') as ProfileId;
  if (delayMs > 0) await page.waitForTimeout(delayMs);
  const button = getOptimalButtonForSpot(spot, profile);
  await page.getByTestId(BUTTON_TESTID[button]).click();
  await expect(page.getByTestId('feedback-panel')).toBeVisible();
  await page.getByTestId('nav-progress').click();
  await expect(page.getByTestId('progress-screen')).toBeVisible();
  const xpAfter = Number(await page.getByTestId('xp-value').innerText());
  await page.close();
  return xpAfter - xpBefore;
}

async function seedDatabaseOnFreshPage(page: Page): Promise<void> {
  await page.goto('/');
  await waitForAppMounted(page);
  await seedDatabase(page, {
    decisionLog: makeProgressSeedRecords(),
    meta: { onboarded: true, totalXp: 120 },
    onboardedMirror: true,
  });
  await page.reload();
  await waitForAppMounted(page);
}

test('Bloque 5 — Función 5: XP separado de habilidad, sin bonus de velocidad, perfiles y fugas a tandas de 6', async ({
  browser,
  page,
}) => {
  await seedDatabaseOnFreshPage(page);
  await page.getByTestId('nav-progress').click();
  await expect(page.getByTestId('progress-screen')).toBeVisible();
  expect(Number(await page.getByTestId('xp-value').innerText())).toBe(120);
  const baseSkill = Number(await page.getByTestId('skill-profile-base').getAttribute('data-skill'));
  const nitSkill = Number(await page.getByTestId('skill-profile-nit').getAttribute('data-skill'));
  expect(Number.isFinite(baseSkill) && Number.isFinite(nitSkill)).toBe(true);
  expect(baseSkill).toBeGreaterThan(nitSkill);
  const leakCount = await page.getByTestId('leak-item').count();
  expect(leakCount).toBeGreaterThanOrEqual(2);
  expect(leakCount).toBeLessThanOrEqual(3);

  // Tanda de 6 decisiones desde la primera fuga.
  await page.getByTestId('leak-drill-button').first().click();
  const seenSpotIds: string[] = [];
  while ((await page.getByTestId('table-screen').count()) > 0) {
    const spotId = await page.getByTestId('table-screen').getAttribute('data-spot-id');
    seenSpotIds.push(spotId!);
    const spot = spotById(spotId!);
    const profile = ((await page.getByTestId('table-screen').getAttribute('data-profile')) ?? 'base') as ProfileId;
    const button = getOptimalButtonForSpot(spot, profile);
    await page.getByTestId(BUTTON_TESTID[button]).click();
    await expect(page.getByTestId('feedback-panel')).toBeVisible();
    await page.getByTestId('btn-next-spot').click();
  }
  expect(seenSpotIds.length).toBe(6);
  await expect(page.getByTestId('lesson-done')).toBeVisible();

  // Sin bonus de velocidad: 2000 ms vs 0 ms en el mismo escenario de primer intento.
  const contextSlow = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const contextFast = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const deltaSlow = await answerFirstDrillSpotAndReadXp(contextSlow, 2000);
    const deltaFast = await answerFirstDrillSpotAndReadXp(contextFast, 0);
    expect(deltaSlow).toBe(10);
    expect(deltaFast).toBe(deltaSlow);
  } finally {
    await contextSlow.close();
    await contextFast.close();
  }
});

test('Bloque 6 — Perfiles en L11/L12: chip, disclaimer literal y sello de ajuste direccional', async ({
  page,
}) => {
  const lessonProgress = Object.fromEntries(
    LESSONS_SORTED.slice(0, 10).map((l) => [
      l.id,
      { completedCount: 1, bestScorePct: 100, lastCompletedDate: localDateOffset(0) },
    ]),
  );
  await seedAndReload(page, {
    meta: { onboarded: true, lessonProgress },
    onboardedMirror: true,
  });
  await expect(page.getByTestId('lesson-node-u4-l11-calling-station')).toBeEnabled();
  await page.getByTestId('lesson-node-u4-l11-calling-station').click();

  let verifiedAdjustment = false;
  let verifiedBase = false;
  for (let slot = 0; slot < 9 && (!verifiedAdjustment || !verifiedBase); slot++) {
    await expect(page.getByTestId('table-screen')).toBeVisible();
    const spotId = await page.getByTestId('table-screen').getAttribute('data-spot-id');
    const spot = spotById(spotId!);
    await expect(page.getByTestId('profile-chip')).toBeVisible();
    await expect(page.getByTestId('profile-disclaimer')).toHaveText(
      'El rival sigue el guion de este ejercicio; este perfil ajusta el criterio de la situación.',
    );

    if (!verifiedAdjustment) {
      const adj = spot.profiles.calling_station;
      const changedButton = adj
        ? (Object.keys(adj.buttonOverrides) as ButtonId[]).find(
            (b) =>
              adj.buttonOverrides[b]?.grade !== undefined &&
              adj.buttonOverrides[b]?.grade !== effectiveOutcome(spot, 'base', b)?.grade &&
              effectiveOutcome(spot, 'calling_station', b)?.enabled,
          )
        : undefined;
      if (changedButton) {
        await page.getByTestId('profile-chip').locator('[data-profile="calling_station"]').click();
        await expect(page.getByTestId('table-screen')).toHaveAttribute('data-profile', 'calling_station');
        await expect(page.getByTestId('profile-disclaimer')).toHaveText(
          'El rival sigue el guion de este ejercicio; este perfil ajusta el criterio de la situación.',
        );
        await page.getByTestId(BUTTON_TESTID[changedButton]).click();
        await expect(page.getByTestId('feedback-panel')).toBeVisible();
        expect(await page.getByTestId('feedback-seal').innerText()).toBe(
          'Ajuste direccional a un supuesto',
        );
        verifiedAdjustment = true;
      } else {
        const fallback = getOptimalButtonForSpot(spot, 'base');
        await page.getByTestId(BUTTON_TESTID[fallback]).click();
        await expect(page.getByTestId('feedback-panel')).toBeVisible();
      }
    } else if (!verifiedBase) {
      await page.getByTestId('profile-chip').locator('[data-profile="base"]').click();
      await expect(page.getByTestId('table-screen')).toHaveAttribute('data-profile', 'base');
      const button = getOptimalButtonForSpot(spot, 'base');
      await page.getByTestId(BUTTON_TESTID[button]).click();
      await expect(page.getByTestId('feedback-panel')).toBeVisible();
      expect(await page.getByTestId('feedback-seal').innerText()).not.toBe(
        'Ajuste direccional a un supuesto',
      );
      verifiedBase = true;
    }

    await page.getByTestId('btn-next-spot').click();
  }
  expect(verifiedAdjustment).toBe(true);
  expect(verifiedBase).toBe(true);
});

test('Bloque 7 — Offline PWA en localhost y cero textos «GTO aproximada» en pantallas', async ({
  page,
  context,
}) => {
  await page.goto('http://localhost:4173');
  await finishOnboarding(page);
  await expect(page.locator('body')).not.toContainText('GTO aproximada');

  const swState = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolvePromise) => {
        window.addEventListener('load', () => resolvePromise(), { once: true });
        window.location.reload();
        setTimeout(resolvePromise, 5000);
      });
    }
    return {
      controller: navigator.serviceWorker.controller !== null,
      ready: true,
    };
  });
  expect(swState.ready).toBe(true);
  expect(swState.controller, 'Service Worker controla el origen').toBe(true);

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByTestId('map-screen')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('GTO aproximada');
    await page.getByTestId(`lesson-node-${FIRST_LESSON.id}`).click();
    await expect(page.getByTestId('table-screen')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('GTO aproximada');
    const spotId = await page.getByTestId('table-screen').getAttribute('data-spot-id');
    const spot = spotById(spotId!);
    const button = getOptimalButtonForSpot(spot, 'base');
    await page.getByTestId(BUTTON_TESTID[button]).click();
    await expect(page.getByTestId('feedback-panel')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('GTO aproximada');
    await page.getByTestId('nav-review').click();
    await expect(page.getByTestId('srs-review-screen')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('GTO aproximada');
    await page.getByTestId('nav-progress').click();
    await expect(page.getByTestId('progress-screen')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('GTO aproximada');
  } finally {
    await context.setOffline(false);
  }
});
