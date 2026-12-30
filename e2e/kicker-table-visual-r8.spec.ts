// R8-1 (ani-frontend) — Criterios visuales y de sesión de la mesa real R8:
// R8-C1) paleta violeta medible por muestreo de píxeles, riel >=14px con borde luminoso, ratio
//        1,90–2,10 y contraste AA >=4,5 en textos sobre fieltro/pods/fichas/temporizador.
// R8-C2) 4 asientos sobre el perímetro elíptico en θ = {hero 90°, left 165°, top −90°, right 15°}
//        con árbitro g_s ∈ [-4,+8] px, dispersión <=8px, 0 solapes y todo dentro de mesa/viewport.
// R8-C3) pod vertical con avatar circular parejo, nameplate debajo, legibilidad sin truncado,
//        tamaños de cartas (reversos, reveladas, héroe, board) y 5 slots fantasma invisibles.
// R8-C4) pilas verticales de fichas sin bandeja, bote `Bote {fmt(pot)}`, monto apostado visible
//        `.seat__bet` por asiento (fuera de aria-hidden), o=0 / d>=12px / maxInfoTrunc=0 en
//        7 viewports × 5 semillas con instrumento validado.
// R8-C5) botón D único espejo de la referencia, <=80px de su pila, 0 solapes en 4 rotaciones.
// R8-C6) 0 información de plataforma externa y depuración de metadatos propios.
// R8-C7) regresión R6/R7: pantalla única, móvil post-acción, oráculo de reversos, offline y
//        assets congelados (public/cards y src/game sin cambios frente a a26d28b).
// R8-C10) peritaje del coach: `src/game/*` sin cambios y descargos presentes.
// R8-C11) cartas de rival reveladas más grandes, monto atribuible con --seat-color y avatares NPC.
// R8-C12) temporizador del héroe (12 s, pausa, interruptor persistido, auto pasar/retirarse) y
//         ritmo NPC de 1000 ms (30 ms con prefers-reduced-motion).
// R8-C14) gobernanza: rutas congeladas sin cambios, 0 !important y 0 Math.random nuevos.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { COACH_ASSUMPTION_TEXT, COACH_DISCLAIMERS } from '../src/game/coach';
import { rankText } from '../src/game/deck';
import { handSeedFor } from '../src/game/seeds';
import { makeHand } from '../src/game/session';
import type { Suit } from '../src/game/types';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const BASE_COMMIT = 'a26d28b';
const DESKTOP = [
  { width: 1280, height: 800 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 1080, height: 720 },
];
const MOBILE = [
  { width: 390, height: 844 },
  { width: 360, height: 800 },
];
const ALL = [...DESKTOP, ...MOBILE];
const SEEDS = [8, 11, 12, 21, 1515879102];
const ANGLES: Record<string, number> = { hero: 90, left: 165, top: -90, right: 15 };
const CARD_LABEL = /^(2|3|4|5|6|7|8|9|T|J|Q|K|A) de (picas|corazones|diamantes|tréboles)$/;
const SUIT_NAME: Record<Suit, string> = { s: 'picas', h: 'corazones', d: 'diamantes', c: 'tréboles' };
const FELT_HI = [137, 52, 153]; // #893499, tope luminoso del fieltro declarado en tokens locales

interface Rect {
  left: number; top: number; right: number; bottom: number;
  width: number; height: number; cx: number; cy: number;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const fmt = (n: number): string => String(Math.round(Math.abs(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const round = (n: number): number => Math.round(n * 100) / 100;

function overlap(a: Rect | null, b: Rect | null): number {
  if (!a || !b) return 0;
  return r2(
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
      Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)),
  );
}
function distance(a: Rect | null, b: Rect | null): number {
  if (!a || !b) return 0;
  const dx = Math.max(0, Math.max(a.left - b.right, b.left - a.right));
  const dy = Math.max(0, Math.max(a.top - b.bottom, b.top - a.bottom));
  return r2(Math.hypot(dx, dy));
}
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
function parseRgb(css: string): [number, number, number, number] {
  const nums = (css.match(/[\d.]+/g) ?? ['0', '0', '0', '1']).map(Number);
  return [nums[0], nums[1], nums[2], nums.length > 3 ? nums[3] : 1];
}
function luminance([r, g, b]: [number, number, number]): number {
  const f = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(fg: string, bg: string): number {
  const a = luminance(parseRgb(fg).slice(0, 3) as [number, number, number]);
  const b = luminance(parseRgb(bg).slice(0, 3) as [number, number, number]);
  return round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
}
interface R8Geometry {
  viewport: { w: number; h: number };
  scroll: { scrollHeight: number; scrollWidth: number; clientWidth: number; scrollY: number };
  table: Rect;
  felt: Rect;
  feltStyle: { border: string; borderColor: string; shadow: string; ratio: number };
  board: Rect;
  boardCards: Array<{ rect: Rect; cls: string }>;
  ghosts: Array<{ border: string; bg: string; shadow: string }>;
  tableCenter: Rect;
  tableMeta: Rect;
  potChips: Rect;
  potChipsStyle: { dir: string; bg: string; border: string };
  potAmount: { text: string; font: number };
  potAmountNumber: number;
  potDataChips: string | null;
  potChipsCount: number;
  potAriaHidden: boolean;
  potValueFont: number;
  heroCards: Rect;
  heroCardEls: Rect[];
  dealer: { count: number; seat: string | null; z: number; font: number; pointer: string; rect: Rect; contrast: number } | null;
  pods: Array<{ pos: 'hero' | 'left' | 'top' | 'right'; seat: number; rect: Rect; g: number }>;
  avatars: Array<{ seat: number; pos: string; rect: Rect }>;
  infos: Array<{ seat: number; rect: Rect; scrollWidth: number; clientWidth: number; last: string }>;
  seatChips: Array<{ seat: number; amount: number; chips: number; pill: string | null; pillFont: number | null; ariaHidden: boolean; rect: Rect; dir: string; bg: string; minValueFont: number }>;
  bets: Array<{ seat: number; rect: Rect; text: string; color: string; bg: string; font: number }>;
  npcCards: Array<{ seat: number; rect: Rect; faceDown: string | null; backs: number; cards: Array<{ rect: Rect; cls: string; w: number; h: number }> }>;
  fonts: { name: number; stack: number; last: number; chipValue: number; chipPill: number; bet: number };
  colors: Record<string, { color: string; bg: string }>;
  timer: { text: string; role: string | null; live: string | null; font: number; rect: Rect; color: string; bg: string } | null;
  nav: Rect;
  dock: Rect;
  banner: Rect | null;
  buttons: Rect[];
  phase: string;
  handNumber: number;
  foldedNpcSeats: number[];
  seatLabels: Array<{ seat: number; label: string; npc: boolean }>;
  playBarModeCount: number;
  seatNpcCount: number;
  streetChipStyle: { bg: string; border: string };
  visibleText: string;
  appText: string;
}

const readR8 = (page: Page): Promise<R8Geometry> =>
  page.evaluate(() => {
    const round = (n: number) => Math.round(n * 100) / 100;
    const rect = (el: Element | null): Rect | null => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { left: round(b.left), top: round(b.top), right: round(b.right), bottom: round(b.bottom), width: round(b.width), height: round(b.height), cx: round((b.left + b.right) / 2), cy: round((b.top + b.bottom) / 2) };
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
    const felt = rect(q('.felt'))!;
    const C = { x: (felt.left + felt.right) / 2, y: (felt.top + felt.bottom) / 2 };
    const a = felt.width / 2;
    const b = felt.height / 2;
    const angles: Record<string, number> = { hero: 90, left: 165, top: -90, right: 15 };
    const pods = qa('.seat__pod').map((el) => {
      const seat = el.closest('.seat');
      const cls = seat?.className ?? '';
      const pos = (cls.includes('seat--hero') ? 'hero' : cls.includes('seat--left') ? 'left' : cls.includes('seat--top') ? 'top' : 'right') as 'hero' | 'left' | 'top' | 'right';
      const r = rect(el)!;
      const th = (angles[pos] * Math.PI) / 180;
      const P = { x: C.x + a * Math.cos(th), y: C.y + b * Math.sin(th) };
      const dx = Math.cos(th);
      const dy = Math.sin(th);
      const sx = dx >= 0 ? r.right : r.left;
      const sy = dy >= 0 ? r.bottom : r.top;
      return { pos, seat: Number(seat?.getAttribute('data-seat')), rect: r, g: round((sx - P.x) * dx + (sy - P.y) * dy) };
    });
    const seatChips = qa('[data-testid^="seat-chips-"]').map((el) => {
      const st = getComputedStyle(el);
      const pill = el.querySelector('.chip-pill');
      const values = qa('.chip__value').filter((v) => el.contains(v));
      return {
        seat: Number(el.getAttribute('data-testid')!.replace('seat-chips-', '')),
        amount: Number(el.getAttribute('data-amount')),
        chips: el.querySelectorAll('.chip').length,
        pill: pill?.textContent?.trim() ?? null,
        pillFont: pill ? font(pill) : null,
        ariaHidden: el.getAttribute('aria-hidden') === 'true',
        rect: rect(el)!,
        dir: st.flexDirection,
        bg: st.backgroundColor,
        minValueFont: values.length ? Math.min(...values.map((v) => font(v))) : 0,
      };
    });
    const potEl = q('[data-testid="pot-chips"]');
    const potSt = potEl ? getComputedStyle(potEl) : null;
    const potValues = qa('.chip__value').filter((v) => potEl?.contains(v));
    const potAmountEl = q('[data-testid="pot-amount"]');
    const dealerEl = q('[data-testid="dealer-button"]');
    const dealerStyle = dealerEl ? getComputedStyle(dealerEl) : null;
    const dealerRect = rect(dealerEl);
    const banner = q('[data-testid="feedback-banner"]');
    const infoEl = q('.seat__info');
    const betEl = q('.seat__bet');
    const timerEl = q('[data-testid="hero-timer"]');
    const potChipEl = q('.pot-chip');
    const streetEl = q('.street-chip');
    const infoBg = infoEl ? getComputedStyle(infoEl).backgroundColor : 'rgb(0,0,0)';
    return {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      scroll: { scrollHeight: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, scrollY: window.scrollY },
      table: rect(q('.poker-table'))!,
      felt,
      feltStyle: (() => {
        const st = getComputedStyle(q('.felt')!);
        return { border: st.borderTopWidth, borderColor: st.borderTopColor, shadow: st.boxShadow, ratio: round(felt.width / felt.height) };
      })(),
      board: rect(q('.poker-table .board'))!,
      boardCards: qa('.poker-table .board .card').map((c) => ({ rect: rect(c)!, cls: c.className })),
      ghosts: qa('.card--ghost').map((c) => {
        const st = getComputedStyle(c);
        return { border: st.borderTopWidth, bg: st.backgroundColor, shadow: st.boxShadow };
      }),
      tableCenter: rect(q('.table-center'))!,
      tableMeta: rect(q('.table-meta'))!,
      potChips: rect(potEl)!,
      potChipsStyle: { dir: potSt?.flexDirection ?? '', bg: potSt?.backgroundColor ?? '', border: potSt?.borderTopWidth ?? '' },
      potAmount: { text: potAmountEl?.textContent?.trim() ?? '', font: font(potAmountEl) },
      potAmountNumber: Number(potEl?.getAttribute('data-amount') ?? 0),
      potDataChips: potEl?.getAttribute('data-chips') ?? null,
      potChipsCount: potEl ? potEl.querySelectorAll('.chip').length : 0,
      potAriaHidden: potEl?.getAttribute('aria-hidden') === 'true',
      potValueFont: potValues.length ? Math.min(...potValues.map((v) => font(v))) : 0,
      heroCards: rect(q('[data-testid="hero-cards"]'))!,
      heroCardEls: qa('[data-testid="hero-cards"] .card').map((c) => rect(c)!),
      dealer:
        dealerEl && dealerStyle && dealerRect
          ? {
              count: qa('[data-testid="dealer-button"]').length,
              seat: dealerEl.getAttribute('data-dealer'),
              z: Number(dealerStyle.zIndex),
              font: parseFloat(dealerStyle.fontSize),
              pointer: dealerStyle.pointerEvents,
              rect: dealerRect,
              contrast: contrast(dealerStyle.color, dealerStyle.backgroundColor),
            }
          : null,
      pods,
      avatars: qa('.seat__avatar').map((el) => {
        const seat = el.closest('.seat');
        const cls = seat?.className ?? '';
        return { seat: Number(seat?.getAttribute('data-seat')), pos: cls.match(/seat--\w+/)?.[0] ?? '', rect: rect(el)! };
      }),
      infos: qa('.seat__info').map((el) => ({
        seat: Number(el.closest('.seat')?.getAttribute('data-seat')),
        rect: rect(el)!,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        last: el.querySelector('.seat__last')?.textContent?.trim() ?? '',
      })),
      seatChips: seatChips.sort((x, y) => x.seat - y.seat),
      bets: qa('.seat__bet').map((el) => {
        const st = getComputedStyle(el);
        return { seat: Number(el.closest('.seat')?.getAttribute('data-seat')), rect: rect(el)!, text: el.textContent?.trim() ?? '', color: st.color, bg: st.backgroundColor, font: parseFloat(st.fontSize) };
      }),
      npcCards: qa('[data-testid^="npc-cards-"]').map((el) => ({
        seat: Number(el.getAttribute('data-testid')!.replace('npc-cards-', '')),
        rect: rect(el)!,
        faceDown: el.getAttribute('data-face-down'),
        backs: el.querySelectorAll('.card-back').length,
        cards: Array.from(el.querySelectorAll('.card')).map((c) => {
          const st = getComputedStyle(c);
          return { rect: rect(c)!, cls: c.className, w: parseFloat(st.width), h: parseFloat(st.height) };
        }),
      })),
      fonts: { name: font(q('.seat__name')), stack: font(q('.seat__stack')), last: font(q('.seat__last')), chipValue: font(q('.chip__value')), chipPill: font(q('.chip-pill')), bet: font(q('.seat__bet')) },
      colors: {
        name: { color: q('.seat__name') ? getComputedStyle(q('.seat__name')!).color : '', bg: infoBg },
        stack: { color: q('.seat__stack') ? getComputedStyle(q('.seat__stack')!).color : '', bg: infoBg },
        last: { color: q('.seat__last') ? getComputedStyle(q('.seat__last')!).color : '', bg: infoBg },
        badge: { color: q('.pos-badge') ? getComputedStyle(q('.pos-badge')!).color : '', bg: infoBg },
        bet: betEl ? { color: getComputedStyle(betEl).color, bg: getComputedStyle(betEl).backgroundColor } : { color: '', bg: '' },
        pot: potChipEl ? { color: getComputedStyle(potChipEl).color, bg: getComputedStyle(potChipEl).backgroundColor } : { color: '', bg: '' },
        street: streetEl ? { color: getComputedStyle(streetEl).color, bg: 'rgb(0,0,0)' } : { color: '', bg: '' },
      },
      timer: timerEl
        ? {
            text: timerEl.textContent?.trim() ?? '',
            role: timerEl.getAttribute('role'),
            live: timerEl.getAttribute('aria-live'),
            font: font(timerEl.querySelector('.hero-timer__num') ?? timerEl),
            rect: rect(timerEl)!,
            color: getComputedStyle(timerEl.querySelector('.hero-timer__num') ?? timerEl).color,
            bg: getComputedStyle(timerEl).backgroundColor,
          }
        : null,
      nav: rect(q('.kicker-app .sidebar'))!,
      dock: rect(q('.action-dock'))!,
      banner: rect(banner),
      buttons: qa('.dock-actions .btn, [data-testid="siguiente-mano"]').map((b) => rect(b)!),
      phase: q('.poker-table')?.getAttribute('data-phase') ?? '',
      handNumber: Number(q('.poker-table')?.getAttribute('data-hand-number') ?? '0'),
      foldedNpcSeats: qa('.seat.is-folded').map((s) => Number(s.getAttribute('data-seat'))).filter((n) => n !== 0),
      seatLabels: qa('.seat').map((s) => ({
        seat: Number(s.getAttribute('data-seat')),
        label: s.getAttribute('aria-label') ?? '',
        npc: s.className.includes('seat--hero') ? false : true,
      })),
      playBarModeCount: qa('.play-bar__mode').length,
      seatNpcCount: qa('.seat__npc').length,
      streetChipStyle: streetEl ? { bg: getComputedStyle(streetEl).backgroundColor, border: getComputedStyle(streetEl).borderTopWidth } : { bg: '', border: '' },
      visibleText: (q('.kicker-app') as HTMLElement | null)?.innerText ?? '',
      appText: document.body.innerText,
    };
  });

async function waitHeroOrComplete(page: Page): Promise<'hero' | 'complete'> {
  for (let i = 0; i < 400; i++) {
    if (await page.locator('[data-testid="siguiente-mano"]:visible').count()) return 'complete';
    if (
      await page
        .locator('[data-testid="pasar-igualar"]:not([disabled]):visible, [data-testid="dock-fold"]:not([disabled]):visible')
        .count()
    )
      return 'hero';
    await page.waitForTimeout(30);
  }
  throw new Error('ni turno del héroe ni mano completada tras 12s');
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
async function readMeta(page: Page, key: string): Promise<unknown> {
  return page.evaluate(
    (k) =>
      new Promise((resolve) => {
        const req = indexedDB.open('poker_trainer_db');
        req.onerror = () => resolve(undefined);
        req.onsuccess = () => {
          const db = req.result;
          try {
            const tx = db.transaction('kv_meta', 'readonly');
            const r = tx.objectStore('kv_meta').get(k);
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
    key,
  );
}

function git(args: string[]): string {
  return execFileSync('git', args, { cwd: REPO, encoding: 'utf8' }).trim();
}

/** Árbitro elíptico R8-C2: g_s en la dirección radial θ, medido en la esquina de apoyo del pod. */
function ellipseG(pod: Rect, felt: Rect, thetaDeg: number): number {
  const C = { x: (felt.left + felt.right) / 2, y: (felt.top + felt.bottom) / 2 };
  const a = felt.width / 2;
  const b = felt.height / 2;
  const th = (thetaDeg * Math.PI) / 180;
  const P = { x: C.x + a * Math.cos(th), y: C.y + b * Math.sin(th) };
  const dx = Math.cos(th);
  const dy = Math.sin(th);
  const sx = dx >= 0 ? pod.right : pod.left;
  const sy = dy >= 0 ? pod.bottom : pod.top;
  return round((sx - P.x) * dx + (sy - P.y) * dy);
}

/** Validador sintético del instrumento (6/6), ejecutado antes de aceptar mediciones. */
function validateInstrument(): Array<{ name: string; ok: boolean; got: string }> {
  const R0: Rect = { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10, cx: 5, cy: 5 };
  const shifted = (dx: number, dy = 0): Rect => ({ ...R0, left: dx, right: dx + 10, top: dy, bottom: dy + 10, cx: dx + 5, cy: dy + 5 });
  const felt: Rect = { left: 0, top: 0, right: 400, bottom: 200, width: 400, height: 200, cx: 200, cy: 100 };
  const topPod: Rect = { left: 195, top: 2, right: 205, bottom: 12, width: 10, height: 10, cx: 200, cy: 7 };
  const leftPod: Rect = { left: 4, top: 103, right: 14, bottom: 113, width: 10, height: 10, cx: 9, cy: 108 };
  const rightPod: Rect = { left: 386, top: 103, right: 396, bottom: 113, width: 10, height: 10, cx: 391, cy: 108 };
  const heroPod: Rect = { left: 195, top: 190, right: 205, bottom: 200, width: 10, height: 10, cx: 200, cy: 195 };
  return [
    { name: 'hueco 12px → d=12, o=0', ok: distance(R0, shifted(22)) === 12 && overlap(R0, shifted(22)) === 0, got: `d=${distance(R0, shifted(22))}` },
    { name: 'solape 5×5 → o=25', ok: overlap(R0, shifted(5, 5)) === 25, got: `o=${overlap(R0, shifted(5, 5))}` },
    { name: 'solape 7×10 → o=70', ok: overlap(R0, shifted(3)) === 70, got: `o=${overlap(R0, shifted(3))}` },
    { name: 'g_top=-2 (pod 2px dentro del borde superior)', ok: ellipseG(topPod, felt, -90) === -2, got: `g=${ellipseG(topPod, felt, -90)}` },
    { name: 'g_hero=0 → borde inferior sobre el fieltro', ok: ellipseG(heroPod, felt, 90) === 0, got: `g=${ellipseG(heroPod, felt, 90)}` },
    { name: 'g_left≈+3 en θ=165° y g_right≈+2 en θ=15°', ok: Math.abs(ellipseG(leftPod, felt, 165)) <= 6 && Math.abs(ellipseG(rightPod, felt, 15)) <= 6, got: `L=${ellipseG(leftPod, felt, 165)}, R=${ellipseG(rightPod, felt, 15)}` },
  ];
}

test.describe('R8 — mesa real (geometría, estética, tamaños y temporizador)', () => {
  test('instrumento de medición validado 6/6 antes de medir', () => {
    for (const c of validateInstrument()) expect(c.ok, `${c.name}: ${c.got}`).toBe(true);
  });

  test('R8-C1: paleta violeta por muestreo de píxeles, riel ≥14px con borde luminoso, ratio y AA', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);
    await page.waitForTimeout(120);

    const g = await readR8(page);
    // Riel y forma
    expect(parseFloat(g.feltStyle.border), 'riel ≥14px en escritorio').toBeGreaterThanOrEqual(14);
    const [br, bgc, bb] = parseRgb(g.feltStyle.borderColor);
    expect(br, 'riel R∈[34,44] (#220b29–#2c0d34)').toBeGreaterThanOrEqual(34);
    expect(br).toBeLessThanOrEqual(44);
    expect(bgc).toBeLessThanOrEqual(14);
    expect(bb).toBeGreaterThanOrEqual(40);
    expect(bb).toBeLessThanOrEqual(53);
    const shadowRgb = (g.feltStyle.shadow.match(/rgba?\([^)]+\)/g) ?? []).map((s) => parseRgb(s));
    expect(
      shadowRgb.some(([r, gg, b]) => r >= 150 && b >= 180 && gg <= 110),
      `borde interior luminoso violeta/fucsia en box-shadow: ${g.feltStyle.shadow.slice(0, 160)}`,
    ).toBe(true);
    expect(g.feltStyle.ratio, 'ratio del fieltro 1,90–2,10').toBeGreaterThanOrEqual(1.9);
    expect(g.feltStyle.ratio).toBeLessThanOrEqual(2.1);

    // Muestreo real de píxeles sobre la captura: 5 puntos interiores libres de contenido.
    const clip = {
      x: Math.floor(g.felt.left),
      y: Math.floor(g.felt.top),
      width: Math.floor(g.felt.width),
      height: Math.floor(g.felt.height),
    };
    const pts = await page.evaluate(() => {
      const round = (n: number) => Math.round(n * 100) / 100;
      const rect = (el: Element | null) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
      };
      const felt = rect(document.querySelector('.felt'))!;
      const blockers = [
        ...Array.from(document.querySelectorAll('.card, .seat, .seat-chips, .seat__bet, .table-center, .felt-dealer, .seat__flag')),
      ]
        .map((el) => rect(el))
        .filter((r): r is NonNullable<typeof r> => Boolean(r))
        .map((r) => ({ left: r.left - 5, top: r.top - 5, right: r.right + 5, bottom: r.bottom + 5 }));
      const inner = { left: felt.left + 24, right: felt.right - 24, top: felt.top + 24, bottom: felt.bottom - 24 };
      const out: Array<[number, number]> = [];
      for (let fy = 0.1; fy <= 0.9; fy += 0.05) {
        for (let fx = 0.16; fx <= 0.84; fx += 0.04) {
          const x = felt.left + (felt.right - felt.left) * fx;
          const y = felt.top + (felt.bottom - felt.top) * fy;
          if (x < inner.left || x > inner.right || y < inner.top || y > inner.bottom) continue;
          if (blockers.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) continue;
          out.push([round(x - felt.left), round(y - felt.top)]);
          if (out.length >= 5) return out;
        }
      }
      return out;
    });
    expect(pts.length, '5 puntos interiores libres de contenido').toBe(5);
    const buf = await page.screenshot({ clip });
    const samples = await page.evaluate(
      async ({ b64, points }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        return points.map(([x, y]) => Array.from(ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data).slice(0, 3));
      },
      { b64: buf.toString('base64'), points: pts },
    );
    const median = (idx: number) => {
      const vals = samples.map((s) => s[idx]).sort((a, b) => a - b);
      return vals[Math.floor(vals.length / 2)];
    };
    const [mr, mg, mb] = [median(0), median(1), median(2)];
    expect(mr, `mediana R=${mr} ∈ [80,145]`).toBeGreaterThanOrEqual(80);
    expect(mr).toBeLessThanOrEqual(145);
    expect(mg, `mediana G=${mg} ∈ [12,60]`).toBeGreaterThanOrEqual(12);
    expect(mg).toBeLessThanOrEqual(60);
    expect(mb, `mediana B=${mb} ∈ [95,165]`).toBeGreaterThanOrEqual(95);
    expect(mb).toBeLessThanOrEqual(165);
    expect(mb, 'B > 1,6·G').toBeGreaterThan(1.6 * mg);
    expect(mr, 'R > 0,55·B').toBeGreaterThan(0.55 * mb);
    for (const s of samples) {
      expect(s[1] > s[0] && s[1] > s[2], `0 muestras verdes tipo R7: ${JSON.stringify(s)}`).toBe(false);
    }

    // Contraste AA ≥4,5 de los textos sobre fieltro, pods, fichas y temporizador.
    const feltHi = `rgb(${FELT_HI.join(', ')})`;
    expect(contrast(g.colors.street.color, feltHi), 'street sobrio sobre foco del fieltro').toBeGreaterThanOrEqual(4.5);
    for (const key of ['name', 'stack', 'last', 'badge'] as const) {
      expect(contrast(g.colors[key].color, g.colors[key].bg), `AA de ${key} en el nameplate`).toBeGreaterThanOrEqual(4.5);
    }
    if (g.colors.bet.color) {
      expect(contrast(g.colors.bet.color, g.colors.bet.bg), 'AA del monto apostado').toBeGreaterThanOrEqual(4.5);
    }
    if (g.colors.pot.color) {
      expect(contrast(g.colors.pot.color, g.colors.pot.bg), 'AA del rótulo del bote').toBeGreaterThanOrEqual(4.5);
    }
    // Temporizador (turno del héroe): cuerpo ≥12px, AA y contraste no dependiente del color.
    await expect(async () => {
      const gg = await readR8(page);
      expect(gg.timer, 'temporizador visible en turno del héroe').not.toBeNull();
    }).toPass({ timeout: 12_000, intervals: [150, 250] });
    const withTimer = await readR8(page);
    expect(withTimer.timer!.role).toBe('timer');
    expect(withTimer.timer!.live).toBe('off');
    expect(withTimer.timer!.font, 'texto numérico del temporizador ≥12px').toBeGreaterThanOrEqual(12);
    expect(contrast(withTimer.timer!.color, withTimer.timer!.bg), 'AA del temporizador').toBeGreaterThanOrEqual(4.5);

    // Móvil: riel ≥10px.
    for (const vp of MOBILE) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(100);
      const gm = await readR8(page);
      expect(parseFloat(gm.feltStyle.border), `riel ≥10px en ${vp.width}×${vp.height}`).toBeGreaterThanOrEqual(10);
    }
  });

  test('R8-C2: 4 asientos sobre el perímetro elíptico en θ ≈ 6 / 8:30 / 12 / 3:30', async ({ page }) => {
    test.setTimeout(120_000);
    for (const vp of DESKTOP) {
      await page.setViewportSize(vp);
      await page.goto('/');
      await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
      await waitHeroOrComplete(page);
      const g = await readR8(page);
      const label = `${vp.width}×${vp.height}`;
      expect(g.pods.map((p) => p.pos).sort(), `4 pods en ${label}`).toEqual(['hero', 'left', 'right', 'top']);
      const gs = g.pods.map((p) => ellipseG(p.rect, g.felt, ANGLES[p.pos]));
      g.pods.forEach((p, i) => {
        expect(gs[i], `g_${p.pos} ∈ [-4,+8]: ${label}`).toBeGreaterThanOrEqual(-4);
        expect(gs[i], `g_${p.pos} ∈ [-4,+8]: ${label}`).toBeLessThanOrEqual(8);
      });
      expect(Math.max(...gs) - Math.min(...gs), `dispersión de g_s <=8px: ${label}`).toBeLessThanOrEqual(8);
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
        const r = g.pods[i].rect;
        expect(
          r.left >= g.table.left - 0.5 && r.top >= g.table.top - 0.5 && r.right <= g.table.right + 0.5 && r.bottom <= g.table.bottom + 0.5,
          `pod-${g.pods[i].pos} dentro de .poker-table: ${label}`,
        ).toBe(true);
        expect(
          r.left >= 0 && r.top >= 0 && r.right <= g.viewport.w && r.bottom <= g.viewport.h,
          `pod-${g.pods[i].pos} dentro del viewport: ${label}`,
        ).toBe(true);
      }
    }
  });

  test('R8-C3: pod vertical, avatar parejo, nameplate debajo, legibilidad y tamaños de cartas', async ({ page }) => {
    test.setTimeout(180_000);
    for (const vp of ALL) {
      await page.setViewportSize(vp);
      await page.goto('/');
      await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
      await waitHeroOrComplete(page);
      const g = await readR8(page);
      const isMobile = vp.width <= 720;
      const label = `${vp.width}×${vp.height}`;
      const heroAv = g.avatars.find((a) => a.pos === 'seat--hero');
      expect(heroAv, `avatar del héroe: ${label}`).toBeTruthy();
      for (const a of g.avatars) {
        expect(a.rect.width, `avatar ≥${isMobile ? 44 : 56}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 44 : 56);
        expect(a.rect.height, `avatar ≥${isMobile ? 44 : 56}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 44 : 56);
        expect(Math.abs(a.rect.width - heroAv!.rect.width), `avatar héroe/NPC parejo <=2px: ${label}`).toBeLessThanOrEqual(2);
      }
      for (const info of g.infos) {
        const av = g.avatars.find((a) => a.seat === info.seat);
        expect(av, `avatar del asiento ${info.seat}: ${label}`).toBeTruthy();
        expect(Math.abs(info.rect.cx - av!.rect.cx), `nameplate centrado bajo el avatar (≤12px): ${label}`).toBeLessThanOrEqual(12);
        expect(info.rect.top, `nameplate debajo del centro del avatar: ${label}`).toBeGreaterThanOrEqual(av!.rect.cy - 0.5);
        expect(info.scrollWidth, `sin truncado en .seat__info asiento ${info.seat}: ${label}`).toBeLessThanOrEqual(info.clientWidth);
      }
      expect(g.fonts.name, `seat__name ≥12px: ${label}`).toBeGreaterThanOrEqual(12);
      expect(g.fonts.stack, `seat__stack ≥12px: ${label}`).toBeGreaterThanOrEqual(12);
      expect(g.fonts.last, `seat__last ≥12px: ${label}`).toBeGreaterThanOrEqual(12);
      for (const c of g.npcCards) {
        expect(c.cards.length, `2 cartas NPC en asiento ${c.seat}: ${label}`).toBe(2);
        for (const card of c.cards) {
          const revealed = !card.cls.includes('card-back');
          expect(card.w, `ancho de carta ${revealed ? 'revelada' : 'reverso'} ≥${isMobile ? (revealed ? 40 : 26) : revealed ? 56 : 40}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? (revealed ? 40 : 26) : revealed ? 56 : 40);
          expect(card.h, `alto de carta ${revealed ? 'revelada' : 'reverso'} ≥${isMobile ? (revealed ? 56 : 38) : revealed ? 78 : 56}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? (revealed ? 56 : 38) : revealed ? 78 : 56);
        }
      }
      expect(g.heroCardEls.length, `2 cartas del héroe: ${label}`).toBe(2);
      for (const c of g.heroCardEls) {
        expect(c.width, `carta héroe ≥${isMobile ? 56 : 96}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 56 : 96);
        if (!isMobile) expect(c.height, `alto carta héroe ≥134px: ${label}`).toBeGreaterThanOrEqual(134);
      }
      expect(g.boardCards.length, `5 slots de board: ${label}`).toBe(5);
      for (const c of g.boardCards) {
        expect(c.rect.width, `carta board ≥${isMobile ? 48 : 78}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 48 : 78);
        if (!isMobile) expect(c.rect.height, `alto carta board ≥111px: ${label}`).toBeGreaterThanOrEqual(111);
      }
      const ghosts = g.ghosts.length;
      expect(ghosts + g.boardCards.filter((c) => !c.cls.includes('card--ghost')).length, `5 slots de board en DOM: ${label}`).toBe(5);
      for (const gh of g.ghosts) {
        expect(gh.border, `ghost sin borde: ${label}`).toBe('0px');
        expect(gh.bg, `ghost sin relleno: ${label}`).toBe('rgba(0, 0, 0, 0)');
      }
    }
  });

  test('R8-C11: cartas de rival reveladas ≥56×78, monto atribuible con --seat-color y avatares parejos', async ({ page }) => {
    test.setTimeout(180_000);
    for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
      const isMobile = vp.width <= 720;
      await page.setViewportSize(vp);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
      await page.waitForTimeout(120);
      const label = `${vp.width}×${vp.height}`;

      // Montos apostados visibles: ≥14px escritorio / ≥13px móvil, color del asiento y a ≤24px en X.
      const g0 = await readR8(page);
      const seatColors: Record<number, string> = {};
      for (const s of await page.locator('.seat').all()) {
        const seat = Number(await s.getAttribute('data-seat'));
        const color = await s.evaluate((el) => getComputedStyle(el).getPropertyValue('--seat-color').trim());
        seatColors[seat] = color;
      }
      const expectBet = (g: R8Geometry) => {
        for (const b of g.bets) {
          expect(b.font, `monto apostado ≥${isMobile ? 13 : 14}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 13 : 14);
          expect(b.text, `texto del monto (${b.text}): ${label}`).toMatch(/^[\d.]+$/);
          const pod = g.pods.find((p) => p.seat === b.seat)!;
          const xgap = Math.max(0, Math.max(pod.rect.left - b.rect.right, b.rect.left - pod.rect.right));
          expect(xgap, `monto a ≤24px en X del pod ${b.seat}: ${label}`).toBeLessThanOrEqual(24);
          expect(overlap(b.rect, pod.rect), `monto × pod ${b.seat}: ${label}`).toBe(0);
          expect(distance(b.rect, pod.rect), `monto a ≥12px del pod ${b.seat}: ${label}`).toBeGreaterThanOrEqual(12);
          expect(overlap(b.rect, g.potChips), `monto × bote: ${label}`).toBe(0);
          expect(distance(b.rect, g.potChips), `monto a ≥12px del bote: ${label}`).toBeGreaterThanOrEqual(12);
          expect(overlap(b.rect, g.board), `monto × board: ${label}`).toBe(0);
          expect(distance(b.rect, g.board), `monto a ≥12px del board: ${label}`).toBeGreaterThanOrEqual(12);
          if (g.dealer) {
            expect(overlap(b.rect, g.dealer.rect), `monto × D: ${label}`).toBe(0);
            expect(distance(b.rect, g.dealer.rect), `monto a ≥12px de D: ${label}`).toBeGreaterThanOrEqual(12);
          }
          // --seat-color como acento del texto: el color computado coincide con el token del asiento.
          const expected = seatColors[b.seat];
          if (expected) {
            const hex = expected.replace('#', '');
            const rgb = `rgb(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)})`;
            expect(b.color.replace(/\s/g, ''), `color del monto = --seat-color (${b.seat}): ${label}`).toBe(rgb.replace(/\s/g, ''));
          }
        }
      };
      expectBet(g0);

      // Recorrer manos hasta observar un destape con cartas reveladas.
      let sawRevealed = false;
      for (let hand = 0; hand < 24 && !sawRevealed; hand++) {
        for (let step = 0; step < 40; step++) {
          const st = await waitHeroOrComplete(page);
          if (st === 'complete') break;
          await actPassOrFold(page);
          expectBet(await readR8(page));
        }
        const g = await readR8(page);
        expectBet(g);
        const revealed = g.npcCards.filter((c) => c.faceDown === 'false');
        if (revealed.length > 0) {
          for (const c of revealed) {
            expect(c.cards.length, `asiento ${c.seat} destapado con 2 cartas: ${label}`).toBe(2);
            for (const card of c.cards) {
              expect(card.w, `carta revelada ≥${isMobile ? 40 : 56}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 40 : 56);
              expect(card.h, `carta revelada ≥${isMobile ? 56 : 78}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 56 : 78);
              expect(card.rect.width, `carta revelada visible ≥${isMobile ? 40 : 56}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 40 : 56);
              expect(card.rect.height, `carta revelada visible ≥${isMobile ? 56 : 78}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 56 : 78);
            }
            for (const p of g.pods) {
              expect(overlap(c.rect, p.rect), `reveladas × pod ${p.pos}: ${label}`).toBe(0);
            }
            expect(overlap(c.rect, g.board), `reveladas × board: ${label}`).toBe(0);
            expect(overlap(c.rect, g.tableMeta), `reveladas × table-meta: ${label}`).toBe(0);
            expect(overlap(c.rect, g.potChips), `reveladas × bote: ${label}`).toBe(0);
            if (g.dealer) expect(overlap(c.rect, g.dealer.rect), `reveladas × D: ${label}`).toBe(0);
          }
          sawRevealed = true;
          break;
        }
        const next = page.locator('[data-testid="siguiente-mano"]:visible');
        if (await next.count()) {
          await next.click({ timeout: 5000 });
          await page.waitForTimeout(60);
        } else break;
      }
      expect(sawRevealed, `se observó un destape con cartas reveladas: ${label}`).toBe(true);
    }
  });

  test('R8-C4: pilas verticales, bote, contrato de fichas y montos visibles', async ({ page }) => {
    test.setTimeout(180_000);
    for (const vp of ALL) {
      const isMobile = vp.width <= 720;
      const caps = isMobile ? { seat: 3, pot: 4 } : { seat: 5, pot: 7 };
      await page.setViewportSize(vp);
      await page.goto('/');
      await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
      await waitHeroOrComplete(page);
      const g = await readR8(page);
      const label = `${vp.width}×${vp.height}`;
      expect(g.potChipsStyle.dir, `pot-chips en columna: ${label}`).toBe('column');
      expect(g.potChipsStyle.bg, `pot-chips sin fondo de píldora: ${label}`).toBe('rgba(0, 0, 0, 0)');
      expect(g.potAmount.text, `Bote {fmt(pot)}: ${label}`).toBe(`Bote ${fmt(g.potAmountNumber)}`);
      expect(g.potAmount.font, `pot-amount ≥13px: ${label}`).toBeGreaterThanOrEqual(13);
      expect(g.potChipsCount, `discos del bote: ${label}`).toBe(Math.min(caps.pot, decompose(g.potAmountNumber).length));
      expect(g.potDataChips, `data-chips del bote: ${label}`).toBe(String(Math.min(caps.pot, decompose(g.potAmountNumber).length)));
      expect(g.potAriaHidden, `pila del bote aria-hidden: ${label}`).toBe(true);
      if (g.potChipsCount > 0) expect(g.potValueFont, `denominación del bote ≥9px: ${label}`).toBeGreaterThanOrEqual(9);
      for (const s of g.seatChips) {
        expect(s.dir, `seat-chips en columna asiento ${s.seat}: ${label}`).toBe('column');
        expect(s.bg, `seat-chips sin fondo de píldora asiento ${s.seat}: ${label}`).toBe('rgba(0, 0, 0, 0)');
        expect(s.ariaHidden, `seat-chips aria-hidden asiento ${s.seat}: ${label}`).toBe(true);
        expect(s.chips, `data-chips del asiento ${s.seat}: ${label}`).toBe(Math.min(caps.seat, decompose(s.amount).length));
        if (s.chips > 0) expect(s.minValueFont, `denominación ≥9px asiento ${s.seat}: ${label}`).toBeGreaterThanOrEqual(9);
        if (s.amount > 0) {
          expect(s.pill, `pastilla numérica del asiento ${s.seat}: ${label}`).toBe(fmt(s.amount));
          expect(s.pillFont!, `pastilla ≥12px asiento ${s.seat}: ${label}`).toBeGreaterThanOrEqual(12);
        }
      }
      // Los montos apostados viven fuera de los contenedores aria-hidden.
      for (const b of g.bets) {
        expect(b.font, `monto visible ≥${isMobile ? 13 : 14}px: ${label}`).toBeGreaterThanOrEqual(isMobile ? 13 : 14);
        expect(
          await page.locator('.seat-chips, .pot-chips').evaluateAll((els, seat) => els.some((el) => el.closest('.seat')?.getAttribute('data-seat') === String(seat) && el.contains(document.querySelector(`[data-testid="seat-bet-${seat}"]`))), b.seat),
          `monto del asiento ${b.seat} fuera de aria-hidden: ${label}`,
        ).toBe(false);
      }
    }
  });

  test.describe('R8-C4b: barrido 7 viewports × 5 semillas con o=0, d≥12px y maxInfoTrunc=0', () => {
    test.setTimeout(600_000);
    const HIGH_VIEWS = [...DESKTOP, ...MOBILE];
    for (const seed of SEEDS) {
      test(`semilla ${seed}`, async ({ browser }) => {
        for (const vp of HIGH_VIEWS) {
          const context = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
          const page = await context.newPage();
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.addInitScript((s) => {
            const orig = crypto.getRandomValues.bind(crypto);
            crypto.getRandomValues = ((arr: ArrayBufferView) => {
              if (arr instanceof Uint32Array && arr.length === 1) {
                arr[0] = s;
                return arr;
              }
              return orig(arr);
            }) as unknown as typeof crypto.getRandomValues;
          }, seed);
          await page.goto('/');
          await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
          const isMobile = vp.width <= 720;
          const label = `semilla ${seed} ${vp.width}×${vp.height}`;
          let samples = 0;
          const check = async (when: string) => {
            const g = await readR8(page);
            const targets: Array<{ name: string; rect: Rect | null }> = [
              { name: 'pot-chips', rect: g.potChips },
              { name: 'board', rect: g.board },
              { name: 'table-meta', rect: g.tableMeta },
              { name: 'felt-dealer', rect: g.dealer?.rect ?? null },
              ...g.pods.map((p) => ({ name: `pod-${p.pos}`, rect: p.rect })),
              ...g.npcCards.map((c) => ({ name: `npc-cards-${c.seat}`, rect: c.rect })),
            ];
            for (const s of g.seatChips) {
              for (const t of targets) {
                expect(overlap(s.rect, t.rect), `0 px² ${s.seat} × ${t.name} (${when}): ${label}`).toBe(0);
                expect(distance(s.rect, t.rect), `>=12px ${s.seat} × ${t.name} (${when}): ${label}`).toBeGreaterThanOrEqual(12);
              }
              for (const o of g.seatChips) {
                if (o.seat === s.seat) continue;
                expect(overlap(s.rect, o.rect), `0 px² ${s.seat} × ${o.seat} (${when}): ${label}`).toBe(0);
                expect(distance(s.rect, o.rect), `>=12px ${s.seat} × ${o.seat} (${when}): ${label}`).toBeGreaterThanOrEqual(12);
              }
            }
            for (const info of g.infos) {
              expect(info.scrollWidth, `maxInfoTrunc=0 asiento ${info.seat} (${when}): ${label}`).toBeLessThanOrEqual(info.clientWidth);
            }
            for (const b of g.bets) {
              expect(overlap(b.rect, g.potChips), `monto × bote (${when}): ${label}`).toBe(0);
              expect(overlap(b.rect, g.board), `monto × board (${when}): ${label}`).toBe(0);
              for (const p of g.pods) expect(overlap(b.rect, p.rect), `monto × pod (${when}): ${label}`).toBe(0);
              if (g.dealer) expect(overlap(b.rect, g.dealer.rect), `monto × D (${when}): ${label}`).toBe(0);
            }
            if (!isMobile) {
              const gs = g.pods.map((p) => ellipseG(p.rect, g.felt, ANGLES[p.pos]));
              for (const v of gs) {
                expect(v, `g_s ∈ [-4,+8] (${when}): ${label}`).toBeGreaterThanOrEqual(-4);
                expect(v, `g_s ∈ [-4,+8] (${when}): ${label}`).toBeLessThanOrEqual(8);
              }
              expect(Math.max(...gs) - Math.min(...gs), `dispersión <=8px (${when}): ${label}`).toBeLessThanOrEqual(8);
            }
            samples++;
          };
          await check('inicio');
          for (let hand = 0; hand < 2; hand++) {
            for (let step = 0; step < 30; step++) {
              const st = await waitHeroOrComplete(page);
              if (st !== 'hero') break;
              // Alternar pasar/igualar con una subida de bote para ejercitar pilas y montos largos.
              const raiseBtn = page.getByTestId('subir-apostar');
              const canRaise = (await raiseBtn.isVisible()) && (await raiseBtn.isEnabled());
              if (canRaise && step % 2 === 0) {
                const quick = page.locator('.quick-chip', { hasText: 'Bote' }).first();
                if ((await quick.count()) && (await quick.isEnabled())) await quick.click({ timeout: 3000 });
                await raiseBtn.click({ timeout: 4000 });
              } else {
                await actPassOrFold(page);
              }
              await page.waitForTimeout(35);
              await check(`m${hand + 1}s${step}`);
            }
            const next = page.locator('[data-testid="siguiente-mano"]:visible');
            if (await next.count()) {
              await check(`m${hand + 1}cierre`);
              await next.click({ timeout: 4000 });
              await page.waitForTimeout(50);
            }
          }
          expect(samples, `muestras verificadas en ${label}`).toBeGreaterThanOrEqual(4);
          await context.close();
        }
      });
    }
  });

  test('R8-C5: botón D único, espejo de la referencia, ≤80px de su pila y 0 solapes en 4 rotaciones', async ({ page }) => {
    test.setTimeout(300_000);
    const assertDealer = (g: R8Geometry, isMobile: boolean, label: string) => {
      const d = g.dealer;
      expect(d, `botón D presente: ${label}`).not.toBeNull();
      expect(d!.count, `botón D único: ${label}`).toBe(1);
      expect(d!.z, `z-index del D: ${label}`).toBeGreaterThanOrEqual(7);
      expect(d!.font, `tipografía «D»: ${label}`).toBeCloseTo(12, 1);
      expect(d!.pointer, `D no intercepta puntero: ${label}`).toBe('none');
      expect(d!.rect.width, `diámetro del D: ${label}`).toBeGreaterThanOrEqual(isMobile ? 18 : 22);
      expect(d!.contrast, `contraste AA de la D: ${label}`).toBeGreaterThanOrEqual(4.5);
      const r = d!.rect;
      expect(
        r.left >= g.table.left - 0.5 && r.top >= g.table.top - 0.5 && r.right <= g.table.right + 0.5 && r.bottom <= g.table.bottom + 0.5,
        `D dentro de .poker-table: ${label}`,
      ).toBe(true);
      expect(r.left >= 0 && r.top >= 0 && r.right <= g.viewport.w && r.bottom <= g.viewport.h, `D dentro del viewport: ${label}`).toBe(true);
      const targets: Array<{ name: string; rect: Rect | null }> = [
        ...g.pods.map((p) => ({ name: `pod-${p.pos}`, rect: p.rect })),
        ...g.avatars.map((a) => ({ name: `avatar-${a.seat}`, rect: a.rect })),
        ...g.infos.map((i) => ({ name: `info-${i.seat}`, rect: i.rect })),
        ...g.npcCards.map((c) => ({ name: `npc-cards-${c.seat}`, rect: c.rect })),
        ...g.seatChips.map((s) => ({ name: `seat-chips-${s.seat}`, rect: s.rect })),
        ...g.bets.map((b) => ({ name: `bet-${b.seat}`, rect: b.rect })),
        { name: 'pot-chips', rect: g.potChips },
        { name: 'board', rect: g.board },
        { name: 'table-meta', rect: g.tableMeta },
        { name: 'nav', rect: g.nav },
        { name: 'hero-cards', rect: g.heroCardEls[0] ?? null },
      ];
      for (const t of targets) {
        expect(overlap(r, t.rect), `0 px² de solape D × ${t.name}: ${label}`).toBe(0);
      }
      const btnSeat = Number(d!.seat);
      const btnChips = g.seatChips.find((s) => s.seat === btnSeat);
      expect(btnChips, `apuesta del asiento dealer ${btnSeat}: ${label}`).toBeTruthy();
      if (btnChips && btnChips.amount > 0) {
        const centerDist = Math.hypot(r.cx - btnChips.rect.cx, r.cy - btnChips.rect.cy);
        expect(centerDist, `D a ≤80px de su apuesta: ${label}`).toBeLessThanOrEqual(80);
        expect(distance(r, btnChips.rect), `≥12px de holgura D × apuesta del dealer: ${label}`).toBeGreaterThanOrEqual(12);
      }
      if (btnSeat === 0) {
        const heroPod = g.pods.find((p) => p.pos === 'hero')!;
        expect(r.cx, `con BTN=hero, D a la izquierda del pod (espejo de la referencia): ${label}`).toBeLessThanOrEqual(heroPod.rect.cx);
      }
    };

    // 4 rotaciones en escritorio 1280×800
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    const seen = new Set<number>();
    for (let hand = 0; hand < 8 && seen.size < 4; hand++) {
      await waitHeroOrComplete(page);
      const g = await readR8(page);
      assertDealer(g, false, `1280×800 mano ${hand + 1}`);
      seen.add(Number(g.dealer!.seat));
      expect(await finishHandAndNext(page), `avance de mano ${hand + 1}`).toBe(true);
    }
    expect(seen.size, '4 posiciones de dealer observadas en escritorio').toBeGreaterThanOrEqual(4);

    // 4 rotaciones en móvil 390×844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    const seenM = new Set<number>();
    for (let hand = 0; hand < 10 && seenM.size < 4; hand++) {
      await waitHeroOrComplete(page);
      const g = await readR8(page);
      assertDealer(g, true, `390×844 mano ${hand + 1}`);
      seenM.add(Number(g.dealer!.seat));
      expect(await finishHandAndNext(page), `avance de mano móvil ${hand + 1}`).toBe(true);
    }
    expect(seenM.size, '4 posiciones de dealer observadas en móvil').toBeGreaterThanOrEqual(4);

    // 4 viewports escritorio
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);
    for (const vp of DESKTOP) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(80);
      assertDealer(await readR8(page), false, `${vp.width}×${vp.height}`);
    }
  });

  test('R8-C6: 0 información de plataforma externa y metadatos propios depurados', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);
    const g = await readR8(page);
    // Depuración de metadatos propios redundantes
    expect(g.playBarModeCount, '.play-bar__mode ausente del DOM').toBe(0);
    expect(g.seatNpcCount, '.seat__npc ausente del DOM visible').toBe(0);
    expect(g.streetChipStyle.bg, 'calle como texto sobrio (sin píldora)').toBe('rgba(0, 0, 0, 0)');
    expect(g.streetChipStyle.border, 'calle sin borde de píldora').toBe('0px');
    const bannerText = await page.getByTestId('feedback-banner').innerText();
    expect(bannerText, 'banner sin reiterar «Te piden … para seguir»').not.toContain('Te piden');

    // 0 información de plataforma externa (HUD, banderas, timers, logos, moneda, marcas)
    const forbidden = [
      /Level\s*\d+/i,
      /In\s+\d+:\d+/,
      /Prize Left/i,
      /CM\s+(Post|Value)/i,
      /Table Title/i,
      /\bLimit\b/,
      /\$/,
      /Player\s+[ABCGH]\b/,
      /GG\s*Poker/i,
      /Total Pot/i,
      /Prize/i,
    ];
    for (const re of forbidden) {
      expect(re.test(g.visibleText), `0 coincidencia de plataforma externa ${re} en la mesa`).toBe(false);
    }
    expect(await page.locator('.kicker-app img[src*="flag" i], .kicker-app img[src*="logo" i]').count()).toBe(0);
    expect(await page.locator('.kicker-app [class*="country" i], .kicker-app [class*="countdown" i]').count()).toBe(0);
    const timerNodes = await page.locator('.kicker-app *').evaluateAll((els) =>
      els
        .filter((el) => /timer/i.test(el.className?.toString() ?? '') && !/hero-timer|timer-toggle/.test(el.className?.toString() ?? ''))
        .map((el) => el.className),
    );
    expect(timerNodes, 'sin timers ajenos en la mesa').toEqual([]);

    // Condición NPC conservada en el aria-label del asiento
    for (const s of g.seatLabels) {
      if (s.seat === 0) expect(s.label, 'aria-label del héroe sin NPC').not.toContain('NPC');
      else expect(s.label, `aria-label del asiento ${s.seat} conserva NPC`).toContain('NPC');
    }
    // Garantías funcionales intactas
    await expect(page.getByTestId('coach-card')).toContainText('El coach analiza tu jugada cuando la hacés.');
    await expect(page.getByTestId('hand-number')).toContainText('Mano');
    await expect(page.getByTestId('pantalla-jugar')).toContainText('Ciegas 10 / 20');
    expect(await page.locator('.pos-badge').count()).toBe(4);
    expect(await page.locator('.seat__last').count()).toBe(4);
    expect(await page.locator('.kicker-app .sidebar').count()).toBe(1);
    expect(await page.locator('.dock-actions .btn').count()).toBe(3);
    // 0 spoiler previo y coach post-acción
    expect(await page.locator('[data-testid="feedback-banner"][data-verdict]').count()).toBe(0);
    await actPassOrFold(page);
    await expect(page.locator('[data-testid="feedback-banner"][data-verdict]')).toBeVisible();
    await expect(page.getByTestId('coach-card')).toContainText('Mejor opción:');
  });

  test('R8-C7: regresión R6/R7 — pantalla única, móvil post-acción, oráculo, offline y assets congelados', async ({ page, context }) => {
    test.setTimeout(300_000);
    const external: string[] = [];
    page.on('request', (r) => {
      const url = r.url();
      if (/^https?:\/\//.test(url) && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(url)) external.push(url);
    });
    context.on('request', (r) => {
      const url = r.url();
      if (/^https?:\/\//.test(url) && !/^https?:\/\/(127\.0\.0\.1|localhost)/.test(url)) external.push(url);
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);
    const g = await readR8(page);
    expect(g.scroll.scrollY).toBe(0);
    expect(g.scroll.scrollHeight, '1280×800 pantalla única').toBeLessThanOrEqual(804);
    expect(g.banner!.bottom).toBeLessThanOrEqual(800);
    expect(g.buttons.length, '3 botones del dock').toBe(3);
    for (const btn of g.buttons) {
      expect(btn.top).toBeGreaterThanOrEqual(0);
      expect(btn.bottom).toBeLessThanOrEqual(800);
    }
    expect(g.nav.width).toBe(184);
    expect(g.feltStyle.ratio).toBeGreaterThanOrEqual(1.45);
    expect(g.feltStyle.ratio).toBeLessThanOrEqual(2.1);

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);
    expect((await readR8(page)).scroll.scrollHeight, '1366×768 sin scroll vertical').toBeLessThanOrEqual(768);

    await page.setViewportSize({ width: 1080, height: 720 });
    await page.waitForTimeout(80);
    const low = await readR8(page);
    expect(low.scroll.scrollWidth).toBeLessThanOrEqual(low.scroll.clientWidth);
    for (const btn of low.buttons) {
      expect(btn.height).toBeGreaterThanOrEqual(44);
      expect(btn.width).toBeGreaterThanOrEqual(44);
    }

    // Móvil post-acción con el peor feedback inyectado.
    const LONGEST_TITLE = 'Apostaste fuerte sin mano para bancarlo';
    const LONGEST_FEEDBACK =
      'Tu 99% de probabilidad de ganar alcanzaba para igualar el precio de 99%, pero no para subir por valor. Inflar el bote con mano media arriesga de más.';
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
      const m = await readR8(page);
      const label = `${vp.width}×${vp.height} post-acción`;
      expect(m.scroll.scrollWidth, `sin desborde horizontal: ${label}`).toBeLessThanOrEqual(m.scroll.clientWidth);
      expect(m.dock.bottom, `holgura dock/nav >=8px: ${label}`).toBeLessThanOrEqual(m.nav.top - 8);
      for (const btn of m.buttons) {
        expect(btn.bottom, `holgura botones/nav >=8px: ${label}`).toBeLessThanOrEqual(m.nav.top - 8);
      }
      for (const area of [m.dock, m.banner!, ...m.buttons, ...m.pods.map((p) => p.rect), m.board]) {
        expect(overlap(area, m.nav), `0 intersección con nav: ${label}`).toBe(0);
      }
      const bannerMetrics = await page.evaluate(() => {
        const b = document.querySelector('[data-testid="feedback-banner"]')!;
        const t = b.querySelector('.feedback-banner__title');
        const x = b.querySelector('.feedback-banner__text');
        return {
          title: t ? parseFloat(getComputedStyle(t).fontSize) : 0,
          text: x ? parseFloat(getComputedStyle(x).fontSize) : 0,
        };
      });
      expect(bannerMetrics.title, `título del banner ≥17px: ${label}`).toBeGreaterThanOrEqual(17);
      expect(bannerMetrics.text, `texto del banner ≥15px: ${label}`).toBeGreaterThanOrEqual(15);
    }

    // Oráculo de reversos: 6 en mano, 0 al retirarse y 2 destapadas iguales a la semilla.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    const opening = await readR8(page);
    expect(opening.phase).toBe('betting');
    expect(opening.npcCards.length).toBe(3);
    expect(opening.npcCards.reduce((acc, c) => acc + c.backs, 0), '6 reversos en mano').toBe(6);
    let sawFolded = false;
    let sawShowdown = false;
    for (let hand = 0; hand < 24 && !(sawFolded && sawShowdown); hand++) {
      for (let step = 0; step < 40; step++) {
        const snap = await readR8(page);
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
        if (snap.foldedNpcSeats.length > 0 && !sawFolded) {
          for (const seat of snap.foldedNpcSeats) {
            expect(snap.npcCards.find((c) => c.seat === seat), `retirado ${seat} sin cartas en el DOM`).toBeUndefined();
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
    expect(sawShowdown, 'se observó un destape').toBe(true);
    expect(external, '0 requests externos en runtime').toEqual([]);

    // Assets offline y congelados
    const offline = execFileSync('node', ['scripts/check-offline-assets.mjs'], { cwd: REPO, encoding: 'utf8' });
    expect(offline, 'check-offline-assets PASS').toMatch(/OK|PASS|✅|correct/i);
    expect(git(['diff', '--name-only', BASE_COMMIT, 'HEAD', '--', 'public/cards']), 'public/cards byte-a-byte congelado').toBe('');
    expect(git(['diff', '--name-only', BASE_COMMIT, 'HEAD', '--', 'src/game', 'src/storage', 'playwright.config.ts']), 'src/game, src/storage y playwright.config.ts sin cambios').toBe('');
    const tPath = 'C:/Users/Jonatan Agustín/Desktop/Proyectos/tutor_poker/App.jsx';
    if (existsSync(tPath)) {
      const hash = createHash('sha256').update(readFileSync(tPath)).digest('hex');
      expect(hash.startsWith('cd4b9526'), 'sha256(T) intacto').toBe(true);
      expect(hash.endsWith('a6e8'), 'sha256(T) intacto').toBe(true);
    }
  });

  test('R8-C10: peritaje del coach — src/game sin cambios y descargos del modelo presentes', async ({ page }) => {
    test.setTimeout(120_000);
    expect(git(['diff', '--name-only', BASE_COMMIT, 'HEAD', '--', 'src/game']), 'git diff -- src/game vacío').toBe('');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    await waitHeroOrComplete(page);
    await page.getByTestId('coach-details').locator('summary').click();
    for (const disclaimer of Object.values(COACH_DISCLAIMERS)) {
      await expect(page.getByTestId('coach-card')).toContainText(disclaimer);
    }
    await expect(page.getByTestId('coach-card')).toContainText(COACH_ASSUMPTION_TEXT);
  });

  test('R8-C12: temporizador del héroe (12 s, pausa, interruptor persistido) y ritmo NPC 1000 ms', async ({ page }) => {
    test.setTimeout(300_000);
    await page.clock.install();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByTestId('pantalla-jugar')).toBeVisible();
    const state = () =>
      page.evaluate(() => {
        const t = document.querySelector('[data-testid="hero-timer"]');
        const seat0 = document.querySelector('.seat[data-seat="0"]');
        const active = document.querySelector('.seat.is-active');
        const pass = document.querySelector('[data-testid="pasar-igualar"]');
        const banner = document.querySelector('[data-testid="feedback-banner"]');
        return {
          timer: t ? { text: t.textContent?.trim() ?? '', role: t.getAttribute('role'), live: t.getAttribute('aria-live'), font: parseFloat(getComputedStyle(t.querySelector('.hero-timer__num') ?? t).fontSize), color: getComputedStyle(t.querySelector('.hero-timer__num') ?? t).color, bg: getComputedStyle(t).backgroundColor } : null,
          actor: active?.getAttribute('data-seat') ?? null,
          heroLast: seat0?.querySelector('.seat__last')?.textContent?.trim() ?? '',
          heroFolded: seat0?.classList.contains('is-folded') ?? false,
          bannerText: banner?.textContent?.trim() ?? '',
          bannerVerdict: banner?.getAttribute('data-verdict') ?? null,
          passLabel: pass?.textContent?.trim() ?? '',
          phase: document.querySelector('.poker-table')?.getAttribute('data-phase'),
        };
      });
    const waitHero = async () => {
      for (let i = 0; i < 80; i++) {
        await page.clock.runFor(1100);
        const s = await state();
        if (s.timer) return s;
        if (await page.locator('[data-testid="siguiente-mano"]:visible').count()) {
          await page.getByTestId('siguiente-mano').click();
          await page.clock.runFor(50);
        }
      }
      throw new Error('no llegó el turno del héroe con reloj falso');
    };

    // 1) Ritmo NPC: 1000 ms sin reduced-motion, medido con el reloj congelado en un turno NPC nuevo.
    const heroState = await waitHero();
    const freezeAt = await page.evaluate(() => Date.now());
    await page.clock.setFixedTime(freezeAt);
    await page.clock.pauseAt(freezeAt);
    await page.clock.setSystemTime(freezeAt);
    const lasts = () => page.evaluate(() => Array.from(document.querySelectorAll('.seat__last')).map((e) => e.textContent?.trim()));
    if (heroState.passLabel.includes('Igualar')) await page.getByTestId('pasar-igualar').click();
    else await page.getByTestId('dock-fold').click();
    await page.clock.runFor(30);
    const npcStart = await lasts();
    await page.clock.runFor(900);
    const npcMid = await lasts();
    expect(npcMid, 'NPC no actúa antes de 1000 ms').toEqual(npcStart);
    await page.clock.runFor(200);
    const npcAfter = await lasts();
    expect(npcAfter, 'NPC actúa a los 1000 ms').not.toEqual(npcStart);

    // 2) Temporizador: aparece solo en turno del héroe, arranca en 12 s, role/aria y contraste.
    let s = await waitHero();
    expect(s.timer!.role).toBe('timer');
    expect(s.timer!.live).toBe('off');
    expect(s.timer!.font).toBeGreaterThanOrEqual(12);
    expect(s.timer!.text).toMatch(/^12\s*s$/);
    expect(contrast(s.timer!.color, s.timer!.bg), 'AA del temporizador').toBeGreaterThanOrEqual(4.5);
    expect(await page.locator('.dock-actions .btn [data-testid="hero-timer"], [data-testid="siguiente-mano"] [data-testid="hero-timer"]').count()).toBe(0);

    // 3) Pausa con la ayuda desplegada: 20 s virtuales no agotan el turno.
    await page.evaluate(() => document.querySelector('[data-testid="coach-details"]')!.setAttribute('open', ''));
    await page.clock.runFor(20_000);
    s = await state();
    expect(s.timer, 'pausa con ayuda abierta').not.toBeNull();
    expect(s.actor, 'sigue siendo turno del héroe con la ayuda abierta').toBe('0');
    await page.evaluate(() => document.querySelector('[data-testid="coach-details"]')!.removeAttribute('open'));

    // 4) Pausa con foco en el slider de subida.
    await page.locator('#raise-slider').focus();
    await page.clock.runFor(20_000);
    s = await state();
    expect(s.timer, 'pausa con foco en #raise-slider').not.toBeNull();
    expect(s.actor, 'sigue siendo turno del héroe con foco en el slider').toBe('0');
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

    // 5) Pausa con pestaña oculta (document.hidden).
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.runFor(20_000);
    s = await state();
    expect(s.timer, 'pausa con document.hidden').not.toBeNull();
    expect(s.actor, 'sigue siendo turno del héroe con la pestaña oculta').toBe('0');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    // 6) Al agotarse 12 s despacha la acción conservadora (retirarse si toCall>0; nunca subir).
    // Traza durable: session.decisions → [data-testid="feedback-banner"] ("Hiciste: ..."), que
    // dealNextStreet NO borra, a diferencia del slot efímero `.seat__last`.
    const before = await state();
    const expectedTake = before.passLabel.includes('Igualar') ? 'Hiciste: Me retiré' : 'Hiciste: Pasé';
    await page.clock.runFor(13_000);
    // Dar tiempo virtual al scheduler de React para commitear la auto-acción.
    await page.clock.runFor(500);

    // Bajo carga de 8 workers el commit de React puede llegar después del runFor virtual;
    // el aserto durable espera por evento (sin depender de la captura en un instante).
    await expect
      .poll(async () => (await state()).bannerText, { timeout: 5000, intervals: [50, 100] })
      .toContain(expectedTake);
    const after = await state();
    expect(after.bannerText, `acción conservadora al agotarse (${after.bannerText})`).toContain(expectedTake);
    expect(after.bannerText, 'nunca sube al agotarse el tiempo').not.toMatch(/Subí a|Aposté|All-in/);
    expect(after.bannerVerdict, 'veredicto del coach en la traza durable').toBeTruthy();
    if (before.passLabel.includes('Igualar')) {
      expect(after.heroFolded, 'el héroe queda retirado').toBe(true);
    } else {
      expect(after.heroFolded, 'con toCall=0 no se retira').toBe(false);
    }

    // 7) Interruptor persistido: al desactivarlo no hay auto-acción y se guarda en kv_meta.
    await page.evaluate(() => window.scrollTo(0, 0));
    const toggle = page.getByTestId('timer-toggle');
    if ((await toggle.getAttribute('aria-pressed')) === 'true') await toggle.click();
    expect(await toggle.getAttribute('aria-pressed'), 'interruptor apagado').toBe('false');
    await expect.poll(async () => readMeta(page, 'kickerTimerOn'), { timeout: 4000 }).toBe(false);
    const box = await toggle.boundingBox();
    expect(box!.height, 'interruptor ≥44px de alto').toBeGreaterThanOrEqual(44);
    const toggleFont = await toggle.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(toggleFont, 'texto del interruptor ≥12px').toBeGreaterThanOrEqual(12);
    // Avanzar hasta el siguiente turno del héroe: sin temporizador visible y sin auto-acción.
    for (let i = 0; i < 60; i++) {
      await page.clock.runFor(1100);
      const st = await state();
      if (st.actor === '0' && st.phase === 'betting') break;
      if (await page.locator('[data-testid="siguiente-mano"]:visible').count()) {
        await page.getByTestId('siguiente-mano').click();
        await page.clock.runFor(50);
      }
    }
    const offTurn = await state();
    expect(offTurn.actor, 'turno del héroe con temporizador apagado').toBe('0');
    expect(offTurn.timer, 'sin temporizador visible al desactivarlo').toBeNull();
    await page.clock.runFor(45_000);
    const stillHero = await state();
    expect(stillHero.actor, 'sin auto-acción con el temporizador desactivado').toBe('0');
    expect(stillHero.heroLast, 'el héroe no actuó solo').toBe(offTurn.heroLast);

    // 8) prefers-reduced-motion conserva 30 ms en el ritmo NPC.
    const page2 = await page.context().newPage();
    await page2.clock.install();
    await page2.emulateMedia({ reducedMotion: 'reduce' });
    await page2.setViewportSize({ width: 1280, height: 800 });
    await page2.goto('/');
    await expect(page2.getByTestId('pantalla-jugar')).toBeVisible();
    for (let i = 0; i < 60; i++) {
      await page2.clock.runFor(200);
      const st = await page2.evaluate(() => ({ hero: document.querySelector('.seat.is-active')?.getAttribute('data-seat') === '0' }));
      if (st.hero) break;
    }
    await page2.clock.pauseAt(await page2.evaluate(() => Date.now()));
    const lasts2 = () => page2.evaluate(() => Array.from(document.querySelectorAll('.seat__last')).map((e) => e.textContent?.trim()));
    if (await page2.locator('[data-testid="pasar-igualar"]:not([disabled]):visible').count()) await page2.getByTestId('pasar-igualar').click();
    else await page2.getByTestId('dock-fold').click();
    await page2.clock.runFor(10);
    const r0 = await lasts2();
    await page2.clock.runFor(60);
    const r1 = await lasts2();
    expect(r1, 'con reduced-motion el NPC actúa en 30 ms').not.toEqual(r0);
    await page2.close();
  });

  test('R8-C14: gobernanza — rutas congeladas intactas, 0 !important y 0 Math.random nuevos', async () => {
    test.setTimeout(60_000);
    expect(git(['diff', '--name-only', BASE_COMMIT, 'HEAD', '--', 'public/cards', 'src/game', 'src/storage', 'playwright.config.ts']), 'rutas congeladas sin cambios').toBe('');
    const css = readFileSync(path.join(REPO, 'src/styles/kicker/table.css'), 'utf8');
    expect(css.includes('!important'), '0 !important en table.css').toBe(false);
    for (const file of [
      'src/ui/kicker/KickerApp.tsx',
      'src/ui/kicker/PlayScreen.tsx',
      'src/ui/kicker/ActionDock.tsx',
      'src/ui/kicker/Seat.tsx',
      'src/ui/kicker/TableChips.tsx',
      'src/ui/kicker/PokerTable.tsx',
      'src/ui/kicker/FeedbackBanner.tsx',
    ]) {
      const src = readFileSync(path.join(REPO, file), 'utf8');
      expect(src.includes('Math.random'), `0 Math.random en ${file}`).toBe(false);
    }
    // R8-1 (d6c7289, sobre 0f6c4a6, tras los commits de lecciones del otro agente) no toca el
    // WIP ajeno ni los sonidos/baraja; R8-S (879818e) SÍ cambia public/sounds/* (8 WAV CC0 y
    // LICENSE.txt) y la sección «Efectos de sonido (R7-2b)» de THIRD_PARTY_NOTICES.txt, según
    // lo autorizado por plan §8.6/§8.9 — por eso 'public/sounds/' no figura en forbidden.
    // Se mide desde el padre de R8-1 para no atribuir a R8 los archivos modificados por
    // `427f4df..0f6c4a6` (e2e/kicker-experience.spec.ts, etc.).
    // Convención de línea base (Capitán, 2026-12-28): el baseline salta al último commit de
    // contenido del Curso Inicial cada vez que avanza, porque `src/content/course/introCourse.ts`
    // es el archivo que ese curso escribe. Queda en fa2cc69 (3.1 «La mano inicial y su
    // primera decisión», capítulo 3 en curso); el guard cubre todo cambio posterior a ese commit.
    const R8_1_PARENT = 'fa2cc69';
    const changed = [
      ...git(['diff', '--name-only', R8_1_PARENT, 'HEAD']).split(/\r?\n/),
      ...git(['diff', '--name-only']).split(/\r?\n/),
      ...git(['diff', '--cached', '--name-only']).split(/\r?\n/),
    ].filter(Boolean);
    for (const forbidden of [
      'e2e/kicker-experience.spec.ts',
      'src/content/course/introCourse.ts',
      'SUGERENCIAS-LECCIONES.md',
      'public/cards/',
      'src/game/',
      'src/storage/',
      'playwright.config.ts',
      'src/ui/kicker/sounds.ts',
      'scripts/check-offline-assets.mjs',
    ]) {
      expect(changed.filter((f) => f === forbidden || f.startsWith(forbidden)), `R8-1/R8-S sin tocar ${forbidden}`).toEqual([]);
    }
  });
});
