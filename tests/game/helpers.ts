// Helpers compartidos por los tests de `tests/game` (no es un archivo de test).

import { codeToCard } from '../../src/game/deck';
import type { Card } from '../../src/game/types';

export const c = (code: string): Card => codeToCard(code);

export const cards = (...codes: string[]): Card[] => codes.map(codeToCard);
