import { describe, expect, it } from 'vitest';
import { PUBLIC_HOLIDAY_COLOR } from '../../src/core/marks';
import { createDefaultDocument } from '../../src/model/document';
import {
  contrastRatio,
  defaultTheme,
  inkFor,
  isDarkPaper,
  mixHex,
  PAPER_SWATCHES,
  parseTheme,
  PRESETS,
  THEME_IDS,
  themeVars,
  type Theme,
} from '../../src/themes/theme';

const theme = (preset: Theme['preset'], extra: Partial<Theme> = {}): Theme => ({ preset, overrides: {}, monthColors: false, ...extra });

describe('contrastRatio', () => {
  it('is 21 for black on white and symmetric', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
  });
});

describe('PRESETS', () => {
  it('lists the eight presets in the planned order', () => {
    expect([...THEME_IDS]).toEqual(['paper', 'wine', 'forest', 'navy', 'ochre', 'blush', 'spectrum', 'sand']);
    expect(THEME_IDS.map((id) => PRESETS[id].label)).toEqual(['Paper', 'Wine', 'Forest', 'Navy', 'Ochre', 'Blush', 'Spectrum', 'Sand']);
  });

  for (const id of THEME_IDS) {
    it(`${id}: ink >= 7:1, soft ink >= 4.5:1, month ink >= 4.5:1 on all twelve month colours`, () => {
      const v = themeVars(theme(id));
      expect(contrastRatio(v['--color-ink'] ?? '', v['--color-paper'] ?? '')).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(v['--color-ink-soft'] ?? '', v['--color-paper'] ?? '')).toBeGreaterThanOrEqual(4.5);
      expect(PRESETS[id].months).toHaveLength(12);
      for (const month of PRESETS[id].months) {
        expect(contrastRatio(PRESETS[id].monthInk, month), `${month} under month ink`).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${id}: ink stays 4.5:1 on every mark fill on paper, and 3:1 on a month colour (stripes mix in at 30 % there)`, () => {
      const preset = PRESETS[id];
      const colours = [...createDefaultDocument(2027).categories.map((c) => c.color), PUBLIC_HOLIDAY_COLOR, preset.vars['--color-accent']];
      for (const colour of colours) {
        expect(contrastRatio(preset.vars['--color-ink'], mixHex(preset.vars['--color-paper'], colour, 0.45)), `${colour} on paper`).toBeGreaterThanOrEqual(4.5);
        for (const month of preset.months) {
          expect(contrastRatio(preset.monthInk, mixHex(month, colour, 0.3)), `${colour} on ${month}`).toBeGreaterThanOrEqual(3);
        }
      }
    });
  }

  it('the presets have their own paper', () => {
    const papers = THEME_IDS.map((id) => PRESETS[id].vars['--color-paper']);
    expect(new Set(papers).size).toBe(papers.length);
  });

  it('every preset sets the label typography tokens and a month label size', () => {
    for (const id of THEME_IDS) {
      const v = PRESETS[id].vars;
      for (const name of ['--font-title', '--font-label', '--label-case', '--label-weight', '--label-tracking', '--label-stretch'] as const) {
        expect(v[name], `${id} ${name}`).not.toBe('');
      }
      expect(['uppercase', 'lowercase', 'none']).toContain(v['--label-case']);
      expect(PRESETS[id].monthLabelScale).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('themeVars', () => {
  it('has no surface tokens and no header band colour', () => {
    for (const id of THEME_IDS) expect(Object.keys(themeVars(theme(id))).filter((k) => k.startsWith('--surface'))).toEqual([]);
  });

  it('emits the preset values, the twelve month colours and the month ink', () => {
    const v = themeVars(theme('spectrum'));
    expect(v).toMatchObject(PRESETS.spectrum.vars);
    PRESETS.spectrum.months.forEach((colour, i) => expect(v[`--month-${i + 1}`]).toBe(colour));
    expect(v['--month-ink']).toBe('#FFFFFF');
  });

  it('an ink override changes the ink and what is derived from it, nothing else', () => {
    const base = themeVars(theme('paper'));
    const next = themeVars(theme('paper', { overrides: { ink: '#112233' } }));
    const changed = Object.keys(next).filter((k) => next[k] !== base[k]);
    expect(changed.sort()).toEqual(['--color-ink', '--color-ink-soft']);
  });

  it('maps paper, accent and weekend overrides; a weekend variable only exists when overridden', () => {
    expect(themeVars(theme('paper'))['--color-weekend']).toBeUndefined();
    const v = themeVars(theme('paper', { overrides: { paper: '#ffffff', accent: '#00aa00', weekend: '#eeeeee' } }));
    expect([v['--color-paper'], v['--color-accent'], v['--color-weekend']]).toEqual(['#ffffff', '#00aa00', '#eeeeee']);
  });

  it('colour-scheme follows the effective paper luminance', () => {
    expect(themeVars(theme('paper'))['--color-scheme']).toBe('light');
    expect(themeVars(theme('wine'))['--color-scheme']).toBe('dark');
    expect(themeVars(theme('wine', { overrides: { paper: '#ffffff' } }))['--color-scheme']).toBe('light');
  });
});

describe('dark paper and ink', () => {
  it('isDarkPaper is true below luminance 0.3', () => {
    expect(['#5E1F2E', '#24402F', '#1D2F4A', '#161616'].map(isDarkPaper)).toEqual([true, true, true, true]);
    expect(['#FFFFFF', '#EDE4D3', '#E7A9AE', '#D4A444'].map(isDarkPaper)).toEqual([false, false, false, false]);
  });

  it('inkFor keeps the preferred ink when it reads, else the better of near-black and cream', () => {
    expect(inkFor('#FFFFFF', '#111111')).toBe('#111111');
    expect(inkFor('#5E1F2E', '#111111')).toBe('#F5F1EA');
    expect(inkFor('#FFFFFF', '#F5F1EA')).toBe('#111111');
    expect(inkFor('#161616', '#1F1505')).toBe('#F5F1EA');
  });

  it('offers eight paper swatches and every one reads with an automatic ink', () => {
    expect(PAPER_SWATCHES.map((s) => s.label)).toEqual(['White', 'Sand', 'Blush', 'Ochre', 'Forest', 'Navy', 'Wine', 'Black']);
    for (const { label, color } of PAPER_SWATCHES) {
      expect(contrastRatio(inkFor(color, '#111111'), color), label).toBeGreaterThanOrEqual(7);
    }
  });
});

describe('parseTheme', () => {
  it('defaults to Paper without surfaces', () => {
    expect(defaultTheme()).toEqual({ preset: 'paper', overrides: {}, monthColors: false });
    expect(parseTheme(undefined)).toEqual({ preset: 'paper', overrides: {}, monthColors: false });
  });

  it('migrates the old preset ids and drops surfaces', () => {
    const map = { soft: 'sand', bold: 'paper', ink: 'paper', sea: 'navy', sunset: 'blush', retro: 'ochre', night: 'navy', forest: 'forest' } as const;
    for (const [old, next] of Object.entries(map)) {
      expect(parseTheme({ preset: old, surfaces: true, monthColors: true })).toEqual({ preset: next, overrides: {}, monthColors: true });
    }
    expect(parseTheme({ preset: 'unknown' }).preset).toBe('paper');
  });

  it('keeps colour overrides and drops an unreadable ink', () => {
    expect(parseTheme({ preset: 'wine', overrides: { paper: '#ffffff', ink: '#fefefe', accent: '#00aa00' } }).overrides).toEqual({ paper: '#ffffff', accent: '#00aa00' });
  });
});
