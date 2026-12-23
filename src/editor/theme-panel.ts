import { choiceGroup, type ChoiceSample } from './choice';
import type { DocUpdate } from './editor';
import type { CalendarDocument } from '../model/document';
import {
  contrastRatio,
  inkFor,
  isDarkPaper,
  mixHex,
  MAX_SCALE,
  MIN_SCALE,
  PAPER_SWATCHES,
  PRESETS,
  THEME_IDS,
  themeVars,
  type Theme,
  type ThemeId,
  type ThemeOverrides,
} from '../themes/theme';
import { STYLES, type TitleStyle } from '../themes/styles';

export interface ThemePanel {
  root: HTMLElement;
  /** Takes over the latest document; a focused input keeps what the user is doing. */
  refresh(doc: CalendarDocument): void;
}

const WARNING = 'Low contrast: text may be hard to read.';
const MIN_READABLE_CONTRAST = 4.5;
const DARK_PAPER_NOTE = 'Dark paper: write on the glass with white or chalk markers. Printing it uses a lot of ink.';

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

/** A preset card's mini sheet: its paper, a month name on a month colour, and ink hairlines. Presets are colour only. */
function presetSample(id: ThemeId): ChoiceSample {
  const { vars, months, monthInk } = PRESETS[id];
  return { paper: vars['--color-paper'], ink: vars['--color-ink'], month: months[2] ?? vars['--color-accent'], monthInk, text: 'Mar' };
}

/** The preset cards' month names follow the sheet style's month type, so a card previews the sheet it makes. */
function styleSamples(root: HTMLElement, style: TitleStyle): void {
  const { labels, months } = STYLES[style];
  for (const node of root.querySelectorAll<HTMLElement>('.choice__sample-label')) {
    node.style.setProperty('font-family', labels.family);
    node.style.setProperty('font-weight', String(months.weight));
    node.style.setProperty('font-style', months.italic ? 'italic' : 'normal');
    node.style.setProperty('text-transform', months.case);
    node.style.setProperty('letter-spacing', `${months.tracking}em`);
  }
}

/** Theme section: preset cards, colour and size overrides, reset. Emits updates touching only `theme`. */
export function mountThemePanel(doc: CalendarDocument, onChange: (update: DocUpdate) => void): ThemePanel {
  let theme: Theme = structuredClone(doc.theme);

  const emitTheme = (change: (t: Theme) => Theme) => {
    theme = change(theme);
    onChange((d) => ({ ...d, theme: change(d.theme) }));
    sync();
  };
  /** A paper swatch also picks an ink that reads on it: the preset's own when it does, else near-black or cream. */
  const withPaper = (paper: string) => (t: Theme): Theme => {
    const presetInk = PRESETS[t.preset].vars['--color-ink'];
    const ink = inkFor(paper, presetInk);
    const overrides: ThemeOverrides = { ...t.overrides, paper };
    if (ink === presetInk) delete overrides.ink;
    else overrides.ink = ink;
    return { ...t, overrides };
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
      sample: presetSample(id),
    })),
    theme.preset,
    (preset) => emitTheme((t) => ({ ...t, preset, overrides: {}, monthColors: t.monthColors || PRESETS[preset].monthColorsByDefault === true })),
  );
  presets.root.classList.add('choice--grid');
  root.append(presets.root);

  // Paper swatches: a radio group, so a swatch is one click; Custom stands for the colour input below.
  const swatchOptions = [
    ...PAPER_SWATCHES.map(({ label, color }) => ({ value: label.toLowerCase(), label, swatch: [color] })),
    { value: 'custom', label: 'Custom' },
  ];
  const swatchOf = (paper: string): string => PAPER_SWATCHES.find((s) => s.color.toLowerCase() === paper.toLowerCase())?.label.toLowerCase() ?? 'custom';
  const paperSwatches = choiceGroup<string>(
    'paperSwatch',
    'Paper colour',
    swatchOptions,
    swatchOf(themeVars(theme)['--color-paper'] ?? ''),
    (value) => {
      const picked = PAPER_SWATCHES.find((s) => s.label.toLowerCase() === value);
      if (picked) emitTheme(withPaper(picked.color));
      else paperInput?.focus();
    },
  );
  paperSwatches.root.classList.add('choice--grid');
  root.append(paperSwatches.root);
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

  const warning = el('p', 'theme-panel__warning', WARNING);
  warning.setAttribute('role', 'status');
  const note = el('p', 'theme-panel__note', DARK_PAPER_NOTE);
  note.setAttribute('role', 'status');
  const reset = el('button', 'editor__button theme-panel__reset', 'Reset to preset');
  reset.type = 'button';
  reset.addEventListener('click', () => emitTheme((t) => ({ ...t, overrides: {} })));
  root.append(warning, note, reset);

  /** Shows `theme` in the controls; the focused one is left alone. */
  function sync(): void {
    const vars = themeVars(theme);
    presets.value = theme.preset;
    paperSwatches.value = swatchOf(vars['--color-paper'] ?? '');
    for (const { input, variable } of colourInputs) {
      if (document.activeElement !== input) input.value = vars[variable] ?? mixHex(vars['--color-paper'] ?? '#ffffff', vars['--color-ink'] ?? '#000000', parseFloat(vars['--weekend-mix'] ?? '7') / 100);
    }
    for (const { key, input, output } of scaleInputs) {
      const percent = Math.round((theme.overrides[key] ?? 1) * 100);
      if (document.activeElement !== input) input.value = String(percent);
      output.textContent = `${percent} %`;
    }
    warning.hidden = contrastRatio(vars['--color-ink'] ?? '#000000', vars['--color-paper'] ?? '#ffffff') >= MIN_READABLE_CONTRAST;
    note.hidden = !isDarkPaper(vars['--color-paper'] ?? '#ffffff');
    monthColors.checked = theme.monthColors;
    reset.disabled = Object.keys(theme.overrides).length === 0;
  }
  sync();
  styleSamples(presets.root, theme.title.style);

  return {
    root,
    refresh(next) {
      theme = structuredClone(next.theme);
      sync();
      styleSamples(presets.root, theme.title.style);
    },
  };
}
