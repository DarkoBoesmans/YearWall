import { describe, expect, it } from 'vitest';
import type { DayMark } from '../../src/core/marks';
import { buildWeekGrid } from '../../src/core/week-grid';
import { createDefaultDocument } from '../../src/model/document';
import { wrapBandPosition } from '../../src/render/marks';
import { monthRowsGrid, renderMonthRows } from '../../src/render/month-rows';
import { renderWeekGrid } from '../../src/render/week-grid';

const grid = buildWeekGrid({ start: '2027-02-01', end: '2027-03-31' });
const none = new Map();

describe('renderWeekGrid', () => {
  it('portrait: lines x 7 cells, weekday header, rail labels', () => {
    const root = renderWeekGrid(grid, 'portrait', none, '2027-03-04');
    expect(root.classList.contains('week-grid--portrait')).toBe(true);
    expect(root.querySelectorAll('.week-grid__cell')).toHaveLength(grid.lines.length * 7);
    expect([...root.querySelectorAll('.week-grid__label')].map((l) => l.textContent).join('')).toBe('MTWTFSS');
    expect(root.querySelectorAll('.week-grid__rail')).toHaveLength(grid.lines.length);
    expect([...root.querySelectorAll('.week-grid__rail-label')].map((l) => l.textContent)).toEqual(['Feb', 'Mar']);
  });

  it('outside cells have no data-date; days are clickable targets', () => {
    const g = buildWeekGrid({ start: '2027-01-01', end: '2027-01-31' });
    const root = renderWeekGrid(g, 'portrait', none, '2027-01-05');
    const outside = root.querySelectorAll('.week-grid__cell--outside');
    expect(outside.length).toBe(g.lines.length * 7 - 31);
    expect(outside[0]?.hasAttribute('data-date')).toBe(false);
    expect(root.querySelectorAll('[data-date]')).toHaveLength(31);
    expect(root.querySelectorAll('.week-grid__cell--today')).toHaveLength(1);
  });

  it('flags the month step and labels the first of a month', () => {
    const root = renderWeekGrid(grid, 'portrait', none, '2027-03-04');
    // 1 Mar 2027 is a Monday: straight boundary, top edge only.
    const mar1 = root.querySelector('[data-date="2027-03-01"]');
    expect(mar1?.classList.contains('week-grid__cell--edge-top')).toBe(true);
    expect(mar1?.classList.contains('week-grid__cell--edge-left')).toBe(false);
    expect(mar1?.querySelector('.week-grid__month')?.textContent).toBe('Mar');
    expect(root.querySelector('[data-date="2027-03-02"] .week-grid__month')).toBeNull();
    expect(root.querySelector('[data-date="2027-02-28"]')?.classList.contains('week-grid__cell--edge-bottom')).toBe(true);
  });

  it('landscape transposes: weeks are columns', () => {
    const root = renderWeekGrid(grid, 'landscape', none, '2027-03-04');
    expect(root.classList.contains('week-grid--landscape')).toBe(true);
    const cells = [...root.querySelectorAll('.week-grid__cell')];
    expect(cells).toHaveLength(grid.lines.length * 7);
    // Row-major: the first row holds the first weekday of every week.
    expect(cells[0]?.getAttribute('data-date')).toBe(grid.lines[0]?.[0]?.date ?? null);
    expect(cells[1]?.getAttribute('data-date')).toBe(grid.lines[1]?.[0]?.date ?? null);
  });
});

describe('renderWeekGrid landscape edges', () => {
  it('maps the model edges onto the transposed screen edges', () => {
    // 1 Mar 2027 is a Monday: model top (previous week) is the visual left in landscape.
    const root = renderWeekGrid(grid, 'landscape', none, '2027-03-04');
    const mar1 = root.querySelector('[data-date="2027-03-01"]');
    expect(mar1?.classList.contains('week-grid__cell--edge-left')).toBe(true);
    expect(mar1?.classList.contains('week-grid__cell--edge-top')).toBe(false);
  });
});

describe('band wrapping on lines', () => {
  const band = (position: 'start' | 'middle' | 'end' | 'single'): DayMark => ({
    source: 'event',
    label: 'Trip',
    color: '#445566',
    shape: 'band',
    position,
  });
  const bandOf = (root: HTMLElement, date: string) =>
    root.querySelector(`[data-date="${date}"] .day-marks__band`)?.className ?? '';

  it('wrapBandPosition maps positions at line edges', () => {
    expect(wrapBandPosition('middle', true, false)).toBe('start');
    expect(wrapBandPosition('middle', false, true)).toBe('end');
    expect(wrapBandPosition('middle', true, true)).toBe('single');
    expect(wrapBandPosition('middle', false, false)).toBe('middle');
    expect(wrapBandPosition('end', true, false)).toBe('single');
    expect(wrapBandPosition('start', false, true)).toBe('single');
    expect(wrapBandPosition('single', true, true)).toBe('single');
    expect(wrapBandPosition('start', true, false)).toBe('start');
    expect(wrapBandPosition('end', false, true)).toBe('end');
  });

  it('week grid: a range crossing Sunday ends there and restarts on Monday', () => {
    // 2027-02-03 (Wed) .. 2027-02-10 (Wed); Sun 7th, Mon 8th.
    const marks = new Map<string, DayMark[]>([
      ['2027-02-03', [band('start')]],
      ['2027-02-06', [band('middle')]],
      ['2027-02-07', [band('middle')]],
      ['2027-02-08', [band('middle')]],
      ['2027-02-10', [band('end')]],
      ['2027-02-14', [band('single')]],
    ]);
    const root = renderWeekGrid(grid, 'portrait', marks, '2027-03-04');
    expect(bandOf(root, '2027-02-03')).toContain('--start');
    expect(bandOf(root, '2027-02-06')).toContain('--middle');
    expect(bandOf(root, '2027-02-07')).toContain('--end');
    expect(bandOf(root, '2027-02-08')).toContain('--start');
    expect(bandOf(root, '2027-02-10')).toContain('--end');
    expect(bandOf(root, '2027-02-14')).toContain('--single');
  });

  it('week grid landscape wraps the same way', () => {
    const marks = new Map<string, DayMark[]>([['2027-02-07', [band('middle')]], ['2027-02-08', [band('middle')]]]);
    const root = renderWeekGrid(grid, 'landscape', marks, '2027-03-04');
    expect(bandOf(root, '2027-02-07')).toContain('--end');
    expect(bandOf(root, '2027-02-08')).toContain('--start');
  });

  it('week grid: a band breaks next to blank outside cells', () => {
    // Period starts on Wed 3 Feb and ends on Wed 31 Mar: the cells beside the blank ones are line edges.
    const partial = buildWeekGrid({ start: '2027-02-03', end: '2027-03-31' });
    const marks = new Map<string, DayMark[]>([
      ['2027-02-03', [band('middle')]],
      ['2027-03-31', [band('middle')]],
    ]);
    const root = renderWeekGrid(partial, 'portrait', marks, '2027-03-04');
    expect(bandOf(root, '2027-02-03')).toContain('--start');
    expect(bandOf(root, '2027-03-31')).toContain('--end');
    const land = renderWeekGrid(partial, 'landscape', marks, '2027-03-04');
    expect(bandOf(land, '2027-02-03')).toContain('--start');
    expect(bandOf(land, '2027-03-31')).toContain('--end');
  });

  it('month rows: a range crossing a month boundary ends on the last day and restarts on the 1st', () => {
    const doc = createDefaultDocument(2027);
    const mid = band('middle');
    const marks = new Map<string, DayMark[]>([['2027-01-31', [mid]], ['2027-02-01', [mid]], ['2027-02-02', [mid]]]);
    const root = renderMonthRows(monthRowsGrid(doc), 2027, '2027-03-04', marks);
    expect(bandOf(root, '2027-01-31')).toContain('--end');
    expect(bandOf(root, '2027-02-01')).toContain('--start');
    expect(bandOf(root, '2027-02-02')).toContain('--middle');
  });
});
