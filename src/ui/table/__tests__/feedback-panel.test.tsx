// @vitest-environment jsdom
// T6 — Tests del panel de corrección: feedback ANTES de cualquier desenlace, máximo 2 números,
// sellos honestos por perfil, feedback positivo con motivo, anti-*resulting*, «Marcar para revisar»,
// línea fuera de árbol y desenlace simulado plegable.

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UI_COPY } from '../../../content/copy/ui.es';
import type { ButtonId, ProfileId, Spot } from '../../../domain/types';
import { BUTTON_TESTID, TESTID } from '../../dataTestIds';
import { TableExercise, type DecisionCommitPayload, type TableExerciseProps } from '../TableExercise';
import { FIXTURE_SPOTS, spotById, spotFromLesson } from './fixtures';

afterEach(() => {
  cleanup();
});

interface Spies {
  onCommit: Mock<(payload: DecisionCommitPayload) => void>;
  onNext: Mock<() => void>;
  onMarkReview: Mock<(spotId: string) => void>;
  onToggleProfile: Mock<(p: ProfileId) => void>;
}

type PropsOverrides = Partial<
  Pick<TableExerciseProps, 'spot' | 'activeProfile' | 'mode' | 'microQuestion' | 'allowReviewButton'>
>;

function makeProps(spot: Spot, overrides: PropsOverrides = {}): TableExerciseProps & Spies {
  const onCommit = vi.fn<(payload: DecisionCommitPayload) => void>();
  const onNext = vi.fn<() => void>();
  const onMarkReview = vi.fn<(spotId: string) => void>();
  const onToggleProfile = vi.fn<(p: ProfileId) => void>();
  return {
    spot,
    activeProfile: spot.initialProfile,
    mode: 'lesson',
    microQuestion: null,
    allowReviewButton: true,
    ...overrides,
    onCommitDecision: onCommit,
    onCommit,
    onNext,
    onMarkReview,
    onToggleProfile,
  };
}

function metricChildren(container: HTMLElement): string[] {
  const metrics = container.querySelector(`[data-testid="${TESTID.feedbackMetrics}"]`);
  expect(metrics).not.toBeNull();
  return Array.from(metrics?.querySelectorAll('[data-testid^="metric-"]') ?? []).map(
    (el) => el.getAttribute('data-testid') ?? '',
  );
}

function cloneOffTreeCall(spot: Spot): Spot {
  return {
    ...spot,
    buttonOutcomes: spot.buttonOutcomes.map((outcome) =>
      outcome.button === 'call'
        ? {
            button: 'call' as const,
            enabled: true,
            coverage: 'fuera_de_arbol' as const,
            offTreeNoticeCopyId: 'off_tree_generic',
            sublabel: outcome.sublabel,
          }
        : outcome,
    ),
  };
}

describe('FeedbackPanel — feedback antes del desenlace', () => {
  it('click en btn-call muestra feedback-panel y CERO runout-result hasta pulsar «Ver cómo terminó»', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-pot-odds-call-claro::v0');
    const props = makeProps(spot);
    const { container, getByTestId } = render(<TableExercise {...props} />);

    await user.click(getByTestId(TESTID.btnCall));

    const panel = getByTestId(TESTID.feedbackPanel);
    expect(panel.getAttribute('data-grade')).toBe('optimal');
    expect(panel.getAttribute('data-button')).toBe('call');
    expect(container.querySelectorAll(`[data-testid="${TESTID.runoutResult}"]`).length).toBe(0);
    expect(container.querySelectorAll(`[data-testid="${TESTID.runoutDisclaimer}"]`).length).toBe(0);
    expect(getByTestId(TESTID.feedbackMotivo).textContent?.length ?? 0).toBeGreaterThan(0);
    expect(getByTestId(TESTID.feedbackConsecuencia).textContent?.length ?? 0).toBeGreaterThan(0);
    expect(getByTestId(TESTID.feedbackBestAction).textContent).toContain(UI_COPY.buttons.call);

    await user.click(getByTestId(TESTID.btnRevealRunout));

    const runout = container.querySelectorAll(`[data-testid="${TESTID.runoutResult}"]`);
    expect(runout.length).toBe(1);
    expect(getByTestId(TESTID.runoutDisclaimer).textContent).toBe(UI_COPY.runoutDisclaimer);
    expect(runout[0].textContent).toMatch(
      /(Ganabas el bote en este runout|Empatabas el bote|Perdías el bote en este runout)/,
    );
    expect(runout[0].querySelectorAll('[data-card]').length).toBe(7); // 2 rival + 5 board
    expect((getByTestId(TESTID.btnRevealRunout) as HTMLButtonElement).disabled).toBe(true);
  });

  it('suboptimal: encabezado de corrección, motivo y consecuencia visibles', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-pot-odds-call-claro::v0');
    const props = makeProps(spot);
    const { getByTestId } = render(<TableExercise {...props} />);

    await user.click(getByTestId(TESTID.btnFold));
    expect(getByTestId(TESTID.feedbackPanel).getAttribute('data-grade')).toBe('suboptimal');
    expect(getByTestId('feedback-heading').textContent).toBe(UI_COPY.feedbackHeadings.suboptimal);
    expect(getByTestId(TESTID.feedbackMotivo).textContent?.length ?? 0).toBeGreaterThan(0);
    expect(getByTestId(TESTID.feedbackConsecuencia).textContent?.length ?? 0).toBeGreaterThan(0);
  });

  it('el desenlace simulado es determinista por (spot, botón) entre dos montajes', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-river-call-exacto::v0');
    const readRunout = () => {
      const cards = Array.from(
        document.querySelectorAll(`[data-testid="${TESTID.runoutResult}"] [data-card]`),
      ).map((el) => el.getAttribute('data-card'));
      return cards.join(',');
    };

    const first = render(<TableExercise {...makeProps(spot)} />);
    await user.click(first.getByTestId(TESTID.btnCall));
    await user.click(first.getByTestId(TESTID.btnRevealRunout));
    const runoutA = readRunout();
    first.unmount();

    const second = render(<TableExercise {...makeProps(spot)} />);
    await user.click(second.getByTestId(TESTID.btnCall));
    await user.click(second.getByTestId(TESTID.btnRevealRunout));
    const runoutB = readRunout();

    expect(runoutA.length).toBeGreaterThan(0);
    expect(runoutB).toBe(runoutA);
  });
});

describe('FeedbackPanel — máximo 2 números', () => {
  it('en todos los fixtures, feedback-metrics tiene <= 2 hijos metric-* y respeta metricsPriority', async () => {
    const user = userEvent.setup({ delay: null });
    for (const spot of FIXTURE_SPOTS) {
      const props = makeProps(spot);
      const { container, getByTestId, unmount } = render(<TableExercise {...props} />);
      const firstEnabled = spot.buttonOutcomes.find((o) => o.enabled);
      expect(firstEnabled).toBeTruthy();
      await user.click(getByTestId(BUTTON_TESTID[firstEnabled?.button as ButtonId]));

      const metrics = metricChildren(container);
      expect(metrics.length).toBeLessThanOrEqual(2);
      expect(metrics.length).toBe(spot.metricsPriority.slice(0, 2).length);
      expect(metrics).toEqual(spot.metricsPriority.slice(0, 2).map((key) => `metric-${key}`));
      for (const testid of metrics) {
        expect(testid).toMatch(/^metric-(equity|potOdds|spr)$/);
      }
      unmount();
    }
  });

  it('respeta el orden de metricsPriority (SPR primero en c-spr-bajo-valor)', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-spr-bajo-valor::v0');
    expect(spot.metricsPriority).toEqual(['spr', 'equity']);
    const props = makeProps(spot);
    const { container, getByTestId } = render(<TableExercise {...props} />);
    await user.click(getByTestId(TESTID.btnCall));
    expect(metricChildren(container)).toEqual(['metric-spr', 'metric-equity']);
  });
});

describe('FeedbackPanel — sellos honestos y perfiles', () => {
  it('R_POT_ODDS_CALL en perfil base muestra «Regla + probabilidad» con su leyenda', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-pot-odds-call-claro::v0');
    expect(spot.ruleId).toBe('R_POT_ODDS_CALL');
    const props = makeProps(spot);
    const { getByTestId } = render(<TableExercise {...props} />);
    await user.click(getByTestId(TESTID.btnCall));

    const seal = getByTestId(TESTID.feedbackSeal);
    expect(seal.textContent).toBe(UI_COPY.seals.regla_probabilidad);
    expect(seal.textContent).toBe('Regla + probabilidad');
    expect(seal.getAttribute('title')).toBe(UI_COPY.sealLegend.regla_probabilidad);
  });

  it('preflop chart en perfil base muestra «Regla»', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-manos-premium::v0');
    expect(spot.ruleId).toBe('R_PREFLOP_CHART');
    const props = makeProps(spot);
    const { getByTestId } = render(<TableExercise {...props} />);
    await user.click(getByTestId(TESTID.btnRaise));
    expect(getByTestId(TESTID.feedbackSeal).textContent).toBe('Regla');
  });

  it('u4-l11 con calling_station (rerender) muestra «Ajuste direccional a un supuesto» y el disclaimer literal', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotFromLesson('u4-l11');
    const props = makeProps(spot, { activeProfile: 'base' });
    const { getByTestId, rerender } = render(<TableExercise {...props} />);

    await user.click(getByTestId(TESTID.btnBet33));
    expect(getByTestId(TESTID.feedbackSeal).textContent).toBe(UI_COPY.seals.regla_probabilidad);
    expect(getByTestId(TESTID.feedbackPanel).getAttribute('data-grade')).toBe('suboptimal');

    rerender(<TableExercise {...props} activeProfile="calling_station" />);

    // La decisión ya commiteada se mantiene, pero el panel se recalcula con el perfil activo.
    expect(getByTestId(TESTID.feedbackPanel).getAttribute('data-profile')).toBe('calling_station');
    expect(getByTestId(TESTID.feedbackSeal).textContent).toBe('Ajuste direccional a un supuesto');
    expect(getByTestId(TESTID.feedbackSeal).textContent).toBe(UI_COPY.seals.ajuste_supuesto);
    expect(getByTestId(TESTID.feedbackPanel).getAttribute('data-grade')).toBe('acceptable');
    expect(getByTestId(TESTID.profileDisclaimer).textContent).toBe(UI_COPY.profileDisclaimer);
    expect(getByTestId(TESTID.profileDisclaimer).textContent).toBe(
      'El rival sigue el guion de este ejercicio; este perfil ajusta el criterio de la situación.',
    );
    expect(getByTestId(TESTID.feedbackMotivo).textContent).toContain('calling station');
    expect(props.onCommit).toHaveBeenCalledTimes(1);
  });

  it('cambiar de perfil antes de commitear no deja una decisión registrada', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotFromLesson('u4-l11');
    const props = makeProps(spot, { activeProfile: 'base' });
    const { queryByTestId, getByTestId, rerender } = render(<TableExercise {...props} />);

    rerender(<TableExercise {...props} activeProfile="calling_station" />);
    expect(queryByTestId(TESTID.feedbackPanel)).toBeNull();

    await user.click(getByTestId(TESTID.btnBet33));
    expect(getByTestId(TESTID.feedbackSeal).textContent).toBe('Ajuste direccional a un supuesto');
  });
});

describe('FeedbackPanel — feedback positivo con motivo', () => {
  it('optimal: encabezado positivo, motivo y mejor opción con tamaño del JSON', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-tamano-segun-textura::v0');
    const props = makeProps(spot);
    const { getByTestId } = render(<TableExercise {...props} />);

    await user.click(getByTestId(TESTID.btnBet33));
    expect(getByTestId(TESTID.feedbackPanel).getAttribute('data-grade')).toBe('optimal');
    expect(getByTestId('feedback-heading').textContent).toBe(UI_COPY.feedbackHeadings.optimal);
    expect(getByTestId(TESTID.feedbackMotivo).textContent?.length ?? 0).toBeGreaterThan(0);
    expect(getByTestId(TESTID.feedbackBestAction).textContent).toContain('Apuesta 33%');
    expect(getByTestId(TESTID.feedbackBestAction).textContent).toContain('2,5 bb');
  });

  it('acceptable: encabezado de zona límite, motivo presente y mejor opción sigue siendo la óptima', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-tamano-segun-textura::v0');
    const props = makeProps(spot);
    const { getByTestId } = render(<TableExercise {...props} />);

    await user.click(getByTestId(TESTID.btnBet75));
    expect(getByTestId(TESTID.feedbackPanel).getAttribute('data-grade')).toBe('acceptable');
    expect(getByTestId('feedback-heading').textContent).toBe(UI_COPY.feedbackHeadings.acceptable);
    expect(getByTestId(TESTID.feedbackMotivo).textContent?.length ?? 0).toBeGreaterThan(0);
    expect(getByTestId(TESTID.feedbackBestAction).textContent).toContain('Apuesta 33%');
  });
});

describe('FeedbackPanel — acciones', () => {
  it('«Marcar para revisar» llama onMarkReview 1 vez, cambia el texto y queda deshabilitado', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-pot-odds-call-claro::v0');
    const props = makeProps(spot);
    const { getByTestId } = render(<TableExercise {...props} />);
    await user.click(getByTestId(TESTID.btnCall));

    const markButton = getByTestId(TESTID.btnMarkReview) as HTMLButtonElement;
    expect(markButton.textContent).toBe(UI_COPY.actions.markReview);
    expect(markButton.disabled).toBe(false);

    await user.click(markButton);
    expect(props.onMarkReview).toHaveBeenCalledTimes(1);
    expect(props.onMarkReview).toHaveBeenCalledWith(spot.id);
    expect(markButton.textContent).toBe(UI_COPY.actions.markedReview);
    expect(markButton.disabled).toBe(true);

    await user.click(markButton);
    expect(props.onMarkReview).toHaveBeenCalledTimes(1);
  });

  it('allowReviewButton=false oculta «Marcar para revisar»', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-pot-odds-call-claro::v0');
    const props = makeProps(spot, { allowReviewButton: false });
    const { getByTestId, queryByTestId } = render(<TableExercise {...props} />);
    await user.click(getByTestId(TESTID.btnCall));
    expect(queryByTestId(TESTID.btnMarkReview)).toBeNull();
    expect(getByTestId(TESTID.btnNextSpot)).toBeTruthy();
  });
});

describe('FeedbackPanel — anti-resulting', () => {
  it('el payload NO lleva campos de resultado y revelar el runout no cambia data-grade', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-river-call-exacto::v0');
    const props = makeProps(spot);
    const { container, getByTestId } = render(<TableExercise {...props} />);

    await user.click(getByTestId(TESTID.btnCall));
    expect(props.onCommit).toHaveBeenCalledTimes(1);
    const payload = props.onCommit.mock.calls[0][0];
    expect(Object.keys(payload).sort()).toEqual(['button', 'elapsedMs', 'microQuestionResult']);
    for (const forbidden of ['outcome', 'win', 'lose', 'tie', 'runout', 'villainHand', 'finalBoard']) {
      expect(payload).not.toHaveProperty(forbidden);
    }
    expect(payload.button).toBe('call');
    expect(Number.isFinite(payload.elapsedMs)).toBe(true);
    expect(payload.elapsedMs).toBeGreaterThanOrEqual(0);

    const gradeBefore = getByTestId(TESTID.feedbackPanel).getAttribute('data-grade');
    expect(gradeBefore).toBe('optimal');
    expect(container.querySelectorAll(`[data-testid="${TESTID.runoutResult}"]`).length).toBe(0);

    const reveal = getByTestId(TESTID.btnRevealRunout) as HTMLButtonElement;
    await user.click(reveal);
    expect(container.querySelectorAll(`[data-testid="${TESTID.runoutResult}"]`).length).toBe(1);
    expect(reveal.disabled).toBe(true);

    // Insistir con «Ver cómo terminó» no duplica el desenlace ni altera la nota mostrada.
    await user.click(reveal);
    await user.click(reveal);
    expect(container.querySelectorAll(`[data-testid="${TESTID.runoutResult}"]`).length).toBe(1);
    expect(getByTestId(TESTID.feedbackPanel).getAttribute('data-grade')).toBe(gradeBefore);
    expect(props.onCommit).toHaveBeenCalledTimes(1);
  });
});

describe('FeedbackPanel — fuera de árbol', () => {
  it('coverage fuera_de_arbol: aviso honesto, 0 métricas, «Reintentar decisión» limpia el commit sin onNext', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = cloneOffTreeCall(spotById('c-pot-odds-call-claro::v0'));
    const props = makeProps(spot);
    const { container, getByTestId, queryByTestId } = render(<TableExercise {...props} />);

    await user.click(getByTestId(TESTID.btnCall));

    expect(getByTestId(TESTID.feedbackPanel).getAttribute('data-grade')).toBe('off_tree');
    expect(getByTestId('feedback-heading').textContent).toBe(UI_COPY.feedbackHeadings.offTree);
    expect(getByTestId(TESTID.offTreePanel).textContent).toContain(UI_COPY.offTreeBody);
    expect(metricChildren(container).length).toBe(0);
    expect(queryByTestId(TESTID.btnRevealRunout)).toBeNull();
    expect(props.onCommit).toHaveBeenCalledTimes(1);

    const retry = getByTestId(TESTID.offTreePanel).querySelector('button') as HTMLButtonElement;
    expect(retry.textContent).toBe(UI_COPY.actions.retryDecision);
    await user.click(retry);

    expect(queryByTestId(TESTID.feedbackPanel)).toBeNull();
    expect(props.onNext).not.toHaveBeenCalled();
    expect((getByTestId(TESTID.btnFold) as HTMLButtonElement).disabled).toBe(false);

    // Se puede elegir otra acción: vuelve a commitear y muestra su feedback.
    await user.click(getByTestId(TESTID.btnFold));
    expect(getByTestId(TESTID.feedbackPanel)).toBeTruthy();
    expect(getByTestId(TESTID.feedbackPanel).getAttribute('data-grade')).toBe('suboptimal');
    expect(props.onCommit).toHaveBeenCalledTimes(2);
  });
});
