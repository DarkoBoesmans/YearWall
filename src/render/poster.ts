import type { IsoDate } from '../core/dates';
import { buildYearGrid, type GridCell } from '../core/grid';
import { clampCells, fitCells, pageSize, type SizeMm } from '../core/paper';
import { titleSizeMm } from '../core/title';
import { buildMarks, type DayMark } from '../core/marks';
import type { CalendarDocument } from '../model/document';
import { renderMarks } from './marks';

const HEADER_MM = 60;
const LABEL_COLUMN_MM = 20;
const LABEL_ROW_MM = 8;

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderCell(cell: GridCell, today: IsoDate, marks: DayMark[] | undefined): HTMLElement {
  const node = el('div', 'year-grid__cell');
  if (cell.date === null) {
    node.classList.add('year-grid__cell--empty');
    return node;
  }
  node.dataset['date'] = cell.date;
  if (cell.isWeekend) node.classList.add('year-grid__cell--weekend');
  if (cell.date === today) node.classList.add('year-grid__cell--today');
  node.append(el('span', 'year-grid__day', String(cell.day)), el('span', 'year-grid__weekday', cell.weekdayInitial));
  if (marks && marks.length > 0) {
    node.title = marks.map((m) => m.label).join(', ');
    node.append(renderMarks(marks));
  }
  return node;
}

/** Largest cell size that keeps the grid on the page for this document. */
export function fittedCell(doc: CalendarDocument): SizeMm {
  const { paper, orientation, marginMm } = doc.poster;
  const grid = buildYearGrid(doc.year, orientation);
  return fitCells({
    page: pageSize(paper, orientation),
    marginMm,
    headerMm: HEADER_MM,
    columns: grid.columnLabels.length,
    rows: grid.rowLabels.length,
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
  const grid = buildYearGrid(doc.year, orientation);
  const columns = grid.columnLabels.length;
  const rows = grid.rowLabels.length;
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

  const yearGrid = el('div', 'year-grid');
  const corner = el('div', 'year-grid__corner');
  corner.setAttribute('aria-hidden', 'true');
  yearGrid.append(corner);
  for (const label of grid.columnLabels) yearGrid.append(el('div', 'year-grid__label year-grid__label--column', label));
  grid.rows.forEach((row, i) => {
    yearGrid.append(el('div', 'year-grid__label year-grid__label--row', grid.rowLabels[i] ?? ''));
    for (const c of row) yearGrid.append(renderCell(c, today, c.date === null ? undefined : marks.get(c.date)));
  });

  poster.append(header, yearGrid);
  return poster;
}
