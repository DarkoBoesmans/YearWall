const SIZES_MM = [20, 14, 10];
/** Smallest title we allow on small papers. */
const MIN_TITLE_MM = 8;
/** Conservative average glyph width in em; covers all-caps text in the display font. */
const CHAR_EM = 0.72;
/** Share of two full lines we allow ourselves to fill (word wrap wastes space). */
const FILL = 0.9;

/** Largest title size (mm) at which `length` characters fit in two lines of `textWidthMm`; steps scale with `scale`, never below 8 mm. */
export function titleSizeMm(length: number, textWidthMm: number, scale = 1): number {
  const sizes = SIZES_MM.map((size) => Math.max(MIN_TITLE_MM, Math.round(size * scale * 10) / 10));
  for (const size of sizes) {
    if (length * size * CHAR_EM <= 2 * textWidthMm * FILL) return size;
  }
  return sizes[sizes.length - 1] as number;
}
