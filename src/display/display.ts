import { todayIso } from '../core/dates';
import { MAX_YEAR, MIN_YEAR, createDefaultDocument, type CalendarDocument } from '../model/document';
import { renderPoster } from '../render/poster';
import { DOC_PREFIX } from '../storage/local-storage';
import type { Storage } from '../storage/storage';
import { themeVars } from '../themes/theme';

export const CURSOR_IDLE_MS = 3000;
const WAKE_EVENTS = ['mousemove', 'touchstart', 'keydown'] as const;
const MM_PER_INCH = 25.4;
const CSS_PX_PER_INCH = 96;
/** Margin after midnight so the new day is certainly reached when the timer fires. */
const MIDNIGHT_SLACK_MS = 1000;
/** Safety net for a midnight timer that fired late (sleep, throttled tab). */
const CHECK_INTERVAL_MS = 60_000;

export interface DisplayOptions {
  year?: number;
  now?: () => Date;
  win?: Window;
}

/** The `year` URL parameter: a whole year the document supports, else undefined. */
export function parseDisplayYear(value: string | null): number | undefined {
  const year = Number(value);
  return value !== null && value !== '' && Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR
    ? year
    : undefined;
}

/** `…?mode=display&year=2026`: the wall view of one year; without a year it follows the current one. */
export function displayUrl(base: string, year?: number): string {
  const url = new URL(base);
  url.searchParams.set('mode', 'display');
  if (year === undefined) url.searchParams.delete('year');
  else url.searchParams.set('year', String(year));
  return url.toString();
}

function msUntilMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(next.getTime() - now.getTime(), 0) + MIDNIGHT_SLACK_MS;
}

/** Read-only wall view: the poster fitted to the viewport, kept current without a reload. */
export function startDisplay(
  root: HTMLElement,
  storage: Storage | null,
  opts: DisplayOptions = {},
): { stop(): void } {
  const win = opts.win ?? window;
  const now = opts.now ?? (() => new Date());
  let year = opts.year ?? now().getFullYear();

  const screen = document.createElement('div');
  screen.className = 'display';
  root.replaceChildren(screen);

  let doc: CalendarDocument = createDefaultDocument(year);
  let token = 0;
  let stopped = false;
  let shownDay = '';
  let midnightTimer: number | undefined;
  let idleTimer: number | undefined;

  function fit(poster: HTMLElement): void {
    const pxPerMm = CSS_PX_PER_INCH / MM_PER_INCH;
    const w = parseFloat(poster.style.getPropertyValue('--sheet-w')) * pxPerMm;
    const h = parseFloat(poster.style.getPropertyValue('--sheet-h')) * pxPerMm;
    const scale = Math.min(win.innerWidth / w, win.innerHeight / h);
    poster.style.left = `${Math.round((win.innerWidth - w * scale) / 2)}px`;
    poster.style.top = `${Math.round((win.innerHeight - h * scale) / 2)}px`;
    poster.style.transform = `scale(${scale})`;
  }

  function render(): void {
    // No bleed and no crop marks: the wall shows the finished page. Same hide rule as the PNG wallpaper.
    const plain: CalendarDocument = {
      ...doc,
      poster: { ...doc.poster, bleed: { ...doc.poster.bleed, enabled: false }, cropMarks: false },
    };
    shownDay = todayIso(now());
    const poster = renderPoster(plain, shownDay);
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
      if (!stopped && mine === token) render(); // unreadable: keep showing what we have
      return;
    }
    if (stopped || mine !== token) return;
    if (loaded === null && storage?.lastLoadWasCorrupt) {
      render(); // unreadable or from a newer version: keep the last good doc
      return;
    }
    doc = loaded ?? createDefaultDocument(year); // deleted elsewhere: show a fresh year, not a stale one
    render();
  }

  /** Moves today (and, without a fixed year, the year) forward; timers can fire late after sleep. */
  function checkDate(): void {
    if (todayIso(now()) === shownDay) return; // the 60 s check and visibility wake-ups usually find nothing new
    const current = now().getFullYear();
    if (opts.year === undefined && current !== year) {
      year = current; // New Year's night on a wall screen without a fixed year
      doc = createDefaultDocument(year);
      void load();
    }
    render();
  }

  function scheduleMidnight(): void {
    win.clearTimeout(midnightTimer);
    midnightTimer = win.setTimeout(() => {
      checkDate();
      scheduleMidnight();
    }, msUntilMidnight(now()));
  }

  function onVisible(): void {
    if (document.visibilityState === 'visible') checkDate();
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
  document.addEventListener('visibilitychange', onVisible);
  const checkTimer = win.setInterval(checkDate, CHECK_INTERVAL_MS);
  for (const type of WAKE_EVENTS) win.addEventListener(type, armIdle);
  void load();
  scheduleMidnight();
  armIdle();

  return {
    stop() {
      stopped = true;
      win.removeEventListener('storage', onStorage);
      win.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisible);
      win.clearInterval(checkTimer);
      for (const type of WAKE_EVENTS) win.removeEventListener(type, armIdle);
      win.clearTimeout(midnightTimer);
      win.clearTimeout(idleTimer);
      screen.remove();
    },
  };
}
