// Dock de acciones de Kicker: compacto en 2 filas, sin recomendación pre-acción oculta en el slider.
// Retirarse / Pasar-Igualar / Subir-Apostar con botones >= 54px y cierre con «Siguiente mano».

import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { legalActions, totalCommitted } from '../../game/betting';
import { fmt, round5, signed } from '../../game/format';
import { HERO, type GameState, type PlayerAction } from '../../game/types';
import { TESTID } from '../dataTestIds';
import { Icon } from './Icon';
import { netClass, plainVisible } from './model';

export interface ActionDockProps {
  game: GameState;
  heroTurn: boolean;
  busy: boolean;
  onAction: (action: PlayerAction) => void;
  onNextHand: () => void;
  onReview: () => void;
  titleRef?: Ref<HTMLHeadingElement>;
  /** Temporizador del héroe (R8): vive en la fila de tamaño, junto al dock, sin ser un botón. */
  timer?: ReactNode;
}

export function ActionDock({
  game: g,
  heroTurn,
  busy,
  onAction,
  onNextHand,
  onReview,
  titleRef,
  timer,
}: ActionDockProps): JSX.Element {
  const p = g.players[HERO];
  const complete = g.phase === 'complete';
  const result = g.result;
  const la = legalActions(g, HERO);
  const toCall = la.toCall;
  const pot = totalCommitted(g);
  const maxTo = la.maxRaiseTo;
  const canRaise = la.canRaise;
  const minTo = la.minRaiseTo;
  const canInteract = heroTurn && !busy;
  const logLen = g.log ? g.log.length : 0;
  const decisionKey = `${g.id}:${g.street}:${logLen}:${g.actor}`;

  const clampTo = (v: number | string): number =>
    Math.min(maxTo, Math.max(minTo, Math.round(Number(v) || minTo)));
  const [raiseTo, setRaiseTo] = useState<number>(() => clampTo(minTo));

  useEffect(() => {
    setRaiseTo(Math.min(maxTo, Math.max(minTo, Math.round(minTo))));
  }, [decisionKey, minTo, maxTo]);

  if (complete && result) {
    const net = result.heroNet;
    const heroNext = p.stack;
    return (
      <section className="action-dock is-complete" aria-label="Resultado de la mano">
        <div className="dock-head">
          <div className="dock-head__main">
            <h2 className="dock-title" tabIndex={-1} ref={titleRef}>
              {plainVisible(result.headline)}
            </h2>
            <p className="dock-sub">
              {plainVisible(result.subline)}
              {heroNext < g.bb ? ' La próxima mano arranca con 1.000 fichas de práctica.' : ''}
            </p>
          </div>
          <div className="result-net">
            <span className="result-net__label">Tu resultado</span>
            <span className={`result-net__value ${netClass(net)}`}>{signed(net)}</span>
          </div>
        </div>
        <div className="result-actions">
          <button
            type="button"
            className="btn btn-primary"
            data-testid={TESTID.siguienteMano}
            onClick={onNextHand}
          >
            Siguiente mano <Icon name="arrow" size={17} />
          </button>
          <button type="button" className="btn btn-secondary" onClick={onReview}>
            <Icon name="review" size={16} /> Revisar mano
          </button>
        </div>
      </section>
    );
  }

  const quickRaw = [
    { label: 'Min', value: minTo },
    { label: '½ bote', value: clampTo(g.currentBet + round5((pot + toCall) * 0.5)) },
    { label: '¾ bote', value: clampTo(g.currentBet + round5((pot + toCall) * 0.75)) },
    { label: 'Bote', value: clampTo(g.currentBet + round5(pot + toCall)) },
    { label: 'Todo', value: maxTo },
  ];
  const seen = new Set<number>();
  const quick: { label: string; value: number }[] = [];
  for (const q of quickRaw) {
    if (seen.has(q.value)) continue;
    seen.add(q.value);
    quick.push({ ...q, label: q.value === maxTo ? 'Todo' : q.label });
  }
  const callAmount = la.callAmount;
  const isCheck = toCall === 0;
  const passiveLabel = !isCheck
    ? la.isAllInCall || p.stack <= toCall
      ? 'Igualar todo'
      : `Igualar ${fmt(callAmount)}`
    : 'Pasar';
  let raiseLabel: string;
  if (raiseTo >= maxTo) raiseLabel = `Todo ${fmt(maxTo)}`;
  else if (g.street === 'preflop' || toCall > 0) raiseLabel = `Subir a ${fmt(raiseTo)}`;
  else raiseLabel = `Apostar ${fmt(raiseTo)}`;

  return (
    <section className="action-dock" aria-label="Acciones de la mano">
      <div className="dock-head">
        <h2 className="dock-title" tabIndex={-1} ref={titleRef}>
          {heroTurn ? 'Tu turno' : 'Turno rival'}
        </h2>
        <div className="dock-facts" aria-label="Datos de la decisión">
          <span className="fact">
            Bote <b>{fmt(pot)}</b>
          </span>
          <span className="fact">
            Pagar <b>{fmt(callAmount)}</b>
          </span>
          <span className="fact">
            Fichas <b data-testid={TESTID.heroStack}>{fmt(p.stack)}</b>
          </span>
        </div>
      </div>
      <div className="dock-body">
        <div className="sizing">
          <div className="sizing__head">
            <label className="sizing__label" htmlFor="raise-slider">
              {g.street === 'preflop' || toCall > 0 ? 'Subida' : 'Apuesta'}
            </label>
            <output className="sizing__value" htmlFor="raise-slider">
              {canRaise ? fmt(raiseTo) : '—'}
            </output>
            {timer}
          </div>
          <input
            id="raise-slider"
            data-testid={TESTID.raiseSlider}
            type="range"
            min={minTo}
            max={maxTo}
            step={5}
            value={canRaise ? raiseTo : minTo}
            disabled={!canInteract || !canRaise}
            onChange={(e) => setRaiseTo(clampTo(e.target.value))}
            aria-label={g.street === 'preflop' || toCall > 0 ? 'Monto de tu subida' : 'Monto de tu apuesta'}
            aria-valuetext={canRaise ? `${fmt(raiseTo)} fichas` : 'Sin fichas suficientes'}
          />
          <div className="quick-sizes" role="group" aria-label="Tamaños rápidos de subida">
            {quick.map((q) => (
              <button
                key={q.value}
                type="button"
                className="quick-chip"
                disabled={!canInteract || !canRaise}
                aria-pressed={canRaise && raiseTo === q.value}
                onClick={() => setRaiseTo(q.value)}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
        <div className="dock-actions">
          <button
            type="button"
            className="btn btn-ghost"
            data-testid={TESTID.dockFold}
            disabled={!canInteract || !la.canFold}
            onClick={() => onAction({ type: 'fold' })}
          >
            <Icon name="fold" size={16} /> Retirarse
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            data-testid={TESTID.pasarIgualar}
            disabled={!canInteract || (isCheck ? !la.canCheck : !la.canCall)}
            onClick={() => onAction({ type: isCheck ? 'check' : 'call' })}
          >
            <Icon name={isCheck ? 'check' : 'call'} size={16} /> {passiveLabel}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            data-testid={TESTID.subirApostar}
            disabled={!canInteract || !canRaise}
            onClick={() => onAction({ type: 'raise', amount: raiseTo })}
          >
            <Icon name="raise" size={16} /> {raiseLabel}
          </button>
        </div>
      </div>
    </section>
  );
}
