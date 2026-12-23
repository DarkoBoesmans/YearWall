import { type IsoDate, weekdayIndex } from '../core/dates';
import { buildMonthGrid, type GridCell, type YearGrid } from '../core/grid';
import type { DayMark } from '../core/marks';
import { periodMonths } from '../core/period';
import type { CalendarDocument } from '../model/document';
import { applyMonthGround, markMonth } from './ground';
import { defaultLabels, type GridLabels } from './labels';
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
  monthColors: boolean,
  weekdays: string[],
): HTMLElement {
  const node = el('div', 'year-grid__cell');
  // A day the month does not have (30 Feb) keeps the month's ground, so the month stays one block.
  if (monthColors) applyMonthGround(node, cell.month);
  if (cell.date === null) {
    node.classList.add('year-grid__cell--empty');
    return node;
  }
  node.dataset['date'] = cell.date;
  if (open.top) node.classList.add('year-grid__cell--outer-top');
  if (open.left) node.classList.add('year-grid__cell--outer-left');
  if (cell.isWeekend) node.classList.add('year-grid__cell--weekend');
  // Sunday closes the week with a stronger line, so the weeks read along each month.
  if (weekdayIndex(cell.date) === 6) node.classList.add('year-grid__cell--week-end');
  if (cell.date === today) node.classList.add('year-grid__cell--today');
  // The header gives the date; the cell names its weekday.
  node.append(el('span', 'year-grid__weekday', weekdays[weekdayIndex(cell.date)] ?? ''));
  if (marks && marks.length > 0) {
    node.title = marks.map((m) => m.label).join(', ');
    node.append(renderMarks(marks, edges));
  }
  return node;
}

/** The month-rows model for the document's period and orientation. */
export function monthRowsGrid(doc: CalendarDocument): YearGrid {
  return buildMonthGrid(doc.year, periodMonths(doc.poster.period), doc.poster.orientation, doc.locale.lang);
}

/** A month name (row in landscape, column in portrait): always marked, so the month label scale applies; coloured when on. */
function monthLabel(label: HTMLElement, month: number | undefined, monthColors: boolean): HTMLElement {
  label.classList.add('year-grid__label--month');
  if (month !== undefined) markMonth(label, month);
  if (monthColors && month !== undefined) applyMonthGround(label, month);
  return label;
}

/** A date (1 ... 31: column in landscape, row in portrait): a plain, slightly heavier numeral, so the header reads as a scale. */
function dateLabel(label: HTMLElement): HTMLElement {
  label.classList.add('year-grid__label--date');
  return label;
}

export function renderMonthRows(
  grid: YearGrid,
  today: IsoDate,
  marks: Map<IsoDate, DayMark[]>,
  monthColors = false,
  labels: GridLabels = defaultLabels(),
): HTMLElement {
  const yearGrid = el('div', `year-grid year-grid--${grid.orientation}`);
  // The corner names the date axis, so 1 ... 31 never reads as days of the week.
  yearGrid.append(el('div', 'year-grid__corner', labels.date));
  const portrait = grid.orientation === 'portrait';
  const monthText = (month: number | undefined, fallback: string): string => (month === undefined ? fallback : (labels.months[month - 1] ?? fallback));
  grid.columnLabels.forEach((label, j) => {
    const month = grid.rows[0]?.[j]?.month;
    const node = el('div', 'year-grid__label year-grid__label--column', portrait ? monthText(month, label) : label);
    yearGrid.append(portrait ? monthLabel(node, month, monthColors) : dateLabel(node));
  });
  grid.rows.forEach((row, i) => {
    const rowLabel = el('div', 'year-grid__label year-grid__label--row', portrait ? (grid.rowLabels[i] ?? '') : monthText(row[0]?.month, grid.rowLabels[i] ?? ''));
    yearGrid.append(portrait ? dateLabel(rowLabel) : monthLabel(rowLabel, row[0]?.month, monthColors));
    row.forEach((c, j) => {
      // A neighbour that is not a real day (30 Feb) has no line, so this cell draws its own.
      const open = { top: grid.rows[i - 1]?.[j]?.date === null, left: row[j - 1]?.date === null };
      const edges = portrait
        ? { lineStart: i === 0, lineEnd: grid.rows[i + 1]?.[j]?.date == null, vertical: true }
        : { lineStart: j === 0, lineEnd: row[j + 1]?.date == null };
      yearGrid.append(renderCell(c, today, c.date === null ? undefined : marks.get(c.date), edges, open, monthColors, labels.weekdays));
    });
  });
  return yearGrid;
}
