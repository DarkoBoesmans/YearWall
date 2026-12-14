export type Paper = 'A4' | 'A3' | 'A2' | 'A1';
export type Orientation = 'landscape' | 'portrait';

export interface SizeMm {
  widthMm: number;
  heightMm: number;
}

export interface FitInput {
  page: SizeMm;
  marginMm: number;
  headerMm: number;
  columns: number;
  rows: number;
  gutterMm: number;
  labelColumnMm: number;
  labelRowMm: number;
  /** Space kept free for the side blocks (gap included). */
  reservedWidthMm?: number;
  reservedHeightMm?: number;
}

const PORTRAIT_MM: Record<Paper, SizeMm> = {
  A4: { widthMm: 210, heightMm: 297 },
  A3: { widthMm: 297, heightMm: 420 },
  A2: { widthMm: 420, heightMm: 594 },
  A1: { widthMm: 594, heightMm: 841 },
};

export function pageSize(paper: Paper, orientation: Orientation): SizeMm {
  const { widthMm, heightMm } = PORTRAIT_MM[paper];
  return orientation === 'portrait'
    ? { widthMm, heightMm }
    : { widthMm: heightMm, heightMm: widthMm };
}

const CROP_MARK_LENGTH_MM = 5;
const CROP_MARK_MIN_GAP_MM = 2;

type Bleed = { enabled: boolean; mm: number };

/** Distance from the trim corner to where a crop mark starts: at least 2 mm, and never inside the bleed. */
export function cropMarkGapMm(bleed: Bleed): number {
  return bleed.enabled ? Math.max(CROP_MARK_MIN_GAP_MM, bleed.mm) : CROP_MARK_MIN_GAP_MM;
}

/** The printed sheet: the page plus bleed and/or room for crop marks on every side. */
export function sheetSize(
  paper: Paper,
  orientation: Orientation,
  bleed: Bleed,
  cropMarks: boolean,
): { sheet: SizeMm; trimOffsetMm: number } {
  const page = pageSize(paper, orientation);
  let trimOffsetMm = bleed.enabled ? bleed.mm : 0;
  if (cropMarks) trimOffsetMm = Math.max(trimOffsetMm, cropMarkGapMm(bleed) + CROP_MARK_LENGTH_MM);
  return {
    sheet: { widthMm: page.widthMm + 2 * trimOffsetMm, heightMm: page.heightMm + 2 * trimOffsetMm },
    trimOffsetMm,
  };
}

/** Poster design is in mm at A1; other papers scale with the short side (A1 = 1). */
export function paperScale(paper: Paper, orientation: Orientation): number {
  const { widthMm, heightMm } = pageSize(paper, orientation);
  return Math.min(widthMm, heightMm) / PORTRAIT_MM.A1.widthMm;
}

/** Round down to 0.01 mm (31 cells add at most 0.3 mm of slack), tolerating float error so exact values stay exact. */
function floorHundredth(value: number): number {
  return Math.floor(value * 100 + 1e-7) / 100;
}

export function fitCells(input: FitInput): SizeMm {
  const { page, marginMm, headerMm, columns, rows, gutterMm, labelColumnMm, labelRowMm, reservedWidthMm = 0, reservedHeightMm = 0 } = input;
  const gridWidth = page.widthMm - 2 * marginMm - labelColumnMm - reservedWidthMm - (columns - 1) * gutterMm;
  const gridHeight = page.heightMm - 2 * marginMm - headerMm - labelRowMm - reservedHeightMm - (rows - 1) * gutterMm;
  return {
    widthMm: floorHundredth(gridWidth / columns),
    heightMm: floorHundredth(gridHeight / rows),
  };
}

export function clampCells(requested: Partial<SizeMm>, fitted: SizeMm): SizeMm {
  return {
    widthMm: Math.min(requested.widthMm ?? fitted.widthMm, fitted.widthMm),
    heightMm: Math.min(requested.heightMm ?? fitted.heightMm, fitted.heightMm),
  };
}
