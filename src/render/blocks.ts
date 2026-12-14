import type { BlockKind } from '../core/blocks';
import { PUBLIC_HOLIDAY_COLOR, SCHOOL_HOLIDAY_COLOR } from '../core/marks';
import type { IsoDate } from '../core/dates';
import { FALLBACK_CATEGORY, type CalendarDocument } from '../model/document';
import { MAX_SLOTS, type Adventure } from '../model/plan';
import { QUARTERS } from '../model/habits';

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

function planBody(doc: CalendarDocument): HTMLElement {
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
      node.append(row);
    }
  }
  return body;
}

/** The side blocks. For now bodies are ruled lines; notes text and the legend rows are filled in. */
export function renderBlocks(doc: CalendarDocument, lineCount: number): HTMLElement {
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
    const body = el('div', 'block__body');
    // Real elements, not a gradient: borders keep at least one device pixel at any zoom.
    const lines = el('div', 'block__lines');
    for (let i = 0; i < lineCount; i++) lines.append(el('div', 'block__line'));
    body.append(lines);
    if (kind === 'notes') body.append(el('div', 'block__text', doc.notes));
    if (kind === 'plan') body.append(planBody(doc));
    block.append(el('h2', 'block__title', titleOf(kind, doc)), body);
    root.append(block);
  }
  return root;
}
