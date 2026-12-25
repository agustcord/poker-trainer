// T5 (ani-normal) — Interpolación determinista de plantillas de copy.
//
// Las plantillas de `rules.es.ts` no llevan dígitos literales: los números los calcula el motor y
// la UI los formatea (`formatPct`, `formatBB` de `src/engine/metrics.ts`). Este módulo sólo
// sustituye tokens de una LISTA BLANCA CERRADA y falla ruidosamente ante cualquier otro `{...}`,
// de modo que nunca se renderice una llave cruda en la interfaz.
//
// Tokens permitidos: {equity} {potOdds} {spr} {fe} {bet}

import { COPY_TOKENS, type CopyToken } from './rules.es';

export { COPY_TOKENS, type CopyToken };

/** Valores ya formateados que la UI pasa a `interpolateCopy`. */
export interface CopyVars {
  /** {equity} — porcentaje ya formateado, p. ej. «41,5 %». */
  equityPct: string;
  /** {potOdds} — porcentaje ya formateado, p. ej. «26,7 %». */
  potOddsPct: string;
  /** {spr} — SPR ya formateado, p. ej. «3,2». */
  spr: string;
  /** {fe} — fold equity de equilibrio ya formateada, p. ej. «25,0 %». Obligatoria si la plantilla usa {fe}. */
  fePct?: string;
  /** {bet} — tamaño de apuesta ya formateado en bb, p. ej. «2,0 bb». Obligatoria si la plantilla usa {bet}. */
  betBB?: string;
}

const TOKEN_PATTERN = /\{([^{}]*)\}/g;
const ANY_BRACE = /[{}]/;

function isCopyToken(name: string): name is CopyToken {
  return (COPY_TOKENS as readonly string[]).includes(name);
}

/**
 * Devuelve los tokens usados por una plantilla, en orden de aparición y sin duplicados.
 * Lanza si aparece un `{...}` fuera de la lista blanca o una llave suelta.
 */
export function tokensOf(template: string): CopyToken[] {
  const found: CopyToken[] = [];
  for (const match of template.matchAll(TOKEN_PATTERN)) {
    const name = match[1];
    if (!isCopyToken(name)) {
      throw new Error(`tokensOf: token no permitido "{${name}}" en "${template}"`);
    }
    if (!found.includes(name)) found.push(name);
  }
  const stripped = template.replace(TOKEN_PATTERN, '');
  if (ANY_BRACE.test(stripped)) {
    throw new Error(`tokensOf: llave suelta en "${template}"`);
  }
  return found;
}

function valueFor(token: CopyToken, vars: CopyVars): string {
  switch (token) {
    case 'equity':
      return vars.equityPct;
    case 'potOdds':
      return vars.potOddsPct;
    case 'spr':
      return vars.spr;
    case 'fe':
      if (vars.fePct === undefined) {
        throw new Error('interpolateCopy: la plantilla usa {fe} y falta fePct');
      }
      return vars.fePct;
    case 'bet':
      if (vars.betBB === undefined) {
        throw new Error('interpolateCopy: la plantilla usa {bet} y falta betBB');
      }
      return vars.betBB;
  }
}

/**
 * Sustituye los tokens de la plantilla por los valores ya formateados.
 * - Sólo admite los tokens de `COPY_TOKENS`; cualquier otro `{...}` lanza.
 * - Si la plantilla usa `{fe}` o `{bet}` y no se pasa el valor, lanza (nunca deja la llave cruda).
 * - Garantiza que el resultado no contiene `{` ni `}`.
 */
export function interpolateCopy(template: string, vars: CopyVars): string {
  const tokens = tokensOf(template);
  let result = template;
  for (const token of tokens) {
    const value = valueFor(token, vars);
    result = result.split(`{${token}}`).join(value);
  }
  if (ANY_BRACE.test(result)) {
    throw new Error(`interpolateCopy: quedaron llaves sin resolver en "${result}"`);
  }
  return result;
}
