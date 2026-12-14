import type { SizeMm } from '../core/paper';

const LENGTH_MM = 5;
const GAP_MM = 2;
const THICKNESS_MM = 0.25;

function line(left: number, top: number, width: number, height: number): HTMLElement {
  const node = document.createElement('div');
  node.className = 'crop-marks__line';
  node.style.left = `${left}mm`;
  node.style.top = `${top}mm`;
  node.style.width = `${width}mm`;
  node.style.height = `${height}mm`;
  return node;
}

/** Eight crop marks (a horizontal and a vertical line per trim corner), all outside the trim, in sheet coordinates. */
export function renderCropMarks(page: SizeMm, trimOffsetMm: number): HTMLElement {
  const root = document.createElement('div');
  root.className = 'crop-marks';
  const half = THICKNESS_MM / 2;
  const left = trimOffsetMm;
  const top = trimOffsetMm;
  const right = trimOffsetMm + page.widthMm;
  const bottom = trimOffsetMm + page.heightMm;
  const reach = GAP_MM + LENGTH_MM;

  for (const x of [left, right]) {
    const outward = x === left ? -1 : 1;
    const start = outward < 0 ? x - reach : x + GAP_MM;
    for (const y of [top, bottom]) {
      // Horizontal line at the trim's top/bottom edge, left/right of the corner.
      root.append(line(start, y - half, LENGTH_MM, THICKNESS_MM));
    }
  }
  for (const y of [top, bottom]) {
    const outward = y === top ? -1 : 1;
    const start = outward < 0 ? y - reach : y + GAP_MM;
    for (const x of [left, right]) {
      // Vertical line at the trim's left/right edge, above/below the corner.
      root.append(line(x - half, start, THICKNESS_MM, LENGTH_MM));
    }
  }
  return root;
}
