import type { IsoDate } from '../core/dates';
import type { DayMark } from '../core/marks';
import type { Orientation } from '../core/paper';
import { buildWeekSegments, type WeekCell, type WeekGrid } from '../core/week-grid';
import type { CalendarDocument } from '../model/document';
import { applyMonthGround, markMonth } from './ground';
import { defaultLabels, type GridLabels } from './labels';
import { renderMarks } from './marks';

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The week segments for the document's period, split into `k` groups. */
export function weekGridModel(doc: CalendarDocument, k: number): WeekGrid[] {
  return buildWeekSegments(doc.year, doc.poster.period, k);
}

/** A month poster is a classic calendar (weekdays across) in both orientations. */
export function weekOrientation(doc: CalendarDocument): Orientation {
  return doc.poster.period.kind === 'month' ? 'portrait' : doc.poster.orientation;
}

/** Cell columns and rows once every segment is laid out: portrait puts them side by side, landscape stacks them. */
export function weekGridShape(segments: WeekGrid[], orientation: Orientation): { columns: number; rows: number } {
  const lines = Math.max(0, ...segments.map((s) => s.lines.length));
  const k = segments.length;
  return orientation === 'portrait' ? { columns: 7 * k, rows: lines } : { columns: lines, rows: 7 * k };
}

/** Landscape transposes the model, so its top/left edges become visual left/top. */
const TRANSPOSED = { top: 'left', right: 'bottom', bottom: 'right', left: 'top' } as const;

function renderCell(
  cell: WeekCell,
  orientation: Orientation,
  today: IsoDate,
  marks: Map<IsoDate, DayMark[]>,
  weekday: number,
  line: WeekCell[],
  lineIndex: number,
  monthColors: boolean,
  rail: boolean,
  labels: GridLabels,
): HTMLElement {
  const node = el('div', 'week-grid__cell');
  if (cell.isWeekend) node.classList.add('week-grid__cell--weekend');
  if (cell.date === null) {
    node.classList.add('week-grid__cell--outside');
    return node;
  }
  node.dataset['date'] = cell.date;
  if (monthColors) applyMonthGround(node, cell.month);
  if (cell.date === today) node.classList.add('week-grid__cell--today');
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    if (cell.edges[side]) node.classList.add(`week-grid__cell--edge-${orientation === 'portrait' ? side : TRANSPOSED[side]}`);
  }
  // Next to a blank day the cell draws its own top/left line; at the grid edge the label or rail already does. A month sheet
  // has no rail, so its first column draws the grid's left line itself.
  const open = { top: cell.outer.top && lineIndex > 0, left: cell.outer.left && (weekday > 0 || !rail) };
  for (const side of ['top', 'left'] as const) {
    if (open[side]) node.classList.add(`week-grid__cell--outer-${orientation === 'portrait' ? side : TRANSPOSED[side]}`);
  }
  node.append(el('span', 'week-grid__day', String(cell.day)));
  if (cell.isMonthStart) {
    node.append(el('span', 'week-grid__month', labels.monthTags[cell.month - 1] ?? ''));
  }
  const dayMarks = marks.get(cell.date);
  if (dayMarks && dayMarks.length > 0) {
    node.title = dayMarks.map((m) => m.label).join(', ');
    node.append(renderMarks(dayMarks, {
      lineStart: weekday === 0 || line[weekday - 1]?.date === null,
      lineEnd: weekday === 6 || line[weekday + 1]?.date === null,
      vertical: orientation === 'landscape',
    }));
  }
  return node;
}

/** The month most of a line's days belong to (the earlier one on a tie): its colour strip runs beside the line. */
function dominantMonth(line: WeekCell[]): number {
  const counts = new Map<number, number>();
  for (const c of line) if (c.date !== null) counts.set(c.month, (counts.get(c.month) ?? 0) + 1);
  let best = 0;
  for (const [month, n] of counts) if (n > (counts.get(best) ?? 0) || (n === (counts.get(best) ?? 0) && month < best)) best = month;
  return best;
}

/** `open`: the segment before has no day beside this rail (it is shorter, or its Sunday is outside the period), so the rail draws the shared line itself. */
function renderRail(grid: WeekGrid, line: number, monthColors: boolean, labels: GridLabels, open: boolean): HTMLElement {
  const rail = el('div', 'week-grid__rail');
  if (open) rail.classList.add('week-grid__rail--open');
  const label = grid.monthLabels.find((l) => l.line === line);
  if (label) rail.append(markMonth(el('span', 'week-grid__rail-label', labels.months[label.month - 1] ?? ''), label.month));
  if (monthColors) applyMonthGround(rail, dominantMonth(grid.lines[line] ?? []));
  return rail;
}

function renderWeekday(index: number, labels: GridLabels): HTMLElement {
  const label = el('div', 'week-grid__label', labels.weekdays[index] ?? '');
  label.title = labels.weekdayTitles[index] ?? '';
  if (index >= 5) label.classList.add('week-grid__label--weekend');
  return label;
}

function renderSegment(
  grid: WeekGrid,
  index: number,
  orientation: Orientation,
  marks: Map<IsoDate, DayMark[]>,
  today: IsoDate,
  monthColors: boolean,
  longest: number,
  rail: boolean,
  labels: GridLabels,
  previous: WeekGrid | undefined,
): HTMLElement {
  const segment = el('div', 'week-grid__segment');
  if (index > 0) segment.classList.add('week-grid__segment--next');
  // The segment before ends with its Sundays (last column in portrait, last row in landscape): they draw the line its rail shares.
  const open = (line: number): boolean => previous !== undefined && previous.lines[line]?.[6]?.date == null;
  const lineCount = grid.lines.length;
  // Every segment uses the longest one's line count, so all share the grid's width (landscape) or height (portrait).
  segment.style.setProperty('--grid-cols', String(orientation === 'portrait' ? 7 : longest));
  segment.style.setProperty('--grid-rows', String(orientation === 'portrait' ? longest : 7));
  // Landscape fills row by row, so a shorter segment pads each row with blanks to keep the rows aligned.
  const pad = (): void => {
    for (let i = lineCount; i < longest; i++) {
      const blank = el('div', 'week-grid__blank');
      blank.setAttribute('aria-hidden', 'true');
      segment.append(blank);
    }
  };
  if (rail) {
    const corner = el('div', 'week-grid__corner');
    corner.setAttribute('aria-hidden', 'true');
    segment.append(corner);
  }
  const cell = (line: number, day: number): HTMLElement | null => {
    const c = grid.lines[line]?.[day];
    return c ? renderCell(c, orientation, today, marks, day, grid.lines[line] ?? [], line, monthColors, rail, labels) : null;
  };

  if (orientation === 'portrait') {
    for (let d = 0; d < 7; d++) segment.append(renderWeekday(d, labels));
    grid.lines.forEach((_, line) => {
      if (rail) segment.append(renderRail(grid, line, monthColors, labels, open(line)));
      for (let d = 0; d < 7; d++) {
        const c = cell(line, d);
        if (c) segment.append(c);
      }
    });
  } else {
    if (rail) grid.lines.forEach((_, line) => segment.append(renderRail(grid, line, monthColors, labels, open(line))));
    pad();
    for (let d = 0; d < 7; d++) {
      segment.append(renderWeekday(d, labels));
      grid.lines.forEach((_, line) => {
        const c = cell(line, d);
        if (c) segment.append(c);
      });
      pad();
    }
  }
  return segment;
}

/**
 * Weeks as rows (portrait) or columns (landscape), 7 weekday tracks, month rail beside the weeks.
 * A single-month sheet drops the rail (its header names the month). Segments sit side by side (portrait) or stacked (landscape), each with its own weekday and month labels.
 */
export function renderWeekGrid(
  segments: WeekGrid[],
  orientation: Orientation,
  marks: Map<IsoDate, DayMark[]>,
  today: IsoDate,
  monthColors = false,
  singleMonth = false,
  labels: GridLabels = defaultLabels('en'),
): HTMLElement {
  const root = el('div', `week-grid week-grid--${orientation}`);
  if (singleMonth) root.classList.add('week-grid--month');
  const longest = Math.max(0, ...segments.map((g) => g.lines.length));
  segments.forEach((grid, i) =>
    root.append(renderSegment(grid, i, orientation, marks, today, monthColors, longest, !singleMonth, labels, segments[i - 1])));
  return root;
}
