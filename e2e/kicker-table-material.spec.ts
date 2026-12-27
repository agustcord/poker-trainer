// R6 (ani-frontend / R6-1b) — Materialidad de la mesa:
// R6-C1/C2) óvalo adaptativo con márgenes (1,45–2,1), sidebar 184px intacto, pantalla única 1280×800
//           y contraste AA del banner.
// R6-C2b)   1366×768 sin scroll y 1080×720 con scroll vertical declarado y dock alcanzable.
// R6-C3)    regresión móvil 360×800 y 390×844 post-acción con feedback largo inyectado.
// R6-C4)    cartas de rivales: 6 reversos en mano, 0 al retirarse, 2 destapadas en el destape con
//           oráculo de semilla (kv_meta.kickerSession → makeHand). R7-2: reverso como asset SVG
//           local (sustituye el chequeo de `.card-back__mark` cuadrado del dibujo CSS).
// R6-C5/C5b) fichas coherentes con el estado (topes 3/4 móvil, 5/7 escritorio) y tipografía mínima.
// R6-C6/C6b) botón `D` único sobre el tapete, z-index 7, sin solape en las 4 rotaciones de dealer.
//
// Los valores esperados de fichas se recalculan acá con la misma descomposición codiciosa pública
// (no se importa el módulo de UI para que el test siga siendo una verificación independiente).
// El oráculo de destape usa únicamente módulos puros de `src/game/*` y el snapshot de persistencia
// v2 leído por IndexedDB: cero dependencia de internals de UI.

import { expect, test, type Page } from '@playwright/test';
import { rankText } from '../src/game/deck';
import { handSeedFor } from '../src/game/seeds';
import { makeHand } from '../src/game/session';
import type { Suit } from '../src/game/types';

const DESKTOP_CAPS = { seat: 5, pot: 7 };
const MOBILE_CAPS = { seat: 3, pot: 4 };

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
const SUIT_NAME: Record<Suit, string> = {
  s: 'picas',
  h: 'corazones',
  d: 'diamantes',
  c: 'tréboles',
};

interface SessionSnapshot {
  sessionId: string;
  sessionSeed: number;
  handNumber: number;
  dealer: number;
  stacks: number[];
  handId: string;
}

/** Lee `kv_meta.kickerSession` de `poker_trainer_db` (mismo patrón que `readSoundMeta`). */
async function readKickerSession(page: Page): Promise<SessionSnapshot | undefined> {
  return page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('poker_trainer_db');
        req.onerror = () => resolve(undefined);
        req.onsuccess = () => {
          const db = req.result;
          try {
            const tx = db.transaction('kv_meta', 'readonly');
            const r = tx.objectStore('kv_meta').get('kickerSession');
            r.onsuccess = () => {
              const row = r.result as { value?: unknown } | undefined;
              db.close();
              resolve(row ? (row.value as SessionSnapshot) : undefined);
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

/** Recalcula las dos cartas privadas del asiento desde la semilla persisted (oráculo R6-C4 / §0.5). */
async function oracleHoleLabels(page: Page, seat: number): Promise<string[]> {
  const snapshot = await readKickerSession(page);
  expect(snapshot, 'kv_meta.kickerSession disponible').toBeTruthy();
  const domHand = await page.locator('.poker-table').getAttribute('data-hand-number');
  expect(Number(domHand), 'data-hand-number coincide con snapshot.handNumber').toBe(snapshot!.handNumber);
  const game = makeHand({
    id: snapshot!.handId,
    handNo: snapshot!.handNumber,
    dealer: snapshot!.dealer,
    stacks: snapshot!.stacks,
    seed: handSeedFor(snapshot!.sessionSeed, snapshot!.handNumber),
  });
  return game.players[seat].hole.map((c) => `${rankText(c.r)} de ${SUIT_NAME[c.s]}`);
}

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
  handNumber: number | null;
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
      handNumber: Number(document.querySelector('.poker-table')?.getAttribute('data-hand-number') ?? '0') || null,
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

interface DealerSnapshot {
  count: number;
  zIndex: number;
  diameter: number;
  fontSize: number;
  pointerEvents: string;
  insideTable: boolean;
  insideViewport: boolean;
  vsPods: number;
  vsAvatars: number;
  vsInfos: number;
  vsNpcCards: number;
  vsSeatChips: number;
  vsPotChips: number;
  vsBoard: number;
  vsMeta: number;
  vsSidebar: number;
}

interface OverlapSnapshot {
  ratio: number;
  sidebarWidth: number;
  marginLeft: number;
  marginRight: number;
  table: { width: number; height: number };
  cardsVsPods: number;
  cardsVsAvatar: number;
  cardsVsInfo: number;
  cardsVsBoard: number;
  cardsVsChips: number;
  cardsVsPot: number;
  cardsVsMeta: number;
  cardsVsNav: number;
  cardsVsNpcCards: number;
  markCount: number;
  markDeltaMax: number;
  markWidthMin: number;
  cardImages: number;
  cardImagesLocal: number;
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
  dealer: DealerSnapshot | null;
}

async function readOverlaps(page: Page): Promise<OverlapSnapshot> {
  return page.evaluate(() => {
    const round = (n: number) => Math.round(n * 100) / 100;
    type R = { left: number; top: number; right: number; bottom: number } | null;
    const rect = (el: Element | null): R => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    };
    const overlap = (a: R, b: R) => {
      if (!a || !b) return 0;
      return (
        Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
        Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      );
    };
    const q = (s: string) => document.querySelector(s);
    const qa = (s: string) => Array.from(document.querySelectorAll(s));
    const sum = (r: R, list: R[]) => list.reduce<number>((acc, item) => acc + overlap(r, item), 0);
    const inside = (a: R, b: R) =>
      Boolean(a && b && a.left >= b.left - 0.5 && a.top >= b.top - 0.5 && a.right <= b.right + 0.5 && a.bottom <= b.bottom + 0.5);

    const nav = rect(q('.kicker-app .sidebar'));
    const tableRect = rect(q('.poker-table'));
    const board = rect(q('.poker-table .board'));
    const meta = rect(q('.poker-table .table-meta'));
    const pods = qa('.seat__pod').map(rect);
    const avatars = qa('.seat__avatar').map(rect);
    const infos = qa('.seat__info').map(rect);
    const seatChipEls = qa('[data-testid^="seat-chips-"]');
    const npcCardEls = qa('[data-testid^="npc-cards-"]');

    let cardsVsPods = 0;
    let cardsVsAvatar = 0;
    let cardsVsInfo = 0;
    let cardsVsBoard = 0;
    let cardsVsChips = 0;
    let cardsVsPot = 0;
    let cardsVsMeta = 0;
    let cardsVsNav = 0;
    let cardsVsNpcCards = 0;
    const npcRects = npcCardEls.map(rect);
    for (let i = 0; i < npcCardEls.length; i++) {
      const r = npcRects[i];
      cardsVsPods += sum(r, pods);
      cardsVsAvatar += sum(r, avatars);
      cardsVsInfo += sum(r, infos);
      cardsVsBoard += overlap(r, board);
      cardsVsChips += sum(r, seatChipEls.map((el) => rect(el)));
      cardsVsPot += overlap(r, rect(q('[data-testid="pot-chips"]')));
      cardsVsMeta += overlap(r, meta);
      cardsVsNav += overlap(r, nav);
      for (let j = i + 1; j < npcRects.length; j++) cardsVsNpcCards += overlap(r, npcRects[j]);
    }

    // R7-C6: el reverso pasó a ser un asset SVG local; se verifica el <img> decorativo
    // (proporción natural 1500/2100 del viewBox de origen) y que todo <img> de carta sea local.
    const marks = qa('.card-back img');
    let markDeltaMax = 0;
    let markWidthMin = Number.POSITIVE_INFINITY;
    for (const m of marks) {
      const img = m as HTMLImageElement;
      const b = m.getBoundingClientRect();
      markDeltaMax = Math.max(
        markDeltaMax,
        Math.abs(img.naturalWidth / (img.naturalHeight || 1) - 1500 / 2100),
      );
      markWidthMin = Math.min(markWidthMin, b.width);
    }
    if (!marks.length) markWidthMin = 0;
    const cardImgSrcs = qa('.kicker-surface .card img').map(
      (el) => (el as HTMLImageElement).getAttribute('src') ?? '',
    );
    const cardImagesLocal = cardImgSrcs.filter((s) => /^(?:\.?\/)?cards\//.test(s)).length;

    let seatChipsVsBoard = 0;
    let seatChipsVsAvatar = 0;
    let seatChipsVsInfo = 0;
    let seatChipsVsNav = 0;
    let nonEmptySeatStacks = 0;
    for (const el of seatChipEls) {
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

    const dealerEl = q('[data-testid="dealer-button"]');
    const dealerRect = rect(dealerEl);
    const dealerStyle = dealerEl ? getComputedStyle(dealerEl) : null;
    const dealer: DealerSnapshot | null =
      dealerEl && dealerRect && dealerStyle
        ? {
            count: qa('[data-testid="dealer-button"]').length,
            zIndex: Number(dealerStyle.zIndex),
            diameter: round(dealerRect.right - dealerRect.left),
            fontSize: parseFloat(dealerStyle.fontSize),
            pointerEvents: dealerStyle.pointerEvents,
            insideTable: inside(dealerRect, tableRect),
            insideViewport:
              dealerRect.left >= 0 &&
              dealerRect.top >= 0 &&
              dealerRect.right <= window.innerWidth &&
              dealerRect.bottom <= window.innerHeight,
            vsPods: sum(dealerRect, pods),
            vsAvatars: sum(dealerRect, avatars),
            vsInfos: sum(dealerRect, infos),
            vsNpcCards: sum(dealerRect, npcRects),
            vsSeatChips: sum(dealerRect, seatChipEls.map((el) => rect(el))),
            vsPotChips: overlap(dealerRect, pot),
            vsBoard: overlap(dealerRect, board),
            vsMeta: overlap(dealerRect, meta),
            vsSidebar: overlap(dealerRect, nav),
          }
        : null;

    return {
      ratio: round((felt.right - felt.left) / (felt.bottom - felt.top)),
      sidebarWidth: round(sidebar.right - sidebar.left),
      marginLeft: round(felt.left - sidebar.right),
      marginRight: round(window.innerWidth - felt.right),
      table: {
        width: round((q('.poker-table')!.getBoundingClientRect().width)),
        height: round((q('.poker-table')!.getBoundingClientRect().height)),
      },
      cardsVsPods,
      cardsVsAvatar,
      cardsVsInfo,
      cardsVsBoard,
      cardsVsChips,
      cardsVsPot,
      cardsVsMeta,
      cardsVsNav,
      cardsVsNpcCards,
      markCount: marks.length,
      markDeltaMax: round(markDeltaMax),
      markWidthMin: round(markWidthMin),
      cardImages: cardImgSrcs.length,
      cardImagesLocal,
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
      dealer,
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

/** Contraste real del texto «D» contra el fondo del propio botón. */
async function dealerContrast(page: Page): Promise<number> {
  return page.evaluate(() => {
    const el = document.querySelector('.felt-dealer')!;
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
    const st = getComputedStyle(el);
    const fg = lum(parse(st.color));
    const bg = lum(parse(st.backgroundColor));
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
  });
}

async function assertDealerClear(page: Page, label: string, isMobile: boolean): Promise<void> {
  const m = await readOverlaps(page);
  const d = m.dealer;
  expect(d, `botón D presente: ${label}`).not.toBeNull();
  expect(d!.count, `botón D único: ${label}`).toBe(1);
  expect(d!.zIndex, `z-index del D: ${label}`).toBeGreaterThanOrEqual(7);
  expect(d!.pointerEvents, `D no intercepta puntero: ${label}`).toBe('none');
  expect(d!.diameter, `diámetro del D: ${label}`).toBeGreaterThanOrEqual(isMobile ? 18 : 22);
  expect(d!.fontSize, `tipografía «D»: ${label}`).toBeCloseTo(12, 1);
  expect(d!.insideTable, `D dentro de .poker-table: ${label}`).toBe(true);
  expect(d!.insideViewport, `D dentro del viewport: ${label}`).toBe(true);
  for (const key of [
    'vsPods', 'vsAvatars', 'vsInfos', 'vsNpcCards', 'vsSeatChips', 'vsPotChips', 'vsBoard', 'vsMeta', 'vsSidebar',
  ] as const) {
    expect(d![key], `solape D × ${key}: ${label}`).toBe(0);
  }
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

test('R6-C2b: 1366×768 sin scroll y 1080×720 scroll vertical declarado con dock alcanzable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await waitHeroOrComplete(page);

  const fit = await page.evaluate(() => {
    const felt = document.querySelector('.felt')!.getBoundingClientRect();
    return {
      innerHeight: window.innerHeight,
      scrollHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      sidebarWidth: document.querySelector('.kicker-app .sidebar')!.getBoundingClientRect().width,
      ratio: (felt.right - felt.left) / (felt.bottom - felt.top),
      hero: document.querySelector('[data-testid="hero-cards"] .card')!.getBoundingClientRect().width,
      board: document.querySelector('.poker-table .board .card')!.getBoundingClientRect().width,
    };
  });
  expect(fit.scrollHeight, '1366×768 sin scroll vertical').toBeLessThanOrEqual(768);
  expect(fit.scrollWidth, '1366×768 sin scroll horizontal').toBeLessThanOrEqual(fit.clientWidth);
  expect(fit.sidebarWidth).toBe(184);
  expect(fit.ratio).toBeGreaterThanOrEqual(1.45);
  expect(fit.ratio).toBeLessThanOrEqual(2.1);
  expect(fit.hero).toBeGreaterThanOrEqual(92);
  expect(fit.board).toBeGreaterThanOrEqual(76);

  // 1080×720: scroll vertical permitido y declarado; dock alcanzable por scroll, sin solape con nav.
  await page.setViewportSize({ width: 1080, height: 720 });
  await page.waitForTimeout(100);
  const scroll = await page.evaluate(() => {
    document.querySelector('.action-dock')!.scrollIntoView({ block: 'end' });
    const nav = document.querySelector('.kicker-app .sidebar')!.getBoundingClientRect();
    const felt = document.querySelector('.felt')!.getBoundingClientRect();
    const dock = document.querySelector('.action-dock')!.getBoundingClientRect();
    const btns = Array.from(document.querySelectorAll('.dock-actions .btn')).map((b) => b.getBoundingClientRect());
    const overlap = (b: { left: number; top: number; right: number; bottom: number }) =>
      Math.max(0, Math.min(nav.right, b.right) - Math.max(nav.left, b.left)) *
      Math.max(0, Math.min(nav.bottom, b.bottom) - Math.max(nav.top, b.top));
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      ratio: (felt.right - felt.left) / (felt.bottom - felt.top),
      minBtnHeight: Math.min(...btns.map((b) => b.height)),
      minBtnWidth: Math.min(...btns.map((b) => b.width)),
      maxBtnBottom: Math.max(...btns.map((b) => b.bottom)),
      navOverlap: overlap(dock) + btns.reduce((acc, b) => acc + overlap(b), 0),
    };
  });
  expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth);
  expect(scroll.scrollHeight, 'scroll vertical declarado').toBeGreaterThan(scroll.innerHeight);
  expect(scroll.ratio).toBeGreaterThanOrEqual(1.45);
  expect(scroll.ratio).toBeLessThanOrEqual(2.1);
  expect(scroll.minBtnHeight).toBeGreaterThanOrEqual(44);
  expect(scroll.minBtnWidth).toBeGreaterThanOrEqual(44);
  expect(scroll.maxBtnBottom).toBeLessThanOrEqual(scroll.innerHeight);
  expect(scroll.navOverlap).toBe(0);
});

test('R6-C4: cartas de rivales — 6 reversos, 0 al retirarse y destape igual al oráculo de semilla', async ({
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

  // Rivales retirados (0 cartas) y destape (2 cartas reales comparadas contra makeHand de la semilla).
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
            const expected = await oracleHoleLabels(page, Number(seat));
            expect([...info.labels].sort(), `destape del asiento ${seat} === game.players[seat].hole`).toEqual(
              [...expected].sort(),
            );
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
  expect(await dealerContrast(page), 'contraste AA de la D').toBeGreaterThanOrEqual(4.5);
});

test('R6-C4/C5: cartas rivales, medallón cuadrado y fichas sin solapes en 6 viewports', async ({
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
    expect(m.markCount, `reversos SVG locales en ${label}`).toBeGreaterThan(0);
    expect(m.cardImages, `imágenes de carta en ${label}`).toBeGreaterThan(0);
    expect(m.cardImagesLocal, `todas las imágenes de carta son locales en ${label}`).toBe(m.cardImages);
    expect(m.markDeltaMax, `proporción natural del asset de reverso en ${label}`).toBeLessThanOrEqual(0.01);
    if (vp.width <= 720) expect(m.markWidthMin, `ancho del reverso en ${label}`).toBeGreaterThanOrEqual(11);
    expect(m.cardsVsPods, `cartas rivales × pod en ${label}`).toBe(0);
    expect(m.cardsVsAvatar, `cartas rivales × retrato en ${label}`).toBe(0);
    expect(m.cardsVsInfo, `cartas rivales × nameplate en ${label}`).toBe(0);
    expect(m.cardsVsBoard, `cartas rivales × board en ${label}`).toBe(0);
    expect(m.cardsVsChips, `cartas rivales × fichas en ${label}`).toBe(0);
    expect(m.cardsVsPot, `cartas rivales × fichas del bote en ${label}`).toBe(0);
    expect(m.cardsVsMeta, `cartas rivales × table-meta en ${label}`).toBe(0);
    expect(m.cardsVsNav, `cartas rivales × nav en ${label}`).toBe(0);
    expect(m.cardsVsNpcCards, `pares de cartas rivales entre sí en ${label}`).toBe(0);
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

test('R6-C5: fichas por asiento y en el bote coherentes con capsFor y el estado', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await waitHeroOrComplete(page);

  const assertChips = async (caps: typeof DESKTOP_CAPS) => {
    const snap = await readTable(page);
    for (const seat of [0, 1, 2, 3]) {
      const el = page.getByTestId(`seat-chips-${seat}`);
      expect(await el.getAttribute('data-chips'), `data-chips del asiento ${seat}`).toBe(String(
        Math.min(caps.seat, decompose(snap.seatChips[String(seat)].amount!).length),
      ));
      const info = snap.seatChips[String(seat)];
      expect(info.amount, `data-amount del asiento ${seat}`).not.toBeNull();
      const expected = Math.min(caps.seat, decompose(info.amount!).length);
      expect(info.count, `discos del asiento ${seat} (apuesta ${info.amount})`).toBe(expected);
    }
    expect(await page.getByTestId('pot-chips').getAttribute('data-chips')).toBe(
      String(Math.min(caps.pot, decompose(snap.pot.amount!).length)),
    );
    const potExpected = Math.min(caps.pot, decompose(snap.pot.amount!).length);
    expect(snap.pot.count, `discos del bote (${snap.pot.amount})`).toBe(potExpected);
    expect(snap.pot.label, 'rótulo del bote').toMatch(/^Bote\s[\d.]+$/);
    expect(digitsOf(snap.pot.label), 'rótulo y data-amount del bote coinciden').toBe(snap.pot.amount);
    return snap;
  };

  const before = await assertChips(DESKTOP_CAPS);
  expect(before.pot.amount!).toBeGreaterThan(0);

  // Tras igualar, las fichas del héroe aparecen y el bote crece de forma coherente.
  await actPassOrFold(page);
  await expect(page.locator('[data-testid="feedback-banner"][data-verdict]')).toBeVisible();
  const after = await assertChips(DESKTOP_CAPS);
  expect(after.pot.amount!).toBeGreaterThanOrEqual(before.pot.amount!);

  // En ≤720px los topes bajan a 3/4 y `data-amount` sigue exacto.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100);
  await assertChips(MOBILE_CAPS);
});

test('R6-C5b: tipografía mínima de denominación, montos y pastilla, sin desborde de disco', async ({
  page,
}) => {
  for (const vp of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(vp);
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);

    const m = await page.evaluate(() => {
      const size = (sel: string) => {
        const el = document.querySelector(sel);
        return el ? parseFloat(getComputedStyle(el).fontSize) : null;
      };
      const values = Array.from(
        document.querySelectorAll('.seat-chips .chip .chip__value, .pot-chips .chip .chip__value'),
      );
      const containers = Array.from(document.querySelectorAll('.seat-chips, .pot-chips'));
      // Sonda de estilo: la pastilla puede no estar presente en todos los estados de la mano.
      const probe = document.createElement('span');
      probe.className = 'chip-pill';
      probe.textContent = '70';
      document.querySelector('.table-meta')!.appendChild(probe);
      const pillFont = parseFloat(getComputedStyle(probe).fontSize);
      probe.remove();
      return {
        valueCount: values.length,
        minValueFont: values.length ? Math.min(...values.map((e) => parseFloat(getComputedStyle(e).fontSize))) : 0,
        overflowingValues: values.filter((e) => e.scrollWidth > e.clientWidth).length,
        allAriaHidden: containers.length > 0 && containers.every((e) => e.getAttribute('aria-hidden') === 'true'),
        pillFont,
        potAmount: size('[data-testid="pot-amount"]'),
        seatLast: size('.seat__last'),
        fact: size('.action-dock .fact'),
      };
    });
    const label = `${vp.width}×${vp.height}`;
    expect(m.valueCount, `denominaciones dibujadas en ${label}`).toBeGreaterThan(0);
    expect(m.minValueFont, `denominación ≥9px en ${label}`).toBeGreaterThanOrEqual(9);
    expect(m.overflowingValues, `ningún dígito desborda su disco en ${label}`).toBe(0);
    expect(m.allAriaHidden, `pilas decorativas aria-hidden en ${label}`).toBe(true);
    expect(m.pillFont, `pastilla ≥12px en ${label}`).toBeGreaterThanOrEqual(12);
    expect(m.potAmount, `pot-amount ≥13px en ${label}`).toBeGreaterThanOrEqual(13);
    expect(m.seatLast, `seat__last ≥12px en ${label}`).toBeGreaterThanOrEqual(12);
    expect(m.fact, `fact del dock ≥12px en ${label}`).toBeGreaterThanOrEqual(12);
  }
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
  expect(await dealerContrast(page)).toBeGreaterThanOrEqual(4.5);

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

test('R6-C6b: botón D sin solape en 4 rotaciones (8 manos móviles) y en 4 viewports escritorio', async ({
  page,
}) => {
  test.setTimeout(180_000);
  for (const vp of MOBILE) {
    await page.setViewportSize(vp);
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    const seen = new Set<number>();
    for (let hand = 0; hand < 8; hand++) {
      await waitHeroOrComplete(page);
      await assertDealerClear(page, `${vp.width}×${vp.height} mano ${hand + 1} inicio`, true);
      const state = await waitHeroOrComplete(page);
      if (state === 'hero') {
        await actPassOrFold(page);
        await page.waitForTimeout(40);
        await assertDealerClear(page, `${vp.width}×${vp.height} mano ${hand + 1} post-acción`, true);
      }
      const dealer = await page.locator('[data-testid="dealer-button"]').getAttribute('data-dealer');
      seen.add(Number(dealer));
      expect(await finishHandAndNext(page), `avance de mano ${hand + 1}`).toBe(true);
    }
    expect(seen.size, `4 posiciones de dealer en ${vp.width}×${vp.height}`).toBeGreaterThanOrEqual(4);
    expect(await dealerContrast(page), 'contraste AA de la D en móvil').toBeGreaterThanOrEqual(4.5);
  }

  for (const vp of DESKTOP) {
    await page.setViewportSize(vp);
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);
    await assertDealerClear(page, `${vp.width}×${vp.height} inicio`, false);
    await actPassOrFold(page);
    await page.waitForTimeout(40);
    await assertDealerClear(page, `${vp.width}×${vp.height} post-acción`, false);
    expect(await dealerContrast(page), 'contraste AA de la D en escritorio').toBeGreaterThanOrEqual(4.5);
  }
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
