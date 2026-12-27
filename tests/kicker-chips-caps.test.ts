// R6-1b (§0.3(5)) — contrato puro de topes de fichas por viewport.

import { describe, expect, it } from 'vitest';
import { capsFor, decomposeChips } from '../src/ui/kicker/TableChips';

describe('capsFor', () => {
  it('devuelve 3 discos por asiento y 4 en el bote en móvil', () => {
    expect(capsFor(true)).toEqual({ seat: 3, pot: 4 });
  });

  it('devuelve 5 discos por asiento y 7 en el bote en escritorio', () => {
    expect(capsFor(false)).toEqual({ seat: 5, pot: 7 });
  });

  it('es puro: no depende de DOM ni de estado global', () => {
    expect(capsFor(true)).toEqual({ seat: 3, pot: 4 });
    expect(capsFor(false)).toEqual({ seat: 5, pot: 7 });
  });
});

describe('decomposeChips', () => {
  it('descompone de forma determinista sin superar el tope', () => {
    expect(decomposeChips(70, 4)).toEqual([20, 20, 20, 5]);
    expect(decomposeChips(1000, 3)).toEqual([1000]);
    expect(decomposeChips(0, 4)).toEqual([]);
  });
});
