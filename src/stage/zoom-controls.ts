export interface ZoomHandlers {
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
  actual: () => void;
}

export interface ZoomControlsHandle {
  setPercent(percent: number, isFit: boolean): void;
}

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

/** Appends the zoom toolbar as a direct child of the stage; poster re-renders never touch it. */
export function mountZoomControls(stage: HTMLElement, handlers: ZoomHandlers): ZoomControlsHandle {
  const bar = document.createElement('div');
  bar.className = 'zoom-controls';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Zoom');

  const readout = document.createElement('span');
  readout.className = 'zoom-controls__readout';
  readout.setAttribute('aria-live', 'polite');

  const fit = button({ label: 'Fit', ariaLabel: 'Fit to screen', onClick: handlers.fit });
  fit.setAttribute('aria-pressed', 'false');

  bar.append(
    button({ label: '−', ariaLabel: 'Zoom out', onClick: handlers.zoomOut }),
    readout,
    button({ label: '+', ariaLabel: 'Zoom in', onClick: handlers.zoomIn }),
    fit,
    button({ label: '100%', title: 'Actual size', onClick: handlers.actual }),
  );
  stage.append(bar);

  return {
    setPercent(percent, isFit) {
      readout.textContent = `${Math.round(percent)}%`;
      fit.setAttribute('aria-pressed', String(isFit));
    },
  };
}
