// Sonidos locales de Kicker (Web Audio API, 100% offline desde public/sounds).
// - Cero efectos al importar: el AudioContext y la decodificación son perezosos y se disparan
//   tras un gesto real del usuario (pointerdown / keydown / click) o al llamar primeSounds().
// - Sin azar global, sin errores de consola y sin rechazos sin atrapar: ante fallo es no-op.

export type SoundName =
  | 'deal'
  | 'check'
  | 'chips'
  | 'fold'
  | 'win'
  | 'error'
  | 'turn'
  | 'click';

const SOUND_NAMES: readonly SoundName[] = [
  'deal',
  'check',
  'chips',
  'fold',
  'win',
  'error',
  'turn',
  'click',
];

const VOLUMES: Record<SoundName, number> = {
  deal: 0.5,
  check: 0.5,
  chips: 0.5,
  fold: 0.5,
  win: 0.45,
  error: 0.45,
  turn: 0.35,
  click: 0.35,
};

const MIN_INTERVAL_MS = 40;

type AudioContextConstructor = new () => AudioContext;

let ctx: AudioContext | null = null;
let loadingPromise: Promise<void> | null = null;
let soundEnabled = true;
const buffers = new Map<SoundName, AudioBuffer>();
const lastPlayedAt = new Map<SoundName, number>();
let unlockListenersAttached = false;

function resolveAudioContextCtor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function removeUnlockListeners(): void {
  if (typeof window === 'undefined' || !unlockListenersAttached) return;
  window.removeEventListener('pointerdown', onFirstGesture);
  window.removeEventListener('keydown', onFirstGesture);
  window.removeEventListener('click', onFirstGesture);
  unlockListenersAttached = false;
}

function ensureContext(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const Ctor = resolveAudioContextCtor();
    if (!Ctor) return null;
    ctx = new Ctor();
    attachUnlockListeners();
    return ctx;
  } catch {
    return null;
  }
}

function loadAllBuffers(audio: AudioContext): Promise<void> {
  if (loadingPromise) return loadingPromise;
  const base = import.meta.env.BASE_URL || './';
  loadingPromise = Promise.all(
    SOUND_NAMES.map(async (name) => {
      try {
        const res = await fetch(`${base}sounds/${name}.wav`);
        if (!res.ok) return;
        const bytes = await res.arrayBuffer();
        const decoded = await audio.decodeAudioData(bytes);
        buffers.set(name, decoded);
      } catch {
        // Asset faltante, offline sin precache o decode no soportado: silencio silencioso.
      }
    }),
  )
    .then(() => undefined)
    .catch(() => undefined);
  return loadingPromise;
}

function onFirstGesture(): void {
  try {
    const audio = ensureContext();
    if (!audio) {
      removeUnlockListeners();
      return;
    }
    removeUnlockListeners();
    if (audio.state === 'suspended') {
      void audio.resume().catch(() => undefined);
    }
    void loadAllBuffers(audio);
  } catch {
    // Nunca propagar errores de audio al loop de UI.
  }
}

function attachUnlockListeners(): void {
  if (typeof window === 'undefined' || unlockListenersAttached) return;
  unlockListenersAttached = true;
  window.addEventListener('pointerdown', onFirstGesture, { passive: true });
  window.addEventListener('keydown', onFirstGesture);
  window.addEventListener('click', onFirstGesture, { passive: true });
}

/**
 * Precarga buffers en segundo plano si ya hay contexto activo, o registra el desbloqueo
 * perezoso al primer gesto. Nunca crea AudioContext antes de una interacción del usuario.
 */
export function primeSounds(): void {
  try {
    if (!ctx) {
      attachUnlockListeners();
      return;
    }
    const audio = ensureContext();
    if (!audio) {
      attachUnlockListeners();
      return;
    }
    removeUnlockListeners();
    if (audio.state === 'suspended') {
      void audio
        .resume()
        .then(() => {
          if (audio.state === 'running') void loadAllBuffers(audio);
        })
        .catch(() => undefined);
    } else {
      void loadAllBuffers(audio);
    }
  } catch {
    // Silencioso por diseño.
  }
}

/**
 * Desbloquea el AudioContext tras un gesto real y reproduce un efecto encadenado a `resume()`.
 * Garantiza que el sonido suene después de que `ctx.state === 'running'` y de que los buffers
 * estén decodificados (clave en el primer toggle-on de `sound-toggle`). Nunca crea contexto
 * antes del gesto, nunca lanza excepciones y es no-op si el audio está deshabilitado o ausente.
 */
export function playSoundAfterResume(name: SoundName): void {
  try {
    if (!soundEnabled) return;
    const audio = ensureContext();
    if (!audio) return;
    removeUnlockListeners();
    const ready = audio.state === 'running' ? Promise.resolve() : audio.resume();
    void ready
      .then(() => loadAllBuffers(audio))
      .then(() => {
        if (audio.state === 'running') playSound(name);
      })
      .catch(() => undefined);
  } catch {
    // Silencioso por diseño.
  }
}

/** Reproduce un efecto si está habilitado, desbloqueado y decodificado. Jamás lanza errores. */
export function playSound(name: SoundName): void {
  try {
    if (!soundEnabled) return;
    const audio = ctx;
    if (!audio || audio.state !== 'running') return;
    const buffer = buffers.get(name);
    if (!buffer) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastPlayedAt.get(name) ?? -Infinity;
    if (now - prev < MIN_INTERVAL_MS) return;
    lastPlayedAt.set(name, now);

    const src = audio.createBufferSource();
    src.buffer = buffer;
    const gain = audio.createGain();
    gain.gain.value = VOLUMES[name] ?? 0.4;
    src.connect(gain);
    gain.connect(audio.destination);
    src.onended = () => {
      try {
        src.disconnect();
        gain.disconnect();
      } catch {
        // Ya desconectado.
      }
    };
    src.start(0);
  } catch {
    // Silencioso por diseño.
  }
}

export function setSoundEnabled(on: boolean): void {
  soundEnabled = Boolean(on);
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}
