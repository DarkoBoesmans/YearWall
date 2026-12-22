import { choiceGroup, type ChoicePreview } from './choice';
import type { DocUpdate } from './editor';
import type { CalendarDocument } from '../model/document';
import { PRESETS, type ThemeId } from '../themes/theme';
import { TITLE_STYLE_IDS, TITLE_STYLES, type TitleAlign, type TitleSettings, type TitleStyle } from '../themes/title-styles';

export interface TitleStylePanel {
  root: HTMLElement;
  refresh(doc: CalendarDocument): void;
}

const PREVIEW_TEXT = '2027';

const ALIGN_OPTIONS: { value: TitleAlign; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Centred' },
];

/** "2027" in the style's face; Classic shows the current preset's own title font. */
function previewOf(style: TitleStyle, preset: ThemeId): ChoicePreview {
  const spec = TITLE_STYLES[style];
  const vars = PRESETS[preset].vars;
  return {
    text: PREVIEW_TEXT,
    font: spec.fontFamily === '' ? vars['--font-title'] : spec.fontFamily,
    weight: spec.weight === 0 ? vars['--title-weight'] : String(spec.weight),
    textCase: spec.transform,
    tracking: spec.tracking,
  };
}

/** Title section of the Style tab: position and style. Emits updates touching only `theme.title`. */
export function mountTitleStylePanel(doc: CalendarDocument, onChange: (update: DocUpdate) => void): TitleStylePanel {
  const emit = (patch: Partial<TitleSettings>) => onChange((d) => ({ ...d, theme: { ...d.theme, title: { ...d.theme.title, ...patch } } }));

  const root = document.createElement('section');
  root.className = 'editor__section title-style-panel';
  const heading = document.createElement('h3');
  heading.className = 'editor__subheading';
  heading.textContent = 'Title';

  const align = choiceGroup<TitleAlign>('title-align', 'Position', ALIGN_OPTIONS, doc.theme.title.align, (value) => emit({ align: value }));
  const style = choiceGroup<TitleStyle>(
    'title-style',
    'Style',
    TITLE_STYLE_IDS.map((id) => ({ value: id, label: TITLE_STYLES[id].label, preview: previewOf(id, doc.theme.preset) })),
    doc.theme.title.style,
    (value) => emit({ style: value }),
  );
  style.root.classList.add('title-style-panel__styles');
  root.append(heading, align.root, style.root);

  /** Classic follows the preset's title font. */
  const syncClassic = (preset: ThemeId) => {
    const node = style.root.querySelector<HTMLElement>('#choice-title-style-classic + .choice__label .choice__preview');
    const { font, weight } = previewOf('classic', preset);
    node?.style.setProperty('font-family', font);
    node?.style.setProperty('font-weight', weight);
  };

  return {
    root,
    refresh(next) {
      align.value = next.theme.title.align;
      style.value = next.theme.title.style;
      syncClassic(next.theme.preset);
    },
  };
}
