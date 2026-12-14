import type { IsoDate } from '../core/dates';
import { clampCells, fitCells, pageSize, type SizeMm } from '../core/paper';
import { titleSizeMm } from '../core/title';
import { buildMarks, type DayMark } from '../core/marks';
import type { CalendarDocument } from '../model/document';
import { MONTH_NAMES } from '../core/period';
import { monthRowsGrid, renderMonthRows } from './month-rows';
import { renderWeekGrid, weekGridModel, weekGridShape, weekOrientation } from './week-grid';

const HEADER_MM = 60;
const LABEL_COLUMN_MM = 20;
const LABEL_ROW_MM = 8;

function usesWeeks(doc: CalendarDocument): boolean {
  return doc.layout.grid === 'weeks' || doc.poster.period.kind === 'month';
}

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function shapeOf(doc: CalendarDocument): { columns: number; rows: number } {
  if (usesWeeks(doc)) return weekGridShape(weekGridModel(doc), weekOrientation(doc));
  const grid = monthRowsGrid(doc);
  return { columns: grid.columnLabels.length, rows: grid.rowLabels.length };
}

/** Largest cell size that keeps the grid on the page for this document. */
export function fittedCell(doc: CalendarDocument): SizeMm {
  const { paper, orientation, marginMm } = doc.poster;
  const { columns, rows } = shapeOf(doc);
  return fitCells({
    page: pageSize(paper, orientation),
    marginMm,
    headerMm: HEADER_MM,
    columns,
    rows,
    gutterMm: doc.layout.gutterMm,
    labelColumnMm: LABEL_COLUMN_MM,
    labelRowMm: LABEL_ROW_MM,
  });
}

export function renderPoster(
  doc: CalendarDocument,
  today: IsoDate,
  marks: Map<IsoDate, DayMark[]> = buildMarks(doc),
): HTMLElement {
  const { paper, orientation, marginMm } = doc.poster;
  const page = pageSize(paper, orientation);
  const { columns, rows } = shapeOf(doc);
  const cell = clampCells(doc.layout.cell, fittedCell(doc));

  const poster = el('div', 'poster');
  const vars: Record<string, string> = {
    '--page-w': `${page.widthMm}mm`,
    '--page-h': `${page.heightMm}mm`,
    '--cell-w': `${cell.widthMm}mm`,
    '--cell-h': `${cell.heightMm}mm`,
    '--margin': `${marginMm}mm`,
    '--gutter': `${doc.layout.gutterMm}mm`,
    '--title-size': `${titleSizeMm(doc.title.length, page.widthMm - 2 * marginMm)}mm`,
    '--header-h': `${HEADER_MM}mm`,
    '--label-col-w': `${LABEL_COLUMN_MM}mm`,
    '--label-row-h': `${LABEL_ROW_MM}mm`,
    '--grid-cols': String(columns),
    '--grid-rows': String(rows),
  };
  for (const [name, value] of Object.entries(vars)) poster.style.setProperty(name, value);
  poster.dataset['theme'] = doc.theme.preset;

  const header = el('header', 'poster__header');
  header.append(el('h1', 'poster__title', doc.title), el('p', 'poster__subtitle', doc.subtitle));

  const body = usesWeeks(doc)
    ? renderWeekGrid(weekGridModel(doc), weekOrientation(doc), marks, today)
    : renderMonthRows(monthRowsGrid(doc), doc.year, today, marks);

  if (doc.poster.period.kind === 'month') {
    header.append(el('p', 'poster__period', MONTH_NAMES[doc.poster.period.index - 1] ?? ''));
  }

  poster.append(header, body);
  return poster;
}
