import type { TabId } from './tabs';

/** UI-only: 'done' once the tour was skipped or finished. */
export const TOUR_KEY = 'yearwall:ui:tour';
/** Below this window width the tour never shows (and the Tour button is hidden in CSS). */
export const TOUR_MIN_WIDTH = 700;

export interface TourStep {
  /** CSS selector of the element the step points at; the first match is used. */
  target: string;
  /** Opens this editor tab before the step shows. */
  tab?: TabId;
  title: string;
  body: string;
}

export interface TourOptions {
  /** Called after Skip, Escape or Done (not after `stop()`). */
  onDone(): void;
  showTab(id: TabId): void;
  /** Gets focus back at Skip, Done and Escape. Defaults to the focused element at the start (Safari/Firefox don't focus a clicked button). */
  opener?: HTMLElement | null;
  /** Focus Next at the start only when nothing is focused (the first-visit start must not steal a clicked field). */
  focusNextIfIdle?: boolean;
}

export interface TourHandle {
  /** Removes the tour without marking it done. */
  stop(): void;
}

export const TOUR_STEPS: readonly TourStep[] = [
  { target: '.sheet-stage', title: 'Welcome', body: 'This is your poster. Everything you change on the left shows here right away.' },
  { target: '[role=tab][id$=poster]', tab: 'poster', title: 'Poster tab', body: 'Year, title, period and paper size live here.' },
  {
    target: '[data-tour=add]',
    tab: 'content',
    title: 'Add things',
    body: 'Add birthdays, trips, events and to-dos. Holidays and school holidays are switched on and off further down.',
  },
  {
    target: '.sheet-stage > .poster [data-date], .sheet-set__item--current > .poster [data-date]',
    title: 'Click a day',
    body: 'Or click any day on the poster to add something to it.',
  },
  { target: '[role=tab][id$=style]', tab: 'style', title: 'Style', body: 'Pick a style for the whole sheet, then its colours.' },
  {
    target: '[role=tab][id$=export]',
    tab: 'export',
    title: 'Print and share',
    body: 'Print up to A1, make a wallpaper, back up your calendar or open the wall-screen view.',
  },
];

/** Space between the ring and the card, and the card's margin from the window edge (px). */
const GAP = 16;
/** Ring outline width plus offset (px): the ring is drawn this far outside its box. */
const RING_OUTSET = 6;

function markDone(): void {
  try {
    localStorage.setItem(TOUR_KEY, 'done');
  } catch {
    // storage blocked: the tour shows again next visit
  }
}

function isDone(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === 'done';
  } catch {
    return true; // storage blocked: never nag on every visit
  }
}

const wideEnough = (): boolean => window.innerWidth >= TOUR_MIN_WIDTH;

/** The first-visit start: runs only when the tour is not done yet and the window is wide enough. */
export function startFirstVisitTour(steps: readonly TourStep[], opts: TourOptions): TourHandle | null {
  if (isDone() || !wideEnough()) return null;
  return startTour(steps, { ...opts, focusNextIfIdle: true });
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(text: string, quiet: boolean): HTMLButtonElement {
  const node = el('button', `editor__button${quiet ? ' editor__button--quiet' : ''}`, text);
  node.type = 'button';
  return node;
}

/**
 * A non-modal step-by-step tour: a dialog card next to each step's target, which gets a highlight ring.
 * Nothing is dimmed and focus is moved only at the start and at the end, so typing elsewhere keeps working.
 */
export function startTour(steps: readonly TourStep[], opts: TourOptions): TourHandle {
  const opener =
    opts.opener ?? (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null);
  let index = 0;
  let running = true;

  const root = el('div', 'tour');
  const ring = el('div', 'tour__ring');
  ring.setAttribute('aria-hidden', 'true');
  const card = el('div', 'tour__card');
  card.setAttribute('role', 'dialog');
  const count = el('p', 'tour__count');
  const title = el('h2', 'tour__title');
  title.id = 'tour-title';
  const body = el('p', 'tour__body');
  body.id = 'tour-body';
  card.setAttribute('aria-labelledby', title.id);
  card.setAttribute('aria-describedby', body.id);
  const skip = button('Skip tour', true);
  skip.classList.add('tour__skip');
  const back = button('Back', true);
  const next = button('Next', false);
  const nav = el('div', 'tour__nav');
  nav.append(back, next);
  const actions = el('div', 'tour__actions');
  actions.append(skip, nav);
  card.append(count, title, body, actions);
  root.append(ring, card);

  const target = (): HTMLElement | null => {
    const step = steps[index];
    return step ? document.querySelector<HTMLElement>(step.target) : null;
  };

  /** Puts the ring around the target (clipped to the window) and the card beside it without covering it. */
  const place = () => {
    if (!running) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const node = target();
    const box = node?.getBoundingClientRect();
    if (!box || (box.width === 0 && box.height === 0)) {
      ring.hidden = true;
      card.style.left = `${Math.max(GAP, (vw - w) / 2)}px`;
      card.style.top = `${Math.max(GAP, (vh - h) / 2)}px`;
      return;
    }
    // A target that fills the window edge (the stage) keeps its ring on screen.
    const r = {
      left: Math.max(box.left, RING_OUTSET),
      top: Math.max(box.top, RING_OUTSET),
      right: Math.min(box.right, vw - RING_OUTSET),
      bottom: Math.min(box.bottom, vh - RING_OUTSET),
    };
    ring.hidden = false;
    ring.style.left = `${r.left}px`;
    ring.style.top = `${r.top}px`;
    ring.style.width = `${Math.max(0, r.right - r.left)}px`;
    ring.style.height = `${Math.max(0, r.bottom - r.top)}px`;

    const out = RING_OUTSET + GAP;
    const clampX = (x: number) => Math.max(GAP, Math.min(x, vw - GAP - w));
    const clampY = (y: number) => Math.max(GAP, Math.min(y, vh - GAP - h));
    // Beside a target about as tall as the window (the stage), the card sits mid-height instead of over the sidebar header.
    const besideY = clampY(r.bottom - r.top > 0.8 * vh ? (r.top + r.bottom - h) / 2 : r.top);
    const sides = [
      { fits: r.right + out + w <= vw - GAP, x: r.right + out, y: besideY },
      { fits: r.left - out - w >= GAP, x: r.left - out - w, y: besideY },
      { fits: r.bottom + out + h <= vh - GAP, x: clampX(r.left), y: r.bottom + out },
      { fits: r.top - out - h >= GAP, x: clampX(r.left), y: r.top - out - h },
    ];
    // No side has room: the card covers as little as it can from the bottom-right corner.
    const spot = sides.find((s) => s.fits) ?? { x: vw - GAP - w, y: vh - GAP - h };
    card.style.left = `${Math.max(GAP, spot.x)}px`;
    card.style.top = `${Math.max(GAP, spot.y)}px`;
  };

  let frame = 0;
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(place);
  };

  const show = () => {
    const step = steps[index];
    if (!step) return;
    const last = index === steps.length - 1;
    count.textContent = `Step ${index + 1} of ${steps.length}`;
    title.textContent = step.title;
    body.textContent = step.body;
    if (index === 0 && document.activeElement === back) next.focus({ preventScroll: true }); // Back is about to hide
    back.hidden = index === 0;
    next.textContent = last ? 'Done' : 'Next';
    if (step.tab) opts.showTab(step.tab);
    target()?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    place();
  };

  const cleanUp = () => {
    running = false;
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('scroll', schedule, true);
    document.removeEventListener('input', schedule, true);
    document.removeEventListener('click', schedule, true);
    const hadFocus = card.contains(document.activeElement);
    root.remove();
    if (!hadFocus) return; // never take focus from where the user went
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur?.();
  };

  const finish = () => {
    if (!running) return;
    cleanUp();
    markDone();
    opts.onDone();
  };

  /** Registered on window (bubble), so an overlay that handled Escape first (the day popover) has already prevented it. */
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    finish();
  };
  const onResize = () => {
    if (!wideEnough()) stop(); // not done: a wide window next time shows it again
    else place();
  };
  const stop = () => {
    if (running) cleanUp();
  };

  skip.addEventListener('click', finish);
  back.addEventListener('click', () => {
    if (index === 0) return;
    index -= 1;
    show();
  });
  next.addEventListener('click', () => {
    if (index >= steps.length - 1) return finish();
    index += 1;
    show();
  });

  document.body.append(root);
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);
  // The sidebar and stage scroll, and edits re-render the poster: follow the target.
  document.addEventListener('scroll', schedule, true);
  document.addEventListener('input', schedule, true);
  document.addEventListener('click', schedule, true);
  show();
  const active = document.activeElement;
  if (!opts.focusNextIfIdle || !active || active === document.body) next.focus({ preventScroll: true });
  return { stop };
}
