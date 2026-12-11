const SIZES_MM = [20, 14, 10];
/** Conservative average glyph width in em; covers all-caps text in the display font. */
const CHAR_EM = 0.72;
/** Share of two full lines we allow ourselves to fill (word wrap wastes space). */
const FILL = 0.9;

/** Largest title size (mm) at which `length` characters fit in two lines of `textWidthMm`. */
export function titleSizeMm(length: number, textWidthMm: number): number {
  for (const size of SIZES_MM) {
    if (length * size * CHAR_EM <= 2 * textWidthMm * FILL) return size;
  }
  return SIZES_MM[SIZES_MM.length - 1] as number;
}
