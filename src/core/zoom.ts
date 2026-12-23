/** Calendar zoom maths: percent of the poster's real print size. Pure, no DOM. */
/** Fit: the current sheet fills the stage. All: the whole set of sheets (same as Fit for a single sheet). */
export type ZoomSetting = 'fit' | 'all' | number;

export const ZOOM_STEPS: readonly number[] = [10, 15, 25, 33, 50, 67, 75, 100, 125, 150, 200];
export const MIN_ZOOM = 10;
export const MAX_ZOOM = 200;
/** A mouse notch (about 100 px) zooms by about 10%. */
const NOTCH_SENSITIVITY = Math.log(1.1) / 100;
/** A trackpad pinch: Chrome and Safari send ctrl+wheel with deltaY = -100 * ln(scale change), so this follows the fingers. */
const PINCH_SENSITIVITY = 0.01;
/** One event never zooms more than one big step, whatever the device reports. */
const MAX_DELTA = 300;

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

/** Multiplies the percent by `factor` within the limits; below MIN_ZOOM (a small Fit), zooming out never zooms in. */
export function zoomBy(currentPercent: number, factor: number): number {
  const next = clampZoom(currentPercent * factor);
  return factor < 1 ? Math.min(currentPercent, next) : next;
}

/**
 * Smooth zoom for the wheel: scrolling up (negative deltaY, in px) zooms in.
 * `pinch` is a trackpad pinch: its deltas are small and many, so each px counts more than a mouse notch's.
 */
export function wheelZoom(currentPercent: number, deltaY: number, pinch = false): number {
  const delta = Math.max(-MAX_DELTA, Math.min(MAX_DELTA, deltaY));
  return zoomBy(currentPercent, Math.exp(-delta * (pinch ? PINCH_SENSITIVITY : NOTCH_SENSITIVITY)));
}

/** Wheel delta in pixels: Firefox reports lines (1) or pages (2) for a notched mouse wheel. */
export function normalizeWheelDelta(delta: number, deltaMode: number): number {
  if (deltaMode === 1) return delta * 16;
  if (deltaMode === 2) return delta * 400;
  return delta;
}

interface WheelLike {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
}

/** Below this many px a deltaMode-0 event is a trackpad: a mouse notch is never this small (Chrome, Safari and Firefox send 48 to 120). */
const SMALL_DELTA_PX = 10;

/**
 * Trackpad two-finger scroll or mouse wheel? Browsers do not say, so this guesses from one event:
 * - lines or pages (deltaMode 1, 2): a notched mouse wheel (Firefox);
 * - any sideways delta: a trackpad (a plain wheel only scrolls up and down; Shift+wheel arrives sideways and pans too);
 * - a fractional or very small deltaY: a trackpad (a mouse notch is a whole, large number of px).
 * The caller keeps a trackpad guess for the rest of the gesture, so a single round delta mid-swipe does not zoom.
 */
export function isTrackpadScroll(e: WheelLike): boolean {
  if (e.deltaMode !== 0) return false;
  if (e.deltaX !== 0) return true;
  return !Number.isInteger(e.deltaY) || Math.abs(e.deltaY) < SMALL_DELTA_PX;
}

/**
 * Zoom around a point, one axis: the scroll change that keeps the content point under `pointer` in place.
 * `before` / `after` are the scaled content's screen edge (left or top) before and after the new scale is applied
 * with the scroll unchanged, so centring margins that appear or vanish are taken into account.
 */
export function anchorScrollDelta(input: { pointer: number; before: number; after: number; oldScale: number; newScale: number }): number {
  const local = (input.pointer - input.before) / input.oldScale; // unscaled content coordinate under the pointer
  return input.after + local * input.newScale - input.pointer;
}

/** At a set zoom, this much of the sheet always stays in view, however far it is dragged. */
export const PAN_KEEP_PX = 80;

/**
 * Free room on each side of a sheet zoomed to a set percent, one axis. Enough to bring any part of it under the
 * pointer (so zooming toward the cursor works even while the sheet is smaller than the stage), leaving
 * PAN_KEEP_PX of it in view; never less than the centring margin.
 */
export function panMargin(avail: number, scaled: number): number {
  return Math.max(0, (avail - scaled) / 2, avail - Math.min(PAN_KEEP_PX, scaled));
}

export function parseZoomSetting(raw: string | null): ZoomSetting {
  if (raw === null || raw.trim() === '') return 'fit';
  if (raw.trim() === 'all') return 'all';
  const n = Number(raw);
  return Number.isFinite(n) ? clampZoom(n) : 'fit';
}
