// Curso inicial dentro de la pantalla Aprender (modo «Curso inicial»): los capítulos
// del curso —se eligen con chips en la columna de la derecha, junto al lector— y, para
// el capítulo activo, sus lecciones —cada una de 10 a 15 min—, idea clave, desarrollo
// por secciones, error típico y ejercicios plegables cuyo desarrollo se revela al
// tocar. Las lecciones planificadas pero todavía sin escribir aparecen deshabilitadas
// como «Próximamente».
// Cada lección escrita se puede marcar como leída a mano: el estado queda en
// `lesson_progress` (flag `read`), se muestra en la pestaña y en el contador del
// capítulo «N de M leídas», y al reabrir sin selección se retoma en la primera no
// leída del curso entero. Reutiliza la grilla y el lector papel de las lecciones para
// que se sienta la misma pantalla, igual que el curso de matemáticas.

import { useState } from 'react';
import {
  INTRO_CHAPTERS,
  INTRO_LESSONS,
  firstWrittenIntroLesson,
  getIntroLesson,
} from '../../content/course/introCourse';
import type { LessonProgressRecord } from '../../storage/types';
import { TESTID } from '../dataTestIds';
import { Icon } from './Icon';

export interface IntroCourseViewProps {
  /** Id de la lección activa; vacío o no escrito = primera lección escrita sin leer. */
  activeId: string;
  onSelectLesson: (lessonId: string) => void;
  /** Progreso por lección; el flag `read` marca la lección como leída. */
  progressMap: Readonly<Record<string, LessonProgressRecord>>;
  /** Alterna el marcado manual leída / no leída de la lección activa. */
  onToggleRead: (lessonId: string) => void;
}

export function IntroCourseView({
  activeId,
  onSelectLesson,
  progressMap,
  onToggleRead,
}: IntroCourseViewProps) {
  const written = INTRO_LESSONS.filter((l) => l.written);
  // Retomada: sin selección se abre la primera lección escrita que todavía no se
  // marcó como leída; si ya están todas, la primera del curso. Se resuelve una sola
  // vez al montar: marcar la lección activa como leída no debe saltar sola a la
  // siguiente (para avanzar está «Siguiente lección»). El contenido entra recién
  // después del arranque, así que el progreso ya está cargado en este punto.
  const resume = written.find((l) => !progressMap[l.id]?.read) ?? firstWrittenIntroLesson();
  const [resumeId] = useState(() => resume.id);
  const lesson =
    INTRO_LESSONS.find((l) => l.id === activeId && l.written) ??
    getIntroLesson(resumeId) ??
    resume;
  const isRead = Boolean(progressMap[lesson.id]?.read);
  const chapter = INTRO_CHAPTERS.find((c) => c.num === lesson.chapter) ?? INTRO_CHAPTERS[0];
  // El contador describe la lista que tiene arriba (las lecciones del capítulo que se
  // muestra), no el curso entero: así no cambia de denominador a medida que se escriben
  // capítulos nuevos.
  const chapterWritten = chapter.lessons.filter((l) => l.written);
  const chapterRead = chapterWritten.filter((l) => progressMap[l.id]?.read).length;
  // La navegación es lineal por el curso entero, cruzando capítulos: desde la última
  // lección escrita de un capítulo, «Siguiente lección» entra al primer escrito del
  // que sigue (y «Lección anterior» sale del revés), para que el lector no se quede
  // sin salida al cerrar un capítulo.
  const idx = written.findIndex((l) => l.id === lesson.id);
  const prev = idx > 0 ? written[idx - 1] : undefined;
  const next = idx >= 0 && idx < written.length - 1 ? written[idx + 1] : undefined;

  return (
    <div className="learn-grid course-grid intro-grid" data-testid={TESTID.introCourseScreen}>
      <div className="lesson-list-wrap">
        <div className="intro-progress" data-testid={TESTID.introReadCount}>
          <span className="pill pill-good">
            {chapterRead} de {chapterWritten.length} leídas
          </span>
        </div>
        <div className="lesson-list" role="group" aria-label="Lista de lecciones del curso inicial">
          {chapter.lessons.map((l) => {
            const active = l.id === lesson.id;
            const lRead = Boolean(progressMap[l.id]?.read);
            return (
              <button
                key={l.id}
                type="button"
                data-testid={TESTID.introLesson}
                data-lesson-id={l.id}
                className={`lesson-tab ${active ? 'is-active' : ''} ${lRead ? 'is-done' : ''}`}
                aria-pressed={active}
                disabled={!l.written}
                onClick={() => l.written && onSelectLesson(l.id)}
              >
                <span className="lesson-num" aria-hidden="true">
                  {lRead ? <Icon name="check" size={15} /> : l.num}
                </span>
                <span>
                  <span className="lesson-tab__title">{l.title}</span>
                  <span className="lesson-tab__meta">
                    <span>Capítulo {l.chapter}</span>
                    <span className="dot" aria-hidden="true" />
                    <span>{l.written ? `${l.minutes} min` : 'Próximamente'}</span>
                    {l.written && (
                      <>
                        <span className="dot" aria-hidden="true" />
                        <span className={`lesson-tab__status ${lRead ? 'is-done' : 'is-todo'}`}>
                          {lRead ? 'Leída' : 'Pendiente'}
                        </span>
                      </>
                    )}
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
            data-testid={TESTID.introToggleRead}
            className={`btn ${isRead ? 'btn-ghost' : 'btn-paper'}`}
            aria-pressed={isRead}
            onClick={() => onToggleRead(lesson.id)}
          >
            <Icon name="check" size={15} />
            {isRead ? 'Marcar como no leída' : 'Marcar como leída'}
          </button>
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
      {/* Selector de capítulo: columna propia a la derecha del lector (en pantallas
          angostas la grilla lo devuelve como fila arriba de la lista). Cada chip abre
          la primera lección escrita sin leer de ese capítulo (o la primera, si ya
          están todas leídas). */}
      <div className="intro-chapters" role="group" aria-label="Capítulos del curso inicial">
        {INTRO_CHAPTERS.map((c) => {
          const available = c.lessons.filter((l) => l.written);
          const target = available.find((l) => !progressMap[l.id]?.read) ?? available[0];
          const active = c.num === chapter.num;
          return (
            <button
              key={c.id}
              type="button"
              data-testid={TESTID.introChapter}
              data-chapter-id={c.id}
              className={`intro-chapter ${active ? 'is-active' : ''}`}
              aria-pressed={active}
              disabled={!target}
              onClick={() => {
                if (!active && target) onSelectLesson(target.id);
              }}
            >
              <span className="intro-chapter__num" aria-hidden="true">
                {c.num}
              </span>
              {c.title}
            </button>
          );
        })}
      </div>
    </div>
  );
}
