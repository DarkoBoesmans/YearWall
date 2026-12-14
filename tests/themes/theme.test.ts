import { describe, expect, it } from 'vitest';
import { contrastRatio, PRESETS, themeVars } from '../../src/themes/theme';
import { THEME_IDS } from '../../src/themes/theme';

describe('contrastRatio', () => {
  it('is 21 for black on white and symmetric', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
  });
});

describe('PRESETS', () => {
  for (const id of THEME_IDS) {
    it(`${id}: light paper, ink >= 7:1, ink-soft >= 4.5:1`, () => {
      const v = PRESETS[id].vars;
      expect(contrastRatio(v['--color-ink'], v['--color-paper'])).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(v['--color-ink-soft'], v['--color-paper'])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio('#000000', v['--color-paper'])).toBeGreaterThan(15);
    });
  }

  it('has the labels and the Ink greyscale marks', () => {
    expect(THEME_IDS.map((id) => PRESETS[id].label)).toEqual(['Soft', 'Bold', 'Ink', 'Sea']);
    expect(PRESETS.ink.vars['--marks-filter']).toBe('grayscale(1)');
    expect(PRESETS.soft.vars['--marks-filter']).toBe('none');
    expect(PRESETS.bold.vars['--title-weight']).toBe('900');
    expect(PRESETS.bold.titleScale).toBe(1.15);
  });
});

describe('themeVars', () => {
  it('returns the preset values', () => {
    expect(themeVars({ preset: 'sea', overrides: {}, monthColors: false })).toMatchObject(PRESETS.sea.vars);
  });

  it('an ink override changes only --color-ink', () => {
    const base = themeVars({ preset: 'soft', overrides: {}, monthColors: false });
    const next = themeVars({ preset: 'soft', overrides: { ink: '#112233' }, monthColors: false });
    const changed = Object.keys(next).filter((k) => next[k] !== base[k]);
    expect(changed).toEqual(['--color-ink']);
    expect(next['--color-ink']).toBe('#112233');
  });

  it('maps paper, accent and weekend overrides', () => {
    const v = themeVars({ preset: 'soft', overrides: { paper: '#ffffff', accent: '#00aa00', weekend: '#eeeeee' }, monthColors: false });
    expect([v['--color-paper'], v['--color-accent'], v['--color-weekend']]).toEqual(['#ffffff', '#00aa00', '#eeeeee']);
  });
});
