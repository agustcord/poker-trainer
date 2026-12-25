// T7 (ani-frontend) — Pantalla Progreso: XP separado de la habilidad, habilidad por tema (5 grupos)
// y por perfil (3), y la sección de fugas con el drill de 6 decisiones. Incluye export/import del
// progreso como archivo JSON local (sin servidor, sin cuenta).
//
// Jerarquía visual: 1) fugas accionables (lo único que pide una acción), 2) habilidad, 3) XP de
// avance (gamificación, no mide precisión) y 4) copia de seguridad.

import { useState, type CSSProperties } from 'react';
import { UI_COPY } from '../../content/copy/ui.es';
import type { ProfileId } from '../../domain/types';
import { computeLeaks, type LeakGroup } from '../../progress/leaks';
import { computeSkillByProfile, computeSkillByTheme, type ThemeGroup } from '../../progress/skill';
import { exportBackup, importBackup } from '../../storage/migrations';
import type { StoragePort } from '../../storage/types';
import { TESTID, skillGroupTestId, skillProfileTestId } from '../dataTestIds';
import type { Route } from '../navigation';
import { CURRICULUM, describeLeak, todayLocalISO, type AppState } from '../sessionController';

export interface ProgressScreenProps {
  state: AppState;
  nowMs: number;
  storage: StoragePort;
  onStartDrill: (leak: LeakGroup) => void;
  onNavigate: (route: Route) => void;
  /** Recarga el estado completo desde `storage` (se usa después de importar un backup). */
  onReload: () => Promise<void>;
}

const THEME_GROUPS: ThemeGroup[] = ['preflop', 'pot_odds_outs', 'spr', 'cbet_texturas', 'turn_river'];
const PROFILE_IDS: ProfileId[] = ['base', 'calling_station', 'nit'];
const THEME_LABELS = UI_COPY.themeLabels as Record<string, string>;

function profileLabel(profile: ProfileId): string {
  if (profile === 'base') return UI_COPY.skillBaselineLabel;
  return UI_COPY.profiles[profile];
}

/** Sólo presentación: ancho de la barra derivado del skill ya calculado por `progress/skill`. */
function skillMeterStyle(skill: number | null): CSSProperties {
  return { '--skill': `${skill ?? 0}%` } as CSSProperties;
}

interface ScreenMessage {
  kind: 'ok' | 'error';
  text: string;
}

export function ProgressScreen({
  state,
  nowMs,
  storage,
  onStartDrill,
  onNavigate,
  onReload,
}: ProgressScreenProps) {
  const [message, setMessage] = useState<ScreenMessage | null>(null);

  const skillByTheme = computeSkillByTheme(state.records, CURRICULUM);
  const skillByProfile = computeSkillByProfile(state.records, CURRICULUM);
  const { leaks } = computeLeaks(state.records, nowMs, CURRICULUM);

  async function handleExport() {
    setMessage(null);
    try {
      const backup = await exportBackup(storage, nowMs);
      const json = JSON.stringify(backup, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const anchor = document.createElement('a');
      anchor.download = `progreso-poker-${todayLocalISO(nowMs)}.json`;
      if (typeof URL.createObjectURL === 'function') {
        const url = URL.createObjectURL(blob);
        anchor.href = url;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
      } else {
        anchor.href = `data:application/json;charset=utf-8,${encodeURIComponent(json)}`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      }
      setMessage({ kind: 'ok', text: 'Copia de seguridad descargada.' });
    } catch (error) {
      setMessage({
        kind: 'error',
        text: `No se pudo exportar: ${error instanceof Error ? error.message : 'error desconocido'}`,
      });
    }
  }

  async function handleImportFile(file: File) {
    setMessage(null);
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('El archivo no es un JSON válido.');
      }
      await importBackup(storage, parsed);
      await onReload();
      setMessage({ kind: 'ok', text: 'Progreso importado correctamente.' });
    } catch (error) {
      setMessage({
        kind: 'error',
        text: `No se pudo importar: ${error instanceof Error ? error.message : 'archivo inválido'}`,
      });
    }
  }

  return (
    <main className="screen progress-screen" data-testid={TESTID.progressScreen}>
      <header className="screen-header">
        <h1 className="screen-title">{UI_COPY.screenTitles.progress}</h1>
      </header>

      <section className="leaks-block" aria-labelledby="leaks-title">
        <h2 id="leaks-title" className="block-title">
          Tus fugas
        </h2>
        <div className="leak-list" data-testid={TESTID.leakList}>
          {leaks.map((leak) => (
            <div
              key={leak.leakGroupKey}
              className="leak-item"
              data-testid={TESTID.leakItem}
              data-leak-key={leak.leakGroupKey}
            >
              <p className="leak-item__text">{describeLeak(leak)}</p>
              <p className="leak-item__meta">
                {leak.suboptimal} de {leak.n} decisiones con error en la ventana reciente.
              </p>
              <button
                type="button"
                className="screen-button screen-button--primary"
                data-testid={TESTID.leakDrillButton}
                onClick={() => onStartDrill(leak)}
              >
                {UI_COPY.actions.startDrill}
              </button>
            </div>
          ))}
        </div>
        {leaks.length === 0 && (
          <div className="leak-empty" data-testid={TESTID.leakEmpty}>
            <p className="leak-empty__text">{UI_COPY.emptyStates.leaks}</p>
            <button
              type="button"
              className="screen-button"
              onClick={() => onNavigate({ name: 'review_srs' })}
            >
              {UI_COPY.screenTitles.review}
            </button>
          </div>
        )}
      </section>

      <section className="skill-block" aria-labelledby="skill-theme-title">
        <h2 id="skill-theme-title" className="block-title">
          Habilidad por tema
        </h2>
        <ul className="skill-list">
          {THEME_GROUPS.map((group) => {
            const result = skillByTheme[group];
            return (
              <li
                key={group}
                className="skill-item"
                data-testid={skillGroupTestId(group)}
                data-skill={result.insufficient || result.skill === null ? undefined : String(result.skill)}
                data-muestra-chica={result.insufficient ? 'true' : undefined}
              >
                <span className="skill-item__label">{THEME_LABELS[group] ?? group}</span>
                <span className="skill-item__value">
                  {result.insufficient || result.skill === null
                    ? `Muestra chica (${result.n})`
                    : `${result.skill}`}
                </span>
                <span className="skill-meter" aria-hidden="true">
                  <span className="skill-meter__fill" style={skillMeterStyle(result.skill)} />
                </span>
              </li>
            );
          })}
        </ul>
        {state.records.length === 0 && <p className="block-hint">{UI_COPY.emptyStates.progress}</p>}
      </section>

      <section className="skill-block" aria-labelledby="skill-profile-title">
        <h2 id="skill-profile-title" className="block-title">
          Habilidad por perfil de rival
        </h2>
        <ul className="skill-list">
          {PROFILE_IDS.map((profile) => {
            const result = skillByProfile[profile];
            return (
              <li
                key={profile}
                className="skill-item"
                data-testid={skillProfileTestId(profile)}
                data-skill={result.insufficient || result.skill === null ? undefined : String(result.skill)}
                data-muestra-chica={result.insufficient ? 'true' : undefined}
              >
                <span className="skill-item__label">{profileLabel(profile)}</span>
                <span className="skill-item__value">
                  {result.insufficient || result.skill === null
                    ? `Muestra chica (${result.n})`
                    : `${result.skill}`}
                </span>
                <span className="skill-meter" aria-hidden="true">
                  <span className="skill-meter__fill" style={skillMeterStyle(result.skill)} />
                </span>
              </li>
            );
          })}
        </ul>
        <p className="block-hint">Solo decisiones postflop de primer intento con ese perfil activo.</p>
      </section>

      <section className="xp-card" aria-labelledby="xp-title">
        <h2 id="xp-title" className="block-title">
          XP de avance (no mide precisión por sí solo)
        </h2>
        <p className="xp-card__value" data-testid={TESTID.xpValue}>
          {state.meta.totalXp}
        </p>
      </section>

      <section className="backup-block" aria-labelledby="backup-title">
        <h2 id="backup-title" className="block-title">
          Copia de seguridad
        </h2>
        <div className="backup-actions">
          <button
            type="button"
            className="screen-button"
            data-testid={TESTID.exportProgressButton}
            onClick={handleExport}
          >
            {UI_COPY.actions.exportProgress}
          </button>
          <label className="backup-import">
            <span className="backup-import__label">{UI_COPY.actions.importProgress}</span>
            <input
              type="file"
              accept="application/json,.json"
              className="backup-import__input"
              data-testid={TESTID.importProgressInput}
              onChange={(event) => {
                const input = event.currentTarget;
                const file = input.files?.[0];
                if (!file) return;
                void handleImportFile(file).finally(() => {
                  input.value = '';
                });
              }}
            />
          </label>
        </div>
        {message && (
          <p
            className={`backup-message backup-message--${message.kind}`}
            data-testid="import-message"
            role={message.kind === 'error' ? 'alert' : 'status'}
          >
            {message.text}
          </p>
        )}
      </section>
    </main>
  );
}
