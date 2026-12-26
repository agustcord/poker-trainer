// Flujo completo Kicker R5-2 en desktop 1280×800:
// Jugar con coach post-acción (sin spoiler previo; feedback en banner + CoachCard al actuar) →
// mano completa → Última jugada sellada → Siguiente mano → Revisar → Progreso → Aprender →
// recarga y verificación de persistencia (mano, stack, historial y progreso de lección).

import { expect, test } from '@playwright/test';
import { LESSONS } from '../src/game/lessons';
import { COACH_DISCLAIMERS } from '../src/game/coach';
import { playFullHand, waitForSnapshotHand, waitHeroTurnOrComplete } from './helpers/kicker';

test.use({ viewport: { width: 1280, height: 800 } });

test('flujo Kicker completo con feedback post-acción y persistencia real tras recargar', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await expect(page.getByTestId('tab-jugar')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('onboarding-screen')).toHaveCount(0);
  await expect(page.getByTestId('map-screen')).toHaveCount(0);

  // Fuentes locales cargadas en el navegador real.
  await page.evaluate(() => document.fonts.ready);
  const fontsOk = await page.evaluate(() => ({
    fraunces: document.fonts.check('600 28px Fraunces'),
    dmSans: document.fonts.check('400 16px "DM Sans"'),
  }));
  expect(fontsOk.fraunces).toBe(true);
  expect(fontsOk.dmSans).toBe(true);

  // Coach post-acción: sin toggle de modo, sin recomendación ni equity antes de actuar.
  await expect(page.getByTestId('coach-mode-live')).toHaveCount(0);
  await expect(page.getByTestId('coach-mode-after')).toHaveCount(0);
  await waitHeroTurnOrComplete(page);
  if (await page.getByTestId('siguiente-mano').isVisible()) {
    await page.getByTestId('siguiente-mano').click();
    await waitHeroTurnOrComplete(page);
  }
  await expect(page.getByTestId('coach-card')).toContainText(
    'El coach analiza tu jugada cuando la hacés.',
  );
  await expect(page.getByTestId('coach-card')).not.toContainText('Mejor opción:');
  await expect(page.getByTestId('feedback-banner')).not.toContainText('Mejor opción:');
  await expect(page.getByTestId('equity-bar')).toHaveCount(0);

  // Descargos honestos agrupados en un único details plegado: se expanden al abrir.
  await page.getByTestId('coach-details').locator('summary').click();
  for (const disclaimer of Object.values(COACH_DISCLAIMERS)) {
    await expect(page.getByTestId('coach-card')).toContainText(disclaimer);
  }
  await page.getByTestId('coach-details').locator('summary').click();

  // Actuar del héroe revela feedback inmediato en banner y en CoachCard.
  const passFirst = page.getByTestId('pasar-igualar');
  if ((await passFirst.isVisible()) && (await passFirst.isEnabled())) await passFirst.click();
  else await page.getByTestId('dock-fold').click();
  await expect(page.getByTestId('feedback-banner')).toContainText('Mejor opción:');
  await expect(page.getByTestId('ultima-jugada')).toBeVisible();

  // Jugar mano completa con botones reales del dock.
  await playFullHand(page);
  await expect(page.getByTestId('siguiente-mano')).toBeVisible();
  await expect(page.getByTestId('ultima-jugada')).toBeVisible();
  await expect(
    page.getByTestId('ultima-jugada-sello').locator('[data-source-type="regla_probabilidad"]'),
  ).toBeVisible();

  // Siguiente mano → Mano 2, persistencia de snapshot confirmada en IndexedDB.
  await page.getByTestId('siguiente-mano').click();
  await expect(page.getByTestId('hand-number')).toContainText('Mano 2');
  await waitForSnapshotHand(page, 2);
  const stackBeforeReload = await page.getByTestId('hero-stack').innerText();

  // Revisar: timeline con manos reales y sello por decisión.
  await page.getByTestId('tab-revisar').click();
  await expect(page.getByTestId('pantalla-revisar')).toBeVisible();
  const timeline = page.getByTestId('review-timeline');
  await expect(timeline).toBeVisible();
  await expect(timeline.locator('[data-testid="feedback-seal"]').first()).toBeVisible();
  await expect(page.getByTestId('pantalla-revisar')).not.toContainText('Ejemplos simulados');

  // Progreso: KPIs, 4 fugas, racha y freezes.
  await page.getByTestId('tab-progreso').click();
  await expect(page.getByTestId('pantalla-progreso')).toBeVisible();
  await expect(page.locator('.kpi__label')).toHaveCount(4);
  await expect(page.getByTestId('leaks-list')).toBeVisible();
  await expect(page.getByTestId('streak-count')).toBeVisible();
  await expect(page.getByTestId('freeze-count')).toBeVisible();

  // Aprender: 17 lecciones, abrir primera lección y responder su quiz de 3 opciones.
  await page.getByTestId('tab-aprender').click();
  await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
  await expect(page.getByTestId('lesson-tab')).toHaveCount(17);
  await page.getByTestId('lesson-tab').first().click();
  await expect(page.getByTestId('quiz-option-0')).toBeVisible();
  await expect(page.getByTestId('quiz-option-2')).toBeVisible();
  const firstLesson = LESSONS[0];
  await page.getByTestId(`quiz-option-${firstLesson.quiz.answer}`).click();
  await expect(page.getByTestId(`quiz-option-${firstLesson.quiz.answer}`)).toHaveClass(/is-correct/);
  await expect(page.getByTestId('ir-a-desafios')).toBeVisible();

  // Volver a Jugar y recargar: mano, stack, historial de Revisión y quiz persisten.
  await page.getByTestId('tab-jugar').click();
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await expect(page.getByTestId('hand-number')).toContainText('Mano 2');
  await expect(page.getByTestId('hero-stack')).toHaveText(stackBeforeReload);

  await page.getByTestId('tab-revisar').click();
  await expect(page.getByTestId('review-timeline')).toBeVisible();
  await expect(
    page.getByTestId('review-timeline').locator('[data-testid="feedback-seal"]').first(),
  ).toBeVisible();

  await page.getByTestId('tab-aprender').click();
  await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
  await expect(page.getByTestId(`quiz-option-${firstLesson.quiz.answer}`)).toHaveClass(/is-correct/);
});
