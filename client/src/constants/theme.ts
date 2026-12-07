/**
 * Design tokens from docs/08-ui-design-system.md. Everything visual in the app reads from here.
 */
import { Platform } from 'react-native';

export const Colors = {
  light: {
    bg: '#F7F7F5',
    surface: '#FFFFFF',
    surfaceAlt: '#F1F2F0',
    border: '#E4E5E2',
    text: '#171A17',
    textSecondary: '#5F665F',
    textTertiary: '#8B918A',
    primary: '#15803D',
    onPrimary: '#FFFFFF',
    primarySoft: '#DCFCE7',
    accent: '#2563EB',
    accentSoft: '#DBEAFE',
    warning: '#B45309',
    warningSoft: '#FEF3C7',
    danger: '#B91C1C',
    dangerSoft: '#FEE2E2',
    success: '#15803D',
    overlay: 'rgba(0,0,0,0.45)',
    // legacy aliases (older call sites)
    background: '#F7F7F5',
    primaryText: '#FFFFFF',
    successSoft: '#DCFCE7',
    info: '#2563EB',
    infoSoft: '#DBEAFE',
    rail: '#FFFFFF',
  },
  dark: {
    bg: '#0C0D0C',
    surface: '#161815',
    surfaceAlt: '#1F221E',
    border: '#2B2F29',
    text: '#F2F3F0',
    textSecondary: '#A2A99F',
    textTertiary: '#737A70',
    primary: '#4ADE80',
    onPrimary: '#052E16',
    primarySoft: '#14532D',
    accent: '#93C5FD',
    accentSoft: '#1E3A8A',
    warning: '#FCD34D',
    warningSoft: '#78350F',
    danger: '#FCA5A5',
    dangerSoft: '#7F1D1D',
    success: '#4ADE80',
    overlay: 'rgba(0,0,0,0.6)',
    // legacy aliases (older call sites)
    background: '#0C0D0C',
    primaryText: '#052E16',
    successSoft: '#14532D',
    info: '#93C5FD',
    infoSoft: '#1E3A8A',
    rail: '#161815',
  },
} as const;

export type Theme = (typeof Colors)['light'] | (typeof Colors)['dark'];
export type ThemeColor = keyof Theme;
export type Scheme = 'light' | 'dark';

/** Eight muted hues for initials avatars; picked deterministically from the user id. */
export const AvatarHues = ['#C7E9D1', '#CFE3F7', '#F7E1C7', '#E9D5F5', '#F5D5D5', '#D5EDF0', '#EDE6C7', '#DDE3EA'] as const;
export const AvatarInk = '#1F2A24';

/** 8-pt grid. */
export const Spacing = {
  x1: 4, x2: 8, x3: 12, x4: 16, x5: 20, x6: 24, x8: 32, x10: 40,
  // legacy aliases (older call sites): xs 4, sm 8, md 16, lg 24, xl 32, xxl 40
  xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 40,
} as const;
export const Radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

export const Type = {
  display: { fontSize: 32, lineHeight: 40, fontWeight: '700' as const },
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700' as const },
  heading: { fontSize: 20, lineHeight: 28, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 26, fontWeight: '400' as const },
  bodyStrong: { fontSize: 16, lineHeight: 26, fontWeight: '600' as const },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
} as const;
export type TypeStyle = keyof typeof Type;

/** System fonts only; web gets an explicit CJK-aware stack. */
export const FontFamily: string | undefined = Platform.select({
  web: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif',
  default: undefined,
});

export const Elevation = {
  card: (scheme: Scheme) => (scheme === 'light' ? { boxShadow: '0 1px 2px rgba(0,0,0,0.06)' } : {}),
  sheet: { boxShadow: '0 -4px 16px rgba(0,0,0,0.08)' },
  fab: { boxShadow: '0 4px 12px rgba(0,0,0,0.18)' },
} as const;

export const Motion = { fast: 150, normal: 250, pressScale: 0.98, pressOpacity: 0.9, shimmer: 1200 } as const;

export const MaxContentWidth = 640;
export const WideBreakpoint = 900;
export const gutterFor = (width: number): number => (width >= 600 ? Spacing.x6 : Spacing.x4);
/** Touch target minimum. */
export const HitSize = 44;
/** Height reserved at the bottom of a scrolling screen when a StickyActionBar is shown. */
export const StickyBarHeight = 88;
