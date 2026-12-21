export const TITLE_STYLE_IDS = ['classic', 'condensed', 'light', 'serif', 'rounded'] as const;
export type TitleStyle = (typeof TITLE_STYLE_IDS)[number];
export type TitleAlign = 'left' | 'center';

export interface TitleSettings {
  style: TitleStyle;
  align: TitleAlign;
}

export interface TitleStyleSpec {
  label: string;
  /** CSS font-family; empty for Classic, which keeps the theme's own title font. */
  fontFamily: string;
  /** Font weight; 0 for Classic, which keeps the theme's own title weight. */
  weight: number;
  transform: 'none' | 'uppercase' | 'lowercase';
  tracking: string;
  /** Conservative average glyph width in em, for the title fit; holds for the fallback fonts as well. */
  charEm: number;
}

/** Display fonts are self-hosted (@fontsource, imported in main.ts); each stack falls back to a similar system face. */
export const TITLE_STYLES: Record<TitleStyle, TitleStyleSpec> = {
  classic: { label: 'Classic', fontFamily: '', weight: 0, transform: 'none', tracking: '-0.01em', charEm: 0.72 },
  condensed: { label: 'Condensed', fontFamily: "'Oswald', 'Arial Narrow', 'Roboto Condensed', sans-serif", weight: 700, transform: 'uppercase', tracking: '0.01em', charEm: 0.55 },
  light: { label: 'Thin', fontFamily: "'Jost', 'Futura', 'Century Gothic', 'Helvetica Neue', Arial, sans-serif", weight: 200, transform: 'lowercase', tracking: '0', charEm: 0.55 },
  serif: { label: 'Serif', fontFamily: "'Fraunces', Georgia, 'Times New Roman', serif", weight: 600, transform: 'none', tracking: '-0.01em', charEm: 0.62 },
  rounded: { label: 'Chunky', fontFamily: "'Fredoka', 'Arial Rounded MT Bold', 'Helvetica Neue', Arial, sans-serif", weight: 700, transform: 'uppercase', tracking: '0.01em', charEm: 0.75 },
};

export function defaultTitle(): TitleSettings {
  return { style: 'classic', align: 'left' };
}

/** Missing or unknown values fall back to Classic, left. */
export function parseTitle(value: unknown): TitleSettings {
  const input = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const style = TITLE_STYLE_IDS.find((id) => id === input['style']) ?? 'classic';
  const align: TitleAlign = input['align'] === 'center' ? 'center' : 'left';
  return { style, align };
}

/** Poster custom properties for a style: none for Classic (the theme's title font stays), else the font, weight, case and tracking. */
export function titleStyleVars(style: TitleStyle): Record<string, string> {
  const spec = TITLE_STYLES[style];
  const vars: Record<string, string> = { '--title-transform': spec.transform, '--title-tracking': spec.tracking };
  if (spec.fontFamily !== '') vars['--title-font'] = spec.fontFamily;
  if (spec.weight !== 0) vars['--title-font-weight'] = String(spec.weight);
  return vars;
}

/** The CSS font shorthand that loads a style's face (for document.fonts.load); undefined for Classic. */
export function titleFontQuery(style: TitleStyle): string | undefined {
  const spec = TITLE_STYLES[style];
  if (spec.fontFamily === '') return undefined;
  return `${spec.weight} 16px ${spec.fontFamily}`;
}
