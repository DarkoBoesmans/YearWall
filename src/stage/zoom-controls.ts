export interface ZoomHandlers {
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
  all: () => void;
  actual: () => void;
}

export interface ZoomControlsHandle {
  /** `active` is the pressed fit mode, if any; the All button shows only in the overview. */
  setPercent(percent: number, active: 'fit' | 'all' | null, overview: boolean): void;
  /** Hides the mouse hint for good (the caller remembers that it was seen). */
  hideHint(): void;
}

export const STAGE_HINT = 'Scroll to zoom · drag to move';

interface ButtonOptions {
  label: string;
  ariaLabel?: string;
  title?: string;
  onClick: () => void;
}

function button({ label, ariaLabel, title, onClick }: ButtonOptions): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'zoom-controls__button';
  b.textContent = label;
  if (ariaLabel) b.setAttribute('aria-label', ariaLabel);
  if (title) b.title = title; // the visible text is the accessible name
  b.addEventListener('click', onClick);
  return b;
}

/** Appends the zoom toolbar as a direct child of the stage; poster re-renders never touch it.
 *  `showHint` adds a quiet "scroll to zoom" line in front of the buttons until the first wheel or drag. */
export function mountZoomControls(stage: HTMLElement, handlers: ZoomHandlers, showHint = false): ZoomControlsHandle {
  const bar = document.createElement('div');
  bar.className = 'zoom-controls';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Zoom');

  const readout = document.createElement('span');
  readout.className = 'zoom-controls__readout';
  readout.setAttribute('aria-live', 'polite');

  const fit = button({ label: 'Fit', ariaLabel: 'Fit to screen', onClick: handlers.fit });
  fit.setAttribute('aria-pressed', 'false');
  const all = button({ label: 'All', ariaLabel: 'Show all sheets', onClick: handlers.all });
  all.setAttribute('aria-pressed', 'false');
  all.hidden = true;

  const hint = document.createElement('span');
  hint.className = 'zoom-controls__hint';
  hint.textContent = STAGE_HINT;
  hint.hidden = !showHint;

  bar.append(
    hint,
    button({ label: '−', ariaLabel: 'Zoom out', onClick: handlers.zoomOut }),
    readout,
    button({ label: '+', ariaLabel: 'Zoom in', onClick: handlers.zoomIn }),
    fit,
    all,
    button({ label: '100%', title: 'Actual size', onClick: handlers.actual }),
  );
  stage.append(bar);

  return {
    setPercent(percent, active, overview) {
      readout.textContent = `${Math.round(percent)}%`;
      fit.setAttribute('aria-pressed', String(active === 'fit'));
      all.hidden = !overview;
      all.setAttribute('aria-pressed', String(active === 'all'));
    },
    hideHint() {
      hint.hidden = true;
    },
  };
}
