import type { BlockKind } from '../core/blocks';
import { PUBLIC_HOLIDAY_COLOR, SCHOOL_HOLIDAY_COLOR } from '../core/marks';
import type { IsoDate } from '../core/dates';
import { FALLBACK_CATEGORY, type CalendarDocument } from '../model/document';
import { MAX_SLOTS, type Adventure } from '../model/plan';
import { daysInQuarter, QUARTERS, quarterOf } from '../model/habits';
import { todayList } from '../model/todos';

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function titleOf(kind: BlockKind, doc: CalendarDocument): string {
  switch (kind) {
    case 'plan':
      return doc.plan.title;
    case 'todo':
      return 'To-do';
    case 'notes':
      return 'Notes';
    case 'legend':
      return 'Legend';
  }
}

interface LegendRow { name: string; color: string; shape: 'dot' | 'band' | 'diamond' }

/** Legend rows in fixed order: used categories, holiday sources, dated adventures. */
function legendRows(doc: CalendarDocument): LegendRow[] {
  const rows: LegendRow[] = [];
  const known = new Set(doc.categories.map((c) => c.id));
  for (const category of doc.categories) {
    const own = doc.events.filter((e) => (known.has(e.categoryId) ? e.categoryId : FALLBACK_CATEGORY) === category.id);
    if (own.length === 0) continue;
    rows.push({ name: category.name, color: category.color, shape: own.some((e) => e.kind === 'range') ? 'band' : 'dot' });
  }
  if (doc.sources.publicHolidays) rows.push({ name: 'Public holidays', color: PUBLIC_HOLIDAY_COLOR, shape: 'dot' });
  if (doc.sources.schoolHolidays.enabled) rows.push({ name: 'School holidays', color: SCHOOL_HOLIDAY_COLOR, shape: 'band' });
  if (doc.plan.adventures.items.some((a) => a.start !== undefined)) rows.push({ name: 'Adventures', color: 'var(--color-accent)', shape: 'diamond' });
  return rows;
}

function legendBody(doc: CalendarDocument): HTMLElement | undefined {
  const rows = legendRows(doc);
  if (rows.length === 0) return undefined;
  const body = el('div', 'block__body legend');
  for (const row of rows) {
    const item = el('div', 'legend__item');
    const swatch = el('span', `legend__swatch legend__swatch--${row.shape}`);
    swatch.style.setProperty('--swatch', row.color);
    item.append(swatch, el('span', 'legend__name', row.name));
    body.append(item);
  }
  return body;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(date: IsoDate): { day: number; month: string } {
  const [, m = 1, d = 1] = date.split('-').map(Number);
  return { day: d, month: MONTHS[m - 1] ?? '' };
}

/** `12 Mar`, `3 – 9 Aug` or `28 Jul – 3 Aug`; empty for an undated adventure. */
export function adventureDates(a: Adventure): string {
  if (a.start === undefined) return '';
  const s = shortDate(a.start);
  if (a.end === undefined || a.end === a.start) return `${s.day} ${s.month}`;
  const e = shortDate(a.end);
  return s.month === e.month ? `${s.day} – ${e.day} ${e.month}` : `${s.day} ${s.month} – ${e.day} ${e.month}`;
}

function planBody(doc: CalendarDocument, today: IsoDate): HTMLElement {
  const { goal, adventures, habits } = doc.plan;
  const body = el('div', 'plan');
  const section = (label: string): HTMLElement => {
    const node = el('div', 'plan__section');
    node.append(el('div', 'plan__label', label));
    body.append(node);
    return node;
  };
  if (goal.show) section(goal.label).append(el('div', 'plan__goal', goal.text));
  if (adventures.show) {
    const node = section(adventures.label);
    const rows = Math.min(MAX_SLOTS, Math.max(adventures.slots, adventures.items.length));
    for (let i = 0; i < rows; i++) {
      const item = adventures.items[i];
      const row = el('div', 'plan__slot');
      row.append(el('span', 'plan__slot-num', `${i + 1}.`), el('span', 'plan__slot-title', item?.title ?? ''));
      const dates = item ? adventureDates(item) : '';
      if (dates !== '') row.append(el('span', 'plan__slot-date', dates));
      node.append(row);
    }
  }
  if (habits.show) {
    const node = section(habits.label);
    for (const q of QUARTERS) {
      const row = el('div', 'plan__habit');
      row.append(el('span', 'plan__habit-key', q.toUpperCase()), el('span', 'plan__habit-text', habits.items[q]));
      if (doc.plan.tracking) {
        const n = daysInQuarter(doc.habitLog, q);
        row.append(el('span', 'plan__habit-count', `${n} ${n === 1 ? 'day' : 'days'} this quarter`));
        if (today.startsWith(`${doc.year}-`) && quarterOf(today) === q) {
          const tick = el('button', 'plan__habit-tick', 'Done today');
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
      const d = shortDate(todo.date);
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
export function renderBlocks(doc: CalendarDocument, lineCount: number, today: IsoDate): HTMLElement {
  const { items, position } = doc.layout.blocks;
  const root = el('div', `poster__blocks poster__blocks--${position}`);
  for (const kind of items) {
    const block = el('section', `block block--${kind}`);
    if (kind === 'legend') {
      const legend = legendBody(doc);
      block.append(el('h2', 'block__title', titleOf(kind, doc)));
      if (legend) block.append(legend);
      root.append(block);
      continue;
    }
    if (kind === 'todo') {
      const body = el('div', 'block__body');
      body.append(todoBody(doc, today, lineCount));
      block.append(el('h2', 'block__title', titleOf(kind, doc)), body);
      root.append(block);
      continue;
    }
    const body = el('div', 'block__body');
    // Real elements, not a gradient: borders keep at least one device pixel at any zoom.
    const lines = el('div', 'block__lines');
    for (let i = 0; i < lineCount; i++) lines.append(el('div', 'block__line'));
    body.append(lines);
    if (kind === 'notes') body.append(el('div', 'block__text', doc.notes));
    if (kind === 'plan') body.append(planBody(doc, today));
    block.append(el('h2', 'block__title', titleOf(kind, doc)), body);
    root.append(block);
  }
  return root;
}
