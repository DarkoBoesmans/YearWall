import { todayIso } from '../core/dates';
import { createDefaultDocument, type CalendarDocument } from '../model/document';
import { renderPoster } from '../render/poster';
import { DOC_PREFIX } from '../storage/local-storage';
import type { Storage } from '../storage/storage';
import { themeVars } from '../themes/theme';

export const CURSOR_IDLE_MS = 3000;
const MM_PER_INCH = 25.4;
const CSS_PX_PER_INCH = 96;
/** Margin after midnight so the new day is certainly reached when the timer fires. */
const MIDNIGHT_SLACK_MS = 1000;

export interface DisplayOptions {
  year?: number;
  now?: () => Date;
  win?: Window;
}

/** `…?mode=display&year=2026`: the wall view of one year. */
export function displayUrl(base: string, year: number): string {
  const url = new URL(base);
  url.searchParams.set('mode', 'display');
  url.searchParams.set('year', String(year));
  return url.toString();
}

function msUntilMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(next.getTime() - now.getTime(), 0) + MIDNIGHT_SLACK_MS;
}

/** Read-only wall view: the poster fitted to the viewport, kept current without a reload. */
export function startDisplay(root: HTMLElement, storage: Storage | null, opts: DisplayOptions = {}): { stop(): void } {
  const win = opts.win ?? window;
  const now = opts.now ?? (() => new Date());
  const year = opts.year ?? now().getFullYear();

  const screen = document.createElement('div');
  screen.className = 'display';
  root.replaceChildren(screen);

  let doc: CalendarDocument = createDefaultDocument(year);
  let token = 0;
  let stopped = false;
  let midnightTimer: number | undefined;
  let idleTimer: number | undefined;

  function fit(poster: HTMLElement): void {
    const pxPerMm = CSS_PX_PER_INCH / MM_PER_INCH;
    const w = parseFloat(poster.style.getPropertyValue('--sheet-w')) * pxPerMm;
    const h = parseFloat(poster.style.getPropertyValue('--sheet-h')) * pxPerMm;
    const scale = Math.min(win.innerWidth / w, win.innerHeight / h);
    poster.style.left = `${(win.innerWidth - w * scale) / 2}px`;
    poster.style.top = `${(win.innerHeight - h * scale) / 2}px`;
    poster.style.transform = `scale(${scale})`;
  }

  function render(): void {
    // No bleed and no crop marks: the wall shows the finished page. Same hide rule as the PNG wallpaper.
    const plain: CalendarDocument = { ...doc, poster: { ...doc.poster, bleed: { ...doc.poster.bleed, enabled: false }, cropMarks: false } };
    const poster = renderPoster(plain, todayIso(now()));
    poster.classList.add('poster--capture', 'display__poster');
    screen.style.background = themeVars(plain.theme)['--color-paper'] ?? '#ffffff';
    screen.replaceChildren(poster);
    fit(poster);
  }

  async function load(): Promise<void> {
    const mine = ++token;
    let loaded: CalendarDocument | null;
    try {
      loaded = (await storage?.load(year)) ?? null;
    } catch {
      loaded = null; // keep showing what we have
    }
    if (stopped || mine !== token) return;
    if (loaded) doc = loaded;
    render();
  }

  function scheduleMidnight(): void {
    win.clearTimeout(midnightTimer);
    midnightTimer = win.setTimeout(() => {
      render();
      scheduleMidnight();
    }, msUntilMidnight(now()));
  }

  function onStorage(e: StorageEvent): void {
    if (e.key === null || e.key === DOC_PREFIX + year) void load();
  }

  function onResize(): void {
    const poster = screen.querySelector<HTMLElement>('.poster');
    if (poster) fit(poster);
  }

  function armIdle(): void {
    screen.classList.remove('display--idle');
    win.clearTimeout(idleTimer);
    idleTimer = win.setTimeout(() => screen.classList.add('display--idle'), CURSOR_IDLE_MS);
  }

  win.addEventListener('storage', onStorage);
  win.addEventListener('resize', onResize);
  win.addEventListener('mousemove', armIdle);
  void load();
  scheduleMidnight();
  armIdle();

  return {
    stop() {
      stopped = true;
      win.removeEventListener('storage', onStorage);
      win.removeEventListener('resize', onResize);
      win.removeEventListener('mousemove', armIdle);
      win.clearTimeout(midnightTimer);
      win.clearTimeout(idleTimer);
      screen.remove();
    },
  };
}
