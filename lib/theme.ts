export type AppTheme = {
  isDark: boolean;
  colors: {
    background: string;
    surface: string;
    surfaceMuted: string;
    card: string;
    text: string;
    muted: string;
    border: string;
    primary: string;
    tabTrack: string;
    warningSurface: string;
    warningText: string;
  };
};
export type ThemeMode = 'light' | 'dark' | 'system';
export const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];

export const EDITORIAL_COLORS = {
  oat: '#F6F2EA',
  paper: '#FFFEFC',
  sand: '#EEE9E0',
  biscuit: '#F0E2D2',
  cocoa: '#8C6D58',
  rose: '#E8C7B9',
  sage: '#DCE5D8',
  sky: '#DFE8EC',
  charcoal: '#262522',
  taupe: '#716B61',
  line: '#E2DCD1',
  terracotta: '#A45F3C',
  terracottaSoft: '#F2E2D5',
  amberSoft: '#F5EBDD',
  amberText: '#8A5A32',
  dangerSoft: '#F4E1DC',
  dangerText: '#944B3C',
} as const;

// Warm oat/chestnut coffee accent for selected day tabs, the mobile FAB,
// route actions, and the day hero. The lighter value keeps the editorial
// palette warm without making the mobile view feel heavy.

export const EDITORIAL_LAYOUT = {
  contentMaxWidth: 1180,
  pageGutter: 22,
  sectionGap: 18,
  cardRadius: 22,
  controlRadius: 15,
  touchTarget: 44,
} as const;

export const EDITORIAL_SPACE = {
  page: 24,
  section: 24,
  card: 20,
  compact: 12,
} as const;

export const EDITORIAL_TYPE = {
  display: 34,
  pageTitle: 28,
  sectionTitle: 19,
  cardTitle: 16,
  body: 14,
  support: 12,
  micro: 10,
} as const;

export const MOBILE_ACCENT_COFFEE = '#8C6D58' as const;
export const DAY_ACTIVE_COLOR = '#8C6D58' as const;
// Backwards-compatible aliases for callers that still use the previous tokens.
export const MOBILE_EARTH = MOBILE_ACCENT_COFFEE;
export const MOBILE_ACCENT_ORANGE = MOBILE_ACCENT_COFFEE;

const lightTheme: AppTheme = {
  isDark: false,
  colors: {
    background: EDITORIAL_COLORS.oat,
    surface: EDITORIAL_COLORS.paper,
    surfaceMuted: EDITORIAL_COLORS.sand,
    card: EDITORIAL_COLORS.paper,
    text: EDITORIAL_COLORS.charcoal,
    muted: EDITORIAL_COLORS.taupe,
    border: EDITORIAL_COLORS.line,
    primary: EDITORIAL_COLORS.terracotta,
    tabTrack: EDITORIAL_COLORS.sand,
    warningSurface: EDITORIAL_COLORS.amberSoft,
    warningText: EDITORIAL_COLORS.amberText,
  },
};

const darkTheme: AppTheme = {
  isDark: true,
  colors: {
    background: EDITORIAL_COLORS.charcoal,
    surface: '#292824',
    surfaceMuted: '#35322C',
    card: '#292824',
    text: EDITORIAL_COLORS.oat,
    muted: '#C8C1B5',
    border: '#514C43',
    primary: '#D5A77A',
    tabTrack: '#35322C',
    warningSurface: '#4A382A',
    warningText: '#E6B98D',
  },
};

export function getAppTheme(scheme: string | null | undefined): AppTheme {
  return scheme === 'dark' ? darkTheme : lightTheme;
}

export function getThemeForMode(mode: ThemeMode, systemScheme: string | null | undefined): AppTheme {
  return getAppTheme(mode === 'system' ? systemScheme : mode);
}
