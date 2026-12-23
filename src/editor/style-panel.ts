import { choiceGroup } from './choice';
import type { DocUpdate } from './editor';
import type { CalendarDocument } from '../model/document';
import { themeVars, type Theme } from '../themes/theme';
import { STYLES, styleData, styleVars, TITLE_STYLE_IDS, type TitleAlign, type TitleSettings, type TitleStyle } from '../themes/styles';

export interface StylePanel {
  /** The Style section: the five sheet styles. */
  root: HTMLElement;
  /** The Title section: where the title sits. */
  titleRoot: HTMLElement;
  refresh(doc: CalendarDocument): void;
}

const ALIGN_OPTIONS: { value: TitleAlign; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Centred' },
];

const HEAD = ['M', 'T', 'W'];

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The theme's paper and ink on a swatch, so the five cards show the sheet in its current colours. */
function paint(node: HTMLElement, theme: Theme): void {
  const vars = themeVars(theme);
  node.style.setProperty('--color-paper', vars['--color-paper'] ?? '#ffffff');
  node.style.setProperty('--color-ink', vars['--color-ink'] ?? '#111111');
}

/**
 * A miniature of the sheet in one style: "2027" in its title face over a weekday header and a 2 x 3 grid with its
 * numerals, lines, frame and header treatment. Pure DOM and the style's own custom properties (components/_style-panel.css).
 */
export function styleSwatch(style: TitleStyle, theme: Theme): HTMLElement {
  const node = el('span', 'style-swatch');
  for (const [name, value] of Object.entries(styleVars(style))) node.style.setProperty(name, value);
  Object.assign(node.dataset, styleData(style));
  paint(node, theme);
  const grid = el('span', 'style-swatch__grid');
  for (const day of HEAD) grid.append(el('span', 'style-swatch__head', day));
  for (let day = 1; day <= 6; day++) grid.append(el('span', 'style-swatch__cell', String(day)));
  node.append(el('span', 'style-swatch__title', '2027'), grid);
  return node;
}

/** The Style tab's sheet style picker and title position. Emits updates touching only `theme.title`. */
export function mountStylePanel(doc: CalendarDocument, onChange: (update: DocUpdate) => void): StylePanel {
  const emit = (patch: Partial<TitleSettings>) => onChange((d) => ({ ...d, theme: { ...d.theme, title: { ...d.theme.title, ...patch } } }));

  const root = el('section', 'editor__section style-panel');
  const swatches = TITLE_STYLE_IDS.map((id) => styleSwatch(id, doc.theme));
  const style = choiceGroup<TitleStyle>(
    'style',
    'Type, lines and blocks for the whole sheet. Colours come from the theme.',
    TITLE_STYLE_IDS.map((id, i) => ({ value: id, label: STYLES[id].label, figure: swatches[i] })),
    doc.theme.title.style,
    (value) => emit({ style: value }),
  );
  style.root.classList.add('style-panel__styles');
  root.append(el('h3', 'editor__subheading', 'Style'), style.root);

  const titleRoot = el('section', 'editor__section style-panel__title');
  const align = choiceGroup<TitleAlign>('title-align', 'Position', ALIGN_OPTIONS, doc.theme.title.align, (value) => emit({ align: value }));
  titleRoot.append(el('h3', 'editor__subheading', 'Title'), align.root);

  return {
    root,
    titleRoot,
    refresh(next) {
      align.value = next.theme.title.align;
      style.value = next.theme.title.style;
      for (const swatch of swatches) paint(swatch, next.theme);
    },
  };
}
