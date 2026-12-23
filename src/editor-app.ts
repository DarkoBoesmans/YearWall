import { todayIso } from './core/dates';
import { anchorScrollDelta, isTrackpadScroll, nextZoom, normalizeWheelDelta, panMargin, parseZoomSetting, wheelZoom, zoomBy, type ZoomSetting } from './core/zoom';
import { mountEditor, type DocUpdate, type EditorHandle } from './editor/editor';
import { startFirstVisitTour, startTour, TOUR_STEPS, type TourHandle, type TourOptions } from './editor/tour';
import { applyPageRule, printPoster } from './export/print';
import { planImport, readImportFile } from './export/json';
import { printSet } from './export/print-set';
import { createDefaultDocument, touch, type CalendarDocument } from './model/document';
import { quarterOf, toggleHabitDay } from './model/habits';
import { removeTodo, toggleTodo } from './model/todos';
import { createYearFrom, pickPreviousYear } from './model/new-year';
import { renderPoster } from './render/poster';
import { LocalStorageAdapter } from './storage/local-storage';
import { isTyping } from './stage/is-typing';
import { layoutKey } from './stage/layout-key';
import { focusAfterDelete } from './stage/todo-focus';
import { mountPaperReadout } from './stage/paper-readout';
import { DRAG_THRESHOLD_PX, openDayPopover, type DayPopoverHandle } from './stage/day-popover';
import { mountZoomControls } from './stage/zoom-controls';
import { currentPoster, layoutSheetSet, renderSheetSet } from './stage/sheet-set';
import { periodOptions } from './core/period';
import type { Storage } from './storage/storage';

const SAVE_ERROR = "Couldn't save. Changes stay until you close this tab.";
const CORRUPT_NOTICE = "Saved data couldn't be read; a backup was kept.";
const MM_PER_INCH = 25.4;
const CSS_PX_PER_INCH = 96;

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app');
const app: HTMLElement = root;

let storage: Storage | null = null;
try {
  storage = new LocalStorageAdapter();
} catch {
  storage = null; // localStorage blocked
}

// Kept here so a message survives the editor being (re)mounted.
let status = storage ? '' : SAVE_ERROR;
let editor: EditorHandle | null = null;
let loadToken = 0;

const stage = document.createElement('div');
stage.className = 'sheet-stage';
stage.id = 'poster-stage';
stage.tabIndex = -1; // the day popover hands focus back here (day cells are not focusable)
const skipLink = document.createElement('a');
skipLink.className = 'skip-link';
skipLink.href = '#poster-stage';
skipLink.textContent = 'Skip to poster';
skipLink.addEventListener('click', (e) => {
  e.preventDefault(); // no hash change; just move focus
  stage.focus();
});
app.append(stage);

let doc = createDefaultDocument(new Date().getFullYear());

/** The open click-a-day popover, if any, and its day. */
let popover: { date: string; handle: DayPopoverHandle } | null = null;

function closePopover(): void {
  popover?.handle.close();
}

/** The running onboarding tour, if any. Display mode never loads this module, so it never shows there. */
let tour: TourHandle | null = null;
const tourOptions: TourOptions = {
  onDone: () => {
    tour = null;
  },
  showTab: (id) => editor?.showTab(id), // the current editor: a year switch re-mounts it
};

/** The Tour button: always from step 1; focus returns to the button at the end. */
function replayTour(opener: HTMLElement): void {
  tour?.stop();
  tour = startTour(TOUR_STEPS, { ...tourOptions, opener });
}

function setStatus(message: string): void {
  status = message;
  editor?.setStatus(message);
}

const ZOOM_KEY = 'yearwall:ui:zoom';
let zoom: ZoomSetting = readZoom();
let scale = 1;

function readZoom(): ZoomSetting {
  try {
    return parseZoomSetting(localStorage.getItem(ZOOM_KEY));
  } catch {
    return 'fit'; // storage blocked
  }
}

let writeTimer: number | undefined;
function flushZoom(): void {
  window.clearTimeout(writeTimer);
  writeTimer = undefined;
  try {
    localStorage.setItem(ZOOM_KEY, typeof zoom === 'number' ? String(Math.round(zoom)) : zoom);
  } catch {
    // zoom just won't persist
  }
}
/** Debounced: a wheel gesture fires many events, only the settled value is stored. */
function writeZoom(): void {
  window.clearTimeout(writeTimer);
  writeTimer = window.setTimeout(flushZoom, 200);
}
window.addEventListener('pagehide', () => {
  if (writeTimer !== undefined) flushZoom();
});

/** Stage padding in px, read from CSS so it never drifts from the stylesheet. */
function stagePadding(): { x: number; y: number } {
  const css = getComputedStyle(stage);
  return { x: parseFloat(css.paddingLeft) || 0, y: parseFloat(css.paddingTop) || 0 };
}

/** Height (px) the zoom toolbar (plus its offset from the stage edge, once more as breathing room) takes from the fit height.
 *  The bar sticks inside the stage's content box, so the stage padding is not free space. */
function toolbarReserve(): number {
  const bar = stage.querySelector<HTMLElement>('.zoom-controls');
  const buttonH = bar?.querySelector('.zoom-controls__button')?.getBoundingClientRect().height ?? 0;
  const offset = bar ? parseFloat(getComputedStyle(bar).bottom) || 0 : 0;
  return buttonH + 2 * offset;
}

const HINT_KEY = 'yearwall:ui:stagehint';
function hintSeen(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === 'seen';
  } catch {
    return false; // storage blocked: show it this visit
  }
}
let hintShown = !hintSeen();

const zoomControls = mountZoomControls(
  stage,
  {
    zoomIn: () => setZoom(nextZoom(scale * 100, 1)),
    zoomOut: () => setZoom(nextZoom(scale * 100, -1)),
    fit: () => setZoom('fit'),
    all: () => setZoom('all'),
    actual: () => setZoom(100),
  },
  hintShown,
);

/** The first wheel or drag on the stage: the "scroll to zoom" hint has done its job. */
function dismissHint(): void {
  if (!hintShown) return;
  hintShown = false;
  zoomControls.hideHint();
  try {
    localStorage.setItem(HINT_KEY, 'seen');
  } catch {
    // shows again next visit
  }
}

const paperReadout = mountPaperReadout(stage);

/** What zoom and fit act on: the lone poster, or the whole set of sheets as one unit. */
function zoomTarget(): HTMLElement | null {
  return stage.querySelector<HTMLElement>(':scope > .sheet-set, :scope > .poster');
}

/** Scales the poster or sheet set (transform + margins keep the scroll area equal to the scaled size). */
function applyZoom(keep: { left: number; top: number } = { left: stage.scrollLeft, top: stage.scrollTop }): void {
  const unit = zoomTarget();
  if (!unit) return;
  const pad = stagePadding();
  const availW = Math.max(stage.clientWidth - pad.x * 2 - 1, 100);
  const availH = Math.max(stage.clientHeight - pad.y * 2 - 1, 100);
  // Fit keeps the poster clear of the zoom toolbar that floats over the bottom of the stage.
  const clearH = Math.max(availH - toolbarReserve(), 100);
  const isSet = unit.classList.contains('sheet-set');
  const mode = zoom === 'all' && !isSet ? 'fit' : zoom; // a single sheet has no "all"
  const fitH = typeof mode === 'number' ? availH : clearH;
  if (isSet) layoutSheetSet(unit, availW / clearH); // the columns follow the stage's shape
  const pxPerMm = CSS_PX_PER_INCH / MM_PER_INCH;
  const mmOf = (el: HTMLElement, name: string): number => parseFloat(el.style.getPropertyValue(name)) * pxPerMm;
  const w = mmOf(unit, isSet ? '--set-w' : '--sheet-w');
  const h = mmOf(unit, isSet ? '--set-h' : '--sheet-h');
  const sheet = isSet ? unit.querySelector<HTMLElement>('.poster') : unit;
  // Fit in the overview fills the stage with one sheet; All (and any single sheet) fits the whole unit.
  const sheetW = isSet && mode === 'fit' && sheet ? mmOf(sheet, '--sheet-w') : w;
  const sheetH = isSet && mode === 'fit' && sheet ? mmOf(sheet, '--sheet-h') : h;
  const fitScale = Math.min(availW / sheetW, fitH / sheetH, 1);
  scale = typeof mode === 'number' ? mode / 100 : fitScale;
  unit.style.transformOrigin = 'top left';
  unit.style.transform = `scale(${scale})`;
  unit.style.setProperty('--stage-scale', String(scale)); // keeps the click-a-day mark 2px on screen
  // Fit and All: centre when smaller than the stage; margin 0 when larger, so the top-left stays reachable.
  const spareX = Math.max(0, (availW - w * scale) / 2);
  const spareY = Math.max(0, (fitH - h * scale) / 2);
  // A set percent: free room all round (panMargin), so the sheet can be dragged and zoomed toward any point.
  const numeric = typeof mode === 'number';
  const mx = numeric ? panMargin(availW, w * scale) : spareX;
  const my = numeric ? panMargin(availH, h * scale) : spareY;
  const shift = { x: mx - unitMargin.x, y: my - unitMargin.y }; // a resize changes the room: the sheet stays put
  unitMargin = { x: mx, y: my };
  unit.style.marginLeft = `${mx}px`;
  unit.style.marginTop = `${my}px`;
  unit.style.marginBottom = `${h * scale - h + (numeric ? my : 0)}px`;
  unit.style.marginRight = `${w * scale - w + (numeric ? mx : 0)}px`;
  stage.classList.toggle('sheet-stage--pannable', numeric || w * scale > availW + 2 || h * scale > availH + 2);
  if (numeric && centreNext) {
    // Home: where Fit's centring would put it (top-left when bigger than the stage). setZoom then anchors to the pointer.
    stage.scrollLeft = mx - spareX;
    stage.scrollTop = my - spareY;
  } else if (isSet && mode === 'fit') {
    // Re-centre only after a deliberate change (mode, sheet, first render); an edit or resize keeps the user's pan.
    const m = { sheetW, sheetH, spareX, spareY, clearH, pad };
    if (centreNext) centreCurrentSheet(unit, m);
    else {
      stage.scrollLeft = keep.left;
      stage.scrollTop = keep.top;
      if (!currentSheetInView(unit, m)) centreCurrentSheet(unit, m);
    }
  } else {
    stage.scrollLeft = keep.left + shift.x;
    stage.scrollTop = keep.top + shift.y;
  }
  centreNext = false;
  zoomControls.setPercent(scale * 100, typeof mode === 'number' ? null : mode, isSet);
}

/** True for the first render and after a zoom-mode change or sheet select: the next Fit overview re-centres. */
let centreNext = true;
/** The left and top margin last given to the zoomed unit (the free room around it). */
let unitMargin = { x: 0, y: 0 };

type CentreGeometry = { sheetW: number; sheetH: number; spareX: number; spareY: number; clearH: number; pad: { x: number; y: number } };

/** Where the current overview sheet sits inside the scrolled stage content (scaled px). */
function currentSheetBox(set: HTMLElement, m: CentreGeometry): { left: number; top: number; width: number; height: number } {
  const index = Number(set.querySelector<HTMLElement>('.sheet-set__item--current')?.dataset['periodIndex'] ?? 0);
  const cols = Number(set.style.getPropertyValue('--set-cols')) || 1;
  const gap = parseFloat(set.style.getPropertyValue('--set-gap')) * (CSS_PX_PER_INCH / MM_PER_INCH);
  return {
    left: m.pad.x + m.spareX + (index % cols) * (m.sheetW + gap) * scale,
    top: m.pad.y + m.spareY + Math.floor(index / cols) * (m.sheetH + gap) * scale,
    width: m.sheetW * scale,
    height: m.sheetH * scale,
  };
}

function currentSheetInView(set: HTMLElement, m: CentreGeometry): boolean {
  const b = currentSheetBox(set, m);
  return (
    b.left < stage.scrollLeft + stage.clientWidth &&
    b.left + b.width > stage.scrollLeft &&
    b.top < stage.scrollTop + stage.clientHeight &&
    b.top + b.height > stage.scrollTop
  );
}

/** Scrolls the stage so the current sheet of the overview sits in the middle of the free area. */
function centreCurrentSheet(set: HTMLElement, m: CentreGeometry): void {
  const index = Number(set.querySelector<HTMLElement>('.sheet-set__item--current')?.dataset['periodIndex'] ?? 0);
  const cols = Number(set.style.getPropertyValue('--set-cols')) || 1;
  const gap = parseFloat(set.style.getPropertyValue('--set-gap')) * (CSS_PX_PER_INCH / MM_PER_INCH);
  const left = (index % cols) * (m.sheetW + gap);
  const top = Math.floor(index / cols) * (m.sheetH + gap);
  stage.scrollLeft = m.pad.x + m.spareX + (left + m.sheetW / 2) * scale - stage.clientWidth / 2;
  stage.scrollTop = m.pad.y + m.spareY + (top + m.sheetH / 2) * scale - (m.pad.y + m.clearH / 2);
}

/** Changes the zoom, keeping the content point under `pointer` (client px) fixed; defaults to the stage centre. */
function setZoom(next: ZoomSetting, pointer?: { x: number; y: number }): void {
  const oldScale = scale;
  const before = zoomTarget()?.getBoundingClientRect();
  zoom = next;
  writeZoom();
  centreNext = true;
  applyZoom();
  const after = zoomTarget()?.getBoundingClientRect();
  if (typeof zoom !== 'number' || !before || !after) return popover?.handle.reposition(); // Fit and All place the scroll themselves
  const box = stage.getBoundingClientRect();
  const p = pointer ?? { x: box.left + stage.clientWidth / 2, y: box.top + stage.clientHeight / 2 };
  stage.scrollLeft += anchorScrollDelta({ pointer: p.x, before: before.left, after: after.left, oldScale, newScale: scale });
  stage.scrollTop += anchorScrollDelta({ pointer: p.y, before: before.top, after: after.top, oldScale, newScale: scale });
  popover?.handle.reposition();
}

function setFit(): void {
  zoom = 'fit';
  centreNext = true;
  writeZoom();
}

function renderStage(): void {
  applyPageRule(doc);
  paperReadout.update(doc);
  const { scrollLeft, scrollTop } = stage;
  // A split period shows every sheet of the year; print, PNG and display keep rendering the single current period.
  const poster = doc.poster.period.kind === 'year' ? renderPoster(doc, todayIso()) : renderSheetSet(doc, todayIso());
  const old = zoomTarget();
  if (old) old.replaceWith(poster);
  else stage.prepend(poster);
  applyZoom({ left: scrollLeft, top: scrollTop });
  popover?.handle.reposition(); // same day on the new poster, or closed when it is gone
}

async function loadYear(year: number): Promise<CalendarDocument> {
  try {
    const loaded = await storage?.load(year);
    if (storage?.lastLoadWasCorrupt) setStatus(CORRUPT_NOTICE);
    return loaded ?? (await startFromPrevious(year));
  } catch {
    setStatus(SAVE_ERROR);
    return createDefaultDocument(year);
  }
}

/** New year without a stored document: carry over from the nearest earlier stored year. */
async function startFromPrevious(year: number): Promise<CalendarDocument> {
  try {
    const earlier = pickPreviousYear((await storage?.listYears()) ?? [], year);
    const previous = earlier === null ? null : await storage?.load(earlier);
    if (previous) return createYearFrom(previous, year);
  } catch {
    // fall through to a fresh default document
  }
  return createDefaultDocument(year);
}

async function persist(next: CalendarDocument): Promise<void> {
  try {
    await storage?.save(next);
    setStatus('');
  } catch {
    setStatus(SAVE_ERROR);
  }
}

function mount(): void {
  editor = mountEditor(
    app,
    doc,
    onChange,
    () => void printPoster(doc),
    (split) => void printSet(doc, split, todayIso()),
    (file) => void importBackup(file),
    replayTour,
  );
  app.prepend(skipLink); // the editor prepends its form, so the link goes in front of it
  editor.setStatus(status);
}

function onChange(update: DocUpdate): void {
  const next = update(doc);
  if (next.year !== doc.year) {
    void switchYear(next.year);
    return;
  }
  if (layoutKey(next) !== layoutKey(doc)) setFit(); // a layout change always re-fits
  doc = touch(next);
  renderStage();
  editor?.refresh(doc);
  void persist(doc);
}

/** Replaces the file's year with the backup, then shows that year. The current year stays untouched otherwise. */
async function importBackup(file: File): Promise<void> {
  const read = await readImportFile(file);
  if (!read.ok) {
    setStatus(read.error);
    return;
  }
  const plan = await planImport(read.text, storage, (message) => window.confirm(message));
  if (plan.kind === 'error') {
    setStatus(plan.message);
    return;
  }
  if (plan.kind === 'cancelled') return;
  ++loadToken; // drop any year load still in flight
  closePopover();
  doc = touch(plan.doc);
  mount();
  renderStage();
  await persist(doc);
}

async function switchYear(year: number, refocus = true): Promise<void> {
  const token = ++loadToken;
  const loaded = await loadYear(year);
  if (token !== loadToken) return; // a newer year was requested meanwhile
  closePopover();
  doc = loaded;
  mount();
  renderStage();
  if (refocus) app.querySelector<HTMLInputElement>('[name=year]')?.focus();
}

// Cells are re-rendered on every change, so listen once on the stage.
let dragged = false;
/** Space held over the stage: the pointer is a hand (see the Space listener below). */
let spaceHeld = false;
stage.addEventListener(
  'click',
  (e) => {
    const onToolbar = e.target instanceof Element && e.target.closest('.zoom-controls, .day-popover');
    if (!dragged && !(spaceHeld && !onToolbar)) return; // Space is the hand: it moves, it never clicks
    dragged = false;
    e.stopImmediatePropagation(); // a drag-to-pan must not focus a day
    e.preventDefault();
  },
  true,
);
/** Overview: shows the period of the sheet at index `index` and re-fits. */
function selectSheet(index: number): void {
  closePopover();
  if (zoom === 'all' || zoom === 'fit') setFit(); // the chosen month fills the screen
  onChange((d) => {
    const period = periodOptions(d.poster.period.kind)[index];
    return period ? { ...d, poster: { ...d.poster, period } } : d;
  });
}
/** The other sheets of the overview, if `target` lies on one. */
function otherSheet(target: EventTarget | null): HTMLElement | null {
  const item = target instanceof Element ? target.closest<HTMLElement>('.sheet-set__item') : null;
  return item && !item.classList.contains('sheet-set__item--current') ? item : null;
}
/** A click on another sheet (a day or a tick on it included) selects that sheet; it never edits it. Registered before the poster listeners below. */
stage.addEventListener('click', (e) => {
  const item = otherSheet(e.target);
  if (!item) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  selectSheet(Number(item.dataset['periodIndex']));
});
stage.addEventListener('keydown', (e) => {
  const item = otherSheet(e.target);
  if (!item || e.target !== item || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault(); // Space would scroll the stage
  selectSheet(Number(item.dataset['periodIndex']));
  // The pressed sheet is now the current one: keep focus on it (not the stage).
  stage.querySelector<HTMLElement>('.sheet-set__item--current')?.focus({ preventScroll: true });
});
/** Clicks on interactive poster bits (tick, delete). Runs as a DocUpdate, so it never overwrites newer edits. */
stage.addEventListener('click', (e) => {
  const sheet = currentPoster(stage);
  const target = e.target instanceof Element ? e.target.closest<HTMLElement>('.poster [data-action]') : null;
  const action = target?.dataset['action'];
  if (!target || !action || !sheet?.contains(target)) return;
  const id = target.dataset['id'];
  const quarter = target.dataset['quarter'];
  e.stopImmediatePropagation(); // not a click-a-day
  e.preventDefault(); // the document decides the checkbox state, not the browser
  let selector = `[data-action="${action}"]`;
  if (action === 'habit-toggle' && quarter) {
    const today = todayIso();
    onChange((d) => (d.plan.tracking && today.startsWith(`${d.year}-`) ? toggleHabitDay(d, quarterOf(today), today) : d));
    selector += `[data-quarter="${CSS.escape(quarter)}"]`;
  } else if (id && action === 'todo-toggle') {
    onChange((d) => toggleTodo(d, id));
    selector += `[data-id="${CSS.escape(id)}"]`;
  } else if (id && action === 'todo-delete') {
    const ids = [...sheet.querySelectorAll<HTMLElement>('.todo__check')].map((box) => box.dataset['id'] ?? '');
    onChange((d) => removeTodo(d, id));
    const target = focusAfterDelete(ids, id);
    const after = currentPoster(stage); // re-rendered by the change
    const next = target.kind === 'item' ? (after?.querySelector<HTMLElement>(`.todo__check[data-id="${CSS.escape(target.id)}"]`) ?? null) : null;
    (next ?? after?.querySelector<HTMLElement>('.block--todo .block__title'))?.focus();
    return;
  } else return;
  currentPoster(stage)?.querySelector<HTMLElement>(selector)?.focus();
});
/** Click-a-day: opens the quick-add popover; the open day again closes it, another day moves it. */
stage.addEventListener('click', (e) => {
  const cell = e.target instanceof Element ? e.target.closest<HTMLElement>('.year-grid__cell[data-date], .week-grid__cell[data-date]') : null;
  const date = cell?.dataset['date'];
  if (!date || !currentPoster(stage)?.contains(cell)) return; // only the sheet being edited opens the popover
  const same = popover?.date === date;
  closePopover();
  if (same) return;
  const entry: NonNullable<typeof popover> = { date, handle: { reposition() {}, close() {} } };
  entry.handle = openDayPopover(stage, date, {
    doc: () => doc,
    emit: onChange,
    returnFocus: stage,
    onClose: () => {
      if (popover === entry) popover = null;
    },
  });
  popover = entry;
});

/* ---- Mouse, pen and touch on the stage ----
 * Drag (left or middle button, Space+drag, one finger) moves the view; two fingers pinch-zoom around their midpoint.
 * Under DRAG_THRESHOLD_PX a press stays a click, so clicking a day still opens its popover. The pointer is captured
 * only once it moves: capturing on press would retarget the click to the stage and break click-a-day.
 */
type Point = { x: number; y: number };
const pointers = new Map<number, { start: Point; now: Point }>();
/** One pointer down: the view follows it from here. Two: the zoom, finger distance and (unscaled) sheet point
 *  under the midpoint when the pinch began; each move is worked out from these, so rounding never adds up. */
let panFrom: { x: number; y: number; left: number; top: number } | null = null;
let pinchFrom: { percent: number; dist: number; local: Point } | null = null;
let pressMoved = false;
let pointerOverStage = false;

function pinchNow(): { mid: Point; dist: number } {
  const [a, b] = [...pointers.values()].map((p) => p.now);
  if (!a || !b) return { mid: { x: 0, y: 0 }, dist: 0 };
  return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(a.x - b.x, a.y - b.y) };
}

/** A finger came or went: restart from where the pointers are now, so the view never jumps. */
function regroup(): void {
  const list = [...pointers.values()];
  const one = list.length === 1 ? list[0] : undefined;
  panFrom = one ? { ...one.now, left: stage.scrollLeft, top: stage.scrollTop } : null;
  pinchFrom = null;
  const unit = zoomTarget();
  if (list.length < 2 || !unit) return;
  const { mid, dist } = pinchNow();
  const box = unit.getBoundingClientRect();
  pinchFrom = { percent: scale * 100, dist, local: { x: (mid.x - box.left) / scale, y: (mid.y - box.top) / scale } };
}

/** Presses that are not a pan: the toolbar, the popover, the stage's own scrollbars and the to-do list (it scrolls itself). */
function ignoresPan(e: PointerEvent): boolean {
  const target = e.target instanceof Element ? e.target : null;
  if (!target || target.closest('.zoom-controls, .day-popover')) return true;
  if (target === stage && (e.offsetX >= stage.clientWidth || e.offsetY >= stage.clientHeight)) return true;
  return !spaceHeld && target.closest('.todo__list') !== null;
}

stage.addEventListener('pointerdown', (e) => {
  if (ignoresPan(e)) return;
  const touch = e.pointerType === 'touch';
  if (!touch && e.button !== 0 && e.button !== 1) return;
  // Middle button: no autoscroll. Space: the hand never focuses or selects what it grabs.
  if (e.button === 1 || spaceHeld) e.preventDefault();
  if (!touch) pointers.clear(); // a mouse released outside the window never sent its pointerup
  if (pointers.size === 0) pressMoved = false;
  pointers.set(e.pointerId, { start: { x: e.clientX, y: e.clientY }, now: { x: e.clientX, y: e.clientY } });
  regroup();
});

window.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  p.now = { x: e.clientX, y: e.clientY };
  if (!pressMoved) {
    if (pointers.size < 2 && Math.hypot(p.now.x - p.start.x, p.now.y - p.start.y) < DRAG_THRESHOLD_PX) return;
    pressMoved = true;
    for (const id of pointers.keys()) {
      try {
        stage.setPointerCapture(id);
      } catch {
        // the pointer is already gone
      }
    }
    window.getSelection()?.removeAllRanges();
    stage.classList.add('sheet-stage--panning');
    dismissHint();
  }
  if (panFrom) {
    stage.scrollLeft = panFrom.left - (p.now.x - panFrom.x);
    stage.scrollTop = panFrom.top - (p.now.y - panFrom.y);
  } else if (pinchFrom) {
    // Zoom by the change in finger distance, then put the sheet point that began under the midpoint back under it.
    const { mid, dist } = pinchNow();
    if (pinchFrom.dist > 0 && dist > 0) setZoom(zoomBy(pinchFrom.percent, dist / pinchFrom.dist), mid);
    const box = zoomTarget()?.getBoundingClientRect();
    if (box) {
      stage.scrollLeft += box.left + pinchFrom.local.x * scale - mid.x;
      stage.scrollTop += box.top + pinchFrom.local.y * scale - mid.y;
    }
  }
});

function endPointer(e: PointerEvent): void {
  if (!pointers.delete(e.pointerId)) return;
  if (pointers.size > 0) return regroup();
  panFrom = null;
  pinchFrom = null;
  stage.classList.remove('sheet-stage--panning');
  if (pressMoved) {
    dragged = true; // the click that follows a drag is swallowed (capture listener above)
    setTimeout(() => (dragged = false), 0); // drop the flag if no click follows
  }
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);

stage.addEventListener('pointerenter', () => (pointerOverStage = true));
stage.addEventListener('pointerleave', () => (pointerOverStage = false));

/** Space held over the stage turns the pointer into a hand (as in drawing apps). Only when nothing else wants Space. */
document.addEventListener('keydown', (e) => {
  if (e.key !== ' ' || !pointerOverStage || (e.target !== document.body && e.target !== stage)) return;
  if (document.querySelector('dialog[open]')) return;
  e.preventDefault(); // Space would scroll
  spaceHeld = true;
  stage.classList.add('sheet-stage--hand');
});
function releaseSpace(): void {
  spaceHeld = false;
  stage.classList.remove('sheet-stage--hand');
}
document.addEventListener('keyup', (e) => {
  if (e.key === ' ') releaseSpace();
});
window.addEventListener('blur', releaseSpace);

/** Elements that keep their own double-click (or have none): days, ticks, buttons, the toolbar, the popover, other sheets. */
const NOT_EMPTY =
  '.year-grid__cell[data-date], .week-grid__cell[data-date], [data-action], .zoom-controls, .day-popover, .todo__list, .sheet-set__item:not(.sheet-set__item--current), a, button, input, label, select, textarea';
/** Double-click on empty stage: Fit <-> 100% at the pointer. */
stage.addEventListener('dblclick', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target?.isConnected || target.closest(NOT_EMPTY)) return;
  e.preventDefault();
  if (typeof zoom === 'number') setZoom('fit');
  else setZoom(100, { x: e.clientX, y: e.clientY });
});

/** The popover and a long to-do list scroll themselves under a plain wheel. */
function scrollsItself(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('.day-popover')) return true;
  const list = target.closest<HTMLElement>('.todo__list');
  return list !== null && list.scrollHeight > list.clientHeight;
}

/** Until this event time a wheel stays a trackpad pan: one round delta mid-swipe must not zoom. */
let trackpadUntil = 0;
const TRACKPAD_GESTURE_MS = 250;

/**
 * Wheel over the stage: the page never scrolls or browser-zooms.
 * - Mouse wheel: zooms toward the pointer, about 10% per notch.
 * - Ctrl/Cmd + wheel (a trackpad pinch arrives this way): zooms toward the pointer; a pinch in finer steps.
 * - Trackpad two-finger scroll (see isTrackpadScroll): moves the view.
 */
stage.addEventListener(
  'wheel',
  (e) => {
    const zoomKey = e.ctrlKey || e.metaKey;
    if (!zoomKey && scrollsItself(e.target)) return;
    e.preventDefault();
    const trackpad = isTrackpadScroll(e) || e.timeStamp < trackpadUntil;
    if (trackpad) trackpadUntil = e.timeStamp + TRACKPAD_GESTURE_MS;
    dismissHint();
    const pointer = { x: e.clientX, y: e.clientY };
    const dy = normalizeWheelDelta(e.deltaY, e.deltaMode);
    if (zoomKey) return setZoom(wheelZoom(scale * 100, dy, trackpad), pointer);
    if (!trackpad) return setZoom(wheelZoom(scale * 100, dy), pointer);
    stage.scrollLeft += normalizeWheelDelta(e.deltaX, e.deltaMode);
    stage.scrollTop += dy;
  },
  { passive: false },
);

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
  // A modal dialog (the wall mockup) owns the keyboard: the stage behind it does not zoom.
  if (document.querySelector('dialog[open]')) return;
  if (e.key === '+' || e.key === '=') setZoom(nextZoom(scale * 100, 1));
  else if (e.key === '-') setZoom(nextZoom(scale * 100, -1));
  else if (e.key === '0') setZoom('fit');
  else if (e.key === 'a') setZoom('all');
  else if (e.key === '1') setZoom(100);
});

window.addEventListener('resize', () => {
  applyZoom();
  popover?.handle.reposition();
});

void switchYear(doc.year, false).then(() => {
  tour ??= startFirstVisitTour(TOUR_STEPS, tourOptions); // the first visit, once the poster is on screen
});
