// Plan R4 (K2) — Mobile 390×844 y 360×800:
// sin scroll horizontal, piso tipográfico ≥12px en clases exigidas (y todo el texto visible),
// botones ≥44px y principales ≥54px, gaps ≥8px, dock sin superponerse a cartas del héroe,
// «Siguiente mano» ≥54px y 0 requests a orígenes externos.

import { expect, test, type Page } from '@playwright/test';
import { playFullHand } from './helpers/kicker';

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 360, height: 800 },
];

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    docScroll: document.documentElement.scrollWidth,
    docClient: document.documentElement.clientWidth,
    bodyScroll: document.body.scrollWidth,
    inner: window.innerWidth,
  }));
  expect(overflow.docScroll).toBeLessThanOrEqual(overflow.docClient);
  expect(overflow.bodyScroll).toBeLessThanOrEqual(overflow.inner);
}

async function assertFontFloor(page: Page, selectors: string[]) {
  for (const selector of selectors) {
    const loc = page.locator(selector).first();
    await expect(loc).toBeVisible();
    const fontSize = await loc.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(fontSize, `font-size de ${selector}`).toBeGreaterThanOrEqual(12);
  }
}

for (const vp of VIEWPORTS) {
  test(`móvil ${vp.width}×${vp.height}: tipografía, botones, solape del dock y 0 red externa`, async ({
    page,
    context,
  }) => {
    const externalUrls: string[] = [];
    const origin = 'http://127.0.0.1:4173';
    const onRequest = (req: { url(): string }) => {
      const url = req.url();
      if (url.startsWith('http') && !url.startsWith(origin)) externalUrls.push(url);
    };
    page.on('request', onRequest);
    context.on('request', onRequest);

    await page.setViewportSize(vp);
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();

    await assertNoHorizontalOverflow(page);
    await assertFontFloor(page, ['.seat__npc', '.pos-badge', '.seat__last']);

    // Todo texto visible directo de la superficie mide al menos 12px.
    const tooSmall = await page.evaluate(() => {
      const out: string[] = [];
      const root = document.querySelector('.kicker-app');
      if (!root) return ['root-missing'];
      for (const el of Array.from(root.querySelectorAll('*'))) {
        const html = el as HTMLElement;
        if (html.closest('.sr-only') || html.closest('[aria-hidden="true"]')) continue;
        const hasOwnText = Array.from(html.childNodes).some(
          (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim().length > 0,
        );
        if (!hasOwnText) continue;
        const rect = html.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const style = getComputedStyle(html);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const size = parseFloat(style.fontSize);
        if (size < 12) out.push(`${html.tagName}.${html.className}:${size}px`);
      }
      return out;
    });
    expect(tooSmall).toEqual([]);

    // Dock debajo de la mesa, sin superponerse a las cartas del héroe, botones y gaps medidos.
    const layout = await page.evaluate(() => {
      const dock = document.querySelector('.action-dock')!.getBoundingClientRect();
      const heroCards = document.querySelector('[data-testid="hero-cards"]')!.getBoundingClientRect();
      const heroSeat = document.querySelector('.seat--hero')!.getBoundingClientRect();
      const overlap = (a: DOMRect, b: DOMRect) =>
        Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
        Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const ids = ['dock-fold', 'pasar-igualar', 'subir-apostar'];
      const buttons = ids.map(
        (id) => document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect(),
      );
      return {
        dockTop: dock.top,
        heroCardsBottom: heroCards.bottom,
        heroSeatBottom: heroSeat.bottom,
        cardOverlap: overlap(dock, heroCards),
        seatOverlap: overlap(dock, heroSeat),
        buttons: buttons.map((b) => ({ width: b.width, height: b.height, left: b.left, right: b.right, top: b.top, bottom: b.bottom })),
        paddingBottom: parseFloat(getComputedStyle(document.querySelector('.action-dock')!).paddingBottom),
      };
    });
    expect(layout.dockTop).toBeGreaterThanOrEqual(layout.heroCardsBottom - 1);
    expect(layout.cardOverlap).toBe(0);
    expect(layout.seatOverlap).toBe(0);
    for (const b of layout.buttons) {
      expect(b.height).toBeGreaterThanOrEqual(54);
      expect(b.width).toBeGreaterThanOrEqual(44);
    }
    // Separación horizontal entre Retirarse e Igualar/Pasar (≥8px; fila única de 3 acciones).
    expect(layout.buttons[1].left - layout.buttons[0].right).toBeGreaterThanOrEqual(8);

    // Chips rápidos de subida: una sola fila (misma coordenada Y), ≥44px de alto y fuente ≥12px.
    const chips = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.quick-sizes .quick-chip')).map((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, height: r.height, fontSize: parseFloat(getComputedStyle(el).fontSize) };
      }),
    );
    expect(chips.length).toBeGreaterThanOrEqual(4);
    for (const chip of chips) {
      expect(Math.abs(chip.top - chips[0].top)).toBeLessThanOrEqual(1);
      expect(chip.height).toBeGreaterThanOrEqual(44);
      expect(chip.fontSize).toBeGreaterThanOrEqual(12);
    }

    // Acciones de asientos sin truncado con «…» y piso tipográfico ≥12px.
    const seatActions = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.seat__last'))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        })
        .map((el) => ({
          text: el.textContent ?? '',
          scrollWidth: (el as HTMLElement).scrollWidth,
          clientWidth: (el as HTMLElement).clientWidth,
          textOverflow: getComputedStyle(el).textOverflow,
          fontSize: parseFloat(getComputedStyle(el).fontSize),
        })),
    );
    expect(seatActions.length).toBeGreaterThanOrEqual(4);
    for (const a of seatActions) {
      expect(a.scrollWidth, `acción sin truncar «${a.text}»`).toBeLessThanOrEqual(a.clientWidth + 1);
      expect(a.textOverflow).not.toBe('ellipsis');
      expect(a.fontSize).toBeGreaterThanOrEqual(12);
    }

    // La nav inferior fija no intersecta ni cartas del héroe ni dock ni botones en scrollY=0 ni al fondo.
    const measureNavOverlap = () =>
      page.evaluate(() => {
        const nav = document.querySelector('.kicker-app .sidebar')!.getBoundingClientRect();
        const overlap = (b: DOMRect) =>
          Math.max(0, Math.min(nav.right, b.right) - Math.max(nav.left, b.left)) *
          Math.max(0, Math.min(nav.bottom, b.bottom) - Math.max(nav.top, b.top));
        const rects = (sel: string) =>
          Array.from(document.querySelectorAll(sel)).map((el) => {
            const b = el.getBoundingClientRect();
            return { sel, area: overlap(b), top: b.top, bottom: b.bottom };
          });
        return {
          navTop: nav.top,
          innerH: window.innerHeight,
          scrollY: window.scrollY,
          items: [
            ...rects('[data-testid="hero-cards"]'),
            ...rects('.action-dock'),
            ...rects('.dock-head'),
            ...rects('.action-dock .dock-actions .btn'),
            ...rects('[data-testid="siguiente-mano"]'),
          ],
        };
      });

    await page.evaluate(() => window.scrollTo(0, 0));
    const atTop = await measureNavOverlap();
    for (const item of atTop.items) {
      expect(item.area, `solape con nav en scrollY=0: ${item.sel}`).toBe(0);
    }
    // En scrollY=0 las cartas del héroe y los botones principales quedan enteros por encima de la nav.
    const heroAtTop = atTop.items.find((i) => i.sel === '[data-testid="hero-cards"]')!;
    expect(heroAtTop.top).toBeGreaterThanOrEqual(0);
    expect(heroAtTop.bottom).toBeLessThanOrEqual(atTop.navTop);
    for (const btn of atTop.items.filter((i) => i.sel === '.action-dock .dock-actions .btn')) {
      expect(btn.top).toBeGreaterThanOrEqual(0);
      expect(btn.bottom).toBeLessThanOrEqual(atTop.navTop);
    }

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const atBottom = await measureNavOverlap();
    expect(atBottom.scrollY).toBeGreaterThan(0);
    for (const item of atBottom.items) {
      expect(item.area, `solape con nav al fondo: ${item.sel}`).toBe(0);
    }
    await page.evaluate(() => window.scrollTo(0, 0));

    // Todos los botones visibles del documento miden ≥44px de alto.
    const smallButtons = await page.evaluate(() =>
      Array.from(document.querySelectorAll('button'))
        .filter((b) => {
          const r = b.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        })
        .filter((b) => b.getBoundingClientRect().height < 44)
        .map((b) => `${b.getAttribute('data-testid') || b.textContent?.trim()}:${b.getBoundingClientRect().height}`),
    );
    expect(smallButtons).toEqual([]);

    // Progreso: `.kpi__label` ≥12px, título enfocado sin recuadro ámbar y sin overflow horizontal.
    await page.getByTestId('tab-progreso').click();
    await expect(page.getByTestId('pantalla-progreso')).toBeVisible();
    await assertFontFloor(page, ['.kpi__label']);
    await assertNoHorizontalOverflow(page);
    const titleOutline = await page
      .locator('[data-testid="pantalla-progreso"] h1')
      .first()
      .evaluate((el) => getComputedStyle(el).outlineWidth);
    expect(titleOutline).toBe('0px');

    // Volver a Jugar, jugar mano completa y medir «Siguiente mano» ≥54px.
    await page.getByTestId('tab-jugar').click();
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await playFullHand(page);
    const nextBox = await page.getByTestId('siguiente-mano').boundingBox();
    expect(nextBox).not.toBeNull();
    expect(nextBox!.height).toBeGreaterThanOrEqual(54);
    await assertNoHorizontalOverflow(page);

    // Recorrer Aprender en móvil para verificar también cero fuga de red externa allí.
    await page.getByTestId('tab-aprender').click();
    await expect(page.getByTestId('pantalla-aprender')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    expect(externalUrls).toEqual([]);
  });

  // R5-4/R5-5: el solape post-acción con la nav fija no se cubría al medir antes de actuar.
  // Peor caso combinado: título real más largo (2 líneas) + texto más largo de src/game/coach.ts.
  test(`móvil ${vp.width}×${vp.height}: post-acción sin solape nav/dock/botones/banner (peor caso de feedback)`, async ({
    page,
  }) => {
    const LONGEST_TITLE = 'Apostaste fuerte sin mano para bancarlo';
    const LONGEST_FEEDBACK =
      'Tu 99% de probabilidad de ganar alcanzaba para igualar el precio de 99%, pero no para subir por valor. Inflar el bote con mano media arriesga de más.';
    await page.setViewportSize(vp);
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();

    const pass = page.getByTestId('pasar-igualar');
    const fold = page.getByTestId('dock-fold');
    let acted = false;
    for (let i = 0; i < 200; i++) {
      if (await pass.isVisible() && (await pass.isEnabled())) {
        await pass.click();
        acted = true;
        break;
      }
      if (await fold.isVisible() && (await fold.isEnabled())) {
        await fold.click();
        acted = true;
        break;
      }
      await page.waitForTimeout(50);
    }
    expect(acted).toBe(true);
    await expect(page.locator('[data-testid="feedback-banner"][data-verdict]')).toBeVisible();
    await expect(page.locator('.dock-actions .btn')).toHaveCount(3);
    await page.evaluate(() => window.scrollTo(0, 0));

    const measurePostAction = (injectLongest: boolean) =>
      page.evaluate(
        ({ longTitle, longText, inject }) => {
          const banner = document.querySelector('[data-testid="feedback-banner"]')!;
          const titleEl = banner.querySelector('.feedback-banner__title');
          const textEl = banner.querySelector('.feedback-banner__text');
          const originalTitle = titleEl ? titleEl.textContent : null;
          const originalText = textEl ? textEl.textContent : null;
          if (inject && titleEl) titleEl.textContent = longTitle;
          if (inject && textEl) textEl.textContent = longText;

          const nav = document.querySelector('.kicker-app .sidebar')!.getBoundingClientRect();
          const overlap = (b: DOMRect) =>
            Math.max(0, Math.min(nav.right, b.right) - Math.max(nav.left, b.left)) *
            Math.max(0, Math.min(nav.bottom, b.bottom) - Math.max(nav.top, b.top));
          const selectors = [
            '.action-dock',
            '.dock-head',
            '.dock-actions .btn',
            '.quick-chip',
            '.pot-chip',
            '.street-chip',
            '.seat__pod',
            '.card--board',
            '[data-testid="hero-cards"]',
            '[data-testid="feedback-banner"]',
            '.feedback-banner__title',
            '.feedback-banner__text',
          ];
          const items = selectors.flatMap((sel) =>
            Array.from(document.querySelectorAll(sel)).map((el) => {
              const r = el.getBoundingClientRect();
              return { sel, area: overlap(r), top: r.top, bottom: r.bottom };
            }),
          );
          const btns = Array.from(document.querySelectorAll('.dock-actions .btn')).map((el) => {
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.bottom - 8);
            return {
              bottom: r.bottom,
              hitIsButton: Boolean(hit && hit.closest('button')),
              hitIsNavLink: Boolean(hit && hit.closest('.nav-link')),
            };
          });
          const bannerRect = banner.getBoundingClientRect();
          const bannerCenterHit = document.elementFromPoint(
            bannerRect.left + bannerRect.width / 2,
            bannerRect.top + bannerRect.height / 2,
          );
          const bannerButtons = Array.from(banner.querySelectorAll('button')).map((el) => {
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return { actionable: Boolean(hit && el.contains(hit)) };
          });
          const result = {
            navTop: nav.top,
            dockBottom: document.querySelector('.action-dock')!.getBoundingClientRect().bottom,
            btnBottom: Math.max(...btns.map((b) => b.bottom)),
            bannerH: bannerRect.height,
            bannerTop: bannerRect.top,
            bannerBottom: bannerRect.bottom,
            bannerTitleSize: titleEl ? parseFloat(getComputedStyle(titleEl).fontSize) : 0,
            bannerTextSize: textEl ? parseFloat(getComputedStyle(textEl).fontSize) : 0,
            bannerCenterVisible: Boolean(bannerCenterHit && banner.contains(bannerCenterHit)),
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            bodyScrollWidth: document.body.scrollWidth,
            innerH: window.innerHeight,
            items,
            btns,
            bannerButtons,
          };
          if (originalTitle !== null && titleEl) titleEl.textContent = originalTitle;
          if (originalText !== null && textEl) textEl.textContent = originalText;
          return result;
        },
        { longTitle: LONGEST_TITLE, longText: LONGEST_FEEDBACK, inject: injectLongest },
      );

    for (const inject of [false, true]) {
      const m = await measurePostAction(inject);
      expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);
      expect(m.bodyScrollWidth).toBeLessThanOrEqual(m.clientWidth);
      for (const item of m.items) {
        expect(item.area, `solape 2D con nav en post-acción (inject=${inject}): ${item.sel}`).toBe(0);
      }
      expect(m.btnBottom, `btn.bottom <= nav.top - 8 (inject=${inject})`).toBeLessThanOrEqual(
        m.navTop - 8,
      );
      expect(m.dockBottom, `dock.bottom <= nav.top - 8 (inject=${inject})`).toBeLessThanOrEqual(
        m.navTop - 8,
      );
      expect(m.bannerTop).toBeGreaterThanOrEqual(0);
      expect(m.bannerBottom).toBeLessThanOrEqual(m.navTop - 4);
      expect(m.bannerBottom).toBeLessThanOrEqual(m.innerH);
      expect(m.bannerTitleSize).toBeGreaterThanOrEqual(17);
      expect(m.bannerTextSize).toBeGreaterThanOrEqual(15);
      expect(m.bannerCenterVisible).toBe(true);
      for (const b of m.btns) {
        expect(b.hitIsButton, `elementFromPoint debe devolver el botón (inject=${inject})`).toBe(true);
        expect(b.hitIsNavLink).toBe(false);
      }
      for (const b of m.bannerButtons) expect(b.actionable).toBe(true);
    }
  });
}
