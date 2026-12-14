import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DayMark } from '../../src/core/marks';
import { renderMarks } from '../../src/render/marks';
import { createDefaultDocument } from '../../src/model/document';
import { renderPoster } from '../../src/render/poster';

const dot = (label: string): DayMark => ({ source: 'event', label, color: '#112233', shape: 'dot', position: 'single' });
const band = (position: DayMark['position'], label = 'Trip'): DayMark => ({
  source: 'event',
  label,
  color: '#445566',
  shape: 'band',
  position,
});

const holiday = (label: string): DayMark => ({ source: 'public-holiday', label, color: '#8E6C8A', shape: 'dot', position: 'single' });
const adventure: DayMark = { source: 'adventure', label: 'Alps', color: 'var(--color-accent)', shape: 'band', position: 'start' };
const stripes = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('.day-fill__stripe')];

describe('renderMarks', () => {
  it('fills the day with one stripe for one mark', () => {
    const root = renderMarks([dot('a')]);
    expect(root.classList.contains('day-fill')).toBe(true);
    expect(stripes(root)).toHaveLength(1);
    expect(stripes(root)[0]?.style.getPropertyValue('--mark-color')).toBe('#112233');
    expect(stripes(root)[0]?.dataset['source']).toBe('event');
    expect(root.querySelector('.day-fill__more')).toBeNull();
  });

  it('splits into stripes in source order (event, holidays; adventure first)', () => {
    const school: DayMark = { source: 'school-holiday', label: 'Zomer', color: '#E0A458', shape: 'band', position: 'middle' };
    const root = renderMarks([school, holiday('Nationale feestdag'), band('single')]);
    expect(stripes(root).map((s) => s.dataset['source'])).toEqual(['event', 'public-holiday', 'school-holiday']);
    expect(stripes(renderMarks([holiday('h'), adventure])).map((s) => s.dataset['source'])).toEqual(['adventure', 'public-holiday']);
    expect(stripes(renderMarks([holiday('h'), dot('a')])).map((s) => s.dataset['source'])).toEqual(['event', 'public-holiday']);
  });

  it('shows 2 stripes and +N from the 4th mark on', () => {
    const root = renderMarks([dot('a'), dot('b'), dot('c'), dot('d'), dot('e')]);
    expect(stripes(root)).toHaveLength(2);
    expect(root.querySelector('.day-fill__more')?.textContent).toBe('+3');
    expect(renderMarks([dot('a'), dot('b'), dot('c')]).querySelector('.day-fill__more')).toBeNull();
  });

  it('lists every label for assistive tech and as one truncated label', () => {
    const root = renderMarks([band('start'), dot('a'), dot('b'), dot('c')]);
    expect(root.getAttribute('aria-label')).toBe('Trip, a, b, c');
    expect(root.querySelector('.day-marks__label')?.textContent).toBe('Trip, a, b, c');
  });

  it('has no dots or band positions left', () => {
    const root = renderMarks([band('middle'), dot('a')]);
    expect(root.querySelector('[class*="day-marks__band"], .day-marks__dot')).toBeNull();
  });

  it('flags the adventure stripe', () => {
    expect(stripes(renderMarks([adventure]))[0]?.classList.contains('day-fill__stripe--adventure')).toBe(true);
    expect(renderMarks([band('start')]).querySelector('.day-fill__stripe--adventure')).toBeNull();
  });
});

describe('fill stylesheet', () => {
  const css = readFileSync('src/styles/components/_marks.css', 'utf8');
  it('tints stripes at 28 % and never higher', () => {
    expect(css).toMatch(/\.day-fill__stripe\s*\{[^}]*color-mix\(in srgb, var\(--mark-color\) var\(--mark-tint\)/);
    expect(readFileSync('src/styles/settings/_tokens.css', 'utf8')).toMatch(/--mark-tint:\s*28%/);
    for (const m of css.matchAll(/(\d+)%\s*,\s*transparent/g)) expect(Number(m[1])).toBeLessThanOrEqual(28);
  });
  it('gives adventure stripes an inset accent border of at least 0.3 mm', () => {
    expect(css).toMatch(/\.day-fill__stripe--adventure\s*\{[^}]*inset 0 0 0 max\(0\.3mm, calc\(0\.6mm \* var\(--paper-scale\)\)\)/);
  });
});

describe('renderPoster marks', () => {
  it('renders marks only on days that have them', () => {
    const doc = createDefaultDocument(2027, new Date('2026-12-10T00:00:00Z'));
    const poster = renderPoster(doc, '2027-03-04', new Map([['2027-05-06', [dot('Verjaardag')]]]));
    expect(poster.querySelector('[data-date="2027-05-06"] .day-fill__stripe')).not.toBeNull();
    expect(poster.querySelector('[data-date="2027-05-07"] .day-fill')).toBeNull();
  });
});
