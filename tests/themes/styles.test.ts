import { describe, expect, it } from 'vitest';
import { defaultTheme, parseTheme } from '../../src/themes/theme';
import {
  DEFAULT_STYLE,
  LEGACY_STYLES,
  labelCharEm,
  monthCharEm,
  monthLabelScaleOf,
  parseTitle,
  STYLES,
  styleData,
  styleFontQueries,
  styleGutterOf,
  styleIdOf,
  styleVars,
  TITLE_STYLE_IDS,
  titleBoostOf,
  titleCharEm,
} from '../../src/themes/styles';

describe('STYLES', () => {
  it('lists the six bold concepts with their labels, title faces and width factors', () => {
    expect([...TITLE_STYLE_IDS]).toEqual(['swiss', 'brutal', 'tiles', 'editorial', 'graph', 'pop']);
    expect(TITLE_STYLE_IDS.map((id) => STYLES[id].label)).toEqual(['Swiss', 'Brutal', 'Tiles', 'Editorial', 'Graph', 'Pop']);
    expect(STYLES.swiss.title.family).toMatch(/Helvetica/);
    expect(STYLES.brutal.title.family).toMatch(/Mono/);
    expect(STYLES.tiles.title.family).toMatch(/^'Fredoka'/);
    expect(STYLES.editorial.title).toMatchObject({ weight: 300, italic: true, transform: 'none' });
    expect(STYLES.editorial.title.family).toMatch(/^'Fraunces'/);
    expect(STYLES.graph.title.family).toMatch(/^'Jost'/);
    expect(STYLES.pop.title).toMatchObject({ weight: 700, transform: 'uppercase' });
    expect(STYLES.pop.title.family).toMatch(/^'Oswald'/);
    for (const id of TITLE_STYLE_IDS) expect(STYLES[id].idea, id).not.toBe('');
  });

  it('each style designs the whole sheet: labels, numerals and text in its own face', () => {
    for (const id of TITLE_STYLE_IDS) {
      const s = STYLES[id];
      expect(s.labels.family, id).toBe(s.title.family);
      expect(s.numerals.family, id).toBe(s.title.family);
      expect(s.text.family, id).toBe(s.title.family);
    }
  });

  it('the six come from different territories: no two share a face, a header and a block title treatment', () => {
    const shape = (id: (typeof TITLE_STYLE_IDS)[number]) => {
      const s = STYLES[id];
      return [s.title.family, s.header, s.blockHeading, s.lines.gutter > 0, s.lines.frame > 0, s.title.italic].join();
    };
    expect(new Set(TITLE_STYLE_IDS.map(shape)).size).toBe(6);
    expect(new Set(TITLE_STYLE_IDS.map((id) => STYLES[id].title.family)).size).toBe(6);
    expect(STYLES.swiss).toMatchObject({ header: 'accent', lines: { frame: 0, gutter: 0 } });
    expect(STYLES.brutal).toMatchObject({ header: 'invert', blockHeading: 'band' });
    expect(STYLES.brutal.lines.frame).toBeGreaterThan(STYLES.brutal.lines.inner * 4);
    expect(STYLES.tiles.lines.gutter).toBeGreaterThan(0);
    expect(STYLES.editorial).toMatchObject({ blockHeading: 'caps', months: { italic: true }, numerals: { italic: true } });
    expect(STYLES.pop).toMatchObject({ blockHeading: 'accent' });
  });

  it('sets a short title bigger than the standard steps in every style', () => {
    for (const id of TITLE_STYLE_IDS) expect(titleBoostOf(id), id).toBeGreaterThanOrEqual(2);
  });

  it('keeps marker cells writable: inner lines stay thin (Brutal, the black grid, at most 0.5 mm); only Tiles opens gutters', () => {
    for (const id of TITLE_STYLE_IDS) {
      expect(STYLES[id].lines.inner, id).toBeLessThanOrEqual(0.5);
      expect(STYLES[id].lines.ink, id).toBeLessThanOrEqual(id === 'brutal' ? 1 : 0.7);
    }
    expect(TITLE_STYLE_IDS.filter((id) => styleGutterOf(id) > 0)).toEqual(['tiles']);
  });
});

describe('parseTitle', () => {
  it('defaults missing or invalid values to the default style (Swiss), left', () => {
    expect(DEFAULT_STYLE).toBe('swiss');
    expect(parseTitle(undefined)).toEqual({ style: 'swiss', align: 'left' });
    expect(parseTitle('big')).toEqual({ style: 'swiss', align: 'left' });
    expect(parseTitle({ style: 'comic', align: 'right' })).toEqual({ style: 'swiss', align: 'left' });
    expect(parseTitle({ style: 'editorial' })).toEqual({ style: 'editorial', align: 'left' });
    expect(parseTitle({ style: 'tiles', align: 'center' })).toEqual({ style: 'tiles', align: 'center' });
  });
  it('maps the first five ids to their nearest concept', () => {
    expect(LEGACY_STYLES).toEqual({ classic: 'swiss', condensed: 'pop', light: 'graph', serif: 'editorial', rounded: 'tiles' });
    for (const [old, next] of Object.entries(LEGACY_STYLES)) {
      expect(parseTitle({ style: old, align: 'center' })).toEqual({ style: next, align: 'center' });
      expect(styleIdOf(old)).toBe(next);
    }
    expect(styleIdOf('pop')).toBe('pop');
    expect(styleIdOf(3)).toBeUndefined();
  });
  it('is part of the theme: a theme without it parses to the default', () => {
    expect(defaultTheme().title).toEqual({ style: 'swiss', align: 'left' });
    expect(parseTheme({ preset: 'navy' }).title).toEqual({ style: 'swiss', align: 'left' });
    expect(parseTheme({ preset: 'navy', title: { style: 'light', align: 'center' } }).title).toEqual({ style: 'graph', align: 'center' });
  });
});

describe('styleVars and styleData', () => {
  it('sets the type, line, frame and swatch tokens for every style', () => {
    for (const id of TITLE_STYLE_IDS) {
      const v = styleVars(id);
      for (const name of ['--font-title', '--title-style', '--font-label', '--font-numeral', '--numeral-style', '--font-text', '--label-case', '--month-style', '--month-label-scale', '--line-base', '--line-style', '--line-ink', '--frame-base', '--frame-style', '--frame-radius-base', '--swatch-w', '--swatch-h', '--swatch-radius']) {
        expect(v[name], `${id} ${name}`).toBeTruthy();
      }
    }
    expect(styleVars('pop')).toMatchObject({ '--font-title': STYLES.pop.title.family, '--title-weight': '700', '--title-transform': 'uppercase' });
    expect(styleVars('brutal')).toMatchObject({ '--frame-base': '2.4mm', '--line-ink': '100%' });
    expect(styleVars('editorial')).toMatchObject({ '--title-style': 'italic', '--month-style': 'italic', '--numeral-style': 'italic' });
    expect(styleVars('tiles')).toMatchObject({ '--swatch-radius': '50%' });
  });
  it('names the style and its header and block-title treatments as data attributes', () => {
    expect(styleData('swiss')).toEqual({ style: 'swiss', head: 'accent', blockHead: 'rule' });
    expect(styleData('brutal')).toEqual({ style: 'brutal', head: 'invert', blockHead: 'band' });
    expect(styleData('editorial')).toEqual({ style: 'editorial', head: 'rule', blockHead: 'caps' });
  });
  it('loads every self-hosted face a style uses; Swiss and Brutal use system faces', () => {
    expect(styleFontQueries('swiss')).toEqual([]);
    expect(styleFontQueries('brutal')).toEqual([]);
    expect(styleFontQueries('editorial')).toEqual([
      `italic 300 16px ${STYLES.editorial.title.family}`,
      `400 16px ${STYLES.editorial.title.family}`,
      `italic 400 16px ${STYLES.editorial.title.family}`,
    ]);
    expect(styleFontQueries('graph')).toContain(`500 16px ${STYLES.graph.title.family}`);
    expect(styleFontQueries('graph')).toContain(`400 16px ${STYLES.graph.title.family}`);
  });
});

describe('label fit factors', () => {
  it('follow the style: Pop caps are narrowest, Editorial spaced caps widest', () => {
    expect(labelCharEm('pop')).toBeCloseTo(0.63, 2);
    expect(labelCharEm('brutal')).toBeCloseTo(0.6, 2);
    expect(labelCharEm('editorial')).toBeCloseTo(0.93, 2);
    expect(labelCharEm('editorial', false)).toBeCloseTo(0.78, 2);
    expect(monthCharEm('editorial')).toBeCloseTo(0.6, 2);
    expect(monthCharEm('pop')).toBeCloseTo(0.62, 2);
  });
  it('month names grow with the style', () => {
    expect(TITLE_STYLE_IDS.map(monthLabelScaleOf)).toEqual([1.25, 1.2, 1.3, 1.45, 1, 1.6]);
  });
});

describe('titleCharEm', () => {
  it('keeps the table value for mixed case', () => {
    expect(titleCharEm('editorial', 'My 2027 Burgundy Wall Calendar')).toBe(0.58);
    expect(titleCharEm('swiss', 'Our year')).toBe(0.62);
    expect(titleCharEm('editorial', '2027')).toBe(0.58); // no letters
  });
  it('uses 0.72 when at least half the letters are capitals in a style that keeps the typed case', () => {
    expect(titleCharEm('editorial', 'THE JANSSENS 2027')).toBe(0.72);
    expect(titleCharEm('editorial', 'ABcd')).toBe(0.72);
    expect(titleCharEm('editorial', 'ABcde')).toBe(0.58);
    expect(titleCharEm('swiss', 'ÉÉN JAAR')).toBe(0.72);
  });
  it('leaves the styles that set their own case alone', () => {
    expect(titleCharEm('pop', 'THE JANSSENS 2027')).toBe(0.55);
    expect(titleCharEm('tiles', 'the janssens')).toBe(0.75);
    expect(titleCharEm('graph', 'the janssens')).toBe(0.62);
  });
});
