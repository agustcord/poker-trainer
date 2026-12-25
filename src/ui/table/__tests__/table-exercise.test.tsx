// @vitest-environment jsdom
// T6 — Tests de la mesa de ejercicio: botones de mano (ningún botón habilitado cuelga),
// micro-pregunta, chip de perfil, accesibilidad mínima del DOM y reset al cambiar de spot.

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MICRO_QUESTION_COPY } from '../../../content/copy/microQuestions.es';
import { UI_COPY } from '../../../content/copy/ui.es';
import type { ButtonId, MicroQuestionRef, ProfileId, Spot } from '../../../domain/types';
import { BUTTON_TESTID, TESTID, microQuestionOptionTestId } from '../../dataTestIds';
import { TableExercise, type DecisionCommitPayload, type TableExerciseProps } from '../TableExercise';
import {
  FIXTURE_SPOTS,
  REAL_COMBOS,
  microQuestionForSpot,
  spotById,
  spotFromLesson,
} from './fixtures';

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
  const spies: Spies = { onCommit, onNext, onMarkReview, onToggleProfile };
  return {
    spot,
    activeProfile: spot.initialProfile,
    mode: 'lesson',
    microQuestion: null,
    allowReviewButton: true,
    ...overrides,
    ...spies,
    onCommitDecision: onCommit,
  };
}

function enabledButtons(spot: Spot): ButtonId[] {
  return spot.buttonOutcomes.filter((o) => o.enabled).map((o) => o.button);
}

describe('TableExercise — mesa y botones de mano', () => {
  it('monta la mesa con spot/concepto, pozo, stack, historial y cartas accesibles', () => {
    const spot = spotById('c-tamano-segun-textura::v0');
    const props = makeProps(spot);
    const { getByTestId } = render(<TableExercise {...props} />);

    const table = getByTestId(TESTID.tableScreen);
    expect(table.getAttribute('data-spot-id')).toBe(spot.id);
    expect(table.getAttribute('data-concept-id')).toBe(spot.conceptId);
    expect(getByTestId(TESTID.potAmount).textContent).toContain('bb');
    expect(getByTestId(TESTID.effectiveStack).textContent).toContain('bb');
    expect(getByTestId(TESTID.scriptHistory).textContent).toBeTruthy();

    const heroCards = getByTestId(TESTID.heroCards).querySelectorAll('[role="img"]');
    expect(heroCards.length).toBe(2);
    for (const card of Array.from(heroCards)) {
      expect(card.getAttribute('aria-label')).toMatch(/ de (espadas|corazones|diamantes|tréboles)$/);
    }
    const boardCards = getByTestId(TESTID.boardCards).querySelectorAll('[role="img"]');
    expect(boardCards.length).toBe(spot.board.length);
  });

  it('checked-to: `btn-call` muestra «Pasar» con data-testid estable y sublabel', () => {
    const spot = spotById('c-tamano-segun-textura::v0');
    expect(spot.callAmountBB).toBe(0);
    const props = makeProps(spot);
    const { getByTestId } = render(<TableExercise {...props} />);

    const call = getByTestId(TESTID.btnCall) as HTMLButtonElement;
    expect(call.textContent).toContain(UI_COPY.buttons.pass);
    expect(call.textContent).not.toContain(UI_COPY.buttons.call);
    expect(call.getAttribute('data-sub-label')).toBe('Pasar (0 bb)');
    expect(call.getAttribute('aria-label')).toContain('Pasar (0 bb)');
  });

  it('los 5 botones están siempre en el DOM con data-sub-label y estado disabled fiel al JSON', () => {
    const spot = spotById('c-river-call-exacto::v0');
    const props = makeProps(spot);
    const { getByTestId } = render(<TableExercise {...props} />);

    for (const outcome of spot.buttonOutcomes) {
      const button = getByTestId(BUTTON_TESTID[outcome.button]) as HTMLButtonElement;
      expect(button.getAttribute('type')).toBe('button');
      expect(button.getAttribute('data-sub-label')).toBe(outcome.sublabel);
      expect(button.disabled).toBe(!outcome.enabled);
    }
  });

  it('ningún botón habilitado cuelga: >= 20 combinaciones (spot, perfil) reales, 1 commit por click', async () => {
    const user = userEvent.setup({ delay: null });
    expect(REAL_COMBOS.length).toBeGreaterThanOrEqual(20);

    let iteraciones = 0;
    let combinaciones = 0;

    for (const combo of REAL_COMBOS) {
      const { spot, profile } = combo;
      const enabled = enabledButtons(spot);
      expect(enabled.length).toBeGreaterThan(0);
      combinaciones += 1;

      let checkedDisabled = false;
      for (const button of enabled) {
        const props = makeProps(spot, { activeProfile: profile, mode: 'lesson' });
        const { container, unmount } = render(<TableExercise {...props} />);

        if (!checkedDisabled) {
          for (const outcome of spot.buttonOutcomes) {
            if (outcome.enabled) continue;
            const domButton = container.querySelector(
              `[data-testid="${BUTTON_TESTID[outcome.button]}"]`,
            ) as HTMLButtonElement;
            expect(domButton.disabled).toBe(true);
          }
          checkedDisabled = true;
        }

        const domButton = container.querySelector(
          `[data-testid="${BUTTON_TESTID[button]}"]`,
        ) as HTMLButtonElement;
        expect(domButton.disabled).toBe(false);

        await user.click(domButton);
        iteraciones += 1;

        // Siempre aparece feedback (o aviso off-tree) de forma síncrona y se commitea 1 sola vez.
        expect(props.onCommit).toHaveBeenCalledTimes(1);
        const payload = props.onCommit.mock.calls[0][0];
        expect(payload.button).toBe(button);
        expect(payload.elapsedMs).toBeGreaterThanOrEqual(0);
        expect(
          container.querySelector(
            `[data-testid="${TESTID.feedbackPanel}"], [data-testid="${TESTID.offTreePanel}"]`,
          ),
        ).not.toBeNull();

        // Tras commitear: siguiente no re-commitea y ningún otro botón vuelve a disparar el commit.
        const nextButton = container.querySelector(
          `[data-testid="${TESTID.btnNextSpot}"]`,
        ) as HTMLButtonElement;
        await user.click(nextButton);
        expect(props.onNext).toHaveBeenCalledTimes(1);
        for (const other of enabled) {
          const otherButton = container.querySelector(
            `[data-testid="${BUTTON_TESTID[other]}"]`,
          ) as HTMLButtonElement;
          expect(otherButton.disabled).toBe(true);
        }
        const otherButton = container.querySelector(
          `[data-testid="${BUTTON_TESTID[enabled[(enabled.indexOf(button) + 1) % enabled.length]]}"]`,
        ) as HTMLButtonElement;
        await user.click(otherButton);
        expect(props.onCommit).toHaveBeenCalledTimes(1);

        unmount();
      }
    }

    const totalEnabledButtons = REAL_COMBOS.reduce(
      (acc, combo) => acc + enabledButtons(combo.spot).length,
      0,
    );
    expect(iteraciones).toBe(totalEnabledButtons);
    expect(iteraciones).toBeGreaterThanOrEqual(20);
    expect(combinaciones).toBe(REAL_COMBOS.length);
  }, 30000);

  it('reset al cambiar de spot: se limpia la decisión y los botones vuelven a habilitarse', async () => {
    const user = userEvent.setup({ delay: null });
    const spotA = spotById('c-pot-odds-call-claro::v0');
    const spotB = spotById('c-outs-color::v0');
    const props = makeProps(spotA);
    const { getByTestId, queryByTestId, rerender } = render(<TableExercise {...props} />);

    await user.click(getByTestId(TESTID.btnCall));
    expect(getByTestId(TESTID.feedbackPanel)).toBeTruthy();
    expect(props.onCommit).toHaveBeenCalledTimes(1);

    rerender(<TableExercise {...props} spot={spotB} />);
    expect(queryByTestId(TESTID.feedbackPanel)).toBeNull();
    expect((getByTestId(TESTID.btnCall) as HTMLButtonElement).disabled).toBe(false);

    await user.click(getByTestId(TESTID.btnCall));
    expect(props.onCommit).toHaveBeenCalledTimes(2);
    expect(getByTestId(TESTID.feedbackPanel)).toBeTruthy();
  });

  it('llama onNext desde «Siguiente decisión»', async () => {
    const user = userEvent.setup({ delay: null });
    const props = makeProps(spotById('c-pot-odds-call-claro::v0'));
    const { getByTestId } = render(<TableExercise {...props} />);
    await user.click(getByTestId(TESTID.btnCall));
    await user.click(getByTestId(TESTID.btnNextSpot));
    expect(props.onNext).toHaveBeenCalledTimes(1);
  });
});

describe('TableExercise — micro-pregunta', () => {
  const spot = spotById('c-pot-odds-call-claro::v0');
  const mq: MicroQuestionRef = microQuestionForSpot(spot);
  const copy = MICRO_QUESTION_COPY[mq.microQuestionId];
  const wrongOption = Object.keys(copy.options).find((id) => id !== mq.expectedOptionId) as string;

  it('opción correcta: fija estado, muestra nota y NO bloquea los botones de la mano', async () => {
    const user = userEvent.setup({ delay: null });
    const props = makeProps(spot, { microQuestion: mq });
    const { container, getByTestId } = render(<TableExercise {...props} />);

    expect(getByTestId(TESTID.microQuestion)).toBeTruthy();
    await user.click(getByTestId(microQuestionOptionTestId(mq.expectedOptionId)));

    const note = container.querySelector('[data-note="correct"]');
    expect(note).not.toBeNull();
    expect(note?.textContent).toBe(copy.correctNote);
    // Sólo se deshabilitan las opciones de la micro-pregunta.
    expect((getByTestId(microQuestionOptionTestId(mq.expectedOptionId)) as HTMLButtonElement).disabled).toBe(true);
    expect((getByTestId(microQuestionOptionTestId(wrongOption)) as HTMLButtonElement).disabled).toBe(true);
    expect((getByTestId(TESTID.microQuestionSkip) as HTMLButtonElement).disabled).toBe(true);
    expect((getByTestId(TESTID.btnCall) as HTMLButtonElement).disabled).toBe(false);

    await user.click(getByTestId(TESTID.btnCall));
    expect(props.onCommit).toHaveBeenCalledTimes(1);
    expect(props.onCommit.mock.calls[0][0].microQuestionResult).toBe('correct');
  });

  it('opción incorrecta: muestra wrongNote y el payload trae «wrong»', async () => {
    const user = userEvent.setup({ delay: null });
    const props = makeProps(spot, { microQuestion: mq });
    const { container, getByTestId } = render(<TableExercise {...props} />);

    await user.click(getByTestId(microQuestionOptionTestId(wrongOption)));
    const note = container.querySelector('[data-note="wrong"]');
    expect(note?.textContent).toBe(copy.wrongNote);
    await user.click(getByTestId(TESTID.btnCall));
    expect(props.onCommit.mock.calls[0][0].microQuestionResult).toBe('wrong');
  });

  it('«Omitir» fija el estado y el payload trae «skipped»', async () => {
    const user = userEvent.setup({ delay: null });
    const props = makeProps(spot, { microQuestion: mq });
    const { container, getByTestId } = render(<TableExercise {...props} />);

    await user.click(getByTestId(TESTID.microQuestionSkip));
    expect(container.querySelector('[data-note="wrong"]')?.textContent).toBe(copy.wrongNote);
    expect((getByTestId(microQuestionOptionTestId(mq.expectedOptionId)) as HTMLButtonElement).disabled).toBe(true);
    expect((getByTestId(TESTID.btnCall) as HTMLButtonElement).disabled).toBe(false);

    await user.click(getByTestId(TESTID.btnCall));
    expect(props.onCommit.mock.calls[0][0].microQuestionResult).toBe('skipped');
  });

  it('sin micro-pregunta o sin responder el payload trae «none»', async () => {
    const user = userEvent.setup({ delay: null });
    const withoutMq = makeProps(spot);
    const first = render(<TableExercise {...withoutMq} />);
    await user.click(first.getByTestId(TESTID.btnCall));
    expect(withoutMq.onCommit.mock.calls[0][0].microQuestionResult).toBe('none');
    first.unmount();

    const unanswered = makeProps(spot, { microQuestion: mq });
    const second = render(<TableExercise {...unanswered} />);
    await user.click(second.getByTestId(TESTID.btnCall));
    expect(unanswered.onCommit.mock.calls[0][0].microQuestionResult).toBe('none');
  });
});

describe('TableExercise — chip de perfil', () => {
  it('L1–L3 (preflop y sólo base): no se renderiza chip ni disclaimer', () => {
    const spot = spotById('c-manos-premium::v0');
    expect(spot.street).toBe('preflop');
    expect(spot.allowedProfiles).toEqual(['base']);
    const props = makeProps(spot);
    const { queryByTestId } = render(<TableExercise {...props} />);
    expect(queryByTestId(TESTID.profileChip)).toBeNull();
    expect(queryByTestId(TESTID.profileDisclaimer)).toBeNull();
  });

  it('postflop con sólo base: chip visible con opción base + disclaimer completo', () => {
    const spot = spotById('c-pot-odds-call-claro::v0');
    expect(spot.street).not.toBe('preflop');
    const props = makeProps(spot);
    const { getByTestId } = render(<TableExercise {...props} />);

    const chip = getByTestId(TESTID.profileChip);
    const buttons = chip.querySelectorAll('button[data-profile]');
    expect(buttons.length).toBe(1);
    expect(buttons[0].getAttribute('data-profile')).toBe('base');
    expect(getByTestId(TESTID.profileDisclaimer).textContent).toBe(UI_COPY.profileDisclaimer);
  });

  it('perfiles múltiples: opciones exactas de allowedProfiles y onToggleProfile al tocar', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotById('c-tamano-segun-textura::v0');
    const props = makeProps(spot);
    const { getByTestId } = render(<TableExercise {...props} />);

    const chip = getByTestId(TESTID.profileChip);
    const profiles = Array.from(chip.querySelectorAll('button[data-profile]')).map((b) =>
      b.getAttribute('data-profile'),
    );
    expect(profiles).toEqual(spot.allowedProfiles);
    expect(getByTestId(TESTID.profileDisclaimer).textContent).toBe(UI_COPY.profileDisclaimer);

    await user.click(chip.querySelector('button[data-profile="calling_station"]') as HTMLButtonElement);
    expect(props.onToggleProfile).toHaveBeenCalledTimes(1);
    expect(props.onToggleProfile).toHaveBeenCalledWith('calling_station');
  });
});

describe('TableExercise — accesibilidad mínima del DOM', () => {
  it('todos los botones son type=button con texto accesible no vacío; heading de feedback con foco y tabIndex=-1', async () => {
    const user = userEvent.setup({ delay: null });
    const spot = spotFromLesson('u4-l11');
    const mq = microQuestionForSpot(spot);
    const props = makeProps(spot, { microQuestion: mq });
    const { container, getByTestId } = render(<TableExercise {...props} />);

    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons.length).toBeGreaterThanOrEqual(6);
    for (const button of buttons) {
      expect(button.getAttribute('type')).toBe('button');
      const accessibleName = (button.getAttribute('aria-label') ?? button.textContent ?? '').trim();
      expect(accessibleName.length).toBeGreaterThan(0);
    }

    await user.click(getByTestId(BUTTON_TESTID[enabledButtons(spot)[0]]));
    const heading = getByTestId('feedback-heading');
    expect(heading.tagName).toMatch(/^H[1-6]$/);
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(heading);
  });

  it('todos los fixtures tienen los 5 botones con nombre accesible y sublabel visible', () => {
    for (const spot of FIXTURE_SPOTS) {
      const props = makeProps(spot);
      const { container, unmount } = render(<TableExercise {...props} />);
      for (const outcome of spot.buttonOutcomes) {
        const button = container.querySelector(
          `[data-testid="${BUTTON_TESTID[outcome.button]}"]`,
        ) as HTMLButtonElement;
        expect(button).not.toBeNull();
        expect(button.getAttribute('type')).toBe('button');
        expect(button.getAttribute('aria-label')).toBeTruthy();
        expect(button.textContent).toContain(outcome.sublabel);
      }
      unmount();
    }
  });
});
