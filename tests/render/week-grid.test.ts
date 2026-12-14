import { describe, expect, it } from 'vitest';
import type { DayMark } from '../../src/core/marks';
import { buildWeekGrid, buildWeekSegments } from '../../src/core/week-grid';
import { createDefaultDocument } from '../../src/model/document';
import { wrapBandPosition } from '../../src/render/marks';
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

  it('month rows: Mar 30 below a non-existent Feb 30 draws its own top line (landscape), and left in portrait', () => {
    const land = renderMonthRows(monthRowsGrid({ ...doc, poster: { ...doc.poster, orientation: 'landscape' } }), 2026, '2026-03-04', none);
    expect(land.querySelector('[data-date="2026-03-30"]')?.classList.contains('year-grid__cell--outer-top')).toBe(true);
    expect(land.querySelector('[data-date="2026-03-28"]')?.classList.contains('year-grid__cell--outer-top')).toBe(false);
    const port = renderMonthRows(monthRowsGrid({ ...doc, poster: { ...doc.poster, orientation: 'portrait' } }), 2026, '2026-03-04', none);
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
    const root = renderWeekGrid([grid], 'portrait', marks, '2027-03-04');
    expect(bandOf(root, '2027-02-03')).toContain('--start');
    expect(bandOf(root, '2027-02-06')).toContain('--middle');
    expect(bandOf(root, '2027-02-07')).toContain('--end');
    expect(bandOf(root, '2027-02-08')).toContain('--start');
    expect(bandOf(root, '2027-02-10')).toContain('--end');
    expect(bandOf(root, '2027-02-14')).toContain('--single');
  });

  it('week grid landscape wraps the same way', () => {
    const marks = new Map<string, DayMark[]>([['2027-02-07', [band('middle')]], ['2027-02-08', [band('middle')]]]);
    const root = renderWeekGrid([grid], 'landscape', marks, '2027-03-04');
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
    const root = renderWeekGrid([partial], 'portrait', marks, '2027-03-04');
    expect(bandOf(root, '2027-02-03')).toContain('--start');
    expect(bandOf(root, '2027-03-31')).toContain('--end');
    const land = renderWeekGrid([partial], 'landscape', marks, '2027-03-04');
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

describe('month colours', () => {
  const pick = (root: HTMLElement, sel: string) => [...root.querySelectorAll<HTMLElement>(sel)].map((n) => n.style.getPropertyValue('--month-color'));

  it('week grid: rail labels, strips and first-day tags use the month colour when on', () => {
    const root = renderWeekGrid([grid], 'portrait', none, '2027-03-04', true);
    expect(pick(root, '.week-grid__rail-label')).toEqual(['var(--month-2)', 'var(--month-3)']);
    // Every rail carries its line's month so the 1 mm strip runs the whole month.
    const rails = pick(root, '.week-grid__rail');
    expect(rails).toHaveLength(grid.lines.length);
    expect(rails.every((v) => /^var\(--month-[23]\)$/.test(v))).toBe(true);
    expect(pick(root, '.week-grid__month')).toEqual(['var(--month-2)', 'var(--month-3)']);
  });

  it('week grid: nothing is coloured when off', () => {
    const root = renderWeekGrid([grid], 'portrait', none, '2027-03-04');
    expect(root.querySelectorAll('[style*="--month-color"]')).toHaveLength(0);
  });

  it('month rows: row labels carry the month colour (landscape) or column labels (portrait)', () => {
    const doc = createDefaultDocument(2027);
    const landscape = renderMonthRows(monthRowsGrid(doc), 2027, '2027-03-04', none, true);
    expect(pick(landscape, '.year-grid__label--row').slice(0, 3)).toEqual(['var(--month-1)', 'var(--month-2)', 'var(--month-3)']);
    const portraitDoc = { ...doc, poster: { ...doc.poster, orientation: 'portrait' as const } };
    const portrait = renderMonthRows(monthRowsGrid(portraitDoc), 2027, '2027-03-04', none, true);
    expect(pick(portrait, '.year-grid__label--column').slice(0, 2)).toEqual(['var(--month-1)', 'var(--month-2)']);
    expect(pick(portrait, '.year-grid__label--row').every((v) => v === '')).toBe(true);
    expect(renderMonthRows(monthRowsGrid(doc), 2027, '2027-03-04', none).querySelectorAll('[style*="--month-color"]')).toHaveLength(0);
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
