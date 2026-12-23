import type { BlockKind } from '../core/blocks';
import { PUBLIC_HOLIDAY_COLOR, SCHOOL_HOLIDAY_COLOR } from '../core/marks';
import type { IsoDate } from '../core/dates';
import { defaultOrOwn, monthName, WORDS, type Lang } from '../core/locale';
import { DEFAULT_CATEGORIES, EVENT_COLOR, FALLBACK_CATEGORY, type CalendarDocument } from '../model/document';
import { planRows } from '../core/plan-rows';
import { defaultPlan, type Adventure } from '../model/plan';
import { daysInQuarter, QUARTERS, quarterOf } from '../model/habits';
import { todayList } from '../model/todos';

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const PLAN_DEFAULTS = defaultPlan();

/** A plan title or label the user kept at its default prints in the poster language; a renamed one prints as typed. */
function planText(value: string, key: 'yearPlan' | 'bigGoal' | 'adventures' | 'habits', lang: Lang): string {
  const english = { yearPlan: PLAN_DEFAULTS.title, bigGoal: PLAN_DEFAULTS.goal.label, adventures: PLAN_DEFAULTS.adventures.label, habits: PLAN_DEFAULTS.habits.label }[key];
  return defaultOrOwn(value, english, WORDS[lang][key]);
}

/** A built-in category (Birthday, Vacation, Event) the user has not renamed prints in the poster language. */
function categoryName(id: string, name: string, lang: Lang): string {
  const builtIn = DEFAULT_CATEGORIES.find((c) => c.id === id);
  if (!builtIn || !(id in WORDS[lang].categories)) return name;
  return defaultOrOwn(name, builtIn.name, WORDS[lang].categories[id as keyof typeof WORDS.en.categories]);
}

function titleOf(kind: BlockKind, doc: CalendarDocument): string {
  const words = WORDS[doc.locale.lang];
  switch (kind) {
    case 'plan':
      return planText(doc.plan.title, 'yearPlan', doc.locale.lang);
    case 'todo':
      return words.todo;
    case 'notes':
      return words.notes;
    case 'legend':
      return words.legend;
  }
}

/** `kind` picks the swatch: the weekend shade, the hatched holiday fill or the adventure outline; plain is a tinted fill. */
interface LegendRow { name: string; color: string; kind?: 'weekend' | 'holiday' | 'adventure' }

/**
 * Legend rows in fixed order: used categories, enabled iCal sources, holiday sources, the weekend shade, dated adventures.
 * The weekend is always listed, so every colour on the sheet is explained.
 */
function legendRows(doc: CalendarDocument): LegendRow[] {
  const rows: LegendRow[] = [];
  const lang = doc.locale.lang;
  const words = WORDS[lang];
  const known = new Set(doc.categories.map((c) => c.id));
  for (const category of doc.categories) {
    const own = doc.events.filter((e) => (known.has(e.categoryId) ? e.categoryId : FALLBACK_CATEGORY) === category.id);
    if (own.length === 0) continue;
    rows.push({ name: categoryName(category.id, category.name, lang), color: category.color });
  }
  const colors = new Map(doc.categories.map((c) => [c.id, c.color]));
  for (const source of doc.sources.ical) {
    if (source.enabled) rows.push({ name: source.name, color: colors.get(source.categoryId) ?? colors.get(FALLBACK_CATEGORY) ?? EVENT_COLOR });
  }
  if (doc.sources.publicHolidays) rows.push({ name: words.publicHolidays, color: PUBLIC_HOLIDAY_COLOR, kind: 'holiday' });
  if (doc.sources.schoolHolidays.enabled) rows.push({ name: words.schoolHolidays, color: SCHOOL_HOLIDAY_COLOR });
  rows.push({ name: words.weekend, color: '', kind: 'weekend' });
  if (doc.plan.adventures.items.some((a) => a.start !== undefined)) rows.push({ name: planText(doc.plan.adventures.label, 'adventures', lang), color: 'var(--color-accent)', kind: 'adventure' });
  return rows;
}

function legendBody(doc: CalendarDocument): HTMLElement {
  const rows = legendRows(doc);
  const body = el('div', 'block__body legend');
  for (const row of rows) {
    const item = el('div', 'legend__item');
    const swatch = el('span', row.kind ? `legend__swatch legend__swatch--${row.kind}` : 'legend__swatch');
    if (row.color !== '') swatch.style.setProperty('--swatch', row.color);
    item.append(swatch, el('span', 'legend__name', row.name));
    body.append(item);
  }
  return body;
}

function shortDate(date: IsoDate, lang: Lang): { day: number; month: string } {
  const [, m = 1, d = 1] = date.split('-').map(Number);
  return { day: d, month: monthName(m, lang, 'short') };
}

/** `12 Mar`, `3 – 9 Aug` or `28 Jul – 3 Aug` (short months in `lang`); empty for an undated adventure. */
export function adventureDates(a: Adventure, lang: Lang = 'en'): string {
  if (a.start === undefined) return '';
  const s = shortDate(a.start, lang);
  if (a.end === undefined || a.end === a.start) return `${s.day} ${s.month}`;
  const e = shortDate(a.end, lang);
  return s.month === e.month ? `${s.day} – ${e.day} ${e.month}` : `${s.day} ${s.month} – ${e.day} ${e.month}`;
}

/** Sizes (mm) the plan's row budget is estimated from; `heightMm` is the height of the whole blocks area. */
export interface BlockGeometry { heightMm: number; pitchMm: number; gapMm: number; titleMm: number }

/** Share of the stack the plan gets in the right position: flex-grow 2 against 1 for notes and to-do (the legend sizes to its rows). */
const GROW = { plan: 2, notes: 1, todo: 1 } as const;

/** Height (mm) of the plan, to-do or notes block body: bottom blocks share the full height; right blocks split what the titles and legend leave. */
function bodyMm(doc: CalendarDocument, g: BlockGeometry, kind: 'plan' | 'todo' | 'notes'): number {
  const { items, position } = doc.layout.blocks;
  if (position === 'bottom') return g.heightMm - g.titleMm;
  // The legend block is title + rows; the others split the rest by flex-grow, and each block's title is part of its share.
  const legendMm = items.includes('legend') ? g.titleMm + legendRows(doc).length * g.pitchMm : 0;
  const free = g.heightMm - (items.length - 1) * g.gapMm - legendMm;
  const grow = items.reduce((sum, k) => sum + (k === 'legend' ? 0 : GROW[k]), 0);
  return Math.max(0, (free * GROW[kind]) / grow - g.titleMm);
}

/** Whole rows of at least `minPitchMm` that fit `bodyMm`, with the pitch stretched so the last row ends on the body's bottom edge. */
export function linePitchMm(bodyMm: number, minPitchMm: number): { rows: number; pitchMm: number } {
  const rows = Math.max(1, Math.floor(bodyMm / minPitchMm + 1e-6));
  return { rows, pitchMm: bodyMm / rows };
}

function spreadLines(block: HTMLElement, doc: CalendarDocument, g: BlockGeometry, kind: 'plan' | 'todo' | 'notes'): void {
  const { pitchMm } = linePitchMm(bodyMm(doc, g, kind), g.pitchMm);
  block.style.setProperty('--block-pitch', `${Math.round(pitchMm * 1000) / 1000}mm`);
}

/** Pitches the plan block body can show (an estimate; the CSS clips whatever still does not fit). */
function planBudget(doc: CalendarDocument, g: BlockGeometry): number {
  return Math.floor(bodyMm(doc, g, 'plan') / g.pitchMm);
}

/** Whole to-do rows that fit the block body: a partial row would print as a half checkbox. */
function todoBudget(doc: CalendarDocument, g: BlockGeometry): number {
  return Math.max(0, Math.floor(bodyMm(doc, g, 'todo') / g.pitchMm + 1e-6));
}

function planBody(doc: CalendarDocument, today: IsoDate, geometry: BlockGeometry): HTMLElement {
  const { goal, adventures, habits } = doc.plan;
  const lang = doc.locale.lang;
  const words = WORDS[lang];
  // Bottom blocks are wide and short: goal + adventures | habits. Right blocks are narrow and tall: one column.
  const twoColumns = doc.layout.blocks.position === 'bottom' && habits.show && (goal.show || adventures.show);
  const body = el('div', twoColumns ? 'plan plan--columns' : 'plan');
  const section = (parent: HTMLElement, name: string, label: string): HTMLElement => {
    const node = el('div', `plan__section plan__section--${name}`);
    node.append(el('div', 'plan__label', label));
    parent.append(node);
    return node;
  };
  const first = twoColumns ? el('div', 'plan__column') : body;
  const second = twoColumns ? el('div', 'plan__column') : body;
  if (twoColumns) body.append(first, second);
  if (goal.show) section(first, 'goal', planText(goal.label, 'bigGoal', lang)).append(el('div', 'plan__goal', goal.text));
  if (adventures.show) {
    const node = section(first, 'adventures', planText(adventures.label, 'adventures', lang));
    const rows = planRows(doc.plan, planBudget(doc, geometry), twoColumns ? 2 : 1);
    // Typed adventures that do not fit: the last row says how many are left out.
    const more = rows >= 2 ? Math.max(0, adventures.items.length - rows) : 0;
    const slots = more > 0 ? rows - 1 : rows;
    for (let i = 0; i < slots; i++) {
      const item = adventures.items[i];
      const row = el('div', 'plan__slot');
      row.append(el('span', 'plan__slot-num', `${i + 1}.`), el('span', 'plan__slot-title', item?.title ?? ''));
      const dates = item ? adventureDates(item, lang) : '';
      if (dates !== '') row.append(el('span', 'plan__slot-date', dates));
      node.append(row);
    }
    if (more > 0) node.append(el('div', 'plan__more', words.more(adventures.items.length - slots)));
  }
  if (habits.show) {
    const node = section(second, 'habits', planText(habits.label, 'habits', lang));
    for (const q of QUARTERS) {
      const row = el('div', 'plan__habit');
      row.append(el('span', 'plan__habit-key', `${words.quarter}${q.slice(1)}`), el('span', 'plan__habit-text', habits.items[q]));
      if (doc.plan.tracking) {
        const n = daysInQuarter(doc.habitLog, q);
        row.append(el('span', 'plan__habit-count', words.daysThisQuarter(n)));
        if (today.startsWith(`${doc.year}-`) && quarterOf(today) === q) {
          const tick = el('button', 'plan__habit-tick', words.doneToday);
          tick.setAttribute('type', 'button');
          tick.dataset['action'] = 'habit-toggle';
          tick.dataset['quarter'] = q;
          tick.setAttribute('aria-pressed', String(doc.habitLog[q].includes(today)));
          row.append(tick);
        }
      }
      node.append(row);
    }
  }
  return body;
}

function todoBody(doc: CalendarDocument, today: IsoDate, lineCount: number): HTMLElement {
  const body = el('div', 'todo');
  const list = el('ul', 'todo__list');
  for (const todo of todayList(doc.todos, today)) {
    const item = el('li', `todo__item${todo.done ? ' todo__item--done' : ''}`);
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'todo__check';
    box.checked = todo.done;
    box.dataset['action'] = 'todo-toggle';
    box.dataset['id'] = todo.id;
    box.setAttribute('aria-label', todo.text);
    item.append(box);
    if (todo.date < today) {
      const d = shortDate(todo.date, doc.locale.lang);
      item.append(el('span', 'todo__date', `${d.day} ${d.month}`));
    }
    item.append(el('span', 'todo__text', todo.text));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'todo__delete';
    del.textContent = '\u00d7';
    del.dataset['action'] = 'todo-delete';
    del.dataset['id'] = todo.id;
    del.setAttribute('aria-label', 'Delete to-do');
    item.append(del);
    list.append(item);
  }
  const rows = el('div', 'todo__rows');
  for (let i = 0; i < lineCount; i++) {
    const row = el('div', 'todo__row');
    row.append(el('span', 'todo__box'));
    rows.append(row);
  }
  body.append(list, rows);
  return body;
}

/** The side blocks. For now bodies are ruled lines; notes text and the legend rows are filled in. */
export function renderBlocks(doc: CalendarDocument, lineCount: number, today: IsoDate, geometry: BlockGeometry): HTMLElement {
  const { items, position } = doc.layout.blocks;
  const root = el('div', `poster__blocks poster__blocks--${position}`);
  for (const kind of items) {
    const block = el('section', `block block--${kind}`);
    if (kind === 'legend') {
      block.append(el('h2', 'block__title', titleOf(kind, doc)), legendBody(doc));
      root.append(block);
      continue;
    }
    if (kind === 'todo') {
      spreadLines(block, doc, geometry, kind);
      const body = el('div', 'block__body');
      body.append(todoBody(doc, today, todoBudget(doc, geometry)));
      const heading = el('h2', 'block__title', titleOf(kind, doc));
      heading.tabIndex = -1; // focus lands here when the last to-do is deleted
      block.append(heading, body);
      root.append(block);
      continue;
    }
    // Spread the lines so the last one sits on the block's bottom edge (the legend keeps the plain pitch).
    spreadLines(block, doc, geometry, kind);
    const body = el('div', 'block__body');
    // Real elements, not a gradient: borders keep at least one device pixel at any zoom.
    const lines = el('div', 'block__lines');
    for (let i = 0; i < lineCount; i++) lines.append(el('div', 'block__line'));
    body.append(lines);
    if (kind === 'notes') body.append(el('div', 'block__text', doc.notes));
    if (kind === 'plan') body.append(planBody(doc, today, geometry));
    block.append(el('h2', 'block__title', titleOf(kind, doc)), body);
    root.append(block);
  }
  return root;
}
