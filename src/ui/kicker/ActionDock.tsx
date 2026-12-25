// Dock de acciones de Kicker: retirarse / pasar-igualar / subir-apostar, slider y atajos,
// botones deshabilitados fuera de turno o durante animación NPC, y cierre con «Siguiente mano».

import { useEffect, useState, type Ref } from 'react';
import { legalActions, positionOf, seatLabel, totalCommitted } from '../../game/betting';
import { fmt, round5, signed } from '../../game/format';
import { HERO, type GameState, type PlayerAction } from '../../game/types';
import { TESTID } from '../dataTestIds';
import type { Advice } from '../../game/coach';
import { Icon } from './Icon';
import { STREET_LABEL, netClass } from './model';
import type { CoachMode } from './CoachCard';

export interface ActionDockProps {
  game: GameState;
  heroTurn: boolean;
  busy: boolean;
  advice: Advice | null;
  mode: CoachMode;
  onAction: (action: PlayerAction) => void;
  onNextHand: () => void;
  onReview: () => void;
  titleRef?: Ref<HTMLHeadingElement>;
}

export function ActionDock({
  game: g,
  heroTurn,
  busy,
  advice,
  mode,
  onAction,
  onNextHand,
  onReview,
  titleRef,
}: ActionDockProps) {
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
    if (!heroTurn) return;
    const suggested = mode === 'live' && advice && advice.sizing ? advice.sizing : null;
    const desired = Number(suggested || minTo) || minTo;
    setRaiseTo(Math.min(maxTo, Math.max(minTo, Math.round(desired))));
  }, [decisionKey, heroTurn, mode, advice, minTo, maxTo]);

  if (complete && result) {
    const net = result.heroNet;
    const heroNext = p.stack;
    return (
      <section className="action-dock" aria-label="Resultado de la mano">
        <div className="dock-head">
          <div>
            <div className="dock-eyebrow">
              Mano terminada · {result.reason === 'showdown' ? 'Showdown' : 'Fold'}
            </div>
            <h2 className="dock-title" tabIndex={-1} ref={titleRef}>
              {result.headline}
            </h2>
            <p className="dock-sub">
              {result.subline}
              {heroNext < g.bb
                ? ' Tu stack quedó por debajo de la ciega grande: la próxima mano arranca con 1.000 fichas de práctica.'
                : ''}
              {net < 0 ? ' Lo perdido ya cumple su función si la próxima decisión es mejor.' : ''}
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
            <Icon name="review" size={16} /> Revisar esta mano
          </button>
        </div>
      </section>
    );
  }

  const quickRaw = [
    { label: 'Mín', value: minTo },
    { label: '½ bote', value: clampTo(g.currentBet + round5((pot + toCall) * 0.5)) },
    { label: '¾ bote', value: clampTo(g.currentBet + round5((pot + toCall) * 0.75)) },
    { label: 'Bote', value: clampTo(g.currentBet + round5(pot + toCall)) },
    { label: 'All-in', value: maxTo },
  ];
  const seen = new Set<number>();
  const quick: { label: string; value: number }[] = [];
  for (const q of quickRaw) {
    if (seen.has(q.value)) continue;
    seen.add(q.value);
    quick.push({ ...q, label: q.value === maxTo ? 'All-in' : q.label });
  }
  const callAmount = la.callAmount;
  const isCheck = toCall === 0;
  const passiveLabel = !isCheck
    ? la.isAllInCall || p.stack <= toCall
      ? `All-in ${fmt(callAmount)}`
      : `Igualar ${fmt(callAmount)}`
    : 'Pasar';
  let raiseLabel: string;
  if (raiseTo >= maxTo) raiseLabel = `All-in ${fmt(maxTo)}`;
  else if (g.street === 'preflop' || toCall > 0) raiseLabel = `Subir a ${fmt(raiseTo)}`;
  else raiseLabel = `Apostar ${fmt(raiseTo)}`;

  return (
    <section className="action-dock" aria-label="Acciones de la mano">
      <div className="dock-head">
        <div>
          <div className="dock-eyebrow">Tu decisión · {positionOf(g, HERO)}</div>
          <h2 className="dock-title" tabIndex={-1} ref={titleRef}>
            Mano {g.handNo} · {STREET_LABEL[g.street]}
          </h2>
          <p className="dock-sub" role={!heroTurn ? 'status' : undefined}>
            {!heroTurn
              ? g.actor != null
                ? `Turno de ${seatLabel(g.actor)}: esperá mientras responden los rivales. Tus botones se habilitan en tu turno.`
                : 'Preparando la próxima calle…'
              : toCall > 0
                ? `Tenés que poner ${fmt(callAmount)} para seguir. El bote es de ${fmt(pot)}.`
                : g.street === 'preflop'
                  ? 'Nadie subió: podés ver el flop gratis o tomar la iniciativa.'
                  : 'Nadie apostó: podés pasar gratis o apostar por valor.'}
          </p>
        </div>
        <div className="dock-facts" aria-label="Datos de la decisión">
          <span className="fact">
            Bote <b>{fmt(pot)}</b>
          </span>
          <span className="fact">
            Pagar <b>{fmt(callAmount)}</b>
          </span>
          <span className="fact">
            Stack <b data-testid={TESTID.heroStack}>{fmt(p.stack)}</b>
          </span>
        </div>
      </div>
      <div className="dock-body">
        <div className="sizing">
          <div className="sizing__head">
            <label className="sizing__label" htmlFor="raise-slider">
              {g.street === 'preflop' || toCall > 0 ? 'Tu subida' : 'Tu apuesta'}
            </label>
            <output className="sizing__value" htmlFor="raise-slider">
              {canRaise ? `${fmt(raiseTo)} fichas` : 'Sin fichas para subir'}
            </output>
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
            aria-valuetext={canRaise ? `Subir a ${fmt(raiseTo)} fichas` : 'No hay fichas suficientes para subir'}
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
