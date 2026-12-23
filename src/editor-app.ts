import { todayIso } from './core/dates';
import { focalScroll, nextZoom, normalizeWheelDelta, parseZoomSetting, wheelZoom, type ZoomSetting } from './core/zoom';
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
  const buttonH = bar?.firstElementChild?.getBoundingClientRect().height ?? 0;
  const offset = bar ? parseFloat(getComputedStyle(bar).bottom) || 0 : 0;
  return buttonH + 2 * offset;
}

const zoomControls = mountZoomControls(stage, {
  zoomIn: () => setZoom(nextZoom(scale * 100, 1)),
  zoomOut: () => setZoom(nextZoom(scale * 100, -1)),
  fit: () => setZoom('fit'),
  all: () => setZoom('all'),
  actual: () => setZoom(100),
});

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
  // Centre when smaller than the stage; margin 0 when larger, so the top-left stays reachable.
  const spareX = Math.max(0, (availW - w * scale) / 2);
  const spareY = Math.max(0, (fitH - h * scale) / 2);
  unit.style.marginLeft = `${spareX}px`;
  unit.style.marginTop = `${spareY}px`;
  unit.style.marginBottom = `${h * scale - h}px`;
  unit.style.marginRight = `${w * scale - w}px`;
  stage.classList.toggle('sheet-stage--pannable', w * scale > availW + 2 || h * scale > availH + 2);
  if (isSet && mode === 'fit') {
    // Re-centre only after a deliberate change (mode, sheet, first render); an edit or resize keeps the user's pan.
    const m = { sheetW, sheetH, spareX, spareY, clearH, pad };
    if (centreNext) centreCurrentSheet(unit, m);
    else {
      stage.scrollLeft = keep.left;
      stage.scrollTop = keep.top;
      if (!currentSheetInView(unit, m)) centreCurrentSheet(unit, m);
    }
  } else {
    stage.scrollLeft = keep.left;
    stage.scrollTop = keep.top;
  }
  centreNext = false;
  zoomControls.setPercent(scale * 100, typeof mode === 'number' ? null : mode, isSet);
}

/** True for the first render and after a zoom-mode change or sheet select: the next Fit overview re-centres. */
let centreNext = true;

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

/** Changes the zoom, keeping the content point under (pointerX, pointerY) fixed; defaults to the stage centre. */
function setZoom(next: ZoomSetting, pointer?: { x: number; y: number }): void {
  const oldScale = scale;
  zoom = next;
  writeZoom();
  centreNext = true;
  applyZoom();
  if (typeof zoom !== 'number') return popover?.handle.reposition(); // Fit and All place the scroll themselves
  const box = stage.getBoundingClientRect();
  const pad = stagePadding();
  const focal = focalScroll({
    scrollLeft: stage.scrollLeft,
    scrollTop: stage.scrollTop,
    pointerX: (pointer ? pointer.x - box.left : stage.clientWidth / 2) - pad.x,
    pointerY: (pointer ? pointer.y - box.top : stage.clientHeight / 2) - pad.y,
    oldScale,
    newScale: scale,
  });
  stage.scrollLeft = focal.scrollLeft;
  stage.scrollTop = focal.scrollTop;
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
stage.addEventListener(
  'click',
  (e) => {
    if (!dragged) return;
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

stage.addEventListener('pointerdown', (e) => {
  const onToolbar = e.target instanceof Element && e.target.closest('.zoom-controls, .day-popover');
  const onScrollbar = e.target === stage && (e.offsetX >= stage.clientWidth || e.offsetY >= stage.clientHeight);
  // The to-do list scrolls on its own: dragging inside it (its scrollbar included) must not pan the stage.
  const onTodoList = e.target instanceof Element && e.target.closest('.todo__list') !== null;
  if (e.button !== 0 || e.pointerType === 'touch' || onToolbar || onScrollbar || onTodoList || !stage.classList.contains('sheet-stage--pannable')) return;
  const start = { x: e.clientX, y: e.clientY, left: stage.scrollLeft, top: stage.scrollTop };
  let moved = false;
  const onMove = (m: PointerEvent): void => {
    const dx = m.clientX - start.x;
    const dy = m.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
    moved = true;
    stage.classList.add('sheet-stage--panning');
    stage.scrollLeft = start.left - dx;
    stage.scrollTop = start.top - dy;
  };
  const onUp = (): void => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    stage.classList.remove('sheet-stage--panning');
    if (moved) {
      dragged = true;
      setTimeout(() => (dragged = false), 0); // drop the flag if no click follows
    }
  };
  // No pointer capture: it would retarget the click and break click-a-day.
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
});

// Ctrl/Cmd + wheel (a trackpad pinch arrives the same way) zooms around the pointer.
stage.addEventListener(
  'wheel',
  (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setZoom(wheelZoom(scale * 100, normalizeWheelDelta(e.deltaY, e.deltaMode)), { x: e.clientX, y: e.clientY });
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
