import { describe, expect, it } from 'vitest';
import { createDefaultDocument } from '../../src/model/document';
import { renderPoster } from '../../src/render/poster';

const doc = createDefaultDocument(2027, new Date('2026-12-10T00:00:00Z'));

describe('renderPoster', () => {
  it('renders 12 x 31 cells for landscape', () => {
    const poster = renderPoster(doc, '2027-03-04');
    expect(poster.classList.contains('poster')).toBe(true);
    expect(poster.querySelectorAll('.year-grid__cell')).toHaveLength(12 * 31);
    expect(poster.querySelectorAll('.year-grid__label')).toHaveLength(12 + 31);
    expect(poster.style.getPropertyValue('--page-w')).toBe('841mm');
    expect(poster.style.getPropertyValue('--page-h')).toBe('594mm');
    expect(poster.style.getPropertyValue('--cell-w')).toMatch(/mm$/);
    expect(poster.style.getPropertyValue('--cell-h')).toMatch(/mm$/);
  });

  it('renders 31 x 12 cells for portrait', () => {
    const portrait = { ...doc, poster: { ...doc.poster, orientation: 'portrait' as const } };
    const poster = renderPoster(portrait, '2027-03-04');
    expect(poster.querySelectorAll('.year-grid__cell')).toHaveLength(31 * 12);
    expect(poster.querySelectorAll('.year-grid__label')).toHaveLength(31 + 12);
    expect(poster.style.getPropertyValue('--page-w')).toBe('594mm');
  });

  it('marks weekends, empty cells and today', () => {
    const poster = renderPoster(doc, '2027-03-04');
    const sat = poster.querySelector('[data-date="2027-01-02"]');
    expect(sat?.classList.contains('year-grid__cell--weekend')).toBe(true);
    expect(sat?.querySelector('.year-grid__day')?.textContent).toBe('2');
    expect(sat?.querySelector('.year-grid__weekday')?.textContent).toBe('S');
    const empty = poster.querySelectorAll('.year-grid__cell--empty');
    expect(empty.length).toBe(12 * 31 - 365);
    expect(empty[0]?.hasAttribute('data-date')).toBe(false);
    expect(poster.querySelectorAll('.year-grid__cell--today')).toHaveLength(1);
    expect(poster.querySelector('[data-date="2027-03-04"]')?.classList.contains('year-grid__cell--today')).toBe(true);
  });

  it('renders title, subtitle and keeps a 120-char title', () => {
    const poster = renderPoster(doc, '2027-03-04');
    expect(poster.querySelector('.poster__title')?.textContent).toBe(doc.title);
    expect(poster.querySelector('.poster__subtitle')?.textContent).toBe(doc.subtitle);
    const long = 'x'.repeat(120);
    const p2 = renderPoster({ ...doc, title: long }, '2027-03-04');
    expect(p2.querySelector('.poster__title')?.textContent).toBe(long);
  });

  it('clamps an oversized cell override to the auto-fit size', () => {
    const auto = renderPoster(doc, '2027-03-04');
    const big = renderPoster({ ...doc, layout: { ...doc.layout, cell: { widthMm: 500, heightMm: 500 } } }, '2027-03-04');
    expect(big.style.getPropertyValue('--cell-w')).toBe(auto.style.getPropertyValue('--cell-w'));
    expect(big.style.getPropertyValue('--cell-h')).toBe(auto.style.getPropertyValue('--cell-h'));
  });

  it('shrinks --title-size for long titles, more so in portrait', () => {
    const doc = createDefaultDocument(2027);
    const size = (d: typeof doc) =>
      renderPoster(d, '2027-03-04').style.getPropertyValue('--title-size');
    const long = { ...doc, title: 'W'.repeat(120) };
    expect(size(doc)).toBe('20mm');
    expect(size(long)).toBe('14mm');
    expect(size({ ...long, poster: { ...long.poster, orientation: 'portrait' } })).toBe('10mm');
  });
});
