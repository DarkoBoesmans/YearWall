import { describe, expect, it } from 'vitest';
import {
  benchmarkNote,
  capMm,
  cellVerdict,
  formatLarge,
  formatSize,
  formatSmall,
  parseUnits,
  pitchVerdict,
  realSizeRows,
  textVerdict,
} from '../../src/wall/real-size';
import { HANG_CENTRE_CM, PERSON_CM, SOFA_CM, wallScene } from '../../src/wall/scene';
import { pageSize } from '../../src/core/paper';

describe('units', () => {
  it('parses to metric unless imperial', () => {
    expect(parseUnits('imperial')).toBe('imperial');
    expect(parseUnits('metric')).toBe('metric');
    expect(parseUnits(null)).toBe('metric');
    expect(parseUnits('furlongs')).toBe('metric');
  });
  it('formats small sizes in mm or inches and room sizes in cm or inches', () => {
    expect(formatSmall(8.485, 'metric')).toBe('8.5 mm');
    expect(formatSmall(16, 'metric')).toBe('16 mm');
    expect(formatSmall(25.4, 'imperial')).toBe('1 in');
    expect(formatSmall(10, 'imperial')).toBe('0.39 in');
    expect(formatLarge(594, 'metric')).toBe('59.4 cm');
    expect(formatLarge(841, 'imperial')).toBe('33.1 in');
    expect(formatSize({ widthMm: 594, heightMm: 841 }, 'metric', formatLarge)).toBe('59.4 \u00d7 84.1 cm');
  });
});

describe('verdicts against the benchmarks', () => {
  it('writing lines: 10 mm markers, 8 mm fine marker, 6 mm pen', () => {
    expect(pitchVerdict(16).text).toBe('Good for markers');
    expect(pitchVerdict(8.48).text).toBe('Good for a fine marker');
    expect(pitchVerdict(7).text).toBe('Pen only');
    expect(pitchVerdict(5).tone).toBe('poor');
  });
  it('cells: the shorter side counts', () => {
    expect(cellVerdict({ widthMm: 18.4, heightMm: 43.6 }).text).toBe('Good for markers');
    expect(cellVerdict({ widthMm: 10.2, heightMm: 8 }).text).toBe('Pen only');
    expect(cellVerdict({ widthMm: 5, heightMm: 13 }).text).toBe('Too small to write in');
  });
  it('text: about 4 mm capitals from the sofa, in the face\'s own cap height; never under the 2.2 mm floor', () => {
    expect(capMm(10, 0.81)).toBeCloseTo(8.1);
    expect(textVerdict(5, 0.81).text).toBe('Readable from 1.5\u00a0m'); // Oswald: 4.05 mm capitals
    expect(textVerdict(5, 0.7).text).toBe('Too small to read from 1.5\u00a0m'); // 3.5 mm
    expect(textVerdict(5.72, 0.7).tone).toBe('good');
    expect(textVerdict(4, 0.7, 'imperial').text).toBe('Too small to read from 5\u00a0ft');
    expect(textVerdict(2, 0.7).tone).toBe('poor');
  });
  it('lists cell, the reading type and lines; no blocks says so', () => {
    const rows = realSizeRows(
      { cellMm: { widthMm: 18.4, heightMm: 43.6 }, capRatio: 0.7, dateFontMm: 4, monthFontMm: 8, weekdayFontMm: 6, blockTitleFontMm: 8, legendFontMm: 6, pitchMm: 16 },
      'metric',
    );
    expect(rows.map((r) => r.label)).toEqual(['Day cell', 'Date numerals', 'Month names', 'Weekday names', 'Block titles', 'Legend', 'Writing lines']);
    expect(rows.map((r) => r.value)).toEqual(['18.4 \u00d7 43.6 mm', '2.8 mm tall', '5.6 mm tall', '4.2 mm tall', '5.6 mm tall', '4.2 mm tall', '16 mm apart']);
    const bare = realSizeRows({ cellMm: { widthMm: 10, heightMm: 10 }, capRatio: 0.7 }, 'imperial');
    expect(bare.map((r) => r.label)).toEqual(['Day cell', 'Writing lines']);
    expect(bare.at(-1)).toEqual({ label: 'Writing lines', value: 'No blocks on this sheet' });
    expect(benchmarkNote('imperial')).toContain('0.39 in between lines');
  });
});

describe('wall scene', () => {
  it('hangs the sheet with its centre at 150 cm over the middle of the sofa, beside the person', () => {
    const scene = wallScene(pageSize('A1', 'portrait'));
    expect(scene.poster.w).toBeCloseTo(59.4);
    expect(scene.poster.h).toBeCloseTo(84.1);
    expect(scene.poster.y + scene.poster.h / 2).toBeCloseTo(HANG_CENTRE_CM);
    expect(scene.poster.x + scene.poster.w / 2).toBeCloseTo(scene.sofa.x + SOFA_CM.width / 2);
    expect(scene.poster.y).toBeGreaterThan(SOFA_CM.height);
    expect(scene.person.h).toBe(PERSON_CM);
    expect(scene.person.x).toBeGreaterThan(scene.sofa.x + scene.sofa.w);
  });
});
