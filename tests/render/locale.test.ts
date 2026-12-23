import { describe, expect, it } from 'vitest';
import type { PosterLocale } from '../../src/core/locale';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';
import { adventureDates } from '../../src/render/blocks';
import { renderPoster } from '../../src/render/poster';

const base = createDefaultDocument(2027, new Date('2026-12-10T00:00:00Z'));
const TODAY = '2027-03-04';

function docWith(locale: Partial<PosterLocale>, over: (d: CalendarDocument) => void = () => {}): CalendarDocument {
  const d = structuredClone(base);
  d.locale = { ...d.locale, ...locale };
  over(d);
  return d;
}

const texts = (root: HTMLElement, sel: string) => [...root.querySelectorAll(sel)].map((n) => n.textContent);
const colW = (root: HTMLElement) => parseFloat(root.style.getPropertyValue('--label-col-w'));

describe('months grid in the poster language', () => {
  it('nl short: corner, month rows, cell weekdays, holiday label and lang attribute', () => {
    const poster = renderPoster(docWith({ lang: 'nl' }), TODAY);
    expect(poster.lang).toBe('nl');
    expect(poster.querySelector('.year-grid__corner')?.textContent).toBe('Datum');
    expect(texts(poster, '.year-grid__label--month').slice(0, 3)).toEqual(['Jan', 'Feb', 'Mrt']);
    expect(poster.querySelector('[data-date="2027-01-01"] .year-grid__weekday')?.textContent).toBe('Vr');
    expect(poster.querySelector('[data-date="2027-07-21"] .day-marks__label')?.textContent).toBe('Nationale feestdag');
  });

  it('English short is the default and prints as before', () => {
    const poster = renderPoster(base, TODAY);
    expect(poster.querySelector('.year-grid__corner')?.textContent).toBe('Date');
    expect(texts(poster, '.year-grid__label--month').slice(0, 2)).toEqual(['Jan', 'Feb']);
    expect(poster.querySelector('[data-date="2027-01-01"] .year-grid__weekday')?.textContent).toBe('Fr');
    expect(poster.querySelector('[data-date="2027-07-21"] .day-marks__label')?.textContent).toBe('Belgian National Day');
  });

  it('long months widen the landscape rail so every name fits; short ones keep it', () => {
    const short = renderPoster(docWith({ lang: 'fr' }), TODAY);
    const long = renderPoster(docWith({ lang: 'fr', months: 'long' }), TODAY);
    expect(colW(long)).toBeGreaterThan(colW(short));
    expect(texts(long, '.year-grid__label--month')).toContain('Septembre');
    expect(colW(renderPoster(docWith({ lang: 'fr', weekdays: 'long' }), TODAY))).toBe(colW(short));
  });

  it('long weekdays fall back to short in the narrow landscape cells, and show in the wide portrait ones', () => {
    const landscape = renderPoster(docWith({ lang: 'fr', weekdays: 'long' }), TODAY);
    expect(landscape.querySelector('[data-date="2027-01-01"] .year-grid__weekday')?.textContent).toBe('Ve');
    // A1 type is read from the sofa (4 mm capitals): in Classic "Donderdag" no longer fits the 32 mm portrait cell, so all
    // seven fall back to short; the narrower Condensed face still fits them.
    const portrait = (style: 'classic' | 'condensed') =>
      renderPoster(docWith({ lang: 'nl', weekdays: 'long' }, (d) => { d.poster.orientation = 'portrait'; d.theme.title.style = style; }), TODAY);
    expect(portrait('classic').querySelector('[data-date="2027-01-01"] .year-grid__weekday')?.textContent).toBe('Vr');
    expect(portrait('condensed').querySelector('[data-date="2027-01-01"] .year-grid__weekday')?.textContent).toBe('Vrijdag');
  });

  it('portrait months: the date column never widens for month names (A1, nl, long months)', () => {
    const portrait = (locale: Partial<PosterLocale>) => renderPoster(docWith(locale, (d) => { d.poster.orientation = 'portrait'; }), TODAY);
    // Only the corner word ("Datum", at the reading floor) sizes it; month names, long or short, never do.
    for (const lang of ['en', 'nl', 'fr', 'de'] as const) {
      expect(colW(portrait({ lang, months: 'long' }))).toBe(colW(portrait({ lang })));
    }
    expect(colW(portrait({ lang: 'nl', months: 'long' }))).toBeLessThan(28);
    expect(colW(portrait({ lang: 'fr', months: 'long' }))).toBe(colW(portrait({ lang: 'en' })));
  });

  it('portrait months: long month names only where the column is wide enough', () => {
    // A1 portrait columns are 31 mm: "September" at 4 mm capitals needs 41 mm, so the short names print.
    const a1 = renderPoster(docWith({ lang: 'de', months: 'long' }, (d) => { d.poster.orientation = 'portrait'; }), TODAY);
    expect(texts(a1, '.year-grid__label--month')[2]).toBe('Mär');
    // Landscape: the rail widens, so the long names print.
    const landscape = renderPoster(docWith({ lang: 'de', months: 'long' }), TODAY);
    expect(texts(landscape, '.year-grid__label--month')[2]).toBe('März');
  });
});

describe('week grids in the poster language', () => {
  it('short weekdays are the two-letter names in every language, never initials', () => {
    const head = (lang: PosterLocale['lang'], month: boolean) =>
      texts(renderPoster(docWith({ lang }, (d) => {
        d.layout.grid = 'weeks';
        d.poster.orientation = 'portrait';
        d.poster.paper = 'A4';
        if (month) d.poster.period = { kind: 'month', index: 2 };
      }), TODAY), '.week-grid__segment:first-child > .week-grid__label');
    for (const month of [false, true]) {
      expect(head('en', month)).toEqual(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
      expect(head('nl', month)).toEqual(['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo']);
      expect(head('fr', month)).toEqual(['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di']);
      expect(head('de', month)).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    }
    const landscape = renderPoster(docWith({ lang: 'nl' }, (d) => { d.layout.grid = 'weeks'; }), TODAY);
    expect(texts(landscape, '.week-grid__segment:first-child > .week-grid__label')).toEqual(['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo']);
  });

  it('fr year weeks: two-letter weekdays, month rail and tags in French', () => {
    const poster = renderPoster(docWith({ lang: 'fr' }, (d) => { d.layout.grid = 'weeks'; d.poster.orientation = 'portrait'; }), TODAY);
    const head = texts(poster, '.week-grid__segment:first-child > .week-grid__label');
    expect(head).toEqual(['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di']);
    expect(poster.querySelector('.week-grid__label')?.getAttribute('title')).toBe('Lundi');
    expect(texts(poster, '.week-grid__rail-label')).toContain('Févr.');
  });

  it('nl month sheet with long names: full weekday header and the month name in full', () => {
    const poster = renderPoster(docWith({ lang: 'nl', weekdays: 'long', months: 'long' }, (d) => { d.poster.period = { kind: 'month', index: 3 }; }), TODAY);
    expect(texts(poster, '.week-grid__label')).toEqual(['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag']);
    expect(poster.querySelector('.poster__period-name')?.textContent).toBe('Maart');
  });

  it('long weekdays fall back to the two-letter names when the column is too narrow', () => {
    const narrow = renderPoster(docWith({ lang: 'de', weekdays: 'long' }, (d) => {
      d.layout.grid = 'weeks';
      d.poster.orientation = 'portrait';
      d.poster.paper = 'A4';
    }), TODAY);
    const head = texts(narrow, '.week-grid__segment:first-child > .week-grid__label');
    expect(head).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
  });

  it('landscape weeks with long weekdays widen the label column to fit them', () => {
    const weeks = (weekdays: 'short' | 'long') => renderPoster(docWith({ lang: 'de', weekdays }, (d) => { d.layout.grid = 'weeks'; }), TODAY);
    const long = weeks('long');
    expect(colW(long)).toBeGreaterThan(colW(weeks('short')));
    expect(texts(long, '.week-grid__segment:first-child > .week-grid__label')[3]).toBe('Donnerstag');
  });

  it('a quarter sheet titles itself in the poster language', () => {
    const poster = renderPoster(docWith({ lang: 'nl' }, (d) => { d.poster.period = { kind: 'quarter', index: 1 }; }), TODAY);
    expect(poster.querySelector('.poster__period')?.textContent).toBe('K1 (Jan – Mrt)');
  });
});

describe('side blocks in the poster language', () => {
  it('translates default titles, labels and built-in category names; keeps what the user typed', () => {
    const poster = renderPoster(docWith({ lang: 'nl' }, (d) => {
      d.layout.blocks.items = ['plan', 'todo', 'notes', 'legend'];
      d.events = [
        { id: 'b', kind: 'yearly', title: 'Anna', categoryId: 'birthday', month: 3, day: 14 },
        { id: 'v', kind: 'range', title: 'Trip', categoryId: 'vacation', start: '2027-08-01', end: '2027-08-05' },
      ];
      d.categories = d.categories.map((c) => (c.id === 'vacation' ? { ...c, name: 'Reizen' } : c));
      d.plan.habits.label = 'Mijn ritme';
      d.plan.adventures.items = [{ id: 'a', title: 'Rome', start: '2027-03-12', end: '2027-03-15' }];
    }), TODAY);
    expect(texts(poster, '.block__title')).toEqual(['Jaarplan', 'Te doen', 'Notities', 'Legende']);
    expect(texts(poster, '.plan__label')).toEqual(['Groot doel', 'Avonturen', 'Mijn ritme']);
    expect(texts(poster, '.plan__habit-key')).toEqual(['K1', 'K2', 'K3', 'K4']);
    expect(poster.querySelector('.plan__slot-date')?.textContent).toBe('12 – 15 Mrt');
    expect(texts(poster, '.legend__name')).toEqual(['Verjaardag', 'Reizen', 'Feestdagen', 'Weekend', 'Avonturen']);
  });

  it('adventure dates in each language', () => {
    const a = { id: 'a', title: 'x', start: '2027-07-28', end: '2027-08-03' };
    expect(adventureDates(a)).toBe('28 Jul – 3 Aug');
    expect(adventureDates(a, 'fr')).toBe('28 Juil. – 3 Août');
    expect(adventureDates(a, 'de')).toBe('28 Jul – 3 Aug');
  });
});
