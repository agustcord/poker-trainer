// T6 (ani-frontend) — Contrato de `data-testid` fijado en §3.6 del plan maestro.
// Los IDs estáticos viven como strings literales en `TESTID`; los dinámicos se arman con helpers puros.

import type { ButtonId, MetricKey } from '../domain/types';

export const TESTID = {
  // Navegación / progreso (T7 los monta, el contrato vive acá)
  mapScreen: 'map-screen',
  streakCount: 'streak-count',
  freezeCount: 'freeze-count',
  navReview: 'nav-review',
  navProgress: 'nav-progress',
  navMap: 'nav-map',
  // Mesa (T6)
  tableScreen: 'table-screen',
  heroCards: 'hero-cards',
  boardCards: 'board-cards',
  potAmount: 'pot-amount',
  effectiveStack: 'effective-stack',
  scriptHistory: 'script-history',
  profileChip: 'profile-chip',
  profileDisclaimer: 'profile-disclaimer',
  microQuestion: 'micro-question',
  microQuestionSkip: 'micro-question-skip',
  btnFold: 'btn-fold',
  btnCall: 'btn-call',
  btnBet33: 'btn-bet33',
  btnBet75: 'btn-bet75',
  btnRaise: 'btn-raise',
  // Feedback (T6)
  feedbackPanel: 'feedback-panel',
  feedbackSeal: 'feedback-seal',
  feedbackBestAction: 'feedback-best-action',
  feedbackMotivo: 'feedback-motivo',
  feedbackMetrics: 'feedback-metrics',
  feedbackConsecuencia: 'feedback-consecuencia',
  btnRevealRunout: 'btn-reveal-runout',
  runoutResult: 'runout-result',
  runoutDisclaimer: 'runout-disclaimer',
  btnMarkReview: 'btn-mark-review',
  btnNextSpot: 'btn-next-spot',
  offTreePanel: 'off-tree-panel',
  // Repaso / SRS / progreso / onboarding (T7)
  reviewLoopPanel: 'review-loop-panel',
  btnExitReview: 'btn-exit-review',
  srsReviewScreen: 'srs-review-screen',
  progressScreen: 'progress-screen',
  xpValue: 'xp-value',
  leakList: 'leak-list',
  leakItem: 'leak-item',
  leakEmpty: 'leak-empty',
  leakDrillButton: 'leak-drill-button',
  exportProgressButton: 'export-progress-button',
  importProgressInput: 'import-progress-input',
  onboardingScreen: 'onboarding-screen',
  onboardingFinish: 'onboarding-finish',
  // K2 — Superficie Kicker (4 pestañas, dock, coach, última jugada y Desafíos)
  tabJugar: 'tab-jugar',
  tabRevisar: 'tab-revisar',
  tabProgreso: 'tab-progreso',
  tabAprender: 'tab-aprender',
  pantallaJugar: 'pantalla-jugar',
  pantallaRevisar: 'pantalla-revisar',
  pantallaProgreso: 'pantalla-progreso',
  pantallaAprender: 'pantalla-aprender',
  dockFold: 'dock-fold',
  pasarIgualar: 'pasar-igualar',
  subirApostar: 'subir-apostar',
  raiseSlider: 'raise-slider',
  siguienteMano: 'siguiente-mano',
  reiniciarSesion: 'reiniciar-sesion',
  coachCard: 'coach-card',
  equityBar: 'equity-bar',
  coachSeal: 'coach-sello',
  ultimaJugada: 'ultima-jugada',
  ultimaJugadaSeal: 'ultima-jugada-sello',
  irADesafios: 'ir-a-desafios',
  volverAprender: 'volver-a-aprender',
  handNumber: 'hand-number',
  heroStack: 'hero-stack',
  quizOption: 'quiz-option',
  lessonTab: 'lesson-tab',
  // Aprender: Lecciones | Curso inicial | Curso de matemáticas
  modoLecciones: 'modo-lecciones',
  modoCursoInicial: 'modo-curso-inicial',
  modoCurso: 'modo-curso',
  introCourseScreen: 'curso-inicial',
  introLesson: 'intro-lesson',
  introToggleRead: 'intro-toggle-read',
  introReadCount: 'intro-read-count',
  introChapter: 'intro-chapter',
  cursoScreen: 'curso-matematicas',
  courseModule: 'course-module',
  mathToggleRead: 'math-toggle-read',
  mathReadCount: 'math-read-count',
  desafiosScreen: 'desafios-screen',
  // R6 — materialidad de la mesa (fichas dibujadas y botón de dealer sobre el tapete)
  potChips: 'pot-chips',
  dealerButton: 'dealer-button',
} as const;

export const lessonNodeTestId = (lessonId: string): string => `lesson-node-${lessonId}`;
export const microQuestionOptionTestId = (optionId: string): string => `micro-question-option-${optionId}`;
export const skillGroupTestId = (group: string): string => `skill-group-${group}`;
export const skillProfileTestId = (profile: string): string => `skill-profile-${profile}`;
export const metricTestId = (key: MetricKey): string => `metric-${key}`;

/** R6 — cartas de un asiento rival: `npc-cards-1|2|3`. */
export const npcCards = (seat: number): string => `npc-cards-${seat}`;
/** R6 — pila de fichas apostadas por un asiento: `seat-chips-0..3`. */
export const seatChips = (seat: number): string => `seat-chips-${seat}`;

/** `data-testid` estable de cada botón de la mano (mapeo exacto de §3.6). */
export const BUTTON_TESTID: Record<ButtonId, string> = {
  fold: TESTID.btnFold,
  call: TESTID.btnCall,
  bet33: TESTID.btnBet33,
  bet75: TESTID.btnBet75,
  raise: TESTID.btnRaise,
};
