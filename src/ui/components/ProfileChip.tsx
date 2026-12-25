// T6 (ani-frontend) — Chip de perfil de rival + aviso obligatorio (`profile-disclaimer`).
// Regla fijada por el plan:
//   - L1–L3 (`allowedProfiles = ['base']` y `street === 'preflop'`): NO se renderiza chip ni aviso.
//   - Resto (`allowedProfiles.length > 1` o `street !== 'preflop'`): chip con las opciones exactas de
//     `allowedProfiles` + `profile-disclaimer` completo SIEMPRE visible debajo.

import { UI_COPY } from '../../content/copy/ui.es';
import type { ProfileId, Street } from '../../domain/types';
import { TESTID } from '../dataTestIds';

export interface ProfileChipProps {
  activeProfile: ProfileId;
  allowedProfiles: ProfileId[];
  street: Street;
  onToggle?: (profile: ProfileId) => void;
}

/** El chip (y su aviso) sólo aplica cuando el nodo tiene perfil ajustable o ya no es preflop. */
export function isProfileChipVisible(allowedProfiles: ProfileId[], street: Street): boolean {
  return allowedProfiles.length > 1 || street !== 'preflop';
}

export function ProfileChip({ activeProfile, allowedProfiles, street, onToggle }: ProfileChipProps) {
  if (!isProfileChipVisible(allowedProfiles, street)) return null;

  return (
    <div className="profile-block">
      <div className="profile-chip" data-testid={TESTID.profileChip} role="group" aria-label="Perfil de rival">
        {allowedProfiles.map((profile) => {
          const active = profile === activeProfile;
          return (
            <button
              key={profile}
              type="button"
              className={`profile-chip__button${active ? ' profile-chip__button--active' : ''}`}
              data-profile={profile}
              aria-pressed={active}
              disabled={!onToggle}
              onClick={() => onToggle?.(profile)}
            >
              {UI_COPY.profiles[profile]}
            </button>
          );
        })}
      </div>
      <p className="profile-disclaimer" data-testid={TESTID.profileDisclaimer}>
        {UI_COPY.profileDisclaimer}
      </p>
    </div>
  );
}
