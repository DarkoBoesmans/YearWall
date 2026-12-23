import { describe, expect, it } from 'vitest';
import { defaultTheme, parseTheme } from '../../src/themes/theme';
import {
  labelCharEm,
  monthCharEm,
  monthLabelScaleOf,
  parseTitle,
  STYLES,
  styleData,
  styleFontQueries,
  styleVars,
  TITLE_STYLE_IDS,
  titleCharEm,
} from '../../src/themes/styles';

describe('STYLES', () => {
  it('lists the five styles with their labels, title faces and width factors', () => {
    expect([...TITLE_STYLE_IDS]).toEqual(['classic', 'condensed', 'light', 'serif', 'rounded']);
    expect(TITLE_STYLE_IDS.map((id) => STYLES[id].label)).toEqual(['Classic', 'Condensed', 'Light', 'Serif', 'Rounded']);
    expect(TITLE_STYLE_IDS.map((id) => STYLES[id].title.charEm)).toEqual([0.72, 0.55, 0.55, 0.62, 0.75]);
    expect(STYLES.classic.title.family).toMatch(/Helvetica/);
    expect(STYLES.condensed.title).toMatchObject({ weight: 700, transform: 'uppercase' });
    expect(STYLES.condensed.title.family).toMatch(/^'Oswald'/);
    expect(STYLES.light.title).toMatchObject({ weight: 200, transform: 'lowercase' });
    expect(STYLES.light.title.family).toMatch(/^'Jost'/);
    expect(STYLES.serif.title).toMatchObject({ weight: 600, transform: 'none' });
    expect(STYLES.serif.title.family).toMatch(/^'Fraunces'/);
    expect(STYLES.rounded.title).toMatchObject({ weight: 700, transform: 'uppercase' });
    expect(STYLES.rounded.title.family).toMatch(/^'Fredoka'/);
  });

  it('each style designs the whole sheet: labels, numerals and text in its own face', () => {
    for (const id of TITLE_STYLE_IDS) {
      const s = STYLES[id];
      expect(s.labels.family, id).toBe(s.title.family);
      expect(s.numerals.family, id).toBe(s.title.family);
      expect(s.text.family, id).toBe(s.title.family);
    }
  });

  it('the five are structurally distinct: header, block titles, swatches, lines and frame', () => {
    const shape = (id: (typeof TITLE_STYLE_IDS)[number]) => {
      const s = STYLES[id];
      return [s.header, s.blockHeading, s.swatch, s.lines.style, s.lines.frame > 0, s.lines.frameStyle, s.lines.radius > 0, s.months.italic].join();
    };
    expect(new Set(TITLE_STYLE_IDS.map(shape)).size).toBe(5);
    expect(new Set(TITLE_STYLE_IDS.map((id) => STYLES[id].blockHeading)).size).toBe(5);
    expect(STYLES.classic).toMatchObject({ header: 'tint', blockHeading: 'band', swatch: 'square', lines: { frame: 0, style: 'solid' } });
    expect(STYLES.condensed).toMatchObject({ header: 'rule', blockHeading: 'rule', numerals: { weight: 700 } });
    expect(STYLES.condensed.lines.frame).toBeGreaterThan(STYLES.condensed.lines.inner * 4);
    expect(STYLES.light).toMatchObject({ header: 'none', swatch: 'circle', labels: { case: 'lowercase' }, lines: { style: 'dotted', frame: 0 } });
    expect(STYLES.serif).toMatchObject({ blockHeading: 'caps', months: { italic: true }, lines: { frameStyle: 'double' } });
    expect(STYLES.rounded).toMatchObject({ blockHeading: 'pill', swatch: 'bar' });
    expect(STYLES.rounded.lines.radius).toBeGreaterThan(0);
  });

  it('keeps marker cells light: inner lines stay thin and never above half ink', () => {
    for (const id of TITLE_STYLE_IDS) {
      expect(STYLES[id].lines.inner, id).toBeLessThanOrEqual(0.35);
      expect(STYLES[id].lines.ink, id).toBeLessThanOrEqual(0.6);
    }
  });
});

describe('parseTitle', () => {
  it('defaults missing or invalid values to Classic, left', () => {
    expect(parseTitle(undefined)).toEqual({ style: 'classic', align: 'left' });
    expect(parseTitle('big')).toEqual({ style: 'classic', align: 'left' });
    expect(parseTitle({ style: 'comic', align: 'right' })).toEqual({ style: 'classic', align: 'left' });
    expect(parseTitle({ style: 'serif' })).toEqual({ style: 'serif', align: 'left' });
    expect(parseTitle({ style: 'rounded', align: 'center' })).toEqual({ style: 'rounded', align: 'center' });
  });
  it('is part of the theme: a theme without it parses to the default (stored ids unchanged)', () => {
    expect(defaultTheme().title).toEqual({ style: 'classic', align: 'left' });
    expect(parseTheme({ preset: 'navy' }).title).toEqual({ style: 'classic', align: 'left' });
    expect(parseTheme({ preset: 'navy', title: { style: 'light', align: 'center' } }).title).toEqual({ style: 'light', align: 'center' });
  });
});

describe('styleVars and styleData', () => {
  it('sets the type, line, frame and swatch tokens for every style', () => {
    for (const id of TITLE_STYLE_IDS) {
      const v = styleVars(id);
      for (const name of ['--font-title', '--font-label', '--font-numeral', '--font-text', '--label-case', '--month-style', '--month-label-scale', '--line-base', '--line-style', '--line-ink', '--frame-base', '--frame-style', '--frame-radius-base', '--swatch-w', '--swatch-h', '--swatch-radius']) {
        expect(v[name], `${id} ${name}`).toBeTruthy();
      }
    }
    expect(styleVars('condensed')).toMatchObject({ '--font-title': STYLES.condensed.title.family, '--title-weight': '700', '--title-transform': 'uppercase', '--frame-base': '1.2mm' });
    expect(styleVars('light')).toMatchObject({ '--line-style': 'dotted', '--label-case': 'lowercase', '--swatch-radius': '50%' });
    expect(styleVars('serif')).toMatchObject({ '--month-style': 'italic', '--frame-style': 'double' });
    expect(styleVars('rounded')).toMatchObject({ '--frame-radius-base': '4mm', '--swatch-radius': '999px' });
    expect(styleVars('rounded')['--swatch-w']).not.toBe(styleVars('rounded')['--swatch-h']);
  });
  it('names the style and its header and block-title treatments as data attributes', () => {
    expect(styleData('classic')).toEqual({ style: 'classic', head: 'tint', blockHead: 'band' });
    expect(styleData('serif')).toEqual({ style: 'serif', head: 'rule', blockHead: 'caps' });
  });
  it('loads every self-hosted face a style uses; Classic uses the system grotesk', () => {
    expect(styleFontQueries('classic')).toEqual([]);
    expect(styleFontQueries('serif')).toEqual([`600 16px ${STYLES.serif.title.family}`, `400 16px ${STYLES.serif.title.family}`, `italic 400 16px ${STYLES.serif.title.family}`]);
    expect(styleFontQueries('condensed')).toContain(`500 16px ${STYLES.condensed.title.family}`);
  });
});

describe('label fit factors', () => {
  it('follow the style: condensed caps are narrowest, serif spaced caps widest', () => {
    expect(labelCharEm('condensed')).toBeCloseTo(0.63, 2);
    expect(labelCharEm('light')).toBeCloseTo(0.57, 2);
    expect(labelCharEm('serif')).toBeCloseTo(0.89, 2);
    expect(labelCharEm('serif', false)).toBeCloseTo(0.74, 2);
    expect(monthCharEm('serif')).toBeCloseTo(0.6, 2);
    expect(monthCharEm('condensed')).toBeCloseTo(0.62, 2);
  });
  it('month names grow with the style', () => {
    expect(TITLE_STYLE_IDS.map(monthLabelScaleOf)).toEqual([1, 1.6, 1.6, 1.25, 1.3]);
  });
});

describe('titleCharEm', () => {
  it('keeps the table value for mixed case', () => {
    expect(titleCharEm('serif', 'My 2027 Burgundy Wall Calendar')).toBe(0.62);
    expect(titleCharEm('classic', 'Our year')).toBe(0.72);
    expect(titleCharEm('serif', '2027')).toBe(0.62); // no letters
  });
  it('uses 0.72 when at least half the letters are capitals in a style that keeps the typed case', () => {
    expect(titleCharEm('serif', 'THE JANSSENS 2027')).toBe(0.72);
    expect(titleCharEm('serif', 'ABcd')).toBe(0.72);
    expect(titleCharEm('serif', 'ABcde')).toBe(0.62);
    expect(titleCharEm('serif', 'ÉÉN JAAR')).toBe(0.72);
    expect(titleCharEm('classic', 'THE JANSSENS 2027')).toBe(0.72);
  });
  it('leaves the styles that set their own case alone', () => {
    expect(titleCharEm('condensed', 'THE JANSSENS 2027')).toBe(0.55);
    expect(titleCharEm('rounded', 'the janssens')).toBe(0.75);
    expect(titleCharEm('light', 'THE JANSSENS')).toBe(0.55);
  });
});
