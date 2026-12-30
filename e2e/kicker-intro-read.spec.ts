// Seguimiento de lectura de los cursos de Aprender: el contador «N de M leídas», el
// estado por pestaña (check + «Leída»), el marcado manual con «Marcar como leída», su
// persistencia en `lesson_progress` tras recargar y la retomada en la primera unidad
// no leída — del Curso inicial (capítulo escrito, con selector de capítulos y
// navegación que cruza capítulos: llegada a la 2.1 y a la 2.2) y del Curso de
// matemáticas (8 módulos). Vive en un archivo propio porque R8-C14 congela
// `e2e/kicker-experience.spec.ts` como WIP ajeno (ver kicker-table-visual-r8.spec.ts).

import { expect, test, type Page } from '@playwright/test';

// Copia del barrido de jerga de `kicker-experience.spec.ts` (mismo patrón, congelado allá).
const PLAIN_MODE_JARGON =
  /\b(SPR|3-bet|pot odds|outs|equity|c-bet|postflop|calling station|nit|flop|turn|river|board|showdown|stack|all-in|pre-flop)\b/i;

async function visibleJargonHits(page: Page): Promise<string[]> {
  return page.evaluate((pattern) => {
    const re = new RegExp(pattern, 'i');
    const hits: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const el = node.parentElement;
      if (!el) continue;
      // Descargos plegados y lectores de pantalla no son texto visible.
      if (el.closest('details:not([open]), .sr-only, script, style')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const text = (node.textContent ?? '').trim();
      if (text && re.test(text)) hits.push(text);
    }
    return hits;
  }, PLAIN_MODE_JARGON.source);
}

test('marcar leídas en el curso inicial persiste y retoma donde quedaste', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('tab-aprender').click();
  await page.getByTestId('modo-curso-inicial').click();
  await expect(page.getByTestId('curso-inicial')).toBeVisible();

  // Estado inicial: nada leído, la 1.1 abierta y el botón sin pulsar.
  await expect(page.getByTestId('intro-read-count')).toHaveText('0 de 8 leídas');
  await expect(page.getByTestId('intro-lesson').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('intro-toggle-read')).toHaveAttribute('aria-pressed', 'false');
  expect(await visibleJargonHits(page)).toEqual([]);

  // Marcar como leída: cambia el contador, la pestaña y el botón.
  await page.getByTestId('intro-toggle-read').click();
  await expect(page.getByTestId('intro-read-count')).toHaveText('1 de 8 leídas');
  await expect(page.getByTestId('intro-lesson').first()).toHaveClass(/is-done/);
  await expect(page.getByTestId('intro-toggle-read')).toHaveAttribute('aria-pressed', 'true');
  expect(await visibleJargonHits(page)).toEqual([]);

  // Persiste al recargar y se retoma en la primera no leída (la 1.2): el lector no
  // se queda ni salta solo.
  await page.reload();
  await page.getByTestId('tab-aprender').click();
  await page.getByTestId('modo-curso-inicial').click();
  await expect(page.getByTestId('curso-inicial')).toBeVisible();
  await expect(page.getByTestId('intro-read-count')).toHaveText('1 de 8 leídas');
  await expect(page.getByTestId('intro-lesson').first()).toHaveClass(/is-done/);
  await expect(page.getByTestId('intro-lesson').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('curso-inicial').locator('.reader-title')).toHaveText(
    'Las diez manos: el orden de quién gana',
  );
  expect(await visibleJargonHits(page)).toEqual([]);

  // El toggle deshace: marcar y deshacer la 1.2 deja el contador como al recargar.
  await page.getByTestId('intro-toggle-read').click();
  await expect(page.getByTestId('intro-read-count')).toHaveText('2 de 8 leídas');
  await expect(page.getByTestId('intro-lesson').nth(1)).toHaveClass(/is-done/);
  await page.getByTestId('intro-toggle-read').click();
  await expect(page.getByTestId('intro-read-count')).toHaveText('1 de 8 leídas');
  await expect(page.getByTestId('intro-lesson').nth(1)).not.toHaveClass(/is-done/);
  expect(await visibleJargonHits(page)).toEqual([]);
});

test('el selector de capítulos llega a la 2.1 y el marcado del capítulo 2 persiste', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('tab-aprender').click();
  await page.getByTestId('modo-curso-inicial').click();
  await expect(page.getByTestId('curso-inicial')).toBeVisible();

  // Tres chips, capítulo 1 activo por defecto y contador del capítulo 1.
  await expect(page.getByTestId('intro-chapter')).toHaveCount(3);
  await expect(page.getByTestId('intro-chapter').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('intro-read-count')).toHaveText('0 de 8 leídas');
  expect(await visibleJargonHits(page)).toEqual([]);

  // El chip del capítulo 2 abre la 2.1: ocho pestañas, todas escritas (el capítulo
  // está completo) y el contador del capítulo, que hoy cuenta la 2.1 a la 2.8.
  await page.getByTestId('intro-chapter').nth(1).click();
  await expect(page.getByTestId('curso-inicial').locator('.reader-title')).toHaveText(
    'El asiento que manda: el botón',
  );
  await expect(page.getByTestId('intro-lesson')).toHaveCount(8);
  await expect(page.getByTestId('intro-lesson').first()).toHaveAttribute(
    'data-lesson-id',
    'c02l01',
  );
  await expect(page.getByTestId('intro-read-count')).toHaveText('0 de 8 leídas');
  await expect(page.getByTestId('intro-chapter').nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect(await visibleJargonHits(page)).toEqual([]);

  // Marcar la 2.1 como leída cambia el contador y la pestaña de su capítulo.
  await page.getByTestId('intro-toggle-read').click();
  await expect(page.getByTestId('intro-read-count')).toHaveText('1 de 8 leídas');
  await expect(page.getByTestId('intro-lesson').first()).toHaveClass(/is-done/);

  // La navegación cruza capítulos: atrás a la 1.8 y adelante de vuelta a la 2.1.
  await page.getByRole('button', { name: 'Lección anterior' }).click();
  await expect(page.getByTestId('curso-inicial').locator('.reader-title')).toHaveText(
    'Repaso y examen del capítulo',
  );
  await expect(page.getByTestId('intro-read-count')).toHaveText('0 de 8 leídas');
  await page.getByRole('button', { name: /Siguiente lección/ }).click();
  await expect(page.getByTestId('curso-inicial').locator('.reader-title')).toHaveText(
    'El asiento que manda: el botón',
  );
  await expect(page.getByTestId('intro-read-count')).toHaveText('1 de 8 leídas');
  expect(await visibleJargonHits(page)).toEqual([]);

  // Persiste al recargar: el chip del capítulo 2 abre la primera no leída de ese
  // capítulo —ahora la 2.2— y el contador sigue en «1 de 8 leídas».
  await page.reload();
  await page.getByTestId('tab-aprender').click();
  await page.getByTestId('modo-curso-inicial').click();
  await expect(page.getByTestId('curso-inicial')).toBeVisible();
  await page.getByTestId('intro-chapter').nth(1).click();
  await expect(page.getByTestId('curso-inicial').locator('.reader-title')).toHaveText(
    'Quién habla primero: el orden de apuestas',
  );
  await expect(page.getByTestId('intro-read-count')).toHaveText('1 de 8 leídas');
  await expect(page.getByTestId('intro-lesson').first()).toHaveClass(/is-done/);
  expect(await visibleJargonHits(page)).toEqual([]);

  // La 2.2 es lectura completa: su desarrollo se revela al tocar el ejercicio y el
  // texto visible no trae jerga.
  const exercise22 = page.getByTestId('intro-ejercicio-1');
  await exercise22.locator('summary').click();
  await expect(exercise22.locator('.course-answer')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  // «Lección anterior» desde la 2.2 vuelve a la 2.1 dentro del mismo capítulo.
  await page.getByRole('button', { name: 'Lección anterior' }).click();
  await expect(page.getByTestId('curso-inicial').locator('.reader-title')).toHaveText(
    'El asiento que manda: el botón',
  );
  await expect(page.getByTestId('intro-read-count')).toHaveText('1 de 8 leídas');
  expect(await visibleJargonHits(page)).toEqual([]);
});

test('el curso de matemáticas marca módulos leídos y persiste al recargar', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('tab-aprender').click();
  await page.getByTestId('modo-curso').click();
  await expect(page.getByTestId('curso-matematicas')).toBeVisible();

  // Contador en cero, ningún módulo marcado y el botón sin pulsar.
  await expect(page.getByTestId('math-read-count')).toHaveText('0 de 8 leídas');
  await expect(page.getByTestId('course-module').first()).not.toHaveClass(/is-done/);
  await expect(page.getByTestId('math-toggle-read')).toHaveAttribute('aria-pressed', 'false');
  expect(await visibleJargonHits(page)).toEqual([]);

  // Marcar el módulo 1: contador, pestaña y botón cambian.
  await page.getByTestId('math-toggle-read').click();
  await expect(page.getByTestId('math-read-count')).toHaveText('1 de 8 leídas');
  await expect(page.getByTestId('course-module').first()).toHaveClass(/is-done/);
  await expect(page.getByTestId('math-toggle-read')).toHaveAttribute('aria-pressed', 'true');
  expect(await visibleJargonHits(page)).toEqual([]);

  // Persiste al recargar: la retomada abre el primer módulo todavía no leído (el 2).
  await page.reload();
  await page.getByTestId('tab-aprender').click();
  await page.getByTestId('modo-curso').click();
  await expect(page.getByTestId('curso-matematicas')).toBeVisible();
  await expect(page.getByTestId('math-read-count')).toHaveText('1 de 8 leídas');
  await expect(page.getByTestId('course-module').first()).toHaveClass(/is-done/);
  await expect(page.getByTestId('curso-matematicas').locator('.reader-title')).toHaveText(
    'Contar cartas buenas: de dónde sale el 9',
  );
  expect(await visibleJargonHits(page)).toEqual([]);
});
