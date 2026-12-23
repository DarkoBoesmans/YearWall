import type { Paper } from '../core/paper';
import { todayIso } from '../core/dates';
import { displayUrl } from '../display/display';
import { downloadJson } from '../export/json';
import {
  WALLPAPER_TOO_LARGE,
  WALLPAPER_MAX,
  WALLPAPER_MIN,
  WALLPAPER_PRESETS,
  clampDimension,
  downloadPng,
  exportPng,
  pngFileName,
  type WallpaperSize,
} from '../export/png';
import { SPLIT_LABELS, periodsFor, type SplitKind } from '../export/print-set';
import { MAX_BLEED_MM, type CalendarDocument } from '../model/document';
import { openWallMockup } from '../wall/wall-dialog';
import { choiceGroup } from './choice';
import type { DocUpdate } from './editor';

export interface ExportPanel {
  root: HTMLElement;
  /** The Paper choice, placed by the editor in the Poster tab; it still emits through this panel. */
  paperRoot: HTMLElement;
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

/** Paper (returned apart as `paperRoot`), bleed, crop marks, printing and print sets. Emits updates touching only paper, bleed and crop marks. */
export function mountExportPanel(
  initial: CalendarDocument,
  onChange: (update: DocUpdate) => void,
  onPrint: () => void,
  onPrintSet: (split: SplitKind) => void,
  onImport: (file: File) => void = () => {},
): ExportPanel {
  let doc = structuredClone(initial);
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
  bleedMm.setAttribute('aria-label', 'Bleed size in millimetres');
  const suffix = document.createElement('span');
  suffix.className = 'editor__label';
  suffix.textContent = 'mm';
  const bleedRow = document.createElement('div');
  bleedRow.className = 'export-panel__bleed';
  bleedRow.append(bleedMm, suffix);
  // The size and its hint only show while Bleed is on.
  const bleedBox = document.createElement('div');
  bleedBox.className = 'export-panel__bleed-box';
  bleedBox.hidden = !poster.bleed.enabled;
  bleedBox.append(bleedRow, note('Most print shops ask for 3 mm.'));

  bleed.input.addEventListener('change', () => {
    bleedBox.hidden = !bleed.input.checked;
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
    const clamped =
      bleedMm.value.trim() === '' || !Number.isFinite(n)
        ? poster.bleed.mm
        : Math.min(MAX_BLEED_MM, Math.max(0, n));
    bleedMm.value = String(clamped);
    if (clamped !== poster.bleed.mm) setBleedMm(clamped);
  });

  const crop = checkbox('cropMarks', 'Crop marks', poster.cropMarks);
  crop.input.addEventListener('change', () => {
    poster = { ...poster, cropMarks: crop.input.checked };
    emit();
  });

  const wall = document.createElement('button');
  wall.type = 'button';
  wall.className = 'editor__button editor__button--quiet export-panel__wall';
  wall.textContent = 'See it on your wall';
  wall.addEventListener('click', () =>
    openWallMockup(wall, {
      doc: () => doc,
      onUseSize: (value) => {
        poster = { ...poster, paper: value };
        emit();
      },
    }),
  );

  const print = document.createElement('button');
  print.type = 'button';
  print.className = 'editor__button';
  print.textContent = 'Print poster';
  print.addEventListener('click', onPrint);

  let split: SplitKind = 'month';
  const printSetButton = document.createElement('button');
  printSetButton.type = 'button';
  printSetButton.className = 'editor__button editor__button--quiet';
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
  printSetHeading.className = 'editor__group';
  printSetHeading.textContent = 'Print set';
  printSetBox.append(
    printSetHeading,
    splitGroup.root,
    printSetButton,
    note('One PDF with one page per period, to print everything at once.'),
  );

  const wallpaperBox = document.createElement('div');
  wallpaperBox.className = 'export-panel__wallpaper';
  const wallpaperHeading = document.createElement('h4');
  wallpaperHeading.className = 'editor__group';
  wallpaperHeading.textContent = 'Wallpaper (PNG)';
  type SizeChoice = string;
  const sizeLabel = (s: WallpaperSize) => `${s.w} \u00d7 ${s.h}`;
  const sizeKey = (s: WallpaperSize) => `${s.w}x${s.h}`;
  let sizeChoice: SizeChoice = sizeKey(WALLPAPER_PRESETS[0] ?? { w: 1920, h: 1080 });
  const custom: WallpaperSize = { w: 1920, h: 1080 };
  const sizeGroup = choiceGroup<SizeChoice>(
    'wallpaperSize',
    'Size',
    [
      ...WALLPAPER_PRESETS.map((s) => ({ value: sizeKey(s), label: sizeLabel(s) })),
      { value: 'custom', label: 'Custom' },
    ],
    sizeChoice,
    (value) => {
      sizeChoice = value;
      customRow.hidden = value !== 'custom';
    },
  );
  const dimensionInputs: Partial<Record<'w' | 'h', HTMLInputElement>> = {};
  const dimension = (name: 'width' | 'height', label: string, key: 'w' | 'h') => {
    const wrap = document.createElement('label');
    wrap.className = 'export-panel__dimension';
    const text = document.createElement('span');
    text.className = 'editor__label';
    text.textContent = label;
    const input = document.createElement('input');
    input.type = 'number';
    input.name = name;
    input.className = 'editor__input';
    input.min = String(WALLPAPER_MIN);
    input.max = String(WALLPAPER_MAX);
    input.value = String(custom[key]);
    dimensionInputs[key] = input;
    input.addEventListener('change', () => {
      custom[key] = clampDimension(Number(input.value));
      input.value = String(custom[key]);
    });
    wrap.append(text, input);
    return wrap;
  };
  const customRow = document.createElement('div');
  customRow.className = 'export-panel__custom';
  customRow.hidden = true;
  customRow.append(dimension('width', 'Width', 'w'), dimension('height', 'Height', 'h'));
  const wallpaperButton = document.createElement('button');
  wallpaperButton.type = 'button';
  wallpaperButton.className = 'editor__button editor__button--quiet';
  wallpaperButton.textContent = 'Download PNG';
  const wallpaperStatus = note('');
  wallpaperStatus.hidden = true;
  wallpaperStatus.setAttribute('aria-live', 'polite');
  wallpaperButton.addEventListener('click', async () => {
    const target =
      sizeChoice === 'custom'
        ? {
            w: clampDimension(Number(dimensionInputs.w?.value ?? custom.w)),
            h: clampDimension(Number(dimensionInputs.h?.value ?? custom.h)),
          }
        : (WALLPAPER_PRESETS.find((s) => sizeKey(s) === sizeChoice) ?? { w: 1920, h: 1080 });
    const snapshot = structuredClone(doc);
    wallpaperButton.disabled = true;
    wallpaperButton.textContent = 'Rendering\u2026';
    wallpaperStatus.hidden = true;
    try {
      downloadPng(
        await exportPng(snapshot, target, todayIso()),
        pngFileName(snapshot.year, target),
      );
    } catch {
      wallpaperStatus.textContent = WALLPAPER_TOO_LARGE;
      wallpaperStatus.hidden = false;
    } finally {
      wallpaperButton.disabled = false;
      wallpaperButton.textContent = 'Download PNG';
    }
  });
  wallpaperBox.append(
    wallpaperHeading,
    sizeGroup.root,
    customRow,
    wallpaperButton,
    wallpaperStatus,
    note('Fits the poster on your screen size; empty space takes the paper colour.'),
  );

  const backupBox = document.createElement('div');
  backupBox.className = 'export-panel__backup';
  const backupHeading = document.createElement('h4');
  backupHeading.className = 'editor__group';
  backupHeading.textContent = 'Backup';
  const exportJsonButton = document.createElement('button');
  exportJsonButton.type = 'button';
  exportJsonButton.className = 'editor__button editor__button--quiet';
  exportJsonButton.textContent = 'Export JSON';
  exportJsonButton.addEventListener('click', () => downloadJson(doc));
  const importLabel = document.createElement('label');
  importLabel.className = 'editor__button editor__button--quiet export-panel__file';
  const importText = document.createElement('span');
  importText.textContent = 'Import JSON';
  const importInput = document.createElement('input');
  importInput.type = 'file';
  importInput.name = 'importJson';
  importInput.accept = '.json,application/json';
  importInput.addEventListener('change', () => {
    const file = importInput.files?.[0];
    importInput.value = ''; // the same file can be picked again
    if (file) onImport(file);
  });
  importLabel.append(importText, importInput);
  backupBox.append(
    backupHeading,
    exportJsonButton,
    importLabel,
    note("Saves this year's calendar as a file. Import replaces the calendar of the file's year."),
  );

  const displayBox = document.createElement('div');
  displayBox.className = 'export-panel__display';
  const displayLink = document.createElement('a');
  displayLink.className = 'editor__button editor__button--quiet';
  displayLink.target = '_blank';
  displayLink.rel = 'noopener';
  displayLink.textContent = 'Open display mode';
  const syncDisplayLink = () => {
    displayLink.href = displayUrl(
      new URL(window.location.pathname, window.location.origin).toString(),
      doc.year === new Date().getFullYear() ? undefined : doc.year,
    );
  };
  syncDisplayLink();
  displayBox.append(
    displayLink,
    note('A fullscreen view for a wall screen. It follows changes made here.'),
  );

  root.append(
    heading,
    bleed.wrap,
    bleedBox,
    crop.wrap,
    wall,
    note('How big it really is: the poster to scale in a room, with its real sizes.'),
    print,
    note('Best in Chrome or Edge. Choose Save as PDF.'),
    printSetBox,
    wallpaperBox,
    backupBox,
    displayBox,
  );
  return {
    root,
    paperRoot: paper.root,
    refresh(next) {
      doc = structuredClone(next);
      syncDisplayLink();
      poster = structuredClone(next.poster);
      paper.value = poster.paper;
      bleed.input.checked = poster.bleed.enabled;
      bleedBox.hidden = !poster.bleed.enabled;
      if (document.activeElement !== bleedMm) bleedMm.value = String(poster.bleed.mm);
      crop.input.checked = poster.cropMarks;
    },
  };
}
