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
export interface Theme { preset: ThemeId; overrides: ThemeOverrides; monthColors: boolean }

export const MIN_SCALE = 0.6;
export const MAX_SCALE = 1.6;

export function defaultTheme(): Theme {
  return { preset: 'soft', overrides: {}, monthColors: false };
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
  // Ink identical to paper would be unreadable: fall back to the preset ink.
  if (overrides.ink !== undefined && overrides.ink.toLowerCase() === overrides.paper?.toLowerCase()) delete overrides.ink;
  for (const key of ['titleScale', 'dayScale'] as const) {
    const v = raw[key];
    if (typeof v === 'number' && Number.isFinite(v)) overrides[key] = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v));
  }
  const preset = THEME_IDS.find((id) => id === input['preset']) ?? 'soft';
  return { preset, overrides, monthColors: input['monthColors'] === true };
}
