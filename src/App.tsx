// Plan R4 (K2) — La aplicación principal es Kicker: arranca directo en Jugar con las 4 pestañas
// (Jugar, Revisar, Progreso, Aprender) y Desafíos confinados en `#/aprender/desafios`.
// Sin MapScreen ni OnboardingScreen en el camino alcanzable.
// Conserva intacta la rama lazy de `SpikePanel` cuando `?spike=1` (harness de benchmark de T1) y
// las props opcionales `storageOverride` e `initialNowMs` para tests deterministas.

import { Suspense, lazy } from 'react';
import type { StoragePort } from './storage/types';
import { KickerApp } from './ui/kicker/KickerApp';

const SpikePanel = lazy(() => import('./dev/SpikePanel'));

export interface AppProps {
  /** Storage inyectable para tests deterministas (por defecto, IndexedDB real). */
  storageOverride?: StoragePort;
  /** Reloj inyectable para tests deterministas (por defecto, `Date.now`). */
  initialNowMs?: () => number;
}

export default function App(props: AppProps = {}) {
  const showSpike =
    typeof window !== 'undefined' && window.location.search.includes('spike=1');
  if (showSpike) {
    return (
      <Suspense fallback={<p>Cargando panel Spike…</p>}>
        <SpikePanel />
      </Suspense>
    );
  }
  return <KickerApp storageOverride={props.storageOverride} initialNowMs={props.initialNowMs} />;
}
