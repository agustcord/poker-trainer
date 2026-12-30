// @vitest-environment jsdom
// Plan R4 (K2) — Tests de integración de la superficie Kicker real (`App` → `KickerApp`) en jsdom con
// `createMemoryStorage()` inyectado por `storageOverride`:
//  1. arranque directo en Jugar (sin Onboarding ni Mapa) y 4 pestañas principales
//  2. navegación por pestañas y por hash, incluido `#/aprender/desafios`
//  3. partida real hasta «Siguiente mano», «Última jugada» con sello y hand_log persistido e idempotente
//  4. persistencia entre montajes (mano, stack e historial de Revisión) y modo «Después» sin spoiler
//  5. Aprender con 17 lecciones, quiz de 3 opciones y progreso persistido en `lesson_progress`
//  6. Desafíos confinados con TableExercise + FeedbackPanel sellado y botón de vuelta a Aprender
//  7. reinicio honesto de sesión conservando el historial cerrado
//  8. rama `?spike=1` (harness de T1) sigue viva
//  9. contrato de scoring: `data-grade` mostrado === `grade` persistido en 30 combinaciones
// 10. curso inicial: marcado manual de leída persistido en `lesson_progress` y retomada
//     en la primera lección escrita no leída al reabrir
// 11. curso de matemáticas: marcado manual de leída persistido en `lesson_progress` y
//     retomada en el primer módulo no leído al reabrir

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../../App';
import { LESSONS } from '../../../game/lessons';
import type { ProfileId, Spot } from '../../../domain/types';
import { createMemoryStorage } from '../../../storage/memoryAdapter';
import type { StoragePort } from '../../../storage/types';
import { BUTTON_TESTID, TESTID } from '../../dataTestIds';
import {
  CURRICULUM,
  buildDrillRun,
  createEmptyAppState,
  recordDecision,
} from '../../sessionController';
import { TableExercise } from '../../table/TableExercise';

const NOW_MS = new Date(2026, 0, 15, 23, 30).getTime();

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  // Movimiento reducido en jsdom: acorta los delays NPC del motor a ~30 ms sin timers falsos.
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

function renderApp(storage: StoragePort) {
  return render(<App storageOverride={storage} initialNowMs={() => NOW_MS} />);
}

function spotById(id: string): Spot {
  const spot = CURRICULUM.spots.find((item) => item.id === id);
  if (!spot) throw new Error(`spot inexistente en el currículo: ${id}`);
  return spot;
}

async function waitForHeroDockEnabled() {
  await waitFor(
    () => {
      if (screen.queryByTestId(TESTID.siguienteMano)) return;
      const passBtn = screen.queryByTestId(TESTID.pasarIgualar) as HTMLButtonElement | null;
      const foldBtn = screen.queryByTestId(TESTID.dockFold) as HTMLButtonElement | null;
      expect(Boolean(passBtn && !passBtn.disabled) || Boolean(foldBtn && !foldBtn.disabled)).toBe(true);
    },
    { timeout: 5000 },
  );
}

async function playOneFullHand(user: ReturnType<typeof userEvent.setup>) {
  for (let guard = 0; guard < 80; guard++) {
    if (screen.queryByTestId(TESTID.siguienteMano)) return;
    await waitForHeroDockEnabled();
    if (screen.queryByTestId(TESTID.siguienteMano)) return;
    const passBtn = screen.getByTestId(TESTID.pasarIgualar) as HTMLButtonElement;
    const foldBtn = screen.getByTestId(TESTID.dockFold) as HTMLButtonElement;
    if (!passBtn.disabled) {
      await user.click(passBtn);
    } else if (!foldBtn.disabled) {
      await user.click(foldBtn);
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error('No se cerró la mano dentro del límite de decisiones del héroe');
}

describe('App Kicker — arranque y navegación', () => {
  it('arranca directo en Jugar sin Onboarding ni Mapa, con coach, dock y 4 pestañas principales', async () => {
    const storage = createMemoryStorage();
    renderApp(storage);

    const play = await screen.findByTestId(TESTID.pantallaJugar);
    expect(screen.queryByTestId(TESTID.onboardingScreen)).toBeNull();
    expect(screen.queryByTestId(TESTID.mapScreen)).toBeNull();
    expect(screen.getByTestId(TESTID.coachCard)).toBeTruthy();
    expect(screen.getByTestId(TESTID.pasarIgualar)).toBeTruthy();
    expect(screen.getByTestId(TESTID.subirApostar)).toBeTruthy();
    expect(screen.getByTestId(TESTID.dockFold)).toBeTruthy();
    expect(within(screen.getByTestId('kicker-app')).getAllByRole('link').length).toBeGreaterThanOrEqual(4);
    expect(screen.getByTestId(TESTID.tabJugar).getAttribute('aria-current')).toBe('page');
    expect(play.getAttribute('data-screen')).toBe('jugar');
  }, 15000);

  it('las 4 pestañas y el hash llevan a Jugar, Revisar, Progreso y Aprender (17 lecciones)', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);

    await user.click(screen.getByTestId(TESTID.tabRevisar));
    await screen.findByTestId(TESTID.pantallaRevisar);
    expect(window.location.hash).toBe('#/revisar');

    await user.click(screen.getByTestId(TESTID.tabProgreso));
    const progress = await screen.findByTestId(TESTID.pantallaProgreso);
    expect(progress.querySelectorAll('.kpi__label').length).toBe(4);
    expect(screen.getByTestId(TESTID.streakCount)).toBeTruthy();
    expect(screen.getByTestId(TESTID.freezeCount)).toBeTruthy();

    await user.click(screen.getByTestId(TESTID.tabAprender));
    const learn = await screen.findByTestId(TESTID.pantallaAprender);
    expect(within(learn).getAllByTestId(TESTID.lessonTab).length).toBe(LESSONS.length);
    expect(LESSONS.length).toBe(17);

    window.location.hash = '#/jugar';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await screen.findByTestId(TESTID.pantallaJugar);
  }, 15000);

  it('el arranque directo por URL #/aprender/desafios monta Desafíos con botón de vuelta a Aprender', async () => {
    const user = userEvent.setup({ delay: null });
    window.history.replaceState(null, '', '/#/aprender/desafios');
    const storage = createMemoryStorage();
    renderApp(storage);

    await screen.findByTestId(TESTID.desafiosScreen);
    await screen.findByTestId(TESTID.tableScreen);
    expect(screen.queryByTestId(TESTID.pantallaJugar)).toBeNull();

    await user.click(screen.getByTestId(TESTID.volverAprender));
    await screen.findByTestId(TESTID.pantallaAprender);
    expect(window.location.hash).toBe('#/aprender');
  }, 15000);
});

describe('App Kicker — mesa, coach y persistencia v2', () => {
  it('juega una mano completa con dock real, muestra Última jugada sellada y persiste en hand_log y Revisar', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    const view = renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);

    await playOneFullHand(user);
    const nextBtn = await screen.findByTestId(TESTID.siguienteMano);
    const ultima = screen.getByTestId(TESTID.ultimaJugada);
    expect(ultima).toBeTruthy();
    const ultimaSeal = screen.getByTestId(TESTID.ultimaJugadaSeal);
    expect(ultimaSeal.querySelector('[data-source-type="regla_probabilidad"]')).not.toBeNull();

    await waitFor(async () => {
      const logs = await storage.getAllHandLogs();
      expect(logs.length).toBe(1);
    });

    await user.click(nextBtn);
    await waitFor(() => {
      expect(screen.getByTestId(TESTID.handNumber).textContent).toContain('2');
    });

    await user.click(screen.getByTestId(TESTID.tabRevisar));
    const revisar = await screen.findByTestId(TESTID.pantallaRevisar);
    const timeline = await within(revisar).findByTestId('review-timeline');
    const items = within(timeline).getAllByTestId('timeline-item');
    expect(items.length).toBeGreaterThan(0);
    expect(timeline.querySelectorAll('[data-source-type]').length).toBe(items.length);
    expect(revisar.textContent).not.toContain('Ejemplos simulados hasta que cierres');
    expect((revisar.textContent ?? '').toLowerCase()).not.toContain('si recargás');

    // Desmontar y volver a montar con el mismo storage conserva mano, stack inicial y Revisión.
    view.unmount();
    window.history.replaceState(null, '', '/');
    renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);
    await waitFor(() => {
      expect(screen.getByTestId(TESTID.handNumber).textContent).toContain('2');
    });
    expect(screen.getByTestId(TESTID.heroStack).textContent).not.toBe('');
    await user.click(screen.getByTestId(TESTID.tabRevisar));
    const revisar2 = await screen.findByTestId(TESTID.pantallaRevisar);
    expect((await within(revisar2).findByTestId('review-timeline')).getAttribute('data-decision-count')).not.toBe(
      '0',
    );
    expect((await storage.getAllHandLogs()).length).toBe(1);
  }, 45000);

  it('coach post-acción: sin spoiler previo ni toggle, pista sólo bajo demanda y feedback al actuar', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);
    await waitForHeroDockEnabled();

    expect(screen.queryByTestId('coach-mode-after')).toBeNull();
    expect(screen.queryByTestId('coach-mode-live')).toBeNull();
    const coach = screen.getByTestId(TESTID.coachCard);
    const banner = screen.getByTestId('feedback-banner');
    await waitFor(() => {
      expect(within(coach).queryByTestId('equity-bar')).toBeNull();
      expect(coach.textContent).not.toContain('Mejor opción:');
      expect(coach.textContent).not.toContain('Pista pedida:');
      expect(banner.textContent).not.toContain('Mejor opción:');
      expect(coach.textContent).toContain('El coach analiza tu jugada cuando la hacés.');
    });

    const askBtn = screen.getByTestId('ask-hint') as HTMLButtonElement;
    await user.click(askBtn);
    await waitFor(() => {
      expect(coach.textContent).toContain('Pista pedida:');
      expect(banner.textContent).toContain('Pista pedida:');
    });

    const passBtn = screen.getByTestId(TESTID.pasarIgualar) as HTMLButtonElement;
    const foldBtn = screen.getByTestId(TESTID.dockFold) as HTMLButtonElement;
    await user.click(!passBtn.disabled ? passBtn : foldBtn);
    await screen.findByTestId(TESTID.ultimaJugada);
    await waitFor(() => {
      expect(banner.getAttribute('data-verdict')).toMatch(/acierto|ajuste|error/);
      expect(banner.textContent).toContain('Mejor opción:');
      expect(banner.textContent).not.toContain('Pista pedida:');
      expect(coach.textContent).not.toContain('Pista pedida:');
    });
  }, 15000);

  it('«Reiniciar sesión» arranca una sesión nueva en mano 1 con stack 1000 y conserva hand_log previo', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);

    await playOneFullHand(user);
    await user.click(await screen.findByTestId(TESTID.siguienteMano));
    await waitFor(() => {
      expect(screen.getByTestId(TESTID.handNumber).textContent).toContain('2');
    });
    await waitFor(async () => {
      expect((await storage.getAllHandLogs()).length).toBe(1);
    });

    await user.click(screen.getByTestId(TESTID.tabProgreso));
    const progress = await screen.findByTestId(TESTID.pantallaProgreso);
    await user.click(within(progress).getByTestId(TESTID.reiniciarSesion));

    await screen.findByTestId(TESTID.pantallaJugar);
    expect(screen.getByTestId(TESTID.handNumber).textContent).toContain('1');
    expect(screen.getByTestId(TESTID.heroStack).textContent).toBe('1.000');
    expect((await storage.getAllHandLogs()).length).toBe(1);
  }, 45000);
});

describe('App Kicker — Aprender y Desafíos', () => {
  it('quiz de 3 opciones guarda lesson_progress y conserva el estado al volver a montar', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    const firstLesson = LESSONS[0];
    const first = renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);

    await user.click(screen.getByTestId(TESTID.tabAprender));
    await screen.findByTestId(TESTID.pantallaAprender);
    await user.click(await screen.findByTestId(`quiz-option-${firstLesson.quiz.answer}`));

    await waitFor(async () => {
      const rec = await storage.getLessonProgress(firstLesson.id);
      expect(rec?.quizCorrect).toBe(true);
      expect(rec?.quizDone).toBe(true);
    });
    first.unmount();

    window.history.replaceState(null, '', '/');
    renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);
    await user.click(screen.getByTestId(TESTID.tabAprender));
    await screen.findByTestId(TESTID.pantallaAprender);
    await waitFor(() => {
      const correctBtn = screen.getByTestId(`quiz-option-${firstLesson.quiz.answer}`);
      expect(correctBtn.className).toContain('is-correct');
    });
  }, 20000);

  it('curso inicial: marcar leída persiste en lesson_progress y retoma en la primera no leída', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    const first = renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);

    await user.click(screen.getByTestId(TESTID.tabAprender));
    await screen.findByTestId(TESTID.pantallaAprender);
    await user.click(await screen.findByTestId(TESTID.modoCursoInicial));
    await screen.findByTestId(TESTID.introCourseScreen);

    // Sin marcar: contador en cero, primera lección abierta y botón sin pulsar.
    expect(screen.getByTestId(TESTID.introReadCount).textContent).toContain('0 de 8 leídas');
    const tabs = screen.getAllByTestId(TESTID.introLesson);
    expect(tabs[0].getAttribute('aria-pressed')).toBe('true');
    expect(tabs[0].className).not.toContain('is-done');
    expect(screen.getByTestId(TESTID.introToggleRead).getAttribute('aria-pressed')).toBe('false');

    // Marcar la 1 como leída: cambia en pantalla y se guarda en lesson_progress.
    await user.click(screen.getByTestId(TESTID.introToggleRead));
    await waitFor(async () => {
      const rec = await storage.getLessonProgress('c01l01');
      expect(rec?.read).toBe(true);
    });
    expect(screen.getByTestId(TESTID.introReadCount).textContent).toContain('1 de 8 leídas');
    expect(screen.getAllByTestId(TESTID.introLesson)[0].className).toContain('is-done');
    expect(screen.getByTestId(TESTID.introToggleRead).getAttribute('aria-pressed')).toBe('true');

    // Reapertura: el marcado persiste y se retoma en la primera lección no leída.
    first.unmount();
    window.history.replaceState(null, '', '/');
    renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);
    await user.click(screen.getByTestId(TESTID.tabAprender));
    await screen.findByTestId(TESTID.pantallaAprender);
    await user.click(await screen.findByTestId(TESTID.modoCursoInicial));
    await screen.findByTestId(TESTID.introCourseScreen);
    expect(screen.getByTestId(TESTID.introReadCount).textContent).toContain('1 de 8 leídas');
    const afterTabs = screen.getAllByTestId(TESTID.introLesson);
    expect(afterTabs[0].className).toContain('is-done');
    expect(afterTabs[1].getAttribute('aria-pressed')).toBe('true');
  }, 20000);

  it('curso inicial: el selector de capítulos abre la 2.1 y la navegación cruza capítulos', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);

    await user.click(screen.getByTestId(TESTID.tabAprender));
    await screen.findByTestId(TESTID.pantallaAprender);
    await user.click(await screen.findByTestId(TESTID.modoCursoInicial));
    await screen.findByTestId(TESTID.introCourseScreen);

    // Capítulo 1 activo por defecto: tres chips y el contador del capítulo 1.
    const chapters = screen.getAllByTestId(TESTID.introChapter);
    expect(chapters).toHaveLength(3);
    expect(chapters[0].getAttribute('aria-pressed')).toBe('true');
    expect(chapters[1].getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId(TESTID.introReadCount).textContent).toContain('0 de 8 leídas');

    // El chip del capítulo 2 abre la 2.1 con la lista y el contador de su capítulo.
    await user.click(chapters[1]);
    await waitFor(() => {
      expect(screen.getByTestId(TESTID.introReadCount).textContent).toContain('0 de 8 leídas');
    });
    const tabs2 = screen.getAllByTestId(TESTID.introLesson);
    expect(tabs2).toHaveLength(8);
    expect(tabs2[0].getAttribute('data-lesson-id')).toBe('c02l01');
    expect(tabs2[0].getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByTestId(TESTID.introChapter)[1].getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId(TESTID.introCourseScreen).textContent).toContain(
      'El asiento que manda: el botón',
    );

    // «Lección anterior» sale del capítulo 2 hacia la 1.8 y la lista vuelve al capítulo 1.
    await user.click(screen.getByRole('button', { name: 'Lección anterior' }));
    await waitFor(() => {
      expect(screen.getAllByTestId(TESTID.introLesson)[0].getAttribute('data-lesson-id')).toBe(
        'c01l01',
      );
    });
    expect(screen.getByTestId(TESTID.introCourseScreen).textContent).toContain(
      'Repaso y examen del capítulo',
    );
    expect(screen.getAllByTestId(TESTID.introChapter)[0].getAttribute('aria-pressed')).toBe('true');

    // «Siguiente lección» vuelve a entrar al capítulo 2 en la 2.1.
    await user.click(screen.getByRole('button', { name: /Siguiente lección/ }));
    await waitFor(() => {
      expect(screen.getByTestId(TESTID.introReadCount).textContent).toContain('0 de 8 leídas');
    });
    expect(screen.getByTestId(TESTID.introCourseScreen).textContent).toContain(
      'El asiento que manda: el botón',
    );
  }, 20000);

  it('curso de matemáticas: marcar leída persiste en lesson_progress y retoma en el primer módulo no leído', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    const first = renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);

    await user.click(screen.getByTestId(TESTID.tabAprender));
    await screen.findByTestId(TESTID.pantallaAprender);
    await user.click(await screen.findByTestId(TESTID.modoCurso));
    await screen.findByTestId(TESTID.cursoScreen);

    // Sin marcar: contador en cero, primer módulo abierto y botón sin pulsar.
    expect(screen.getByTestId(TESTID.mathReadCount).textContent).toContain('0 de 8 leídas');
    const tabs = screen.getAllByTestId(TESTID.courseModule);
    expect(tabs).toHaveLength(8);
    expect(tabs[0].getAttribute('aria-pressed')).toBe('true');
    expect(tabs[0].className).not.toContain('is-done');
    expect(screen.getByTestId(TESTID.mathToggleRead).getAttribute('aria-pressed')).toBe('false');

    // Marcar el módulo 1 como leído: cambia en pantalla y se guarda en lesson_progress.
    await user.click(screen.getByTestId(TESTID.mathToggleRead));
    await waitFor(async () => {
      const rec = await storage.getLessonProgress('m01');
      expect(rec?.read).toBe(true);
    });
    expect(screen.getByTestId(TESTID.mathReadCount).textContent).toContain('1 de 8 leídas');
    expect(screen.getAllByTestId(TESTID.courseModule)[0].className).toContain('is-done');
    expect(screen.getByTestId(TESTID.mathToggleRead).getAttribute('aria-pressed')).toBe('true');

    // Reapertura: el marcado persiste y se retoma en el primer módulo no leído.
    first.unmount();
    window.history.replaceState(null, '', '/');
    renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);
    await user.click(screen.getByTestId(TESTID.tabAprender));
    await screen.findByTestId(TESTID.pantallaAprender);
    await user.click(await screen.findByTestId(TESTID.modoCurso));
    await screen.findByTestId(TESTID.cursoScreen);
    expect(screen.getByTestId(TESTID.mathReadCount).textContent).toContain('1 de 8 leídas');
    const afterTabs = screen.getAllByTestId(TESTID.courseModule);
    expect(afterTabs[0].className).toContain('is-done');
    expect(afterTabs[1].getAttribute('aria-pressed')).toBe('true');
  }, 20000);

  it('Desafíos se alcanza sólo desde Aprender y monta spot sellado con TableExercise + FeedbackPanel', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();
    renderApp(storage);
    await screen.findByTestId(TESTID.pantallaJugar);

    expect(screen.queryByTestId(TESTID.tableScreen)).toBeNull();
    await user.click(screen.getByTestId(TESTID.tabAprender));
    await screen.findByTestId(TESTID.pantallaAprender);
    expect(screen.queryByTestId(TESTID.tableScreen)).toBeNull();

    await user.click(screen.getByTestId(TESTID.irADesafios));
    await screen.findByTestId(TESTID.desafiosScreen);
    expect(window.location.hash).toBe('#/aprender/desafios');
    const table = await screen.findByTestId(TESTID.tableScreen);
    const spot = spotById(table.getAttribute('data-spot-id') as string);
    const enabled = spot.buttonOutcomes.find((outcome) => outcome.enabled);
    expect(enabled).toBeDefined();

    await user.click(screen.getByTestId(BUTTON_TESTID[enabled!.button]));
    await screen.findByTestId(TESTID.feedbackPanel);
    expect(screen.getByTestId(TESTID.feedbackSeal).getAttribute('data-source-type')).toBeTruthy();

    await user.click(screen.getByTestId(TESTID.btnNextSpot));
    await waitFor(() => {
      const nextTable = screen.getByTestId(TESTID.tableScreen);
      expect(nextTable.getAttribute('data-spot-id')).not.toBe(spot.id);
    });

    await user.click(screen.getByTestId(TESTID.volverAprender));
    await screen.findByTestId(TESTID.pantallaAprender);
    expect(window.location.hash).toBe('#/aprender');
  }, 20000);
});

describe('App — rama heredada ?spike=1', () => {
  it('monta el panel de benchmark de T1 con el botón run-spike', async () => {
    window.history.pushState({}, '', '/?spike=1');
    render(<App />);
    await screen.findByTestId('run-spike');
    expect(window.location.search).toContain('spike=1');
  });
});

describe('contrato de scoring TableExercise ↔ sessionController', () => {
  it('el data-grade mostrado coincide con el grade persistido en 30 combinaciones spot × perfil', async () => {
    const user = userEvent.setup({ delay: null });
    const storage = createMemoryStorage();

    const combos: Array<{ spot: Spot; profile: ProfileId }> = [];
    for (const spot of CURRICULUM.spots) {
      for (const profile of spot.allowedProfiles) combos.push({ spot, profile });
    }
    const step = Math.ceil(combos.length / 30);
    const sample = combos.filter((_, index) => index % step === 0).slice(0, 30);
    expect(sample.length).toBe(30);

    for (const { spot, profile } of sample) {
      const enabled = spot.buttonOutcomes.find((outcome) => outcome.enabled);
      expect(enabled).toBeDefined();
      const button = enabled!.button;

      const view = render(
        <TableExercise
          spot={spot}
          activeProfile={profile}
          mode="lesson"
          microQuestion={null}
          onCommitDecision={() => {}}
          onNext={() => {}}
          onMarkReview={() => {}}
        />,
      );
      await user.click(screen.getByTestId(BUTTON_TESTID[button]));
      const shown = screen.getByTestId(TESTID.feedbackPanel).getAttribute('data-grade');
      view.unmount();

      const result = await recordDecision({
        state: createEmptyAppState(),
        storage,
        run: buildDrillRun([spot], 'contrato', 'contrato', profile, NOW_MS),
        spot,
        slotIndex: 1,
        profile,
        mode: 'lesson',
        chosenButton: button,
        elapsedMs: 100,
        microQuestionResult: 'none',
        nowMs: NOW_MS,
      });

      if (shown === 'off_tree') {
        expect(result.skippedScoring).toBe(true);
      } else {
        expect(result.skippedScoring).toBe(false);
        expect(result.record?.grade).toBe(shown);
      }
    }
  }, 60000);
});
