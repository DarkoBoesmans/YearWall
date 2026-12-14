import type { IsoDate } from '../core/dates';
import { clampCells, cropMarkGapMm, fitCells, pageSize, paperScale, sheetSize, type SizeMm } from '../core/paper';
import { headerHeightMm, periodLabelWidthMm, titleLines, titleSizeMm } from '../core/title';
import { buildMarks, type DayMark } from '../core/marks';
import type { CalendarDocument } from '../model/document';
import { periodMonths, periodOptionLabel } from '../core/period';
import { blockArea, blockMetrics } from '../core/blocks';
import { dayScaleOf, themeVars, titleScaleOf } from '../themes/theme';
import { renderBlocks } from './blocks';
import { renderCropMarks } from './crop-marks';
import { monthRowsGrid, renderMonthRows } from './month-rows';
import { segmentCandidates, type WeekGrid } from '../core/week-grid';
import { renderWeekGrid, weekGridModel, weekGridShape, weekOrientation } from './week-grid';

const LABEL_COLUMN_MM = 20;
const LABEL_ROW_MM = 8;
/** Cells shorter than this (mm) get the compact mark layout. */
const COMPACT_CELL_MM = 8;

const tenth = (value: number): number => Math.round(value * 10) / 10;

/** Label rail and label row (mm) plus the given header height: A1 sizes scaled to the paper, with floors for A4. */
export function chromeMm(scale: number, headerMm: number): { headerMm: number; labelColumnMm: number; labelRowMm: number } {
  return {
    headerMm,
    labelColumnMm: tenth(Math.max(7, LABEL_COLUMN_MM * scale)),
    labelRowMm: tenth(Math.max(4, LABEL_ROW_MM * scale)),
  };
}

/** Title size (mm) and header height (mm) for a document, both from the title block. */
export function headerOf(doc: CalendarDocument): { titleMm: number; headerMm: number } {
  const { paper, orientation, marginMm, period } = doc.poster;
  const scale = paperScale(paper, orientation);
  const label = period.kind === 'year' ? '' : periodOptionLabel(period);
  const widthMm = pageSize(paper, orientation).widthMm - 2 * marginMm - periodLabelWidthMm(label, scale);
  const titleMm = titleSizeMm(doc.title.length, widthMm, scale, titleScaleOf(doc.theme));
  const lines = titleLines(doc.title.length, titleMm, widthMm);
  return { titleMm, headerMm: headerHeightMm(titleMm, lines, scale, doc.subtitle !== '') };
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

/** Cell aspect (width / height) the segment count aims for: a little wider than tall, so day numbers and marks have room. */
const TARGET_ASPECT = 1.2;

/** Space the side blocks take from the grid (mm), so cells are fitted to the real grid area. */
function reservedMm(doc: CalendarDocument): { reservedWidthMm: number; reservedHeightMm: number } {
  const { paper, orientation, marginMm } = doc.poster;
  const scale = paperScale(paper, orientation);
  const area = blockArea(doc.layout.blocks, pageSize(paper, orientation), marginMm, headerOf(doc).headerMm, scale);
  return { reservedWidthMm: area.widthMm, reservedHeightMm: area.heightMm };
}

/** Fitted cell for week segments: portrait repeats the label column per segment, landscape the label row. */
function fitWeekCell(doc: CalendarDocument, segments: WeekGrid[]): SizeMm {
  const { paper, orientation, marginMm } = doc.poster;
  const { columns, rows } = weekGridShape(segments, weekOrientation(doc));
  const chrome = chromeMm(paperScale(paper, orientation), headerOf(doc).headerMm);
  const portrait = weekOrientation(doc) === 'portrait';
  return fitCells({
    page: pageSize(paper, orientation),
    marginMm,
    columns,
    rows,
    gutterMm: doc.layout.gutterMm,
    ...chrome,
    ...reservedMm(doc),
    labelColumnMm: portrait ? chrome.labelColumnMm * segments.length : chrome.labelColumnMm,
    labelRowMm: portrait ? chrome.labelRowMm : chrome.labelRowMm * segments.length,
  });
}

/**
 * How many equal groups of months the week grid is split into: the divisor of the
 * month count (at most 6) whose fitted cell aspect is closest to 1.2. A month is never split.
 */
export function chooseSegments(doc: CalendarDocument): number {
  if (doc.poster.period.kind === 'month') return 1;
  let best = 1;
  let bestScore = Infinity;
  for (const k of segmentCandidates(periodMonths(doc.poster.period).length)) {
    const cell = fitWeekCell(doc, weekGridModel(doc, k));
    if (cell.widthMm <= 0 || cell.heightMm <= 0) continue;
    const score = Math.abs(Math.log(cell.widthMm / cell.heightMm / TARGET_ASPECT));
    if (score < bestScore - 1e-9) {
      best = k;
      bestScore = score;
    }
  }
  return best;
}

function weekSegments(doc: CalendarDocument): WeekGrid[] {
  return weekGridModel(doc, chooseSegments(doc));
}

function shapeOf(doc: CalendarDocument): { columns: number; rows: number } {
  if (usesWeeks(doc)) return weekGridShape(weekSegments(doc), weekOrientation(doc));
  const grid = monthRowsGrid(doc);
  return { columns: grid.columnLabels.length, rows: grid.rowLabels.length };
}

/** Largest cell size that keeps the grid on the page for this document. */
export function fittedCell(doc: CalendarDocument): SizeMm {
  if (usesWeeks(doc)) return fitWeekCell(doc, weekSegments(doc));
  const { paper, orientation, marginMm } = doc.poster;
  const { columns, rows } = shapeOf(doc);
  return fitCells({
    page: pageSize(paper, orientation),
    marginMm,
    columns,
    rows,
    gutterMm: doc.layout.gutterMm,
    ...chromeMm(paperScale(paper, orientation), headerOf(doc).headerMm),
    ...reservedMm(doc),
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
  const { titleMm, headerMm } = headerOf(doc);
  const chrome = chromeMm(scale, headerMm);
  const cell = clampCells(doc.layout.cell, fittedCell(doc));

  const { sheet, trimOffsetMm } = sheetSize(paper, orientation, doc.poster.bleed, doc.poster.cropMarks);

  const periodLabel = doc.poster.period.kind === 'year' ? '' : periodOptionLabel(doc.poster.period);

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
    '--title-size': `${titleMm}mm`,
    '--day-scale': String(dayScaleOf(doc.theme)),
    '--header-h': `${chrome.headerMm}mm`,
    '--label-col-w': `${chrome.labelColumnMm}mm`,
    '--label-row-h': `${chrome.labelRowMm}mm`,
    '--grid-cols': String(columns),
    '--grid-rows': String(rows),
  };
  Object.assign(vars, themeVars(doc.theme));
  for (const [name, value] of Object.entries(vars)) poster.style.setProperty(name, value);
  poster.dataset['theme'] = doc.theme.preset;

  const header = el('header', 'poster__header');
  const headline = el('div', 'poster__headline');
  headline.append(el('h1', 'poster__title', doc.title), el('p', 'poster__subtitle', doc.subtitle));
  header.append(headline);

  const grid = usesWeeks(doc)
    ? renderWeekGrid(weekSegments(doc), weekOrientation(doc), marks, today, doc.theme.monthColors)
    : renderMonthRows(monthRowsGrid(doc), doc.year, today, marks, doc.theme.monthColors);

  if (periodLabel !== '') {
    const period = el('p', 'poster__period', periodLabel);
    if (doc.theme.monthColors && doc.poster.period.kind === 'month') period.style.setProperty('--month-color', `var(--month-${doc.poster.period.index})`);
    header.append(period);
  }

  const trim = el('div', 'poster__trim');
  const body = el('div', `poster__body poster__body--${doc.layout.blocks.position}`);
  body.append(grid);
  if (doc.layout.blocks.items.length > 0) {
    const area = reservedMm(doc);
    body.style.setProperty('--blocks-w', `${area.reservedWidthMm}mm`);
    body.style.setProperty('--blocks-h', `${area.reservedHeightMm}mm`);
    const { pitchMm, gapMm: blockGapMm, titleMm } = blockMetrics(scale, doc.layout.blocks.lines);
    body.style.setProperty('--block-pitch', `${Math.round(pitchMm * 1000) / 1000}mm`);
    const availableMm = doc.layout.blocks.position === 'right' ? page.heightMm - 2 * marginMm - chrome.headerMm : area.reservedHeightMm;
    const heightMm = doc.layout.blocks.position === 'right' ? availableMm : area.reservedHeightMm - blockGapMm;
    body.append(renderBlocks(doc, Math.ceil(availableMm / pitchMm), today, { heightMm, pitchMm, gapMm: blockGapMm, titleMm }));
  }
  trim.append(header, body);
  if (doc.poster.bleed.enabled) poster.append(el('div', 'poster__bleed'));
  poster.append(trim);
  if (doc.poster.cropMarks) poster.append(renderCropMarks(page, trimOffsetMm, cropMarkGapMm(doc.poster.bleed)));
  return poster;
}
