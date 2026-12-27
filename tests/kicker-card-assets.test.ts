// R7-C6: contrato de la baraja local CC0 (AustinGabriel @ 3765067) y mapeo de las 52 caras.
// Verifica que `cardLabel(card)` resuelve a los 53 SVG exactos copiados a public/cards/,
// sin jokers ni PNG, dentro del presupuesto PWA y sin recursos externos dentro del SVG.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FULL_DECK } from '../src/game/deck';
import { CARD_BACK_ASSET, cardAssetName } from '../src/ui/kicker/KickerCard';
import { cardLabel } from '../src/ui/kicker/model';

const CARDS_DIR = resolve(process.cwd(), 'public', 'cards');
const RANK_WORD: Record<number, string> = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'jack', 12: 'queen', 13: 'king', 14: 'ace',
};
const SUIT_WORD = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' } as const;

describe('baraja local R7-2 (CC0, 53 SVG)', () => {
  it('mapea las 52 etiquetas de carta a su archivo SVG de origen sin colisiones', () => {
    const names = FULL_DECK.map(cardAssetName);
    expect(names).toHaveLength(52);
    expect(new Set(names).size).toBe(52);
    for (const card of FULL_DECK) {
      const expected = `${RANK_WORD[card.r]} of ${SUIT_WORD[card.s]}.svg`;
      expect(cardAssetName(card), `cardLabel=${cardLabel(card)}`).toBe(expected);
    }
  });

  it('public/cards contiene exactamente 52 caras + 1 reverso + LICENSE.txt literal', () => {
    const entries = readdirSync(CARDS_DIR).sort();
    const svgs = entries.filter((n) => n.endsWith('.svg'));
    expect(svgs).toHaveLength(53);
    expect(entries.filter((n) => !n.endsWith('.svg'))).toEqual(['LICENSE.txt']);
    expect(statSync(resolve(CARDS_DIR, 'LICENSE.txt')).size).toBe(7048);

    const expected = [...FULL_DECK.map(cardAssetName), CARD_BACK_ASSET].sort();
    expect(svgs).toEqual(expected);

    let total = 0;
    let max = 0;
    for (const name of svgs) {
      const size = statSync(resolve(CARDS_DIR, name)).size;
      expect(size, `${name} no vacío`).toBeGreaterThan(1024);
      expect(size, `${name} <= 8388608 B`).toBeLessThanOrEqual(8388608);
      total += size;
      max = Math.max(max, size);
      const svg = readFileSync(resolve(CARDS_DIR, name), 'utf8');
      expect(svg, `${name} sin recursos externos`).not.toMatch(/<image\b|@import|url\(\s*["']?https?:/i);
    }
    expect(total, 'conjunto <= 7000000 B').toBeLessThanOrEqual(7000000);
    expect(total).toBe(6512412);
    expect(max).toBe(719157);
  });
});
