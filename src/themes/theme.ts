import { defaultTitle, parseTitle, type TitleSettings } from './title-styles';

export const THEME_IDS = ['paper', 'wine', 'forest', 'navy', 'ochre', 'blush', 'spectrum', 'sand'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export interface ThemeOverrides {
  paper?: string;
  ink?: string;
  accent?: string;
  weekend?: string;
  titleScale?: number;
  dayScale?: number;
}
export interface Theme { preset: ThemeId; overrides: ThemeOverrides; monthColors: boolean; title: TitleSettings }

export const MIN_SCALE = 0.6;
export const MAX_SCALE = 1.6;
/** Below this ink-on-paper contrast an ink override is dropped on load. */
const MIN_INK_CONTRAST = 1.5;
/** Paper darker than this (relative luminance) counts as dark: a note in the panel, dark form controls on the poster. */
const DARK_PAPER_LUMINANCE = 0.3;
/** How much of the ink the secondary text keeps over the paper. */
const SOFT_INK = 0.7;

export type PaperTone = 'light' | 'dark';

/**
 * How the sheet shades itself, per paper tone. Light paper: weekend ink 7 %, marks are their own colour mixed into the
 * ground, the school wash is the mark colour. Dark paper stays one calm colour: weekend ink 4 %, the wash is the ink at 6 %
 * (no hue), and marks are the mark colour lifted towards the light ink (`keep` of the colour stays) at a modest opacity,
 * so they read as light chips that glow instead of muddy blotches.
 */
const TONES: Record<PaperTone, { weekend: number; wash: number; washHue: number; keep: number; tint: number; tintMonth: number }> = {
  light: { weekend: 0.07, wash: 0.18, washHue: 1, keep: 1, tint: 0.4, tintMonth: 0.25 },
  dark: { weekend: 0.04, wash: 0.06, washHue: 0, keep: 0.55, tint: 0.3, tintMonth: 0.2 },
};
/** Secondary text on a month colour is the month ink at this share over it (4.5:1 on every preset month). */
export const MONTH_SOFT_INK = 0.9;
/** On a month sheet a mark gets a solid edge: its colour keeps this share, the rest is the month ink (3:1 on every preset month). */
export const MARK_EDGE_KEEP = 0.4;
/** Lines are the ink at this share over the ground. */
const LINE_INK = 0.4;

export function defaultTheme(): Theme {
  return { preset: 'paper', overrides: {}, monthColors: false, title: defaultTitle() };
}

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

/** Presets from before the one-colour sheets, mapped to the nearest new one. */
const OLD_PRESETS: Record<string, ThemeId> = {
  soft: 'sand',
  bold: 'paper',
  ink: 'paper',
  sea: 'navy',
  sunset: 'blush',
  retro: 'ochre',
  night: 'navy',
  forest: 'forest',
};

function presetOf(value: unknown): ThemeId {
  const id = THEME_IDS.find((t) => t === value);
  if (id) return id;
  return (typeof value === 'string' ? OLD_PRESETS[value] : undefined) ?? 'paper';
}

export function parseTheme(value: unknown): Theme {
  const input = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const raw = typeof input['overrides'] === 'object' && input['overrides'] !== null ? (input['overrides'] as Record<string, unknown>) : {};
  const overrides: ThemeOverrides = {};
  for (const key of ['paper', 'ink', 'accent', 'weekend'] as const) {
    const v = raw[key];
    if (isHex(v)) overrides[key] = v;
  }
  const preset = presetOf(input['preset']);
  // Ink (almost) the colour of the paper is unreadable: compare the effective values, fall back to the preset ink.
  const presetVars = PRESETS[preset].vars;
  const paper = overrides.paper ?? presetVars['--color-paper'];
  if (overrides.ink !== undefined && contrastRatio(overrides.ink, paper) < MIN_INK_CONTRAST) delete overrides.ink;
  for (const key of ['titleScale', 'dayScale'] as const) {
    const v = raw[key];
    if (typeof v === 'number' && Number.isFinite(v)) overrides[key] = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v));
  }
  return { preset, overrides, monthColors: input['monthColors'] === true, title: parseTitle(input['title']) };
}

export type ThemeVarName =
  | '--color-paper'
  | '--color-ink'
  | '--color-accent'
  | '--font-title'
  | '--title-weight'
  | '--font-label'
  | '--label-case'
  | '--label-weight'
  | '--label-tracking'
  | '--label-stretch'
  | '--month-label-scale';
export type ThemeVars = Record<ThemeVarName, string>;

export interface Preset {
  label: string;
  vars: ThemeVars;
  /** The preset's own headline scale; the titleScale override multiplies it. */
  titleScale: number;
  /** Twelve colours, January first; each is a solid block when the theme has Colour per month on. */
  months: readonly string[];
  /** Ink and lines on a month colour. */
  monthInk: string;
  /** Size of the month names; 1 is the quiet default, the big styles use 1.6. */
  monthLabelScale: number;
  /** Colour per month is on when this preset is picked. */
  monthColorsByDefault?: boolean;
}

const SERIF = "Georgia, 'Iowan Old Style', 'Times New Roman', serif";
const GROTESQUE = "'Helvetica Neue', Helvetica, 'Liberation Sans', Arial, sans-serif";
const CONDENSED = "'Arial Narrow', 'Roboto Condensed', 'Liberation Sans Narrow', 'Nimbus Sans Narrow', 'Helvetica Neue', Arial, sans-serif";
const LIGHT = "'Helvetica Neue', 'Segoe UI', Arial, sans-serif";

const SPECTRUM_MONTHS = ['#C0365E', '#B22A63', '#AF4918', '#885D0C', '#5E6B19', '#2B723F', '#1D7170', '#2A6B96', '#2D5FA0', '#4A48A8', '#7A3A8C', '#8A2A3F'];
const EARTH_MONTHS = ['#B0243F', '#B64156', '#AD4B1D', '#8C5C07', '#5E6A18', '#2E6B3E', '#1D6F74', '#336994', '#2A5B8C', '#7A3A82', '#5F2D6B', '#9A2F48'];
const BERRY_MONTHS = ['#B5304F', '#B14360', '#A83A5E', '#9C3E7A', '#8A3F8F', '#6E48A0', '#5A4FA8', '#A8454D', '#9E5136', '#8E3A55', '#7E3C78', '#A33A72'];
const WINE_MONTHS = ['#7A2B3D', '#6B2A47', '#8A3A3A', '#7B3347', '#8D3F3F', '#6F2F33', '#5F2C52', '#823348', '#733A4A', '#68304F', '#8B3E4C', '#7A3050'];
const FOREST_MONTHS = ['#2F5A40', '#345F44', '#415E2F', '#345E4D', '#2B5A5A', '#455D32', '#375E4F', '#4D5C29', '#2D5F4D', '#3D5E39', '#2D5B4A', '#465D32'];
const NAVY_MONTHS = ['#2C4A72', '#35577F', '#2A5A78', '#395B89', '#2F4F86', '#485786', '#2B5E81', '#3E5280', '#335A94', '#2A4D6E', '#46568F', '#345E7D'];
const SAND_MONTHS = ['#8E4A3A', '#955738', '#75632B', '#64682E', '#4B6D3D', '#3E6E56', '#386A6A', '#3F6788', '#4B5F8A', '#62588A', '#7A4F7A', '#8A4A5E'];

type Typography = Pick<ThemeVars, '--font-label' | '--label-case' | '--label-weight' | '--label-tracking' | '--label-stretch'>;

/** Reel 1: small spaced caps. */
const SPACED_CAPS: Typography = { '--font-label': GROTESQUE, '--label-case': 'uppercase', '--label-weight': '500', '--label-tracking': '0.18em', '--label-stretch': 'normal' };
/** Reel 3: bold grotesque caps. */
const BOLD_GROTESQUE: Typography = { '--font-label': GROTESQUE, '--label-case': 'uppercase', '--label-weight': '700', '--label-tracking': '0.04em', '--label-stretch': 'normal' };
/** Reel 2a: bold condensed caps. */
const BOLD_CONDENSED: Typography = { '--font-label': CONDENSED, '--label-case': 'uppercase', '--label-weight': '700', '--label-tracking': '0.02em', '--label-stretch': 'condensed' };
/** Reel 2b: light lowercase. */
const LIGHT_LOWERCASE: Typography = { '--font-label': LIGHT, '--label-case': 'lowercase', '--label-weight': '300', '--label-tracking': '0.01em', '--label-stretch': 'normal' };
const SERIF_LABELS: Typography = { '--font-label': SERIF, '--label-case': 'none', '--label-weight': '400', '--label-tracking': '0.02em', '--label-stretch': 'normal' };

const WHITE = '#FFFFFF';

function preset(
  label: string,
  paper: string,
  ink: string,
  accent: string,
  title: { font: string; weight: string; scale?: number },
  type: Typography,
  months: readonly string[],
  monthInk: string,
  monthLabelScale: number,
  monthColorsByDefault = false,
): Preset {
  const base: Preset = {
    label,
    titleScale: title.scale ?? 1,
    months,
    monthInk,
    monthLabelScale,
    vars: {
      '--color-paper': paper,
      '--color-ink': ink,
      '--color-accent': accent,
      '--font-title': title.font,
      '--title-weight': title.weight,
      '--month-label-scale': String(monthLabelScale),
      ...type,
    },
  };
  return monthColorsByDefault ? { ...base, monthColorsByDefault } : base;
}

/** One colour per sheet: header, grid and blocks all sit on the paper. */
export const PRESETS: Record<ThemeId, Preset> = {
  paper: preset('Paper', '#FFFFFF', '#111111', '#D4452B', { font: GROTESQUE, weight: '700' }, BOLD_GROTESQUE, SPECTRUM_MONTHS, WHITE, 1),
  wine: preset('Wine', '#5E1F2E', '#F3E4D7', '#C8553D', { font: SERIF, weight: '400' }, SPACED_CAPS, WINE_MONTHS, '#F3E4D7', 1),
  forest: preset('Forest', '#24402F', '#EFE9DA', '#C8553D', { font: SERIF, weight: '400' }, SPACED_CAPS, FOREST_MONTHS, '#EFE9DA', 1),
  navy: preset('Navy', '#1D2F4A', '#E8EEF5', '#C8553D', { font: SERIF, weight: '400' }, SPACED_CAPS, NAVY_MONTHS, '#E8EEF5', 1),
  ochre: preset('Ochre', '#D4A444', '#140D02', '#8A2A1A', { font: LIGHT, weight: '300', scale: 1.1 }, LIGHT_LOWERCASE, EARTH_MONTHS, WHITE, 1.6),
  blush: preset('Blush', '#E7A9AE', '#2A0D16', '#8E1F45', { font: LIGHT, weight: '300', scale: 1.1 }, LIGHT_LOWERCASE, BERRY_MONTHS, WHITE, 1.6),
  spectrum: preset('Spectrum', '#F4F1EA', '#1E1E1E', '#D4452B', { font: CONDENSED, weight: '700', scale: 1.1 }, BOLD_CONDENSED, SPECTRUM_MONTHS, WHITE, 1.6, true),
  sand: preset('Sand', '#EDE4D3', '#2A2520', '#B5532F', { font: SERIF, weight: '400' }, SERIF_LABELS, SAND_MONTHS, WHITE, 1),
};

const OVERRIDE_VARS = {
  paper: '--color-paper',
  ink: '--color-ink',
  accent: '--color-accent',
  weekend: '--color-weekend',
} as const;

/** Paper swatches for the theme panel; picking one also picks a matching ink. */
export const PAPER_SWATCHES: { label: string; color: string }[] = [
  { label: 'White', color: '#FFFFFF' },
  { label: 'Sand', color: '#EDE4D3' },
  { label: 'Blush', color: '#E7A9AE' },
  { label: 'Ochre', color: '#D4A444' },
  { label: 'Forest', color: '#24402F' },
  { label: 'Navy', color: '#1D2F4A' },
  { label: 'Wine', color: '#5E1F2E' },
  { label: 'Black', color: '#161616' },
];

/** `base` with `amount` (0 to 1) of `tint` mixed in, as #rrggbb. */
export function mixHex(base: string, tint: string, amount: number): string {
  const a = parseInt(base.slice(1), 16);
  const b = parseInt(tint.slice(1), 16);
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - amount) + ((b >> shift) & 255) * amount);
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0')}`;
}

/** `preferred` when it reads on `paper` (7:1), otherwise near-black or cream, whichever contrasts more. */
export function inkFor(paper: string, preferred: string): string {
  if (contrastRatio(preferred, paper) >= 7) return preferred;
  const dark = '#111111';
  const light = '#F5F1EA';
  return contrastRatio(dark, paper) >= contrastRatio(light, paper) ? dark : light;
}

/** The tone of a paper colour: dark below luminance 0.3. */
export function paperTone(hex: string): PaperTone {
  return luminance(hex) < DARK_PAPER_LUMINANCE ? 'dark' : 'light';
}

/** A mark stripe over `ground` (hex): the same mix the poster CSS draws (`.day-fill__stripe`). `onMonth` is the month colour block. */
export function markStripe(tone: PaperTone, ink: string, markColour: string, ground: string, onMonth = false): string {
  const t = TONES[tone];
  return mixHex(ground, mixHex(ink, markColour, t.keep), onMonth ? t.tintMonth : t.tint);
}

/** The school-holiday wash over `ground`: the mark colour on light paper, the plain ink on dark. */
export function markWash(tone: PaperTone, ink: string, markColour: string, ground: string): string {
  const t = TONES[tone];
  return mixHex(ground, mixHex(ink, markColour, t.washHue), t.wash);
}

/** A mark's edge on a month sheet: the mark colour lifted towards the month ink, as the poster CSS draws it (`.month-ground--sheet`). */
export function markEdge(markColour: string, monthInk: string): string {
  return mixHex(markColour, monthInk, 1 - MARK_EDGE_KEEP);
}

/** A grid line (ink at 40 %) over `ground`. */
export function lineOver(ink: string, ground: string): string {
  return mixHex(ground, ink, LINE_INK);
}

/** Dark paper: markers have to be white or chalk, and printing it uses a lot of ink. */
export function isDarkPaper(hex: string): boolean {
  return paperTone(hex) === 'dark';
}

/** The preset's custom properties (month colours included) with the colour overrides on top. */
export function themeVars(theme: Theme): Record<string, string> {
  const preset = PRESETS[theme.preset];
  const vars: Record<string, string> = { ...preset.vars };
  preset.months.forEach((colour, i) => {
    vars[`--month-${i + 1}`] = colour;
  });
  vars['--month-ink'] = preset.monthInk;
  vars['--month-soft-mix'] = `${Math.round(MONTH_SOFT_INK * 100)}%`;
  vars['--mark-edge-keep'] = `${Math.round(MARK_EDGE_KEEP * 100)}%`;
  for (const [key, name] of Object.entries(OVERRIDE_VARS) as [keyof typeof OVERRIDE_VARS, string][]) {
    const value = theme.overrides[key];
    if (value !== undefined) vars[name] = value;
  }
  const paper = vars['--color-paper'] ?? '#ffffff';
  const ink = vars['--color-ink'] ?? '#000000';
  vars['--color-ink-soft'] = mixHex(paper, ink, SOFT_INK);
  const tone = paperTone(paper);
  const t = TONES[tone];
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  vars['--color-scheme'] = tone;
  vars['--paper-tone'] = tone;
  vars['--weekend-mix'] = pct(t.weekend);
  vars['--wash-mix'] = pct(t.wash);
  vars['--wash-hue'] = pct(t.washHue);
  vars['--mark-keep'] = pct(t.keep);
  vars['--mark-lift'] = 'var(--color-ink)';
  vars['--mark-tint'] = pct(t.tint);
  vars['--mark-tint-month'] = pct(t.tintMonth);
  vars['--adventure-line'] = tone === 'dark' ? 'var(--color-ink)' : 'var(--color-accent)';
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
