import type { Orientation, Paper } from '../core/paper';
import {
  PERIOD_KIND_LABELS,
  periodOptionLabel,
  periodOptions,
  type Period,
  type PeriodKind,
} from '../core/period';
import { SPLIT_LABELS, periodsFor, type SplitKind } from '../export/print-set';
import { MAX_BLEED_MM, type CalendarDocument, type GridKind } from '../model/document';
import { choiceGroup } from './choice';
import type { DocUpdate } from './editor';

export interface LayoutPanel {
  root: HTMLElement;
  /** Takes over the latest document; the controls are only changed by the user, so they stay put. */
  refresh(doc: CalendarDocument): void;
}

const KINDS = Object.keys(PERIOD_KIND_LABELS) as PeriodKind[];
const PAPERS: Paper[] = ['A4', 'A3', 'A2', 'A1'];

function field(label: string, control: HTMLElement): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'editor__field';
  const text = document.createElement('span');
  text.className = 'editor__label';
  text.textContent = label;
  wrap.append(text, control);
  return wrap;
}

function select(name: string): HTMLSelectElement {
  const node = document.createElement('select');
  node.name = name;
  node.className = 'editor__input';
  return node;
}

function option(label: string, value: string): HTMLOptionElement {
  const node = document.createElement('option');
  node.textContent = label;
  node.value = value;
  return node;
}

function checkbox(name: string, label: string, checked: boolean) {
  const wrap = document.createElement('label');
  wrap.className = 'layout-panel__check';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.name = name;
  input.checked = checked;
  const text = document.createElement('span');
  text.textContent = label;
  wrap.append(input, text);
  return { wrap, input };
}

/** Period, paper, orientation, grid, bleed and crop marks. Emits updates touching only those fields. */
export function mountLayoutPanel(
  doc: CalendarDocument,
  onChange: (update: DocUpdate) => void,
  onPrintSet: (split: SplitKind) => void = () => {},
): LayoutPanel {
  let poster = structuredClone(doc.poster);
  let layout = structuredClone(doc.layout);
  // Local view of the owned fields; the emitted update writes only these into whatever document is current.
  const emit = () => {
    const owned = { poster: structuredClone(poster), grid: layout.grid };
    onChange((d) => ({
      ...d,
      poster: {
        ...d.poster,
        paper: owned.poster.paper,
        orientation: owned.poster.orientation,
        period: owned.poster.period,
        bleed: owned.poster.bleed,
        cropMarks: owned.poster.cropMarks,
      },
      layout: { ...d.layout, grid: owned.grid },
    }));
  };

  const root = document.createElement('section');
  root.className = 'editor__section layout-panel';
  const heading = document.createElement('h3');
  heading.className = 'editor__subheading';
  heading.textContent = 'Layout';

  const kind = select('periodKind');
  for (const k of KINDS) kind.add(option(PERIOD_KIND_LABELS[k], k));
  kind.value = poster.period.kind;

  const which = select('period');
  const whichField = field('Which', which);
  const fillWhich = (period: Period) => {
    which.replaceChildren();
    periodOptions(period.kind).forEach((o, i) => which.add(option(periodOptionLabel(o), String(i))));
    const index = periodOptions(period.kind).findIndex(
      (o) => periodOptionLabel(o) === periodOptionLabel(period),
    );
    which.value = String(Math.max(0, index));
    whichField.hidden = period.kind === 'year';
  };
  fillWhich(poster.period);

  const paper = choiceGroup<Paper>(
    'paper',
    'Paper',
    PAPERS.map((p) => ({ value: p, label: p })),
    poster.paper,
    (value) => {
      poster = { ...poster, paper: value };
      emit();
    },
  );

  const orientation = choiceGroup<Orientation>(
    'orientation',
    'Orientation',
    [
      { value: 'landscape', label: 'Landscape' },
      { value: 'portrait', label: 'Portrait' },
    ],
    poster.orientation,
    (value) => {
      poster = { ...poster, orientation: value };
      emit();
    },
  );

  const grid = choiceGroup<GridKind>(
    'grid',
    'Grid',
    [
      { value: 'months', label: 'Months' },
      { value: 'weeks', label: 'Weeks' },
    ],
    layout.grid,
    (value) => {
      layout = { ...layout, grid: value };
      emit();
    },
  );
  const gridNote = document.createElement('p');
  gridNote.className = 'editor__note';
  gridNote.textContent = 'Month posters use weeks.';
  const syncGrid = () => {
    const isMonth = poster.period.kind === 'month';
    grid.root.hidden = isMonth;
    gridNote.hidden = !isMonth;
  };
  syncGrid();

  const setPeriod = (period: Period) => {
    poster = { ...poster, period };
    syncGrid();
    emit();
  };
  kind.addEventListener('change', () => {
    const first = periodOptions(kind.value as PeriodKind)[0];
    if (!first) return;
    fillWhich(first);
    setPeriod(first);
  });
  which.addEventListener('change', () => {
    const option = periodOptions(kind.value as PeriodKind)[Number(which.value)];
    if (option) setPeriod(option);
  });

  const bleed = checkbox('bleed', 'Bleed for a print shop', poster.bleed.enabled);
  const bleedMm = document.createElement('input');
  bleedMm.type = 'number';
  bleedMm.name = 'bleedMm';
  bleedMm.className = 'editor__input';
  bleedMm.min = '0';
  bleedMm.max = String(MAX_BLEED_MM);
  bleedMm.step = '0.5';
  bleedMm.value = String(poster.bleed.mm);
  bleedMm.disabled = !poster.bleed.enabled;
  bleedMm.setAttribute('aria-label', 'Bleed size in millimetres');
  const suffix = document.createElement('span');
  suffix.className = 'editor__label';
  suffix.textContent = 'mm';
  const bleedRow = document.createElement('div');
  bleedRow.className = 'layout-panel__bleed';
  bleedRow.append(bleedMm, suffix);
  const bleedHint = document.createElement('p');
  bleedHint.className = 'editor__note';
  bleedHint.textContent = 'Most print shops ask for 3 mm.';

  bleed.input.addEventListener('change', () => {
    bleedMm.disabled = !bleed.input.checked;
    poster = { ...poster, bleed: { ...poster.bleed, enabled: bleed.input.checked } };
    emit();
  });
  const setBleedMm = (n: number) => {
    poster = { ...poster, bleed: { ...poster.bleed, mm: n } };
    emit();
  };
  // While typing, only in-range numbers apply; on change/blur anything else is clamped and shown.
  bleedMm.addEventListener('input', () => {
    const n = Number(bleedMm.value);
    if (bleedMm.value.trim() === '' || !Number.isFinite(n) || n < 0 || n > MAX_BLEED_MM) return;
    setBleedMm(n);
  });
  bleedMm.addEventListener('change', () => {
    const n = Number(bleedMm.value);
    const clamped = bleedMm.value.trim() === '' || !Number.isFinite(n) ? poster.bleed.mm : Math.min(MAX_BLEED_MM, Math.max(0, n));
    bleedMm.value = String(clamped);
    if (clamped !== poster.bleed.mm) setBleedMm(clamped);
  });

  const crop = checkbox('cropMarks', 'Crop marks', poster.cropMarks);
  crop.input.addEventListener('change', () => {
    poster = { ...poster, cropMarks: crop.input.checked };
    emit();
  });

  let split: SplitKind = 'month';
  const printSetButton = document.createElement('button');
  printSetButton.type = 'button';
  printSetButton.className = 'editor__button';
  const syncPrintSet = () => {
    printSetButton.textContent = `Print set (${periodsFor(split).length} pages)`;
  };
  syncPrintSet();
  printSetButton.addEventListener('click', () => onPrintSet(split));
  const splitGroup = choiceGroup<SplitKind>(
    'split',
    'Split',
    (Object.keys(SPLIT_LABELS) as SplitKind[]).map((k) => ({ value: k, label: SPLIT_LABELS[k] })),
    split,
    (value) => {
      split = value;
      syncPrintSet();
    },
  );
  const printSetHint = document.createElement('p');
  printSetHint.className = 'editor__note';
  printSetHint.textContent = 'One PDF with one page per period, to print everything at once.';
  const printSetBox = document.createElement('div');
  printSetBox.className = 'layout-panel__print-set';
  const printSetHeading = document.createElement('h4');
  printSetHeading.className = 'editor__label';
  printSetHeading.textContent = 'Print set';
  printSetBox.append(printSetHeading, splitGroup.root, printSetButton, printSetHint);

  root.append(
    heading,
    field('Period', kind),
    whichField,
    paper.root,
    orientation.root,
    grid.root,
    gridNote,
    bleed.wrap,
    bleedRow,
    bleedHint,
    crop.wrap,
    printSetBox,
  );
  return {
    root,
    refresh(next) {
      poster = structuredClone(next.poster);
      layout = structuredClone(next.layout);
    },
  };
}
