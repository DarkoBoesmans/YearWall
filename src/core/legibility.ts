/**
 * How big printed type has to be. Nothing prints under the 2.2 mm type floor (font size). On the wall papers (A2, A1)
 * the grid's reading type (date numerals, month and weekday names, block titles, the legend) is read from the sofa,
 * about 1.5 m away, so its capitals must be at least 4 mm tall: the font size that takes depends on the face's
 * cap height (STYLES[style].capRatio, read from the fonts' OS/2 table).
 */
export const TYPE_FLOOR_MM = 2.2;
export const SOFA_CAP_MM = 4;
/** paperScale from which a sheet counts as a wall poster: A2 (0.707) and A1 (1); A3 is 0.5. */
const WALL_SCALE = 0.7;

export function isWallPaper(scale: number): boolean {
  return scale >= WALL_SCALE;
}

/** The smallest font size (mm) for reading type on this paper, in a face whose capitals are `capRatio` em tall. */
export function readFloorMm(scale: number, capRatio: number): number {
  if (!isWallPaper(scale)) return TYPE_FLOOR_MM;
  return Math.ceil((SOFA_CAP_MM / capRatio) * 100) / 100;
}
