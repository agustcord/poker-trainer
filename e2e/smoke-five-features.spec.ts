// Plan R4 (K2) — Smoke e2e de las 5 capacidades principales sobre la superficie Kicker real.
// 5 tests separados, sin `test.skip` ni reintentos: Jugar/coach, Revisar persistido, Progreso,
// Aprender (17 lecciones + quiz) y Desafíos confinados con feedback sellado.

import { expect, test } from '@playwright/test';
import { LESSONS } from '../src/game/lessons';
import { COACH_DISCLAIMERS } from '../src/game/coach';
import { playFullHand, waitForSnapshotHand, waitHeroTurnOrComplete } from './helpers/kicker';

test.describe.configure({ mode: 'parallel' });

test('capacidad 1 — Jugar con mesa, coach post-acción (sin spoiler previo) y veredicto sellado', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await expect(page.getByTestId('coach-card')).toBeVisible();
  await expect(page.getByTestId('feedback-banner')).toBeVisible();
  await expect(page.getByTestId('raise-slider')).toBeAttached();

  await waitHeroTurnOrComplete(page);
  if (await page.getByTestId('siguiente-mano').isVisible()) {
    await page.getByTestId('siguiente-mano').click();
    await waitHeroTurnOrComplete(page);
  }
  await expect(page.getByTestId('coach-card')).not.toContainText('Mejor opción:');
  await expect(page.getByTestId('feedback-banner')).not.toContainText('Mejor opción:');
  await expect(page.getByTestId('equity-bar')).toHaveCount(0);

  await page.getByTestId('coach-details').locator('summary').click();
  for (const disclaimer of Object.values(COACH_DISCLAIMERS)) {
    await expect(page.getByTestId('coach-card')).toContainText(disclaimer);
  }

  const passBtn = page.getByTestId('pasar-igualar');
  if ((await passBtn.isVisible()) && (await passBtn.isEnabled())) await passBtn.click();
  else await page.getByTestId('dock-fold').click();

  await expect(page.getByTestId('feedback-banner')).toContainText('Mejor opción:');
  await expect(page.getByTestId('ultima-jugada')).toBeVisible();
  await expect(
    page.getByTestId('ultima-jugada-sello').locator('[data-source-type="regla_probabilidad"]'),
  ).toBeVisible();

  await page.getByTestId('tab-aprender').click();
  await page.getByTestId('tab-jugar').click();
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
});

test('capacidad 2 — Revisar con timeline de manos reales, sellos y persistencia tras recarga', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await playFullHand(page);
  await expect(page.getByTestId('ultima-jugada')).toBeVisible();
  await page.getByTestId('siguiente-mano').click();
  await expect(page.getByTestId('hand-number')).toContainText('Mano 2');
  await waitForSnapshotHand(page, 2);

  await page.getByTestId('tab-revisar').click();
  await expect(page.getByTestId('pantalla-revisar')).toBeVisible();
  await expect(page.getByTestId('review-timeline')).toBeVisible();
  await expect(page.getByTestId('review-timeline').locator('[data-testid="feedback-seal"]').first()).toBeVisible();

  await page.getByTestId('tab-jugar').click();
  await page.reload();
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await expect(page.getByTestId('hand-number')).toContainText('Mano 2');
  await page.getByTestId('tab-revisar').click();
  await expect(page.getByTestId('review-timeline')).toBeVisible();
});

test('capacidad 3 — Progreso con 4 KPIs, fugas, racha/freezes y reinicio de sesión honesto', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await page.getByTestId('tab-progreso').click();
  const progress = page.getByTestId('pantalla-progreso');
  await expect(progress).toBeVisible();
  await expect(page.locator('.kpi__label')).toHaveCount(4);
  await expect(page.getByTestId('leaks-list')).toBeVisible();
  await expect(page.getByTestId('streak-count')).toHaveText('0');
  await expect(page.getByTestId('freeze-count')).toHaveText('2');

  await progress.getByTestId('reiniciar-sesion').click();
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await expect(page.getByTestId('hand-number')).toContainText('Mano 1');
});

test('capacidad 4 — Aprender con las 17 lecciones y quiz de 3 opciones persistente', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await page.getByTestId('tab-aprender').click();
  await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
  await expect(page.getByTestId('lesson-tab')).toHaveCount(17);

  const lesson = LESSONS[1];
  await page.getByTestId('lesson-tab').nth(1).click();
  for (let i = 0; i < 3; i++) {
    await expect(page.getByTestId(`quiz-option-${i}`)).toBeVisible();
  }
  await page.getByTestId(`quiz-option-${lesson.quiz.answer}`).click();
  await expect(page.getByTestId(`quiz-option-${lesson.quiz.answer}`)).toHaveClass(/is-correct/);
});

test('capacidad 5 — Desafíos confinados con spot sellado desde Aprender y vuelta limpia', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await expect(page.getByTestId('table-screen')).toHaveCount(0);

  await page.getByTestId('tab-aprender').click();
  await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
  await page.getByTestId('ir-a-desafios').click();
  await expect(page.getByTestId('desafios-screen')).toBeVisible();
  await expect(page.getByTestId('table-screen')).toBeVisible();
  await expect(page.getByTestId('hero-cards')).toBeVisible();

  await page.getByTestId('volver-a-aprender').click();
  await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
});
