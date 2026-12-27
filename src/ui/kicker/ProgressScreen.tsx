// Progreso: KPIs de manos reales, las 4 fugas con lección sugerida, balance por mano,
// racha/protectores de src/progress, estrellas por veredicto y ruta de aprendizaje.

import type { Ref } from 'react';
import { LEAKS } from '../../game/coach';
import { starsForVerdict } from '../../game/coach';
import { KICKER_LESSONS, LESSONS } from '../../game/lessons';
import { fmtBB, signed } from '../../game/format';
import type { LeakKey, Verdict } from '../../game/types';
import { TESTID } from '../dataTestIds';
import { Icon } from './Icon';
import { displayTitle, LEAK_LABEL_PLAIN, LEAK_TEXT_PLAIN, netClass } from './model';

export interface StreakSummary {
  currentStreak: number;
  freezes: number;
}

export interface ProgressScreenProps {
  hands: readonly { id: string; handNo: number; net: number; decisions: { verdict: Verdict; leak: LeakKey | null }[] }[];
  completedLessons: readonly string[];
  streak: StreakSummary;
  onGoLesson: (lessonId: string) => void;
  onGoPlay: () => void;
  onGoDesafios: () => void;
  onReset: () => void;
  headingRef?: Ref<HTMLHeadingElement>;
}

const ALL_LEAK_KEYS: readonly LeakKey[] = ['Pot odds', 'Valor perdido', 'Fold de más', 'Farol sin plan'];

export function ProgressScreen({
  hands,
  completedLessons,
  streak,
  onGoLesson,
  onGoPlay,
  onGoDesafios,
  onReset,
  headingRef,
}: ProgressScreenProps) {
  const decisions = hands.flatMap((h) => h.decisions);
  const countGood = decisions.filter((d) => d.verdict === 'acierto').length;
  const countMid = decisions.filter((d) => d.verdict === 'ajuste').length;
  const errors = decisions.filter((d) => d.verdict === 'error');
  const accuracy = decisions.length ? Math.round((countGood / decisions.length) * 100) : null;
  const leakCounts: Record<string, number> = {};
  for (const e of errors) {
    if (e.leak) leakCounts[e.leak] = (leakCounts[e.leak] || 0) + 1;
  }
  const leakTypesCount = ALL_LEAK_KEYS.filter((k) => (leakCounts[k] ?? 0) > 0).length;
  const leakRows = ALL_LEAK_KEYS.map((key) => ({
    key,
    count: leakCounts[key] ?? 0,
    label: LEAK_LABEL_PLAIN[key] ?? LEAKS[key].label,
    text: LEAK_TEXT_PLAIN[key] ?? LEAKS[key].text,
    lesson: LEAKS[key].lesson,
  })).sort((a, b) => b.count - a.count);
  const maxLeak = Math.max(1, ...leakRows.map((l) => l.count));
  const net = hands.reduce((sum, h) => sum + h.net, 0);
  const lastHands = hands.slice(-8);
  const maxAbs = Math.max(1, ...lastHands.map((h) => Math.abs(h.net)));
  // En el orden en que el lector las presenta (LESSONS), no en el orden de definición.
  const pathLessons = LESSONS.filter((lesson) => lesson.source === 'kicker');
  const doneCount = pathLessons.filter((l) => completedLessons.includes(l.id)).length;
  const pathPct = Math.round((doneCount / pathLessons.length) * 100);
  const totalStars = decisions.reduce((sum, d) => sum + starsForVerdict(d.verdict), 0);

  return (
    <section
      id="progreso"
      data-screen="progreso"
      data-testid={TESTID.pantallaProgreso}
      className="screen"
      aria-labelledby="progreso-title"
    >
      <div className="screen-head">
        <div className="screen-head__text">
          <span className="eyebrow">Tu progreso</span>
          <h1 id="progreso-title" className="screen-title" tabIndex={-1} ref={headingRef}>
            Lo que hacés bien y lo que se repite.
          </h1>
          <p className="screen-lede">
            Métricas de tus manos reales guardadas: precisión de tus decisiones, balance de fichas y las fugas
            que el coach va marcando.
          </p>
        </div>
        <div className="screen-head__side">
          <button
            type="button"
            className="btn btn-ghost"
            data-testid={TESTID.reiniciarSesion}
            onClick={onReset}
          >
            <Icon name="restart" size={15} /> Reiniciar sesión
          </button>
          <span className="pill pill-neutral">Datos reales guardados</span>
        </div>
      </div>

      <div className="session-banner" aria-label="Racha, protectores y estrellas">
        <div>
          <b>Racha activa:</b> <span data-testid={TESTID.streakCount}>{streak.currentStreak}</span> días ·{' '}
          <b>Protectores:</b> <span data-testid={TESTID.freezeCount}>{streak.freezes}</span> (máximo 2) ·{' '}
          <b>Estrellas por decisión:</b> {totalStars} ★
        </div>
        <div className="session-banner__actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onGoDesafios}>
            <Icon name="target" size={14} /> Entrenar fugas en Desafíos
          </button>
        </div>
      </div>

      <div className="kpi-grid" data-testid="kpi-grid">
        <div className="kpi kpi--paper">
          <div className="kpi__label">Manos completadas</div>
          <div className="kpi__value">
            {hands.length} <small>manos</small>
          </div>
          <div className="kpi__sub">
            {decisions.length > 0
              ? decisions.length === 1
                ? '1 decisión registrada por el coach.'
                : `${decisions.length} decisiones registradas por el coach.`
              : 'Cerrá una mano para empezar a medir.'}
          </div>
          {hands.length > 0 && (
            <div className="kpi__spark" aria-hidden="true">
              {hands.slice(-12).map((h, i) => (
                <i key={h.id || i} className={h.net >= 0 ? 'on' : ''} style={{ height: '65%' }} />
              ))}
            </div>
          )}
        </div>
        <div className="kpi">
          <div className="kpi__label">Precisión del coach</div>
          <div className="kpi__value">{accuracy === null ? '—' : `${accuracy}%`}</div>
          <div className="kpi__sub">
            {decisions.length > 0
              ? `${countGood} acierto${countGood === 1 ? '' : 's'} · ${countMid} ajuste${countMid === 1 ? '' : 's'} · ${errors.length} error${errors.length === 1 ? '' : 'es'}`
              : 'Sin decisiones todavía.'}
          </div>
        </div>
        <div className="kpi">
          <div className="kpi__label">Balance de práctica</div>
          <div className={`kpi__value ${netClass(net)}`}>
            {signed(net)} <small>fichas</small>
          </div>
          <div className="kpi__sub">
            {hands.length > 0
              ? `${fmtBB(net)} en ${hands.length} mano${hands.length === 1 ? '' : 's'} cerrada${hands.length === 1 ? '' : 's'}.`
              : 'Sin manos cerradas todavía.'}
          </div>
        </div>
        <div className="kpi">
          <div className="kpi__label">Fugas detectadas</div>
          <div className="kpi__value">
            {leakTypesCount} <small>tipos</small>
          </div>
          <div className="kpi__sub">
            {errors.length > 0
              ? `${errors.length} error${errors.length === 1 ? '' : 'es'} marcado${errors.length === 1 ? '' : 's'} en total.`
              : 'Sin errores marcados por ahora.'}
          </div>
        </div>
      </div>

      <div className="progress-grid">
        <section className="panel" aria-labelledby="leaks-title">
          <div className="panel-head">
            <div>
              <div className="panel-eyebrow">Mapa de fugas</div>
              <h2 className="panel-title" id="leaks-title">
                Las cuatro fugas del coach
              </h2>
              <p className="panel-sub">
                Cada error del coach se agrupa por concepto y te sugiere una lección corta para corregirlo.
              </p>
            </div>
            {errors.length > 0 && (
              <span className="pill pill-bad">
                {errors.length} error{errors.length === 1 ? '' : 'es'}
              </span>
            )}
          </div>
          <div className="leak-list" data-testid="leaks-list">
            {leakRows.map((leak) => (
              <div className="leak-row" key={leak.key}>
                <div className="leak-row__top">
                  <div className="leak-row__name">{leak.label}</div>
                  <span className="leak-row__count">
                    {leak.count} {leak.count === 1 ? 'vez' : 'veces'}
                  </span>
                </div>
                <div className="leak-track" aria-hidden="true">
                  <div
                    className="leak-fill"
                    style={{ width: `${leak.count > 0 ? Math.round((leak.count / maxLeak) * 100) : 0}%` }}
                  />
                </div>
                <p className="leak-row__text">{leak.text}</p>
                <div className="leak-row__foot">
                  <span className="leak-row__lesson">
                    Lección sugerida:{' '}
                    {(() => {
                      const suggested = KICKER_LESSONS.find((l) => l.id === leak.lesson);
                      return suggested ? displayTitle(suggested) : 'Fundamentos';
                    })()}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onGoLesson(leak.lesson)}
                  >
                    Abrir lección <Icon name="arrow" size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <p className="history-foot">
            Reiniciar la sesión arranca una partida nueva en mano 1 con 1.000 fichas; tu historial cerrado y tus
            lecciones respondidas se conservan.
          </p>
        </section>

        <div className="stack-col">
          <section className="panel" aria-labelledby="balance-title">
            <div className="panel-head">
              <div>
                <div className="panel-eyebrow">Balance por mano</div>
                <h2 className="panel-title" id="balance-title">
                  Cómo cerró cada mano
                </h2>
                <p className="panel-sub">
                  Fichas netas de las últimas {lastHands.length} mano{lastHands.length === 1 ? '' : 's'}.
                </p>
              </div>
            </div>
            {lastHands.length === 0 ? (
              <div className="empty">
                <div className="empty__icon">
                  <Icon name="progress" size={21} />
                </div>
                <div className="empty__title">Sin manos cerradas</div>
                <p className="empty__text">
                  Cerrá una mano en la mesa y acá vas a ver tu balance mano por mano.
                </p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onGoPlay}>
                  <Icon name="play" size={14} /> Ir a la mesa
                </button>
              </div>
            ) : (
              <>
                <div className="chart-legend">
                  <span>
                    <i className="legend-dot" style={{ background: 'var(--good)' }} /> Ganancia
                  </span>
                  <span>
                    <i className="legend-dot" style={{ background: '#ff9a8d' }} /> Pérdida
                  </span>
                  <span>Línea central = 0 fichas</span>
                </div>
                <div className="chart">
                  {lastHands.map((h) => {
                    const w = Math.max(4, Math.round((Math.abs(h.net) / maxAbs) * 50));
                    return (
                      <div className="net-row" key={h.id}>
                        <span className="net-row__label">Mano {h.handNo}</span>
                        <span className="net-track" aria-hidden="true">
                          <span className="net-zero" />
                          <span
                            className={`net-bar ${h.net >= 0 ? 'pos' : 'neg'}`}
                            style={{ width: `${w}%` }}
                          />
                        </span>
                        <span className={`net-row__val ${netClass(h.net)}`}>{signed(h.net)}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          <section className="panel" aria-labelledby="path-title">
            <div className="panel-head">
              <div>
                <div className="panel-eyebrow">Ruta de aprendizaje</div>
                <h2 className="panel-title" id="path-title">
                  Cinco ideas base
                </h2>
                <p className="panel-sub">
                  Lecciones de pocos minutos, cada una con un mini reto y una invitación a probarla en la mesa.
                </p>
              </div>
            </div>
            <div className="path-list">
              {pathLessons.map((lesson, i) => {
                const done = completedLessons.includes(lesson.id);
                return (
                  <button
                    type="button"
                    className="path-item"
                    key={lesson.id}
                    onClick={() => onGoLesson(lesson.id)}
                  >
                    <span className={`path-check ${done ? 'is-done' : ''}`} aria-hidden="true">
                      {done ? <Icon name="check" size={14} /> : i + 1}
                    </span>
                    <span className="path-main">
                      <span className="path-title" style={{ display: 'block' }}>
                        {displayTitle(lesson)}
                      </span>
                      <span className="path-meta" style={{ display: 'block' }}>
                        {lesson.tag} · {lesson.minutes} min · {done ? 'Completada' : 'Pendiente'}
                      </span>
                    </span>
                    <span className="path-arrow" aria-hidden="true">
                      <Icon name="chevron" size={16} />
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="path-progress">
              <div
                className="path-progress__track"
                role="progressbar"
                aria-label="Lecciones base completadas"
                aria-valuemin={0}
                aria-valuemax={pathLessons.length}
                aria-valuenow={doneCount}
              >
                <div className="path-progress__fill" style={{ width: `${pathPct}%` }} />
              </div>
              <span className="path-progress__label">
                {doneCount} de {pathLessons.length}
              </span>
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
