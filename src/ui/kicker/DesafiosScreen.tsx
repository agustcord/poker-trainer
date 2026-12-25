// Desafíos: confinamiento de los 408 spots del currículo, SRS y fugas detrás de #/aprender/desafios.
// Reutiliza `TableExercise` (que monta `FeedbackPanel` + `RunoutBox`) y `sessionController` sin
// modificar ni una sola regla del motor ni de los stores v1/v2. Sin azar global: selección determinista.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProfileId, Spot } from '../../domain/types';
import { fnv1a32 } from '../../engine/rng';
import { buildLeakDrillPlan, computeLeaks } from '../../progress/leaks';
import type { StoragePort } from '../../storage/types';
import { TESTID } from '../dataTestIds';
import {
  CURRICULUM,
  buildDrillRun,
  buildSrsRun,
  currentRunMode,
  currentRunSlot,
  describeLeak,
  drillProfileFor,
  dueSrsCards,
  loadAppState,
  markForReview,
  recordDecision,
  type AppState,
  type RunState,
} from '../sessionController';
import { TableExercise, type DecisionCommitPayload } from '../table/TableExercise';

export interface DesafiosScreenProps {
  storage: StoragePort;
  nowMs?: () => number;
  onBackToLearn: () => void;
  onGoPlay: () => void;
}

interface RunBuild {
  run: RunState;
  sourceLabel: string;
  sourceDetail: string;
}

function pickNextRun(
  state: AppState,
  nowMs: number,
  attempt: number,
  recentSpotIds: string[],
  carriedRecords: AppState['records'],
  seenSpotIds: Set<string>,
): RunBuild {
  // 1. Prioridad a tarjetas SRS vencidas (rotación de variante vía `pickReviewVariant` en `buildSrsRun`).
  const duePool = dueSrsCards(state, nowMs);
  if (duePool.length > 0) {
    const card = duePool[(attempt - 1) % duePool.length];
    const base = buildSrsRun(card, nowMs + attempt, CURRICULUM);
    return {
      run: { ...base, sessionRecords: [...carriedRecords] },
      sourceLabel: 'Repaso SRS',
      sourceDetail: `Tarjeta vencida del concepto ${card.conceptId}. Variante elegida por repaso espaciado.`,
    };
  }

  // 2. Si hay fugas detectadas en los últimos 30 días, drill dirigido de esa fuga.
  const leaksResult = computeLeaks(state.records, nowMs, CURRICULUM);
  const leak = leaksResult.leaks[0] ?? null;
  if (leak) {
    const plan = buildLeakDrillPlan(
      leak,
      CURRICULUM,
      recentSpotIds,
      fnv1a32(`${leak.leakGroupKey}:${attempt}`),
    );
    const spot: Spot | undefined = plan.find((s) => !seenSpotIds.has(s.id)) ?? plan[0];
    if (spot) {
      const label = describeLeak(leak);
      const base = buildDrillRun([spot], leak.leakGroupKey, label, drillProfileFor(leak), nowMs + attempt);
      return {
        run: { ...base, sessionRecords: [...carriedRecords] },
        sourceLabel: 'Fuga detectada',
        sourceDetail: `${label} · ${leak.suboptimal} de ${leak.n} decisiones recientes subóptimas.`,
      };
    }
  }

  // 3. Currículo completo (408 spots) en rotación determinista, sin repetir hasta agotar la vuelta.
  const spots = CURRICULUM.spots;
  const cursor = ((attempt - 1) * 37) % spots.length;
  let chosen: Spot | undefined = spots[cursor];
  for (let offset = 0; offset < spots.length; offset++) {
    const candidate = spots[(cursor + offset) % spots.length];
    if (!seenSpotIds.has(candidate.id)) {
      chosen = candidate;
      break;
    }
  }
  const fallbackProfile: ProfileId = chosen.allowedProfiles.includes('base') ? 'base' : chosen.initialProfile;
  const base = buildDrillRun([chosen], 'currículo', 'Desafío del currículo', fallbackProfile, nowMs + attempt);
  return {
    run: { ...base, sessionRecords: [...carriedRecords] },
    sourceLabel: 'Currículo completo',
    sourceDetail: `Spot ${chosen.id} · concepto ${chosen.conceptId}. Rotación determinista del banco completo.`,
  };
}

export function DesafiosScreen({
  storage,
  nowMs,
  onBackToLearn,
  onGoPlay,
}: DesafiosScreenProps) {
  const clockRef = useRef<() => number>(nowMs ?? (() => Date.now()));
  const clock = useCallback(() => clockRef.current(), []);

  const [appState, setAppState] = useState<AppState | null>(null);
  const appStateRef = useRef<AppState | null>(null);
  const [run, setRun] = useState<RunState | null>(null);
  const runRef = useRef<RunState | null>(null);
  const [source, setSource] = useState<{ label: string; detail: string }>({
    label: 'Desafíos',
    detail: 'Preparando próximo spot…',
  });
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const seenSpotIdsRef = useRef<Set<string>>(new Set());
  const recentSpotIdsRef = useRef<string[]>([]);
  const committingRef = useRef(false);

  const applyState = useCallback((next: AppState) => {
    appStateRef.current = next;
    setAppState(next);
  }, []);

  const applyRun = useCallback((next: RunState | null) => {
    runRef.current = next;
    setRun(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const loaded = await loadAppState(storage, clock());
        if (cancelled) return;
        applyState(loaded);
        const first = pickNextRun(loaded, clock(), 1, [], [], seenSpotIdsRef.current);
        seenSpotIdsRef.current.add(first.run.slots[0]?.spot.id ?? '');
        setSource({ label: first.sourceLabel, detail: first.sourceDetail });
        applyRun(first.run);
        setAttempt(1);
      } catch {
        if (!cancelled) setLoadError(true);
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [storage, clock, applyRun, applyState]);

  async function handleCommitDecision(payload: DecisionCommitPayload) {
    const currentRun = runRef.current;
    const state = appStateRef.current;
    if (!currentRun || !state || committingRef.current) return;
    const slot = currentRunSlot(currentRun);
    if (!slot) return;
    committingRef.current = true;
    try {
      const mode = currentRunMode(currentRun);
      const result = await recordDecision({
        state,
        storage,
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
      if (result.skippedScoring || !result.record) return;

      applyState(result.state);
      const record = result.record;
      applyRun({
        ...currentRun,
        committed: true,
        sessionRecords: [...currentRun.sessionRecords, record],
        attemptedSlotIndexes: currentRun.attemptedSlotIndexes.includes(slot.slotIndex)
          ? currentRun.attemptedSlotIndexes
          : [...currentRun.attemptedSlotIndexes, slot.slotIndex],
        srsReviewedConceptIds:
          mode === 'srs' && !currentRun.srsReviewedConceptIds.includes(slot.spot.conceptId)
            ? [...currentRun.srsReviewedConceptIds, slot.spot.conceptId]
            : currentRun.srsReviewedConceptIds,
      });
    } finally {
      committingRef.current = false;
    }
  }

  async function handleNext() {
    const currentRun = runRef.current;
    const state = appStateRef.current;
    if (!currentRun || !state || !currentRun.committed) return;
    const lastSpotId = currentRunSlot(currentRun)?.spot.id;
    if (lastSpotId) {
      recentSpotIdsRef.current = [lastSpotId, ...recentSpotIdsRef.current].slice(0, 12);
    }
    const nextAttempt = attempt + 1;
    // Recargar estado desde storage asegura leer `decision_log` / `srs_cards` ya persistidos.
    const fresh = await loadAppState(storage, clock());
    applyState(fresh);
    const next = pickNextRun(
      fresh,
      clock(),
      nextAttempt,
      recentSpotIdsRef.current,
      currentRun.sessionRecords,
      seenSpotIdsRef.current,
    );
    if (seenSpotIdsRef.current.size > 80) seenSpotIdsRef.current.clear();
    seenSpotIdsRef.current.add(next.run.slots[0]?.spot.id ?? '');
    setSource({ label: next.sourceLabel, detail: next.sourceDetail });
    applyRun(next.run);
    setAttempt(nextAttempt);
  }

  async function handleMarkReview() {
    const currentRun = runRef.current;
    const state = appStateRef.current;
    if (!currentRun || !state) return;
    const slot = currentRunSlot(currentRun);
    if (!slot) return;
    const result = await markForReview(
      storage,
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
    if (!currentRun || currentRun.committed) return;
    const slot = currentRunSlot(currentRun);
    if (!slot || !slot.spot.allowedProfiles.includes(profile)) return;
    applyRun({ ...currentRun, activeProfile: profile });
  }

  const activeSlot = run ? currentRunSlot(run) : null;
  const dueCount = appState ? dueSrsCards(appState, clock()).length : 0;

  return (
    <div className="desafios-scope" data-testid={TESTID.desafiosScreen} data-source={source.label}>
      <header className="desafios-header">
        <div className="desafios-header__top">
          <div>
            <h1 tabIndex={-1} id="desafios-heading">
              Desafíos
            </h1>
            <p>
              El banco completo de spots con feedback sellado, repaso espaciado y tandas por fuga. La
              experiencia principal está en Jugar; acá practicás situaciones puntuales.
            </p>
          </div>
          <div className="desafios-actions">
            <button
              type="button"
              className="desafios-btn"
              data-testid={TESTID.volverAprender}
              onClick={onBackToLearn}
            >
              ← Volver a Aprender
            </button>
            <button type="button" className="desafios-btn desafios-btn--primary" onClick={onGoPlay}>
              Ir a la mesa
            </button>
          </div>
        </div>
        <div className="desafios-status" aria-label="Estado de repaso y racha">
          <span>Tarjetas SRS vencidas: {dueCount}</span>
          <span aria-hidden="true">·</span>
          <span>Racha: {appState?.meta.streakState.currentStreak ?? 0} días</span>
          <span aria-hidden="true">·</span>
          <span>Decisiones en esta visita: {run?.sessionRecords.length ?? 0}</span>
        </div>
      </header>

      {loadError && (
        <div className="desafios-done" role="alert">
          <h2>No se pudo cargar el banco de desafíos</h2>
          <p>Volvé a Aprender o intentá de nuevo más tarde. Tus datos guardados no se tocaron.</p>
          <button type="button" className="desafios-btn desafios-btn--primary" onClick={onBackToLearn}>
            Volver a Aprender
          </button>
        </div>
      )}

      {!loadError && run && activeSlot && (
        <>
          <div className="desafios-source-banner">
            <strong>{source.label}</strong>
            <span>{source.detail}</span>
          </div>
          <TableExercise
            key={`${run.sessionId}:${activeSlot.spot.id}:${attempt}`}
            spot={activeSlot.spot}
            activeProfile={run.activeProfile}
            mode={currentRunMode(run)}
            microQuestion={null}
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
        </>
      )}

      {!loadError && (!run || !activeSlot) && (
        <p className="desafios-loading" role="status">
          Cargando desafío sellado…
        </p>
      )}

      <p className="desafios-note">
        Cada decisión muestra su sello de origen («Regla + probabilidad», «Regla» o «Ajuste direccional
        a un supuesto») y su desenlace de board real al pedirlo. Los desenlaces no cambian la nota de la
        decisión tomada.
      </p>
    </div>
  );
}
