// Plan R4 (K2) — Offline real con Service Worker precacheado (fuentes woff2 incluidas):
// espera `navigator.serviceWorker.ready` + `controller` antes de `context.setOffline(true)`,
// recarga sin red y verifica acción del dock, coach/veredicto sellado y fuentes Fraunces/DM Sans.

import { expect, test } from '@playwright/test';
import { COACH_DISCLAIMERS } from '../src/game/coach';
import { waitHeroTurnOrComplete } from './helpers/kicker';

test('offline tras SW activo: recarga, acción con veredicto sellado y fuentes locales cargadas', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();

  // Esperar SW listo y tomar control de la página (clientsClaim); si recién se activa, recargar online.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  let hasController = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
  if (!hasController) {
    await page.reload();
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    hasController = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
  }
  expect(hasController).toBe(true);

  // Asegurar que las fuentes ya se descargaron y están cacheadas antes de cortar la red.
  await page.evaluate(async () => {
    await document.fonts.load('600 28px Fraunces');
    await document.fonts.load('400 16px "DM Sans"');
    await document.fonts.ready;
  });

  try {
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('coach-card')).toBeVisible();

    await waitHeroTurnOrComplete(page);
    if (await page.getByTestId('siguiente-mano').isVisible()) {
      await page.getByTestId('siguiente-mano').click();
      await waitHeroTurnOrComplete(page);
    }
    const passBtn = page.getByTestId('pasar-igualar');
    if (await passBtn.isEnabled()) {
      await passBtn.click();
    } else {
      await page.getByTestId('dock-fold').click();
    }

    await expect(page.getByTestId('ultima-jugada')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('ultima-jugada-sello').locator('.seal-badge')).toBeVisible();
    for (const disclaimer of Object.values(COACH_DISCLAIMERS)) {
      await expect(page.getByTestId('coach-card')).toContainText(disclaimer);
    }

    const offlineState = await page.evaluate(async () => {
      const fontUrl = new URL('fonts/fraunces-600.woff2', document.baseURI).href;
      const res = await fetch(fontUrl);
      return {
        fraunces: document.fonts.check('600 28px Fraunces'),
        dmSans: document.fonts.check('400 16px "DM Sans"'),
        fontStatus: res.status,
      };
    });
    expect(offlineState.fraunces).toBe(true);
    expect(offlineState.dmSans).toBe(true);
    expect(offlineState.fontStatus).toBe(200);
  } finally {
    await context.setOffline(false);
  }
});
