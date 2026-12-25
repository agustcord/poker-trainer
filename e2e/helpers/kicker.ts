// Helpers compartidos de los specs e2e de Kicker (Plan R4, K2).
// Sólo usan interacciones reales del navegador contra el build servido en preview.

import { expect, type Page } from '@playwright/test';

/** Espera a que sea turno del héroe (dock habilitado) o a que la mano ya esté cerrada. */
export async function waitHeroTurnOrComplete(page: Page): Promise<void> {
  const nextBtn = page.getByTestId('siguiente-mano');
  const passBtn = page.getByTestId('pasar-igualar');
  const foldBtn = page.getByTestId('dock-fold');
  await expect(async () => {
    if (await nextBtn.isVisible()) return;
    const passOk = (await passBtn.isVisible()) && (await passBtn.isEnabled());
    const foldOk = (await foldBtn.isVisible()) && (await foldBtn.isEnabled());
    expect(passOk || foldOk).toBe(true);
  }).toPass({ timeout: 12_000, intervals: [100, 150, 250] });
}

/** Juega una mano completa desde el dock real usando Pasar / Igualar hasta «Siguiente mano». */
export async function playFullHand(page: Page): Promise<void> {
  const nextBtn = page.getByTestId('siguiente-mano');
  const passBtn = page.getByTestId('pasar-igualar');
  const foldBtn = page.getByTestId('dock-fold');
  for (let step = 0; step < 80; step++) {
    await waitHeroTurnOrComplete(page);
    if (await nextBtn.isVisible()) return;
    if ((await passBtn.isVisible()) && (await passBtn.isEnabled())) {
      await passBtn.click();
    } else if ((await foldBtn.isVisible()) && (await foldBtn.isEnabled())) {
      await foldBtn.click();
    }
  }
  await expect(nextBtn).toBeVisible({ timeout: 12_000 });
}

/** Parsea números formateados al estilo español (`1.000` → 1000). */
export function parseStack(text: string | null): number {
  const digits = (text ?? '').replace(/[^\d-]/g, '');
  return Number(digits || '0');
}

/** Espera a que el snapshot persistido en IndexedDB (`kv_meta.kickerSession`) tenga la mano esperada. */
export async function waitForSnapshotHand(page: Page, handNumber: number): Promise<void> {
  await page.waitForFunction(
    (target) =>
      new Promise<boolean>((resolve) => {
        const req = indexedDB.open('poker_trainer_db');
        req.onerror = () => resolve(false);
        req.onsuccess = () => {
          const db = req.result;
          try {
            const tx = db.transaction('kv_meta', 'readonly');
            const getReq = tx.objectStore('kv_meta').get('kickerSession');
            getReq.onsuccess = () => {
              const row = getReq.result as { value?: { handNumber?: number } } | undefined;
              db.close();
              resolve(row?.value?.handNumber === target);
            };
            getReq.onerror = () => {
              db.close();
              resolve(false);
            };
          } catch {
            db.close();
            resolve(false);
          }
        };
      }),
    handNumber,
    { timeout: 10_000, polling: 100 },
  );
}
