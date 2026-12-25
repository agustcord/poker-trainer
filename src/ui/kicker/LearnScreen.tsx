// Aprender: las 17 lecciones (5 Kicker + 12 de R) en el mismo lector con mini reto de 3 opciones,
// progreso persistido en `lesson_progress` y acceso confinado a Desafíos (`ir-a-desafios`).

import { useRef, type ReactNode, type Ref } from 'react';
import { LESSONS, type Lesson } from '../../game/lessons';
import type { LessonProgressRecord } from '../../storage/types';
import { TESTID } from '../dataTestIds';
import { Icon } from './Icon';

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
  const totalMinutes = lessons.reduce((sum, l) => sum + l.minutes, 0);
  const nextLesson = lessons[(idx + 1) % lessons.length];
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleRetry = () => {
    onRetry(lesson.id);
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        optionRefs.current[0]?.focus();
      });
    }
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
            Entendé la idea. Probala en la mesa.
          </h1>
          <p className="screen-lede">
            Fundamentos de Hold&apos;em y curso completo explicados sin jerga innecesaria. Cada lección cierra
            con una pregunta y podés llevarla directo a la mesa o a Desafíos.
          </p>
        </div>
        <div className="screen-head__side">
          <span className="pill pill-good">
            {completedCount} de {lessons.length} completadas
          </span>
          <span className="pill pill-neutral">≈ {totalMinutes} min en total</span>
        </div>
      </div>

      <div className="session-banner" aria-label="Modo Desafíos por spots">
        <div>
          <b>Desafíos por spot:</b> situaciones concretas con sellos de procedencia, repaso espaciado (SRS) y
          práctica de tus fugas, separadas de la mesa libre.
        </div>
        <div className="session-banner__actions">
          <button
            type="button"
            className="btn btn-primary"
            data-testid={TESTID.irADesafios}
            onClick={onGoDesafios}
          >
            <Icon name="target" size={16} /> Ir a Desafíos
          </button>
        </div>
      </div>

      <div className="learn-grid">
        <div className="lesson-list" role="group" aria-label="Lista de lecciones">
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
                onClick={() => onSelect(l.id)}
              >
                <span className="lesson-num" aria-hidden="true">
                  {lDone ? <Icon name="check" size={15} /> : i + 1}
                </span>
                <span>
                  <span className="lesson-tab__title" style={{ display: 'block' }}>
                    {l.title}
                  </span>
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

        <article className="lesson-reader" aria-labelledby={`lesson-title-${lesson.id}`}>
          <div className="reader-top">
            <span className="reader-kicker">
              Lección {idx + 1} de {lessons.length} · {lesson.tag}
            </span>
            <span className={`pill ${isDone ? 'pill-good' : 'pill-paper'}`}>
              {isDone ? 'Completada' : 'En curso'}
            </span>
          </div>
          <h2 className="reader-title" id={`lesson-title-${lesson.id}`}>
            {lesson.title}
          </h2>
          <p className="reader-summary">{lesson.summary}</p>

          <div className="lesson-idea">
            <div className="lesson-idea__label">Idea clave</div>
            <p>{lesson.idea}</p>
          </div>

          <h3 className="reader-section-title">Cómo aplicarlo</h3>
          <ol className="lesson-steps">
            {lesson.steps.map((step, i) => (
              <li key={i}>
                <span className="step-num" aria-hidden="true">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <div className="lesson-example">
            <div className="lesson-example__label">Ejemplo en la mesa</div>
            <p>{lesson.example}</p>
          </div>
          <div className="lesson-mistake">
            <Icon name="info" size={17} />
            <div>
              <div className="lesson-mistake__label">Error típico</div>
              <p>{lesson.mistake}</p>
            </div>
          </div>

          <div className="quiz">
            <div className="quiz__head">
              <h3 className="quiz__title">Mini reto</h3>
              <span className={`pill ${isCorrect ? 'pill-good' : 'pill-paper'}`}>
                {answered ? (isCorrect ? 'Correcto' : 'Para revisar') : 'Una respuesta'}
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
                    marker = <Icon name="check" size={13} />;
                  } else if (i === picked) {
                    cls += ' is-wrong';
                    marker = <Icon name="fold" size={13} />;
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
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
            {answered && (
              <div className={`quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`} role="status">
                <div className="quiz-feedback__icon" aria-hidden="true">
                  <Icon name={isCorrect ? 'check' : 'info'} size={15} />
                </div>
                <div>
                  <div className="quiz-feedback__title">
                    {isCorrect ? '¡Bien! Respuesta correcta.' : 'Casi. Mirá el porqué.'}
                  </div>
                  <p className="quiz-feedback__text">{lesson.quiz.explain}</p>
                  {!isCorrect && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ marginTop: 9, borderColor: 'rgba(29,40,36,.28)', color: 'var(--ink)' }}
                      onClick={handleRetry}
                    >
                      <Icon name="restart" size={14} /> Probar de nuevo
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="reader-actions">
            <button type="button" className="btn btn-paper" onClick={() => onPractice(lesson.id)}>
              Practicar esta idea en la mesa <Icon name="arrow" size={16} />
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => onSelect(nextLesson.id)}>
              {idx === lessons.length - 1 ? 'Volver a la primera' : 'Siguiente lección'}{' '}
              <Icon name="chevron" size={15} />
            </button>
            <span className="reader-note">
              Guía de introducción con criterios heurísticos. La práctica real se hace jugando manos.
            </span>
          </div>
        </article>
      </div>
    </section>
  );
}
