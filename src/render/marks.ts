import type { DayMark, MarkSource } from '../core/marks';

/** Up to this many marks get their own stripe; more show 2 stripes and a `+N`. */
const MAX_STRIPES = 3;
const SOURCE_ORDER: MarkSource[] = ['adventure', 'event', 'ical', 'public-holiday', 'school-holiday'];

export interface LineEdges {
  /** First day of a line (week line, month row or column) or next to a blank day. */
  lineStart: boolean;
  lineEnd: boolean;
  /** The line runs top to bottom (landscape weeks, portrait month columns). */
  vertical?: boolean;
}

/** A range breaks at the end of a line and restarts on the next one. */
function wrapPosition(position: DayMark['position'], lineStart: boolean, lineEnd: boolean): DayMark['position'] {
  if (position === 'single') return 'single';
  const hasBefore = (position === 'middle' || position === 'end') && !lineStart;
  const hasAfter = (position === 'middle' || position === 'start') && !lineEnd;
  if (hasBefore && hasAfter) return 'middle';
  if (hasBefore) return 'end';
  if (hasAfter) return 'start';
  return 'single';
}

function stripe(mark: DayMark, position: DayMark['position']): HTMLElement {
  const node = document.createElement('div');
  node.className = 'day-fill__stripe';
  if (mark.source === 'adventure') node.classList.add('day-fill__stripe--adventure', `day-fill__stripe--${position}`);
  // A public holiday gets the style's holiday mark (components/_marks.css and the style files), never a plain tint.
  if (mark.source === 'public-holiday') node.classList.add('day-fill__stripe--holiday');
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

/**
 * The fill of one day cell: school holidays as a base wash, one colour stripe per other mark (source order),
 * a `+N` when there are too many, and the label line. A range is labelled on its first day and where it wraps.
 * A public holiday's name comes first and is always printed (two lines at most, even in compact cells).
 */
export function renderMarks(marks: DayMark[], edges?: LineEdges): HTMLElement {
  const root = document.createElement('div');
  root.className = edges?.vertical ? 'day-fill day-fill--vertical' : 'day-fill';
  const ordered = [...marks].sort((a, b) => SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source));
  root.setAttribute('aria-label', ordered.map((m) => m.label).join(', '));
  root.setAttribute('role', 'note');

  const positionOf = (m: DayMark): DayMark['position'] => (edges ? wrapPosition(m.position, edges.lineStart, edges.lineEnd) : m.position);
  const wash = ordered.find((m) => m.source === 'school-holiday');
  if (wash) {
    const node = text('div', 'day-fill__wash', '');
    node.style.setProperty('--mark-color', wash.color);
    root.append(node);
  }
  const bars = ordered.filter((m) => m.source !== 'school-holiday');
  const overflow = bars.length > MAX_STRIPES;
  const visible = overflow ? bars.slice(0, MAX_STRIPES - 1) : bars;
  for (const m of visible) root.append(stripe(m, positionOf(m)));
  if (overflow) root.append(text('div', 'day-fill__more', `+${bars.length - visible.length}`));
  const shown = ordered.filter((m) => positionOf(m) === 'start' || positionOf(m) === 'single');
  const holiday = shown.some((m) => m.source === 'public-holiday');
  const named = holiday ? [...shown.filter((m) => m.source === 'public-holiday'), ...shown.filter((m) => m.source !== 'public-holiday')] : shown;
  const label = text('div', 'day-marks__label', named.map((m) => m.label).join(', '));
  const holidayMark = ordered.find((m) => m.source === 'public-holiday');
  if (holidayMark) {
    // The whole day carries the holiday mark (its glyph sits on the cell, not on a stripe), in the holiday colour.
    root.classList.add('day-fill--holiday');
    root.style.setProperty('--holiday-color', holidayMark.color);
  }
  if (holiday) label.classList.add('day-marks__label--holiday');
  root.append(label);
  return root;
}
