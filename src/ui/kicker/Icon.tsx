// Íconos SVG de Kicker (18 paths originales de K App.jsx L70–97), sin assets externos.

import type { ReactNode } from 'react';

export type IconName =
  | 'play'
  | 'review'
  | 'progress'
  | 'learn'
  | 'fold'
  | 'check'
  | 'call'
  | 'raise'
  | 'restart'
  | 'target'
  | 'spark'
  | 'chevron'
  | 'arrow'
  | 'clock'
  | 'info'
  | 'trophy'
  | 'card'
  | 'reset'
  | 'volume'
  | 'mute'
  | 'checkCircle'
  | 'alertCircle'
  | 'hint';

export interface IconProps {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 18 }: IconProps) {
  const paths: Record<IconName, ReactNode> = {
    play: (
      <>
        <path d="M5 4.8v14.4a1 1 0 0 0 1.54.84l10.8-7.2a1 1 0 0 0 0-1.68L6.54 3.96A1 1 0 0 0 5 4.8Z" />
        <path d="M19 8v8" />
      </>
    ),
    review: (
      <>
        <path d="M4 5.5h16M4 12h10M4 18.5h7" />
        <circle cx="18" cy="15.5" r="3.5" />
        <path d="m20.6 18.1 2 2" />
      </>
    ),
    progress: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
    learn: (
      <path d="M3.5 6.2A2.2 2.2 0 0 1 5.7 4H11v16H5.7a2.2 2.2 0 0 0-2.2 2.2V6.2ZM20.5 6.2A2.2 2.2 0 0 0 18.3 4H13v16h5.3a2.2 2.2 0 0 1 2.2 2.2V6.2Z" />
    ),
    fold: <path d="M6 6l12 12M18 6 6 18" />,
    check: <path d="m4.5 12.5 5 5L20 6.5" />,
    call: (
      <>
        <path d="M4 8h13M4 16h13" />
        <path d="m14 5 3 3-3 3M14 13l3 3-3 3" />
      </>
    ),
    raise: <path d="M12 20V5M6.5 10.5 12 5l5.5 5.5" />,
    restart: (
      <>
        <path d="M4 4v6h6" />
        <path d="M5.2 15a8 8 0 1 0 1.4-8.4L4 10" />
      </>
    ),
    target: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <circle cx="12" cy="12" r="4.5" />
        <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
      </>
    ),
    spark: (
      <>
        <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7L4.5 10.9 10.1 9 12 3.5Z" />
        <path d="M19 16.5v3M17.5 18h3" />
      </>
    ),
    chevron: <path d="m9 6 6 6-6 6" />,
    arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 11v5M12 8h.01" />
      </>
    ),
    trophy: (
      <>
        <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
        <path d="M8 6H4.5v1.5A3 3 0 0 0 7.5 10.5M16 6h3.5v1.5a3 3 0 0 1-3 3M12 13v3.5M8.5 20h7M10 16.5h4" />
      </>
    ),
    card: (
      <>
        <rect x="6" y="3.5" width="12" height="17" rx="2" />
        <path d="M12 8.5c-1.7 1.3-2.6 2.3-2.6 3.6a2.6 2.6 0 0 0 5.2 0c0-1.3-.9-2.3-2.6-3.6Z" />
      </>
    ),
    reset: (
      <>
        <path d="M4 4v6h6" />
        <path d="M5.2 15a8 8 0 1 0 1.4-8.4L4 10" />
      </>
    ),
    volume: (
      <>
        <path d="M11 5 6 9H3v6h3l5 4V5Z" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
      </>
    ),
    mute: (
      <>
        <path d="M11 5 6 9H3v6h3l5 4V5Z" />
        <path d="m16 9 5 6M21 9l-5 6" />
      </>
    ),
    checkCircle: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12.2 2.7 2.7L16 9.5" />
      </>
    ),
    alertCircle: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5.5M12 16.5h.01" />
      </>
    ),
    hint: (
      <>
        <path d="M9 18h6M10 21h4" />
        <path d="M8.2 14.5a6 6 0 1 1 7.6 0c-.8.6-1.3 1.3-1.3 2.5h-5c0-1.2-.5-1.9-1.3-2.5Z" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name] || paths.info}
    </svg>
  );
}
