import type { IsoDate } from '../core/dates';
import { clampCells, cropMarkGapMm, fitCells, pageSize, paperScale, sheetSize, type SizeMm } from '../core/paper';
import { periodLabelWidthMm, titleSizeMm } from '../core/title';
import { buildMarks, type DayMark } from '../core/marks';
import type { CalendarDocument } from '../model/document';
import { periodOptionLabel } from '../core/period';
import { renderCropMarks } from './crop-marks';
import { monthRowsGrid, renderMonthRows } from './month-rows';
import { renderWeekGrid, weekGridModel, weekGridShape, weekOrientation } from './week-grid';

const HEADER_MM = 60;
const LABEL_COLUMN_MM = 20;
const LABEL_ROW_MM = 8;
/** Cells shorter than this (mm) get the compact mark layout. */
const COMPACT_CELL_MM = 8;

const tenth = (value: number): number => Math.round(value * 10) / 10;

/** Header, label rail and label row (mm): A1 sizes scaled to the paper, with floors for A4. */
export function chromeMm(scale: number): { headerMm: number; labelColumnMm: number; labelRowMm: number } {
  return {
    headerMm: tenth(Math.max(22, HEADER_MM * scale)),
    labelColumnMm: tenth(Math.max(7, LABEL_COLUMN_MM * scale)),
    labelRowMm: tenth(Math.max(4, LABEL_ROW_MM * scale)),
  };
}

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
    columns,
    rows,
    gutterMm: doc.layout.gutterMm,
    ...chromeMm(paperScale(paper, orientation)),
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
  const scale = paperScale(paper, orientation);
  const chrome = chromeMm(scale);
  const cell = clampCells(doc.layout.cell, fittedCell(doc));

  const { sheet, trimOffsetMm } = sheetSize(paper, orientation, doc.poster.bleed, doc.poster.cropMarks);

  const periodLabel = doc.poster.period.kind === 'year' ? '' : periodOptionLabel(doc.poster.period);
  const titleWidthMm = page.widthMm - 2 * marginMm - periodLabelWidthMm(periodLabel, scale);

  const poster = el('div', cell.heightMm < COMPACT_CELL_MM ? 'poster poster--compact' : 'poster');
  const vars: Record<string, string> = {
    '--page-w': `${page.widthMm}mm`,
    '--page-h': `${page.heightMm}mm`,
    '--sheet-w': `${sheet.widthMm}mm`,
    '--sheet-h': `${sheet.heightMm}mm`,
    '--bleed': `${doc.poster.bleed.enabled ? doc.poster.bleed.mm : 0}mm`,
    '--trim-offset': `${trimOffsetMm}mm`,
    '--cell-w': `${cell.widthMm}mm`,
    '--cell-h': `${cell.heightMm}mm`,
    '--margin': `${marginMm}mm`,
    '--gutter': `${doc.layout.gutterMm}mm`,
    '--paper-scale': String(Math.round(scale * 1000) / 1000),
    '--title-size': `${titleSizeMm(doc.title.length, titleWidthMm, scale)}mm`,
    '--header-h': `${chrome.headerMm}mm`,
    '--label-col-w': `${chrome.labelColumnMm}mm`,
    '--label-row-h': `${chrome.labelRowMm}mm`,
    '--grid-cols': String(columns),
    '--grid-rows': String(rows),
  };
  for (const [name, value] of Object.entries(vars)) poster.style.setProperty(name, value);
  poster.dataset['theme'] = doc.theme.preset;

  const header = el('header', 'poster__header');
  const headline = el('div', 'poster__headline');
  headline.append(el('h1', 'poster__title', doc.title), el('p', 'poster__subtitle', doc.subtitle));
  header.append(headline);

  const body = usesWeeks(doc)
    ? renderWeekGrid(weekGridModel(doc), weekOrientation(doc), marks, today)
    : renderMonthRows(monthRowsGrid(doc), doc.year, today, marks);

  if (periodLabel !== '') header.append(el('p', 'poster__period', periodLabel));

  const trim = el('div', 'poster__trim');
  trim.append(header, body);
  if (doc.poster.bleed.enabled) poster.append(el('div', 'poster__bleed'));
  poster.append(trim);
  if (doc.poster.cropMarks) poster.append(renderCropMarks(page, trimOffsetMm, cropMarkGapMm(doc.poster.bleed)));
  return poster;
}
