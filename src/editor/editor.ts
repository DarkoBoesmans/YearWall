import type { Orientation } from '../core/paper';
import type { IsoDate } from '../core/dates';
import { MAX_YEAR, MIN_YEAR, type CalendarDocument } from '../model/document';
import { fittedCell } from '../render/poster';
import { mountDataPanel } from './data-panel';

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

export interface EditorHandle {
  /** Shows a short message under the form; an empty string clears it. */
  setStatus(message: string): void;
  /** Prefills the Add form for this day and focuses its title field. */
  focusDate(date: IsoDate): void;
}

/** Replaces any existing .editor in root with a form for `doc`. */
export function mountEditor(
  root: HTMLElement,
  doc: CalendarDocument,
  onChange: (doc: CalendarDocument) => void,
  onPrint: () => void,
): EditorHandle {
  let current = structuredClone(doc);
  const widthHint = hintNode();
  const heightHint = hintNode();
  const updateHints = () => {
    const max = fittedCell(current);
    widthHint.textContent = `Max ${max.widthMm} mm`;
    heightHint.textContent = `Max ${max.heightMm} mm`;
  };
  const emit = (next: CalendarDocument) => {
    current = next;
    updateHints();
    onChange(structuredClone(next));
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
    emit({ ...current, year: n });
  });

  const title = input('title', 'text', doc.title);
  title.addEventListener('input', () => emit({ ...current, title: title.value }));

  const subtitle = input('subtitle', 'text', doc.subtitle);
  subtitle.addEventListener('input', () => emit({ ...current, subtitle: subtitle.value }));

  const orientation = document.createElement('select');
  orientation.name = 'orientation';
  orientation.className = 'editor__input';
  for (const [value, label] of [
    ['landscape', 'Landscape'],
    ['portrait', 'Portrait'],
  ] as const) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    orientation.append(option);
  }
  orientation.value = doc.poster.orientation;
  orientation.addEventListener('change', () =>
    emit({ ...current, poster: { ...current.poster, orientation: orientation.value as Orientation } }),
  );

  const cellInput = (name: string, key: 'widthMm' | 'heightMm') => {
    const node = input(name, 'number', doc.layout.cell[key]?.toString() ?? '');
    node.min = '1';
    node.step = 'any';
    node.placeholder = 'Auto';
    node.addEventListener('input', () => {
      const cell = { ...current.layout.cell, [key]: mmOrUndefined(node.value) };
      emit({ ...current, layout: { ...current.layout, cell } });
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
    field('Orientation', orientation),
    sizes,
    print,
    printHint,
    status,
  );
  form.append(heading, settings);
  // The panel owns events, categories and sources; merge only those into the editor's document.
  const dataPanel = mountDataPanel(form, doc, (next) =>
    emit({ ...current, categories: next.categories, events: next.events, sources: next.sources }),
  );

  updateHints();
  root.querySelector('.editor')?.remove();
  root.prepend(form);
  return {
    setStatus(message) {
      status.textContent = message;
    },
    focusDate: dataPanel.focusDate,
  };
}
