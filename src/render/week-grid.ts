import type { IsoDate } from '../core/dates';
import { MONTH_SHORT } from '../core/grid';
import type { DayMark } from '../core/marks';
import type { Orientation } from '../core/paper';
import { periodRange } from '../core/period';
import { buildWeekGrid, type WeekCell, type WeekGrid } from '../core/week-grid';
import type { CalendarDocument } from '../model/document';
import { renderMarks } from './marks';

const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The week model for the document's period. */
export function weekGridModel(doc: CalendarDocument): WeekGrid {
  return buildWeekGrid(periodRange(doc.year, doc.poster.period));
}

/** A month poster is a classic calendar (weekdays across) in both orientations. */
export function weekOrientation(doc: CalendarDocument): Orientation {
  return doc.poster.period.kind === 'month' ? 'portrait' : doc.poster.orientation;
}

/** Cell columns and rows once weeks are laid out for this orientation. */
export function weekGridShape(grid: WeekGrid, orientation: Orientation): { columns: number; rows: number } {
  return orientation === 'portrait'
    ? { columns: 7, rows: grid.lines.length }
    : { columns: grid.lines.length, rows: 7 };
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
): HTMLElement {
  const node = el('div', 'week-grid__cell');
  if (cell.isWeekend) node.classList.add('week-grid__cell--weekend');
  if (cell.date === null) {
    node.classList.add('week-grid__cell--outside');
    return node;
  }
  node.dataset['date'] = cell.date;
  if (cell.date === today) node.classList.add('week-grid__cell--today');
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    if (cell.edges[side]) node.classList.add(`week-grid__cell--edge-${orientation === 'portrait' ? side : TRANSPOSED[side]}`);
  }
  node.append(el('span', 'week-grid__day', String(cell.day)));
  if (cell.isMonthStart) node.append(el('span', 'week-grid__month', MONTH_SHORT[cell.month - 1] ?? ''));
  const dayMarks = marks.get(cell.date);
  if (dayMarks && dayMarks.length > 0) {
    node.title = dayMarks.map((m) => m.label).join(', ');
    node.append(renderMarks(dayMarks, 2, {
      lineStart: weekday === 0 || line[weekday - 1]?.date === null,
      lineEnd: weekday === 6 || line[weekday + 1]?.date === null,
    }));
  }
  return node;
}

function renderRail(grid: WeekGrid, line: number): HTMLElement {
  const rail = el('div', 'week-grid__rail');
  const start = grid.monthStarts.find((s) => s.line === line);
  if (start) rail.append(el('span', 'week-grid__rail-label', MONTH_SHORT[start.month - 1] ?? ''));
  return rail;
}

function renderWeekday(index: number): HTMLElement {
  const label = el('div', 'week-grid__label', WEEKDAY_INITIALS[index] ?? '');
  label.title = WEEKDAY_NAMES[index] ?? '';
  if (index >= 5) label.classList.add('week-grid__label--weekend');
  return label;
}

/** Weeks as rows (portrait) or columns (landscape), 7 weekday tracks, month rail beside the weeks. */
export function renderWeekGrid(
  grid: WeekGrid,
  orientation: Orientation,
  marks: Map<IsoDate, DayMark[]>,
  today: IsoDate,
): HTMLElement {
  const root = el('div', `week-grid week-grid--${orientation}`);
  const corner = el('div', 'week-grid__corner');
  corner.setAttribute('aria-hidden', 'true');
  root.append(corner);
  const cell = (line: number, day: number): HTMLElement | null => {
    const c = grid.lines[line]?.[day];
    return c ? renderCell(c, orientation, today, marks, day, grid.lines[line] ?? []) : null;
  };

  if (orientation === 'portrait') {
    for (let d = 0; d < 7; d++) root.append(renderWeekday(d));
    grid.lines.forEach((_, line) => {
      root.append(renderRail(grid, line));
      for (let d = 0; d < 7; d++) {
        const c = cell(line, d);
        if (c) root.append(c);
      }
    });
  } else {
    grid.lines.forEach((_, line) => root.append(renderRail(grid, line)));
    for (let d = 0; d < 7; d++) {
      root.append(renderWeekday(d));
      grid.lines.forEach((_, line) => {
        const c = cell(line, d);
        if (c) root.append(c);
      });
    }
  }
  return root;
}
