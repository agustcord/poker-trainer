// Worker ES module de producción para equity.
// Contrato: recibe { requestId, input: EquityInput } y responde
//   { requestId, ok: true, result: EquityResult } | { requestId, ok: false, error: string }.
// handleEquityRequest es puro (testeable en Node sin Worker real); el wiring a self/globalThis solo se
// activa si el entorno expone addEventListener + postMessage (contexto de Worker real).

import { evaluateEquity, type EquityInput, type EquityResult } from '../engine/equity';
import { initEquityEngine } from '../engine/equityBackend';

export interface EquityWorkerRequest {
  requestId: number;
  input: EquityInput;
}

export type EquityWorkerResponse =
  | { requestId: number; ok: true; result: EquityResult }
  | { requestId: number; ok: false; error: string };

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export async function handleEquityRequest(raw: unknown): Promise<EquityWorkerResponse> {
  let requestId = 0;
  if (raw && typeof raw === 'object' && typeof (raw as { requestId?: unknown }).requestId === 'number') {
    requestId = (raw as { requestId: number }).requestId;
  }
  try {
    if (!raw || typeof raw !== 'object') {
      throw new Error('Request inválido: se esperaba { requestId, input }');
    }
    const input = (raw as { input?: EquityInput }).input;
    if (!input || typeof input !== 'object') {
      throw new Error('Request inválido: falta input');
    }
    await initEquityEngine();
    const result = evaluateEquity(input);
    return { requestId, ok: true, result };
  } catch (err) {
    return { requestId, ok: false, error: errorMessage(err) };
  }
}

interface WorkerScopeLike {
  addEventListener?: (type: 'message', listener: (event: { data: unknown }) => void) => void;
  postMessage?: (message: EquityWorkerResponse) => void;
}

const scope = globalThis as unknown as WorkerScopeLike;

if (typeof scope.addEventListener === 'function' && typeof scope.postMessage === 'function') {
  scope.addEventListener('message', (event) => {
    void handleEquityRequest(event.data).then((response) => {
      scope.postMessage?.(response);
    });
  });
}
