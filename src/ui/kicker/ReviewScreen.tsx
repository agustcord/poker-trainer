// Revisión: timeline de manos reales persistidas (`hand_log`) con sello por decisión.
// Solo muestra el bloque «Sesión de ejemplo» cuando todavía no hay manos reales cerradas.

import type { Ref } from 'react';
import { fmt, signed } from '../../game/format';
import { SealBadge } from '../components/SealBadge';
import { TESTID } from '../dataTestIds';
import { KickerCard, BoardRow } from './KickerCard';
import { Icon } from './Icon';
import {
  DEMO_DECISIONS,
  DEMO_HANDS,
  STREET_LABEL,
  type ReviewHandItem,
  netClass,
  plainLeakLabel,
  plainVisible,
  stampClass,
  timelineClass,
  verdictWord,
} from './model';

export interface ReviewScreenProps {
  hands: readonly ReviewHandItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onGoPlay: () => void;
  onResetSession: () => void;
  headingRef?: Ref<HTMLHeadingElement>;
}

function netResultLabel(reason: string): string {
  return reason === 'showdown' ? 'Destape' : 'Retirada';
}

export function ReviewScreen({
  hands,
  selectedId,
  onSelect,
  onGoPlay,
  onResetSession,
  headingRef,
}: ReviewScreenProps) {
  const hasReal = hands.length > 0;
  const demoFull: ReviewHandItem[] = DEMO_HANDS.map((h) => ({
    ...h,
    decisions: DEMO_DECISIONS.filter((d) => d.handId === h.id).map((d) => ({
      id: d.id,
      street: d.street,
      verdict: d.verdict,
      leak: d.leak,
      title: d.title,
      text: d.text,
      takenLabel: d.takenLabel,
      recommendedLabel: d.recommendedLabel,
      equityPct: d.equityPct,
      potOddsPct: d.potOddsPct,
      seal: d.seal,
    })),
  }));
  const realNewestFirst = hands.slice().reverse();
  const all = hasReal ? realNewestFirst : demoFull;
  const hand = all.find((h) => h.id === selectedId) || all[0];
  const decisions = hand.decisions;
  const mistakeCount = decisions.filter((d) => d.verdict === 'error').length;

  return (
    <section
      id="revisar"
      data-screen="revisar"
      data-testid={TESTID.pantallaRevisar}
      className="screen"
      aria-labelledby="revisar-title"
    >
      <div className="screen-head">
        <div className="screen-head__text">
          <span className="eyebrow">Cuaderno de manos</span>
          <h1 id="revisar-title" className="screen-title" tabIndex={-1} ref={headingRef}>
            Cada decisión deja rastro.
          </h1>
          <p className="screen-lede">
            Releé la mano calle por calle: qué hiciste, cuál era la mejor opción, tus chances de ganar y qué
            conviene repetir.
          </p>
        </div>
        <div className="screen-head__side">
          <span className="pill pill-neutral">
            <Icon name="card" size={13} /> {hands.length} manos tuyas
          </span>
          <span className="pill pill-accent">Guardadas en este dispositivo</span>
        </div>
      </div>

      {!hasReal && (
        <div className="session-banner" role="note">
          <div>
            <b>Sesión de ejemplo.</b> Estas tres manos simuladas muestran cómo se lee el análisis. No cuentan en
            tus métricas: cuando cierres una mano en la mesa, acá aparecen solo las tuyas.
          </div>
          <div className="session-banner__actions">
            <button
              type="button"
              className="btn btn-primary"
              data-testid={TESTID.reiniciarSesion}
              onClick={onResetSession}
            >
              <Icon name="restart" size={15} /> Reiniciar sesión
            </button>
          </div>
        </div>
      )}

      <div className="review-grid">
        <article className="panel" aria-labelledby="hand-review-title">
          <div className="hand-summary">
            <div className="hand-summary__cards">
              <div className="hand-summary__line">
                <span className="hand-summary__label">Tu mano</span>
                {hand.heroCards.map((c, i) => (
                  <KickerCard key={i} card={c} size="md" />
                ))}
              </div>
              <div className="hand-summary__line">
                <span className="hand-summary__label">Cartas comunes</span>
                <BoardRow board={hand.board} size="sm" placeholderCount={5} label="Cartas comunes finales de la mano" />
              </div>
            </div>
            <div className="hand-summary__net">
              <b className={netClass(hand.net)}>{signed(hand.net)}</b>
              <span>resultado de la mano</span>
            </div>
          </div>

          <div className="hand-meta">
            {hand.sample && <span className="demo-tag">Sesión de ejemplo</span>}
            <span className="street-tag">
              {hand.sample ? `Ejemplo ${fmt(hand.handNo)}` : `Mano ${fmt(hand.handNo)}`}
            </span>
            <span className="street-tag">{netResultLabel(hand.reason)}</span>
            <span className={`pill ${mistakeCount > 0 ? 'pill-bad' : 'pill-good'}`}>
              {mistakeCount > 0 ? `${mistakeCount} error${mistakeCount > 1 ? 'es' : ''}` : 'Sin errores'}
            </span>
          </div>
          <h2 id="hand-review-title" className="hand-headline" data-testid="review-timeline-title">
            {plainVisible(hand.headline)}
          </h2>
          {hand.sample && (
            <p className="panel-sub" style={{ marginBottom: 8 }}>
              Mano simulada de «Sesión de ejemplo» para mostrar la lectura. Tus manos reales se guardan en
              IndexedDB.
            </p>
          )}

          <div className="timeline" data-testid="review-timeline" data-decision-count={decisions.length}>
            {decisions.length === 0 ? (
              <div className="empty" style={{ marginTop: 14 }}>
                <div className="empty__icon">
                  <Icon name="card" size={21} />
                </div>
                <div className="empty__title">Sin decisiones registradas</div>
                <p className="empty__text">
                  La mano se resolvió antes de que tuvieras que actuar. No hay nada que corregir acá.
                </p>
              </div>
            ) : (
              decisions.map((d, i) => (
                <div className={`timeline-item ${timelineClass(d.verdict)}`} key={d.id} data-testid="timeline-item">
                  <div className="timeline-num" aria-hidden="true">
                    {i + 1}
                  </div>
                  <div>
                    <div className="timeline-top">
                      <span className="street-tag">{STREET_LABEL[d.street] || d.street}</span>
                      <span className={stampClass(d.verdict)}>{verdictWord(d.verdict)}</span>
                      {d.leak && <span className="pill pill-bad">{plainLeakLabel(d.leak)}</span>}
                    </div>
                    <h3 className="timeline-title">{plainVisible(d.title)}</h3>
                    <p className="timeline-text">{plainVisible(d.text)}</p>
                    <div className="timeline-moves">
                      <span className="move">
                        <b>Hiciste:</b> {plainVisible(d.takenLabel)}
                      </span>
                      <span className="move">
                        <b>Mejor opción:</b> {plainVisible(d.recommendedLabel)}
                      </span>
                      <span className="move">
                        <b>Prob. ganar:</b> {d.equityPct}%
                      </span>
                      <span className="move">
                        <b>{d.potOddsPct > 0 ? 'Precio bote:' : 'Sin precio:'}</b>{' '}
                        {d.potOddsPct > 0 ? `${d.potOddsPct}%` : '0%'}
                      </span>
                    </div>
                    <div className="review-seal-cell">
                      <SealBadge sourceType={d.seal} />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </article>

        <aside className="panel" aria-labelledby="history-title">
          <div className="panel-head">
            <div>
              <div className="panel-eyebrow">Historial</div>
              <h2 className="panel-title" id="history-title">
                {hasReal ? 'Manos para releer' : 'Sesión de ejemplo'}
              </h2>
              <p className="panel-sub">
                {hasReal
                  ? 'Tus manos cerradas, de la más reciente a la más antigua.'
                  : 'Ejemplos simulados hasta que cierres tu primera mano real.'}
              </p>
            </div>
          </div>
          <div className="history-list">
            {all.map((h) => {
              const selected = h.id === hand.id;
              const mistakes = h.decisions.filter((d) => d.verdict === 'error').length;
              return (
                <button
                  key={h.id}
                  type="button"
                  className={`history-item ${selected ? 'is-selected' : ''}`}
                  data-testid={`history-item-${h.id}`}
                  aria-pressed={selected}
                  onClick={() => onSelect(h.id)}
                >
                  <span className="history-item__mini" aria-hidden="true">
                    {h.heroCards.map((c, i) => (
                      <KickerCard key={i} card={c} size="sm" />
                    ))}
                  </span>
                  <span className="history-item__main">
                    <span className="history-item__title">
                      {h.sample ? `Ejemplo ${fmt(h.handNo)}` : `Mano ${fmt(h.handNo)}`}
                      {h.sample && <span className="demo-tag">Sesión de ejemplo</span>}
                    </span>
                    <span className="history-item__meta">
                      {h.headline} ·{' '}
                      {mistakes > 0 ? `${mistakes} error${mistakes > 1 ? 'es' : ''}` : 'sin errores'}
                    </span>
                  </span>
                  <span className={`history-item__net ${netClass(h.net)}`}>{signed(h.net)}</span>
                </button>
              );
            })}
          </div>
          <p className="history-foot">
            {hasReal
              ? 'Tus manos cerradas, tus fichas y el progreso de lecciones se conservan al recargar la página.'
              : 'Este bloque es un ejemplo simulado. Jugá tu primera mano real para ver acá tu propio historial.'}
          </p>
          {!hasReal && (
            <button
              type="button"
              className="btn btn-secondary btn-wide"
              style={{ marginTop: 12 }}
              onClick={onGoPlay}
            >
              <Icon name="play" size={15} /> Jugar mi primera mano
            </button>
          )}
        </aside>
      </div>
    </section>
  );
}
