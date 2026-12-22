import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountEditor } from '../../src/editor/editor';
import type { DocUpdate } from '../../src/editor/editor';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';

const bases = new WeakMap<object, CalendarDocument>();

function setup(doc: CalendarDocument = createDefaultDocument(2027)) {
  const root = document.createElement('div');
  document.body.append(root);
  const onChange = vi.fn<(u: DocUpdate) => void>();
  bases.set(onChange, doc);
  const onPrint = vi.fn();
  const editor = mountEditor(root, doc, onChange, onPrint);
  const q = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const type = (el: HTMLInputElement | HTMLSelectElement, value: string) => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  return { root, editor, onChange, onPrint, q, type };
}

/** Applies every emitted update in order to the document the panel was mounted with. */
const last = (fn: ReturnType<typeof vi.fn<(u: DocUpdate) => void>>): CalendarDocument => {
  const base = bases.get(fn);
  if (fn.mock.calls.length === 0 || !base) throw new Error('onChange was not called');
  return fn.mock.calls.reduce((d, [update]) => update(d), base);
};

describe('mountEditor', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('renders a .editor form with the current values', () => {
    const { q } = setup();
    expect(q<HTMLFormElement>('form.editor')).not.toBeNull();
    expect(q<HTMLInputElement>('[name=title]').value).toBe('2027');
    expect(q<HTMLInputElement>('[name=year]').value).toBe('2027');
  });

  it('reports a typed title', () => {
    const { q, type, onChange } = setup();
    type(q<HTMLInputElement>('[name=title]'), 'Our year');
    expect(last(onChange).title).toBe('Our year');
  });

  it('sets cell width to undefined when cleared, a number otherwise', () => {
    const doc = createDefaultDocument(2027);
    doc.layout.cell = { widthMm: 20 };
    const { q, type, onChange } = setup(doc);
    type(q<HTMLInputElement>('[name=cellWidth]'), '');
    expect(last(onChange).layout.cell.widthMm).toBeUndefined();
    type(q<HTMLInputElement>('[name=cellWidth]'), '18');
    expect(last(onChange).layout.cell.widthMm).toBe(18);
    type(q<HTMLInputElement>('[name=cellHeight]'), '0');
    expect(last(onChange).layout.cell.heightMm).toBeUndefined();
  });

  it('updates orientation', () => {
    const { q, onChange } = setup();
    q<HTMLInputElement>('[name=orientation][value=portrait]').click();
    expect(last(onChange).poster.orientation).toBe('portrait');
  });

  it('ignores invalid years and accepts valid ones', () => {
    const { q, type, onChange } = setup();
    type(q<HTMLInputElement>('[name=year]'), '1800');
    type(q<HTMLInputElement>('[name=year]'), '20.5');
    type(q<HTMLInputElement>('[name=year]'), '');
    expect(onChange).not.toHaveBeenCalled();
    type(q<HTMLInputElement>('[name=year]'), '2028');
    expect(last(onChange).year).toBe(2028);
  });

  it('tells the user which browsers print best', () => {
    const { q } = setup();
    expect(q('.export-panel').textContent).toContain('Best in Chrome or Edge. Choose Save as PDF.');
  });

  it('shows the maximum cell size and updates it when the orientation changes', () => {
    const { q, root } = setup();
    const hints = () => [...root.querySelectorAll('.editor__hint')].map((n) => n.textContent);
    const before = hints();
    expect(before).toHaveLength(2);
    expect(before.every((t) => /^Max \d+(\.\d)? mm$/.test(t ?? ''))).toBe(true);
    q<HTMLInputElement>('[name=orientation][value=portrait]').click();
    expect(hints()).not.toEqual(before);
  });

  it('calls onPrint from the Print poster button without submitting', () => {
    const { onPrint } = setup();
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Print poster');
    button?.click();
    expect(onPrint).toHaveBeenCalledTimes(1);
    expect(button?.closest('.export-panel')).not.toBeNull();
  });

  it('shows and clears a status message', () => {
    const { q, editor } = setup();
    expect(q('.editor__status').textContent).toBe('');
    editor.setStatus('Could not save.');
    expect(q('.editor__status').textContent).toBe('Could not save.');
    editor.setStatus('');
    expect(q('.editor__status').textContent).toBe('');
  });

  it('keeps a single editor when mounted again', () => {
    const { root, editor } = setup();
    editor.setStatus('old');
    mountEditor(root, createDefaultDocument(2028), vi.fn(), vi.fn());
    expect(root.querySelectorAll('.editor')).toHaveLength(1);
    expect(root.querySelector('.editor__status')?.textContent).toBe('');
  });

  it('keeps a half-filled Add form when another field is edited', () => {
    const { q, type, onChange } = setup();
    type(q<HTMLInputElement>('[name=eventTitle]'), 'Draft');
    type(q<HTMLInputElement>('[name=title]'), 'New title');
    expect(onChange).toHaveBeenCalled();
    expect(q<HTMLInputElement>('[name=eventTitle]').value).toBe('Draft');
  });

  it('emits updates that keep fields it does not own', () => {
    const { q, type, onChange } = setup();
    type(q<HTMLInputElement>('[name=title]'), 'Mine');
    const [call] = onChange.mock.calls;
    if (!call) throw new Error('no update');
    const live = createDefaultDocument(2027);
    live.events = [{ id: 'e1', kind: 'day', title: 'Added later', categoryId: 'event', date: '2027-02-02' }];
    const next = call[0](live);
    expect(next.title).toBe('Mine');
    expect(next.events).toEqual(live.events);
  });

  it('refresh updates the Max hints', () => {
    const { q, editor } = setup();
    const before = q('.editor__hint').textContent;
    const next = createDefaultDocument(2027);
    next.poster = { ...next.poster, paper: 'A4' };
    editor.refresh(next);
    expect(q('.editor__hint').textContent).not.toBe(before);
    expect(q('.editor__hint').textContent).toMatch(/^Max \d/);
  });

  describe('tabs', () => {
    const panelOf = (root: HTMLElement, sel: string) => root.querySelector(sel)?.closest('[role=tabpanel]')?.id;
    const activeTab = (root: HTMLElement) => root.querySelector('[role=tab][aria-selected=true]')?.textContent;

    it('puts the wordmark above the tablist and the controls in their tabs', () => {
      const { root } = setup();
      const form = root.querySelector('form.editor');
      expect(form?.firstElementChild?.firstElementChild?.matches('h2.editor__heading')).toBe(true);
      expect(form?.querySelector('h1')).toBeNull();
      expect([...root.querySelectorAll('[role=tab]')].map((t) => t.textContent)).toEqual(['Poster', 'Content', 'Style', 'Export']);
      expect(panelOf(root, '[name=year]')).toBe('tabpanel-poster');
      expect(panelOf(root, '[name=periodKind]')).toBe('tabpanel-poster');
      expect(panelOf(root, '[name=paper]')).toBe('tabpanel-poster');
      expect(panelOf(root, '.blocks-panel')).toBe('tabpanel-poster');
      expect(panelOf(root, '.plan-panel')).toBe('tabpanel-content');
      expect(panelOf(root, '[name=notes]')).toBe('tabpanel-content');
      expect(panelOf(root, '[name=eventTitle]')).toBe('tabpanel-content');
      expect(panelOf(root, '.sources-panel')).toBe('tabpanel-content');
      expect(panelOf(root, '.theme-panel')).toBe('tabpanel-style');
      expect(panelOf(root, '.export-panel')).toBe('tabpanel-export');
    });

    it('puts a Tour button next to the wordmark that replays the tour', () => {
      const root = document.createElement('div');
      document.body.append(root);
      const onTour = vi.fn();
      mountEditor(root, createDefaultDocument(2027), vi.fn(), vi.fn(), vi.fn(), vi.fn(), onTour);
      const tour = root.querySelector<HTMLButtonElement>('.editor__heading + button');
      expect(tour?.textContent).toBe('Tour');
      expect(tour?.type).toBe('button');
      tour?.click();
      expect(onTour).toHaveBeenCalledOnce();
      expect(root.querySelector('[data-tour=add]')?.closest('[role=tabpanel]')?.id).toBe('tabpanel-content');
    });

    it('orders the Content tab: Add, This year, To-do, Year plan, Notes, Categories, Holidays, Calendars', () => {
      const { root } = setup();
      const headings = [...root.querySelectorAll('#tabpanel-content .editor__subheading')].map((h) => h.textContent);
      expect(headings).toEqual(['Add', 'This year', 'To-do', 'Year plan', 'Notes', 'Categories', 'Holidays', 'Calendars (iCal)']);
    });

    it('uses two heading levels: serif section headings and small uppercase group labels', () => {
      const { root } = setup();
      const groups = [...root.querySelectorAll('.editor__group')].map((h) => h.textContent);
      expect(groups).toEqual(expect.arrayContaining(['Fine-tune', 'Adventures', 'Habits', 'Show', 'Rename', 'Print set', 'Backup']));
      expect(root.querySelectorAll('summary:not(.editor__group)')).toHaveLength(0);
    });

    it('keeps the cell sizes in a closed Fine-tune details at the end of the Poster tab', () => {
      const { root } = setup();
      const details = root.querySelector<HTMLDetailsElement>('details.editor__details');
      expect(details?.querySelector('summary')?.textContent).toBe('Fine-tune');
      expect(details?.open).toBe(false);
      expect(details?.querySelector('[name=cellWidth]')).not.toBeNull();
      expect(details?.querySelector('[name=cellHeight]')).not.toBeNull();
      expect(details?.parentElement?.lastElementChild).toBe(details);
      expect(panelOf(root, 'details.editor__details')).toBe('tabpanel-poster');
    });

    it('opens on Poster, shows only that panel, and keeps the status outside the panels', () => {
      const { root, editor } = setup();
      expect(activeTab(root)).toBe('Poster');
      const shown = [...root.querySelectorAll<HTMLElement>('[role=tabpanel]')].filter((p) => !p.hidden);
      expect(shown.map((p) => p.id)).toEqual(['tabpanel-poster']);
      const status = root.querySelector('.editor__status');
      expect(status?.closest('[role=tabpanel]')).toBeNull();
      expect(status?.previousElementSibling?.getAttribute('role')).toBe('tablist');
      editor.showTab('export');
      editor.setStatus('Could not save.');
      expect(status?.textContent).toBe('Could not save.');
    });

    it('opens on a stored tab and falls back to Poster for an unknown one', () => {
      localStorage.setItem('yearwall:ui:tab', 'export');
      expect(activeTab(setup().root)).toBe('Export');
      document.body.innerHTML = '';
      localStorage.setItem('yearwall:ui:tab', 'nope');
      expect(activeTab(setup().root)).toBe('Poster');
    });

    it('stores the chosen tab', () => {
      const { root, editor } = setup();
      root.querySelector<HTMLButtonElement>('#tab-style')?.click();
      expect(localStorage.getItem('yearwall:ui:tab')).toBe('style');
      editor.showTab('content');
      expect(activeTab(root)).toBe('Content');
      expect(localStorage.getItem('yearwall:ui:tab')).toBe('content');
    });
  });
});
