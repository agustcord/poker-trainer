// Plan R4 (K2) — Desafíos confinados en #/aprender/desafios:
// arranque en Jugar sin spots del currículo; entrada únicamente desde Aprender (`ir-a-desafios`);
// spot sellado con botones legales de `TableExercise` + `FeedbackPanel`; vuelta a Aprender.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

interface CurriculumSpotOutcome {
  button: 'fold' | 'call' | 'bet33' | 'bet75' | 'raise';
  enabled: boolean;
  coverage?: 'en_arbol' | 'fuera_de_arbol';
}
interface CurriculumSpot {
  id: string;
  buttonOutcomes: CurriculumSpotOutcome[];
}

const curriculum = JSON.parse(
  readFileSync(
    fileURLToPath(new URL('../src/content/generated/curriculum.json', import.meta.url)),
    'utf8',
  ),
) as { spots: CurriculumSpot[] };

const BTN_TESTID: Record<CurriculumSpotOutcome['button'], string> = {
  fold: 'btn-fold',
  call: 'btn-call',
  bet33: 'btn-bet33',
  bet75: 'btn-bet75',
  raise: 'btn-raise',
};

test.describe('Desafíos confinados', () => {
  test('arranque en Jugar → Aprender → Desafíos con spot sellado y vuelta a Aprender', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    expect(page.url()).toMatch(/#\/jugar$/);
    await expect(page.getByTestId('table-screen')).toHaveCount(0);

    await page.getByTestId('tab-aprender').click();
    await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
    await expect(page.getByTestId('table-screen')).toHaveCount(0);
    await expect(page.getByTestId('ir-a-desafios')).toBeVisible();

    await page.getByTestId('ir-a-desafios').click();
    await expect(page.getByTestId('desafios-screen')).toBeVisible();
    await expect(page).toHaveURL(/#\/aprender\/desafios$/);
    await expect(page.getByTestId('volver-a-aprender')).toBeVisible();

    const table = page.getByTestId('table-screen');
    await expect(table).toBeVisible();
    const spotId = await table.getAttribute('data-spot-id');
    expect(spotId).toBeTruthy();
    await expect(page.getByTestId('hero-cards')).toBeVisible();

    // Los 5 botones del contrato están montados; elegimos uno habilitado y dentro del árbol.
    for (const id of Object.values(BTN_TESTID)) {
      await expect(page.getByTestId(id)).toBeAttached();
    }
    const spot = curriculum.spots.find((s) => s.id === spotId)!;
    const inTree = spot.buttonOutcomes.find((o) => o.enabled && o.coverage === 'en_arbol');
    expect(inTree).toBeDefined();
    const btn = page.getByTestId(BTN_TESTID[inTree!.button]);
    await expect(btn).toBeEnabled();
    await btn.click();

    await expect(page.getByTestId('feedback-panel')).toBeVisible();
    await expect(page.getByTestId('feedback-seal')).toBeVisible();
    const sealType = await page.getByTestId('feedback-seal').getAttribute('data-source-type');
    expect(['regla', 'regla_probabilidad', 'ajuste_supuesto']).toContain(sealType);

    await expect(page.getByTestId('btn-next-spot')).toBeVisible();
    await page.getByTestId('volver-a-aprender').click();
    await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
    await expect(page).toHaveURL(/#\/aprender$/);
    await expect(page.getByTestId('table-screen')).toHaveCount(0);
  });
});
