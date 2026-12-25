// @vitest-environment node
// T7 — Tests rápidos de la navegación por hash (`parseHash` / `toHash` / ruta por defecto).

import { describe, expect, it } from 'vitest';
import { defaultRoute, parseHash, routesEqual, toHash, type Route } from '../../navigation';

const ROUTES: Route[] = [
  { name: 'onboarding' },
  { name: 'map' },
  { name: 'review_srs' },
  { name: 'progress' },
  { name: 'lesson', lessonId: 'u1-l1-manos-y-posicion', mode: 'lesson' },
  {
    name: 'drill',
    leakKey: 'calle:river:overfold',
    label: 'Calle: river — te retirás de más',
    spotIds: ['c-river-call-exacto::v0', 'c-turn-valor-delgado::v3'],
    profile: 'calling_station',
  },
];

describe('navigation — parseHash / toHash', () => {
  it('round-trip exacto de todas las rutas', () => {
    for (const route of ROUTES) {
      expect(parseHash(toHash(route))).toEqual(route);
    }
  });

  it('hashes canónicos de las rutas fijas', () => {
    expect(toHash({ name: 'map' })).toBe('#/map');
    expect(toHash({ name: 'review_srs' })).toBe('#/review');
    expect(toHash({ name: 'progress' })).toBe('#/progress');
    expect(toHash({ name: 'onboarding' })).toBe('#/onboarding');
    expect(toHash({ name: 'lesson', lessonId: 'u2-l4-pot-odds' })).toBe('#/lesson/u2-l4-pot-odds');
  });

  it('hashes inválidos o desconocidos devuelven null (el llamador cae a la ruta por defecto)', () => {
    const invalid = [
      '',
      '#',
      '#/',
      '#/nope',
      '#/map/extra',
      '#/lesson',
      '#/lesson/',
      '#/drill',
      '#/drill?leakKey=x',
      '#/drill?leakKey=x&spotIds=a&profile=otro',
      '#/drill?spotIds=a&profile=base',
      'map',
      '#map',
    ];
    for (const hash of invalid) {
      expect(parseHash(hash), hash).toBeNull();
    }
  });

  it('ruta por defecto: map si está onboarded, onboarding si no', () => {
    expect(defaultRoute(true)).toEqual({ name: 'map' });
    expect(defaultRoute(false)).toEqual({ name: 'onboarding' });
  });

  it('routesEqual compara por valor', () => {
    expect(routesEqual({ name: 'map' }, { name: 'map' })).toBe(true);
    expect(routesEqual({ name: 'map' }, { name: 'progress' })).toBe(false);
    expect(
      routesEqual(
        { name: 'lesson', lessonId: 'a', mode: 'lesson' },
        { name: 'lesson', lessonId: 'a', mode: 'lesson' },
      ),
    ).toBe(true);
    expect(
      routesEqual({ name: 'lesson', lessonId: 'a' }, { name: 'lesson', lessonId: 'b' }),
    ).toBe(false);
    expect(
      routesEqual(ROUTES[5], {
        name: 'drill',
        leakKey: 'calle:river:overfold',
        label: 'Calle: river — te retirás de más',
        spotIds: ['c-river-call-exacto::v0', 'c-turn-valor-delgado::v3'],
        profile: 'calling_station',
      }),
    ).toBe(true);
  });
});
