// Curso de matemáticas del póker dentro de la pantalla Aprender (modo «Curso»):
// 8 módulos con la regla clave, teoría breve y ejercicios plegables cuyo desarrollo
// se revela al tocar. Reutiliza la grilla y el lector papel de las lecciones para que
// se sienta la misma pantalla y no un módulo aparte. Cada módulo se puede marcar como
// leído a mano: el estado queda en `lesson_progress` (flag `read`), se muestra en la
// pestaña y en el contador «N de M leídas», y al reabrir sin selección se retoma en el
// primer módulo todavía no leído — el mismo mecanismo del Curso inicial.

import { useState } from 'react';
import { COURSE_MODULES } from '../../content/course/mathCourse';
import { LESSONS } from '../../game/lessons';
import type { LessonProgressRecord } from '../../storage/types';
import { TESTID } from '../dataTestIds';
import { Icon } from './Icon';
import { displayTitle } from './model';

export interface MathCourseViewProps {
  /** Id del módulo activo; vacío o desconocido = retomada en el primero no leído. */
  activeId: string;
  onSelectModule: (moduleId: string) => void;
  /** Salta a la lección relacionada y vuelve al modo Lecciones. */
  onGoLesson: (lessonId: string) => void;
  /** Progreso por módulo; el flag `read` marca el módulo como leído. */
  progressMap: Readonly<Record<string, LessonProgressRecord>>;
  /** Alterna el marcado manual leída / no leída del módulo activo. */
  onToggleRead: (moduleId: string) => void;
}

export function MathCourseView({
  activeId,
  onSelectModule,
  onGoLesson,
  progressMap,
  onToggleRead,
}: MathCourseViewProps) {
  // Retomada: sin selección se abre el primer módulo todavía no leído; si ya están
  // todos, el primero. Se resuelve una sola vez al montar: marcar el módulo activo
  // como leído no debe saltar solo al siguiente (para avanzar está «Siguiente módulo»).
  const resume = COURSE_MODULES.find((m) => !progressMap[m.id]?.read) ?? COURSE_MODULES[0];
  const [resumeId] = useState(() => resume.id);
  const mod =
    COURSE_MODULES.find((m) => m.id === activeId) ??
    COURSE_MODULES.find((m) => m.id === resumeId) ??
    COURSE_MODULES[0];
  const idx = COURSE_MODULES.findIndex((m) => m.id === mod.id);
  const prev = idx > 0 ? COURSE_MODULES[idx - 1] : undefined;
  const next = idx < COURSE_MODULES.length - 1 ? COURSE_MODULES[idx + 1] : undefined;
  const linked = mod.linkedTo ? LESSONS.find((l) => l.id === mod.linkedTo) : undefined;
  const isRead = Boolean(progressMap[mod.id]?.read);
  const readCount = COURSE_MODULES.filter((m) => progressMap[m.id]?.read).length;

  return (
    <div className="learn-grid course-grid" data-testid={TESTID.cursoScreen}>
      <div className="lesson-list-wrap">
        <div className="course-progress" data-testid={TESTID.mathReadCount}>
          <span className="pill pill-good">
            {readCount} de {COURSE_MODULES.length} leídas
          </span>
        </div>
        <div className="lesson-list" role="group" aria-label="Lista de módulos del curso">
          {COURSE_MODULES.map((m) => {
            const active = m.id === mod.id;
            const mRead = Boolean(progressMap[m.id]?.read);
            return (
              <button
                key={m.id}
                type="button"
                data-testid={TESTID.courseModule}
                data-module-id={m.id}
                className={`lesson-tab ${active ? 'is-active' : ''} ${mRead ? 'is-done' : ''}`}
                aria-pressed={active}
                onClick={() => onSelectModule(m.id)}
              >
                <span className="lesson-num" aria-hidden="true">
                  {mRead ? <Icon name="check" size={15} /> : m.num}
                </span>
                <span>
                  <span className="lesson-tab__title">{m.title}</span>
                  <span className="lesson-tab__meta">
                    <span>Matemáticas</span>
                    <span className="dot" aria-hidden="true" />
                    <span>{m.minutes} min</span>
                    <span className="dot" aria-hidden="true" />
                    <span className={`lesson-tab__status ${mRead ? 'is-done' : 'is-todo'}`}>
                      {mRead ? 'Leída' : 'Pendiente'}
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <article className="lesson-reader course-reader" aria-labelledby={`course-title-${mod.id}`}>
        <div className="reader-top">
          <span className="reader-kicker">
            Módulo {mod.num} de {COURSE_MODULES.length} · Matemáticas
          </span>
          <span className="pill pill-paper">{mod.exercises.length} ejercicios</span>
        </div>
        <h2 className="reader-title" id={`course-title-${mod.id}`}>
          {mod.title}
        </h2>
        <p className="reader-summary">{mod.summary}</p>

        {mod.formula && (
          <section className="lesson-section" aria-label="La regla clave">
            <h3 className="lesson-section-title">La regla clave</h3>
            <div className="lesson-idea">
              <p>{mod.formula}</p>
            </div>
          </section>
        )}

        <section className="lesson-section" aria-label="En pocas palabras">
          <h3 className="lesson-section-title">En pocas palabras</h3>
          <div className="course-theory">
            {mod.theory.map((paragraph, i) => (
              <p key={i}>{paragraph}</p>
            ))}
          </div>
        </section>

        <section className="lesson-section" aria-label="Ejercicios">
          <h3 className="lesson-section-title">Ejercicios</h3>
          <p className="course-hint">Tocá cada ejercicio para ver el desarrollo.</p>
          <div className="course-exercises">
            {mod.exercises.map((ex, i) => (
              <details key={i} className="course-exercise" data-testid={`course-ejercicio-${i + 1}`}>
                <summary className="course-exercise__q">
                  <span className="step-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span>{ex.q}</span>
                </summary>
                <div className="course-answer">
                  {ex.a.map((line, j) => (
                    <p key={j} className={j === ex.a.length - 1 ? 'course-answer__final' : undefined}>
                      {line}
                    </p>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </section>

        <div className="reader-actions">
          <button
            type="button"
            data-testid={TESTID.mathToggleRead}
            className={`btn ${isRead ? 'btn-ghost' : 'btn-paper'}`}
            aria-pressed={isRead}
            onClick={() => onToggleRead(mod.id)}
          >
            <Icon name="check" size={15} />
            {isRead ? 'Marcar como no leída' : 'Marcar como leída'}
          </button>
          {linked && (
            <button type="button" className="btn btn-paper" onClick={() => onGoLesson(linked.id)}>
              Ir a la lección: {displayTitle(linked)} <Icon name="arrow" size={16} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!prev}
            onClick={() => prev && onSelectModule(prev.id)}
          >
            Módulo anterior
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!next}
            onClick={() => next && onSelectModule(next.id)}
          >
            Siguiente módulo <Icon name="chevron" size={15} />
          </button>
        </div>
      </article>
    </div>
  );
}
