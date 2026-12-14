import type { Paper } from '../core/paper';
import { SPLIT_LABELS, periodsFor, type SplitKind } from '../export/print-set';
import { MAX_BLEED_MM, type CalendarDocument } from '../model/document';
import { choiceGroup } from './choice';
import type { DocUpdate } from './editor';

export interface ExportPanel {
  root: HTMLElement;
  /** Takes over the latest document; a focused bleed field keeps what the user is typing. */
  refresh(doc: CalendarDocument): void;
}

const PAPERS: Paper[] = ['A4', 'A3', 'A2', 'A1'];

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

function note(text: string): HTMLElement {
  const p = document.createElement('p');
  p.className = 'editor__note';
  p.textContent = text;
  return p;
}

/** Paper, bleed, crop marks, printing and print sets. Emits updates touching only paper, bleed and crop marks. */
export function mountExportPanel(
  doc: CalendarDocument,
  onChange: (update: DocUpdate) => void,
  onPrint: () => void,
  onPrintSet: (split: SplitKind) => void,
): ExportPanel {
  let poster = structuredClone(doc.poster);
  const emit = () => {
    const owned = structuredClone(poster);
    onChange((d) => ({
      ...d,
      poster: { ...d.poster, paper: owned.paper, bleed: owned.bleed, cropMarks: owned.cropMarks },
    }));
  };

  const root = document.createElement('section');
  root.className = 'editor__section export-panel';
  const heading = document.createElement('h3');
  heading.className = 'editor__subheading';
  heading.textContent = 'Print & export';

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
  bleedRow.className = 'export-panel__bleed';
  bleedRow.append(bleedMm, suffix);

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

  const print = document.createElement('button');
  print.type = 'button';
  print.className = 'editor__button';
  print.textContent = 'Print poster';
  print.addEventListener('click', onPrint);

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
  const printSetBox = document.createElement('div');
  printSetBox.className = 'export-panel__print-set';
  const printSetHeading = document.createElement('h4');
  printSetHeading.className = 'editor__label';
  printSetHeading.textContent = 'Print set';
  printSetBox.append(
    printSetHeading,
    splitGroup.root,
    printSetButton,
    note('One PDF with one page per period, to print everything at once.'),
  );

  root.append(
    heading,
    paper.root,
    bleed.wrap,
    bleedRow,
    note('Most print shops ask for 3 mm.'),
    crop.wrap,
    print,
    note('Best in Chrome or Edge — choose Save as PDF.'),
    printSetBox,
  );
  return {
    root,
    refresh(next) {
      poster = structuredClone(next.poster);
      paper.value = poster.paper;
      bleed.input.checked = poster.bleed.enabled;
      bleedMm.disabled = !poster.bleed.enabled;
      if (document.activeElement !== bleedMm) bleedMm.value = String(poster.bleed.mm);
      crop.input.checked = poster.cropMarks;
    },
  };
}
