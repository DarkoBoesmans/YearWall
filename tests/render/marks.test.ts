import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DayMark } from '../../src/core/marks';
import { renderMarks } from '../../src/render/marks';
import { createDefaultDocument } from '../../src/model/document';
import { renderPoster } from '../../src/render/poster';

const dot = (label: string): DayMark => ({ source: 'event', label, color: '#112233', position: 'single' });
const band = (position: DayMark['position'], label = 'Trip'): DayMark => ({
  source: 'event',
  label,
  color: '#445566',
 
  position,
});

const holiday = (label: string): DayMark => ({ source: 'public-holiday', label, color: '#8E6C8A', position: 'single' });
const adventure: DayMark = { source: 'adventure', label: 'Alps', color: 'var(--color-accent)', position: 'start' };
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

  it('splits into stripes in source order (event, public holiday; adventure first, school holidays are a wash)', () => {
    const school: DayMark = { source: 'school-holiday', label: 'Zomer', color: '#E0A458', position: 'middle' };
    const root = renderMarks([school, holiday('Nationale feestdag'), band('single')]);
    expect(stripes(root).map((s) => s.dataset['source'])).toEqual(['event', 'public-holiday']);
    expect(stripes(renderMarks([holiday('h'), adventure])).map((s) => s.dataset['source'])).toEqual(['adventure', 'public-holiday']);
    expect(stripes(renderMarks([holiday('h'), dot('a')])).map((s) => s.dataset['source'])).toEqual(['event', 'public-holiday']);
  });

  it('stripes event, ical, public holiday in that order', () => {
    const ical = { source: 'ical' as const, label: 'i', color: '#123456', position: 'single' as const };
    expect(stripes(renderMarks([holiday('h'), ical, dot('a')])).map((s) => s.dataset['source'])).toEqual(['event', 'ical', 'public-holiday']);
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
    expect(root.querySelector('.day-marks__label')?.textContent).toContain('a, b, c');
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

describe('school holiday wash', () => {
  const school: DayMark = { source: 'school-holiday', label: 'Zomer', color: '#E0A458', position: 'middle' };

  it('is a base wash, never a stripe', () => {
    const root = renderMarks([school]);
    expect(root.querySelectorAll('.day-fill__wash')).toHaveLength(1);
    expect(stripes(root)).toHaveLength(0);
    expect((root.querySelector('.day-fill__wash') as HTMLElement).style.getPropertyValue('--mark-color')).toBe('#E0A458');
  });

  it('a vacation inside school holidays is 1 stripe over the wash', () => {
    const root = renderMarks([school, band('middle')]);
    expect(stripes(root)).toHaveLength(1);
    expect(root.querySelectorAll('.day-fill__wash')).toHaveLength(1);
  });

  it('only non-school marks count towards +N', () => {
    const three = [dot('a'), dot('b'), dot('c')];
    expect(stripes(renderMarks([school, ...three])).length).toBe(3);
    expect(renderMarks([school, ...three]).querySelector('.day-fill__more')).toBeNull();
  });
});

describe('adventure outline', () => {
  const adv = (position: DayMark['position']): DayMark => ({ ...adventure, position });
  const outline = (root: HTMLElement) => root.querySelector('.day-fill__stripe--adventure');
  const open = { lineStart: false, lineEnd: false };

  it('caps only the start and end of a range on one line', () => {
    const mon = outline(renderMarks([adv('start')], { ...open, lineStart: true }));
    const tue = outline(renderMarks([adv('middle')], open));
    const wed = outline(renderMarks([adv('end')], { ...open, lineEnd: true }));
    expect(mon?.classList.contains('day-fill__stripe--start')).toBe(true);
    expect(tue?.className).toBe('day-fill__stripe day-fill__stripe--adventure day-fill__stripe--middle');
    expect(wed?.classList.contains('day-fill__stripe--end')).toBe(true);
  });

  it('caps both sides of a wrap', () => {
    // Sunday (line end) in the middle of a range, and Monday (line start).
    expect(outline(renderMarks([adv('middle')], { lineStart: false, lineEnd: true }))?.classList.contains('day-fill__stripe--end')).toBe(true);
    expect(outline(renderMarks([adv('middle')], { lineStart: true, lineEnd: false }))?.classList.contains('day-fill__stripe--start')).toBe(true);
  });

  it('a one-day adventure is a full box', () => {
    expect(outline(renderMarks([adv('single')]))?.classList.contains('day-fill__stripe--single')).toBe(true);
  });

  it('runs vertically on landscape weeks', () => {
    expect(renderMarks([adv('middle')], { ...open, vertical: true }).classList.contains('day-fill--vertical')).toBe(true);
    expect(renderMarks([adv('middle')], open).classList.contains('day-fill--vertical')).toBe(false);
  });
});

describe('range labels', () => {
  const label = (root: HTMLElement) => root.querySelector('.day-marks__label')?.textContent;
  const edges = (lineStart: boolean, lineEnd: boolean) => ({ lineStart, lineEnd });

  it('shows the label on the first day and on each wrap start, not in between', () => {
    expect(label(renderMarks([band('start')], edges(false, false)))).toBe('Trip');
    expect(label(renderMarks([band('middle')], edges(false, false)))).toBe('');
    expect(label(renderMarks([band('end')], edges(false, false)))).toBe('');
    expect(label(renderMarks([band('middle')], edges(true, false)))).toBe('Trip');
    expect(label(renderMarks([band('end')], edges(true, false)))).toBe('Trip');
  });

  it('keeps single-day labels and still lists every mark for assistive tech', () => {
    const root = renderMarks([band('middle'), dot('Anna')], edges(false, false));
    expect(label(root)).toBe('Anna');
    expect(root.getAttribute('aria-label')).toBe('Trip, Anna');
  });
});

describe('public holidays', () => {
  it('mark the holiday stripe and no other, and the whole day with the holiday colour (the glyph sits on the day)', () => {
    const root = renderMarks([dot('Anna'), holiday('Nieuwjaar')]);
    const [event, feast] = stripes(root);
    expect(feast?.classList.contains('day-fill__stripe--holiday')).toBe(true);
    expect(event?.classList.contains('day-fill__stripe--holiday')).toBe(false);
    expect(root.classList.contains('day-fill--holiday')).toBe(true);
    expect(root.style.getPropertyValue('--holiday-color')).not.toBe('');
    expect(renderMarks([dot('Anna')]).classList.contains('day-fill--holiday')).toBe(false);
  });

  it('name the holiday first, on the holiday label, so it is always printed', () => {
    const label = renderMarks([dot('Anna'), holiday('Nieuwjaar')]).querySelector('.day-marks__label');
    expect(label?.textContent).toBe('Nieuwjaar, Anna');
    expect(label?.classList.contains('day-marks__label--holiday')).toBe(true);
    expect(renderMarks([dot('Anna')]).querySelector('.day-marks__label--holiday')).toBeNull();
  });

  it('style: no hatch; a mark in the style holiday colour; the name at 2.2 mm or more, two lines at most, also in compact cells', () => {
    const css = readFileSync('src/styles/components/_marks.css', 'utf8');
    expect(css).not.toMatch(/repeating-linear-gradient/);
    expect(css).toMatch(/--holiday-ink:\s*color-mix\(in srgb, var\(--holiday-hue, var\(--holiday-color\)\) var\(--mark-keep\), var\(--mark-lift\)\)/);
    expect(css).toMatch(/\.day-fill--holiday::before\s*\{[^}]*background:\s*var\(--holiday-ink\)/);
    expect(css).toMatch(/\.day-marks__label--holiday\s*\{[^}]*font-size:\s*max\(2\.2mm,/);
    expect(css).toMatch(/\.day-marks__label--holiday\s*\{[^}]*-webkit-line-clamp:\s*2/);
    expect(css).toMatch(/\.poster--compact \.day-marks__label--holiday\s*\{[^}]*display:\s*-webkit-box/);
  });

  it('style: mark labels have room above the letters (no clipped tops)', () => {
    const css = readFileSync('src/styles/components/_marks.css', 'utf8');
    expect(css).toMatch(/\.day-marks__label\s*\{[^}]*line-height:\s*1\.25/);
  });
});

describe('fill stylesheet', () => {
  const css = readFileSync('src/styles/components/_marks.css', 'utf8');
  it('mixes stripes opaquely over the cell ground: the mark colour lifted towards the ink, at a modest share', () => {
    expect(css).toMatch(
      /\.day-fill__stripe\s*\{[^}]*color-mix\(\s*in srgb,\s*color-mix\(in srgb, var\(--mark-color\) var\(--mark-keep\), var\(--mark-lift\)\) var\(--mark-tint\),\s*var\(--cell-ground, var\(--color-paper\)\)\s*\)/,
    );
    for (const file of ['_year-grid', '_week-grid']) {
      expect(readFileSync(`src/styles/components/${file}.css`, 'utf8')).toMatch(/cell--weekend\s*\{[^}]*--cell-ground:\s*var\(--color-weekend, color-mix\(in srgb, var\(--color-ink\) var\(--weekend-mix\), var\(--ground\)\)\)/);
    }
    expect(readFileSync('src/styles/settings/_tokens.css', 'utf8')).toMatch(/--mark-tint:\s*40%/);
    expect(css).not.toMatch(/\.day-fill__stripe\s*\{[^}]*transparent/);
  });
  it('prints the label in ink at a reduced size, so it reads on every stripe', () => {
    expect(css).toMatch(/\.day-marks__label\s*\{[^}]*color:\s*var\(--color-ink\)/);
    expect(css).toMatch(/\.day-marks__label\s*\{[^}]*font-size:\s*max\(2\.2mm, calc\(var\(--mark-label\) \* 0\.9\)\)/);
  });
  it('gives adventure stripes an inset accent border of at least 0.3 mm', () => {
    expect(css).toMatch(/\.day-fill__stripe--adventure\s*\{[^}]*--adventure-edge:\s*max\(0\.3mm, calc\(0\.6mm \* var\(--paper-scale\)\)\)/);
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
