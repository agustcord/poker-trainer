// R6 (ani-frontend) — Materialidad de la mesa:
// R6-C1/C2) óvalo adaptativo con márgenes (1,45–2,1), sidebar 184px intacto, pantalla única 1280×800
//           y contraste AA del banner.
// R6-C3)    regresión móvil 360×800 y 390×844 post-acción con feedback largo inyectado.
// R6-C4)    cartas de rivales: 6 reversos en mano, 0 al retirarse, 2 destapadas en el destape.
// R6-C5)    fichas coherentes con el estado (tope 5 por asiento / 7 en el bote) y sin solapes.
// R6-C6)    botón `D` único sobre el tapete que rota con el dealer.
//
// Los valores esperados de fichas se recalculan acá con la misma descomposición codiciosa pública
// (no se importa el módulo de UI para que el test siga siendo una verificación independiente).

import { expect, test, type Page } from '@playwright/test';

const SEAT_CHIP_CAP = 5;
const POT_CHIP_CAP = 7;

const DESKTOP = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 1080, height: 720 },
];
const MOBILE = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
];
const CARD_LABEL = /^(2|3|4|5|6|7|8|9|T|J|Q|K|A) de (picas|corazones|diamantes|tréboles)$/;

/** Descomposición codiciosa descendente [1000, 500, 100, 20, 5] (contrato R6-C5). */
function decompose(amount: number): number[] {
  const out: number[] = [];
  let left = Math.max(0, Math.floor(Number(amount) || 0));
  for (const denom of [1000, 500, 100, 20, 5]) {
    while (left >= denom) {
      out.push(denom);
      left -= denom;
    }
  }
  return out;
}

const digitsOf = (text: string | null): number => Number((text ?? '').replace(/[^\d]/g, '') || '0');

async function waitHeroOrComplete(page: Page): Promise<'hero' | 'complete'> {
  const nextBtn = page.getByTestId('siguiente-mano');
  const passBtn = page.getByTestId('pasar-igualar');
  const foldBtn = page.getByTestId('dock-fold');
  let state: 'hero' | 'complete' | null = null;
  await expect(async () => {
    if (await nextBtn.isVisible()) {
      state = 'complete';
      return;
    }
    const passOk = (await passBtn.isVisible()) && (await passBtn.isEnabled());
    const foldOk = (await foldBtn.isVisible()) && (await foldBtn.isEnabled());
    expect(passOk || foldOk).toBe(true);
    state = 'hero';
  }).toPass({ timeout: 12_000, intervals: [100, 150, 250] });
  return state as unknown as 'hero' | 'complete';
}

async function actPassOrFold(page: Page): Promise<void> {
  await waitHeroOrComplete(page);
  const passBtn = page.getByTestId('pasar-igualar');
  if ((await passBtn.isVisible()) && (await passBtn.isEnabled())) await passBtn.click();
  else await page.getByTestId('dock-fold').click();
}

/** Cierra la mano en curso y avanza a la siguiente; devuelve false si no se pudo. */
async function finishHandAndNext(page: Page): Promise<boolean> {
  for (let step = 0; step < 60; step++) {
    const state = await waitHeroOrComplete(page);
    if (state === 'complete') break;
    await actPassOrFold(page);
    await page.waitForTimeout(35);
  }
  const nextBtn = page.getByTestId('siguiente-mano');
  if (!(await nextBtn.isVisible())) return false;
  await nextBtn.click();
  await expect(page.locator('.poker-table[data-phase="betting"]')).toBeVisible();
  return true;
}

interface TableSnapshot {
  phase: string;
  foldedNpcs: number[];
  liveNpcs: number[];
  npc: Record<string, { present: boolean; cards: number; backs: number; faceDown: string | null; labels: string[] }>;
  seatChips: Record<string, { amount: number | null; count: number; pill: string | null }>;
  pot: { amount: number | null; count: number; pill: string | null; label: string | null };
  dealer: { count: number; seat: string | null; text: string | null; insideTable: boolean } | null;
  btnSeat: string | null;
}

async function readTable(page: Page): Promise<TableSnapshot> {
  return page.evaluate(() => {
    const npc: TableSnapshot['npc'] = {};
    const seatChips: TableSnapshot['seatChips'] = {};
    for (const seat of [1, 2, 3]) {
      const el = document.querySelector(`[data-testid="npc-cards-${seat}"]`);
      npc[String(seat)] = {
        present: Boolean(el),
        cards: el ? el.querySelectorAll('.card').length : 0,
        backs: el ? el.querySelectorAll('.card-back').length : 0,
        faceDown: el ? el.getAttribute('data-face-down') : null,
        labels: el ? Array.from(el.querySelectorAll('.card')).map((c) => c.getAttribute('aria-label') ?? '') : [],
      };
    }
    for (const seat of [0, 1, 2, 3]) {
      const el = document.querySelector(`[data-testid="seat-chips-${seat}"]`);
      seatChips[String(seat)] = {
        amount: el ? Number(el.getAttribute('data-amount')) : null,
        count: el ? el.querySelectorAll('.chip').length : 0,
        pill: el ? (el.querySelector('.chip-pill')?.textContent ?? null) : null,
      };
    }
    const potEl = document.querySelector('[data-testid="pot-chips"]');
    const dealerEl = document.querySelector('[data-testid="dealer-button"]');
    const btnSeat = Array.from(document.querySelectorAll('.seat')).find(
      (s) => s.querySelector('.pos-badge')?.textContent?.trim() === 'BTN',
    );
    const folded: number[] = [];
    const live: number[] = [];
    for (const seat of [1, 2, 3]) {
      const el = document.querySelector(`.seat[data-seat="${seat}"]`);
      if (el?.classList.contains('is-folded')) folded.push(seat);
      else live.push(seat);
    }
    return {
      phase: document.querySelector('.poker-table')?.getAttribute('data-phase') ?? '',
      foldedNpcs: folded,
      liveNpcs: live,
      npc,
      seatChips,
      pot: {
        amount: potEl ? Number(potEl.getAttribute('data-amount')) : null,
        count: potEl ? potEl.querySelectorAll('.chip').length : 0,
        pill: potEl ? (potEl.querySelector('.chip-pill')?.textContent ?? null) : null,
        label: document.querySelector('[data-testid="pot-amount"]')?.textContent?.trim() ?? null,
      },
      dealer: dealerEl
        ? {
            count: document.querySelectorAll('[data-testid="dealer-button"]').length,
            seat: dealerEl.getAttribute('data-dealer'),
            text: dealerEl.textContent?.trim() ?? null,
            insideTable: Boolean(dealerEl.closest('.poker-table')),
          }
        : null,
      btnSeat: btnSeat?.getAttribute('data-seat') ?? null,
    };
  });
}

interface OverlapSnapshot {
  ratio: number;
  sidebarWidth: number;
  marginLeft: number;
  marginRight: number;
  table: { width: number; height: number };
  cardsVsAvatar: number;
  cardsVsInfo: number;
  cardsVsBoard: number;
  seatChipsVsBoard: number;
  seatChipsVsAvatar: number;
  seatChipsVsInfo: number;
  seatChipsVsNav: number;
  potVsBoard: number;
  potVsAvatar: number;
  potVsInfo: number;
  potVsNav: number;
  nonEmptySeatStacks: number;
  potChips: number;
}

async function readOverlaps(page: Page): Promise<OverlapSnapshot> {
  return page.evaluate(() => {
    const round = (n: number) => Math.round(n * 100) / 100;
    const rect = (el: Element | null) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    };
    const overlap = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>) => {
      if (!a || !b) return 0;
      return (
        Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
        Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      );
    };
    const q = (s: string) => document.querySelector(s);
    const qa = (s: string) => Array.from(document.querySelectorAll(s));
    const nav = rect(q('.kicker-app .sidebar'));
    const board = rect(q('.poker-table .board'));
    const avatars = qa('.seat__avatar').map(rect);
    const infos = qa('.seat__info').map(rect);
    const sum = (r: ReturnType<typeof rect>, list: (ReturnType<typeof rect>)[]) =>
      list.reduce<number>((acc, item) => acc + overlap(r, item), 0);

    let cardsVsAvatar = 0;
    let cardsVsInfo = 0;
    let cardsVsBoard = 0;
    for (const el of qa('[data-testid^="npc-cards-"]')) {
      const r = rect(el);
      cardsVsAvatar += sum(r, avatars);
      cardsVsInfo += sum(r, infos);
      cardsVsBoard += overlap(r, board);
    }
    let seatChipsVsBoard = 0;
    let seatChipsVsAvatar = 0;
    let seatChipsVsInfo = 0;
    let seatChipsVsNav = 0;
    let nonEmptySeatStacks = 0;
    for (const el of qa('[data-testid^="seat-chips-"]')) {
      if (el.querySelectorAll('.chip').length > 0) nonEmptySeatStacks += 1;
      const r = rect(el);
      seatChipsVsBoard += overlap(r, board);
      seatChipsVsAvatar += sum(r, avatars);
      seatChipsVsInfo += sum(r, infos);
      seatChipsVsNav += overlap(r, nav);
    }
    const potEl = q('[data-testid="pot-chips"]');
    const pot = rect(potEl);
    const sidebar = rect(q('.kicker-app .sidebar'))!;
    const felt = rect(q('.felt'))!;
    return {
      ratio: round((felt.right - felt.left) / (felt.bottom - felt.top)),
      sidebarWidth: round(sidebar.right - sidebar.left),
      marginLeft: round(felt.left - sidebar.right),
      marginRight: round(window.innerWidth - felt.right),
      table: {
        width: round((q('.poker-table')!.getBoundingClientRect().width)),
        height: round((q('.poker-table')!.getBoundingClientRect().height)),
      },
      cardsVsAvatar,
      cardsVsInfo,
      cardsVsBoard,
      seatChipsVsBoard,
      seatChipsVsAvatar,
      seatChipsVsInfo,
      seatChipsVsNav,
      potVsBoard: overlap(pot, board),
      potVsAvatar: sum(pot, avatars),
      potVsInfo: sum(pot, infos),
      potVsNav: overlap(pot, nav),
      nonEmptySeatStacks,
      potChips: potEl ? potEl.querySelectorAll('.chip').length : 0,
    };
  });
}

async function contrastOf(page: Page, selector: string): Promise<number> {
  return page.evaluate((sel) => {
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
}

test('R6-C1/C2: óvalo adaptativo 1,45–2,1 con márgenes, sidebar 184px y pantalla única 1280×800', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await waitHeroOrComplete(page);

  // R6-C2 — 1280×800 en una sola pantalla, con banner y 3 botones dentro del viewport.
  const fit = await page.evaluate(() => {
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
      heroCard: rectOf('[data-testid="hero-cards"] .card'),
      boardCard: rectOf('.poker-table .board .card'),
      banner: rectOf('[data-testid="feedback-banner"]'),
      buttons: actionSel.map(rectOf),
    };
  });
  expect(fit.scrollY).toBe(0);
  expect(fit.scrollHeight).toBeLessThanOrEqual(fit.innerHeight + 4);
  expect(fit.heroCard!.width).toBeGreaterThanOrEqual(92);
  expect(fit.boardCard!.width).toBeGreaterThanOrEqual(76);
  expect(fit.banner!.bottom).toBeLessThanOrEqual(800);
  expect(fit.buttons.length).toBe(3);
  for (const btn of fit.buttons) {
    expect(btn, 'botón del dock presente').not.toBeNull();
    expect(btn!.top).toBeGreaterThanOrEqual(0);
    expect(btn!.bottom).toBeLessThanOrEqual(800);
  }

  // R6-C1 — proporción del óvalo, sidebar intacto y márgenes en los 4 viewports.
  for (const vp of DESKTOP) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(80);
    const m = await readOverlaps(page);
    expect(m.sidebarWidth, `sidebar exacto en ${vp.width}×${vp.height}`).toBe(184);
    expect(m.ratio, `ratio del óvalo en ${vp.width}×${vp.height}`).toBeGreaterThanOrEqual(1.45);
    expect(m.ratio, `ratio del óvalo en ${vp.width}×${vp.height}`).toBeLessThanOrEqual(2.1);
    expect(m.marginLeft, `margen sidebar→óvalo en ${vp.width}×${vp.height}`).toBeGreaterThanOrEqual(
      vp.width >= 1920 ? 100 : 24,
    );
    expect(m.marginRight, `margen derecho en ${vp.width}×${vp.height}`).toBeGreaterThanOrEqual(24);
  }

  // Contraste AA del banner tras actuar (mismo criterio que R5).
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(80);
  await actPassOrFold(page);
  await expect(page.locator('[data-testid="feedback-banner"][data-verdict]')).toBeVisible();
  expect(await contrastOf(page, '.feedback-banner__title')).toBeGreaterThanOrEqual(4.5);
  expect(await contrastOf(page, '.feedback-banner__text')).toBeGreaterThanOrEqual(4.5);
});

test('R6-C4: cartas de rivales — 6 reversos con 3 rivales vivos, 0 al retirarse y 2 destapadas en el destape', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();

  // 6 reversos cuando los 3 rivales siguen en mano (primer instante de la mano, antes de que actúen).
  const opening = await readTable(page);
  expect(opening.phase).toBe('betting');
  expect(opening.liveNpcs.length, 'los 3 rivales arrancan en mano').toBe(3);
  for (const seat of [1, 2, 3]) {
    expect(opening.npc[String(seat)].present, `cartas del asiento ${seat}`).toBe(true);
    expect(opening.npc[String(seat)].cards).toBe(2);
    expect(opening.npc[String(seat)].backs).toBe(2);
    expect(opening.npc[String(seat)].faceDown).toBe('true');
  }
  expect([1, 2, 3].reduce((acc, s) => acc + opening.npc[String(s)].backs, 0)).toBe(6);

  // Rivales retirados (0 cartas) y destape (2 cartas reales con aria-label de su carta).
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let sawFolded = false;
  let sawShowdown = false;
  for (let hand = 0; hand < 24 && !(sawFolded && sawShowdown); hand++) {
    for (let step = 0; step < 40; step++) {
      const snap = await readTable(page);
      if (snap.phase === 'complete') {
        if (!sawShowdown && Object.values(snap.npc).some((n) => n.faceDown === 'false')) {
          const revealed = Object.entries(snap.npc).filter(([, n]) => n.faceDown === 'false');
          for (const [seat, info] of revealed) {
            expect(info.cards, `asiento ${seat} destapado con 2 cartas`).toBe(2);
            expect(info.backs, `asiento ${seat} sin reversos en el destape`).toBe(0);
            expect(info.labels.length).toBe(2);
            for (const label of info.labels) {
              expect(label, `aria-label de la carta del asiento ${seat}`).toMatch(CARD_LABEL);
            }
            expect(info.labels[0], 'las dos cartas del rival son distintas').not.toBe(info.labels[1]);
          }
          for (const seat of snap.foldedNpcs) {
            expect(snap.npc[String(seat)].cards, `asiento ${seat} retirado sin cartas en el destape`).toBe(0);
          }
          sawShowdown = true;
        }
        break;
      }
      if (snap.foldedNpcs.length > 0 && !sawFolded) {
        for (const seat of snap.foldedNpcs) {
          expect(snap.npc[String(seat)].cards, `asiento ${seat} retirado sin cartas`).toBe(0);
          expect(snap.npc[String(seat)].backs).toBe(0);
        }
        for (const seat of snap.liveNpcs) {
          expect(snap.npc[String(seat)].cards, `asiento ${seat} vivo con 2 cartas`).toBe(2);
          expect(snap.npc[String(seat)].backs).toBe(2);
        }
        sawFolded = true;
      }
      await actPassOrFold(page);
      await page.waitForTimeout(25);
    }
    const nextBtn = page.getByTestId('siguiente-mano');
    if (await nextBtn.isVisible()) {
      await nextBtn.click();
      await page.waitForTimeout(60);
    }
  }
  expect(sawFolded, 'se observó una mano con un rival retirado').toBe(true);
  expect(sawShowdown, 'se llegó a un destape con cartas rivales destapadas').toBe(true);
});

test('R6-C4/C5: cartas de rivales y fichas sin solape con board, retratos, nameplates ni nav en 6 viewports', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await waitHeroOrComplete(page);

  for (const vp of [...DESKTOP, ...MOBILE]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(100);
    const m = await readOverlaps(page);
    const label = `${vp.width}×${vp.height}`;
    expect(m.cardsVsAvatar, `cartas rivales × retrato en ${label}`).toBe(0);
    expect(m.cardsVsInfo, `cartas rivales × nameplate en ${label}`).toBe(0);
    expect(m.cardsVsBoard, `cartas rivales × board en ${label}`).toBe(0);
    expect(m.seatChipsVsBoard, `fichas de asiento × board en ${label}`).toBe(0);
    expect(m.seatChipsVsAvatar, `fichas de asiento × retrato en ${label}`).toBe(0);
    expect(m.seatChipsVsInfo, `fichas de asiento × nameplate en ${label}`).toBe(0);
    expect(m.seatChipsVsNav, `fichas de asiento × nav en ${label}`).toBe(0);
    expect(m.potVsBoard, `fichas del bote × board en ${label}`).toBe(0);
    expect(m.potVsAvatar, `fichas del bote × retrato en ${label}`).toBe(0);
    expect(m.potVsInfo, `fichas del bote × nameplate en ${label}`).toBe(0);
    expect(m.potVsNav, `fichas del bote × nav en ${label}`).toBe(0);
    expect(m.potChips, `el bote dibuja fichas en ${label}`).toBeGreaterThan(0);
    expect(m.nonEmptySeatStacks, `hay apuestas dibujadas en ${label}`).toBeGreaterThan(0);
  }
});

test('R6-C5: fichas por asiento y en el bote coherentes con el estado', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await waitHeroOrComplete(page);

  const assertChips = async () => {
    const snap = await readTable(page);
    for (const seat of [0, 1, 2, 3]) {
      const info = snap.seatChips[String(seat)];
      expect(info.amount, `data-amount del asiento ${seat}`).not.toBeNull();
      const expected = Math.min(SEAT_CHIP_CAP, decompose(info.amount!).length);
      expect(info.count, `discos del asiento ${seat} (apuesta ${info.amount})`).toBe(expected);
    }
    const potExpected = Math.min(POT_CHIP_CAP, decompose(snap.pot.amount!).length);
    expect(snap.pot.count, `discos del bote (${snap.pot.amount})`).toBe(potExpected);
    expect(snap.pot.label, 'rótulo del bote').toMatch(/^Bote\s[\d.]+$/);
    expect(digitsOf(snap.pot.label), 'rótulo y data-amount del bote coinciden').toBe(snap.pot.amount);
    return snap;
  };

  const before = await assertChips();
  expect(before.pot.amount!).toBeGreaterThan(0);

  // Tras igualar, las fichas del héroe aparecen y el bote crece de forma coherente.
  await actPassOrFold(page);
  await expect(page.locator('[data-testid="feedback-banner"][data-verdict]')).toBeVisible();
  const after = await assertChips();
  expect(after.pot.amount!).toBeGreaterThanOrEqual(before.pot.amount!);
});

test('R6-C6: botón D único sobre el tapete, data-dealer coherente y rota con el dealer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await waitHeroOrComplete(page);

  const first = await readTable(page);
  expect(first.dealer, 'botón de dealer presente').not.toBeNull();
  expect(first.dealer!.count, 'un único botón de dealer').toBe(1);
  expect(first.dealer!.insideTable, 'el botón vive dentro de .poker-table').toBe(true);
  expect(first.dealer!.text).toBe('D');
  expect(first.dealer!.seat, 'data-dealer coincide con la posición BTN').toBe(first.btnSeat);

  // La mano siguiente rota el dealer y el botón lo acompaña.
  expect(await finishHandAndNext(page)).toBe(true);
  await waitHeroOrComplete(page);
  const second = await readTable(page);
  expect(second.dealer!.count).toBe(1);
  expect(second.dealer!.text).toBe('D');
  expect(second.dealer!.seat, 'data-dealer tras rotar').toBe(second.btnSeat);
  expect(second.dealer!.seat, 'el dealer rota de asiento').not.toBe(first.dealer!.seat);
  expect(Number(second.dealer!.seat)).toBe((Number(first.dealer!.seat) + 1) % 4);
});

test('R6-C3: móvil 360×800 y 390×844 post-acción con feedback largo, sin solapes ni desborde', async ({
  page,
}) => {
  const LONGEST_TITLE = 'Apostaste fuerte sin mano para bancarlo';
  const LONGEST_FEEDBACK =
    'Tu 99% de probabilidad de ganar alcanzaba para igualar el precio de 99%, pero no para subir por valor. Inflar el bote con mano media arriesga de más.';

  for (const vp of MOBILE) {
    await page.setViewportSize(vp);
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);

    // Cartas y fichas del móvil presentes antes de actuar.
    const pre = await readOverlaps(page);
    expect(pre.cardsVsBoard, `cartas rivales × board en ${vp.width}px`).toBe(0);
    expect(pre.seatChipsVsBoard, `fichas × board en ${vp.width}px`).toBe(0);

    await actPassOrFold(page);
    await expect(page.locator('[data-testid="feedback-banner"][data-verdict]')).toBeVisible();
    await expect(page.locator('.dock-actions .btn')).toHaveCount(3);
    await page.evaluate(() => window.scrollTo(0, 0));

    const m = await page.evaluate(
      ({ longTitle, longText }) => {
        const banner = document.querySelector('[data-testid="feedback-banner"]')!;
        const titleEl = banner.querySelector('.feedback-banner__title');
        const textEl = banner.querySelector('.feedback-banner__text');
        if (titleEl) titleEl.textContent = longTitle;
        if (textEl) textEl.textContent = longText;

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
          '.seat__cards--npc',
          '.seat-chips',
          '.felt-dealer',
        ];
        const items = selectors.flatMap((sel) =>
          Array.from(document.querySelectorAll(sel)).map((el) => ({
            sel,
            area: overlap(el.getBoundingClientRect()),
          })),
        );
        const btns = Array.from(document.querySelectorAll('.dock-actions .btn')).map((el) =>
          el.getBoundingClientRect(),
        );
        return {
          navTop: nav.top,
          dockBottom: document.querySelector('.action-dock')!.getBoundingClientRect().bottom,
          btnBottom: Math.max(...btns.map((b) => b.bottom)),
          btnMinHeight: Math.min(...btns.map((b) => b.height)),
          btnMinWidth: Math.min(...btns.map((b) => b.width)),
          bannerBottom: banner.getBoundingClientRect().bottom,
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          innerH: window.innerHeight,
          heroCard: document.querySelector('[data-testid="hero-cards"] .card')!.getBoundingClientRect().width,
          boardCard: document.querySelector('.poker-table .board .card')!.getBoundingClientRect().width,
          items,
        };
      },
      { longTitle: LONGEST_TITLE, longText: LONGEST_FEEDBACK },
    );

    const label = `${vp.width}×${vp.height}`;
    expect(m.scrollWidth, `sin desborde horizontal en ${label}`).toBeLessThanOrEqual(m.clientWidth);
    for (const item of m.items) {
      expect(item.area, `solape con nav en ${label}: ${item.sel}`).toBe(0);
    }
    expect(m.dockBottom, `holgura dock/nav en ${label}`).toBeLessThanOrEqual(m.navTop - 8);
    expect(m.btnBottom, `holgura botones/nav en ${label}`).toBeLessThanOrEqual(m.navTop - 8);
    expect(m.bannerBottom).toBeLessThanOrEqual(m.innerH);
    expect(m.heroCard, `carta del héroe en ${label}`).toBeGreaterThanOrEqual(56);
    expect(m.boardCard, `carta del board en ${label}`).toBeGreaterThanOrEqual(48);
    expect(m.btnMinHeight, `alto de botón en ${label}`).toBeGreaterThanOrEqual(44);
    expect(m.btnMinWidth, `ancho de botón en ${label}`).toBeGreaterThanOrEqual(44);
  }
});
