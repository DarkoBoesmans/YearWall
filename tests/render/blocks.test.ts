import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createDefaultDocument } from '../../src/model/document';
import { contrastRatio, THEME_IDS, themeVars } from '../../src/themes/theme';
import { fittedCell, renderPoster } from '../../src/render/poster';
import { linePitchMm } from '../../src/render/blocks';

const doc = createDefaultDocument(2027, new Date('2026-12-10T00:00:00Z'));
const text = (nodes: NodeListOf<Element>): (string | null)[] => [...nodes].map((n) => n.textContent);

describe('poster blocks', () => {
  it('renders the default blocks in order next to the grid', () => {
    const poster = renderPoster(doc, '2027-03-04');
    const blocks = poster.querySelector('.poster__trim > .poster__body > .poster__blocks--right');
    expect(blocks).not.toBeNull();
    expect([...poster.querySelectorAll('.block')].map((b) => b.className)).toEqual(['block block--plan', 'block block--notes', 'block block--legend']);
    expect(text(poster.querySelectorAll('.block__title'))).toEqual(['Year plan', 'Notes', 'Legend']);
    expect(poster.querySelectorAll('.block__body .block__lines')).toHaveLength(2);
  });

  it('renders no block area without items', () => {
    const empty = { ...doc, layout: { ...doc.layout, blocks: { ...doc.layout.blocks, items: [] } } };
    expect(renderPoster(empty, '2027-03-04').querySelector('.poster__blocks')).toBeNull();
  });

  it('places blocks below and shrinks the cells', () => {
    const bottom = { ...doc, layout: { ...doc.layout, blocks: { ...doc.layout.blocks, position: 'bottom' as const, size: 'l' as const } } };
    const poster = renderPoster(bottom, '2027-03-04');
    expect(poster.querySelector('.poster__blocks--bottom')).not.toBeNull();
    const none = { ...doc, layout: { ...doc.layout, blocks: { ...doc.layout.blocks, items: [] } } };
    expect(fittedCell(bottom).heightMm).toBeLessThan(fittedCell(none).heightMm);
    expect(fittedCell(doc).widthMm).toBeLessThan(fittedCell(none).widthMm);
  });
});

describe('notes and legend blocks', () => {
  const withBlocks = (d: typeof doc, over: Partial<typeof doc> = {}) => ({ ...d, ...over });
  const legend = (d: typeof doc): (string | null)[] => text(renderPoster(d, '2027-03-04').querySelectorAll('.legend__item'));
  const cat = doc.categories[0];
  if (!cat) throw new Error('no categories');
  const day = { id: 'e1', kind: 'day' as const, title: 'Dentist', categoryId: cat.id, date: '2027-03-05' };
  const range = { id: 'e2', kind: 'range' as const, title: 'Trip', categoryId: cat.id, start: '2027-07-01', end: '2027-07-10' };

  it('renders notes text over the ruled lines', () => {
    const poster = renderPoster(withBlocks(doc, { notes: 'Call Sam\nBook train' }), '2027-03-04');
    const note = poster.querySelector('.block--notes .block__body > .block__text');
    expect(note?.textContent).toBe('Call Sam\nBook train');
    expect(poster.querySelectorAll('.block--notes .block__line').length).toBeGreaterThan(0);
  });

  it('clips a 2,000-character note inside the body', () => {
    const poster = renderPoster(withBlocks(doc, { notes: 'word '.repeat(400) }), '2027-03-04');
    expect(poster.querySelector('.block--notes .block__text')?.textContent).toHaveLength(2000);
    const css = readFileSync('src/styles/components/_blocks.css', 'utf8');
    expect(css).toMatch(/\.block__body\s*\{[^}]*overflow:\s*hidden/);
    expect(css).toMatch(/\.block__text\s*\{[^}]*line-height:\s*var\(--block-pitch\)/);
  });

  it('lists used categories, then holidays, the weekend, then adventures', () => {
    const adv = { ...doc.plan, adventures: { ...doc.plan.adventures, items: [{ id: 'a', title: 'Alps', start: '2027-08-01' as const }] } };
    const d = withBlocks(doc, { events: [day, range], plan: adv });
    const on = { ...d, sources: { ...d.sources, schoolHolidays: { ...d.sources.schoolHolidays, enabled: true } } };
    expect(legend(on)).toEqual([cat.name, 'Public holidays', 'School holidays', 'Weekend', 'Adventures']);
  });

  it('has no school holidays entry while they are off (the default)', () => {
    expect(doc.sources.schoolHolidays.enabled).toBe(false);
    expect(legend(withBlocks(doc, { events: [day, range] }))).not.toContain('School holidays');
  });

  it('lists enabled iCal sources by name with their category colour', () => {
    const src = (id: string, name: string, enabled: boolean) => ({
      id, name, categoryId: cat.id, enabled, origin: { kind: 'file' as const, fileName: 'a.ics' }, events: [], fetchedAt: null, skippedRules: 0,
    });
    const sources = { ...doc.sources, publicHolidays: false, schoolHolidays: { ...doc.sources.schoolHolidays, enabled: false }, ical: [src('a', 'Bins', true), src('b', 'Hidden', false)] };
    const d = withBlocks(doc, { sources });
    expect(legend(d)).toEqual(['Bins', 'Weekend']);
    const swatch = renderPoster(d, '2027-03-04').querySelector<HTMLElement>('.legend__swatch');
    expect(swatch?.style.getPropertyValue('--swatch')).toBe(cat.color);
  });

  it('uses a filled square swatch, and a bordered one for adventures', () => {
    const adv = { ...doc.plan, adventures: { ...doc.plan.adventures, items: [{ id: 'a', title: 'Alps', start: '2027-08-01' as const }] } };
    const poster = renderPoster(withBlocks(doc, { events: [range], plan: adv }), '2027-03-04');
    const swatches = [...poster.querySelectorAll('.legend__swatch')].map((s) => s.className);
    expect(swatches[0]).toBe('legend__swatch');
    expect(swatches.at(-1)).toContain('legend__swatch--adventure');
    expect(swatches.join(' ')).not.toMatch(/--(band|dot|diamond)/);
  });

  it('omits unused categories, undated adventures and switched-off sources', () => {
    const off = { ...doc.sources, publicHolidays: false, schoolHolidays: { ...doc.sources.schoolHolidays, enabled: false } };
    const adv = { ...doc.plan, adventures: { ...doc.plan.adventures, items: [{ id: 'a', title: 'Alps' }] } };
    expect(legend(withBlocks(doc, { sources: off, plan: adv }))).toEqual(['Weekend']);
    expect(legend(withBlocks(doc, { sources: off, events: [day] }))).toEqual([cat.name, 'Weekend']);
  });

  it('always explains the weekend shade, with a swatch in the weekend colour', () => {
    const off = { ...doc.sources, publicHolidays: false, schoolHolidays: { ...doc.sources.schoolHolidays, enabled: false } };
    const block = renderPoster(withBlocks(doc, { sources: off }), '2027-03-04').querySelector('.block--legend');
    expect(block?.querySelector('.block__title')?.textContent).toBe('Legend');
    expect([...(block?.querySelectorAll('.legend__item') ?? [])].map((n) => n.textContent)).toEqual(['Weekend']);
    expect(block?.querySelector('.legend__swatch')?.className).toBe('legend__swatch legend__swatch--weekend');
    expect(readFileSync('src/styles/components/_blocks.css', 'utf8')).toMatch(
      /\.legend__swatch--weekend\s*\{[^}]*background:\s*var\(--color-weekend, color-mix\(in srgb, var\(--color-ink\) var\(--weekend-mix\), var\(--ground\)\)\)/,
    );
  });

  it('names the weekend in the poster language', () => {
    const names = (lang: 'nl' | 'fr' | 'de') => legend({ ...withBlocks(doc, {}), locale: { lang, weekdays: 'short', months: 'short' } });
    expect(names('nl')).toContain('Weekend');
    expect(names('fr')).toContain('Week-end');
    expect(names('de')).toContain('Wochenende');
  });

  it('draws the public-holiday swatch as the holiday mark the cells carry, in every style', () => {
    const block = renderPoster(withBlocks(doc, {}), '2027-03-04').querySelector('.block--legend');
    const holiday = [...(block?.querySelectorAll('.legend__item') ?? [])].find((i) => i.textContent === 'Public holidays');
    expect(holiday?.querySelector('.legend__swatch')?.classList.contains('legend__swatch--holiday')).toBe(true);
    expect(readFileSync('src/styles/components/_blocks.css', 'utf8')).toMatch(/\.legend__swatch--holiday\s*\{[^}]*--holiday-color:\s*var\(--swatch\)[^}]*background:\s*var\(--holiday-ink\)/);
    // Each style that reshapes the holiday mark reshapes the swatch with it.
    for (const style of ['swiss', 'brutal', 'tiles', 'editorial', 'graph', 'pop']) {
      const css = readFileSync(`src/styles/components/_style-${style}.css`, 'utf8');
      if (/\.day-fill--holiday::before\s*\{/.test(css) && !/content:\s*none/.test(css)) expect(css, style).toMatch(/\.legend__swatch--holiday/);
    }
  });
});

describe('year plan block', () => {
  const planDoc = (mut: (p: typeof doc.plan) => void) => {
    const d = structuredClone(doc);
    mut(d.plan);
    return renderPoster(d, '2027-03-04');
  };
  const adv = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `a${i}`, title: `Trip ${i + 1}` }));

  it('renders goal, 5 empty slots and 4 habit rows by default', () => {
    const poster = planDoc(() => undefined);
    expect(text(poster.querySelectorAll('.plan__label'))).toEqual(['Big goal', 'Adventures', 'Habits']);
    expect(poster.querySelectorAll('.plan__slot')).toHaveLength(5);
    expect(text(poster.querySelectorAll('.plan__habit-key'))).toEqual(['Q1', 'Q2', 'Q3', 'Q4']);
    expect(text(poster.querySelectorAll('.plan__slot-num'))).toEqual(['1.', '2.', '3.', '4.', '5.']);
  });

  it('grows to the item count and caps at 12', () => {
    expect(planDoc((p) => { p.adventures.items = adv(7); }).querySelectorAll('.plan__slot')).toHaveLength(7);
    // Narrow lines (12 mm on A1) leave room for all 12 rows in the default A1 landscape stack.
    const narrow = structuredClone(doc);
    narrow.layout.blocks.lines = 'narrow';
    narrow.plan.adventures.items = adv(13);
    const capped = renderPoster(narrow, '2027-03-04');
    expect(capped.querySelectorAll('.plan__slot').length + capped.querySelectorAll('.plan__more').length).toBe(12);
    expect(planDoc((p) => { p.adventures.slots = 3; }).querySelectorAll('.plan__slot')).toHaveLength(3);
  });

  it('says how many typed adventures do not fit with a quiet +N more line', () => {
    const poster = planDoc((p) => { p.adventures.items = adv(13); });
    const more = poster.querySelector('.plan__more');
    expect(more).not.toBeNull();
    const hidden = Number(more?.textContent?.match(/^\+(\d+) more$/)?.[1]);
    expect(hidden).toBeGreaterThan(0);
    expect(poster.querySelectorAll('.plan__slot').length + hidden).toBe(13);
    expect(planDoc((p) => { p.adventures.items = adv(3); }).querySelector('.plan__more')).toBeNull();
    expect(readFileSync('src/styles/components/_blocks.css', 'utf8')).toMatch(/\.plan__more\s*\{[^}]*color:\s*var\(--color-ink-soft\)/);
  });

  it('omits hidden parts and uses renamed labels', () => {
    const poster = planDoc((p) => {
      p.goal.show = false;
      p.habits.show = false;
      p.adventures.label = 'Trips';
      p.title = 'My year';
    });
    expect(text(poster.querySelectorAll('.plan__label'))).toEqual(['Trips']);
    expect(poster.querySelector('.block--plan .block__title')?.textContent).toBe('My year');
  });

  it('shows goal, titles, dates and habits', () => {
    const poster = planDoc((p) => {
      p.goal.text = 'Run a marathon';
      p.adventures.items = [
        { id: 'a', title: 'Alps', start: '2027-08-03', end: '2027-08-09' },
        { id: 'b', title: 'Fest', start: '2027-05-16' },
        { id: 'c', title: 'Cross', start: '2027-07-28', end: '2027-08-03' },
        { id: 'd', title: 'Someday' },
      ];
      p.habits.items.q2 = 'Swim';
    });
    expect(poster.querySelector('.plan__goal')?.textContent).toBe('Run a marathon');
    expect(text(poster.querySelectorAll('.plan__slot-date'))).toEqual(['3 – 9 Aug', '16 May', '28 Jul – 3 Aug']);
    expect(text(poster.querySelectorAll('.plan__slot-title')).slice(0, 4)).toEqual(['Alps', 'Fest', 'Cross', 'Someday']);
    expect(text(poster.querySelectorAll('.plan__habit-text'))).toEqual(['', 'Swim', '', '']);
  });

  it('clamps rows to one pitch with an ellipsis', () => {
    const css = readFileSync('src/styles/components/_blocks.css', 'utf8');
    expect(css).toMatch(/\.plan__slot[^{]*\{[^}]*height:\s*var\(--block-pitch\)/);
    expect(css).toMatch(/\.plan__slot-title[^{]*\{[^}]*text-overflow:\s*ellipsis/);
  });
});

describe('year plan layout', () => {
  const css = readFileSync('src/styles/components/_blocks.css', 'utf8');
  const full = () => {
    const d = createDefaultDocument(2027);
    d.plan.adventures.items = Array.from({ length: 5 }, (_, i) => ({ id: `a${i}`, title: `Trip ${i}` }));
    d.plan.habits.items = { q1: 'Swim', q2: 'Run', q3: 'Read', q4: 'Cook' };
    d.plan.tracking = true;
    d.poster = { ...d.poster, paper: 'A4', orientation: 'portrait' };
    d.layout = { ...d.layout, blocks: { items: ['plan', 'notes', 'legend'], position: 'bottom', size: 'm', lines: 'normal' } };
    return d;
  };

  it('lays out two columns (goal + adventures | habits) in the bottom position only', () => {
    const bottom = renderPoster(full(), '2027-03-04');
    expect(bottom.querySelector('.plan--columns')).not.toBeNull();
    expect(bottom.querySelectorAll('.plan__column')).toHaveLength(2);
    expect(bottom.querySelector('.plan__column:last-child .plan__habit')).not.toBeNull();
    const right = renderPoster({ ...full(), layout: { ...full().layout, blocks: { items: ['plan'], position: 'right', size: 'm', lines: 'normal' } } }, '2027-03-04');
    expect(right.querySelector('.plan--columns')).toBeNull();
    expect(right.querySelectorAll('.plan__habit')).toHaveLength(4);
  });

  it('keeps all habits and drops blank slots first when rows run short', () => {
    const d = full();
    d.plan.adventures.items = [{ id: 'a', title: 'Alps' }];
    d.plan.adventures.slots = 12;
    const poster = renderPoster(d, '2027-03-04');
    expect(poster.querySelectorAll('.plan__habit')).toHaveLength(4);
    const slots = poster.querySelectorAll('.plan__slot').length;
    expect(slots).toBeGreaterThanOrEqual(1);
    expect(slots).toBeLessThan(12);
  });

  it('the adventures section shrinks before the habits can clip', () => {
    expect(css).toMatch(/\.plan__section--adventures[^{]*\{[^}]*flex:\s*0 1 auto[^}]*\}/);
    expect(css).toMatch(/\.plan__section--habits[^{]*\{[^}]*flex:\s*none/);
  });

  it('small text never uses the accent colour', () => {
    expect(css).toMatch(/\.plan__slot-date\s*\{[^}]*color:\s*var\(--color-ink-soft\)/);
    const pressed = css.match(/\.plan__habit-tick\[aria-pressed='true'\]\s*\{[^}]*\}/)?.[0] ?? '';
    expect(pressed).toMatch(/color:\s*var\(--color-ink\)/);
    expect(pressed).not.toMatch(/(^|[\s;])color:\s*var\(--color-paper\)/);
  });

  it('pressed Done today text (ink on paper) and the small dates (ink-soft on paper) pass 4.5:1 in every preset', () => {
    for (const id of THEME_IDS) {
      const v = themeVars({ preset: id, overrides: {}, monthColors: false, title: { style: 'swiss', align: 'left' } });
      expect(contrastRatio(v['--color-ink'] ?? '', v['--color-paper'] ?? '')).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(v['--color-ink-soft'] ?? '', v['--color-paper'] ?? '')).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('notes text', () => {
  it('is a whole number of line pitches high', () => {
    const css = readFileSync('src/styles/components/_blocks.css', 'utf8');
    expect(css).toMatch(/\.block__text\s*\{[^}]*round\(down,\s*100%,\s*var\(--block-pitch\)\)/);
  });
});

describe('to-do block', () => {
  it('the list scrolls on screen with a thin scrollbar', () => {
    const css = readFileSync('src/styles/components/_blocks.css', 'utf8');
    const list = css.match(/\.todo__list\s*\{[^}]*\}/)?.[0] ?? '';
    expect(list).toMatch(/overflow-y:\s*auto/);
    expect(list).toMatch(/scrollbar-width:\s*thin/);
  });

  const todoDoc = {
    ...doc,
    todos: [
      { id: 'a', date: '2027-03-01', text: 'Old', done: false },
      { id: 'b', date: '2027-03-04', text: 'Today', done: true },
      { id: 'c', date: '2027-03-02', text: 'Gone', done: true },
    ],
    layout: { ...doc.layout, blocks: { ...doc.layout.blocks, items: ['todo' as const] } },
  };
  it('renders checkboxes with actions, earlier dates and empty print rows', () => {
    const poster = renderPoster(todoDoc, '2027-03-04');
    const boxes = [...poster.querySelectorAll<HTMLInputElement>('.todo__item input[data-action="todo-toggle"]')];
    expect(boxes.map((b) => [b.dataset['id'], b.checked])).toEqual([['a', false], ['b', true]]);
    expect(text(poster.querySelectorAll('.todo__date'))).toEqual(['1 Mar']);
    expect(poster.querySelectorAll('.todo__item button[data-action="todo-delete"][aria-label="Delete to-do"]')).toHaveLength(2);
    expect(poster.querySelectorAll('.todo__rows .todo__row').length).toBeGreaterThan(0);
    expect(poster.querySelector('.todo__item--done')).not.toBeNull();
  });
});

describe('habit tracking tick', () => {
  const tracked = (tracking: boolean, log: string[] = []) => {
    const d = createDefaultDocument(2027);
    return { ...d, plan: { ...d.plan, tracking }, habitLog: { ...d.habitLog, q1: log } };
  };

  it('shows the tick only on the current quarter row, pressed once logged', () => {
    const poster = renderPoster(tracked(true, ['2027-03-04']), '2027-03-04');
    const ticks = poster.querySelectorAll<HTMLElement>('.plan__habit-tick');
    expect(ticks).toHaveLength(1);
    expect(ticks[0]?.dataset['action']).toBe('habit-toggle');
    expect(ticks[0]?.dataset['quarter']).toBe('q1');
    expect(ticks[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(ticks[0]?.textContent).toBe('Done today');
    expect(text(poster.querySelectorAll('.plan__habit-count'))).toEqual(['1 day this quarter', '0 days this quarter', '0 days this quarter', '0 days this quarter']);
  });

  it('is not pressed when today is not logged', () => {
    const tick = renderPoster(tracked(true), '2027-03-04').querySelector('.plan__habit-tick');
    expect(tick?.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows no tick when the year differs, but still the counts', () => {
    const poster = renderPoster(tracked(true), '2026-03-04');
    expect(poster.querySelector('.plan__habit-tick')).toBeNull();
    expect(poster.querySelectorAll('.plan__habit-count')).toHaveLength(4);
  });

  it('shows nothing with tracking off', () => {
    const poster = renderPoster(tracked(false), '2027-03-04');
    expect(poster.querySelector('.plan__habit-tick')).toBeNull();
    expect(poster.querySelector('.plan__habit-count')).toBeNull();
  });
});

describe('linePitchMm', () => {
  it('spreads whole rows over the body height', () => {
    expect(linePitchMm(100, 12)).toEqual({ rows: 8, pitchMm: 12.5 });
  });

  it('keeps one row when the body is shorter than the pitch', () => {
    expect(linePitchMm(5, 12)).toEqual({ rows: 1, pitchMm: 5 });
  });
});

describe('block pitch with a tall legend', () => {
  it('never goes negative when the legend eats the whole stack', () => {
    const many = structuredClone(doc);
    many.sources.ical = Array.from({ length: 40 }, (_, i) => ({
      id: `s${i}`, name: `Source ${i}`, categoryId: 'event', enabled: true,
      origin: { kind: 'file' as const, fileName: `s${i}.ics` }, events: [], fetchedAt: null, skippedRules: 0,
    }));
    const poster = renderPoster(many, '2027-03-04');
    const pitches = [...poster.querySelectorAll<HTMLElement>('.block')]
      .map((b) => b.style.getPropertyValue('--block-pitch'))
      .filter((v) => v !== '');
    expect(pitches.length).toBeGreaterThan(0);
    for (const v of pitches) expect(parseFloat(v)).toBeGreaterThanOrEqual(0);
  });
});
