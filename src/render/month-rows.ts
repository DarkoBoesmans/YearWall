import type { IsoDate } from '../core/dates';
import { buildMonthGrid, type GridCell, type YearGrid } from '../core/grid';
import type { DayMark } from '../core/marks';
import { periodMonths } from '../core/period';
import type { CalendarDocument } from '../model/document';
import { renderMarks, type LineEdges } from './marks';

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderCell(
  cell: GridCell,
  today: IsoDate,
  marks: DayMark[] | undefined,
  edges: LineEdges,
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
    node.append(renderMarks(marks, edges));
  }
  return node;
}

/** The month-rows model for the document's period and orientation. */
export function monthRowsGrid(doc: CalendarDocument): YearGrid {
  return buildMonthGrid(doc.year, periodMonths(doc.poster.period), doc.poster.orientation);
}

/** A month label (row in landscape, column in portrait) takes its month's colour; the strip beside it is drawn in CSS. */
function colourLabel(label: HTMLElement, month: number | undefined): HTMLElement {
  if (month !== undefined && month > 0) {
    label.classList.add('year-grid__label--month');
    label.style.setProperty('--month-color', `var(--month-${month})`);
  }
  return label;
}

export function renderMonthRows(
  grid: YearGrid,
  today: IsoDate,
  marks: Map<IsoDate, DayMark[]>,
  monthColors = false,
): HTMLElement {
  const yearGrid = el('div', 'year-grid');
  const corner = el('div', 'year-grid__corner');
  corner.setAttribute('aria-hidden', 'true');
  yearGrid.append(corner);
  const portrait = grid.orientation === 'portrait';
  grid.columnLabels.forEach((label, j) => {
    const node = el('div', 'year-grid__label year-grid__label--column', label);
    yearGrid.append(monthColors && portrait ? colourLabel(node, grid.rows[0]?.[j]?.month) : node);
  });
  grid.rows.forEach((row, i) => {
    const rowLabel = el('div', 'year-grid__label year-grid__label--row', grid.rowLabels[i] ?? '');
    yearGrid.append(monthColors && !portrait ? colourLabel(rowLabel, row[0]?.month) : rowLabel);
    row.forEach((c, j) => {
      // A neighbour that is not a real day (30 Feb) has no line, so this cell draws its own.
      const open = { top: grid.rows[i - 1]?.[j]?.date === null, left: row[j - 1]?.date === null };
      const edges = portrait
        ? { lineStart: i === 0, lineEnd: grid.rows[i + 1]?.[j]?.date == null, vertical: true }
        : { lineStart: j === 0, lineEnd: row[j + 1]?.date == null };
      yearGrid.append(renderCell(c, today, c.date === null ? undefined : marks.get(c.date), edges, open));
    });
  });
  return yearGrid;
}
