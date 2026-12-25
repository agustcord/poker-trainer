// T7 (ani-frontend) — Navegación por estado + hash sincronizado (sin librería de router).
// Helpers puros `parseHash` / `toHash` con ruta por defecto: `map`, u `onboarding` solo si el
// usuario todavía no completó la introducción (`onboarded === false`).

import type { ProfileId } from '../domain/types';

export type Route =
  | { name: 'onboarding' }
  | { name: 'map' }
  | { name: 'lesson'; lessonId: string; mode?: 'lesson' }
  | { name: 'review_srs' }
  | { name: 'progress' }
  | {
      name: 'drill';
      leakKey: string;
      label: string;
      spotIds: string[];
      profile: ProfileId;
    };

const PROFILE_IDS: ProfileId[] = ['base', 'calling_station', 'nit'];

function isProfileId(value: string): value is ProfileId {
  return (PROFILE_IDS as string[]).includes(value);
}

/** Divide `texto` en `[antes, después]` del primer separador (o `[texto, null]`). */
function splitAtFirst(value: string, separator: string): [string, string | null] {
  const index = value.indexOf(separator);
  if (index === -1) return [value, null];
  return [value.slice(0, index), value.slice(index + separator.length)];
}

/** Serializa una ruta a hash (`#/map`, `#/lesson/<id>`, `#/drill?...`). */
export function toHash(route: Route): string {
  switch (route.name) {
    case 'onboarding':
      return '#/onboarding';
    case 'map':
      return '#/map';
    case 'review_srs':
      return '#/review';
    case 'progress':
      return '#/progress';
    case 'lesson':
      return `#/lesson/${encodeURIComponent(route.lessonId)}`;
    case 'drill': {
      const parts = [
        `leakKey=${encodeURIComponent(route.leakKey)}`,
        `label=${encodeURIComponent(route.label)}`,
        `spotIds=${encodeURIComponent(route.spotIds.join(','))}`,
        `profile=${encodeURIComponent(route.profile)}`,
      ];
      return `#/drill?${parts.join('&')}`;
    }
  }
}

function parseQuery(query: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const pair of query.split('&')) {
    if (pair.length === 0) continue;
    const [rawKey, rawValue] = splitAtFirst(pair, '=');
    const key = decodeURIComponent(rawKey);
    const value = rawValue === null ? '' : decodeURIComponent(rawValue);
    result[key] = value;
  }
  return result;
}

/**
 * Parsea un hash a `Route`. Devuelve `null` si el hash no corresponde a ninguna ruta conocida
 * (el llamador cae a la ruta por defecto). Nunca lanza.
 */
export function parseHash(hash: string): Route | null {
  if (typeof hash !== 'string' || hash.length === 0) return null;
  const withoutHash = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!withoutHash.startsWith('/')) return null;
  const [pathPart, queryPart] = splitAtFirst(withoutHash.slice(1), '?');
  const segments = pathPart.split('/').filter((segment) => segment.length > 0);
  if (segments.length === 0) return null;
  const head = segments[0];

  if (segments.length === 1) {
    if (head === 'map') return { name: 'map' };
    if (head === 'review') return { name: 'review_srs' };
    if (head === 'progress') return { name: 'progress' };
    if (head === 'onboarding') return { name: 'onboarding' };
    if (head === 'drill') {
      if (queryPart === null) return null;
      const query = parseQuery(queryPart);
      const leakKey = query.leakKey ?? '';
      const label = query.label ?? '';
      const spotIds = (query.spotIds ?? '').split(',').filter((id) => id.length > 0);
      const profile = query.profile ?? '';
      if (leakKey.length === 0 || spotIds.length === 0 || !isProfileId(profile)) return null;
      return { name: 'drill', leakKey, label, spotIds, profile };
    }
    return null;
  }

  if (head === 'lesson' && segments.length === 2) {
    const lessonId = decodeURIComponent(segments[1]);
    if (lessonId.length === 0) return null;
    return { name: 'lesson', lessonId, mode: 'lesson' };
  }

  return null;
}

/** Ruta por defecto: `map`, u `onboarding` solo mientras `onboarded === false`. */
export function defaultRoute(onboarded: boolean): Route {
  return onboarded ? { name: 'map' } : { name: 'onboarding' };
}

/** Igualdad estructural de dos rutas (para no re-renderizar ni escribir el hash sin cambios). */
export function routesEqual(a: Route, b: Route): boolean {
  if (a.name !== b.name) return false;
  switch (a.name) {
    case 'lesson':
      return b.name === 'lesson' && a.lessonId === b.lessonId;
    case 'drill':
      return (
        b.name === 'drill' &&
        a.leakKey === b.leakKey &&
        a.label === b.label &&
        a.profile === b.profile &&
        a.spotIds.length === b.spotIds.length &&
        a.spotIds.every((id, index) => id === b.spotIds[index])
      );
    default:
      return true;
  }
}

/** Hash de una ruta segura para `window.location` (helper para tests y para `App`). */
export function hashForRoute(route: Route): string {
  return toHash(route);
}
