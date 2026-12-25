import { useEffect, useRef, useState } from 'react';

interface SpikeWorkerStats {
  count: number;
  meanMs: number;
  p95Ms: number;
  maxMs: number;
  p95PostflopMs: number;
  preflopMcMeanMs: number;
  perSpotMs: number[];
  perSpotDetails: Array<{ index: number; street: string; ms: number; equity: number | null; method: string }>;
}

interface SpikeResultJson extends SpikeWorkerStats {
  userAgent: string;
  maxFrameGapMs: number;
  offlineOk: boolean;
  modeRecommendation: 'worker' | 'precomputed';
}

export default function SpikePanel() {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [frames, setFrames] = useState(0);
  const [result, setResult] = useState<SpikeResultJson | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const workerRef = useRef<Worker | null>(null);
  const rafRef = useRef<number | null>(null);
  const maxGapRef = useRef(0);
  const framesRef = useRef(0);
  const frameCounterRef = useRef<HTMLSpanElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      workerRef.current?.terminate();
    };
  }, []);

  function startRafMonitor() {
    let lastTime = performance.now();
    const startTime = lastTime;
    maxGapRef.current = 0;
    framesRef.current = 0;

    const tick = (now: number) => {
      const gap = now - lastTime;
      lastTime = now;
      if (gap > maxGapRef.current) maxGapRef.current = gap;
      framesRef.current += 1;
      if (frameCounterRef.current) {
        frameCounterRef.current.textContent = String(framesRef.current);
      }
      if (barRef.current) {
        const phase = ((now - startTime) % 1000) / 1000;
        barRef.current.style.transform = `translateX(${(phase * 100).toFixed(2)}%)`;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }

  function stopRafMonitor() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setFrames(framesRef.current);
  }

  function runSpike() {
    setRunning(true);
    setProgress(0);
    setResult(null);
    setError(null);
    setCopied(false);

    startRafMonitor();
    const worker = new Worker(new URL('./spike.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;

    worker.onmessage = (ev: MessageEvent) => {
      const data = ev.data as
        | { type: 'progress'; done: number; total: number }
        | { type: 'done'; stats: SpikeWorkerStats }
        | { type: 'error'; message: string };
      if (data.type === 'progress') {
        setProgress(Math.round((data.done / data.total) * 100));
      } else if (data.type === 'done') {
        stopRafMonitor();
        worker.terminate();
        workerRef.current = null;
        const maxFrameGapMs = maxGapRef.current;
        const sameOriginOnly = performance
          .getEntriesByType('resource')
          .every((e) => (e as PerformanceResourceTiming).name.startsWith(window.location.origin));
        const offlineOk = sameOriginOnly && typeof navigator.serviceWorker !== 'undefined';
        const modeRecommendation: 'worker' | 'precomputed' =
          data.stats.p95PostflopMs < 200 && maxFrameGapMs < 100 ? 'worker' : 'precomputed';
        setResult({
          userAgent: navigator.userAgent,
          ...data.stats,
          maxFrameGapMs,
          offlineOk,
          modeRecommendation,
        });
        setRunning(false);
      } else if (data.type === 'error') {
        stopRafMonitor();
        worker.terminate();
        workerRef.current = null;
        setError(data.message);
        setRunning(false);
      }
    };

    worker.onerror = (e: ErrorEvent) => {
      stopRafMonitor();
      worker.terminate();
      workerRef.current = null;
      setError(e.message || 'Error desconocido en spike.worker');
      setRunning(false);
    };

    worker.postMessage({ type: 'run' });
  }

  const jsonText = result ? JSON.stringify(result, null, 2) : '';

  function downloadJson() {
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spike-poker-rangeman.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function copyJson() {
    try {
      await navigator.clipboard.writeText(jsonText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className="app-shell" style={{ maxWidth: 720 }}>
      <h1>Spike poker-rangeman (30 spots en Worker)</h1>
      <p style={{ color: 'var(--muted)' }}>
        10 preflop MC (N=10.000) · 10 flop · 5 turn · 5 river exactos. La barra y el contador de frames deben seguir moviéndose durante el cálculo.
      </p>
      <button
        type="button"
        data-testid="run-spike"
        onClick={runSpike}
        disabled={running}
        style={{
          minHeight: 56,
          padding: '0.85rem 1.4rem',
          fontSize: '1.05rem',
          fontWeight: 700,
          borderRadius: 10,
          border: 'none',
          background: 'var(--accent)',
          color: '#052e16',
          cursor: running ? 'wait' : 'pointer',
        }}
      >
        {running ? `Corriendo… ${progress}%` : 'Correr Spike (30 spots)'}
      </button>

      <section aria-label="Indicador de animación" style={{ marginTop: 20, marginBottom: 20 }}>
        <div style={{ fontVariantNumeric: 'tabular-nums', marginBottom: 8 }}>
          Frames renderizados:{' '}
          <span ref={frameCounterRef}>{running ? frames : framesRef.current}</span>
          {running && ' (animando en hilo principal)'}
        </div>
        <div style={{ width: '100%', height: 16, overflow: 'hidden', background: 'var(--surface)', borderRadius: 8, border: '1px solid var(--border)' }}>
          <div ref={barRef} style={{ width: '25%', height: '100%', background: 'var(--accent-strong)', willChange: 'transform' }} />
        </div>
        <div style={{ marginTop: 6, fontSize: 14 }}>Progreso spots: {progress}%</div>
      </section>

      {error && (
        <pre role="alert" style={{ color: '#fca5a5', background: '#450a0a', padding: 12, borderRadius: 8, whiteSpace: 'pre-wrap' }}>
          {error}
        </pre>
      )}

      {result && (
        <section>
          <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
            <button type="button" onClick={downloadJson} style={{ minHeight: 48, padding: '0 16px' }}>
              Descargar JSON
            </button>
            <button type="button" onClick={copyJson} style={{ minHeight: 48, padding: '0 16px' }}>
              {copied ? 'Copiado' : 'Copiar JSON'}
            </button>
          </div>
          <pre data-testid="spike-result" style={{ overflowX: 'auto', background: 'var(--surface)', padding: 16, borderRadius: 10, fontSize: 13 }}>
            {jsonText}
          </pre>
        </section>
      )}
    </main>
  );
}
