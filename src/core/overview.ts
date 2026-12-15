/**
 * Columns for an overview of `count` sheets: the grid whose aspect, `(cols * sheetAspect) / rows`, is closest
 * to the stage's aspect in log space (so "twice too wide" and "twice too tall" weigh the same). Ties go to fewer columns.
 */
export function overviewColumns(count: number, sheetAspect: number, stageAspect: number): number {
  let best = 1;
  let bestDistance = Infinity;
  for (let cols = 1; cols <= Math.max(1, count); cols++) {
    const rows = Math.ceil(count / cols);
    const distance = Math.abs(Math.log((cols * sheetAspect) / rows / stageAspect));
    if (distance < bestDistance - 1e-9) {
      best = cols;
      bestDistance = distance;
    }
  }
  return best;
}
