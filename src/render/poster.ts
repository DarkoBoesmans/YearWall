import type { IsoDate } from '../core/dates';
import { clampCells, cropMarkGapMm, fitCells, pageSize, paperScale, sheetSize, type SizeMm } from '../core/paper';
import { accentCapMm, headerHeightMm, monthPeriodWidthMm, periodLabelWidthMm, periodLineMm, titleLines, titleSizeMm } from '../core/title';
import { buildMarks, type DayMark } from '../core/marks';
import type { CalendarDocument } from '../model/document';
import { periodMonths, periodTitle } from '../core/period';
import { blockArea, blockMetrics } from '../core/blocks';
import { dayScaleOf, themeVars, titleScaleOf } from '../themes/theme';
import { monthLabelScaleOf, styleData, styleGutterOf, styleVars, titleBoostOf, titleCharEm } from '../themes/styles';
import { renderBlocks } from './blocks';
import { renderCropMarks } from './crop-marks';
import { monthsGridLabels, railNeedMm, readFloorOf, weekGridLabels } from './labels';
import { applyMonthSheet, sheetMonth } from './ground';
import { monthRowsGrid, renderMonthRows } from './month-rows';
import { segmentCandidates, type WeekGrid } from '../core/week-grid';
import { renderWeekGrid, weekGridModel, weekGridShape, weekOrientation } from './week-grid';

const LABEL_COLUMN_MM = 20;
const LABEL_ROW_MM = 8;
/** Label row height over its type's floor size. */
const LABEL_ROW_LEADING = 1.3;
/** Cells shorter than this (mm) get the compact mark layout. */
const COMPACT_CELL_MM = 8;

/** Weekday header size on a month sheet, relative to the other week grids; keep in step with `.week-grid--month` in components/_week-grid.css. */
const MONTH_WEEKDAY_SCALE = 1.5;

const tenth = (value: number): number => Math.round(value * 10) / 10;

/** The label track that carries the month names: they grow the column (rail) or the row, the other stays as small as its initials need. */
export type MonthAxis = 'column' | 'row' | 'both';

/**
 * Label rail and label row (mm) plus the given header height: A1 sizes scaled to the paper, with floors for A4.
 * `monthLabelScale` is the style's month name size; the track that holds the names (`axis`) grows with it so big names fit without clipping.
 */
export function chromeMm(
  scale: number,
  headerMm: number,
  monthLabelScale = 1,
  axis: MonthAxis = 'both',
  readFloorMm = 2.2,
): { headerMm: number; labelColumnMm: number; labelRowMm: number } {
  const column = axis === 'row' ? 1 : monthLabelScale;
  const row = axis === 'column' ? 1 : monthLabelScale;
  return {
    headerMm,
    labelColumnMm: tenth(Math.max(7, LABEL_COLUMN_MM * scale) * column),
    // The row holds a line of reading type: never shorter than 1.3x its floor (A2/A1: 4 mm capitals).
    labelRowMm: tenth(Math.max(4, LABEL_ROW_MM * scale, LABEL_ROW_LEADING * readFloorMm) * row),
  };
}

/** Where the month names sit: the rail (column) in landscape month rows and portrait weeks, the label row otherwise. */
function monthAxisOf(doc: CalendarDocument): MonthAxis {
  const portrait = usesWeeks(doc) ? weekOrientation(doc) === 'portrait' : doc.poster.orientation === 'landscape';
  return portrait ? 'column' : 'row';
}

function chromeOf(doc: CalendarDocument, headerMm: number) {
  const { paper, orientation } = doc.poster;
  const scale = paperScale(paper, orientation);
  const chrome = chromeMm(scale, headerMm, monthLabelScaleOf(doc.theme.title.style), monthAxisOf(doc), readFloorOf(doc, scale));
  // A month sheet has no month rail (its header names the month) and a larger weekday row.
  if (doc.poster.period.kind !== 'month') {
    // Long month (or landscape-weeks weekday) names widen the rail so they fit; short names keep the rail as it was.
    const need = railNeedMm(doc, scale, usesWeeks(doc), weekOrientation(doc) === 'portrait');
    return { ...chrome, labelColumnMm: Math.max(chrome.labelColumnMm, need) };
  }
  return { ...chrome, labelColumnMm: 0, labelRowMm: tenth(chrome.labelRowMm * MONTH_WEEKDAY_SCALE) };
}

/**
 * Title size (mm), the width it is fitted to (mm) and the header height (mm) for a document, all from the title block.
 * Left: the period label or month numeral sits beside the title and keeps its own width. Centred: the title takes the
 * full width and the period moves to its own line under the subtitle. `boosted` false sizes the title on the standard
 * steps, without the style's boost (the block area is shared out from that header).
 */
export function headerOf(doc: CalendarDocument, boosted = true): { titleMm: number; titleWidthMm: number; headerMm: number } {
  const { paper, orientation, marginMm, period } = doc.poster;
  const scale = paperScale(paper, orientation);
  const titleScale = titleScaleOf(doc.theme);
  const { style } = doc.theme.title;
  const boost = boosted ? titleBoostOf(style) : 1;
  const charEm = titleCharEm(style, doc.title);
  const centred = doc.theme.title.align === 'center';
  const label = periodTitle(period, doc.locale);
  const labelEm = titleCharEm(style, label);
  const reserved =
    centred || period.kind === 'year' ? 0 : period.kind === 'month' ? monthPeriodWidthMm(label, scale, titleScale * boost, labelEm) : periodLabelWidthMm(label, scale, labelEm);
  const titleWidthMm = pageSize(paper, orientation).widthMm - 2 * marginMm - reserved;
  const titleMm = titleSizeMm(doc.title.length, titleWidthMm, scale, titleScale, charEm, boost, accentCapMm(doc.title, marginMm));
  const lines = titleLines(doc.title.length, titleMm, titleWidthMm, charEm);
  const periodMm = centred ? periodLineMm(period.kind, titleMm, scale) : 0;
  return { titleMm, titleWidthMm, headerMm: headerHeightMm(titleMm, lines, scale, doc.subtitle !== '', periodMm) };
}

/** Space between cells (mm): the layout's gutter, or the style's own (a tile wall) when that is wider. */
export function gutterOf(doc: CalendarDocument): number {
  const { paper, orientation } = doc.poster;
  const styleGutter = styleGutterOf(doc.theme.title.style) * paperScale(paper, orientation);
  return tenth(Math.max(doc.layout.gutterMm, styleGutter));
}

/** The free width beside a title (title sizes and share of the title width) that counts as room for a style's extras. */
const TITLE_ROOM_TITLES = 3.6;
const TITLE_ROOM_SHARE = 0.4;

/** Width (mm) left beside a one-line title in the header, by the same estimate the title fit uses; 0 for two lines. */
function titleRoomMm(doc: CalendarDocument, titleMm: number): number {
  const { titleWidthMm } = headerOf(doc);
  const charEm = titleCharEm(doc.theme.title.style, doc.title);
  if (titleLines(doc.title.length, titleMm, titleWidthMm, charEm) > 1) return 0;
  return titleWidthMm - doc.title.length * titleMm * charEm;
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
  // Blocks keep the share they had under a standard title: a style's giant title takes its room from the grid, never
  // from the writing space in the blocks.
  const area = blockArea(doc.layout.blocks, pageSize(paper, orientation), marginMm, headerOf(doc, false).headerMm, scale, readFloorOf(doc, scale));
  return { reservedWidthMm: area.widthMm, reservedHeightMm: area.heightMm };
}

/** Fitted cell for week segments: portrait repeats the label column per segment, landscape the label row. */
function fitWeekCell(doc: CalendarDocument, segments: WeekGrid[]): SizeMm {
  const { paper, orientation, marginMm } = doc.poster;
  const { columns, rows } = weekGridShape(segments, weekOrientation(doc));
  const chrome = chromeOf(doc, headerOf(doc).headerMm);
  const portrait = weekOrientation(doc) === 'portrait';
  return fitCells({
    page: pageSize(paper, orientation),
    marginMm,
    columns,
    rows,
    gutterMm: gutterOf(doc),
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
    gutterMm: gutterOf(doc),
    ...chromeOf(doc, headerOf(doc).headerMm),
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
  const chrome = chromeOf(doc, headerMm);
  const cell = clampCells(doc.layout.cell, fittedCell(doc));

  const { sheet, trimOffsetMm } = sheetSize(paper, orientation, doc.poster.bleed, doc.poster.cropMarks);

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
    '--gutter': `${gutterOf(doc)}mm`,
    '--paper-scale': String(Math.round(scale * 1000) / 1000),
    '--read-floor': `${readFloorOf(doc, scale)}mm`,
    '--title-size': `${titleMm}mm`,
    '--day-scale': String(dayScaleOf(doc.theme)),
    '--header-h': `${chrome.headerMm}mm`,
    '--label-col-w': `${chrome.labelColumnMm}mm`,
    '--label-row-h': `${chrome.labelRowMm}mm`,
    '--grid-cols': String(columns),
    '--grid-rows': String(rows),
  };
  Object.assign(vars, themeVars(doc.theme), styleVars(doc.theme.title.style));
  for (const [name, value] of Object.entries(vars)) poster.style.setProperty(name, value);
  poster.lang = doc.locale.lang;
  poster.dataset['theme'] = doc.theme.preset;
  // The sheet style (themes/styles.ts): data-style, data-head and data-block-head for components/_sheet-style.css.
  Object.assign(poster.dataset, styleData(doc.theme.title.style));
  if (doc.theme.title.align === 'center') poster.classList.add('poster--title-center');
  else if (titleRoomMm(doc, titleMm) >= Math.max(TITLE_ROOM_TITLES * titleMm, TITLE_ROOM_SHARE * headerOf(doc).titleWidthMm)) {
    // A short title leaves the right of the header free: a sheet style may set something there (Swiss its subtitle,
    // Pop its shapes) without ever crowding a long title.
    poster.classList.add('poster--title-room');
  }
  // Colour per month on a month sheet: the sheet itself is the month colour, so the cells don't repeat it.
  const month = sheetMonth(doc);
  if (month !== undefined) applyMonthSheet(poster, month);

  const header = el('header', 'poster__header');
  const headline = el('div', 'poster__headline');
  headline.append(el('h1', 'poster__title', doc.title), el('p', 'poster__subtitle', doc.subtitle));
  header.append(headline);

  const monthSheet = doc.poster.period.kind === 'month';
  const grid = usesWeeks(doc)
    ? renderWeekGrid(weekSegments(doc), weekOrientation(doc), marks, today, doc.theme.monthColors && month === undefined, monthSheet,
      weekGridLabels(doc, cell, chrome, scale, weekOrientation(doc) === 'portrait', monthSheet))
    : renderMonthRows(monthRowsGrid(doc), today, marks, doc.theme.monthColors, monthsGridLabels(doc, cell, chrome.labelColumnMm, scale));

  const { period } = doc.poster;
  if (period.kind === 'month') {
    poster.style.setProperty('--period-month', `var(--month-${period.index})`);
    const block = el('p', 'poster__period poster__period--month');
    block.append(el('span', 'poster__period-number', String(period.index).padStart(2, '0')), el('span', 'poster__period-name', periodTitle(period, doc.locale)));
    header.append(block);
  } else if (period.kind !== 'year') {
    header.append(el('p', 'poster__period', periodTitle(period, doc.locale)));
  }

  const trim = el('div', 'poster__trim');
  const body = el('div', `poster__body poster__body--${doc.layout.blocks.position}`);
  body.append(grid);
  if (doc.layout.blocks.items.length > 0) {
    const area = reservedMm(doc);
    body.style.setProperty('--blocks-w', `${area.reservedWidthMm}mm`);
    body.style.setProperty('--blocks-h', `${area.reservedHeightMm}mm`);
    const { pitchMm, gapMm: blockGapMm, titleMm } = blockMetrics(scale, doc.layout.blocks.lines, readFloorOf(doc, scale));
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
