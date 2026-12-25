import { describe, it, expect } from 'vitest';
import {
  EquityTimeoutError,
  EquityWorkerError,
  createEquityClient,
  type WorkerLike,
} from '../../src/engine/equityClient';
import { evaluateEquity, type EquityInput, type EquityResult } from '../../src/engine/equity';
import { initEquityEngine } from '../../src/engine/equityBackend';
import { handleEquityRequest } from '../../src/workers/equity.worker';

class FakeWorker implements WorkerLike {
  posted: Array<{ requestId: number; input: EquityInput }> = [];
  listeners: Array<(ev: { data: unknown }) => void> = [];
  terminated = false;
  onPost?: (message: { requestId: number; input: EquityInput }, worker: FakeWorker) => void;

  postMessage(message: unknown): void {
    const msg = message as { requestId: number; input: EquityInput };
    this.posted.push(msg);
    this.onPost?.(msg, this);
  }
  addEventListener(type: 'message', listener: (ev: { data: unknown }) => void): void {
    if (type === 'message') this.listeners.push(listener);
  }
  removeEventListener(type: 'message', listener: (ev: { data: unknown }) => void): void {
    if (type === 'message') this.listeners = this.listeners.filter((l) => l !== listener);
  }
  terminate(): void {
    this.terminated = true;
  }
  emit(data: unknown): void {
    for (const l of [...this.listeners]) l({ data });
  }
}

const INPUT: EquityInput = {
  heroHand: ['As', 'Ah'],
  board: [],
  villainRange: 'KK',
  seed: 7,
  maxSimulations: 200,
};

const RESULT: EquityResult = {
  equity: 0.81,
  method: 'mc',
  samples: 200,
  ci95Low: 0.75,
  ci95High: 0.87,
  seed: 7,
};

describe('engine/equityClient — cliente promisificado del Worker', () => {
  it('envía requestId correlativo desde 1 y resuelve con el resultado del Worker', async () => {
    const fake = new FakeWorker();
    const client = createEquityClient({ workerFactory: () => fake, timeoutMs: 500 });
    fake.onPost = (msg, w) => {
      w.emit({ requestId: msg.requestId, ok: true, result: RESULT });
    };
    const first = await client.requestEquity(INPUT);
    const second = await client.requestEquity(INPUT);
    expect(first).toEqual(RESULT);
    expect(second).toEqual(RESULT);
    expect(fake.posted.map((m) => m.requestId)).toEqual([1, 2]);
    expect(fake.posted[0].input).toEqual(INPUT);
    client.dispose();
  });

  it('correlaciona respuestas fuera de orden por requestId', async () => {
    const fake = new FakeWorker();
    const client = createEquityClient({ workerFactory: () => fake, timeoutMs: 500 });
    const p1 = client.requestEquity(INPUT);
    const p2 = client.requestEquity({ ...INPUT, seed: 9 });
    expect(fake.posted).toHaveLength(2);
    fake.emit({ requestId: 2, ok: true, result: { ...RESULT, seed: 9 } });
    fake.emit({ requestId: 1, ok: true, result: RESULT });
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.seed).toBe(7);
    expect(r2.seed).toBe(9);
    client.dispose();
  });

  it('respuesta ok:false rechaza con EquityWorkerError', async () => {
    const fake = new FakeWorker();
    const client = createEquityClient({ workerFactory: () => fake, timeoutMs: 500 });
    fake.onPost = (msg, w) => w.emit({ requestId: msg.requestId, ok: false, error: 'rango vacío' });
    await expect(client.requestEquity(INPUT)).rejects.toBeInstanceOf(EquityWorkerError);
    await expect(client.requestEquity(INPUT)).rejects.toThrow('rango vacío');
    client.dispose();
  });

  it('timeout de seguridad rechaza con EquityTimeoutError sin colgar la UI', async () => {
    const fake = new FakeWorker();
    const client = createEquityClient({ workerFactory: () => fake, timeoutMs: 25 });
    const start = Date.now();
    await expect(client.requestEquity(INPUT)).rejects.toBeInstanceOf(EquityTimeoutError);
    expect(Date.now() - start).toBeLessThan(1000);
    // respuesta tardía tras timeout no rompe nada
    fake.emit({ requestId: 1, ok: true, result: RESULT });
    client.dispose();
  });

  it('respuesta malformada rechaza la petición pendiente con EquityWorkerError', async () => {
    const fake = new FakeWorker();
    const client = createEquityClient({ workerFactory: () => fake, timeoutMs: 500 });
    const pending = client.requestEquity(INPUT);
    fake.emit({ requestId: 1, ok: 'quizás' });
    await expect(pending).rejects.toBeInstanceOf(EquityWorkerError);
    client.dispose();
  });

  it('dispose termina el Worker, rechaza pendientes y bloquea nuevas peticiones', async () => {
    const fake = new FakeWorker();
    const client = createEquityClient({ workerFactory: () => fake, timeoutMs: 500 });
    const pending = client.requestEquity(INPUT);
    client.dispose();
    expect(fake.terminated).toBe(true);
    await expect(pending).rejects.toBeInstanceOf(EquityWorkerError);
    await expect(client.requestEquity(INPUT)).rejects.toBeInstanceOf(EquityWorkerError);
  });
});

describe('workers/equity.worker — handler puro', () => {
  it('responde { requestId, ok: true, result } igual a evaluateEquity(input)', async () => {
    await initEquityEngine();
    const input: EquityInput = {
      heroHand: ['As', 'Kd'],
      board: ['Kh', '7d', '2c', '9s', '3h'],
      villainRange: 'QQ,JJ',
      seed: 11,
      maxSimulations: 1000,
    };
    const response = await handleEquityRequest({ requestId: 7, input });
    expect(response.requestId).toBe(7);
    expect(response.ok).toBe(true);
    if (response.ok) {
      expect(response.result).toEqual(evaluateEquity(input));
    }
  });

  it('responde ok:false con error tipado para request inválido o rango vacío', async () => {
    const bad = await handleEquityRequest(null);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(typeof bad.error).toBe('string');
    const empty = await handleEquityRequest({
      requestId: 3,
      input: {
        heroHand: ['As', 'Ah'],
        board: ['Ad', 'Ac', '2s'],
        villainRange: 'AA',
        seed: 1,
        maxSimulations: 100,
      },
    });
    expect(empty.requestId).toBe(3);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error.length).toBeGreaterThan(0);
  });
});
