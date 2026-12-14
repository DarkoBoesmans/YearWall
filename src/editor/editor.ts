import type { IsoDate } from '../core/dates';
import { MAX_YEAR, MIN_YEAR, type CalendarDocument } from '../model/document';
import { fittedCell } from '../render/poster';
import { mountBlocksPanel } from './blocks-panel';
import { mountPlanPanel } from './plan-panel';
import { mountThemePanel } from './theme-panel';
import { mountDataPanel } from './data-panel';
import type { SplitKind } from '../export/print-set';
import { mountLayoutPanel } from './layout-panel';

function field(label: string, control: HTMLElement, hint?: HTMLElement): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'editor__field';
  const text = document.createElement('span');
  text.className = 'editor__label';
  text.textContent = label;
  wrap.append(text, control);
  if (hint) wrap.append(hint);
  return wrap;
}

function hintNode(): HTMLElement {
  const note = document.createElement('span');
  note.className = 'editor__hint';
  return note;
}

function input(name: string, type: string, value: string): HTMLInputElement {
  const node = document.createElement('input');
  node.name = name;
  node.type = type;
  node.value = value;
  node.className = 'editor__input';
  return node;
}

/** Empty, NaN or <= 0 means "auto". */
function mmOrUndefined(raw: string): number | undefined {
  const n = Number(raw);
  return raw.trim() !== '' && Number.isFinite(n) && n > 0 ? n : undefined;
}

/** A change to the document that touches only the fields its emitter owns. main.ts applies it to the live document. */
export type DocUpdate = (doc: CalendarDocument) => CalendarDocument;

export interface EditorHandle {
  /** Shows a short message under the form; an empty string clears it. */
  setStatus(message: string): void;
  /** Prefills the Add form for this day and focuses its title field. */
  focusDate(date: IsoDate): void;
  /** Shows the latest document (hints, lists) without replacing a focused element. */
  refresh(doc: CalendarDocument): void;
}

/** Replaces any existing .editor in root with a form for `doc`. */
export function mountEditor(
  root: HTMLElement,
  doc: CalendarDocument,
  onChange: (update: DocUpdate) => void,
  onPrint: () => void,
  onPrintSet: (split: SplitKind) => void = () => {},
): EditorHandle {
  let current = structuredClone(doc);
  const widthHint = hintNode();
  const heightHint = hintNode();
  const updateHints = () => {
    const max = fittedCell(current);
    const shown = (mm: number): number => Math.floor(mm * 10) / 10; // rounded down, so the shown value always fits
    widthHint.textContent = `Max ${shown(max.widthMm)} mm`;
    heightHint.textContent = `Max ${shown(max.heightMm)} mm`;
  };
  // `current` only feeds the hints; emitted updates never read it.
  const emit = (update: DocUpdate) => {
    current = update(current);
    updateHints();
    onChange(update);
  };

  const form = document.createElement('form');
  form.className = 'editor';
  form.addEventListener('submit', (e) => e.preventDefault());

  const heading = document.createElement('h2');
  heading.className = 'editor__heading';
  heading.textContent = 'YearWall';

  const year = input('year', 'number', String(doc.year));
  year.min = String(MIN_YEAR);
  year.max = String(MAX_YEAR);
  year.step = '1';
  year.addEventListener('input', () => {
    const n = Number(year.value);
    if (year.value.trim() === '' || !Number.isInteger(n) || n < MIN_YEAR || n > MAX_YEAR) return;
    if (n === current.year) return;
    emit((d) => ({ ...d, year: n }));
  });

  const title = input('title', 'text', doc.title);
  title.addEventListener('input', () => {
    const value = title.value;
    emit((d) => ({ ...d, title: value }));
  });

  const subtitle = input('subtitle', 'text', doc.subtitle);
  subtitle.addEventListener('input', () => {
    const value = subtitle.value;
    emit((d) => ({ ...d, subtitle: value }));
  });

  const cellInput = (name: string, key: 'widthMm' | 'heightMm') => {
    const node = input(name, 'number', doc.layout.cell[key]?.toString() ?? '');
    node.min = '1';
    node.step = 'any';
    node.placeholder = 'Auto';
    node.addEventListener('input', () => {
      const value = mmOrUndefined(node.value);
      emit((d) => ({ ...d, layout: { ...d.layout, cell: { ...d.layout.cell, [key]: value } } }));
    });
    return node;
  };

  const print = document.createElement('button');
  print.type = 'button';
  print.className = 'editor__button';
  print.textContent = 'Print poster';
  print.addEventListener('click', onPrint);

  const printHint = document.createElement('p');
  printHint.className = 'editor__note';
  printHint.textContent = 'Best in Chrome or Edge \u2014 choose Save as PDF.';

  const status = document.createElement('p');
  status.className = 'editor__status';
  status.setAttribute('role', 'status');

  const sizes = document.createElement('div');
  sizes.className = 'editor__row';
  sizes.append(
    field('Cell width (mm)', cellInput('cellWidth', 'widthMm'), widthHint),
    field('Cell height (mm)', cellInput('cellHeight', 'heightMm'), heightHint),
  );

  const settings = document.createElement('section');
  settings.className = 'editor__section';
  const settingsHeading = document.createElement('h3');
  settingsHeading.className = 'editor__subheading';
  settingsHeading.textContent = 'Poster settings';
  settings.append(
    settingsHeading,
    field('Year', year),
    field('Title', title),
    field('Subtitle', subtitle),
    sizes,
    print,
    printHint,
    status,
  );
  const layoutPanel = mountLayoutPanel(doc, emit, onPrintSet);
  const blocksPanel = mountBlocksPanel(doc, emit);
  const planPanel = mountPlanPanel(doc, emit);
  const themePanel = mountThemePanel(doc, emit);
  form.append(heading, settings, layoutPanel.root, blocksPanel.root, planPanel.root, themePanel.root);
  const dataPanel = mountDataPanel(form, doc, emit);

  updateHints();
  root.querySelector('.editor')?.remove();
  root.prepend(form);
  return {
    setStatus(message) {
      status.textContent = message;
    },
    focusDate: dataPanel.focusDate,
    refresh(next) {
      current = next;
      updateHints();
      layoutPanel.refresh(next);
      blocksPanel.refresh(next);
      planPanel.refresh(next);
      themePanel.refresh(next);
      dataPanel.refresh(next);
    },
  };
}
