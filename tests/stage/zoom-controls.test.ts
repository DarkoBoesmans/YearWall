import { describe, expect, it, vi } from 'vitest';
import { mountZoomControls } from '../../src/stage/zoom-controls';

function setup() {
  const stage = document.createElement('div');
  const handlers = { zoomIn: vi.fn(), zoomOut: vi.fn(), fit: vi.fn(), all: vi.fn(), actual: vi.fn() };
  const controls = mountZoomControls(stage, handlers);
  const btn = (label: string) => stage.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const actual = () => stage.querySelector<HTMLButtonElement>('button[title="Actual size"]');
  return { stage, handlers, controls, btn, actual };
}

describe('mountZoomControls', () => {
  it('renders five labelled buttons as a direct child of the stage', () => {
    const { stage, btn, actual } = setup();
    const bar = stage.querySelector('.zoom-controls');
    expect(bar?.parentElement).toBe(stage);
    expect(stage.querySelectorAll('button')).toHaveLength(5);
    expect(btn('Zoom out')?.textContent).toBe('−');
    expect(btn('Zoom in')?.textContent).toBe('+');
    expect(btn('Fit to screen')?.textContent).toBe('Fit');
    expect(actual()?.textContent).toBe('100%');
    expect(btn('Show all sheets')?.textContent).toBe('All');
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
    btn('Show all sheets')?.click();
    actual()?.click();
    expect(handlers.all).toHaveBeenCalledOnce();
    expect(handlers.zoomOut).toHaveBeenCalledOnce();
    expect(handlers.zoomIn).toHaveBeenCalledOnce();
    expect(handlers.fit).toHaveBeenCalledOnce();
    expect(handlers.actual).toHaveBeenCalledOnce();
  });

  it('shows the rounded percent and marks Fit pressed', () => {
    const { stage, controls, btn } = setup();
    controls.setPercent(34.5, 'fit', false);
    expect(stage.querySelector('.zoom-controls__readout')?.textContent).toBe('35%');
    expect(btn('Fit to screen')?.getAttribute('aria-pressed')).toBe('true');
    controls.setPercent(150, null, false);
    expect(stage.querySelector('.zoom-controls__readout')?.textContent).toBe('150%');
    expect(btn('Fit to screen')?.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows All only in the overview and marks the active mode', () => {
    const { controls, btn } = setup();
    expect(btn('Show all sheets')?.hidden).toBe(true);
    controls.setPercent(20, 'all', true);
    expect(btn('Show all sheets')?.hidden).toBe(false);
    expect(btn('Show all sheets')?.getAttribute('aria-pressed')).toBe('true');
    expect(btn('Fit to screen')?.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows the mouse hint only when asked, until hidden', () => {
    const { stage } = setup();
    expect(stage.querySelector<HTMLElement>('.zoom-controls__hint')?.hidden).toBe(true);
    const other = document.createElement('div');
    const controls = mountZoomControls(other, { zoomIn: vi.fn(), zoomOut: vi.fn(), fit: vi.fn(), all: vi.fn(), actual: vi.fn() }, true);
    const hint = other.querySelector<HTMLElement>('.zoom-controls__hint');
    expect(hint?.hidden).toBe(false);
    expect(hint?.textContent).toBe('Scroll to zoom · drag to move');
    controls.hideHint();
    expect(hint?.hidden).toBe(true);
  });
});
