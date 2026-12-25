// Cliente promisificado del Worker de equity: requestId correlativo, timeout de seguridad (1.500 ms por
// defecto) que rechaza con error tipado para no colgar la UI, y dispose() con terminación limpia.

import type { EquityInput, EquityResult } from './equity';

export const DEFAULT_EQUITY_TIMEOUT_MS = 1500;

export class EquityTimeoutError extends Error {
  readonly code = 'EQUITY_TIMEOUT';
  constructor(message: string) {
    super(message);
    this.name = 'EquityTimeoutError';
  }
}

export class EquityWorkerError extends Error {
  readonly code = 'EQUITY_WORKER_ERROR';
  constructor(message: string) {
    super(message);
    this.name = 'EquityWorkerError';
  }
}

export interface WorkerLike {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  terminate(): void;
}

export interface EquityClientOptions {
  workerFactory?: () => WorkerLike;
  timeoutMs?: number;
}

export interface EquityClient {
  requestEquity(input: EquityInput): Promise<EquityResult>;
  dispose(): void;
}

interface PendingRequest {
  resolve: (result: EquityResult) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

function defaultWorkerFactory(): WorkerLike {
  const worker = new Worker(new URL('../workers/equity.worker.ts', import.meta.url), { type: 'module' });
  return worker as unknown as WorkerLike;
}

export function createEquityClient(options: EquityClientOptions = {}): EquityClient {
  const timeoutMs = options.timeoutMs ?? DEFAULT_EQUITY_TIMEOUT_MS;
  const worker = (options.workerFactory ?? defaultWorkerFactory)();
  let nextRequestId = 1;
  let disposed = false;
  const pending = new Map<number, PendingRequest>();

  const onMessage = (event: { data: unknown }): void => {
    const data = event.data as
      | { requestId?: unknown; ok?: unknown; result?: unknown; error?: unknown }
      | null
      | undefined;
    if (!data || typeof data !== 'object') return;
    const id = data.requestId;
    if (typeof id !== 'number') return;
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    clearTimeout(entry.timer);
    if (data.ok === true && data.result && typeof data.result === 'object') {
      entry.resolve(data.result as EquityResult);
    } else if (data.ok === false) {
      entry.reject(
        new EquityWorkerError(
          typeof data.error === 'string' ? data.error : 'Error desconocido del Worker de equity',
        ),
      );
    } else {
      entry.reject(new EquityWorkerError('Respuesta malformada del Worker de equity'));
    }
  };

  worker.addEventListener('message', onMessage);

  function requestEquity(input: EquityInput): Promise<EquityResult> {
    if (disposed) {
      return Promise.reject(new EquityWorkerError('Cliente de equity ya liberado (dispose)'));
    }
    const requestId = nextRequestId++;
    return new Promise<EquityResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (pending.delete(requestId)) {
          reject(new EquityTimeoutError(`Timeout de equity tras ${timeoutMs} ms (requestId ${requestId})`));
        }
      }, timeoutMs);
      pending.set(requestId, { resolve, reject, timer });
      try {
        worker.postMessage({ requestId, input });
      } catch (err) {
        clearTimeout(timer);
        pending.delete(requestId);
        reject(
          new EquityWorkerError(
            `No se pudo enviar el request al Worker: ${err instanceof Error ? err.message : String(err)}`,
          ),
        );
      }
    });
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    worker.removeEventListener('message', onMessage);
    for (const [id, entry] of pending) {
      clearTimeout(entry.timer);
      entry.reject(new EquityWorkerError('Cliente de equity liberado antes de recibir respuesta'));
      pending.delete(id);
    }
    worker.terminate();
  }

  return { requestEquity, dispose };
}
