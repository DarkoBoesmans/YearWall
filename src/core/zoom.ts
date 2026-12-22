/** Calendar zoom maths: percent of the poster's real print size. Pure, no DOM. */
/** Fit: the current sheet fills the stage. All: the whole set of sheets (same as Fit for a single sheet). */
export type ZoomSetting = 'fit' | 'all' | number;

export const ZOOM_STEPS: readonly number[] = [10, 15, 25, 33, 50, 67, 75, 100, 125, 150, 200];
export const MIN_ZOOM = 10;
export const MAX_ZOOM = 200;
const WHEEL_SENSITIVITY = 0.002;

export function clampZoom(percent: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, percent));
}

/** Next step strictly above (1) or below (-1) the current percent; works from Fit's arbitrary percent. */
export function nextZoom(currentPercent: number, direction: 1 | -1): number {
  const step =
    direction === 1
      ? ZOOM_STEPS.find((s) => s > currentPercent)
      : [...ZOOM_STEPS].reverse().find((s) => s < currentPercent);
  const next = step ?? clampZoom(currentPercent);
  return direction === -1 ? Math.min(currentPercent, next) : next; // below MIN_ZOOM, out never zooms in
}

/** Smooth zoom for wheel/pinch: scrolling up (negative deltaY) zooms in. */
export function wheelZoom(currentPercent: number, deltaY: number): number {
  const next = clampZoom(currentPercent * Math.exp(-deltaY * WHEEL_SENSITIVITY));
  return deltaY > 0 ? Math.min(currentPercent, next) : next; // below MIN_ZOOM, out never zooms in
}

/** Wheel deltaY in pixels: Firefox reports lines (1) or pages (2) for a notched mouse wheel. */
export function normalizeWheelDelta(deltaY: number, deltaMode: number): number {
  if (deltaMode === 1) return deltaY * 16;
  if (deltaMode === 2) return deltaY * 400;
  return deltaY;
}

interface FocalInput {
  scrollLeft: number;
  scrollTop: number;
  /** Pointer position relative to the visible box of the scroll container. */
  pointerX: number;
  pointerY: number;
  oldScale: number;
  newScale: number;
}

/** New scroll offsets that keep the content point under the pointer fixed. */
export function focalScroll(input: FocalInput): { scrollLeft: number; scrollTop: number } {
  const ratio = input.newScale / input.oldScale;
  return {
    scrollLeft: (input.scrollLeft + input.pointerX) * ratio - input.pointerX,
    scrollTop: (input.scrollTop + input.pointerY) * ratio - input.pointerY,
  };
}

export function parseZoomSetting(raw: string | null): ZoomSetting {
  if (raw === null || raw.trim() === '') return 'fit';
  if (raw.trim() === 'all') return 'all';
  const n = Number(raw);
  return Number.isFinite(n) ? clampZoom(n) : 'fit';
}
