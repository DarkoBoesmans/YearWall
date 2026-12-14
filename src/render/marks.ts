import type { DayMark, MarkSource } from '../core/marks';

/** Up to this many marks get their own stripe; more show 2 stripes and a `+N`. */
const MAX_STRIPES = 3;
const SOURCE_ORDER: MarkSource[] = ['adventure', 'event', 'public-holiday', 'school-holiday'];

function stripe(mark: DayMark): HTMLElement {
  const node = document.createElement('div');
  node.className = mark.source === 'adventure' ? 'day-fill__stripe day-fill__stripe--adventure' : 'day-fill__stripe';
  node.style.setProperty('--mark-color', mark.color);
  node.dataset['source'] = mark.source;
  return node;
}

function text(tag: string, className: string, value: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = value;
  return node;
}

/** The fill of one day cell: one colour stripe per mark (source order), a `+N` when there are too many, and the label line. */
export function renderMarks(marks: DayMark[]): HTMLElement {
  const root = document.createElement('div');
  root.className = 'day-fill';
  const ordered = [...marks].sort((a, b) => SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source));
  const labels = ordered.map((m) => m.label).join(', ');
  root.setAttribute('aria-label', labels);
  root.setAttribute('role', 'note');

  const overflow = ordered.length > MAX_STRIPES;
  const visible = overflow ? ordered.slice(0, MAX_STRIPES - 1) : ordered;
  for (const m of visible) root.append(stripe(m));
  if (overflow) root.append(text('div', 'day-fill__more', `+${ordered.length - visible.length}`));
  root.append(text('div', 'day-marks__label', labels));
  return root;
}
