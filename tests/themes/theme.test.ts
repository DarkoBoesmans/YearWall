import { describe, expect, it } from 'vitest';
import { contrastRatio, luminance, PAPER_SWATCHES, PRESETS, themeVars } from '../../src/themes/theme';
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
    it(`${id}: ink >= 7:1, ink-soft >= 4.5:1, light presets have light paper`, () => {
      const v = PRESETS[id].vars;
      expect(contrastRatio(v['--color-ink'], v['--color-paper'])).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(v['--color-ink-soft'], v['--color-paper'])).toBeGreaterThanOrEqual(4.5);
      if (PRESETS[id].screenOnly) {
        expect(luminance(v['--color-paper'])).toBeLessThan(0.05);
      } else {
        expect(luminance(v['--color-paper']), 'paper luminance').toBeGreaterThanOrEqual(0.8);
        expect(contrastRatio('#000000', v['--color-paper'])).toBeGreaterThan(15);
      }
    });
  }

  it('lists eight presets, only Night is screen-only', () => {
    expect([...THEME_IDS]).toEqual(['soft', 'bold', 'ink', 'sea', 'sunset', 'forest', 'retro', 'night']);
    expect(THEME_IDS.filter((id) => PRESETS[id].screenOnly)).toEqual(['night']);
    expect(PRESETS.night.vars['--color-paper']).toBe('#14161b');
    expect(PRESETS.night.vars['--mark-tint']).toBe('35%');
    expect(PRESETS.soft.vars['--mark-tint']).toBe('28%');
  });

  it('the new presets each have their own paper and title font', () => {
    const papers = THEME_IDS.map((id) => PRESETS[id].vars['--color-paper']);
    expect(new Set(papers).size).toBe(papers.length);
    expect(PRESETS.retro.vars['--font-title']).toMatch(/Rockwell/);
    expect(PRESETS.retro.vars['--font-title']).not.toBe(PRESETS.soft.vars['--font-title']);
    expect(PRESETS.retro.vars['--font-title']).not.toMatch(/Courier/);
    expect(PRESETS.retro.vars['--font-title']).toMatch(/serif$/);
  });

  it('only Night asks the browser for dark form controls', () => {
    expect(PRESETS.night.vars['--color-scheme']).toBe('dark');
    for (const id of THEME_IDS.filter((t) => t !== 'night')) expect(PRESETS[id].vars['--color-scheme']).toBe('light');
  });

  it('has the labels and the Ink greyscale marks', () => {
    expect(THEME_IDS.map((id) => PRESETS[id].label)).toEqual(['Soft', 'Bold', 'Ink', 'Sea', 'Sunset', 'Forest', 'Retro', 'Night']);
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

describe('coloured paper', () => {
  const paperOf = { soft: '#f6efe3', bold: '#fff7ee', sea: '#eaf3f6', ink: '#ffffff' } as const;
  for (const [id, paper] of Object.entries(paperOf) as [keyof typeof paperOf, string][]) {
    it(`${id}: paper ${paper}, luminance >= 0.80`, () => {
      expect(PRESETS[id].vars['--color-paper']).toBe(paper);
      expect(luminance(paper)).toBeGreaterThanOrEqual(0.8);
    });
  }

  it('offers six swatches, each light and readable under every preset ink', () => {
    expect(PAPER_SWATCHES.map((s) => s.label)).toEqual(['White', 'Cream', 'Sage', 'Blush', 'Sky', 'Sand']);
    for (const { label, color } of PAPER_SWATCHES) {
      expect(luminance(color), label).toBeGreaterThanOrEqual(0.8);
      for (const id of THEME_IDS.filter((t) => !PRESETS[t].screenOnly)) {
        const v = PRESETS[id].vars;
        expect(contrastRatio(v['--color-ink'], color), `${label}/${id} ink`).toBeGreaterThanOrEqual(7);
        expect(contrastRatio(v['--color-ink-soft'], color), `${label}/${id} soft`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('colour surfaces', () => {
  it('emits the three surface tokens, different from the paper for the colourful presets', () => {
    for (const id of ['soft', 'bold', 'sea'] as const) {
      const v = themeVars({ preset: id, overrides: {}, monthColors: false, surfaces: true });
      expect(v['--surface-header'], id).not.toBe(v['--color-paper']);
      expect(v['--surface-month'], id).not.toBe(v['--color-paper']);
      expect(v['--surface-weekend'], id).toBe(v['--color-weekend']);
    }
  });

  it('surfaces off: header and month surfaces equal the paper, including a paper override', () => {
    for (const id of THEME_IDS) {
      const v = themeVars({ preset: id, overrides: { paper: '#e6efdf' }, monthColors: false, surfaces: false });
      expect(v['--surface-header']).toBe('#e6efdf');
      expect(v['--surface-month']).toBe('#e6efdf');
    }
  });

  for (const id of THEME_IDS) {
    it(`${id}: month colours are at least 3:1 on the month surface and the header band`, () => {
      const v = themeVars({ preset: id, overrides: {}, monthColors: true, surfaces: true });
      for (let m = 1; m <= 12; m++) {
        expect(contrastRatio(v[`--month-${m}`] ?? '', v['--surface-month'] ?? ''), `--month-${m}`).toBeGreaterThanOrEqual(3);
        // The big period label sits on the header band.
        expect(contrastRatio(v[`--month-${m}`] ?? '', v['--surface-header'] ?? ''), `--month-${m} on the header`).toBeGreaterThanOrEqual(3);
      }
      expect(contrastRatio(v['--color-ink'] ?? '', v['--surface-header'] ?? '')).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(v['--color-ink-soft'] ?? '', v['--surface-month'] ?? '')).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('fill labels', () => {
  const mix = (base: string, tint: string, amount: number): string => {
    const a = parseInt(base.slice(1), 16);
    const b = parseInt(tint.slice(1), 16);
    const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - amount) + ((b >> shift) & 255) * amount);
    return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0')}`;
  };
  for (const id of THEME_IDS) {
    it(`${id}: ink is at least 4.5:1 on every stripe the label can sit on`, () => {
      const v = themeVars({ preset: id, overrides: {}, monthColors: false, surfaces: true });
      const tint = Number.parseInt(v['--mark-tint'] ?? '28', 10) / 100;
      for (const colour of [v['--color-accent'] ?? '', '#C8553D', '#3A7CA5', '#6A994E', '#8E6C8A']) {
        const stripe = mix(v['--color-paper'] ?? '', colour, tint);
        expect(contrastRatio(v['--color-ink'] ?? '', stripe), `${colour} stripe`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
