/**
 * Sheet styles: each one is a whole design concept for the sheet (title composition, header, numerals, cell shape,
 * accent use, side blocks and the public-holiday mark); the theme gives the colours. Everything a style sets lives
 * here: the poster gets it as custom properties (styleVars) plus data attributes (styleData), and
 * components/_sheet-style.css (shared treatments) and components/_style-<id>.css (the concept's signature) read them.
 * The stored id is `theme.title.style`; the ids of the first five styles still load (LEGACY_STYLES).
 *
 * Each concept is grounded in one of the owner's reference reels (Videos/Inspo/Calender):
 * Swiss: the2027.store + bnfane_ (a huge grotesk year, one red bar, a strict grid).
 * Brutal: justrachelvthings' heavy blocks pushed to print-shop extremes (thick frame, inverted bars, monospace).
 * Tiles: squigglylines.shop (rounded tiles with gaps on a coloured plate, chunky numerals).
 * Editorial: scorpiorisingmedia (a serif headline, spaced caps, fine rules, lots of paper).
 * Graph: _dshott's aligned grid and the burgundy calendar's little corner triangles (engineering pad, coordinates).
 * Pop: justrachelvthings (a colour block per month, huge condensed caps), set as Bauhaus shapes.
 */
export const TITLE_STYLE_IDS = ['swiss', 'brutal', 'tiles', 'editorial', 'graph', 'pop'] as const;
export type TitleStyle = (typeof TITLE_STYLE_IDS)[number];
export type TitleAlign = 'left' | 'center';

/** The first five styles (documents up to this change) and the bold concept nearest to each. */
export const LEGACY_STYLES: Record<string, TitleStyle> = {
  classic: 'swiss',
  condensed: 'pop',
  light: 'graph',
  serif: 'editorial',
  rounded: 'tiles',
};

/** New documents start in this style. */
export const DEFAULT_STYLE: TitleStyle = 'swiss';

export interface TitleSettings {
  style: TitleStyle;
  align: TitleAlign;
}

type Case = 'none' | 'uppercase' | 'lowercase';

export interface StyleSpec {
  label: string;
  /** One line for the picker: the concept. */
  idea: string;
  /**
   * Cap height of the label and numeral face, as a share of the font size: the OS/2 sCapHeight / unitsPerEm of the
   * bundled @fontsource face (tests/themes/cap-height.test.ts reads them). System faces take the smallest of their
   * stack: Swiss Liberation Sans (0.688; Helvetica 0.717, Arial 0.716), Brutal JetBrains Mono (0.73).
   */
  capRatio: number;
  title: {
    family: string;
    weight: number;
    italic: boolean;
    transform: Case;
    tracking: string;
    /**
     * Average glyph width in em for the title fit, measured for the bundled face (self-hosted; print, print set and PNG
     * wait for it). Styles that keep the typed case need more for capitals: see titleCharEm.
     */
    charEm: number;
    /** How much bigger than the standard title steps the style sets a title that fits (core/title.ts titleSizeMm boost). */
    scale: number;
  };
  /** Weekday and date-axis names, block titles and the legend. `upperEm` / `lowerEm`: widest glyph average measured for month and weekday names. */
  labels: { family: string; weight: number; case: Case; tracking: number; upperEm: number; lowerEm: number };
  /** Month names: their own weight, slant, case and size (the label track grows with `scale`). */
  months: { weight: number; italic: boolean; case: Case; tracking: number; scale: number; upperEm: number; lowerEm: number };
  /** Day numbers and the date header; `size` is the week grid day number as a share of the cell's short side. */
  numerals: { family: string; weight: number; italic: boolean; size: number };
  /** Running text on the sheet (notes, plan, to-dos, day labels). */
  text: { family: string; weight: number };
  /**
   * mm at A1 (scaled with the paper). Inner lines, their style and ink share; the outer frame, its style and corner
   * radius (0: none); `gutter`, the open space between cells (Tiles: a tile wall; 0: a closed grid).
   */
  lines: { inner: number; style: 'solid' | 'dotted'; ink: number; frame: number; frameStyle: 'solid' | 'double'; radius: number; gutter: number };
  /** The weekday / date header: a tint, a rule, an accent bar, inverted solid ink, or plain. */
  header: 'tint' | 'rule' | 'accent' | 'invert' | 'none';
  /** Block titles: an ink band, a heavy rule, spaced small caps over a fine rule, plain, a pill or an accent band. */
  blockHeading: 'band' | 'rule' | 'caps' | 'plain' | 'pill' | 'accent';
  /** Legend swatches. */
  swatch: 'square' | 'circle' | 'bar';
}

const GROTESK = "'Helvetica Neue', Helvetica, 'Liberation Sans', Arial, sans-serif";
const MONO = "'JetBrains Mono', 'DejaVu Sans Mono', 'Liberation Mono', Menlo, Consolas, monospace";
const OSWALD = "'Oswald', 'Arial Narrow', 'Roboto Condensed', sans-serif";
const JOST = "'Jost', 'Futura', 'Century Gothic', 'Helvetica Neue', Arial, sans-serif";
const FRAUNCES = "'Fraunces', Georgia, 'Times New Roman', serif";
const FREDOKA = "'Fredoka', 'Arial Rounded MT Bold', 'Helvetica Neue', Arial, sans-serif";

/** Faces that are not self-hosted (no document.fonts.load for them). */
const SYSTEM_FACES = new Set([GROTESK, MONO]);

/** Display fonts are self-hosted (@fontsource, imported in main.ts); each stack falls back to a similar system face. */
export const STYLES: Record<TitleStyle, StyleSpec> = {
  swiss: {
    label: 'Swiss',
    idea: 'A huge grotesk year, one red bar, a strict grid.',
    capRatio: 0.688,
    title: { family: GROTESK, weight: 700, italic: false, transform: 'none', tracking: '-0.05em', charEm: 0.62, scale: 4 },
    labels: { family: GROTESK, weight: 700, case: 'uppercase', tracking: 0.02, upperEm: 0.78, lowerEm: 0.64 },
    months: { weight: 700, italic: false, case: 'uppercase', tracking: 0, scale: 1.25, upperEm: 0.78, lowerEm: 0.64 },
    numerals: { family: GROTESK, weight: 700, italic: false, size: 0.3 },
    text: { family: GROTESK, weight: 400 },
    lines: { inner: 0.25, style: 'solid', ink: 0.35, frame: 0, frameStyle: 'solid', radius: 0, gutter: 0 },
    header: 'accent',
    blockHeading: 'rule',
    swatch: 'square',
  },
  brutal: {
    label: 'Brutal',
    idea: 'Thick black frames, inverted bars, monospace numerals.',
    capRatio: 0.73,
    title: { family: MONO, weight: 800, italic: false, transform: 'uppercase', tracking: '-0.04em', charEm: 0.6, scale: 3 },
    labels: { family: MONO, weight: 700, case: 'uppercase', tracking: 0, upperEm: 0.6, lowerEm: 0.6 },
    months: { weight: 800, italic: false, case: 'uppercase', tracking: 0, scale: 1.2, upperEm: 0.6, lowerEm: 0.6 },
    numerals: { family: MONO, weight: 700, italic: false, size: 0.28 },
    text: { family: MONO, weight: 400 },
    lines: { inner: 0.5, style: 'solid', ink: 1, frame: 2.4, frameStyle: 'solid', radius: 0, gutter: 0 },
    header: 'invert',
    blockHeading: 'band',
    swatch: 'square',
  },
  tiles: {
    label: 'Tiles',
    idea: 'Rounded tiles with gaps on a coloured plate, chunky numerals.',
    capRatio: 0.7,
    title: { family: FREDOKA, weight: 700, italic: false, transform: 'uppercase', tracking: '0.01em', charEm: 0.75, scale: 2.4 },
    labels: { family: FREDOKA, weight: 600, case: 'uppercase', tracking: 0.04, upperEm: 0.7, lowerEm: 0.6 },
    months: { weight: 700, italic: false, case: 'uppercase', tracking: 0.02, scale: 1.3, upperEm: 0.7, lowerEm: 0.6 },
    numerals: { family: FREDOKA, weight: 600, italic: false, size: 0.42 },
    text: { family: FREDOKA, weight: 500 },
    lines: { inner: 0, style: 'solid', ink: 0, frame: 0, frameStyle: 'solid', radius: 3, gutter: 2.2 },
    header: 'none',
    blockHeading: 'pill',
    swatch: 'circle',
  },
  editorial: {
    label: 'Editorial',
    idea: 'A giant italic serif year, hairline rules, lots of paper.',
    capRatio: 0.7,
    title: { family: FRAUNCES, weight: 300, italic: true, transform: 'none', tracking: '-0.03em', charEm: 0.58, scale: 3.6 },
    labels: { family: FRAUNCES, weight: 400, case: 'uppercase', tracking: 0.16, upperEm: 0.77, lowerEm: 0.62 },
    months: { weight: 400, italic: true, case: 'none', tracking: 0, scale: 1.45, upperEm: 0.72, lowerEm: 0.6 },
    numerals: { family: FRAUNCES, weight: 400, italic: true, size: 0.3 },
    text: { family: FRAUNCES, weight: 400 },
    lines: { inner: 0.2, style: 'solid', ink: 0.5, frame: 0, frameStyle: 'solid', radius: 0, gutter: 0 },
    header: 'rule',
    blockHeading: 'caps',
    swatch: 'bar',
  },
  graph: {
    label: 'Graph',
    idea: 'Engineering paper: an outlined year, graph cells, coordinates.',
    capRatio: 0.7,
    title: { family: JOST, weight: 500, italic: false, transform: 'uppercase', tracking: '0.02em', charEm: 0.62, scale: 2.8 },
    labels: { family: JOST, weight: 500, case: 'uppercase', tracking: 0.14, upperEm: 0.72, lowerEm: 0.56 },
    months: { weight: 500, italic: false, case: 'uppercase', tracking: 0.14, scale: 1, upperEm: 0.72, lowerEm: 0.56 },
    numerals: { family: JOST, weight: 500, italic: false, size: 0.2 },
    text: { family: JOST, weight: 400 },
    lines: { inner: 0.3, style: 'solid', ink: 0.7, frame: 0.8, frameStyle: 'solid', radius: 0, gutter: 0 },
    header: 'none',
    blockHeading: 'plain',
    swatch: 'square',
  },
  pop: {
    label: 'Pop',
    idea: 'A colour block per month, huge condensed caps, Bauhaus shapes.',
    capRatio: 0.81,
    title: { family: OSWALD, weight: 700, italic: false, transform: 'uppercase', tracking: '0', charEm: 0.55, scale: 3.2 },
    labels: { family: OSWALD, weight: 500, case: 'uppercase', tracking: 0.05, upperEm: 0.58, lowerEm: 0.52 },
    months: { weight: 700, italic: false, case: 'uppercase', tracking: 0.02, scale: 1.6, upperEm: 0.6, lowerEm: 0.54 },
    numerals: { family: OSWALD, weight: 700, italic: false, size: 0.36 },
    text: { family: OSWALD, weight: 400 },
    lines: { inner: 0.3, style: 'solid', ink: 0.45, frame: 0, frameStyle: 'solid', radius: 0, gutter: 0 },
    header: 'none',
    blockHeading: 'accent',
    swatch: 'circle',
  },
};

/** Legend swatch size (share of the line pitch) and corner radius per shape. */
const SWATCHES = {
  square: { w: 0.34, h: 0.34, radius: '0' },
  circle: { w: 0.36, h: 0.36, radius: '50%' },
  bar: { w: 0.7, h: 0.24, radius: '999px' },
} as const;

/** Width factor for text that is mostly capitals in a style that keeps the typed case. */
const CAPS_CHAR_EM = 0.72;

/**
 * Width factor (em) for fitting `text` in `style`. A style that keeps the typed case (transform none) uses 0.72 when
 * at least half the letters are capitals, since capitals run wider than its mixed-case average; otherwise the table value.
 */
export function titleCharEm(style: TitleStyle, text: string): number {
  const { transform, charEm } = STYLES[style].title;
  if (transform !== 'none') return charEm;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const capitals = text.match(/\p{Lu}/gu)?.length ?? 0;
  return letters > 0 && capitals * 2 >= letters ? Math.max(charEm, CAPS_CHAR_EM) : charEm;
}

/** Average glyph width (em, tracking included) of the label type; `cased` false is for text that ignores the label case. */
export function labelCharEm(style: TitleStyle, cased = true): number {
  const { case: textCase, tracking, upperEm, lowerEm } = STYLES[style].labels;
  return (cased && textCase === 'uppercase' ? upperEm : lowerEm) + tracking;
}

/** Average glyph width (em, tracking included) of the month names. */
export function monthCharEm(style: TitleStyle): number {
  const { months } = STYLES[style];
  return (months.case === 'uppercase' ? months.upperEm : months.lowerEm) + months.tracking;
}

/** Cap height (share of the font size) of the style's label and numeral face. */
export function capRatioOf(style: TitleStyle): number {
  return STYLES[style].capRatio;
}

/** How much bigger than the standard steps the style sets the title (core/title.ts). */
export function titleBoostOf(style: TitleStyle): number {
  return STYLES[style].title.scale;
}

/** The style's open space between cells (mm at A1; the poster scales it with the paper). */
export function styleGutterOf(style: TitleStyle): number {
  return STYLES[style].lines.gutter;
}

/** Size of the month names; the label track that holds them grows with it. */
export function monthLabelScaleOf(style: TitleStyle): number {
  return STYLES[style].months.scale;
}

export function defaultTitle(): TitleSettings {
  return { style: DEFAULT_STYLE, align: 'left' };
}

/** A stored style id: a current one, a first-generation one mapped to its nearest concept (LEGACY_STYLES), else undefined. */
export function styleIdOf(value: unknown): TitleStyle | undefined {
  if (typeof value !== 'string') return undefined;
  return TITLE_STYLE_IDS.find((id) => id === value) ?? LEGACY_STYLES[value];
}

/** Missing or unknown values fall back to the default style, left; the first five ids map to their nearest concept. */
export function parseTitle(value: unknown): TitleSettings {
  const input = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const style = styleIdOf(input['style']) ?? DEFAULT_STYLE;
  const align: TitleAlign = input['align'] === 'center' ? 'center' : 'left';
  return { style, align };
}

const mm = (value: number): string => `${value}mm`;

/** The style's custom properties: type, lines, frame and legend swatch (mm values at A1; the CSS scales them with the paper). */
export function styleVars(style: TitleStyle): Record<string, string> {
  const s = STYLES[style];
  const swatch = SWATCHES[s.swatch];
  return {
    '--font-title': s.title.family,
    '--title-weight': String(s.title.weight),
    '--title-style': s.title.italic ? 'italic' : 'normal',
    '--title-transform': s.title.transform,
    '--title-tracking': s.title.tracking,
    '--font-label': s.labels.family,
    '--label-weight': String(s.labels.weight),
    '--label-case': s.labels.case,
    '--label-tracking': `${s.labels.tracking}em`,
    '--month-weight': String(s.months.weight),
    '--month-style': s.months.italic ? 'italic' : 'normal',
    '--month-case': s.months.case,
    '--month-tracking': `${s.months.tracking}em`,
    '--month-label-scale': String(s.months.scale),
    '--font-numeral': s.numerals.family,
    '--numeral-weight': String(s.numerals.weight),
    '--numeral-style': s.numerals.italic ? 'italic' : 'normal',
    '--numeral-size': String(s.numerals.size),
    '--font-text': s.text.family,
    '--text-weight': String(s.text.weight),
    '--line-base': mm(s.lines.inner),
    '--line-style': s.lines.style,
    '--line-ink': `${Math.round(s.lines.ink * 100)}%`,
    '--frame-base': mm(s.lines.frame),
    '--frame-style': s.lines.frameStyle,
    '--frame-radius-base': mm(s.lines.radius),
    '--swatch-w': String(swatch.w),
    '--swatch-h': String(swatch.h),
    '--swatch-radius': swatch.radius,
  };
}

/** The data attributes components/_sheet-style.css keys the header and block-title treatments on. */
export function styleData(style: TitleStyle): Record<string, string> {
  const s = STYLES[style];
  return { style, head: s.header, blockHead: s.blockHeading };
}

/** CSS font shorthands that load every self-hosted face a style uses (for document.fonts.load); none for system faces. */
export function styleFontQueries(style: TitleStyle): string[] {
  const s = STYLES[style];
  const faces = [
    [s.title.family, `${s.title.italic ? 'italic ' : ''}${s.title.weight} 16px ${s.title.family}`],
    [s.labels.family, `${s.labels.weight} 16px ${s.labels.family}`],
    [s.labels.family, `${s.months.italic ? 'italic ' : ''}${s.months.weight} 16px ${s.labels.family}`],
    [s.numerals.family, `${s.numerals.italic ? 'italic ' : ''}${s.numerals.weight} 16px ${s.numerals.family}`],
    [s.text.family, `${s.text.weight} 16px ${s.text.family}`],
  ] as const;
  return [...new Set(faces.filter(([family]) => !SYSTEM_FACES.has(family)).map(([, query]) => query))];
}
