// Aprender: lector visual de las 17 lecciones con orden fijo de secciones:
// idea clave → En la mesa (ejemplo con cartas y números) → paso a paso → error típico → mini-reto.
// Sin tarjetas anidadas dentro de tarjetas: las secciones se separan con espacio y divisores.

import { useRef, useState, type ReactNode, type Ref } from 'react';
import { codeToCard } from '../../game/deck';
import { fmt } from '../../game/format';
import { LESSONS, type Lesson } from '../../game/lessons';
import type { LessonProgressRecord } from '../../storage/types';
import { TESTID } from '../dataTestIds';
import { Icon } from './Icon';
import { IntroCourseView } from './IntroCourseView';
import { KickerCard } from './KickerCard';
import { MathCourseView } from './MathCourseView';
import { displayTitle } from './model';

function scrollBehavior(): ScrollBehavior {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth';
}

export interface LearnScreenProps {
  lessons?: readonly Lesson[];
  activeId: string;
  onSelect: (lessonId: string) => void;
  progressMap: Readonly<Record<string, LessonProgressRecord>>;
  answers: Readonly<Record<string, { picked: number }>>;
  onAnswer: (lessonId: string, index: number) => void;
  onRetry: (lessonId: string) => void;
  onPractice: (lessonId: string) => void;
  onGoDesafios: () => void;
  /** Alterna leída / no leída de una lección del curso inicial o de un módulo de
   *  matemáticas (flag `read` de `lesson_progress`, sin XP). */
  onToggleRead: (lessonId: string) => void;
  headingRef?: Ref<HTMLHeadingElement>;
}

export function LearnScreen({
  lessons = LESSONS,
  activeId,
  onSelect,
  progressMap,
  answers,
  onAnswer,
  onRetry,
  onPractice,
  onGoDesafios,
  onToggleRead,
  headingRef,
}: LearnScreenProps) {
  const lesson = lessons.find((l) => l.id === activeId) || lessons[0];
  const idx = lessons.findIndex((l) => l.id === lesson.id);
  const persisted = progressMap[lesson.id];
  const localAns = answers[lesson.id];
  const picked = localAns
    ? localAns.picked
    : persisted?.quizDone && persisted.quizCorrect
      ? lesson.quiz.answer
      : -1;
  const answered = picked >= 0;
  const isCorrect = answered && picked === lesson.quiz.answer;
  const isDone = Boolean(persisted?.quizCorrect) || isCorrect;
  const completedCount = lessons.filter(
    (l) => progressMap[l.id]?.quizCorrect || (answers[l.id]?.picked === l.quiz.answer),
  ).length;
  const nextLesson = lessons[(idx + 1) % lessons.length];
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const listRef = useRef<HTMLDivElement | null>(null);
  const readerRef = useRef<HTMLElement | null>(null);
  // Modo de la pantalla: las 17 lecciones, el curso inicial (capítulo 1, lecciones
  // de 10–15 min) o el curso de matemáticas (8 módulos). La grilla de lecciones se
  // oculta con `hidden` sin desmontarse: al volver se conserva la lección activa
  // y el scroll de la lista.
  const [mode, setMode] = useState<'lessons' | 'intro' | 'course'>('lessons');
  const [activeModuleId, setActiveModuleId] = useState('');
  const [activeIntroId, setActiveIntroId] = useState('');

  const setup = lesson.exampleSetup;
  const holeCards = setup ? setup.hole.map((code) => codeToCard(code)) : [];
  const boardCards = setup?.board ? setup.board.map((code) => codeToCard(code)) : [];
  const hasCompare = Boolean(setup && setup.winPct !== undefined && setup.neededPct !== undefined);
  const favorable =
    setup && setup.winPct !== undefined && setup.neededPct !== undefined
      ? setup.winPct >= setup.neededPct
      : false;

  const handleRetry = () => {
    onRetry(lesson.id);
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        optionRefs.current[0]?.focus();
      });
    }
  };

  // En ≤720px la lista de 17 lecciones empuja el lector ~1.400px hacia abajo:
  // al elegir una lección, acercamos el inicio del lector al viewport sin saltos bruscos
  // si el usuario pidió movimiento reducido.
  const handleSelectLesson = (lessonId: string) => {
    onSelect(lessonId);
    const reader = readerRef.current;
    if (reader && typeof reader.scrollIntoView === 'function') {
      reader.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    }
  };

  const handleBackToLearn = () => {
    const list = listRef.current;
    if (!list) return;
    list.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    const btn = list.querySelector<HTMLButtonElement>(`[data-lesson-id="${lesson.id}"]`);
    btn?.focus({ preventScroll: true });
  };

  const handleGoLesson = (lessonId: string) => {
    setMode('lessons');
    onSelect(lessonId);
    // El lector estaba oculto en modo Curso: esperamos al render para acercarlo al viewport.
    window.requestAnimationFrame(() => {
      readerRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    });
  };

  return (
    <section
      id="aprender"
      data-screen="aprender"
      data-testid={TESTID.pantallaAprender}
      className="screen"
      aria-labelledby="aprender-title"
    >
      <div className="screen-head">
        <div className="screen-head__text">
          <span className="eyebrow">Lecciones cortas</span>
          <h1 id="aprender-title" className="screen-title" tabIndex={-1} ref={headingRef}>
            Aprendé una idea y llevada a la mesa.
          </h1>
        </div>
        <div className="screen-head__side">
          <span className="pill pill-good">
            {completedCount} de {lessons.length} completadas
          </span>
        </div>
      </div>

      <div className="learn-modes" role="group" aria-label="Modo de la pantalla Aprender">
        <button
          type="button"
          data-testid={TESTID.modoLecciones}
          className={`learn-mode ${mode === 'lessons' ? 'is-active' : ''}`}
          aria-pressed={mode === 'lessons'}
          onClick={() => setMode('lessons')}
        >
          Lecciones
        </button>
        <button
          type="button"
          data-testid={TESTID.modoCursoInicial}
          className={`learn-mode ${mode === 'intro' ? 'is-active' : ''}`}
          aria-pressed={mode === 'intro'}
          onClick={() => setMode('intro')}
        >
          Curso inicial
        </button>
        <button
          type="button"
          data-testid={TESTID.modoCurso}
          className={`learn-mode ${mode === 'course' ? 'is-active' : ''}`}
          aria-pressed={mode === 'course'}
          onClick={() => setMode('course')}
        >
          Curso de matemáticas
        </button>
      </div>

      {mode === 'intro' && (
        <IntroCourseView
          activeId={activeIntroId}
          onSelectLesson={setActiveIntroId}
          progressMap={progressMap}
          onToggleRead={onToggleRead}
        />
      )}

      {mode === 'course' && (
        <MathCourseView
          activeId={activeModuleId}
          onSelectModule={setActiveModuleId}
          onGoLesson={handleGoLesson}
          progressMap={progressMap}
          onToggleRead={onToggleRead}
        />
      )}

      <div className="learn-grid" hidden={mode !== 'lessons'}>
        <div className="lesson-list-wrap">
          <div className="lesson-list" role="group" aria-label="Lista de lecciones" ref={listRef}>
            {lessons.map((l, i) => {
              const lDone = Boolean(progressMap[l.id]?.quizCorrect) || answers[l.id]?.picked === l.quiz.answer;
              const active = l.id === lesson.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  data-testid={TESTID.lessonTab}
                  data-lesson-id={l.id}
                  className={`lesson-tab ${active ? 'is-active' : ''} ${lDone ? 'is-done' : ''}`}
                  aria-pressed={active}
                  onClick={() => handleSelectLesson(l.id)}
                >
                  <span className="lesson-num" aria-hidden="true">
                    {lDone ? <Icon name="check" size={15} /> : i + 1}
                  </span>
                  <span>
                    <span className="lesson-tab__title">{displayTitle(l)}</span>
                    <span className="lesson-tab__meta">
                      <span>{l.tag}</span>
                      <span className="dot" aria-hidden="true" />
                      <span>{l.minutes} min</span>
                      <span className="dot" aria-hidden="true" />
                      <span className={`lesson-tab__status ${lDone ? 'is-done' : 'is-todo'}`}>
                        {lDone ? 'Hecha' : 'Pendiente'}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="lesson-desafios-link"
            data-testid={TESTID.irADesafios}
            onClick={onGoDesafios}
          >
            <Icon name="target" size={16} />
            <span>Ir a Desafíos por spots</span>
            <Icon name="chevron" size={15} />
          </button>
        </div>

        <article
          className="lesson-reader"
          aria-labelledby={`lesson-title-${lesson.id}`}
          ref={readerRef}
        >
          <div className="reader-top">
            <span className="reader-kicker">
              Lección {idx + 1} de {lessons.length} · {lesson.tag}
            </span>
            <span className={`pill ${isDone ? 'pill-good' : 'pill-paper'}`}>
              {isDone ? 'Completada' : 'En curso'}
            </span>
          </div>
          <h2 className="reader-title" id={`lesson-title-${lesson.id}`}>
            {displayTitle(lesson)}
          </h2>
          <p className="reader-summary">{lesson.summary}</p>
          <div className="reader-header-actions">
            <button type="button" className="btn btn-ghost reader-back-btn" onClick={handleBackToLearn}>
              Volver a Aprender
            </button>
            <button type="button" className="btn btn-paper" onClick={() => onPractice(lesson.id)}>
              Ir a practicar <Icon name="arrow" size={16} />
            </button>
          </div>

          <section className="lesson-section lesson-key-idea" aria-label="La idea clave">
            <h3 className="lesson-section-title">La idea clave</h3>
            <div className="lesson-idea">
              <p>{lesson.idea}</p>
            </div>
          </section>

          <section className="lesson-section lesson-example-section" aria-label="En la mesa">
            <h3 className="lesson-section-title">En la mesa (ejemplo)</h3>
            {setup && (
              <>
                <div className="lesson-felt" data-testid="lesson-example-visual">
                  <div className="lesson-hand-row">
                    <span className="lesson-felt-label">Tu mano</span>
                    <div className="lesson-cards-row lesson-hole-cards">
                      {holeCards.map((c, i) => (
                        <KickerCard key={`h-${i}`} card={c} size="xl" />
                      ))}
                    </div>
                  </div>
                  {boardCards.length > 0 && (
                    <div className="lesson-hand-row">
                      <span className="lesson-felt-label">Cartas comunes</span>
                      <div className="lesson-cards-row lesson-board-cards">
                        {boardCards.map((c, i) => (
                          <KickerCard key={`b-${i}`} card={c} size="xl" />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div className="lesson-data-pills">
                  <div className="lesson-pills-row">
                    <span className="lesson-pill">{`Bote: ${fmt(setup.pot)}`}</span>
                    <span className="lesson-pill">
                      {setup.toCall > 0 ? `Para igualar: ${fmt(setup.toCall)}` : 'Podés pasar gratis'}
                    </span>
                    {hasCompare && (
                      <>
                        <span className={`lesson-pill ${favorable ? 'is-good' : 'is-bad'}`}>
                          {`Tu probabilidad: ${setup.winPct}%`}
                        </span>
                        <span className={`lesson-pill ${favorable ? 'is-good' : 'is-bad'}`}>
                          {`Necesitás: ${setup.neededPct}%`}
                        </span>
                        <span className={`lesson-pill lesson-pill--verdict ${favorable ? 'is-good' : 'is-bad'}`}>
                          {favorable ? 'Conviene igualar' : 'Mejor no pagar'}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="lesson-teach-label">
                    <b>{setup.teachLabel}</b>
                  </p>
                </div>
              </>
            )}
            <p className="lesson-example-text">{lesson.example}</p>
          </section>

          <section className="lesson-section" aria-label="Paso a paso en la mesa">
            <h3 className="lesson-section-title">Paso a paso en la mesa</h3>
            <ol className="lesson-steps">
              {lesson.steps.map((step, i) => (
                <li key={i}>
                  <span className="step-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="lesson-step-text">{step}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="lesson-section lesson-mistake" aria-label="Error típico">
            <h3 className="lesson-section-title">Error típico</h3>
            <p className="lesson-mistake-text">{lesson.mistake}</p>
          </section>

          <section className="lesson-section quiz" aria-label="Mini-reto">
            <div className="quiz__head">
              <h3 className="lesson-section-title quiz__title">Mini-reto</h3>
              <span className={`pill ${isCorrect ? 'pill-good' : 'pill-paper'}`}>
                {answered ? (isCorrect ? 'Correcto' : 'Para revisar') : 'Elegí una opción'}
              </span>
            </div>
            <p className="quiz__q">{lesson.quiz.question}</p>
            <div className="quiz-options" role="group" aria-label="Opciones de respuesta">
              {lesson.quiz.options.map((opt, i) => {
                let cls = 'quiz-option';
                let marker: ReactNode = ['A', 'B', 'C'][i] || String(i + 1);
                if (answered) {
                  if (i === lesson.quiz.answer) {
                    cls += ' is-correct';
                    marker = <Icon name="check" size={14} />;
                  } else if (i === picked) {
                    cls += ' is-wrong';
                    marker = <Icon name="fold" size={14} />;
                  }
                }
                return (
                  <button
                    key={i}
                    ref={(el) => {
                      optionRefs.current[i] = el;
                    }}
                    type="button"
                    data-testid={`quiz-option-${i}`}
                    className={cls}
                    aria-disabled={answered ? 'true' : undefined}
                    onClick={() => {
                      if (!answered) onAnswer(lesson.id, i);
                    }}
                  >
                    <span className="quiz-option__letter" aria-hidden="true">
                      {marker}
                    </span>
                    <span className="quiz-option__text">{opt}</span>
                  </button>
                );
              })}
            </div>
            {answered && (
              <div className={`quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`} role="status">
                <div className="quiz-feedback__icon" aria-hidden="true">
                  <Icon name={isCorrect ? 'check' : 'info'} size={15} />
                </div>
                <div className="quiz-feedback__body">
                  <div className="quiz-feedback__title">
                    {isCorrect ? '¡Bien! Respuesta correcta.' : 'Casi. Mirá el porqué.'}
                  </div>
                  <p className="quiz-feedback__text">{lesson.quiz.explain}</p>
                  <button type="button" className="btn btn-ghost quiz-retry-btn" onClick={handleRetry}>
                    <Icon name="restart" size={15} /> Reintentar mini-reto
                  </button>
                </div>
              </div>
            )}
          </section>

          <div className="reader-actions">
            <button type="button" className="btn btn-paper" onClick={() => onPractice(lesson.id)}>
              Practicar esta idea en la mesa <Icon name="arrow" size={16} />
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => handleSelectLesson(nextLesson.id)}>
              {idx === lessons.length - 1 ? 'Volver a la primera' : 'Siguiente lección'}{' '}
              <Icon name="chevron" size={15} />
            </button>
          </div>
        </article>
      </div>
    </section>
  );
}
