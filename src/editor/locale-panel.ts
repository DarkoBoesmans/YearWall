import { LANG_LABELS, LANGS, type Lang, type NameLength, type PosterLocale } from '../core/locale';
import type { CalendarDocument } from '../model/document';
import { choiceGroup } from './choice';
import type { DocUpdate } from './editor';

export interface LocalePanel {
  root: HTMLElement;
  /** Takes over the latest document. */
  refresh(doc: CalendarDocument): void;
}

const DAYS_HINT = 'Long names show where they fit.';
const LENGTHS = [
  { value: 'short', label: 'Short' },
  { value: 'long', label: 'Long' },
] as const;

/** Poster language, day names and month names. Emits updates touching only `locale`. */
export function mountLocalePanel(doc: CalendarDocument, onChange: (update: DocUpdate) => void): LocalePanel {
  let locale: PosterLocale = { ...doc.locale };
  const emit = (next: Partial<PosterLocale>) => {
    locale = { ...locale, ...next };
    const owned = { ...locale };
    onChange((d) => ({ ...d, locale: owned }));
  };

  const root = document.createElement('section');
  root.className = 'editor__section locale-panel';
  const heading = document.createElement('h3');
  heading.className = 'editor__subheading';
  heading.textContent = 'Language';

  const lang = choiceGroup<Lang>(
    'lang',
    'Poster language',
    LANGS.map((value) => ({ value, label: LANG_LABELS[value] })),
    locale.lang,
    (value) => emit({ lang: value }),
  );
  const weekdays = choiceGroup<NameLength>('weekdays', 'Day names', LENGTHS, locale.weekdays, (value) => emit({ weekdays: value }));
  const hint = document.createElement('p');
  hint.className = 'editor__note';
  hint.textContent = DAYS_HINT;
  hint.id = 'locale-names-hint';
  const months = choiceGroup<NameLength>('months', 'Month names', LENGTHS, locale.months, (value) => emit({ months: value }));
  // The hint sits between the two groups and holds for both.
  for (const group of [weekdays.root, months.root]) group.setAttribute('aria-describedby', hint.id);

  root.append(heading, lang.root, weekdays.root, hint, months.root);
  return {
    root,
    refresh(next) {
      locale = { ...next.locale };
      lang.value = locale.lang;
      weekdays.value = locale.weekdays;
      months.value = locale.months;
    },
  };
}
