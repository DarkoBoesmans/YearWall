import { todayIso } from './core/dates';
import { focalScroll, nextZoom, normalizeWheelDelta, parseZoomSetting, wheelZoom, type ZoomSetting } from './core/zoom';
import { mountEditor, type DocUpdate, type EditorHandle } from './editor/editor';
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
import { openDayPopover, type DayPopoverHandle } from './stage/day-popover';
import { mountZoomControls } from './stage/zoom-controls';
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
stage.tabIndex = -1; // the day popover hands focus back here (day cells are not focusable)
app.append(stage);

let doc = createDefaultDocument(new Date().getFullYear());

/** The open click-a-day popover, if any, and its day. */
let popover: { date: string; handle: DayPopoverHandle } | null = null;

function closePopover(): void {
  popover?.handle.close();
}

function setStatus(message: string): void {
  status = message;
  editor?.setStatus(message);
}

const ZOOM_KEY = 'yearwall:ui:zoom';
const DRAG_THRESHOLD_PX = 4;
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
    localStorage.setItem(ZOOM_KEY, zoom === 'fit' ? 'fit' : String(Math.round(zoom)));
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
  actual: () => setZoom(100),
});

const paperReadout = mountPaperReadout(stage);

/** Scales the poster (transform + margins keep the scroll area equal to the scaled size). */
function applyZoom(): void {
  const poster = stage.querySelector<HTMLElement>('.poster');
  if (!poster) return;
  const pxPerMm = CSS_PX_PER_INCH / MM_PER_INCH;
  const w = parseFloat(poster.style.getPropertyValue('--sheet-w')) * pxPerMm;
  const h = parseFloat(poster.style.getPropertyValue('--sheet-h')) * pxPerMm;
  const pad = stagePadding();
  const availW = Math.max(stage.clientWidth - pad.x * 2 - 1, 100);
  const availH = Math.max(stage.clientHeight - pad.y * 2 - 1, 100);
  // Fit keeps the poster clear of the zoom toolbar that floats over the bottom of the stage.
  const fitH = zoom === 'fit' ? Math.max(availH - toolbarReserve(), 100) : availH;
  const fitScale = Math.min(availW / w, fitH / h, 1);
  scale = zoom === 'fit' ? fitScale : zoom / 100;
  poster.style.transformOrigin = 'top left';
  poster.style.transform = `scale(${scale})`;
  poster.style.setProperty('--stage-scale', String(scale)); // keeps the click-a-day mark 2px on screen
  // Centre when smaller than the stage; margin 0 when larger, so the top-left stays reachable.
  const spareX = Math.max(0, (availW - w * scale) / 2);
  const spareY = Math.max(0, (fitH - h * scale) / 2);
  poster.style.marginLeft = `${spareX}px`;
  poster.style.marginTop = `${spareY}px`;
  poster.style.marginBottom = `${h * scale - h}px`;
  poster.style.marginRight = `${w * scale - w}px`;
  stage.classList.toggle('sheet-stage--pannable', w * scale > availW + 2 || h * scale > availH + 2);
  zoomControls.setPercent(scale * 100, zoom === 'fit');
}

/** Changes the zoom, keeping the content point under (pointerX, pointerY) fixed; defaults to the stage centre. */
function setZoom(next: ZoomSetting, pointer?: { x: number; y: number }): void {
  const oldScale = scale;
  zoom = next;
  writeZoom();
  applyZoom();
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
  writeZoom();
}

function renderStage(): void {
  applyPageRule(doc);
  paperReadout.update(doc);
  const { scrollLeft, scrollTop } = stage;
  const poster = renderPoster(doc, todayIso());
  const old = stage.querySelector('.poster');
  if (old) old.replaceWith(poster);
  else stage.prepend(poster);
  applyZoom();
  stage.scrollLeft = scrollLeft;
  stage.scrollTop = scrollTop;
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
    () => printPoster(doc),
    (split) => printSet(doc, split, todayIso()),
    (file) => void importBackup(file),
  );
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
/** Clicks on interactive poster bits (tick, delete). Runs as a DocUpdate, so it never overwrites newer edits. */
stage.addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target.closest<HTMLElement>('.poster [data-action]') : null;
  const action = target?.dataset['action'];
  if (!target || !action) return;
  const id = target.dataset['id'];
  const quarter = target.dataset['quarter'];
  e.stopImmediatePropagation(); // not a click-a-day
  e.preventDefault(); // the document decides the checkbox state, not the browser
  let selector = `.poster [data-action="${action}"]`;
  if (action === 'habit-toggle' && quarter) {
    const today = todayIso();
    onChange((d) => (d.plan.tracking && today.startsWith(`${d.year}-`) ? toggleHabitDay(d, quarterOf(today), today) : d));
    selector += `[data-quarter="${CSS.escape(quarter)}"]`;
  } else if (id && action === 'todo-toggle') {
    onChange((d) => toggleTodo(d, id));
    selector += `[data-id="${CSS.escape(id)}"]`;
  } else if (id && action === 'todo-delete') {
    const ids = [...stage.querySelectorAll<HTMLElement>('.poster .todo__check')].map((box) => box.dataset['id'] ?? '');
    onChange((d) => removeTodo(d, id));
    const target = focusAfterDelete(ids, id);
    const next = target.kind === 'item' ? stage.querySelector<HTMLElement>(`.poster .todo__check[data-id="${CSS.escape(target.id)}"]`) : null;
    (next ?? stage.querySelector<HTMLElement>('.poster .block--todo .block__title'))?.focus();
    return;
  } else return;
  stage.querySelector<HTMLElement>(selector)?.focus();
});
/** Click-a-day: opens the quick-add popover; the open day again closes it, another day moves it. */
stage.addEventListener('click', (e) => {
  const cell = e.target instanceof Element ? e.target.closest<HTMLElement>('.poster .year-grid__cell[data-date], .poster .week-grid__cell[data-date]') : null;
  const date = cell?.dataset['date'];
  if (!date) return;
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
  if (e.key === '+' || e.key === '=') setZoom(nextZoom(scale * 100, 1));
  else if (e.key === '-') setZoom(nextZoom(scale * 100, -1));
  else if (e.key === '0') setZoom('fit');
  else if (e.key === '1') setZoom(100);
});

window.addEventListener('resize', () => {
  applyZoom();
  popover?.handle.reposition();
});

void switchYear(doc.year, false);
