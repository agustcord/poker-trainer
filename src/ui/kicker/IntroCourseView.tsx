// Curso inicial dentro de la pantalla Aprender (modo «Curso inicial»): el capítulo
// disponible con sus lecciones —cada una de 10 a 15 min—, idea clave, desarrollo por
// secciones, error típico y ejercicios plegables cuyo desarrollo se revela al tocar.
// Las lecciones planificadas pero todavía sin escribir aparecen deshabilitadas como
// «Próximamente». Reutiliza la grilla y el lector papel de las lecciones para que se
// sienta la misma pantalla, igual que el curso de matemáticas.

import {
  INTRO_CHAPTERS,
  INTRO_LESSONS,
  firstWrittenIntroLesson,
} from '../../content/course/introCourse';
import { TESTID } from '../dataTestIds';
import { Icon } from './Icon';

export interface IntroCourseViewProps {
  /** Id de la lección activa; vacío o no escrito = primera lección escrita. */
  activeId: string;
  onSelectLesson: (lessonId: string) => void;
}

export function IntroCourseView({ activeId, onSelectLesson }: IntroCourseViewProps) {
  const lesson =
    INTRO_LESSONS.find((l) => l.id === activeId && l.written) ?? firstWrittenIntroLesson();
  const chapter = INTRO_CHAPTERS.find((c) => c.num === lesson.chapter) ?? INTRO_CHAPTERS[0];
  const idx = chapter.lessons.findIndex((l) => l.id === lesson.id);
  const prev = idx > 0 && chapter.lessons[idx - 1].written ? chapter.lessons[idx - 1] : undefined;
  const next =
    idx < chapter.lessons.length - 1 && chapter.lessons[idx + 1].written
      ? chapter.lessons[idx + 1]
      : undefined;

  return (
    <div className="learn-grid course-grid" data-testid={TESTID.introCourseScreen}>
      <div className="lesson-list-wrap">
        <div className="lesson-list" role="group" aria-label="Lista de lecciones del curso inicial">
          {chapter.lessons.map((l) => {
            const active = l.id === lesson.id;
            return (
              <button
                key={l.id}
                type="button"
                data-testid={TESTID.introLesson}
                data-lesson-id={l.id}
                className={`lesson-tab ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                disabled={!l.written}
                onClick={() => l.written && onSelectLesson(l.id)}
              >
                <span className="lesson-num" aria-hidden="true">
                  {l.num}
                </span>
                <span>
                  <span className="lesson-tab__title">{l.title}</span>
                  <span className="lesson-tab__meta">
                    <span>Capítulo {l.chapter}</span>
                    <span className="dot" aria-hidden="true" />
                    <span>{l.written ? `${l.minutes} min` : 'Próximamente'}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <article className="lesson-reader course-reader" aria-labelledby={`intro-title-${lesson.id}`}>
        <div className="reader-top">
          <span className="reader-kicker">
            Capítulo {chapter.num} de {INTRO_CHAPTERS.length} · Lección {lesson.num} de{' '}
            {chapter.lessons.length} · Curso inicial
          </span>
          <span className="pill pill-paper">{lesson.minutes} min</span>
        </div>
        <h2 className="reader-title" id={`intro-title-${lesson.id}`}>
          {lesson.title}
        </h2>

        {lesson.idea && (
          <section className="lesson-section" aria-label="La idea clave">
            <h3 className="lesson-section-title">La idea clave</h3>
            <div className="lesson-idea">
              <p>{lesson.idea}</p>
            </div>
          </section>
        )}

        {(lesson.sections ?? []).map((section, i) => (
          <section key={i} className="lesson-section" aria-label={section.heading}>
            <h3 className="lesson-section-title">{section.heading}</h3>
            <div className="course-theory">
              {section.body.map((paragraph, j) => (
                <p key={j}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}

        {lesson.mistake && (
          <section className="lesson-section lesson-mistake" aria-label="Error típico">
            <h3 className="lesson-section-title">Error típico</h3>
            <p className="lesson-mistake-text">{lesson.mistake}</p>
          </section>
        )}

        {(lesson.exercises ?? []).length > 0 && (
          <section className="lesson-section" aria-label="Ejercicios">
            <h3 className="lesson-section-title">Ejercicios</h3>
            <p className="course-hint">Tocá cada ejercicio para ver el desarrollo.</p>
            {/* key por lección: al pasar a la siguiente, los <details> se recrean
                cerrados en vez de heredar el estado abierto de la lección anterior. */}
            <div className="course-exercises" key={lesson.id}>
              {(lesson.exercises ?? []).map((ex, i) => (
                <details key={i} className="course-exercise" data-testid={`intro-ejercicio-${i + 1}`}>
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
        )}

        {lesson.bridge && (
          <section className="lesson-section" aria-label="Para seguir">
            <h3 className="lesson-section-title">Para seguir</h3>
            <div className="course-theory">
              <p>{lesson.bridge}</p>
            </div>
          </section>
        )}

        <div className="reader-actions">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!prev}
            onClick={() => prev && onSelectLesson(prev.id)}
          >
            Lección anterior
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!next}
            onClick={() => next && onSelectLesson(next.id)}
          >
            Siguiente lección <Icon name="chevron" size={15} />
          </button>
        </div>
      </article>
    </div>
  );
}
