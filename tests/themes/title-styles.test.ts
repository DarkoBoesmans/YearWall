import { describe, expect, it } from 'vitest';
import { defaultTheme, parseTheme } from '../../src/themes/theme';
import { parseTitle, TITLE_STYLE_IDS, TITLE_STYLES, titleCharEm, titleFontQuery, titleStyleVars } from '../../src/themes/title-styles';

describe('TITLE_STYLES', () => {
  it('lists the five styles with their labels, faces and width factors', () => {
    expect([...TITLE_STYLE_IDS]).toEqual(['classic', 'condensed', 'light', 'serif', 'rounded']);
    expect(TITLE_STYLE_IDS.map((id) => TITLE_STYLES[id].label)).toEqual(['Classic', 'Condensed', 'Thin', 'Serif', 'Chunky']);
    expect(TITLE_STYLE_IDS.map((id) => TITLE_STYLES[id].charEm)).toEqual([0.72, 0.55, 0.55, 0.62, 0.75]);
    expect(TITLE_STYLES.condensed).toMatchObject({ weight: 700, transform: 'uppercase' });
    expect(TITLE_STYLES.condensed.fontFamily).toMatch(/^'Oswald'/);
    expect(TITLE_STYLES.light).toMatchObject({ weight: 200, transform: 'lowercase' });
    expect(TITLE_STYLES.light.fontFamily).toMatch(/^'Jost'/);
    expect(TITLE_STYLES.serif).toMatchObject({ weight: 600, transform: 'none' });
    expect(TITLE_STYLES.serif.fontFamily).toMatch(/^'Fraunces'/);
    expect(TITLE_STYLES.rounded).toMatchObject({ weight: 700, transform: 'uppercase' });
    expect(TITLE_STYLES.rounded.fontFamily).toMatch(/^'Fredoka'/);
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
  it('is part of the theme: a theme without it parses to the default', () => {
    expect(defaultTheme().title).toEqual({ style: 'classic', align: 'left' });
    expect(parseTheme({ preset: 'navy' }).title).toEqual({ style: 'classic', align: 'left' });
    expect(parseTheme({ preset: 'navy', title: { style: 'light', align: 'center' } }).title).toEqual({ style: 'light', align: 'center' });
  });
});

describe('titleStyleVars', () => {
  it('keeps the theme font for Classic and sets the face for the others', () => {
    expect(titleStyleVars('classic')['--title-font']).toBeUndefined();
    expect(titleStyleVars('classic')['--title-font-weight']).toBeUndefined();
    expect(titleStyleVars('condensed')).toMatchObject({ '--title-font': TITLE_STYLES.condensed.fontFamily, '--title-font-weight': '700', '--title-transform': 'uppercase' });
  });
  it('gives a font query for the self-hosted faces only', () => {
    expect(titleFontQuery('classic')).toBeUndefined();
    expect(titleFontQuery('light')).toBe(`200 16px ${TITLE_STYLES.light.fontFamily}`);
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
