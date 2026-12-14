import { daysInMonth, type IsoDate } from '../core/dates';
import { buildMonthGrid, type GridCell, type YearGrid } from '../core/grid';
import type { DayMark } from '../core/marks';
import { periodMonths } from '../core/period';
import type { CalendarDocument } from '../model/document';
import { renderMarks } from './marks';

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderCell(
  cell: GridCell,
  year: number,
  today: IsoDate,
  marks: DayMark[] | undefined,
  open: { top: boolean; left: boolean },
): HTMLElement {
  const node = el('div', 'year-grid__cell');
  if (cell.date === null) {
    node.classList.add('year-grid__cell--empty');
    return node;
  }
  node.dataset['date'] = cell.date;
  if (open.top) node.classList.add('year-grid__cell--outer-top');
  if (open.left) node.classList.add('year-grid__cell--outer-left');
  if (cell.isWeekend) node.classList.add('year-grid__cell--weekend');
  if (cell.date === today) node.classList.add('year-grid__cell--today');
  node.append(el('span', 'year-grid__day', String(cell.day)), el('span', 'year-grid__weekday', cell.weekdayInitial));
  if (marks && marks.length > 0) {
    node.title = marks.map((m) => m.label).join(', ');
    node.append(renderMarks(marks, 2, { lineStart: cell.day === 1, lineEnd: cell.day === daysInMonth(year, cell.month) }));
  }
  return node;
}

/** The month-rows model for the document's period and orientation. */
export function monthRowsGrid(doc: CalendarDocument): YearGrid {
  return buildMonthGrid(doc.year, periodMonths(doc.poster.period), doc.poster.orientation);
}

export function renderMonthRows(grid: YearGrid, year: number, today: IsoDate, marks: Map<IsoDate, DayMark[]>): HTMLElement {
  const yearGrid = el('div', 'year-grid');
  const corner = el('div', 'year-grid__corner');
  corner.setAttribute('aria-hidden', 'true');
  yearGrid.append(corner);
  for (const label of grid.columnLabels) yearGrid.append(el('div', 'year-grid__label year-grid__label--column', label));
  grid.rows.forEach((row, i) => {
    yearGrid.append(el('div', 'year-grid__label year-grid__label--row', grid.rowLabels[i] ?? ''));
    row.forEach((c, j) => {
      // A neighbour that is not a real day (30 Feb) has no line, so this cell draws its own.
      const open = { top: grid.rows[i - 1]?.[j]?.date === null, left: row[j - 1]?.date === null };
      yearGrid.append(renderCell(c, year, today, c.date === null ? undefined : marks.get(c.date), open));
    });
  });
  return yearGrid;
}
