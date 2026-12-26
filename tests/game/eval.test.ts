import { describe, expect, it } from 'vitest';
import { compareHands, findWinners, handName } from '../../src/game/eval';
import { c, cards } from './helpers';

describe('eval — wrapper de compareShowdownHands (poker-extval) y nombre llano', () => {
  it('pareja de ases gana a carta alta', () => {
    const board = cards('2c', '7d', '9h', 'Jc', '4s');
    expect(compareHands([c('As'), c('Ad')], [c('Kh'), c('Qd')], board)).toBe(1);
    expect(compareHands([c('Kh'), c('Qd')], [c('As'), c('Ad')], board)).toBe(-1);
  });

  it('color gana a escalera', () => {
    const board = cards('2h', '5h', '9h', 'Jc', '4s');
    const hero = [c('Ah'), c('Kh')] as const;
    const villain = [c('3d'), c('6c')] as const;
    expect(compareHands(hero, villain, board)).toBe(1);
  });

  it('full house gana a trío', () => {
    const board = cards('9h', '9d', '9c', '2s', '5s');
    expect(compareHands([c('2h'), c('2d')], [c('As'), c('4s')], board)).toBe(1);
  });

  it('empate de board: ambos juegan la escalera del board', () => {
    const board = cards('2c', '3d', '4h', '5s', '6c');
    expect(compareHands([c('Ah'), c('Kh')], [c('Qd'), c('Jd')], board)).toBe(0);
  });

  it('cuadras iguales se desempatan por kicker', () => {
    const board = cards('9h', '9d', '9c', '9s', '2s');
    expect(compareHands([c('Ah'), c('Kh')], [c('2h'), c('2d')], board)).toBe(1);
  });

  it('handName devuelve nombres llanos en español para las 9 categorías', () => {
    expect(handName(cards('Ah', 'Kd'), cards('2c', '7d', '9h', 'Jc', '4s'))).toBe('Carta alta');
    expect(handName(cards('As', 'Ad'), cards('2c', '7d', '9h', 'Jc', '4s'))).toBe('Pareja');
    expect(handName(cards('As', 'Kd'), cards('2c', '7d', '9h', 'Ac', 'Ks'))).toBe('Dos pares');
    expect(handName(cards('9s', '9d'), cards('2c', '7d', '9h', 'Ac', 'Ks'))).toBe('Trío');
    expect(handName(cards('As', '2d'), cards('3c', '4d', '5h', '9c', 'Ks'))).toBe('Escalera');
    expect(handName(cards('Ah', 'Kh'), cards('2h', '5h', '9h', 'Jc', '4s'))).toBe('Color');
    expect(handName(cards('2h', '2d'), cards('9h', '9d', '9c', '2s', '5s'))).toBe('Full');
    expect(handName(cards('Ah', 'Kh'), cards('9h', '9d', '9c', '9s', '2s'))).toBe('Póker');
    expect(handName(cards('Ah', 'Kh'), cards('2h', '3h', '4h', '5h', 'Jc'))).toBe('Escalera de color');
    expect(handName(cards('Ah', 'Kh'), cards('Qh', 'Jh', 'Th', '2c', '3d'))).toBe('Escalera real');
  });

  it('findWinners detecta empate y ganador único con nombres', () => {
    const board = cards('2c', '3d', '4h', '5s', '6c');
    const tie = findWinners(
      [
        { seat: 0, hole: cards('Ah', 'Kh') },
        { seat: 1, hole: cards('Qd', 'Jd') },
      ],
      board,
    );
    expect(tie.winners).toEqual([0, 1]);

    const board2 = cards('2c', '7d', '9h', 'Jc', '4s');
    const single = findWinners(
      [
        { seat: 0, hole: cards('As', 'Ad') },
        { seat: 1, hole: cards('Kh', 'Qd') },
        { seat: 2, hole: cards('3c', '3d') },
      ],
      board2,
    );
    expect(single.winners).toEqual([0]);
    expect(single.names[0]).toBe('Pareja');
    expect(single.names[1]).toBe('Carta alta');
  });
});
