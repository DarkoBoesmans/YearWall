import './styles/main.css';
import { todayIso } from './core/dates';
import { mountEditor } from './editor/editor';
import { printPoster } from './export/print';
import { createDefaultDocument, touch, type CalendarDocument } from './model/document';
import { renderPoster } from './render/poster';
import { LocalStorageAdapter } from './storage/local-storage';
import type { Storage } from './storage/storage';

const SAVE_ERROR = "Couldn't save. Changes stay until you close this tab.";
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

const stage = document.createElement('div');
stage.className = 'sheet-stage';
app.append(stage);

let doc = createDefaultDocument(new Date().getFullYear());

function setStatus(message: string): void {
  const node = app.querySelector('.editor__status');
  if (node) node.textContent = message;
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
  stage.replaceChildren(renderPoster(doc, todayIso()));
  fitPoster();
}

async function loadYear(year: number): Promise<CalendarDocument> {
  try {
    return (await storage?.load(year)) ?? createDefaultDocument(year);
  } catch {
    setStatus(SAVE_ERROR);
    return createDefaultDocument(year);
  }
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
  mountEditor(app, doc, onChange, () => printPoster(doc));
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

async function switchYear(year: number): Promise<void> {
  doc = await loadYear(year);
  mount();
  renderStage();
  const yearInput = app.querySelector<HTMLInputElement>('[name=year]');
  yearInput?.focus();
}

window.addEventListener('resize', fitPoster);

void (async () => {
  doc = await loadYear(doc.year);
  mount();
  renderStage();
})();
