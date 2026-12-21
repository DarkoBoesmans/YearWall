import { describe, expect, it } from 'vitest';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';
import { currentPoster, layoutSheetSet, renderSheetSet } from '../../src/stage/sheet-set';

function monthDoc(index = 3): CalendarDocument {
  const d = createDefaultDocument(2027);
  d.poster = { ...d.poster, paper: 'A1', orientation: 'landscape', period: { kind: 'month', index } };
  return d;
}

describe('renderSheetSet', () => {
  it('renders one poster per month with exactly one current', () => {
    const set = renderSheetSet(monthDoc(3), '2027-01-01');
    const items = [...set.querySelectorAll<HTMLElement>('.sheet-set__item')];
    expect(items).toHaveLength(12);
    expect(items.map((i) => i.dataset['periodIndex'])).toEqual(Array.from({ length: 12 }, (_, i) => String(i)));
    const current = set.querySelectorAll('.sheet-set__item--current');
    expect(current).toHaveLength(1);
    expect(current[0]).toBe(items[2]);
    expect(set.querySelectorAll('.poster')).toHaveLength(12);
    expect(items[2]?.querySelector('.poster__period')?.textContent).toContain('March');
  });

  it('marks the set as a colour wall when Colour per month is on, so no sheet is dimmed', () => {
    expect(renderSheetSet(monthDoc(3), '2027-01-01').classList.contains('sheet-set--wall')).toBe(false);
    const coloured = monthDoc(3);
    coloured.theme = { ...coloured.theme, monthColors: true };
    expect(renderSheetSet(coloured, '2027-01-01').classList.contains('sheet-set--wall')).toBe(true);
  });

  it('makes the current sheet focusable by script only, so focus can land on it after a choice', () => {
    const set = renderSheetSet(monthDoc(3), '2027-01-01');
    document.body.append(set);
    const current = set.querySelector<HTMLElement>('.sheet-set__item--current');
    expect(current?.getAttribute('tabindex')).toBe('-1');
    current?.focus();
    expect(document.activeElement).toBe(current);
    set.remove();
  });

  it('makes the other sheets buttons that name their period, with an inert poster', () => {
    const set = renderSheetSet(monthDoc(3), '2027-01-01');
    const [jan, , mar] = set.querySelectorAll<HTMLElement>('.sheet-set__item');
    expect(jan?.getAttribute('role')).toBe('button');
    expect(jan?.tabIndex).toBe(0);
    expect(jan?.getAttribute('aria-label')).toBe('Show January');
    expect(jan?.querySelector('.poster')?.hasAttribute('inert')).toBe(true);
    expect(mar?.hasAttribute('role')).toBe(false);
    expect(mar?.querySelector('.poster')?.hasAttribute('inert')).toBe(false);
  });

  it('sets the columns, the 12 mm gap and the set size in mm', () => {
    const set = renderSheetSet(monthDoc(), '2027-01-01');
    expect(set.style.getPropertyValue('--set-gap')).toBe('12mm');
    layoutSheetSet(set, 16 / 9);
    expect(set.style.getPropertyValue('--set-cols')).toBe('4');
    // 4 x 841 + 3 x 12 by 3 x 594 + 2 x 12
    expect(set.style.getPropertyValue('--set-w')).toBe('3400mm');
    expect(set.style.getPropertyValue('--set-h')).toBe('1806mm');
  });

  it('renders 4 sheets for quarters', () => {
    const d = monthDoc();
    d.poster = { ...d.poster, period: { kind: 'quarter', index: 2 } };
    const set = renderSheetSet(d, '2027-01-01');
    expect(set.querySelectorAll('.sheet-set__item')).toHaveLength(4);
    expect(set.querySelector('.sheet-set__item--current')?.getAttribute('data-period-index')).toBe('1');
  });
});

describe('currentPoster', () => {
  it('finds the current sheet of a set, or the lone poster', () => {
    const stage = document.createElement('div');
    stage.append(renderSheetSet(monthDoc(5), '2027-01-01'));
    expect(currentPoster(stage)?.closest('.sheet-set__item')?.getAttribute('data-period-index')).toBe('4');
    const lone = document.createElement('div');
    const poster = document.createElement('div');
    poster.className = 'poster';
    lone.append(poster);
    expect(currentPoster(lone)).toBe(poster);
  });
});
