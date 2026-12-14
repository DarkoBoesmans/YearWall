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

describe('renderMarks', () => {
  it('shows 1 band, 2 dots and +1 for 3 dots by default', () => {
    const root = renderMarks([band('start'), dot('a'), dot('b'), dot('c')]);
    expect(root.querySelectorAll('.day-marks__band')).toHaveLength(1);
    expect(root.querySelectorAll('.day-marks__dot')).toHaveLength(2);
    expect(root.querySelector('.day-marks__more')?.textContent).toBe('+1');
    expect(root.getAttribute('aria-label')).toBe('Trip, a, b, c');
    expect(root.title).toBe('');
  });

  it('uses the band position modifier and sets --mark-color', () => {
    const root = renderMarks([band('middle')]);
    const el = root.querySelector('.day-marks__band');
    expect(el?.classList.contains('day-marks__band--middle')).toBe(true);
    expect((el as HTMLElement).style.getPropertyValue('--mark-color')).toBe('#445566');
  });

  it('stacks at most 3 bands and counts the rest in +N', () => {
    const root = renderMarks([band('single', '1'), band('single', '2'), band('single', '3'), band('single', '4')]);
    expect(root.querySelectorAll('.day-marks__band')).toHaveLength(3);
    expect(root.querySelector('.day-marks__more')?.textContent).toBe('+1');
  });
});

describe('renderPoster marks', () => {
  it('renders marks only on days that have them', () => {
    const doc = createDefaultDocument(2027, new Date('2026-12-10T00:00:00Z'));
    const poster = renderPoster(doc, '2027-03-04', new Map([['2027-05-06', [dot('Verjaardag')]]]));
    expect(poster.querySelector('[data-date="2027-05-06"] .day-marks__dot')).not.toBeNull();
    expect(poster.querySelector('[data-date="2027-05-07"] .day-marks')).toBeNull();
  });
});

describe('adventure marks render', () => {
  it('flags adventure bands and dots', () => {
    const root = renderMarks([
      { source: 'adventure', label: 'Alps', color: 'var(--color-accent)', shape: 'band', position: 'start' },
      { source: 'adventure', label: 'Fest', color: 'var(--color-accent)', shape: 'dot', position: 'single' },
    ]);
    expect(root.querySelector('.day-marks__band.day-marks__item--adventure')).not.toBeNull();
    expect(root.querySelector('.day-marks__dot.day-marks__item--adventure')).not.toBeNull();
    expect(renderMarks([band('start')]).querySelector('.day-marks__item--adventure')).toBeNull();
  });

  it('styles the band 1.6x, the dot as a diamond, within the cap', () => {
    const css = readFileSync('src/styles/components/_marks.css', 'utf8');
    expect(css).toMatch(/\.day-marks__band\.day-marks__item--adventure\s*\{[^}]*1\.6/);
    expect(css).toMatch(/\.day-marks__dot\.day-marks__item--adventure\s*\{[^}]*rotate\(45deg\)/);
  });
});
