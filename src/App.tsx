// T7 (ani-frontend) — Aplicación real: carga asíncrona del estado, navegación por estado + hash,
// pantallas (Mapa, Repaso SRS, Progreso, Onboarding) y montaje de `TableExercise` en las rutas
// `lesson` y `drill`. Conserva intacta la rama lazy de `SpikePanel` cuando `?spike=1` (harness de
// benchmark de T1).
//
// Robustez: si IndexedDB no se puede abrir (modo privado, cuota, entorno sin indexedDB) se captura
// el error y se cae a `createMemoryStorage()` con un aviso no bloqueante; la app NUNCA queda en
// blanco. Props opcionales `storageOverride` e `initialNowMs` para tests deterministas.

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import './styles/screens.css';
import { TITLE_COPY } from './content/copy/rules.es';
import { UI_COPY } from './content/copy/ui.es';
import type { ProfileId, SrsRecord } from './domain/types';
import { fnv1a32 } from './engine/rng';
import { buildLeakDrillPlan, type LeakGroup } from './progress/leaks';
import { stepLessonReview } from './srs/reviewQueue';
import { getAppStorage } from './storage/db';
import { createMemoryStorage } from './storage/memoryAdapter';
import { ensureSchemaVersion } from './storage/migrations';
import type { StoragePort } from './storage/types';
import { TESTID } from './ui/dataTestIds';
import { defaultRoute, parseHash, routesEqual, toHash, type Route } from './ui/navigation';
import { MapScreen } from './ui/screens/MapScreen';
import { OnboardingScreen } from './ui/screens/OnboardingScreen';
import { ProgressScreen } from './ui/screens/ProgressScreen';
import { ReviewScreen } from './ui/screens/ReviewScreen';
import {
  CURRICULUM,
  buildDrillRun,
  buildReviewSlot,
  buildSrsRun,
  currentRunMode,
  currentRunSlot,
  describeLeak,
  drillProfileFor,
  dueSrsCards,
  finalizeLesson,
  loadAppState,
  markForReview,
  persistOnboarded,
  readOnboardedMirror,
  recordDecision,
  startLessonRun,
  type AppState,
  type RunState,
} from './ui/sessionController';
import { TableExercise, type DecisionCommitPayload } from './ui/table/TableExercise';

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
    // Rama heredada de T1: el harness de benchmark del Spike sigue vivo tal cual.
    return (
      <Suspense fallback={<p>Cargando panel Spike…</p>}>
        <SpikePanel />
      </Suspense>
    );
  }
  return <AppShell {...props} />;
}

function lessonTitle(lessonId: string | undefined): string {
  const lesson = CURRICULUM.lessons.find((item) => item.id === lessonId);
  if (!lesson) return '';
  return TITLE_COPY[lesson.titleCopyId] ?? lesson.titleCopyId;
}

function AppShell({ storageOverride, initialNowMs }: AppProps) {
  const clockRef = useRef<() => number>(initialNowMs ?? (() => Date.now()));
  const clock = useCallback(() => clockRef.current(), []);

  const [storage, setStorage] = useState<StoragePort>(() => storageOverride ?? getAppStorage());
  const storageRef = useRef<StoragePort>(storage);

  const [appState, setAppState] = useState<AppState | null>(null);
  const appStateRef = useRef<AppState | null>(null);
  const [run, setRun] = useState<RunState | null>(null);
  const runRef = useRef<RunState | null>(null);
  const [booted, setBooted] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>(() => {
    const parsed = typeof window !== 'undefined' ? parseHash(window.location.hash) : null;
    return parsed ?? defaultRoute(readOnboardedMirror());
  });
  const routeRef = useRef<Route>(route);
  const startingRef = useRef<string | null>(null);

  const applyState = useCallback((next: AppState) => {
    appStateRef.current = next;
    setAppState(next);
  }, []);

  const applyRun = useCallback((next: RunState | null) => {
    runRef.current = next;
    setRun(next);
  }, []);

  const navigate = useCallback(
    (next: Route) => {
      if (next.name !== 'lesson' && next.name !== 'drill') {
        applyRun(null);
      }
      routeRef.current = next;
      setRoute(next);
      if (typeof window !== 'undefined') {
        const hash = toHash(next);
        if (window.location.hash !== hash) {
          window.history.replaceState(null, '', hash);
        }
      }
    },
    [applyRun],
  );

  // --- Carga inicial (con caída a memoria si IndexedDB falla) ---
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      let activeStorage = storageRef.current;
      try {
        await ensureSchemaVersion(activeStorage);
        const loaded = await loadAppState(activeStorage, clock());
        if (cancelled) return;
        applyState(loaded);
        setBooted(true);
        const parsed = parseHash(window.location.hash);
        const target = parsed && loaded.meta.onboarded ? parsed : defaultRoute(loaded.meta.onboarded);
        routeRef.current = target;
        setRoute(target);
        window.history.replaceState(null, '', toHash(target));
      } catch {
        // IndexedDB inaccesible: la app sigue funcionando en memoria durante esta sesión.
        activeStorage = createMemoryStorage();
        storageRef.current = activeStorage;
        setStorage(activeStorage);
        const loaded = await loadAppState(activeStorage, clock());
        if (cancelled) return;
        applyState(loaded);
        setStorageWarning(
          'Almacenamiento local no disponible en esta sesión; el progreso se perderá al cerrar.',
        );
        setBooted(true);
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [applyState, clock]);

  // --- hashchange (back/forward del navegador) ---
  useEffect(() => {
    function handleHashChange() {
      const parsed = parseHash(window.location.hash);
      if (parsed && !routesEqual(parsed, routeRef.current)) {
        if (parsed.name !== 'lesson' && parsed.name !== 'drill') applyRun(null);
        routeRef.current = parsed;
        setRoute(parsed);
      }
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [applyRun]);

  // --- Arranque de corridas cuando la ruta es `lesson` o `drill` ---
  useEffect(() => {
    if (!booted) return;
    const state = appStateRef.current;
    if (!state) return;

    if (route.name === 'lesson') {
      const lessonId = route.lessonId;
      const current = runRef.current;
      if (current && current.kind === 'lesson' && current.lessonId === lessonId) return;
      const guard = `lesson:${lessonId}`;
      if (startingRef.current === guard) return;
      startingRef.current = guard;
      void (async () => {
        try {
          const result = await startLessonRun(storageRef.current, state, lessonId, clock());
          applyState(result.state);
          applyRun(result.run);
        } catch {
          navigate({ name: 'map' });
        } finally {
          if (startingRef.current === guard) startingRef.current = null;
        }
      })();
      return;
    }

    if (route.name === 'drill') {
      const leakKey = route.leakKey;
      const current = runRef.current;
      if (current && current.kind === 'drill' && current.leakKey === leakKey) return;
      const guard = `drill:${leakKey}`;
      if (startingRef.current === guard) return;
      startingRef.current = guard;
      const spots = route.spotIds
        .map((id) => CURRICULUM.spots.find((spot) => spot.id === id))
        .filter((spot): spot is NonNullable<typeof spot> => spot !== undefined);
      if (spots.length === 0) {
        startingRef.current = null;
        navigate({ name: 'progress' });
        return;
      }
      const drillRun = buildDrillRun(spots, leakKey, route.label, route.profile, clock());
      applyRun(drillRun);
      startingRef.current = null;
    }
  }, [booted, route, applyRun, applyState, clock, navigate]);

  // --- Commit de una decisión desde `TableExercise` ---
  async function handleCommitDecision(payload: DecisionCommitPayload) {
    const currentRun = runRef.current;
    const state = appStateRef.current;
    if (!currentRun || !state) return;
    const slot = currentRunSlot(currentRun);
    if (!slot) return;
    const mode = currentRunMode(currentRun);

    const result = await recordDecision({
      state,
      storage: storageRef.current,
      run: currentRun,
      spot: slot.spot,
      slotIndex: slot.slotIndex,
      profile: currentRun.activeProfile,
      mode,
      chosenButton: payload.button,
      elapsedMs: payload.elapsedMs,
      microQuestionResult: payload.microQuestionResult,
      nowMs: clock(),
    });
    // `fuera_de_arbol`: no guarda, no da XP, no toca SRS ni habilidad; el alumno reintenta o avanza.
    if (result.skippedScoring || !result.record) return;

    applyState(result.state);
    const record = result.record;
    const inReview = currentRun.phase === 'review';
    applyRun({
      ...currentRun,
      committed: true,
      sessionRecords: [...currentRun.sessionRecords, record],
      attemptedSlotIndexes:
        (mode === 'lesson' || mode === 'drill') &&
        !currentRun.attemptedSlotIndexes.includes(slot.slotIndex)
          ? [...currentRun.attemptedSlotIndexes, slot.slotIndex]
          : currentRun.attemptedSlotIndexes,
      srsReviewedConceptIds:
        mode === 'srs' && !currentRun.srsReviewedConceptIds.includes(slot.spot.conceptId)
          ? [...currentRun.srsReviewedConceptIds, slot.spot.conceptId]
          : currentRun.srsReviewedConceptIds,
      reviewAttempts: inReview
        ? {
            ...currentRun.reviewAttempts,
            [slot.conceptId]: (currentRun.reviewAttempts[slot.conceptId] ?? 0) + 1,
          }
        : currentRun.reviewAttempts,
      reviewLastVariant: inReview
        ? { ...currentRun.reviewLastVariant, [slot.conceptId]: slot.spot.id }
        : currentRun.reviewLastVariant,
    });
  }

  // --- «Siguiente decisión» ---
  async function handleNext() {
    const currentRun = runRef.current;
    const state = appStateRef.current;
    if (!currentRun || !state || !currentRun.committed) return;

    if (currentRun.phase === 'review') {
      const reviewSlot = currentRun.reviewSlot;
      if (!reviewSlot) return;
      const lastRecord = currentRun.sessionRecords[currentRun.sessionRecords.length - 1];
      const passed = lastRecord ? lastRecord.grade !== 'suboptimal' : true;
      const queue = stepLessonReview(currentRun.reviewQueue, reviewSlot.conceptId, passed);
      if (queue.length === 0) {
        applyRun({
          ...currentRun,
          reviewQueue: [],
          reviewSlot: null,
          committed: false,
          doneMessage: UI_COPY.actions.finishLessonReviewDone,
        });
        return;
      }
      const nextSlot = buildReviewSlot(currentRun, queue[0], CURRICULUM);
      applyRun({
        ...currentRun,
        reviewQueue: queue,
        reviewSlot: nextSlot,
        activeProfile: nextSlot.profile,
        committed: false,
      });
      return;
    }

    if (currentRun.phase === 'done') return;

    if (currentRun.kind === 'lesson') {
      if (currentRun.index + 1 < currentRun.slots.length) {
        const nextIndex = currentRun.index + 1;
        applyRun({
          ...currentRun,
          index: nextIndex,
          activeProfile: currentRun.slots[nextIndex].profile,
          committed: false,
        });
        return;
      }
      const lessonId = currentRun.lessonId ?? '';
      const finalized = await finalizeLesson({
        storage: storageRef.current,
        state,
        lessonId,
        sessionRecords: currentRun.sessionRecords,
        nowMs: clock(),
      });
      applyState(finalized.state);
      if (finalized.reviewQueue.length > 0) {
        const baseRun: RunState = { ...currentRun, reviewAttempts: {}, reviewLastVariant: {} };
        const reviewSlot = buildReviewSlot(baseRun, finalized.reviewQueue[0], CURRICULUM);
        applyRun({
          ...baseRun,
          phase: 'review',
          reviewQueue: finalized.reviewQueue,
          reviewSlot,
          activeProfile: reviewSlot.profile,
          committed: false,
          doneMessage: null,
        });
      } else {
        applyRun({
          ...currentRun,
          phase: 'done',
          reviewQueue: [],
          reviewSlot: null,
          committed: false,
          doneMessage: 'Lección completada sin errores en las decisiones principales.',
        });
      }
      return;
    }

    if (currentRun.kind === 'drill') {
      if (currentRun.index + 1 < currentRun.slots.length) {
        const nextIndex = currentRun.index + 1;
        applyRun({
          ...currentRun,
          index: nextIndex,
          activeProfile: currentRun.slots[nextIndex].profile,
          committed: false,
        });
        return;
      }
      applyRun({
        ...currentRun,
        phase: 'done',
        committed: false,
        doneMessage: 'Tanda de práctica completada.',
      });
      return;
    }

    // SRS: siguiente tarjeta vencida o vuelta a la lista (que mostrará el estado vacío).
    const remaining = dueSrsCards(appStateRef.current ?? state, clock()).filter(
      (card) => !currentRun.srsReviewedConceptIds.includes(card.conceptId),
    );
    const nextCard = remaining[0] ?? null;
    if (!nextCard) {
      applyRun(null);
      return;
    }
    const nextRun = buildSrsRun(nextCard, clock());
    applyRun({
      ...nextRun,
      srsReviewedConceptIds: currentRun.srsReviewedConceptIds,
      sessionRecords: currentRun.sessionRecords,
    });
  }

  async function handleMarkReview() {
    const currentRun = runRef.current;
    const state = appStateRef.current;
    if (!currentRun || !state) return;
    const slot = currentRunSlot(currentRun);
    if (!slot) return;
    const result = await markForReview(
      storageRef.current,
      state,
      currentRun,
      slot.spot.conceptId,
      clock(),
    );
    applyState(result.state);
    applyRun(result.run);
  }

  function handleToggleProfile(profile: ProfileId) {
    const currentRun = runRef.current;
    if (!currentRun) return;
    const slot = currentRunSlot(currentRun);
    if (!slot || !slot.spot.allowedProfiles.includes(profile)) return;
    applyRun({ ...currentRun, activeProfile: profile });
  }

  function handleExitReview() {
    const currentRun = runRef.current;
    if (!currentRun) return;
    if (currentRun.reviewQueue.length === 0) {
      navigate({ name: 'map' });
      return;
    }
    applyRun({
      ...currentRun,
      reviewQueue: [],
      reviewSlot: null,
      committed: false,
      doneMessage: 'Saliste del repaso. La lección ya quedó completada.',
    });
  }

  async function handleOnboardingFinish() {
    await persistOnboarded(storageRef.current);
    const state = appStateRef.current;
    if (state) applyState({ ...state, meta: { ...state.meta, onboarded: true } });
    navigate({ name: 'map' });
  }

  function handleStartDrill(leak: LeakGroup) {
    const state = appStateRef.current;
    if (!state) return;
    const recentSpotIds = state.records.slice(-12).map((record) => record.spotId);
    const spots = buildLeakDrillPlan(leak, CURRICULUM, recentSpotIds, fnv1a32(leak.leakGroupKey));
    navigate({
      name: 'drill',
      leakKey: leak.leakGroupKey,
      label: describeLeak(leak),
      spotIds: spots.map((spot) => spot.id),
      profile: drillProfileFor(leak),
    });
  }

  async function handleReload() {
    const reloaded = await loadAppState(storageRef.current, clock());
    applyState(reloaded);
  }

  function handleStartSrsCard(card: SrsRecord) {
    applyRun(buildSrsRun(card, clock()));
  }

  if (!booted || appState === null) {
    return (
      <div className="app-frame">
        <main className="app-shell">
          <p className="app-loading" role="status">
            Cargando progreso…
          </p>
        </main>
      </div>
    );
  }

  const nowValue = clock();
  const dueCards = dueSrsCards(appState, nowValue);
  const dueCount = dueCards.length;

  const activeSlot = run ? currentRunSlot(run) : null;
  const tableExercise =
    run && activeSlot ? (
      <TableExercise
        spot={activeSlot.spot}
        activeProfile={run.activeProfile}
        mode={currentRunMode(run)}
        microQuestion={run.phase === 'review' ? null : activeSlot.microQuestion}
        allowReviewButton
        onCommitDecision={(payload) => {
          void handleCommitDecision(payload);
        }}
        onNext={() => {
          void handleNext();
        }}
        onToggleProfile={handleToggleProfile}
        onMarkReview={() => {
          void handleMarkReview();
        }}
      />
    ) : null;

  let content: JSX.Element;

  if (route.name === 'onboarding') {
    content = <OnboardingScreen onFinish={handleOnboardingFinish} />;
  } else if (route.name === 'map') {
    content = (
      <MapScreen
        state={appState}
        dueCount={dueCount}
        onStartLesson={(lessonId) => navigate({ name: 'lesson', lessonId, mode: 'lesson' })}
        onNavigate={navigate}
      />
    );
  } else if (route.name === 'progress') {
    content = (
      <ProgressScreen
        state={appState}
        nowMs={nowValue}
        storage={storage}
        onStartDrill={handleStartDrill}
        onNavigate={navigate}
        onReload={handleReload}
      />
    );
  } else if (route.name === 'review_srs') {
    content = (
      <ReviewScreen
        state={appState}
        dueCount={dueCount}
        nextCard={dueCards[0] ?? null}
        dueCards={dueCards}
        onStartCard={handleStartSrsCard}
        onNavigate={navigate}
      >
        {run && run.kind === 'srs' ? (
          <div className="run-screen review-practice">
            <header className="run-header">
              <h1 className="run-header__title">{UI_COPY.srsReviewTitle}</h1>
              <p className="run-header__progress">
                {dueCount} {dueCount === 1 ? 'tarjeta vencida' : 'tarjetas vencidas'}
              </p>
            </header>
            {tableExercise}
          </div>
        ) : null}
      </ReviewScreen>
    );
  } else {
    // Rutas `lesson` y `drill`
    const isReviewPhase = run !== null && run.phase === 'review';
    const isDone = run !== null && run.phase === 'done';
    const runTitle =
      run && run.kind === 'lesson'
        ? lessonTitle(run.lessonId)
        : run && run.kind === 'drill'
          ? (run.label ?? 'Práctica dirigida')
          : '';
    const progressLabel =
      run && (run.kind === 'lesson' || run.kind === 'drill')
        ? `Decisión ${Math.min(run.index + 1, run.slots.length)} de ${run.slots.length}`
        : '';

    if (isReviewPhase && run) {
      const pending = run.reviewQueue.length;
      content = (
        <div className="run-screen" data-testid={TESTID.reviewLoopPanel} data-pending-count={pending}>
          <header className="run-header">
            <h1 className="run-header__title">{UI_COPY.reviewLoopTitle}</h1>
            <p className="run-header__progress">
              {pending === 0 ? 'Sin pendientes' : `Quedan ${pending}`}
            </p>
          </header>
          {pending === 0 || !run.reviewSlot ? (
            <section className="lesson-done">
              <p className="lesson-done__text">
                {run.doneMessage ?? UI_COPY.actions.finishLessonReviewDone}
              </p>
            </section>
          ) : (
            tableExercise
          )}
          <div className="run-actions">
            <button
              type="button"
              className="screen-button"
              data-testid={TESTID.btnExitReview}
              onClick={handleExitReview}
            >
              {UI_COPY.actions.exitReview}
            </button>
            {pending === 0 && (
              <button
                type="button"
                className="screen-button screen-button--primary"
                data-testid="review-loop-back-to-map"
                onClick={() => navigate({ name: 'map' })}
              >
                {UI_COPY.nav.map}
              </button>
            )}
          </div>
        </div>
      );
    } else if (isDone && run) {
      content = (
        <div className="run-screen" data-testid="lesson-done">
          <header className="run-header">
            <h1 className="run-header__title">{runTitle}</h1>
          </header>
          <section className="lesson-done">
            <p className="lesson-done__text">{run.doneMessage ?? 'Lección completada.'}</p>
          </section>
          <div className="run-actions">
            <button
              type="button"
              className="screen-button screen-button--primary"
              data-testid="lesson-done-map"
              onClick={() => navigate({ name: 'map' })}
            >
              {UI_COPY.nav.map}
            </button>
          </div>
        </div>
      );
    } else {
      content = (
        <div className="run-screen">
          <header className="run-header">
            <button
              type="button"
              className="screen-button screen-button--ghost"
              onClick={() => navigate({ name: 'map' })}
            >
              {UI_COPY.nav.map}
            </button>
            <h1 className="run-header__title">{runTitle}</h1>
            <p className="run-header__progress">{progressLabel}</p>
            {run && (run.kind === 'lesson' || run.kind === 'drill') && (
              <div className="step-bar" aria-hidden="true">
                {Array.from({ length: run.slots.length }, (_, index) => (
                  <span
                    key={index}
                    className={`step-bar__pip${
                      index < run.index
                        ? ' step-bar__pip--done'
                        : index === run.index
                          ? ' step-bar__pip--current'
                          : ''
                    }`}
                  />
                ))}
              </div>
            )}
          </header>
          {tableExercise ?? (
            <p className="app-loading" role="status">
              Cargando ejercicio…
            </p>
          )}
        </div>
      );
    }
  }

  return (
    <div className="app-frame">
      {storageWarning && (
        <p className="app-warning" role="status" data-testid="storage-warning">
          {storageWarning}
        </p>
      )}
      {content}
      {route.name !== 'onboarding' && (
        <nav className="bottom-nav" aria-label="Navegación principal">
          <button
            type="button"
            className={`bottom-nav__tab${route.name === 'map' ? ' bottom-nav__tab--active' : ''}`}
            data-testid={TESTID.navMap}
            aria-current={route.name === 'map' ? 'page' : undefined}
            onClick={() => navigate({ name: 'map' })}
          >
            {UI_COPY.nav.map}
          </button>
          <button
            type="button"
            className={`bottom-nav__tab${route.name === 'review_srs' ? ' bottom-nav__tab--active' : ''}`}
            data-testid={TESTID.navReview}
            aria-current={route.name === 'review_srs' ? 'page' : undefined}
            onClick={() => navigate({ name: 'review_srs' })}
          >
            {UI_COPY.nav.review}
            {dueCount > 0 && <span className="bottom-nav__badge">{dueCount}</span>}
          </button>
          <button
            type="button"
            className={`bottom-nav__tab${route.name === 'progress' ? ' bottom-nav__tab--active' : ''}`}
            data-testid={TESTID.navProgress}
            aria-current={route.name === 'progress' ? 'page' : undefined}
            onClick={() => navigate({ name: 'progress' })}
          >
            {UI_COPY.nav.progress}
          </button>
        </nav>
      )}
    </div>
  );
}
