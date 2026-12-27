// R7-1 (ani-frontend) — Geometría de la mesa real de póker online:
// R7-C1) rivales legibles y tamaño coherente (avatar, cartas NPC, tipografía, héroe y board).
// R7-C2) 4 asientos cardinales sobre el perímetro elíptico (g_s, eje central, 0 solapes).
// R7-C3) 4 carriles concéntricos: apuestas separadas del bote con >=12px en 6 viewports × 8 manos.
// R7-C4) botón D único en el sector BTN, <=80px de su apuesta y sin solape en 4 rotaciones.
// R7-C5) regresión R6: pantalla única, contraste AA, móvil post-acción, oráculo de semilla,
//        0 spoiler, coach post-acción, persistencia v2 y 0 requests externos.
//
// Las mediciones usan getBoundingClientRect() sobre el build de producción, sin tocar contratos
// públicos ni módulos de juego. El oráculo de destape recalcula las cartas desde la semilla v2.

import { expect, test, type Page } from '@playwright/test';
import { rankText } from '../src/game/deck';
import { handSeedFor } from '../src/game/seeds';
import { makeHand } from '../src/game/session';
import type { Suit } from '../src/game/types';

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

interface SeatChipInfo {
  seat: number;
  amount: number;
  pill: string | null;
  pillFont: number | null;
  chips: number;
  minValueFont: number;
  ariaHidden: boolean;
  rect: Rect;
}

interface Geometry {
  viewport: { w: number; h: number };
  scroll: { scrollHeight: number; scrollWidth: number; clientWidth: number; scrollY: number };
  table: Rect;
  felt: Rect;
  board: Rect;
  boardCards: Rect[];
  heroCards: Rect[];
  tableCenter: Rect;
  tableMeta: Rect;
  potChips: Rect;
  potAmount: { text: string; font: number };
  potAmountNumber: number;
  potChipsCount: number;
  potDataChips: string | null;
  potValueFont: number;
  potAriaHidden: boolean;
  dealer: {
    count: number;
    seat: string | null;
    zIndex: number;
    fontSize: number;
    pointerEvents: string;
    rect: Rect;
    contrast: number;
  } | null;
  pods: Array<{ pos: 'hero' | 'left' | 'top' | 'right'; seat: number; rect: Rect }>;
  avatars: Array<{ seat: number; pos: string; rect: Rect }>;
  infos: Array<{ seat: number; scrollWidth: number; clientWidth: number }>;
  fonts: { name: number; stack: number; last: number; chipValue: number; chipPill: number };
  npcCards: Array<{ seat: number; rect: Rect; cards: Rect[]; backs: number; faceDown: string | null }>;
  seatChips: SeatChipInfo[];
  nav: Rect;
  dock: Rect;
  banner: Rect | null;
  buttons: Rect[];
  bannerContrast: { title: number; text: number };
  phase: string;
  handNumber: number;
  foldedNpcs: number[];
}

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
const ALL = [...DESKTOP, ...MOBILE];
const DESKTOP_CAPS = { seat: 5, pot: 7 };
const MOBILE_CAPS = { seat: 3, pot: 4 };
const CARD_LABEL = /^(2|3|4|5|6|7|8|9|T|J|Q|K|A) de (picas|corazones|diamantes|tréboles)$/;
const SUIT_NAME: Record<Suit, string> = { s: 'picas', h: 'corazones', d: 'diamantes', c: 'tréboles' };
const LONGEST_TITLE = 'Apostaste fuerte sin mano para bancarlo';
const LONGEST_FEEDBACK =
  'Tu 99% de probabilidad de ganar alcanzaba para igualar el precio de 99%, pero no para subir por valor. Inflar el bote con mano media arriesga de más.';

const fmt = (n: number): string =>
  String(Math.round(Math.abs(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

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

function overlap(a: Rect | null, b: Rect | null): number {
  if (!a || !b) return 0;
  return (
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
  );
}

function distance(a: Rect | null, b: Rect | null): number {
  if (!a || !b) return 0;
  const dx = Math.max(0, Math.max(a.left - b.right, b.left - a.right));
  const dy = Math.max(0, Math.max(a.top - b.bottom, b.top - a.bottom));
  return Math.hypot(dx, dy);
}

function centerDistance(a: Rect | null, b: Rect | null): number {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  return Math.hypot(a.cx - b.cx, a.cy - b.cy);
}

function inside(inner: Rect | null, outer: Rect | null): boolean {
  return Boolean(
    inner &&
      outer &&
      inner.left >= outer.left - 0.5 &&
      inner.top >= outer.top - 0.5 &&
      inner.right <= outer.right + 0.5 &&
      inner.bottom <= outer.bottom + 0.5,
  );
}

const readGeometry = (page: Page): Promise<Geometry> =>
  page.evaluate(() => {
    const round = (n: number) => Math.round(n * 100) / 100;
    const rect = (el: Element | null): Rect | null => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return {
        left: round(b.left),
        top: round(b.top),
        right: round(b.right),
        bottom: round(b.bottom),
        width: round(b.width),
        height: round(b.height),
        cx: round((b.left + b.right) / 2),
        cy: round((b.top + b.bottom) / 2),
      };
    };
    const q = (s: string) => document.querySelector(s);
    const qa = (s: string) => Array.from(document.querySelectorAll(s));
    const font = (el: Element | null) => (el ? parseFloat(getComputedStyle(el).fontSize) : 0);
    const lum = (css: string) => {
      const nums = css.match(/[\d.]+/g) ?? ['0', '0', '0'];
      const [r, g, b] = nums.map(Number);
      const f = (v: number) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const contrast = (fg: string, bg: string) => {
      const a = lum(fg);
      const b = lum(bg);
      return round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
    };

    const banner = q('[data-testid="feedback-banner"]');
    const bannerBg = banner ? getComputedStyle(banner).backgroundColor : 'rgb(0, 0, 0)';
    const bannerTitle = banner?.querySelector('.feedback-banner__title');
    const bannerText = banner?.querySelector('.feedback-banner__text');
    const dealerEl = q('[data-testid="dealer-button"]');
    const dealerStyle = dealerEl ? getComputedStyle(dealerEl) : null;
    const dealerRect = rect(dealerEl);

    const pods = qa('.seat__pod').map((el) => {
      const seat = el.closest('.seat');
      const cls = seat?.className ?? '';
      const pos = cls.includes('seat--hero')
        ? 'hero'
        : cls.includes('seat--left')
          ? 'left'
          : cls.includes('seat--top')
            ? 'top'
            : 'right';
      return { pos: pos as Geometry['pods'][number]['pos'], seat: Number(seat?.getAttribute('data-seat')), rect: rect(el)! };
    });
    const avatars = qa('.seat__avatar').map((el) => {
      const seat = el.closest('.seat');
      const cls = seat?.className ?? '';
      return {
        seat: Number(seat?.getAttribute('data-seat')),
        pos: cls.match(/seat--\w+/)?.[0] ?? '',
        rect: rect(el)!,
      };
    });
    const npcCards = qa('[data-testid^="npc-cards-"]').map((el) => ({
      seat: Number(el.getAttribute('data-testid')!.replace('npc-cards-', '')),
      rect: rect(el)!,
      cards: qa('.card--npc').filter((c) => el.contains(c)).map((c) => rect(c)!),
      backs: el.querySelectorAll('.card-back').length,
      faceDown: el.getAttribute('data-face-down'),
    }));
    const seatChips = qa('[data-testid^="seat-chips-"]')
      .map((el) => {
        const pill = el.querySelector('.chip-pill');
        const values = qa('.chip__value').filter((v) => el.contains(v));
        return {
          seat: Number(el.getAttribute('data-testid')!.replace('seat-chips-', '')),
          amount: Number(el.getAttribute('data-amount')),
          pill: pill?.textContent?.trim() ?? null,
          pillFont: pill ? font(pill) : null,
          chips: el.querySelectorAll('.chip').length,
          minValueFont: values.length ? Math.min(...values.map((v) => font(v))) : 0,
          ariaHidden: el.getAttribute('aria-hidden') === 'true',
          rect: rect(el)!,
        };
      })
      .sort((a, b) => a.seat - b.seat);

    const potEl = q('[data-testid="pot-chips"]');
    const potValues = qa('.chip__value').filter((v) => potEl?.contains(v));
    const potAmountEl = q('[data-testid="pot-amount"]');

    return {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      scroll: {
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        scrollY: window.scrollY,
      },
      table: rect(q('.poker-table'))!,
      felt: rect(q('.felt'))!,
      board: rect(q('.poker-table .board'))!,
      boardCards: qa('.poker-table .board .card').map((c) => rect(c)!),
      heroCards: qa('[data-testid="hero-cards"] .card').map((c) => rect(c)!),
      tableCenter: rect(q('.table-center'))!,
      tableMeta: rect(q('.table-meta'))!,
      potChips: rect(potEl)!,
      potAmount: { text: potAmountEl?.textContent?.trim() ?? '', font: font(potAmountEl) },
      potAmountNumber: Number(potEl?.getAttribute('data-amount') ?? 0),
      potChipsCount: potEl ? potEl.querySelectorAll('.chip').length : 0,
      potDataChips: potEl?.getAttribute('data-chips') ?? null,
      potValueFont: potValues.length ? Math.min(...potValues.map((v) => font(v))) : 0,
      potAriaHidden: potEl?.getAttribute('aria-hidden') === 'true',
      dealer:
        dealerEl && dealerStyle && dealerRect
          ? {
              count: qa('[data-testid="dealer-button"]').length,
              seat: dealerEl.getAttribute('data-dealer'),
              zIndex: Number(dealerStyle.zIndex),
              fontSize: parseFloat(dealerStyle.fontSize),
              pointerEvents: dealerStyle.pointerEvents,
              rect: dealerRect,
              contrast: contrast(dealerStyle.color, dealerStyle.backgroundColor),
            }
          : null,
      pods,
      avatars,
      infos: qa('.seat__info').map((el) => ({
        seat: Number(el.closest('.seat')?.getAttribute('data-seat')),
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      })),
      fonts: {
        name: font(q('.seat__name')),
        stack: font(q('.seat__stack')),
        last: font(q('.seat__last')),
        chipValue: font(q('.chip__value')),
        chipPill: font(q('.chip-pill')),
      },
      npcCards,
      seatChips,
      nav: rect(q('.kicker-app .sidebar'))!,
      dock: rect(q('.action-dock'))!,
      banner: rect(banner),
      buttons: qa('.dock-actions .btn, [data-testid="siguiente-mano"]').map((b) => rect(b)!),
      bannerContrast: {
        title: bannerTitle ? contrast(getComputedStyle(bannerTitle).color, bannerBg) : 0,
        text: bannerText ? contrast(getComputedStyle(bannerText).color, bannerBg) : 0,
      },
      phase: q('.poker-table')?.getAttribute('data-phase') ?? '',
      handNumber: Number(q('.poker-table')?.getAttribute('data-hand-number') ?? '0'),
      foldedNpcs: qa('.seat.is-folded').map((s) => Number(s.getAttribute('data-seat'))),
    };
  });

async function waitHeroOrComplete(page: Page): Promise<'hero' | 'complete'> {
  for (let i = 0; i < 300; i++) {
    if (await page.locator('[data-testid="siguiente-mano"]:visible').count()) return 'complete';
    if (
      await page
        .locator('[data-testid="pasar-igualar"]:not([disabled]):visible, [data-testid="dock-fold"]:not([disabled]):visible')
        .count()
    )
      return 'hero';
    await page.waitForTimeout(35);
  }
  throw new Error('ni turno del héroe ni mano completada tras 10s');
}

async function actPassOrFold(page: Page): Promise<void> {
  const state = await waitHeroOrComplete(page);
  if (state !== 'hero') return;
  if (await page.locator('[data-testid="pasar-igualar"]:not([disabled]):visible').count()) {
    await page.getByTestId('pasar-igualar').click({ timeout: 5000 });
  } else {
    await page.getByTestId('dock-fold').click({ timeout: 5000 });
  }
  await page.waitForTimeout(30);
}

async function finishHandAndNext(page: Page): Promise<boolean> {
  for (let step = 0; step < 60; step++) {
    const state = await waitHeroOrComplete(page);
    if (state === 'complete') break;
    await actPassOrFold(page);
  }
  const next = page.locator('[data-testid="siguiente-mano"]:visible');
  if (!(await next.count())) return false;
  await next.click({ timeout: 5000 });
  await expect(page.locator('.poker-table[data-phase="betting"]')).toBeVisible();
  return true;
}

async function readKickerSession(page: Page): Promise<
  { sessionSeed: number; handNumber: number; dealer: number; stacks: number[]; handId: string } | undefined
> {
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
              resolve(row ? (row.value as { sessionSeed: number; handNumber: number; dealer: number; stacks: number[]; handId: string }) : undefined);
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

function assertChipsClear(g: Geometry, label: string): void {
  const targets: Array<{ name: string; rect: Rect | null }> = [
    { name: 'pot-chips', rect: g.potChips },
    ...g.seatChips.map((s) => ({ name: `seat-chips-${s.seat}`, rect: s.rect })),
    { name: 'board', rect: g.board },
    { name: 'table-meta', rect: g.tableMeta },
    ...g.pods.map((p) => ({ name: `pod-${p.pos}`, rect: p.rect })),
    ...g.npcCards.map((c) => ({ name: `npc-cards-${c.seat}`, rect: c.rect })),
    { name: 'felt-dealer', rect: g.dealer?.rect ?? null },
  ];
  for (const chip of g.seatChips) {
    for (const other of targets) {
      if (other.name === `seat-chips-${chip.seat}`) continue;
      expect(overlap(chip.rect, other.rect), `0 px² de solape ${other.name} × seat-chips-${chip.seat}: ${label}`).toBe(0);
      const d = distance(chip.rect, other.rect);
      expect(
        d,
        `>=12px de holgura ${other.name} × seat-chips-${chip.seat}: ${label} | ${JSON.stringify({ chip: chip.rect, other: other.rect })}`,
      ).toBeGreaterThanOrEqual(12);
    }
  }
}

function assertDealerClear(g: Geometry, isMobile: boolean, label: string): void {
  const d = g.dealer;
  expect(d, `botón D presente: ${label}`).not.toBeNull();
  expect(d!.count, `botón D único: ${label}`).toBe(1);
  expect(d!.zIndex, `z-index del D: ${label}`).toBeGreaterThanOrEqual(7);
  expect(d!.fontSize, `tipografía «D»: ${label}`).toBeCloseTo(12, 1);
  expect(d!.pointerEvents, `D no intercepta puntero: ${label}`).toBe('none');
  expect(d!.rect.width, `diámetro del D: ${label}`).toBeGreaterThanOrEqual(isMobile ? 18 : 22);
  expect(d!.contrast, `contraste AA de la D: ${label}`).toBeGreaterThanOrEqual(4.5);
  expect(inside(d!.rect, g.table), `D dentro de .poker-table: ${label}`).toBe(true);
  expect(
    d!.rect.left >= 0 && d!.rect.top >= 0 && d!.rect.right <= g.viewport.w && d!.rect.bottom <= g.viewport.h,
    `D dentro del viewport: ${label}`,
  ).toBe(true);
  const targets: Array<{ name: string; rect: Rect | null }> = [
    ...g.pods.map((p) => ({ name: `pod-${p.pos}`, rect: p.rect })),
    ...g.avatars.map((a) => ({ name: `avatar-${a.seat}`, rect: a.rect })),
    ...g.npcCards.map((c) => ({ name: `npc-cards-${c.seat}`, rect: c.rect })),
    ...g.seatChips.map((s) => ({ name: `seat-chips-${s.seat}`, rect: s.rect })),
    { name: 'pot-chips', rect: g.potChips },
    { name: 'board', rect: g.board },
    { name: 'table-meta', rect: g.tableMeta },
    { name: 'nav', rect: g.nav },
    { name: 'hero-cards', rect: g.heroCards[0] ?? null },
  ];
  for (const t of targets) {
    expect(overlap(d!.rect, t.rect), `0 px² de solape D × ${t.name}: ${label}`).toBe(0);
  }
  const btnSeat = Number(d!.seat);
  const btnChips = g.seatChips.find((s) => s.seat === btnSeat);
  expect(btnChips, `apuesta del asiento dealer ${btnSeat}: ${label}`).toBeTruthy();
  if (btnChips!.amount > 0) {
    expect(centerDistance(d!.rect, btnChips!.rect), `D a <=80px de su apuesta (asiento ${btnSeat}): ${label}`).toBeLessThanOrEqual(80);
    expect(distance(d!.rect, btnChips!.rect), `>=12px de holgura D × apuesta del dealer: ${label}`).toBeGreaterThanOrEqual(12);
  }
}

function assertChipsContract(g: Geometry, isMobile: boolean, label: string): void {
  const caps = isMobile ? MOBILE_CAPS : DESKTOP_CAPS;
  for (const s of g.seatChips) {
    expect(s.amount, `data-amount numérico del asiento ${s.seat}: ${label}`).toBeGreaterThanOrEqual(0);
    expect(s.chips, `data-chips del asiento ${s.seat}: ${label}`).toBe(Math.min(caps.seat, decompose(s.amount).length));
    expect(s.ariaHidden, `pila aria-hidden del asiento ${s.seat}: ${label}`).toBe(true);
    if (s.chips > 0) {
      expect(s.minValueFont, `denominación >=9px del asiento ${s.seat}: ${label}`).toBeGreaterThanOrEqual(9);
    }
    if (s.amount > 0) {
      expect(s.pill, `pastilla visible con monto del asiento ${s.seat}: ${label}`).toBe(fmt(s.amount));
      expect(s.pillFont!, `pastilla >=12px del asiento ${s.seat}: ${label}`).toBeGreaterThanOrEqual(12);
    }
  }
  expect(Number(g.potDataChips), `data-chips del bote: ${label}`).toBe(Math.min(caps.pot, decompose(g.potAmountNumber).length));
  expect(g.potChipsCount, `discos del bote: ${label}`).toBe(Math.min(caps.pot, decompose(g.potAmountNumber).length));
  expect(g.potAmount.text, `rótulo Bote {fmt(pot)}: ${label}`).toBe(`Bote ${fmt(g.potAmountNumber)}`);
  expect(g.potAmount.font, `pot-amount >=13px: ${label}`).toBeGreaterThanOrEqual(13);
  expect(g.potValueFont, `denominación del bote >=9px: ${label}`).toBeGreaterThanOrEqual(9);
  expect(g.potAriaHidden, `pila del bote aria-hidden: ${label}`).toBe(true);
}

test('R7-C1: rivales legibles y tamaño coherente en escritorio y móvil', async ({ page }) => {
  for (const vp of ALL) {
    await page.setViewportSize(vp);
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);
    const g = await readGeometry(page);
    const isMobile = vp.width <= 720;
    const label = `${vp.width}×${vp.height}`;

    for (const a of g.avatars.filter((x) => x.pos !== 'seat--hero')) {
      expect(a.rect.width, `avatar NPC >=${isMobile ? 40 : 44}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 40 : 44);
      expect(a.rect.height, `avatar NPC >=${isMobile ? 40 : 44}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 40 : 44);
    }
    for (const c of g.npcCards) {
      expect(c.cards.length, `2 cartas NPC en asiento ${c.seat}: ${label}`).toBe(2);
      for (const card of c.cards) {
        expect(card.width, `ancho .card--npc >=${isMobile ? 26 : 40}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 26 : 40);
        expect(card.height, `alto .card--npc >=${isMobile ? 38 : 56}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 38 : 56);
      }
    }
    expect(g.fonts.name, `seat__name >=12px: ${label}`).toBeGreaterThanOrEqual(12);
    expect(g.fonts.stack, `seat__stack >=12px: ${label}`).toBeGreaterThanOrEqual(12);
    expect(g.fonts.last, `seat__last >=12px: ${label}`).toBeGreaterThanOrEqual(12);
    expect(g.heroCards.length, `cartas del héroe: ${label}`).toBe(2);
    for (const c of g.heroCards) {
      expect(c.width, `carta héroe >=${isMobile ? 56 : 96}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 56 : 96);
      if (!isMobile) expect(c.height, 'alto carta héroe >=134px').toBeGreaterThanOrEqual(134);
    }
    expect(g.boardCards.length, `5 cartas de board: ${label}`).toBe(5);
    for (const c of g.boardCards) {
      expect(c.width, `carta board >=${isMobile ? 48 : 78}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 48 : 78);
      if (!isMobile) expect(c.height, 'alto carta board >=111px').toBeGreaterThanOrEqual(111);
    }
    if (isMobile) {
      for (const info of g.infos) {
        expect(info.scrollWidth, `sin truncado en .seat__info asiento ${info.seat}: ${label}`).toBeLessThanOrEqual(info.clientWidth);
      }
    }
  }
});

test('R7-C2: 4 pods sobre el perímetro elíptico con eje centrado y 0 solapes', async ({ page }) => {
  for (const vp of DESKTOP) {
    await page.setViewportSize(vp);
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);
    const g = await readGeometry(page);
    const label = `${vp.width}×${vp.height}`;
    const C = { x: (g.felt.left + g.felt.right) / 2, y: (g.felt.top + g.felt.bottom) / 2 };
    const a = g.felt.width / 2;
    const b = g.felt.height / 2;
    const P = { N: C.y - b, W: C.x - a, E: C.x + a };

    const npc = g.pods.filter((p) => p.pos !== 'hero');
    expect(npc.map((p) => p.pos).sort(), `3 pods NPC en ${label}`).toEqual(['left', 'right', 'top']);
    const signed = npc.map((p) => {
      const r = p.rect;
      return p.pos === 'top' ? P.N - r.top : p.pos === 'left' ? P.W - r.left : r.right - P.E;
    });
    for (let i = 0; i < npc.length; i++) {
      expect(signed[i], `g_${npc[i].pos} ∈ [-4,+8]: ${label}`).toBeGreaterThanOrEqual(-4);
      expect(signed[i], `g_${npc[i].pos} ∈ [-4,+8]: ${label}`).toBeLessThanOrEqual(8);
    }
    expect(Math.max(...signed) - Math.min(...signed), `dispersión de g_s <=8px: ${label}`).toBeLessThanOrEqual(8);
    const left = npc.find((p) => p.pos === 'left')!;
    const right = npc.find((p) => p.pos === 'right')!;
    const top = npc.find((p) => p.pos === 'top')!;
    expect(Math.abs(left.rect.cy - C.y), `centro vertical W a ±6px de C.y: ${label}`).toBeLessThanOrEqual(6);
    expect(Math.abs(right.rect.cy - C.y), `centro vertical E a ±6px de C.y: ${label}`).toBeLessThanOrEqual(6);
    expect(Math.abs(top.rect.cx - C.x), `centro horizontal N a ±6px de C.x: ${label}`).toBeLessThanOrEqual(6);

    for (let i = 0; i < g.pods.length; i++) {
      for (let j = i + 1; j < g.pods.length; j++) {
        expect(overlap(g.pods[i].rect, g.pods[j].rect), `pods ${g.pods[i].pos}×${g.pods[j].pos}: ${label}`).toBe(0);
      }
      for (const other of [
        { name: 'table-center', rect: g.tableCenter },
        { name: 'board', rect: g.board },
        { name: 'pot-chips', rect: g.potChips },
        { name: 'felt-dealer', rect: g.dealer?.rect ?? null },
      ]) {
        expect(overlap(g.pods[i].rect, other.rect), `pod-${g.pods[i].pos} × ${other.name}: ${label}`).toBe(0);
      }
      expect(inside(g.pods[i].rect, g.table), `pod-${g.pods[i].pos} dentro de .poker-table: ${label}`).toBe(true);
      expect(
        g.pods[i].rect.left >= 0 &&
          g.pods[i].rect.top >= 0 &&
          g.pods[i].rect.right <= g.viewport.w &&
          g.pods[i].rect.bottom <= g.viewport.h,
        `pod-${g.pods[i].pos} dentro del viewport: ${label}`,
      ).toBe(true);
    }
  }
});

test.describe('R7-C3: apuestas separadas del bote en 6 viewports × 8 manos', () => {
  test.setTimeout(360_000);

  for (const group of [
    { name: 'escritorio', viewports: DESKTOP },
    { name: 'móvil', viewports: MOBILE },
  ]) {
    test(`${group.name}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const vp of group.viewports) {
        await page.setViewportSize(vp);
        await page.goto('/');
        await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
        const isMobile = vp.width <= 720;
        let samples = 0;
        for (let hand = 0; hand < 8; hand++) {
          const inspect = async (when: string) => {
            const g = await readGeometry(page);
            const label = `${vp.width}×${vp.height} mano ${hand + 1} ${when}`;
            assertChipsClear(g, label);
            assertChipsContract(g, isMobile, label);
            samples++;
          };
          await inspect('inicio');
          for (let step = 0; step < 40; step++) {
            const state = await waitHeroOrComplete(page);
            if (state !== 'hero') break;
            await actPassOrFold(page);
            await inspect(`post-acción ${step}`);
          }
          const next = page.locator('[data-testid="siguiente-mano"]:visible');
          if (await next.count()) await inspect('cierre');
          expect(await finishHandAndNext(page), `avance de mano ${hand + 1}: ${vp.width}×${vp.height}`).toBe(true);
        }
        expect(samples, `muestras verificadas en ${vp.width}×${vp.height}`).toBeGreaterThanOrEqual(8);
      }
    });
  }
});

test.describe('R7-C4: botón D en el sector BTN, sin solape y a <=80px de su apuesta', () => {
  test.setTimeout(300_000);

  test('4 rotaciones en móvil 390×844', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    const seen = new Set<number>();
    for (let hand = 0; hand < 8; hand++) {
      await waitHeroOrComplete(page);
      assertDealerClear(await readGeometry(page), true, `390×844 mano ${hand + 1} inicio`);
      const state = await waitHeroOrComplete(page);
      if (state === 'hero') {
        await actPassOrFold(page);
        assertDealerClear(await readGeometry(page), true, `390×844 mano ${hand + 1} post-acción`);
      }
      seen.add(Number((await readGeometry(page)).dealer!.seat));
      expect(await finishHandAndNext(page), `avance de mano ${hand + 1}`).toBe(true);
    }
    expect(seen.size, '4 posiciones de dealer observadas').toBeGreaterThanOrEqual(4);
  });

  test('4 rotaciones en escritorio 1280×800 y 4 viewports', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    const seen = new Set<number>();
    for (let hand = 0; hand < 4; hand++) {
      await waitHeroOrComplete(page);
      assertDealerClear(await readGeometry(page), false, `1280×800 mano ${hand + 1}`);
      seen.add(Number((await readGeometry(page)).dealer!.seat));
      expect(await finishHandAndNext(page), `avance de mano ${hand + 1}`).toBe(true);
    }
    expect(seen.size, '4 posiciones de dealer observadas en escritorio').toBeGreaterThanOrEqual(4);
    for (const vp of DESKTOP) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(60);
      assertDealerClear(await readGeometry(page), false, `${vp.width}×${vp.height}`);
    }
  });
});

test('R7-C5: regresión R6 — pantalla única, contraste AA, móvil post-acción y 0 requests externos', async ({
  page,
}) => {
  const external: string[] = [];
  page.on('request', (r) => {
    const url = r.url();
    if (!/^(http:\/\/127\.0\.0\.1:4173|data:|blob:)/.test(url)) external.push(url);
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await waitHeroOrComplete(page);
  expect(await page.locator('[data-testid="feedback-banner"][data-verdict]').count(), '0 spoiler previo').toBe(0);

  const g = await readGeometry(page);
  expect(g.scroll.scrollY).toBe(0);
  expect(g.scroll.scrollHeight).toBeLessThanOrEqual(g.viewport.h + 4);
  expect(g.banner!.bottom).toBeLessThanOrEqual(800);
  expect(g.buttons.length, '3 botones del dock').toBe(3);
  for (const btn of g.buttons) {
    expect(btn.top).toBeGreaterThanOrEqual(0);
    expect(btn.bottom).toBeLessThanOrEqual(800);
  }
  expect(g.nav.width).toBe(184);
  const ratio = g.felt.width / g.felt.height;
  expect(ratio).toBeGreaterThanOrEqual(1.45);
  expect(ratio).toBeLessThanOrEqual(2.1);

  await actPassOrFold(page);
  await expect(page.locator('[data-testid="feedback-banner"][data-verdict]')).toBeVisible();
  const after = await readGeometry(page);
  expect(after.bannerContrast.title, 'contraste AA del título del banner').toBeGreaterThanOrEqual(4.5);
  expect(after.bannerContrast.text, 'contraste AA del texto del banner').toBeGreaterThanOrEqual(4.5);
  const session = await readKickerSession(page);
  expect(session, 'persistencia v2 con semilla de sesión').toBeTruthy();
  expect(session!.sessionSeed).toBeGreaterThan(0);

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
  await waitHeroOrComplete(page);
  expect((await readGeometry(page)).scroll.scrollHeight, '1366×768 sin scroll vertical').toBeLessThanOrEqual(768);

  await page.setViewportSize({ width: 1080, height: 720 });
  await page.waitForTimeout(60);
  const low = await readGeometry(page);
  expect(low.scroll.scrollHeight, '1080×720 scroll vertical declarado').toBeGreaterThan(low.viewport.h);
  expect(low.scroll.scrollWidth).toBeLessThanOrEqual(low.scroll.clientWidth);
  for (const btn of low.buttons) {
    expect(btn.height).toBeGreaterThanOrEqual(44);
    expect(btn.width).toBeGreaterThanOrEqual(44);
  }

  for (const vp of MOBILE) {
    await page.setViewportSize(vp);
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);
    await actPassOrFold(page);
    await expect(page.locator('[data-testid="feedback-banner"][data-verdict]')).toBeVisible();
    await page.evaluate(
      ({ title, text }) => {
        const banner = document.querySelector('[data-testid="feedback-banner"]');
        const t = banner?.querySelector('.feedback-banner__title');
        const x = banner?.querySelector('.feedback-banner__text');
        if (t) t.textContent = title;
        if (x) x.textContent = text;
        window.scrollTo(0, 0);
      },
      { title: LONGEST_TITLE, text: LONGEST_FEEDBACK },
    );
    const m = await readGeometry(page);
    const label = `${vp.width}×${vp.height} post-acción`;
    expect(m.scroll.scrollWidth, `sin desborde horizontal: ${label}`).toBeLessThanOrEqual(m.scroll.clientWidth);
    expect(m.dock.bottom, `holgura dock/nav >=8px: ${label}`).toBeLessThanOrEqual(m.nav.top - 8);
    for (const btn of m.buttons) {
      expect(btn.bottom, `holgura botones/nav >=8px: ${label}`).toBeLessThanOrEqual(m.nav.top - 8);
    }
    for (const area of [m.dock, m.banner!, ...m.buttons, ...m.pods.map((p) => p.rect), m.board]) {
      expect(overlap(area, m.nav), `0 intersección con nav: ${label}`).toBe(0);
    }
  }
  expect(external, '0 requests externos en runtime').toEqual([]);
});

test('R7-C5 / R6-C4: 6 reversos en mano, 0 al retirarse y 2 destapadas iguales al oráculo', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('pantalla-jugar')).toBeVisible();

  const opening = await readGeometry(page);
  expect(opening.phase).toBe('betting');
  expect(opening.npcCards.length).toBe(3);
  expect(opening.npcCards.reduce((acc, c) => acc + c.backs, 0), '6 reversos en mano').toBe(6);

  let sawFolded = false;
  let sawShowdown = false;
  for (let hand = 0; hand < 24 && !(sawFolded && sawShowdown); hand++) {
    for (let step = 0; step < 40; step++) {
      const snap = await readGeometry(page);
      if (snap.phase === 'complete') {
        if (!sawShowdown && snap.npcCards.some((c) => c.faceDown === 'false')) {
          const session = await readKickerSession(page);
          expect(session).toBeTruthy();
          const game = makeHand({
            id: session!.handId,
            handNo: session!.handNumber,
            dealer: session!.dealer,
            stacks: session!.stacks,
            seed: handSeedFor(session!.sessionSeed, session!.handNumber),
          });
          expect(snap.handNumber).toBe(session!.handNumber);
          for (const c of snap.npcCards.filter((x) => x.faceDown === 'false')) {
            expect(c.cards.length, `asiento ${c.seat} destapado con 2 cartas`).toBe(2);
            expect(c.backs, `asiento ${c.seat} sin reversos en destape`).toBe(0);
            const labels = await page
              .locator(`[data-testid="npc-cards-${c.seat}"] .card`)
              .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''));
            for (const l of labels) expect(l).toMatch(CARD_LABEL);
            const expected = game.players[c.seat].hole.map((card) => `${rankText(card.r)} de ${SUIT_NAME[card.s]}`);
            expect([...labels].sort()).toEqual([...expected].sort());
          }
          sawShowdown = true;
        }
        break;
      }
      if (snap.foldedNpcs.length > 0 && !sawFolded) {
        for (const seat of snap.foldedNpcs) {
          expect(snap.npcCards.find((c) => c.seat === seat), `retirado ${seat} sin cartas en el DOM`).toBeUndefined();
        }
        for (const c of snap.npcCards) {
          expect(c.cards.length, `en mano ${c.seat} con 2 cartas`).toBe(2);
          expect(c.backs, `en mano ${c.seat} con 2 reversos`).toBe(2);
        }
        sawFolded = true;
      }
      await actPassOrFold(page);
    }
    const next = page.locator('[data-testid="siguiente-mano"]:visible');
    if (await next.count()) {
      await next.click({ timeout: 5000 });
      await page.waitForTimeout(40);
    }
  }
  expect(sawFolded, 'se observó un rival retirado').toBe(true);
  expect(sawShowdown, 'se observó un destape con 2 cartas destapadas').toBe(true);
});
