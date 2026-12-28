// R5-2 — Tests de experiencia exigidos por el veredicto del Capitán:
// 1) Coach post-acción (anti-spoiler), pista sólo bajo demanda y feedback inmediato con sello.
// 2-3) Layout escritorio 1280×800 y 1440×900 sin scroll, cartas grandes y contraste AA del banner.
// 4) Avatares con retrato (4 imágenes locales 200, naturalWidth 320) y sonidos con toggle persistente.
// 5) Móvil 390×844 post-acción sin solape con nav y cartas con presencia (390 y 360).
// 6) Lector de lecciones: orden fijo, idea clave, ejemplo visual y quiz legible.

import { expect, test, type Page } from '@playwright/test';
import { waitHeroTurnOrComplete } from './helpers/kicker';

async function ensureHeroDecisionTurn(page: Page): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await waitHeroTurnOrComplete(page);
    if (await page.getByTestId('siguiente-mano').isVisible()) {
      await page.getByTestId('siguiente-mano').click();
      continue;
    }
    const passBtn = page.getByTestId('pasar-igualar');
    const foldBtn = page.getByTestId('dock-fold');
    if ((await passBtn.isVisible() && (await passBtn.isEnabled())) || ((await foldBtn.isVisible()) && (await foldBtn.isEnabled()))) {
      return;
    }
  }
  throw new Error('No se llegó a un turno de decisión del héroe');
}

async function actHeroOnce(page: Page): Promise<void> {
  await ensureHeroDecisionTurn(page);
  const passBtn = page.getByTestId('pasar-igualar');
  if ((await passBtn.isVisible()) && (await passBtn.isEnabled())) {
    await passBtn.click();
  } else {
    await page.getByTestId('dock-fold').click();
  }
  await expect(page.getByTestId('feedback-banner')).toHaveAttribute('data-verdict', /acierto|ajuste|error/);
}

async function readSoundMeta(page: Page): Promise<unknown> {
  return page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('poker_trainer_db');
        req.onerror = () => resolve(undefined);
        req.onsuccess = () => {
          const db = req.result;
          try {
            const tx = db.transaction('kv_meta', 'readonly');
            const r = tx.objectStore('kv_meta').get('kickerSoundOn');
            r.onsuccess = () => {
              const row = r.result as { value?: unknown } | undefined;
              db.close();
              resolve(row ? row.value : undefined);
            };
            r.onerror = () => {
              db.close();
              resolve(undefined);
            };
          } catch {
            db.close();
            resolve(undefined);
          }
        };
      }),
  );
}

test('coach post-acción: cero spoiler previo, pista opcional marcada y feedback post-acción coherente', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await ensureHeroDecisionTurn(page);

  const coach = page.getByTestId('coach-card');
  const banner = page.getByTestId('feedback-banner');

  // Anti-spoiler: ni consejo, ni etiqueta de botón recomendado, ni barras de equity/pot odds.
  for (const box of [coach, banner]) {
    const text = (await box.innerText()) || '';
    expect(text).not.toContain('Mejor opción:');
    expect(text).not.toContain('Pista pedida:');
    expect(text).not.toMatch(/\bRetirarse\b|\bPasar\b|Igualar\s+\d|Subir\s+a\s+\d|Apostar\s+\d/);
  }
  await expect(page.getByTestId('equity-bar')).toHaveCount(0);
  await expect(coach).toContainText('El coach analiza tu jugada cuando la hacés.');
  await expect(banner).toContainText('El coach analiza tu jugada cuando la hacés.');
  await expect(page.getByTestId('coach-mode-live')).toHaveCount(0);
  await expect(page.getByTestId('coach-mode-after')).toHaveCount(0);

  // Pista opcional sólo tras click explícito, marcada como pista pedida y con target >= 44px.
  const askBtn = page.getByTestId('ask-hint');
  await expect(askBtn).toBeVisible();
  const askBox = await askBtn.boundingBox();
  expect(askBox).not.toBeNull();
  expect(askBox!.height).toBeGreaterThanOrEqual(44);
  await askBtn.click();
  await expect(coach).toContainText('Pista pedida:');
  await expect(banner).toContainText('Pista pedida:');

  // Tras actuar: la pista cede paso al feedback real y ambas vistas coinciden.
  const passBtn = page.getByTestId('pasar-igualar');
  if ((await passBtn.isVisible()) && (await passBtn.isEnabled())) await passBtn.click();
  else await page.getByTestId('dock-fold').click();

  await expect(banner).toHaveAttribute('data-verdict', /^(acierto|ajuste|error)$/);
  await expect(banner).toContainText('Mejor opción:');
  await expect(banner).not.toContainText('Pista pedida:');
  await expect(coach).not.toContainText('Pista pedida:');
  await expect(banner.locator('.seal-badge')).toContainText('Regla + probabilidad');
  await expect(coach).toContainText('Mejor opción:');

  const titleMetrics = await page.getByTestId('verdict-title').evaluate((el) => {
    const cs = getComputedStyle(el);
    return { size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight) };
  });
  expect(titleMetrics.size).toBeGreaterThanOrEqual(18);
  expect(titleMetrics.size).toBeLessThanOrEqual(20);
  expect(titleMetrics.weight).toBe(700);
});

const DESKTOP_VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
];

for (const vp of DESKTOP_VIEWPORTS) {
  test(`escritorio ${vp.width}×${vp.height}: sin scroll vertical, banner/cartas/botones dentro del viewport, cartas grandes y contraste AA`, async ({
    page,
  }) => {
    await page.setViewportSize(vp);
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();

    const measureLayout = () =>
      page.evaluate(() => {
        window.scrollTo(0, 0);
        const rectOf = (sel: string) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { top: r.top, bottom: r.bottom, width: r.width, height: r.height };
        };
        const nextBtn = document.querySelector('[data-testid="siguiente-mano"]');
        const actionSel = nextBtn
          ? ['[data-testid="siguiente-mano"]']
          : ['[data-testid="dock-fold"]', '[data-testid="pasar-igualar"]', '[data-testid="subir-apostar"]'];
        return {
          innerHeight: window.innerHeight,
          scrollY: window.scrollY,
          scrollHeight: document.documentElement.scrollHeight,
          heroCards: rectOf('[data-testid="hero-cards"]'),
          heroCard: rectOf('[data-testid="hero-cards"] .card'),
          boardCard: rectOf('.poker-table .board .card'),
          realBoardCount: document.querySelectorAll('.poker-table .board .card:not(.card--ghost)').length,
          banner: rectOf('[data-testid="feedback-banner"]'),
          buttons: actionSel.map(rectOf),
          dockTop: rectOf('.action-dock')?.top ?? null,
        };
      });

    const assertFit = (m: Awaited<ReturnType<typeof measureLayout>>) => {
      expect(m.scrollY).toBe(0);
      expect(m.scrollHeight).toBeLessThanOrEqual(m.innerHeight + 4);
      for (const [name, r] of [
        ['hero-cards', m.heroCards],
        ['feedback-banner', m.banner],
        ...m.buttons.map((b, i) => [`button-${i}`, b] as const),
      ] as const) {
        expect(r, `${name} presente`).not.toBeNull();
        expect(r!.top, `${name} top`).toBeGreaterThanOrEqual(0);
        expect(r!.bottom, `${name} bottom <= innerHeight`).toBeLessThanOrEqual(m.innerHeight);
      }
      expect(m.heroCard!.width).toBeGreaterThanOrEqual(92);
      const heroRatio = m.heroCard!.width / m.heroCard!.height;
      expect(heroRatio).toBeGreaterThanOrEqual(0.7);
      expect(heroRatio).toBeLessThanOrEqual(0.72);
      expect(m.boardCard!.width).toBeGreaterThanOrEqual(76);
      expect(m.dockTop!).toBeGreaterThanOrEqual(m.heroCards!.bottom - 1);
    };

    const before = await measureLayout();
    assertFit(before);

    const contrastOf = async (selector: string) =>
      page.evaluate((sel) => {
        const el = document.querySelector(sel)!;
        const banner = document.querySelector('[data-testid="feedback-banner"]')!;
        const parse = (s: string): [number, number, number] => {
          const nums = s.match(/[\d.]+/g) ?? ['0', '0', '0'];
          return [Number(nums[0]), Number(nums[1]), Number(nums[2])];
        };
        const lum = (c: [number, number, number]) => {
          const f = c.map((v) => {
            const x = v / 255;
            return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
          });
          return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
        };
        const fg = lum(parse(getComputedStyle(el).color));
        const bg = lum(parse(getComputedStyle(banner).backgroundColor));
        return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      }, selector);

    await actHeroOnce(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    const after = await measureLayout();
    assertFit(after);

    // Contraste WCAG AA del titular y del texto principal del banner >= 4.5:1.
    expect(await contrastOf('.feedback-banner__title')).toBeGreaterThanOrEqual(4.5);
    expect(await contrastOf('.feedback-banner__text')).toBeGreaterThanOrEqual(4.5);

    // Tamaño de texto del cuerpo del banner >= 16px en escritorio.
    const bodySize = await page
      .locator('.feedback-banner__text')
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(bodySize).toBeGreaterThanOrEqual(16);

    // Si ya hay board real (3+ cartas), verificar también las cartas comunitarias dibujadas.
    if (after.realBoardCount >= 3) {
      const realWidths = await page
        .locator('.poker-table .board .card:not(.card--ghost)')
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
      for (const w of realWidths) expect(w).toBeGreaterThanOrEqual(76);
    }
  });
}

test('avatares retrato locales 200 y sonidos con toggle 44x44 persistente tras recargar, sin errores de audio', async ({
  page,
}) => {
  const avatarResponses: { url: string; status: number }[] = [];
  const externalUrls: string[] = [];
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  page.on('response', (res) => {
    if (res.url().includes('/avatars/') && res.url().endsWith('.webp')) {
      avatarResponses.push({ url: res.url(), status: res.status() });
    }
  });
  page.on('request', (req) => {
    const u = req.url();
    if (u.startsWith('http') && !u.startsWith('http://127.0.0.1:4173')) externalUrls.push(u);
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();

  const imgs = page.locator('.seat img.seat__avatar-img');
  await expect(imgs).toHaveCount(4);
  for (const img of await imgs.all()) {
    await expect(img).toBeVisible();
    const meta = await img.evaluate((el) => {
      const i = el as HTMLImageElement;
      return { complete: i.complete, naturalWidth: i.naturalWidth, naturalHeight: i.naturalHeight };
    });
    expect(meta.complete).toBe(true);
    expect(meta.naturalWidth).toBeGreaterThanOrEqual(320);
    expect(meta.naturalHeight).toBeGreaterThanOrEqual(320);
  }
  await expect
    .poll(() => {
      const ok = new Set(
        avatarResponses
          .filter((r) => r.status === 200 && r.url.startsWith('http://127.0.0.1:4173/'))
          .map((r) => r.url.split('/').pop()),
      );
      return ['hero.webp', 'nora.webp', 'viktor.webp', 'maximo.webp'].every((f) => ok.has(f));
    })
    .toBe(true);

  const toggle = page.getByTestId('sound-toggle');
  await expect(toggle).toBeVisible();
  const box = await toggle.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  // true -> false y persiste en kv_meta antes de recargar.
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => readSoundMeta(page)).toBe(false);
  await page.reload();
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await expect(page.getByTestId('sound-toggle')).toHaveAttribute('aria-pressed', 'false');

  // false -> true y persiste en la posición elegida, ejercitando sonidos de navegación y juego.
  await page.getByTestId('sound-toggle').click();
  await expect(page.getByTestId('sound-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => readSoundMeta(page)).toBe(true);
  await page.getByTestId('tab-aprender').click();
  await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
  await page.getByTestId('tab-jugar').click();
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await actHeroOnce(page);

  await page.reload();
  await expect(page.getByTestId('sound-toggle')).toHaveAttribute('aria-pressed', 'true');

  expect(externalUrls).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors.filter((t) => /audio|decode|fetch|sound/i.test(t))).toEqual([]);
});

test('móvil 390×844 post-acción: feedback-banner visible sin scroll ni solape con nav y cartas con presencia', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();

  await actHeroOnce(page);
  await page.evaluate(() => window.scrollTo(0, 0));

  const m = await page.evaluate(() => {
    const banner = document.querySelector('[data-testid="feedback-banner"]')!.getBoundingClientRect();
    const nav = document.querySelector('.kicker-app .sidebar')!.getBoundingClientRect();
    const textEl = document.querySelector('.feedback-banner__text')!;
    const overlapArea =
      Math.max(0, Math.min(banner.right, nav.right) - Math.max(banner.left, nav.left)) *
      Math.max(0, Math.min(banner.bottom, nav.bottom) - Math.max(banner.top, nav.top));
    return {
      bannerTop: banner.top,
      bannerBottom: banner.bottom,
      navTop: nav.top,
      innerH: window.innerHeight,
      overlapArea,
      fontSize: parseFloat(getComputedStyle(textEl).fontSize),
      heroWidth: document
        .querySelector('[data-testid="hero-cards"] .card')!
        .getBoundingClientRect().width,
      boardWidth: document.querySelector('.poker-table .board .card')!.getBoundingClientRect().width,
    };
  });
  expect(m.bannerTop).toBeGreaterThanOrEqual(0);
  expect(m.bannerBottom).toBeLessThanOrEqual(m.innerH);
  expect(m.overlapArea).toBe(0);
  expect(m.fontSize).toBeGreaterThanOrEqual(15);
  expect(m.heroWidth).toBeGreaterThanOrEqual(60);
  expect(m.boardWidth).toBeGreaterThanOrEqual(48);

  // 360×800 también mantiene cartas del héroe >= 56px y board >= 48px.
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  const sizes360 = await page.evaluate(() => ({
    hero: document.querySelector('[data-testid="hero-cards"] .card')!.getBoundingClientRect().width,
    board: document.querySelector('.poker-table .board .card')!.getBoundingClientRect().width,
  }));
  expect(sizes360.hero).toBeGreaterThanOrEqual(56);
  expect(sizes360.board).toBeGreaterThanOrEqual(48);
});

test('lector de lecciones: orden fijo, idea clave destacada, ejemplo con cartas y quiz legible', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await page.getByTestId('tab-aprender').click();
  await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
  await expect(page.getByTestId('ir-a-desafios')).toBeVisible();
  await page.getByTestId('lesson-tab').first().click();

  const headings = await page.locator('.lesson-reader h3').allInnerTexts();
  expect(headings.slice(0, 5)).toEqual([
    'La idea clave',
    'En la mesa (ejemplo)',
    'Paso a paso en la mesa',
    'Error típico',
    'Mini-reto',
  ]);

  await expect(page.getByTestId('lesson-example-visual')).toBeVisible();
  await expect(page.locator('.lesson-hole-cards .card')).toHaveCount(2);
  await expect(page.locator('.lesson-board-cards .card')).toHaveCount(3);

  const typo = await page.evaluate(() => {
    const styleOf = (sel: string) => {
      const cs = getComputedStyle(document.querySelector(sel)!);
      return { size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight) };
    };
    return {
      title: styleOf('.reader-title'),
      summary: styleOf('.reader-summary'),
      idea: styleOf('.lesson-idea p'),
      exampleText: styleOf('.lesson-example-text'),
      step: styleOf('.lesson-step-text'),
      quizQ: styleOf('.quiz__q'),
      quizOpt: styleOf('.quiz-option'),
    };
  });
  expect(typo.title.size).toBeGreaterThanOrEqual(28);
  expect(typo.title.size).toBeLessThanOrEqual(32);
  expect(typo.summary.size).toBeGreaterThanOrEqual(16);
  expect(typo.idea.size).toBeGreaterThanOrEqual(19);
  expect(typo.idea.weight).toBe(600);
  expect(typo.exampleText.size).toBeGreaterThanOrEqual(16);
  expect(typo.step.size).toBeGreaterThanOrEqual(16);
  expect(typo.quizQ.size).toBeGreaterThanOrEqual(17);
  expect(typo.quizQ.weight).toBe(600);
  expect(typo.quizOpt.size).toBeGreaterThanOrEqual(15);
  const optBox = await page.getByTestId('quiz-option-0').boundingBox();
  expect(optBox!.height).toBeGreaterThanOrEqual(48);
});

// R5-6 — Claridad para modo 0: cero jerga en títulos y etiquetas visibles de Jugar/Revisar/Aprender,
// y al tocar una lección en móvil el lector entra en pantalla sin bajar ~1.400px.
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

test('modo 0: las 17 lecciones y las etiquetas visibles no muestran jerga, y el lector entra en pantalla a 390×844', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  await page.getByTestId('tab-revisar').click();
  await expect(page.getByTestId('pantalla-revisar')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  await page.getByTestId('tab-aprender').click();
  await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
  await expect(page.getByTestId('lesson-tab')).toHaveCount(17);

  const titles = await page.locator('.lesson-tab__title').allInnerTexts();
  for (const title of titles) {
    expect(title, `título llano: "${title}"`).not.toMatch(PLAIN_MODE_JARGON);
    expect(title.length, `largo <= 42: "${title}"`).toBeLessThanOrEqual(42);
  }
  expect(await visibleJargonHits(page)).toEqual([]);

  // Lección de precio del bote: etiqueta llana y lector a la vista tras tocarla en móvil.
  await page.locator('[data-lesson-id="u2-l4-pot-odds"]').click();
  const readerTitle = page.locator('.reader-title');
  await expect(readerTitle).toHaveText('Cuándo conviene igualar');
  expect(await readerTitle.innerText()).not.toMatch(PLAIN_MODE_JARGON);
  expect(await visibleJargonHits(page)).toEqual([]);

  await expect
    .poll(async () =>
      readerTitle.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, innerHeight: window.innerHeight, visible: r.top >= 0 && r.top < window.innerHeight };
      }),
    )
    .toMatchObject({ visible: true });
});

// Curso de matemáticas (modo Lecciones | Curso dentro de Aprender): 8 módulos con
// ejercicios plegables, sin jerga visible ni siquiera con el desarrollo revelado, y
// las 17 lecciones de siempre intactas al volver.
test('modo 0: el curso de matemáticas abre 8 módulos sin jerga y conserva las 17 lecciones', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByTestId('tab-aprender').click();
  await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
  await expect(page.getByTestId('lesson-tab')).toHaveCount(17);
  expect(await visibleJargonHits(page)).toEqual([]);

  await page.getByTestId('modo-curso').click();
  await expect(page.getByTestId('curso-matematicas')).toBeVisible();
  await expect(page.getByTestId('course-module')).toHaveCount(8);
  expect(await visibleJargonHits(page)).toEqual([]);

  // Módulo 3 (la regla de las cartas buenas) y su primer ejercicio abierto:
  // el desarrollo revelado también tiene que ser llano.
  await page.getByTestId('course-module').nth(2).click();
  const exercise = page.getByTestId('course-ejercicio-1');
  await exercise.locator('summary').click();
  await expect(exercise.locator('.course-answer')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  // Volver a Lecciones: siguen siendo 17 pestañas.
  await page.getByTestId('modo-lecciones').click();
  await expect(page.getByTestId('lesson-tab')).toHaveCount(17);
  await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);
});

// Curso inicial (Lecciones | Curso inicial | Curso de matemáticas): el capítulo 1
// con la lección 1.1 escrita —idea, secciones, error típico y ejercicios plegables—
// y las lecciones planificadas deshabilitadas como «Próximamente», todo sin jerga
// visible ni siquiera con el desarrollo revelado, y las 17 lecciones intactas.
test('modo 0: el curso inicial abre el capítulo 1 sin jerga y conserva las 17 lecciones', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByTestId('tab-aprender').click();
  await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
  await expect(page.getByTestId('lesson-tab')).toHaveCount(17);

  await page.getByTestId('modo-curso-inicial').click();
  await expect(page.getByTestId('curso-inicial')).toBeVisible();
  await expect(page.getByTestId('intro-lesson')).toHaveCount(8);
  await expect(page.getByTestId('intro-ejercicio-1')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  // La lección 1.1 se abre sola y su primer ejercicio revela el desarrollo.
  await expect(page.getByTestId('curso-inicial').locator('.reader-title')).toHaveText(
    'Qué es el póker y cómo se gana una mano',
  );
  const exercise = page.getByTestId('intro-ejercicio-1');
  await exercise.locator('summary').click();
  await expect(exercise.locator('.course-answer')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  // Navegación: «Siguiente lección» lleva a la 1.2, ya escrita, sin jerga.
  await page
    .getByRole('button', { name: /Siguiente lección/ })
    .click();
  await expect(
    page.getByTestId('curso-inicial').locator('.reader-title'),
  ).toHaveText('Las diez manos: el orden de quién gana');
  await expect(page.getByTestId('intro-ejercicio-1')).toBeVisible();
  const exercise12 = page.getByTestId('intro-ejercicio-1');
  await exercise12.locator('summary').click();
  await expect(exercise12.locator('.course-answer')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  // Y a la 1.3, también escrita.
  await page.getByRole('button', { name: /Siguiente lección/ }).click();
  await expect(
    page.getByTestId('curso-inicial').locator('.reader-title'),
  ).toHaveText('Empates, kickers y la mejor de cinco');
  const exercise13 = page.getByTestId('intro-ejercicio-1');
  await exercise13.locator('summary').click();
  await expect(exercise13.locator('.course-answer')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  // Y a la 1.4, también escrita: sin floop/turn/river en el texto visible.
  await page.getByRole('button', { name: /Siguiente lección/ }).click();
  await expect(
    page.getByTestId('curso-inicial').locator('.reader-title'),
  ).toHaveText('Del reparto al descubrimiento');
  const exercise14 = page.getByTestId('intro-ejercicio-1');
  await exercise14.locator('summary').click();
  await expect(exercise14.locator('.course-answer')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  // Y a la 1.5: sin call/check/fold en el texto visible.
  await page.getByRole('button', { name: /Siguiente lección/ }).click();
  await expect(
    page.getByTestId('curso-inicial').locator('.reader-title'),
  ).toHaveText('Las cuatro rondas de apuestas');
  const exercise15 = page.getByTestId('intro-ejercicio-1');
  await exercise15.locator('summary').click();
  await expect(exercise15.locator('.course-answer')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  // Y a la 1.6: sin all-in/blind en el texto visible.
  await page.getByRole('button', { name: /Siguiente lección/ }).click();
  await expect(
    page.getByTestId('curso-inicial').locator('.reader-title'),
  ).toHaveText('Fichas, ciegas, apuestas y el bote');
  const exercise16 = page.getByTestId('intro-ejercicio-1');
  await exercise16.locator('summary').click();
  await expect(exercise16.locator('.course-answer')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  // Y a la 1.7, la mano narrada completa.
  await page.getByRole('button', { name: /Siguiente lección/ }).click();
  await expect(
    page.getByTestId('curso-inicial').locator('.reader-title'),
  ).toHaveText('Una mano completa, de principio a fin');
  const exercise17 = page.getByTestId('intro-ejercicio-1');
  await exercise17.locator('summary').click();
  await expect(exercise17.locator('.course-answer')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  // Y a la 1.8, el examen de cierre del capítulo.
  await page.getByRole('button', { name: /Siguiente lección/ }).click();
  await expect(
    page.getByTestId('curso-inicial').locator('.reader-title'),
  ).toHaveText('Repaso y examen del capítulo');
  const exercise18 = page.getByTestId('intro-ejercicio-1');
  await exercise18.locator('summary').click();
  await expect(exercise18.locator('.course-answer')).toBeVisible();
  expect(await visibleJargonHits(page)).toEqual([]);

  // El capítulo 1 queda completo: las ocho lecciones habilitadas.
  for (const n of ['01', '02', '03', '04', '05', '06', '07', '08']) {
    await expect(page.locator(`[data-lesson-id="c01l${n}"]`)).toBeEnabled();
  }

  // Volver a Lecciones: siguen siendo 17 pestañas.
  await page.getByTestId('modo-lecciones').click();
  await expect(page.getByTestId('lesson-tab')).toHaveCount(17);
  expect(await visibleJargonHits(page)).toEqual([]);
});
