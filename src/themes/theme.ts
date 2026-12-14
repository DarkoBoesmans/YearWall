export const THEME_IDS = ['soft', 'bold', 'ink', 'sea'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export interface ThemeOverrides {
  paper?: string;
  ink?: string;
  accent?: string;
  weekend?: string;
  titleScale?: number;
  dayScale?: number;
}
export interface Theme { preset: ThemeId; overrides: ThemeOverrides; monthColors: boolean; surfaces: boolean }

export const MIN_SCALE = 0.6;
export const MAX_SCALE = 1.6;
/** Below this ink-on-paper contrast an ink override is dropped on load. */
const MIN_INK_CONTRAST = 1.5;

export function defaultTheme(): Theme {
  return { preset: 'soft', overrides: {}, monthColors: false, surfaces: true };
}

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

export function parseTheme(value: unknown): Theme {
  const input = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const raw = typeof input['overrides'] === 'object' && input['overrides'] !== null ? (input['overrides'] as Record<string, unknown>) : {};
  const overrides: ThemeOverrides = {};
  for (const key of ['paper', 'ink', 'accent', 'weekend'] as const) {
    const v = raw[key];
    if (isHex(v)) overrides[key] = v;
  }
  const preset = THEME_IDS.find((id) => id === input['preset']) ?? 'soft';
  // Ink (almost) the colour of the paper is unreadable: compare the effective values, fall back to the preset ink.
  const presetVars = PRESETS[preset].vars;
  const paper = overrides.paper ?? presetVars['--color-paper'];
  if (overrides.ink !== undefined && contrastRatio(overrides.ink, paper) < MIN_INK_CONTRAST) delete overrides.ink;
  for (const key of ['titleScale', 'dayScale'] as const) {
    const v = raw[key];
    if (typeof v === 'number' && Number.isFinite(v)) overrides[key] = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v));
  }
  return { preset, overrides, monthColors: input['monthColors'] === true, surfaces: input['surfaces'] !== false };
}

export type ThemeVarName =
  | '--color-paper'
  | '--color-ink'
  | '--color-ink-soft'
  | '--color-line'
  | '--color-weekend'
  | '--color-today'
  | '--color-accent'
  | '--font-title'
  | '--title-weight'
  | '--marks-filter';
export type ThemeVars = Record<ThemeVarName, string>;

/** How much of a preset's tint is mixed into the paper for the header band and the month labels. */
const HEADER_TINT = 0.22;
const MONTH_TINT = 0.1;

export interface Preset {
  label: string;
  /** The colour the header band and the month/weekday surfaces are mixed from (paper + tint). */
  tint: string;
  vars: ThemeVars;
  /** The preset's own headline scale; the titleScale override multiplies it. */
  titleScale: number;
  /** Twelve muted colours, January first; used when the theme has Colour per month on. */
  months: readonly string[];
}

const SERIF = "Georgia, 'Iowan Old Style', 'Times New Roman', serif";
const HEAVY_SANS = "'Arial Black', 'Helvetica Neue', Arial, sans-serif";

/** Every preset is light paper with near-black or navy ink, so the poster stays writable on glass. */
export const PRESETS: Record<ThemeId, Preset> = {
  soft: {
    label: 'Soft',
    tint: '#c8553d',
    titleScale: 1,
    months: ['#4a70a5', '#417690', '#377b59', '#4e7b37', '#717133', '#896a3e', '#9e5d47', '#b04f57', '#ac4d7d', '#a04fb0', '#7b5db6', '#6464b9'],
    vars: {
      '--color-paper': '#f6efe3',
      '--color-ink': '#2b2a28',
      '--color-ink-soft': '#5f5a53',
      '--color-line': '#d9d5cd',
      '--color-weekend': '#e9dec9',
      '--color-today': '#f3d9a4',
      '--color-accent': '#c8553d',
      '--font-title': SERIF,
      '--title-weight': '400',
      '--marks-filter': 'none',
    },
  },
  bold: {
    label: 'Bold',
    tint: '#e4572e',
    titleScale: 1.15,
    months: ['#2073c5', '#17798c', '#157f5c', '#158428', '#847115', '#a7611b', '#ce3922', '#d72350', '#ce2295', '#a83adf', '#7450e2', '#4b64e2'],
    vars: {
      '--color-paper': '#fff7ee',
      '--color-ink': '#111111',
      '--color-ink-soft': '#4a4a4a',
      '--color-line': '#cfcac4',
      '--color-weekend': '#f7e4cf',
      '--color-today': '#ffd66b',
      '--color-accent': '#e4572e',
      '--font-title': HEAVY_SANS,
      '--title-weight': '900',
      '--marks-filter': 'none',
    },
  },
  ink: {
    label: 'Ink',
    tint: '#808080',
    titleScale: 1,
    months: ['#1c1c1c', '#242424', '#2c2c2c', '#353535', '#3d3d3d', '#454545', '#4d4d4d', '#555555', '#5d5d5d', '#666666', '#6e6e6e', '#767676'],
    vars: {
      '--color-paper': '#ffffff',
      '--color-ink': '#000000',
      '--color-ink-soft': '#595959',
      '--color-line': '#c4c4c4',
      '--color-weekend': '#ececec',
      '--color-today': '#d6d6d6',
      '--color-accent': '#3a3a3a',
      '--font-title': SERIF,
      '--title-weight': '400',
      '--marks-filter': 'grayscale(1)',
    },
  },
  sea: {
    label: 'Sea',
    tint: '#0f8b8d',
    titleScale: 1,
    months: ['#466faa', '#3b7491', '#32757b', '#31776c', '#327b57', '#327b3e', '#487731', '#7c5cbc', '#944eb7', '#5c64bc', '#4e68b7', '#3e7398'],
    vars: {
      '--color-paper': '#eaf3f6',
      '--color-ink': '#0b2540',
      '--color-ink-soft': '#3f5a73',
      '--color-line': '#c5d8e4',
      '--color-weekend': '#d5e7ee',
      '--color-today': '#bfe0e8',
      '--color-accent': '#0f8b8d',
      '--font-title': SERIF,
      '--title-weight': '400',
      '--marks-filter': 'none',
    },
  },
};

const OVERRIDE_VARS = {
  paper: '--color-paper',
  ink: '--color-ink',
  accent: '--color-accent',
  weekend: '--color-weekend',
} as const;

/** Paper swatches for the theme panel; each is light enough to write on with markers. */
export const PAPER_SWATCHES: { label: string; color: string }[] = [
  { label: 'White', color: '#ffffff' },
  { label: 'Cream', color: '#f6efe3' },
  { label: 'Sage', color: '#e6efdf' },
  { label: 'Blush', color: '#fbe9e4' },
  { label: 'Sky', color: '#e3eff8' },
  { label: 'Sand', color: '#f3e9d2' },
];

/** `base` with `amount` (0 to 1) of `tint` mixed in, as #rrggbb. */
function mixHex(base: string, tint: string, amount: number): string {
  const a = parseInt(base.slice(1), 16);
  const b = parseInt(tint.slice(1), 16);
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - amount) + ((b >> shift) & 255) * amount);
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0')}`;
}

/** The preset's custom properties (month colours and surfaces included) with the colour overrides on top. */
export function themeVars(theme: Theme): Record<string, string> {
  const vars: Record<string, string> = { ...PRESETS[theme.preset].vars };
  PRESETS[theme.preset].months.forEach((colour, i) => {
    vars[`--month-${i + 1}`] = colour;
  });
  for (const [key, name] of Object.entries(OVERRIDE_VARS) as [keyof typeof OVERRIDE_VARS, string][]) {
    const value = theme.overrides[key];
    if (value !== undefined) vars[name] = value;
  }
  // Surfaces follow the effective paper; off, they are the paper itself. The weekend shade is a function, not decoration, so it stays.
  const paper = vars['--color-paper'] ?? '#ffffff';
  const { tint } = PRESETS[theme.preset];
  vars['--surface-header'] = theme.surfaces ? mixHex(paper, tint, HEADER_TINT) : paper;
  vars['--surface-month'] = theme.surfaces ? mixHex(paper, tint, MONTH_TINT) : paper;
  vars['--surface-weekend'] = vars['--color-weekend'] ?? paper;
  return vars;
}

/** Headline scale: the preset default times the override. */
export function titleScaleOf(theme: Theme): number {
  return PRESETS[theme.preset].titleScale * (theme.overrides.titleScale ?? 1);
}

export function dayScaleOf(theme: Theme): number {
  return theme.overrides.dayScale ?? 1;
}

/** Relative luminance (0 black, 1 white) of a #rrggbb colour. */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG contrast ratio of two #rrggbb colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}
