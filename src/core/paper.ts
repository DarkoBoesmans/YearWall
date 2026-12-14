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

const CROP_MARK_AREA_MM = 7;

/** The printed sheet: the page plus bleed and/or room for crop marks on every side. */
export function sheetSize(
  paper: Paper,
  orientation: Orientation,
  bleed: { enabled: boolean; mm: number },
  cropMarks: boolean,
): { sheet: SizeMm; trimOffsetMm: number } {
  const page = pageSize(paper, orientation);
  let trimOffsetMm = bleed.enabled ? bleed.mm : 0;
  if (cropMarks) trimOffsetMm = Math.max(trimOffsetMm, CROP_MARK_AREA_MM);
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

/** Round down to 0.1 mm, tolerating float error so exact values stay exact. */
function floorTenth(value: number): number {
  return Math.floor(value * 10 + 1e-9) / 10;
}

export function fitCells(input: FitInput): SizeMm {
  const { page, marginMm, headerMm, columns, rows, gutterMm, labelColumnMm, labelRowMm } = input;
  const gridWidth = page.widthMm - 2 * marginMm - labelColumnMm - (columns - 1) * gutterMm;
  const gridHeight = page.heightMm - 2 * marginMm - headerMm - labelRowMm - (rows - 1) * gutterMm;
  return {
    widthMm: floorTenth(gridWidth / columns),
    heightMm: floorTenth(gridHeight / rows),
  };
}

export function clampCells(requested: Partial<SizeMm>, fitted: SizeMm): SizeMm {
  return {
    widthMm: Math.min(requested.widthMm ?? fitted.widthMm, fitted.widthMm),
    heightMm: Math.min(requested.heightMm ?? fitted.heightMm, fitted.heightMm),
  };
}
