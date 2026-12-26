// Offline real con Service Worker precacheado (fuentes woff2, avatares webp y sonidos wav incluidos):
// espera `navigator.serviceWorker.ready` + `controller` antes de `context.setOffline(true)`,
// recarga sin red y verifica avatares cargados, acción del dock, veredicto sellado y fuentes locales.

import { expect, test } from '@playwright/test';
import { COACH_DISCLAIMERS } from '../src/game/coach';
import { waitHeroTurnOrComplete } from './helpers/kicker';

test('offline tras SW activo: avatares precacheados, acción con veredicto sellado y fuentes/sonidos locales', async ({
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

  // Asegurar fuentes y avatares decodificados antes de cortar la red.
  await page.evaluate(async () => {
    await document.fonts.load('600 28px Fraunces');
    await document.fonts.load('400 16px "DM Sans"');
    await document.fonts.ready;
    const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('.seat__avatar-img'));
    await Promise.all(imgs.map((img) => img.decode().catch(() => undefined)));
  });

  try {
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('coach-card')).toBeVisible();

    // Avatares servidos desde precache del SW sin red.
    const avatarImgs = page.locator('.seat img.seat__avatar-img');
    await expect(avatarImgs).toHaveCount(4);
    await expect
      .poll(async () =>
        avatarImgs.evaluateAll((imgs) =>
          imgs.every(
            (img) =>
              (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth >= 320,
          ),
        ),
      )
      .toBe(true);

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

    await expect(page.getByTestId('feedback-banner')).toContainText('Mejor opción:');
    await expect(page.getByTestId('ultima-jugada')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('ultima-jugada-sello').locator('.seal-badge')).toBeVisible();

    await page.getByTestId('coach-details').locator('summary').click();
    for (const disclaimer of Object.values(COACH_DISCLAIMERS)) {
      await expect(page.getByTestId('coach-card')).toContainText(disclaimer);
    }

    const offlineState = await page.evaluate(async () => {
      const fontUrl = new URL('fonts/fraunces-600.woff2', document.baseURI).href;
      const soundUrl = new URL('sounds/chips.wav', document.baseURI).href;
      const avatarUrl = new URL('avatars/nora.webp', document.baseURI).href;
      const [resFont, resSound, resAvatar] = await Promise.all([
        fetch(fontUrl),
        fetch(soundUrl),
        fetch(avatarUrl),
      ]);
      return {
        fraunces: document.fonts.check('600 28px Fraunces'),
        dmSans: document.fonts.check('400 16px "DM Sans"'),
        fontStatus: resFont.status,
        soundStatus: resSound.status,
        avatarStatus: resAvatar.status,
      };
    });
    expect(offlineState.fraunces).toBe(true);
    expect(offlineState.dmSans).toBe(true);
    expect(offlineState.fontStatus).toBe(200);
    expect(offlineState.soundStatus).toBe(200);
    expect(offlineState.avatarStatus).toBe(200);
  } finally {
    await context.setOffline(false);
  }
});
