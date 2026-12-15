import { describe, expect, it, vi } from 'vitest';
import { mountZoomControls } from '../../src/stage/zoom-controls';

function setup() {
  const stage = document.createElement('div');
  const handlers = { zoomIn: vi.fn(), zoomOut: vi.fn(), fit: vi.fn(), actual: vi.fn() };
  const controls = mountZoomControls(stage, handlers);
  const btn = (label: string) => stage.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const actual = () => stage.querySelector<HTMLButtonElement>('button[title="Actual size"]');
  return { stage, handlers, controls, btn, actual };
}

describe('mountZoomControls', () => {
  it('renders four labelled buttons as a direct child of the stage', () => {
    const { stage, btn, actual } = setup();
    const bar = stage.querySelector('.zoom-controls');
    expect(bar?.parentElement).toBe(stage);
    expect(stage.querySelectorAll('button')).toHaveLength(4);
    expect(btn('Zoom out')?.textContent).toBe('−');
    expect(btn('Zoom in')?.textContent).toBe('+');
    expect(btn('Fit to screen')?.textContent).toBe('Fit');
    expect(actual()?.textContent).toBe('100%');
  });

  it('is a labelled group and announces the readout politely', () => {
    const { stage } = setup();
    const bar = stage.querySelector('.zoom-controls');
    expect(bar?.getAttribute('role')).toBe('group');
    expect(bar?.getAttribute('aria-label')).toBe('Zoom');
    expect(stage.querySelector('.zoom-controls__readout')?.getAttribute('aria-live')).toBe('polite');
  });

  it('calls the handlers', () => {
    const { handlers, btn, actual } = setup();
    btn('Zoom out')?.click();
    btn('Zoom in')?.click();
    btn('Fit to screen')?.click();
    actual()?.click();
    expect(handlers.zoomOut).toHaveBeenCalledOnce();
    expect(handlers.zoomIn).toHaveBeenCalledOnce();
    expect(handlers.fit).toHaveBeenCalledOnce();
    expect(handlers.actual).toHaveBeenCalledOnce();
  });

  it('shows the rounded percent and marks Fit pressed', () => {
    const { stage, controls, btn } = setup();
    controls.setPercent(34.5, true);
    expect(stage.querySelector('.zoom-controls__readout')?.textContent).toBe('35%');
    expect(btn('Fit to screen')?.getAttribute('aria-pressed')).toBe('true');
    controls.setPercent(150, false);
    expect(stage.querySelector('.zoom-controls__readout')?.textContent).toBe('150%');
    expect(btn('Fit to screen')?.getAttribute('aria-pressed')).toBe('false');
  });
});
