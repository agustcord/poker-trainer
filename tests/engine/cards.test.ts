import { describe, it, expect } from 'vitest';
import {
  ALL_HAND_CLASSES,
  DECK_52,
  InvalidCardError,
  RangeParseError,
  allCombos,
  assertValidCard,
  combosFromRangeString,
  expandHandClass,
  expandRangeTokens,
  expandRangeTokensToArray,
  handClassOf,
  isValidCard,
  parseCard,
  serializeCard,
  validateCards,
} from '../../src/engine/cards';
import rfi from '../../src/content/generated/rfi-charts.json';

describe('engine/cards — cartas y baraja', () => {
  it('valida cartas: rango 2..A y palo s,h,d,c', () => {
    expect(isValidCard('As')).toBe(true);
    expect(isValidCard('Td')).toBe(true);
    expect(isValidCard('2c')).toBe(true);
    expect(isValidCard('Kh')).toBe(true);
    expect(isValidCard('1s')).toBe(false);
    expect(isValidCard('As ')).toBe(false);
    expect(isValidCard('as')).toBe(false);
    expect(isValidCard('A')).toBe(false);
    expect(isValidCard('AsKd')).toBe(false);
    expect(() => assertValidCard('Zz')).toThrow(InvalidCardError);
  });

  it('la baraja tiene 52 cartas únicas y todas válidas', () => {
    expect(DECK_52).toHaveLength(52);
    expect(new Set(DECK_52).size).toBe(52);
    for (const c of DECK_52) expect(isValidCard(c)).toBe(true);
  });

  it('parseCard / serializeCard hacen round-trip y rechazan inválidas', () => {
    for (const card of ['As', 'Td', '2c', 'Kh', '9s']) {
      const parsed = parseCard(card);
      expect(serializeCard(parsed.rank, parsed.suit)).toBe(card);
      expect(parsed.rank).toBe(card[0]);
      expect(parsed.suit).toBe(card[1]);
    }
    expect(() => parseCard('AsKd')).toThrow(InvalidCardError);
  });

  it('validateCards rechaza duplicados', () => {
    expect(() => validateCards(['As', 'Kd', 'As'])).toThrow();
    expect(() => validateCards(['As', 'Kd'])).not.toThrow();
  });
});

describe('engine/cards — clases de mano (169)', () => {
  it('handClassOf devuelve la clase canónica', () => {
    expect(handClassOf('As', 'Kd')).toBe('AKo');
    expect(handClassOf('Kd', 'As')).toBe('AKo');
    expect(handClassOf('As', 'Ks')).toBe('AKs');
    expect(handClassOf('As', 'Ah')).toBe('AA');
    expect(handClassOf('Td', 'Ts')).toBe('TT');
    expect(handClassOf('2c', '7d')).toBe('72o');
    expect(handClassOf('7h', '2h')).toBe('72s');
  });

  it('hay exactamente 169 clases y expandHandClass cubre los 1326 combos', () => {
    expect(ALL_HAND_CLASSES).toHaveLength(169);
    expect(new Set(ALL_HAND_CLASSES).size).toBe(169);
    let total = 0;
    const seen = new Set<string>();
    for (const cls of ALL_HAND_CLASSES) {
      const combos = expandHandClass(cls);
      total += combos.length;
      for (const [a, b] of combos) {
        expect(isValidCard(a)).toBe(true);
        expect(isValidCard(b)).toBe(true);
        expect(a).not.toBe(b);
        seen.add([a, b].sort().join('|'));
      }
    }
    expect(total).toBe(1326);
    expect(seen.size).toBe(1326);
  });

  it('expandHandClass devuelve 6 combos en pares, 4 en suited y 12 en offsuit', () => {
    expect(expandHandClass('AA')).toHaveLength(6);
    expect(expandHandClass('AKs')).toHaveLength(4);
    expect(expandHandClass('AKo')).toHaveLength(12);
    for (const [a, b] of expandHandClass('AKs')) expect(a[1]).toBe(b[1]);
    for (const [a, b] of expandHandClass('AKo')) expect(a[1]).not.toBe(b[1]);
  });

  it('expande tokens de rango (pares, suited, offsuit, + y -) a clases', () => {
    expect([...expandRangeTokens('AA-TT')].sort()).toEqual(['AA', 'JJ', 'KK', 'QQ', 'TT']);
    expect([...expandRangeTokens('55+')].length).toBe(10);
    expect([...expandRangeTokens('A2s+')].length).toBe(12);
    expect([...expandRangeTokens('KTs+')].sort()).toEqual(['KJs', 'KQs', 'KTs']);
    expect([...expandRangeTokens('ATo+')].sort()).toEqual(['AJo', 'AKo', 'AQo', 'ATo']);
    expect([...expandRangeTokens('AKo')]).toEqual(['AKo']);
    expect([...expandRangeTokens('AKs')]).toEqual(['AKs']);
    expect([...expandRangeTokens('ATs-A5s')].length).toBe(6);
    expect(expandRangeTokensToArray('AA-TT,AKs').length).toBe(6);
  });

  it('rechaza tokens inválidos con RangeParseError', () => {
    expect(() => expandRangeTokens('')).toThrow(RangeParseError);
    expect(() => expandRangeTokens('ZZ')).toThrow(RangeParseError);
    expect(() => expandRangeTokens('AK')).toThrow(RangeParseError);
    expect(() => expandRangeTokens('AA-TT,')).not.toThrow();
    expect(() => expandRangeTokens('AKs-ATo')).toThrow(RangeParseError);
    expect(() => expandRangeTokens('2As')).toThrow(RangeParseError);
  });

  it('la expansión propia coincide con el parser real de poker-rangeman en los charts RFI', () => {
    for (const pos of ['UTG', 'HJ', 'CO', 'BTN', 'SB'] as const) {
      const tokens = (rfi.positions as Record<string, string[]>)[pos];
      const classes = expandRangeTokens(tokens.join(','));
      let expectedCombos = 0;
      for (const cls of classes) expectedCombos += expandHandClass(cls).length;
      const map = combosFromRangeString(tokens.join(','));
      let parsedCombos = 0;
      for (const w of map.values()) if (w > 0) parsedCombos++;
      expect(parsedCombos).toBe(expectedCombos);
    }
  });
});

describe('engine/cards — combosFromRangeString (parser real)', () => {
  it('AA-TT sin bloqueantes = 30 combos', () => {
    const map = combosFromRangeString('AA-TT');
    expect(map.size).toBe(1326);
    const live = [...map.entries()].filter(([, w]) => w > 0);
    expect(live).toHaveLength(30);
    for (const [, w] of live) expect(w).toBe(1);
  });

  it('AKs = 4 combos y AKo = 12 combos', () => {
    const suited = [...combosFromRangeString('AKs').values()].filter((w) => w > 0);
    const offsuit = [...combosFromRangeString('AKo').values()].filter((w) => w > 0);
    expect(suited).toHaveLength(4);
    expect(offsuit).toHaveLength(12);
  });

  it('AA:0.5 suma de pesos = 3 (tolerancia 1e-9)', () => {
    const map = combosFromRangeString('AA:0.5');
    let sum = 0;
    let live = 0;
    for (const w of map.values()) {
      sum += w;
      if (w > 0) live++;
    }
    expect(live).toBe(6);
    expect(Math.abs(sum - 3)).toBeLessThan(1e-9);
  });

  it('allCombos devuelve los 1326 combos canónicos sin duplicados', () => {
    const combos = allCombos();
    expect(combos).toHaveLength(1326);
    expect(new Set(combos).size).toBe(1326);
    for (const h of combos.slice(0, 20)) expect(h).toHaveLength(4);
  });
});
