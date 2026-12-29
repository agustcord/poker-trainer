// KickerApp: shell principal de la aplicación (Plan R4 — superficie Kicker por defecto).
// - Arranca directo en Jugar sin onboarding bloqueante ni mapa de nodos.
// - 4 pestañas (Jugar, Revisar, Progreso, Aprender) + Desafíos confinados en #/aprender/desafios.
// - Motor determinista `src/game/session.ts` con animación NPC turno a turno (setTimeout limpio),
//   persistencia v2 (`sessionSnapshot`/`resumeSession` en kv_meta, `hand_log`, `session_log` y
//   `lesson_progress`), guardia anti-duplicados y `prefers-reduced-motion`.

import { useCallback, useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { COACH_DISCLAIMERS, getAdvice } from '../../game/coach';
import { fmt } from '../../game/format';
import { LESSONS } from '../../game/lessons';
import {
  createSession,
  generateSessionSeed,
  handLogOf,
  nextHand,
  npcActionFor,
  playHeroAction,
  resumeSession,
  sessionLogOf,
  sessionSnapshot,
  stepNpc,
  type SessionState,
} from '../../game/session';
import { HERO, SB, BB, START_STACK, type GameState, type PlayerAction } from '../../game/types';
import { getAppStorage } from '../../storage/db';
import { loadKickerSession, saveKickerSession } from '../../storage/kickerSession';
import { createMemoryStorage } from '../../storage/memoryAdapter';
import { ensureSchemaVersion } from '../../storage/migrations';
import type { HandLogRecord, LessonProgressRecord, StoragePort } from '../../storage/types';
import { TESTID } from '../dataTestIds';
import { loadAppState } from '../sessionController';
import { DesafiosScreen } from './DesafiosScreen';
import { Icon, type IconName } from './Icon';
import { LearnScreen } from './LearnScreen';
import {
  reviewHandFromLog,
  routeFromHash,
  hashForRoute,
  plainVisible,
  STREET_LABEL,
  type KickerRoute,
  type KickerTab,
  type ReviewHandItem,
} from './model';
import { PlayScreen } from './PlayScreen';
import { ProgressScreen } from './ProgressScreen';
import { ReviewScreen } from './ReviewScreen';
import { playSound, playSoundAfterResume, primeSounds, setSoundEnabled } from './sounds';

import '../../styles/kicker/tokens.css';
import '../../styles/kicker/fonts.css';
import '../../styles/kicker/shell.css';
import '../../styles/kicker/table.css';
import '../../styles/kicker/coach.css';
import '../../styles/kicker/screens.css';

export interface KickerAppProps {
  storageOverride?: StoragePort;
  initialNowMs?: () => number;
}

const NAV_ITEMS: ReadonlyArray<{
  id: KickerTab;
  label: string;
  icon: IconName;
  testId: string;
  ariaLabel: string;
}> = [
  { id: 'jugar', label: 'Jugar', icon: 'play', testId: TESTID.tabJugar, ariaLabel: 'Ir a Jugar en la mesa' },
  {
    id: 'revisar',
    label: 'Revisar',
    icon: 'review',
    testId: TESTID.tabRevisar,
    ariaLabel: 'Ir a Revisar manos jugadas',
  },
  {
    id: 'progreso',
    label: 'Progreso',
    icon: 'progress',
    testId: TESTID.tabProgreso,
    ariaLabel: 'Ir a Progreso, fugas y racha',
  },
  {
    id: 'aprender',
    label: 'Aprender',
    icon: 'learn',
    testId: TESTID.tabAprender,
    ariaLabel: 'Ir a Aprender lecciones y Desafíos',
  },
];

const ROUTE_CONTEXT: Record<KickerRoute, string> = {
  jugar: 'Mesa de práctica',
  revisar: 'Cuaderno de manos',
  progreso: 'Mapa de fugas',
  aprender: 'Aula del club',
  desafios: 'Banco de spots',
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function currentKeyOf(game: GameState): string {
  return `${game.id}:${game.street}:${game.log.length}`;
}

export function KickerApp({ storageOverride, initialNowMs }: KickerAppProps = {}) {
  const clockRef = useRef<() => number>(initialNowMs ?? (() => Date.now()));
  const clock = useCallback(() => clockRef.current(), []);

  const [storage, setStorage] = useState<StoragePort>(() => storageOverride ?? getAppStorage());
  const storageRef = useRef<StoragePort>(storage);

  const [booted, setBooted] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const sessionRef = useRef<SessionState | null>(null);

  const [handLogs, setHandLogs] = useState<HandLogRecord[]>([]);
  const savedHandKeysRef = useRef<Set<string>>(new Set());
  const [progressMap, setProgressMap] = useState<Record<string, LessonProgressRecord>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, { picked: number }>>({});
  const [activeLessonId, setActiveLessonId] = useState<string>(LESSONS[0].id);
  const [streak, setStreak] = useState<{ currentStreak: number; freezes: number }>({
    currentStreak: 0,
    freezes: 2,
  });
  const [hintKey, setHintKey] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [timerOn, setTimerOn] = useState(true);
  const [selectedHandId, setSelectedHandId] = useState<string | null>(null);

  const [route, setRoute] = useState<KickerRoute>(() =>
    typeof window !== 'undefined' ? routeFromHash(window.location.hash) : 'jugar',
  );
  const routeRef = useRef<KickerRoute>(route);
  const isInitialRouteRef = useRef(true);
  const [announcement, setAnnouncement] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const headingRefs = useRef<Partial<Record<KickerTab, HTMLHeadingElement | null>>>({});
  const dockTitleRef = useRef<HTMLHeadingElement | null>(null);

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const applySession = useCallback((next: SessionState) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  // --- Boot asíncrono: esquema v2, snapshot de sesión, hand_log y lesson_progress ---
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      let activeStorage = storageRef.current;
      try {
        await ensureSchemaVersion(activeStorage);
      } catch {
        activeStorage = createMemoryStorage();
        storageRef.current = activeStorage;
        setStorage(activeStorage);
        setStorageWarning(
          'Almacenamiento local no disponible en esta sesión; el progreso vive sólo en memoria.',
        );
      }

      let initialSession: SessionState;
      try {
        const snap = await loadKickerSession(activeStorage);
        initialSession = snap ? resumeSession(snap) : createSession({ seed: generateSessionSeed() });
      } catch {
        initialSession = createSession({ seed: generateSessionSeed() });
      }

      const storedLogs = await activeStorage.getAllHandLogs().catch(() => [] as HandLogRecord[]);
      const storedLessonProgress = await activeStorage
        .getAllLessonProgress()
        .catch(() => [] as LessonProgressRecord[]);
      const appState = await loadAppState(activeStorage, clock()).catch(() => null);

      if (cancelled) return;
      savedHandKeysRef.current = new Set(storedLogs.map((log) => log.handId));
      const orderedLogs = storedLogs.slice().sort((a, b) => a.handNumber - b.handNumber);
      setHandLogs(orderedLogs);
      setSelectedHandId(orderedLogs.length ? orderedLogs[orderedLogs.length - 1].handId : null);

      const pMap: Record<string, LessonProgressRecord> = {};
      for (const item of storedLessonProgress) pMap[item.lessonId] = item;
      setProgressMap(pMap);

      if (appState) {
        setStreak({
          currentStreak: appState.meta.streakState.currentStreak,
          freezes: appState.meta.streakState.freezes,
        });
      }

      applySession(initialSession);
      await saveKickerSession(activeStorage, sessionSnapshot(initialSession)).catch(() => undefined);
      if (cancelled) return;
      setBooted(true);
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [clock, applySession]);

  // --- Hash router liviano (#/jugar, #/revisar, #/progreso, #/aprender, #/aprender/desafios) ---
  useEffect(() => {
    if (window.location.hash === '' || window.location.hash === '#') {
      window.history.replaceState(null, '', hashForRoute(routeRef.current));
    }
    function syncFromLocation() {
      const next = routeFromHash(window.location.hash);
      routeRef.current = next;
      setRoute(next);
    }
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, []);

  const navigate = useCallback((next: KickerRoute) => {
    routeRef.current = next;
    setRoute(next);
    if (typeof window !== 'undefined') {
      const hash = hashForRoute(next);
      if (window.location.hash !== hash) {
        window.history.pushState(null, '', hash);
      }
    }
  }, []);

  // Foco programático al cambiar de pestaña (no roba el foco en el primer render).
  useEffect(() => {
    if (!booted) return;
    if (isInitialRouteRef.current) {
      isInitialRouteRef.current = false;
      return;
    }
    if (route === 'desafios') {
      const el = document.getElementById('desafios-heading');
      el?.focus({ preventScroll: true });
      return;
    }
    headingRefs.current[route]?.focus({ preventScroll: true });
  }, [route, booted]);

  // Refresco de racha cuando se entra a Progreso (puede haber subido en Desafíos).
  useEffect(() => {
    if (!booted || route !== 'progreso') return;
    let cancelled = false;
    void loadAppState(storageRef.current, clock())
      .then((state) => {
        if (cancelled) return;
        setStreak({
          currentStreak: state.meta.streakState.currentStreak,
          freezes: state.meta.streakState.freezes,
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [route, booted, clock]);

  // --- Persistencia de snapshot y cierre idempotente de mano en hand_log + session_log ---
  const game = session?.game ?? null;
  useEffect(() => {
    if (!booted || !session) return;
    const activeStorage = storageRef.current;
    void saveKickerSession(activeStorage, sessionSnapshot(session)).catch(() => undefined);

    if (session.game.phase !== 'complete') return;
    const log = handLogOf(session);
    if (!log) return;
    const record: HandLogRecord = { ...log, handId: `${session.sessionId}:${log.handId}` };
    if (savedHandKeysRef.current.has(record.handId)) return;
    // Marca síncrona antes del await: inmune a doble invocación de efectos y renders repetidos.
    savedHandKeysRef.current.add(record.handId);

    let cancelled = false;
    void (async () => {
      try {
        await activeStorage.putHandLog(record);
        await activeStorage.putSessionLog(sessionLogOf(session));
      } catch {
        // Si falla el disco, igual conservamos la mano en la vista actual de la sesión.
      }
      if (!cancelled) {
        setHandLogs((prev) =>
          prev.some((item) => item.handId === record.handId) ? prev : [...prev, record],
        );
        setSelectedHandId(record.handId);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [session, booted]);

  // --- Sonidos: preferencia persistida en kv_meta y registro perezoso al primer gesto ---
  useEffect(() => {
    let cancelled = false;
    storage
      .getMeta('kickerSoundOn')
      .then((val) => {
        if (cancelled) return;
        const on = typeof val === 'boolean' ? val : true;
        setSoundOn(on);
        setSoundEnabled(on);
      })
      .catch(() => undefined);
    primeSounds();
    return () => {
      cancelled = true;
    };
  }, [storage]);

  const handleToggleSound = useCallback(() => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    void storageRef.current.setMeta('kickerSoundOn', next).catch(() => undefined);
    if (next) playSoundAfterResume('click');
  }, [soundOn]);

  // --- Temporizador del héroe: preferencia persistida en kv_meta (`kickerTimerOn`, por defecto activo) ---
  useEffect(() => {
    let cancelled = false;
    storage
      .getMeta('kickerTimerOn')
      .then((val) => {
        if (cancelled) return;
        setTimerOn(typeof val === 'boolean' ? val : true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [storage]);

  const handleToggleTimer = useCallback(() => {
    const next = !timerOn;
    setTimerOn(next);
    void storageRef.current.setMeta('kickerTimerOn', next).catch(() => undefined);
  }, [timerOn]);

  // --- Turnos NPC animados uno a uno con setTimeout limpio y sonido por acción ---
  useEffect(() => {
    if (!booted || !session || !game) return;
    if (game.phase !== 'betting' || game.actor === HERO || game.actor === null) return;
    const delayMs = prefersReducedMotion() ? 30 : 1000;
    const timer = window.setTimeout(() => {
      const cur = sessionRef.current;
      if (cur && cur.game.phase === 'betting' && cur.game.actor !== HERO && cur.game.actor !== null) {
        const npcMove = npcActionFor(cur.game);
        const next = stepNpc(cur);
        playSound(npcMove.type === 'fold' ? 'fold' : npcMove.type === 'check' ? 'check' : 'chips');
        applySession(next);
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [session, booted, game, applySession]);

  // --- Sonidos de reparto / nuevo board / inicio de turno del héroe por transición de estado ---
  const prevGameSoundRef = useRef<{
    handId: string;
    communityLen: number;
    heroActiveTurn: boolean;
  } | null>(null);
  useEffect(() => {
    if (!booted || !session || !game) return;
    const heroActiveTurn = game.phase === 'betting' && game.actor === HERO;
    const prev = prevGameSoundRef.current;
    if (prev) {
      if (session.handId !== prev.handId) {
        playSound('deal');
      } else if (game.community.length > prev.communityLen) {
        playSound('deal');
      }
      if (heroActiveTurn && !prev.heroActiveTurn) {
        playSound('turn');
      }
    }
    prevGameSoundRef.current = {
      handId: session.handId,
      communityLen: game.community.length,
      heroActiveTurn,
    };
  }, [session, booted, game]);

  // --- Consejo memoizado: solo se muestra si el usuario pide pista; feedback desde session.decisions ---
  const heroTurn = Boolean(game && game.phase === 'betting' && game.actor === HERO);
  const busy = !booted || !game || (game.phase === 'betting' && game.actor !== HERO);
  const advice = useMemo(
    () => (game && heroTurn ? getAdvice(game, HERO) : null),
    [game, heroTurn],
  );
  const currentKey = game ? currentKeyOf(game) : '';
  const showHint = Boolean(heroTurn && advice && hintKey !== null && hintKey === currentKey);
  const lastDecision = session && session.decisions.length > 0 ? session.decisions[session.decisions.length - 1] : null;

  const handleAskHint = useCallback(() => {
    primeSounds();
    setHintKey(currentKey);
  }, [currentKey]);

  const handleHeroAction = useCallback(
    (action: PlayerAction) => {
      const cur = sessionRef.current;
      if (!cur || cur.game.phase !== 'betting' || cur.game.actor !== HERO) return;
      const next = playHeroAction(cur, action);
      if (next === cur) return;
      setHintKey(null);
      const decision = next.decisions[next.decisions.length - 1];
      if (next.decisions.length > cur.decisions.length && decision) {
        playSound(decision.verdict === 'acierto' ? 'win' : decision.verdict === 'ajuste' ? 'chips' : 'error');
        setAnnouncement(
          `Última jugada: ${plainVisible(decision.title)}. ${plainVisible(decision.takenLabel)}. ${plainVisible(decision.coachLine)}.`,
        );
      }
      applySession(next);
    },
    [applySession],
  );

  // Anuncio accesible de turno para lectores de pantalla (sin revelar consejo antes de actuar).
  useEffect(() => {
    if (!booted || !game || !session) return;
    if (game.phase === 'complete') {
      setAnnouncement(`Mano ${session.handNumber} terminada. Tus fichas: ${fmt(game.players[HERO].stack)}.`);
    } else if (heroTurn) {
      setAnnouncement(
        `Tu turno, etapa ${STREET_LABEL[game.street] || game.street}. Tus fichas ${fmt(game.players[HERO].stack)}. El coach analiza tu jugada cuando la hacés.`,
      );
    } else {
      setAnnouncement('Jugando los rivales. Esperá tu turno.');
    }
  }, [booted, game, session, heroTurn]);

  const handleNextHand = useCallback(() => {
    const cur = sessionRef.current;
    if (!cur || cur.game.phase !== 'complete') return;
    const next = nextHand(cur);
    setHintKey(null);
    applySession(next);
    navigate('jugar');
    if (dockTitleRef.current) dockTitleRef.current.focus({ preventScroll: true });
  }, [applySession, navigate]);

  const handleResetSession = useCallback(() => {
    const fresh = createSession({ seed: generateSessionSeed() });
    setHintKey(null);
    applySession(fresh);
    navigate('jugar');
    showToast(
      `Sesión reiniciada: mano 1, ${fmt(START_STACK)} fichas. El historial cerrado y tus lecciones se conservan.`,
    );
  }, [applySession, navigate, showToast]);

  const handleSelectLesson = useCallback((lessonId: string) => {
    setActiveLessonId(lessonId);
    const prev = progressMap[lessonId];
    const next: LessonProgressRecord = {
      lessonId,
      read: true,
      quizDone: prev?.quizDone ?? false,
      quizCorrect: prev?.quizCorrect ?? false,
    };
    setProgressMap((old) => ({ ...old, [lessonId]: next }));
    void storageRef.current.putLessonProgress(next).catch(() => undefined);
  }, [progressMap]);

  const handleAnswerLesson = useCallback((lessonId: string, index: number) => {
    const lesson = LESSONS.find((item) => item.id === lessonId);
    if (!lesson) return;
    const correct = index === lesson.quiz.answer;
    setQuizAnswers((old) => ({ ...old, [lessonId]: { picked: index } }));
    const record: LessonProgressRecord = {
      lessonId,
      read: true,
      quizDone: true,
      quizCorrect: correct,
    };
    setProgressMap((old) => ({ ...old, [lessonId]: record }));
    void storageRef.current.putLessonProgress(record).catch(() => undefined);
    setAnnouncement(correct ? 'Respuesta correcta. Lección completada.' : 'Respuesta incorrecta. Podés reintentar.');
  }, []);

  const handleRetryLesson = useCallback((lessonId: string) => {
    setQuizAnswers((old) => {
      const next = { ...old };
      delete next[lessonId];
      return next;
    });
    const record: LessonProgressRecord = {
      lessonId,
      read: true,
      quizDone: false,
      quizCorrect: false,
    };
    setProgressMap((old) => ({ ...old, [lessonId]: record }));
    void storageRef.current.putLessonProgress(record).catch(() => undefined);
  }, []);

  // Marcado manual «leída» de una lección del curso inicial o de un módulo de
  // matemáticas: alterna el flag `read` sin tocar el quiz ni XP (el contador de
  // Progreso filtra por `quizCorrect`).
  const handleToggleRead = useCallback((lessonId: string) => {
    const prev = progressMap[lessonId];
    const read = !prev?.read;
    const record: LessonProgressRecord = {
      lessonId,
      read,
      quizDone: prev?.quizDone ?? false,
      quizCorrect: prev?.quizCorrect ?? false,
    };
    setProgressMap((old) => ({ ...old, [lessonId]: record }));
    void storageRef.current.putLessonProgress(record).catch(() => undefined);
    setAnnouncement(read ? 'Lección marcada como leída.' : 'Lección marcada como no leída.');
  }, [progressMap]);

  const reviewHands: ReviewHandItem[] = useMemo(() => handLogs.map(reviewHandFromLog), [handLogs]);
  const progressHands = useMemo(
    () =>
      handLogs.map((log) => ({
        id: log.handId,
        handNo: log.handNumber,
        net: log.potDelta,
        decisions: log.decisions.map((d) => ({ verdict: d.verdict, leak: d.leak })),
      })),
    [handLogs],
  );
  const completedLessons = useMemo(
    () =>
      Object.values(progressMap)
        .filter((item) => item.quizCorrect)
        .map((item) => item.lessonId),
    [progressMap],
  );
  const accuracyPct = useMemo(() => {
    const all = progressHands.flatMap((h) => h.decisions);
    if (all.length === 0) return null;
    return Math.round((all.filter((d) => d.verdict === 'acierto').length / all.length) * 100);
  }, [progressHands]);

  const activeTabForNav: KickerTab = route === 'desafios' ? 'aprender' : route;
  const heroStackValue = game ? game.players[HERO].stack : START_STACK;

  function setHeadingRef(tab: KickerTab): (el: HTMLHeadingElement | null) => void {
    return (el) => {
      headingRefs.current[tab] = el;
    };
  }

  const headingRefFor = (tab: KickerTab): Ref<HTMLHeadingElement> => setHeadingRef(tab);

  return (
    <div className="kicker-app" data-testid="kicker-app" data-route={route}>
      <aside className="sidebar" aria-label="Barra lateral de Kicker">
        <a
          className="side-brand"
          href="#/jugar"
          aria-label="Kicker, ir a Jugar"
          onClick={(e) => {
            e.preventDefault();
            navigate('jugar');
          }}
        >
          <span className="brand-mark" aria-hidden="true">
            K
          </span>
          <span className="brand-text">
            <span className="brand-name">Kicker</span>
            <span className="brand-sub">Poker coach</span>
          </span>
        </a>

        <nav className="nav" aria-label="Navegación principal">
          <div className="nav-label" aria-hidden="true">
            Tu mesa
          </div>
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              className={`nav-link ${activeTabForNav === item.id ? 'is-active' : ''}`}
              href={hashForRoute(item.id)}
              data-testid={item.testId}
              aria-current={activeTabForNav === item.id ? 'page' : undefined}
              aria-label={item.ariaLabel}
              onClick={(e) => {
                e.preventDefault();
                playSound('click');
                navigate(item.id);
              }}
            >
              <span className="nav-icon" aria-hidden="true">
                <Icon name={item.icon} size={19} />
              </span>
              <span className="nav-text">{item.label}</span>
            </a>
          ))}
        </nav>

        <div className="side-foot" role="region" aria-label="Resumen de la sesión en curso">
          <div className="side-table">
            <div className="side-table__top">
              <span className="side-table__label">Tus fichas</span>
              <span className="live-dot">En mesa</span>
            </div>
            <div className="side-stack">
              {fmt(heroStackValue)}
              <small>fichas</small>
            </div>
            <div className="side-table__row">
              <span>Manos cerradas</span>
              <b>{handLogs.length}</b>
            </div>
            <div className="side-table__row">
              <span>Precisión</span>
              <b>{accuracyPct === null ? '—' : `${accuracyPct}%`}</b>
            </div>
          </div>
          <p className="side-disclaimer">
            Fichas de práctica, sin dinero real. {COACH_DISCLAIMERS.equity}
          </p>
        </div>
      </aside>

      <div className="main">
        <header className="topline" aria-label="Contexto de la mesa">
          <a
            className="mobile-brand"
            href="#/jugar"
            aria-label="Kicker, volver a Jugar"
            onClick={(e) => {
              e.preventDefault();
              navigate('jugar');
            }}
          >
            <span className="brand-mark" aria-hidden="true">
              K
            </span>
            <span>Kicker</span>
          </a>
          {route !== 'jugar' && (
            <div className="topline__context">
              <span>{ROUTE_CONTEXT[route]}</span>
              <span className="topline__dot" aria-hidden="true" />
              <span>
                Ciegas {fmt(SB)} / {fmt(BB)}
              </span>
            </div>
          )}
          <div className="topline__actions">
            <button
              type="button"
              className="timer-toggle"
              data-testid="timer-toggle"
              aria-pressed={timerOn}
              aria-label={timerOn ? 'Desactivar temporizador de turno' : 'Activar temporizador de turno'}
              title={timerOn ? 'Desactivar temporizador de turno' : 'Activar temporizador de turno'}
              onClick={handleToggleTimer}
            >
              <Icon name="clock" size={18} />
              <span>Temporizador</span>
            </button>
            <button
              type="button"
              className="sound-toggle"
              data-testid="sound-toggle"
              aria-pressed={soundOn}
              aria-label={soundOn ? 'Silenciar sonidos' : 'Activar sonidos'}
              title={soundOn ? 'Silenciar sonidos' : 'Activar sonidos'}
              onClick={handleToggleSound}
            >
              <Icon name={soundOn ? 'volume' : 'mute'} size={20} />
            </button>
          </div>
        </header>

        {storageWarning && (
          <p role="status" aria-live="polite" data-testid="storage-warning">
            {storageWarning}
          </p>
        )}

        {!booted || !session || !game ? (
          <main id="contenido-principal" aria-busy="true" aria-label="Cargando Kicker">
            <div className="panel kicker-surface" role="status" aria-live="polite">
              <p>Preparando tu mesa y tu cuaderno…</p>
            </div>
          </main>
        ) : route === 'desafios' ? (
          <div className="desafios-route">
            <DesafiosScreen
              storage={storage}
              nowMs={clock}
              onBackToLearn={() => navigate('aprender')}
              onGoPlay={() => navigate('jugar')}
            />
          </div>
        ) : (
          <main id="contenido-principal">
            <div className="kicker-surface">
              {route === 'jugar' && (
                <PlayScreen
                  game={game}
                  heroTurn={heroTurn}
                  busy={busy}
                  advice={advice}
                  lastDecision={lastDecision}
                  showHint={showHint}
                  timerOn={timerOn}
                  nowMs={clock}
                  onAskHint={handleAskHint}
                  onAction={handleHeroAction}
                  onNextHand={handleNextHand}
                  onReview={() => navigate('revisar')}
                  headingRef={headingRefFor('jugar')}
                  dockTitleRef={dockTitleRef}
                />
              )}
              {route === 'revisar' && (
                <ReviewScreen
                  hands={reviewHands}
                  selectedId={selectedHandId}
                  onSelect={setSelectedHandId}
                  onGoPlay={() => navigate('jugar')}
                  onResetSession={handleResetSession}
                  headingRef={headingRefFor('revisar')}
                />
              )}
              {route === 'progreso' && (
                <ProgressScreen
                  hands={progressHands}
                  completedLessons={completedLessons}
                  streak={streak}
                  onGoLesson={(lessonId) => {
                    setActiveLessonId(lessonId);
                    navigate('aprender');
                  }}
                  onGoPlay={() => navigate('jugar')}
                  onGoDesafios={() => navigate('desafios')}
                  onReset={handleResetSession}
                  headingRef={headingRefFor('progreso')}
                />
              )}
              {route === 'aprender' && (
                <LearnScreen
                  lessons={LESSONS}
                  activeId={activeLessonId}
                  onSelect={handleSelectLesson}
                  progressMap={progressMap}
                  answers={quizAnswers}
                  onAnswer={handleAnswerLesson}
                  onRetry={handleRetryLesson}
                  onPractice={() => {
                    navigate('jugar');
                    showToast('Practicá la idea en manos reales de tu sesión.');
                  }}
                  onGoDesafios={() => navigate('desafios')}
                  onToggleRead={handleToggleRead}
                  headingRef={headingRefFor('aprender')}
                />
              )}
            </div>
          </main>
        )}

        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>
        {toast && (
          <div className="toast" role="status" aria-live="polite">
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}

export default KickerApp;
