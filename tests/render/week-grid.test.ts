import { describe, expect, it } from 'vitest';
import type { DayMark } from '../../src/core/marks';
import { buildWeekGrid, buildWeekSegments } from '../../src/core/week-grid';
import { createDefaultDocument } from '../../src/model/document';
import { monthRowsGrid, renderMonthRows } from '../../src/render/month-rows';
import { renderWeekGrid } from '../../src/render/week-grid';

const grid = buildWeekGrid({ start: '2027-02-01', end: '2027-03-31' });
const none = new Map();

describe('renderWeekGrid', () => {
  it('portrait: lines x 7 cells, weekday header, rail labels', () => {
    const root = renderWeekGrid([grid], 'portrait', none, '2027-03-04');
    expect(root.classList.contains('week-grid--portrait')).toBe(true);
    expect(root.querySelectorAll('.week-grid__cell')).toHaveLength(grid.lines.length * 7);
    expect([...root.querySelectorAll('.week-grid__label')].map((l) => l.textContent).join('')).toBe('MTWTFSS');
    expect(root.querySelectorAll('.week-grid__rail')).toHaveLength(grid.lines.length);
    expect([...root.querySelectorAll('.week-grid__rail-label')].map((l) => l.textContent)).toEqual(['Feb', 'Mar']);
  });

  it('outside cells have no data-date; days are clickable targets', () => {
    const g = buildWeekGrid({ start: '2027-01-01', end: '2027-01-31' });
    const root = renderWeekGrid([g], 'portrait', none, '2027-01-05');
    const outside = root.querySelectorAll('.week-grid__cell--outside');
    expect(outside.length).toBe(g.lines.length * 7 - 31);
    expect(outside[0]?.hasAttribute('data-date')).toBe(false);
    expect(root.querySelectorAll('[data-date]')).toHaveLength(31);
    expect(root.querySelectorAll('.week-grid__cell--today')).toHaveLength(1);
  });

  it('flags the month step and labels the first of a month', () => {
    const root = renderWeekGrid([grid], 'portrait', none, '2027-03-04');
    // 1 Mar 2027 is a Monday: straight boundary, top edge only.
    const mar1 = root.querySelector('[data-date="2027-03-01"]');
    expect(mar1?.classList.contains('week-grid__cell--edge-top')).toBe(true);
    expect(mar1?.classList.contains('week-grid__cell--edge-left')).toBe(false);
    expect(mar1?.querySelector('.week-grid__month')?.textContent).toBe('Mar');
    expect(root.querySelector('[data-date="2027-03-02"] .week-grid__month')).toBeNull();
    expect(root.querySelector('[data-date="2027-02-28"]')?.classList.contains('week-grid__cell--edge-bottom')).toBe(true);
  });

  it('landscape transposes: weeks are columns', () => {
    const root = renderWeekGrid([grid], 'landscape', none, '2027-03-04');
    expect(root.classList.contains('week-grid--landscape')).toBe(true);
    const cells = [...root.querySelectorAll('.week-grid__cell')];
    expect(cells).toHaveLength(grid.lines.length * 7);
    // Row-major: the first row holds the first weekday of every week.
    expect(cells[0]?.getAttribute('data-date')).toBe(grid.lines[0]?.[0]?.date ?? null);
    expect(cells[1]?.getAttribute('data-date')).toBe(grid.lines[1]?.[0]?.date ?? null);
  });
});

describe('renderWeekGrid segments and outer lines', () => {
  const doc = createDefaultDocument(2026);
  it('portrait segments sit side by side, each with its own weekday header and rail', () => {
    const segs = buildWeekSegments(2026, { kind: 'year' }, 3);
    const root = renderWeekGrid(segs, 'portrait', none, '2026-03-04');
    expect(root.querySelectorAll('.week-grid__segment')).toHaveLength(3);
    expect(root.querySelectorAll('.week-grid__label')).toHaveLength(21);
    expect(root.querySelectorAll('[data-date]')).toHaveLength(365);
    expect(root.querySelectorAll('.week-grid__segment--next')).toHaveLength(2);
  });

  it('landscape segments stack, each with its own weekday column', () => {
    const segs = buildWeekSegments(2026, { kind: 'year' }, 2);
    const root = renderWeekGrid(segs, 'landscape', none, '2026-03-04');
    expect(root.querySelectorAll('.week-grid__segment')).toHaveLength(2);
    expect(root.querySelectorAll('.week-grid__label')).toHaveLength(14);
    expect(root.querySelectorAll('[data-date]')).toHaveLength(365);
  });

  it('days beside blank cells draw their own top and left line; outside cells draw none', () => {
    const root = renderWeekGrid(buildWeekSegments(2026, { kind: 'year' }, 1), 'portrait', none, '2026-03-04');
    const has = (d: string, side: string): boolean =>
      root.querySelector(`[data-date="${d}"]`)?.classList.contains(`week-grid__cell--outer-${side}`) ?? false;
    expect(has('2026-01-01', 'left')).toBe(true); // Wed before it is blank
    expect(has('2026-01-01', 'top')).toBe(false); // the weekday header already draws it
    expect(has('2026-01-05', 'top')).toBe(true); // the blank Monday above it
    expect(has('2026-01-06', 'top')).toBe(true);
    expect(has('2026-01-07', 'top')).toBe(true);
    expect(has('2026-01-08', 'top')).toBe(false);
  });

  it('landscape maps the outer lines onto the transposed edges', () => {
    const root = renderWeekGrid(buildWeekSegments(2026, { kind: 'year' }, 1), 'landscape', none, '2026-03-04');
    const jan5 = root.querySelector('[data-date="2026-01-05"]');
    expect(jan5?.classList.contains('week-grid__cell--outer-left')).toBe(true);
    expect(jan5?.classList.contains('week-grid__cell--outer-top')).toBe(false);
    expect(doc.year).toBe(2026);
  });

  it('month sheet (no rail): the Monday column draws the left line itself; year grids leave it to the rail', () => {
    const month = renderWeekGrid(buildWeekSegments(2026, { kind: 'month', index: 1 }, 1), 'portrait', none, '2026-03-04', false, true);
    for (const d of ['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26']) {
      expect(month.querySelector(`[data-date="${d}"]`)?.classList.contains('week-grid__cell--outer-left')).toBe(true);
    }
    expect(month.querySelector('.week-grid__segment > .week-grid__label:first-child')?.textContent).toBe('M');
    const year = renderWeekGrid(buildWeekSegments(2026, { kind: 'year' }, 1), 'portrait', none, '2026-03-04');
    expect(year.querySelector('[data-date="2026-01-05"]')?.classList.contains('week-grid__cell--outer-left')).toBe(false);
  });

  it('month rows: a month starts at its first day with its own left line; a day after a missing slot draws its top line', () => {
    const land = renderMonthRows(monthRowsGrid({ ...doc, poster: { ...doc.poster, orientation: 'landscape' } }), '2026-03-04', none);
    // Jan 2026 starts on Thursday: three blank slots, then the 1st closes the block on the left.
    expect(land.querySelector('[data-date="2026-01-01"]')?.classList.contains('year-grid__cell--outer-left')).toBe(true);
    expect(land.querySelector('[data-date="2026-01-02"]')?.classList.contains('year-grid__cell--outer-left')).toBe(false);

    expect(land.querySelector('[data-date="2026-03-30"]')?.classList.contains('year-grid__cell--outer-top')).toBe(true);
    expect(land.querySelector('[data-date="2026-03-28"]')?.classList.contains('year-grid__cell--outer-top')).toBe(false);
    const port = renderMonthRows(monthRowsGrid({ ...doc, poster: { ...doc.poster, orientation: 'portrait' } }), '2026-03-04', none);
    expect(port.querySelector('[data-date="2026-03-30"]')?.classList.contains('year-grid__cell--outer-left')).toBe(true);
    expect(port.querySelector('[data-date="2026-04-30"]')?.classList.contains('year-grid__cell--outer-left')).toBe(false);
  });
});

describe('renderWeekGrid landscape edges', () => {
  it('maps the model edges onto the transposed screen edges', () => {
    // 1 Mar 2027 is a Monday: model top (previous week) is the visual left in landscape.
    const root = renderWeekGrid([grid], 'landscape', none, '2027-03-04');
    const mar1 = root.querySelector('[data-date="2027-03-01"]');
    expect(mar1?.classList.contains('week-grid__cell--edge-left')).toBe(true);
    expect(mar1?.classList.contains('week-grid__cell--edge-top')).toBe(false);
  });
});

describe('range fills on lines', () => {
  const fill = (position: DayMark['position']): DayMark => ({
    source: 'event',
    label: 'Trip',
    color: '#445566',
   
    position,
  });
  // 2027-02-03 (Wed) .. 2027-02-10 (Wed); Sun 7th, Mon 8th.
  const days = ['2027-02-03', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-10'];
  const marks = new Map<string, DayMark[]>(days.map((d) => [d, [fill('middle')]]));

  it('a range crossing a week line fills every day on both lines, in both orientations', () => {
    for (const orientation of ['portrait', 'landscape'] as const) {
      const root = renderWeekGrid([grid], orientation, marks, '2027-03-04');
      for (const d of days) expect(root.querySelectorAll(`[data-date="${d}"] .day-fill__stripe`)).toHaveLength(1);
      expect(root.querySelector('[data-date="2027-02-04"] .day-fill')).toBeNull();
    }
  });

  it('the fill sits inside the cell, after the day number', () => {
    const cell = renderWeekGrid([grid], 'portrait', marks, '2027-03-04').querySelector('[data-date="2027-02-03"]');
    const kinds = [...(cell?.children ?? [])].map((c) => c.className.split(' ')[0]);
    expect(kinds.indexOf('week-grid__day')).toBeLessThan(kinds.indexOf('day-fill'));
  });
});

describe('segments of unequal length', () => {
  const segments = buildWeekSegments(2026, { kind: 'year' }, 3);
  const longest = Math.max(...segments.map((s) => s.lines.length));

  it('the segments really differ in length', () => {
    expect(new Set(segments.map((s) => s.lines.length)).size).toBeGreaterThan(1);
  });

  it('landscape: every segment lays out on the longest column count, rows stay aligned', () => {
    const root = renderWeekGrid(segments, 'landscape', none, '2026-03-04');
    for (const el of root.querySelectorAll<HTMLElement>('.week-grid__segment')) {
      expect(el.style.getPropertyValue('--grid-cols')).toBe(String(longest));
      expect(el.style.getPropertyValue('--grid-rows')).toBe('7');
      // corner + longest rails, then per weekday a label + longest cells (real or blank).
      expect(el.children).toHaveLength(1 + longest + 7 * (1 + longest));
    }
  });

  it('portrait: every segment declares the longest row count', () => {
    const root = renderWeekGrid(segments, 'portrait', none, '2026-03-04');
    for (const el of root.querySelectorAll<HTMLElement>('.week-grid__segment')) {
      expect(el.style.getPropertyValue('--grid-rows')).toBe(String(longest));
      expect(el.style.getPropertyValue('--grid-cols')).toBe('7');
    }
  });
});
