import './styles/main.css';
import { todayIso } from './core/dates';
import { mountEditor, type EditorHandle } from './editor/editor';
import { applyPageRule, printPoster } from './export/print';
import { createDefaultDocument, touch, type CalendarDocument } from './model/document';
import { createYearFrom, pickPreviousYear } from './model/new-year';
import { renderPoster } from './render/poster';
import { LocalStorageAdapter } from './storage/local-storage';
import type { Storage } from './storage/storage';

const SAVE_ERROR = "Couldn't save. Changes stay until you close this tab.";
const CORRUPT_NOTICE = "Saved data couldn't be read; a backup was kept.";
const STAGE_PADDING_PX = 16;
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
app.append(stage);

let doc = createDefaultDocument(new Date().getFullYear());

function setStatus(message: string): void {
  status = message;
  editor?.setStatus(message);
}

function fitPoster(): void {
  const poster = stage.querySelector<HTMLElement>('.poster');
  if (!poster) return;
  const pxPerMm = CSS_PX_PER_INCH / MM_PER_INCH;
  const w = parseFloat(poster.style.getPropertyValue('--page-w')) * pxPerMm;
  const h = parseFloat(poster.style.getPropertyValue('--page-h')) * pxPerMm;
  const availW = Math.max(stage.clientWidth - STAGE_PADDING_PX * 2, 100);
  const availH = Math.max(window.innerHeight - STAGE_PADDING_PX * 2, 100);
  const scale = Math.min(availW / w, availH / h, 1);
  poster.style.transformOrigin = 'top left';
  poster.style.transform = `scale(${scale})`;
  poster.style.marginBottom = `${h * scale - h}px`;
  poster.style.marginRight = `${w * scale - w}px`;
}

function renderStage(): void {
  applyPageRule(doc);
  stage.replaceChildren(renderPoster(doc, todayIso()));
  fitPoster();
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
  editor = mountEditor(app, doc, onChange, () => printPoster(doc));
  editor.setStatus(status);
}

function onChange(next: CalendarDocument): void {
  if (next.year !== doc.year) {
    void switchYear(next.year);
    return;
  }
  doc = touch(next);
  renderStage();
  void persist(doc);
}

async function switchYear(year: number, refocus = true): Promise<void> {
  const token = ++loadToken;
  const loaded = await loadYear(year);
  if (token !== loadToken) return; // a newer year was requested meanwhile
  doc = loaded;
  mount();
  renderStage();
  if (refocus) app.querySelector<HTMLInputElement>('[name=year]')?.focus();
}

// Cells are re-rendered on every change, so listen once on the stage.
stage.addEventListener('click', (e) => {
  const cell = e.target instanceof Element ? e.target.closest<HTMLElement>('.year-grid__cell[data-date]') : null;
  if (cell?.dataset['date']) editor?.focusDate(cell.dataset['date']);
});

window.addEventListener('resize', fitPoster);

void switchYear(doc.year, false);
