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
    expect(themeVars({ preset: 'sea', overrides: {}, monthColors: false, surfaces: true })).toMatchObject(PRESETS.sea.vars);
  });

  it('an ink override changes only --color-ink', () => {
    const base = themeVars({ preset: 'soft', overrides: {}, monthColors: false, surfaces: true });
    const next = themeVars({ preset: 'soft', overrides: { ink: '#112233' }, monthColors: false, surfaces: true });
    const changed = Object.keys(next).filter((k) => next[k] !== base[k]);
    expect(changed).toEqual(['--color-ink']);
    expect(next['--color-ink']).toBe('#112233');
  });

  it('maps paper, accent and weekend overrides', () => {
    const v = themeVars({ preset: 'soft', overrides: { paper: '#ffffff', accent: '#00aa00', weekend: '#eeeeee' }, monthColors: false, surfaces: true });
    expect([v['--color-paper'], v['--color-accent'], v['--color-weekend']]).toEqual(['#ffffff', '#00aa00', '#eeeeee']);
  });
});

describe('month colours', () => {
  for (const id of THEME_IDS) {
    it(`${id}: twelve colours, each at least 3:1 on paper`, () => {
      const v = themeVars({ preset: id, overrides: {}, monthColors: true, surfaces: true });
      for (let m = 1; m <= 12; m++) {
        const colour = v[`--month-${m}`];
        expect(colour, `--month-${m}`).toMatch(/^#[0-9a-f]{6}$/);
        expect(contrastRatio(colour ?? '', v['--color-paper'] ?? '')).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it('Ink months are greys', () => {
    const v = themeVars({ preset: 'ink', overrides: {}, monthColors: true, surfaces: true });
    for (let m = 1; m <= 12; m++) {
      const c = (v[`--month-${m}`] ?? '').slice(1);
      expect(c).toMatch(/^[0-9a-f]{6}$/);
      expect(c.slice(0, 2) === c.slice(2, 4) && c.slice(2, 4) === c.slice(4, 6)).toBe(true);
    }
  });
});
