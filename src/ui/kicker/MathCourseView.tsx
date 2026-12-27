// Curso de matemáticas del póker dentro de la pantalla Aprender (modo «Curso»):
// 8 módulos con la regla clave, teoría breve y ejercicios plegables cuyo desarrollo
// se revela al tocar. Reutiliza la grilla y el lector papel de las lecciones para que
// se sienta la misma pantalla y no un módulo aparte.

import { COURSE_MODULES } from '../../content/course/mathCourse';
import { LESSONS } from '../../game/lessons';
import { TESTID } from '../dataTestIds';
import { Icon } from './Icon';
import { displayTitle } from './model';

export interface MathCourseViewProps {
  /** Id del módulo activo; vacío = primero. */
  activeId: string;
  onSelectModule: (moduleId: string) => void;
  /** Salta a la lección relacionada y vuelve al modo Lecciones. */
  onGoLesson: (lessonId: string) => void;
}

export function MathCourseView({ activeId, onSelectModule, onGoLesson }: MathCourseViewProps) {
  const mod = COURSE_MODULES.find((m) => m.id === activeId) ?? COURSE_MODULES[0];
  const idx = COURSE_MODULES.findIndex((m) => m.id === mod.id);
  const prev = idx > 0 ? COURSE_MODULES[idx - 1] : undefined;
  const next = idx < COURSE_MODULES.length - 1 ? COURSE_MODULES[idx + 1] : undefined;
  const linked = mod.linkedTo ? LESSONS.find((l) => l.id === mod.linkedTo) : undefined;

  return (
    <div className="learn-grid course-grid" data-testid={TESTID.cursoScreen}>
      <div className="lesson-list-wrap">
        <div className="lesson-list" role="group" aria-label="Lista de módulos del curso">
          {COURSE_MODULES.map((m) => {
            const active = m.id === mod.id;
            return (
              <button
                key={m.id}
                type="button"
                data-testid={TESTID.courseModule}
                data-module-id={m.id}
                className={`lesson-tab ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => onSelectModule(m.id)}
              >
                <span className="lesson-num" aria-hidden="true">
                  {m.num}
                </span>
                <span>
                  <span className="lesson-tab__title">{m.title}</span>
                  <span className="lesson-tab__meta">
                    <span>Matemáticas</span>
                    <span className="dot" aria-hidden="true" />
                    <span>{m.minutes} min</span>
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
