import { beforeEach, describe, expect, it, vi } from 'vitest';
import { startFirstVisitTour, startTour, TOUR_KEY, TOUR_STEPS, type TourHandle, type TourStep } from '../../src/editor/tour';
import type { TabId } from '../../src/editor/tabs';

const STEPS: TourStep[] = [
  { target: '#one', title: 'One', body: 'First body.' },
  { target: '#two', tab: 'content', title: 'Two', body: 'Second body.' },
  { target: '#three', tab: 'export', title: 'Three', body: 'Third body.' },
];

/** Every tour a test starts, stopped before the next test so no stale window listener lingers. */
const running: TourHandle[] = [];

function setup(steps: TourStep[] = STEPS) {
  const onDone = vi.fn();
  const showTab = vi.fn<(id: TabId) => void>();
  const handle = startTour(steps, { onDone, showTab });
  running.push(handle);
  const card = () => document.querySelector<HTMLElement>('.tour__card');
  const button = (name: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('.tour__card button')].find((b) => b.textContent === name && !b.hidden);
  const title = () => card()?.querySelector('.tour__title')?.textContent;
  return { handle, onDone, showTab, card, button, title };
}

const press = (key: string, target: EventTarget = document.activeElement ?? document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

describe('startTour', () => {
  beforeEach(() => {
    running.splice(0).forEach((h) => h.stop());
    document.body.innerHTML = '<div id="one"></div><div id="two"></div><div id="three"></div><input id="field">';
    localStorage.clear();
  });

  it('starts at step 1 as a labelled dialog, focus on Next and no Back', () => {
    const { card, button, title } = setup();
    expect(card()?.getAttribute('role')).toBe('dialog');
    const labelledBy = card()?.getAttribute('aria-labelledby') ?? '';
    expect(document.getElementById(labelledBy)?.textContent).toBe('One');
    expect(title()).toBe('One');
    expect(card()?.textContent).toContain('Step 1 of 3');
    expect(button('Back')).toBeUndefined();
    expect(document.activeElement).toBe(button('Next'));
    expect(button('Skip tour')).toBeDefined();
    expect(document.querySelector('.tour__ring')).not.toBeNull();
  });

  it('Next and Back move between steps; the last step says Done', () => {
    const { button, title, card } = setup();
    button('Next')?.click();
    expect(title()).toBe('Two');
    expect(card()?.textContent).toContain('Step 2 of 3');
    button('Back')?.click();
    expect(title()).toBe('One');
    button('Next')?.click();
    button('Next')?.click();
    expect(title()).toBe('Three');
    expect(button('Next')).toBeUndefined();
    expect(button('Done')).toBeDefined();
  });

  it('a step with a tab calls showTab', () => {
    const { button, showTab } = setup();
    expect(showTab).not.toHaveBeenCalled();
    button('Next')?.click();
    expect(showTab).toHaveBeenLastCalledWith('content');
  });

  it('Skip calls onDone, stores done and removes the card', () => {
    const { button, onDone, card } = setup();
    button('Skip tour')?.click();
    expect(onDone).toHaveBeenCalledOnce();
    expect(localStorage.getItem(TOUR_KEY)).toBe('done');
    expect(card()).toBeNull();
    expect(document.querySelector('.tour')).toBeNull();
  });

  it('Done on the last step calls onDone and stores done', () => {
    const { button, onDone } = setup();
    button('Next')?.click();
    button('Next')?.click();
    button('Done')?.click();
    expect(onDone).toHaveBeenCalledOnce();
    expect(localStorage.getItem(TOUR_KEY)).toBe('done');
  });

  it('Escape skips the tour', () => {
    const { onDone, card } = setup();
    press('Escape');
    expect(onDone).toHaveBeenCalledOnce();
    expect(localStorage.getItem(TOUR_KEY)).toBe('done');
    expect(card()).toBeNull();
  });

  it('Escape already handled by another overlay does not skip the tour', () => {
    const { onDone, card } = setup();
    const field = document.querySelector<HTMLInputElement>('#field');
    field?.addEventListener('keydown', (e) => e.preventDefault());
    press('Escape', field ?? document.body);
    expect(onDone).not.toHaveBeenCalled();
    expect(card()).not.toBeNull();
  });

  it('never moves focus away from a field the user types in', () => {
    const { button } = setup();
    const field = document.querySelector<HTMLInputElement>('#field');
    field?.focus();
    button('Next')?.click(); // a click does not focus in happy-dom; the step change itself must not steal focus
    expect(document.activeElement).toBe(field);
  });

  it('returns focus to the opener at the end', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const { button } = setup();
    expect(document.activeElement).toBe(button('Next'));
    button('Skip tour')?.focus();
    button('Skip tour')?.click();
    expect(document.activeElement).toBe(opener);
  });

  it('an explicit opener gets focus back even when nothing was focused at the start', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    const handle = startTour(STEPS, { onDone: vi.fn(), showTab: vi.fn(), opener });
    running.push(handle);
    const skip = [...document.querySelectorAll<HTMLButtonElement>('.tour__card button')].find((b) => b.textContent === 'Skip tour');
    skip?.focus();
    skip?.click();
    expect(document.activeElement).toBe(opener);
  });

  it('stop removes the tour without storing done', () => {
    const { handle, onDone } = setup();
    handle.stop();
    expect(document.querySelector('.tour')).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    expect(localStorage.getItem(TOUR_KEY)).toBeNull();
  });

  it('a replay starts at step 1', () => {
    const first = setup();
    first.button('Next')?.click();
    first.handle.stop();
    const again = setup();
    expect(again.title()).toBe('One');
  });
});

describe('startFirstVisitTour', () => {
  beforeEach(() => {
    running.splice(0).forEach((h) => h.stop());
    document.body.innerHTML = '';
    localStorage.clear();
    window.innerWidth = 1440;
  });

  const opts = () => ({ onDone: vi.fn(), showTab: vi.fn<(id: TabId) => void>() });

  it('runs on the first visit', () => {
    const handle = startFirstVisitTour(STEPS, opts());
    expect(handle).not.toBeNull();
    if (handle) running.push(handle);
    expect(document.querySelector('.tour__card')).not.toBeNull();
  });

  it('does not steal focus from a field the user already clicked', () => {
    document.body.innerHTML = '<input id="one">';
    const field = document.querySelector<HTMLInputElement>('#one');
    field?.focus();
    const handle = startFirstVisitTour(STEPS, opts());
    if (handle) running.push(handle);
    expect(document.activeElement).toBe(field);
  });

  it('focuses Next on the first visit when nothing is focused', () => {
    const handle = startFirstVisitTour(STEPS, opts());
    if (handle) running.push(handle);
    expect(document.activeElement?.textContent).toBe('Next');
  });

  it('does not run when done is stored', () => {
    localStorage.setItem(TOUR_KEY, 'done');
    expect(startFirstVisitTour(STEPS, opts())).toBeNull();
    expect(document.querySelector('.tour')).toBeNull();
  });

  it('does not run on a window narrower than 700px', () => {
    window.innerWidth = 699;
    expect(startFirstVisitTour(STEPS, opts())).toBeNull();
    expect(document.querySelector('.tour')).toBeNull();
  });
});

describe('TOUR_STEPS', () => {
  it('has the six steps with their tabs', () => {
    expect(TOUR_STEPS.map((s) => s.title)).toEqual(['Welcome', 'Poster tab', 'Add things', 'Click a day', 'Style', 'Print and share']);
    expect(TOUR_STEPS.map((s) => s.tab)).toEqual([undefined, 'poster', 'content', undefined, 'style', 'export']);
  });
});
