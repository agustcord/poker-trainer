// T7 (ani-frontend) — Pantalla Mapa: racha, freezes, las 4 unidades con sus 12 lecciones en
// orden 1..12, desbloqueo secuencial (`lesson[k]` abierta si `lesson[k-1].completedCount >= 1`) y
// tarjeta de acceso rápido a Repaso SRS con conteo de vencidas.
//
// Jerarquía visual: 1) racha + estado de la ruta, 2) lista de lecciones (lo que el alumno viene a
// hacer), 3) acceso rápido al repaso. Sin scroll horizontal garantizado por CSS (`min-width: 0`,
// `overflow-wrap`, una sola columna).

import { TITLE_COPY } from '../../content/copy/rules.es';
import { UI_COPY } from '../../content/copy/ui.es';
import type { LessonDefinition } from '../../domain/types';
import { TESTID, lessonNodeTestId } from '../dataTestIds';
import type { Route } from '../navigation';
import { CURRICULUM, type AppState } from '../sessionController';

export interface MapScreenProps {
  state: AppState;
  dueCount: number;
  onStartLesson: (lessonId: string) => void;
  onNavigate: (route: Route) => void;
}

const UNIT_TITLES = UI_COPY.unitTitles as Record<string, string>;
const THEME_LABELS = UI_COPY.themeLabels as Record<string, string>;

interface UnitGroup {
  unitId: string;
  lessons: LessonDefinition[];
}

/** Agrupa las lecciones por `unitId` respetando el orden 1..12 del currículo. */
export function groupLessonsByUnit(lessons: LessonDefinition[]): UnitGroup[] {
  const ordered = [...lessons].sort((a, b) => a.order - b.order);
  const groups: UnitGroup[] = [];
  for (const lesson of ordered) {
    const last = groups[groups.length - 1];
    if (last && last.unitId === lesson.unitId) last.lessons.push(lesson);
    else groups.push({ unitId: lesson.unitId, lessons: [lesson] });
  }
  return groups;
}

/** Regla de desbloqueo §1.4: la primera siempre abierta; la siguiente, si la anterior se completó. */
export function isLessonUnlocked(lessons: LessonDefinition[], index: number, state: AppState): boolean {
  if (index <= 0) return true;
  const previous = lessons[index - 1];
  const entry = state.meta.lessonProgress[previous.id];
  return (entry?.completedCount ?? 0) >= 1;
}

export function MapScreen({ state, dueCount, onStartLesson, onNavigate }: MapScreenProps) {
  const ordered = [...CURRICULUM.lessons].sort((a, b) => a.order - b.order);
  const groups = groupLessonsByUnit(ordered);
  const { streakState } = state.meta;
  const orderIndexById = new Map(ordered.map((lesson, index) => [lesson.id, index]));
  const isCompleted = (lessonId: string): boolean =>
    (state.meta.lessonProgress[lessonId]?.completedCount ?? 0) >= 1;
  const currentLessonId = ordered.find(
    (lesson) =>
      isLessonUnlocked(ordered, orderIndexById.get(lesson.id) ?? 0, state) &&
      !isCompleted(lesson.id),
  )?.id;

  return (
    <main className="screen map-screen" data-testid={TESTID.mapScreen}>
      <header className="screen-header">
        <h1 className="screen-title">{UI_COPY.screenTitles.map}</h1>
        <dl className="streak-bar">
          <div className="streak-bar__item">
            <dt className="streak-bar__label">{UI_COPY.streakLabels.streak}</dt>
            <dd className="streak-bar__value" data-testid={TESTID.streakCount}>
              {streakState.currentStreak}
            </dd>
          </div>
          <div className="streak-bar__item">
            <dt className="streak-bar__label">{UI_COPY.streakLabels.freezes}</dt>
            <dd className="streak-bar__value" data-testid={TESTID.freezeCount}>
              {streakState.freezes}
            </dd>
          </div>
          <div className="streak-bar__item">
            <dt className="streak-bar__label">XP de avance</dt>
            <dd className="streak-bar__value">{state.meta.totalXp}</dd>
          </div>
        </dl>
        <details className="freeze-explainer">
          <summary className="freeze-explainer__summary">¿Cómo funcionan los Streak Freeze?</summary>
          <p className="freeze-explainer__body">{UI_COPY.streakLabels.freezeExplainer}</p>
        </details>
      </header>

      <nav className="unit-list" aria-label={UI_COPY.screenTitles.map}>
        {groups.map((group) => (
          <section key={group.unitId} className="unit-block" aria-label={UNIT_TITLES[group.unitId]}>
            <div className="unit-banner">
              <span className="unit-banner__flag" aria-hidden="true">
                {group.unitId.toUpperCase()}
              </span>
              <div className="unit-banner__body">
                <h2 className="unit-block__title">{UNIT_TITLES[group.unitId] ?? group.unitId}</h2>
                <p className="unit-banner__count">
                  {group.lessons.filter((lesson) => isCompleted(lesson.id)).length}/
                  {group.lessons.length} completadas
                </p>
              </div>
            </div>
            <ul className="lesson-list">
              {group.lessons.map((lesson) => {
                const index = orderIndexById.get(lesson.id) ?? 0;
                const unlocked = isLessonUnlocked(ordered, index, state);
                const completed = isCompleted(lesson.id);
                const title = TITLE_COPY[lesson.titleCopyId] ?? lesson.titleCopyId;
                return (
                  <li key={lesson.id} className="lesson-list__item">
                    <button
                      type="button"
                      className={`lesson-node${completed ? ' lesson-node--completed' : ''}`}
                      data-testid={lessonNodeTestId(lesson.id)}
                      data-unlocked={unlocked ? 'true' : 'false'}
                      data-completed={completed ? 'true' : 'false'}
                      data-current={lesson.id === currentLessonId ? 'true' : undefined}
                      disabled={!unlocked}
                      onClick={() => onStartLesson(lesson.id)}
                    >
                      <span className="lesson-node__order" aria-hidden="true">
                        {lesson.order}
                      </span>
                      <span className="lesson-node__body">
                        <span className="lesson-node__title">{title}</span>
                        <span className="lesson-node__meta">
                          {lesson.slots.length} decisiones ·{' '}
                          {THEME_LABELS[lesson.themeGroup] ?? lesson.themeGroup}
                        </span>
                        <span className="lesson-node__state">
                          {completed ? 'Completada' : unlocked ? 'Disponible' : 'Bloqueada'}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>

      <section className="review-quick" aria-label={UI_COPY.screenTitles.review}>
        <h2 className="review-quick__title">{UI_COPY.screenTitles.review}</h2>
        <p className="review-quick__count">
          {dueCount === 0
            ? UI_COPY.emptyStates.review
            : `Tenés ${dueCount} ${dueCount === 1 ? 'repaso pendiente' : 'repasos pendientes'} para hoy.`}
        </p>
        <button
          type="button"
          className="screen-button screen-button--primary"
          data-testid="review-quick-access"
          onClick={() => onNavigate({ name: 'review_srs' })}
        >
          {UI_COPY.nav.review}
        </button>
      </section>
    </main>
  );
}
