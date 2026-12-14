import { choiceGroup } from './choice';
import type { DocUpdate } from './editor';
import type { CalendarDocument } from '../model/document';
import {
  contrastRatio,
  luminance,
  MAX_SCALE,
  MIN_SCALE,
  PAPER_SWATCHES,
  PRESETS,
  SCREEN_ONLY_NOTE,
  THEME_IDS,
  themeVars,
  type Theme,
  type ThemeId,
  type ThemeOverrides,
} from '../themes/theme';

export interface ThemePanel {
  root: HTMLElement;
  /** Takes over the latest document; a focused input keeps what the user is doing. */
  refresh(doc: CalendarDocument): void;
}

const WARNING = 'Low contrast: text may be hard to read.';
const MIN_READABLE_CONTRAST = 4.5;
const DARK_PAPER_WARNING = 'Dark paper is hard to write on with markers.';
/** Relative luminance below which the paper counts as dark. */
const DARK_PAPER_LUMINANCE = 0.6;

const COLOUR_FIELDS = [
  { key: 'paper', label: 'Paper', variable: '--color-paper' },
  { key: 'ink', label: 'Ink', variable: '--color-ink' },
  { key: 'accent', label: 'Accent', variable: '--color-accent' },
  { key: 'weekend', label: 'Weekend', variable: '--color-weekend' },
] as const;

const SCALE_FIELDS = [
  { key: 'titleScale', label: 'Title size', name: 'theme-title-scale' },
  { key: 'dayScale', label: 'Day number size', name: 'theme-day-scale' },
] as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function field(label: string, control: HTMLElement, extra?: HTMLElement): HTMLElement {
  const wrap = el('label', 'editor__field theme-panel__field');
  wrap.append(el('span', 'editor__label', label), control);
  if (extra) wrap.append(extra);
  return wrap;
}

/** A preset card's mini preview: header surface, paper and accent. */
function presetPreview(id: ThemeId): string[] {
  const vars = themeVars({ preset: id, overrides: {}, monthColors: false, surfaces: true });
  return [vars['--surface-header'] ?? '', vars['--color-paper'] ?? '', vars['--color-accent'] ?? ''];
}

/** Theme section: preset cards, colour and size overrides, reset. Emits updates touching only `theme`. */
export function mountThemePanel(doc: CalendarDocument, onChange: (update: DocUpdate) => void): ThemePanel {
  let theme: Theme = structuredClone(doc.theme);

  const emitTheme = (change: (t: Theme) => Theme) => {
    theme = change(theme);
    onChange((d) => ({ ...d, theme: change(d.theme) }));
    sync();
  };
  const withOverride = (patch: Partial<ThemeOverrides>) => (t: Theme): Theme => ({ ...t, overrides: { ...t.overrides, ...patch } });

  const root = el('section', 'editor__section theme-panel');
  root.append(el('h3', 'editor__subheading', 'Theme'));

  const presets = choiceGroup<ThemeId>(
    'theme-preset',
    'Preset',
    THEME_IDS.map((id) => ({
      value: id,
      label: PRESETS[id].label,
      swatch: presetPreview(id),
    })),
    theme.preset,
    (preset) => emitTheme((t) => ({ ...t, preset, overrides: {} })),
  );
  presets.root.classList.add('choice--grid');
  root.append(presets.root);

  // Paper swatches: a radio group, so a swatch is one click; Custom stands for the colour input below.
  const swatchOptions = [
    ...PAPER_SWATCHES.map(({ label, color }) => ({ value: label.toLowerCase(), label, swatch: [color] })),
    { value: 'custom', label: 'Custom' },
  ];
  const swatchOf = (paper: string): string => PAPER_SWATCHES.find((s) => s.color === paper.toLowerCase())?.label.toLowerCase() ?? 'custom';
  const paperSwatches = choiceGroup<string>(
    'paperSwatch',
    'Paper colour',
    swatchOptions,
    swatchOf(themeVars(theme)['--color-paper'] ?? ''),
    (value) => {
      const picked = PAPER_SWATCHES.find((s) => s.label.toLowerCase() === value);
      if (picked) emitTheme(withOverride({ paper: picked.color }));
      else paperInput?.focus();
    },
  );
  paperSwatches.root.classList.add('choice--grid');
  root.append(paperSwatches.root);
  const paperHint = el('p', 'editor__note theme-panel__paper-hint', 'Night keeps its own paper.');
  root.append(paperHint);

  let paperInput: HTMLInputElement | undefined;
  const colours = el('div', 'theme-panel__colours');
  const colourInputs = COLOUR_FIELDS.map(({ key, label }) => {
    const input = el('input', 'editor__input theme-panel__colour');
    input.type = 'color';
    input.name = `theme-${key}`;
    input.addEventListener('input', () => {
      const value = input.value.toLowerCase();
      emitTheme(withOverride({ [key]: value }));
    });
    if (key === 'paper') paperInput = input;
    colours.append(field(label, input));
    return { key, input, variable: COLOUR_FIELDS.find((f) => f.key === key)?.variable ?? '' };
  });
  root.append(colours);

  const scaleInputs = SCALE_FIELDS.map(({ key, label, name }) => {
    const input = el('input', 'editor__input theme-panel__range');
    input.type = 'range';
    input.name = name;
    input.min = String(MIN_SCALE * 100);
    input.max = String(MAX_SCALE * 100);
    input.step = '5';
    const output = el('span', 'theme-panel__value');
    input.addEventListener('input', () => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(input.value) / 100));
      emitTheme(withOverride({ [key]: scale }));
    });
    root.append(field(label, input, output));
    return { key, input, output };
  });

  const monthWrap = el('label', 'layout-panel__check theme-panel__check');
  const monthColors = document.createElement('input');
  monthColors.type = 'checkbox';
  monthColors.name = 'theme-month-colors';
  monthColors.addEventListener('change', () => {
    const on = monthColors.checked;
    emitTheme((t) => ({ ...t, monthColors: on }));
  });
  monthWrap.append(monthColors, el('span', '', 'Colour per month'));
  root.append(monthWrap);

  const surfacesWrap = el('label', 'layout-panel__check theme-panel__check');
  const surfaces = document.createElement('input');
  surfaces.type = 'checkbox';
  surfaces.name = 'theme-surfaces';
  surfaces.addEventListener('change', () => {
    const on = surfaces.checked;
    emitTheme((t) => ({ ...t, surfaces: on }));
  });
  surfacesWrap.append(surfaces, el('span', '', 'Colour surfaces'));
  root.append(surfacesWrap);

  const warning = el('p', 'theme-panel__warning', WARNING);
  warning.setAttribute('role', 'status');
  const paperWarning = el('p', 'theme-panel__warning theme-panel__warning--paper', DARK_PAPER_WARNING);
  paperWarning.setAttribute('role', 'status');
  const note = el('p', 'theme-panel__warning theme-panel__note', SCREEN_ONLY_NOTE);
  note.setAttribute('role', 'status');
  const reset = el('button', 'editor__button theme-panel__reset', 'Reset to preset');
  reset.type = 'button';
  reset.addEventListener('click', () => emitTheme((t) => ({ ...t, overrides: {} })));
  root.append(warning, paperWarning, note, reset);

  /** Shows `theme` in the controls; the focused one is left alone. */
  function sync(): void {
    const vars = themeVars(theme);
    presets.value = theme.preset;
    paperSwatches.value = swatchOf(vars['--color-paper'] ?? '');
    for (const { input, variable } of colourInputs) {
      if (document.activeElement !== input) input.value = vars[variable] ?? '#000000';
    }
    for (const { key, input, output } of scaleInputs) {
      const percent = Math.round((theme.overrides[key] ?? 1) * 100);
      if (document.activeElement !== input) input.value = String(percent);
      output.textContent = `${percent} %`;
    }
    warning.hidden = contrastRatio(vars['--color-ink'] ?? '#000000', vars['--color-paper'] ?? '#ffffff') >= MIN_READABLE_CONTRAST;
    const screenOnly = PRESETS[theme.preset].screenOnly === true;
    note.hidden = !screenOnly;
    // Light paper under Night's light ink is unreadable, so its paper is fixed.
    paperSwatches.disabled = screenOnly;
    if (paperInput) paperInput.disabled = screenOnly;
    paperHint.hidden = !screenOnly;
    paperWarning.hidden = screenOnly || luminance(vars['--color-paper'] ?? '#ffffff') >= DARK_PAPER_LUMINANCE;
    monthColors.checked = theme.monthColors;
    surfaces.checked = theme.surfaces;
    reset.disabled = Object.keys(theme.overrides).length === 0;
  }
  sync();

  return {
    root,
    refresh(next) {
      theme = structuredClone(next.theme);
      sync();
    },
  };
}
