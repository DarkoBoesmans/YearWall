import { describe, expect, it } from 'vitest';
import { buildWeekGrid } from '../../src/core/week-grid';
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
