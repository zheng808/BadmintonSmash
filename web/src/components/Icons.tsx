import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const base = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const IconHome = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V21h5v-6h4v6h5V9.5" />
  </svg>
);
export const IconCompass = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="m15.5 8.5-2 5-5 2 2-5z" />
  </svg>
);
export const IconWallet = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <path d="M3 7a2 2 0 0 1 2-2h13v4" />
    <path d="M3 7v10a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2" />
    <circle cx="16.5" cy="14.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);
export const IconUser = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
);
export const IconPin = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </svg>
);
export const IconClock = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);
export const IconCalendar = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </svg>
);
export const IconShare = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <path d="M12 3v12" />
    <path d="m8 7 4-4 4 4" />
    <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </svg>
);
export const IconPlus = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const IconChevronLeft = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <path d="m15 5-7 7 7 7" />
  </svg>
);
export const IconChevronDown = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <path d="m6 9 6 6 6-6" />
  </svg>
);
export const IconUsers = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-5-6.3" />
  </svg>
);
export const IconShuttle = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <path d="m14 10 6-6M9 15l-5 5" />
    <circle cx="11.5" cy="12.5" r="3.5" />
    <path d="m14 10 3 3-4 4-3-3" />
  </svg>
);
