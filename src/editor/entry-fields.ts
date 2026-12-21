import type { IsoDate } from '../core/dates';
import { MAX_YEAR, MIN_YEAR } from '../model/document';
import { birthdayHint, type EntryInput, type EntryKind } from '../model/entries';

export interface EntryFieldsOptions {
  /** Field name prefix: `day` in the popover, `event` in the sidebar. */
  prefix: string;
  /** The popover's day: no Date or From field, and Until and Ends on are checked against it. Absent in the sidebar. */
  day?: IsoDate;
  /** The viewed year: the birthday hint and the sidebar's in-year checks use it. */
  year: () => number;
}

export interface EntryFields {
  /** Every field of every type; only the current type's are shown. */
  root: HTMLElement;
  kind: EntryKind;
  /** The first shown control of the current type. */
  first(): HTMLInputElement;
  /** True when the current type's required fields are filled (Enter then submits). */
  ready(): boolean;
  /** The entry, or the problems to show. */
  read(): { input: EntryInput } | { problems: string[] };
  /** Empties the fields after an add; the type stays. */
  reset(): void;
}

interface Field {
  wrap: HTMLElement;
  control: HTMLInputElement;
  kinds: readonly EntryKind[];
}

const TITLE_LABELS: Record<Exclude<EntryKind, 'birthday'>, string> = {
  event: 'Title',
  vacation: 'Destination',
  todo: 'What needs doing?',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The per-type Add fields shared by the day popover and the sidebar Add form; both add through `addEntry`. */
export function entryFields(options: EntryFieldsOptions): EntryFields {
  const { prefix, day } = options;
  const root = el('div', 'entry-fields');
  const fields: Field[] = [];
  const make = (name: string, type: string, label: string, kinds: readonly EntryKind[]) => {
    const control = el('input', 'editor__input');
    control.name = `${prefix}${name}`;
    control.type = type;
    const wrap = el('label', 'editor__field');
    const text = el('span', 'editor__label', label);
    wrap.append(text, control);
    fields.push({ wrap, control, kinds });
    root.append(wrap);
    return { control, wrap, text };
  };
  const optional = (label: string) => `${label} (optional)`;

  const sidebar = day === undefined;
  // Birthday
  const first = make('First', 'text', 'First name', ['birthday']).control;
  first.autocomplete = 'off';
  const last = make('Last', 'text', optional('Last name'), ['birthday']).control;
  last.autocomplete = 'off';
  const birth = make('BirthDate', 'date', 'Birth date', ['birthday']).control;
  const unknownRow = el('label', 'entry-fields__check-row');
  const unknown = el('input', 'entry-fields__check');
  unknown.type = 'checkbox';
  unknown.name = `${prefix}YearUnknown`;
  unknownRow.append(unknown, el('span', '', 'Year unknown'));
  const hint = el('p', 'entry-fields__hint');
  hint.setAttribute('aria-live', 'polite');
  root.append(unknownRow, hint);
  // Event, vacation and to-do
  const title = make('Title', 'text', 'Title', ['event', 'vacation', 'todo']);
  const date = sidebar ? make('Date', 'date', 'Date', ['event', 'todo']).control : null;
  const from = sidebar ? make('From', 'date', 'From', ['vacation']).control : null;
  const until = make('Until', 'date', 'Until', ['vacation']).control;
  const { control: time, wrap: timeField } = make('Time', 'time', optional('Time'), ['event']);
  const location = make('Location', 'text', optional('Location'), ['event']).control;
  const endDate = make('EndDate', 'date', optional('Ends on'), ['event']).control;

  let kind: EntryKind = 'event';
  /** The start day: the popover's day, or the sidebar's Date / From. */
  const start = (): string => day ?? (kind === 'vacation' ? from?.value : date?.value) ?? '';
  /** True while "Year unknown" is ticked because the birth date is still the popover's pre-filled day. */
  let autoUnknown = false;

  const defaults = () => {
    birth.value = day ?? '';
    // A pre-filled day says nothing about the birth year: start as unknown until the user edits the date.
    unknown.checked = autoUnknown = day !== undefined;
    until.value = day ?? '';
    if (day !== undefined) {
      until.min = day;
      endDate.min = day;
    }
  };
  const syncHint = () => {
    hint.textContent = birthdayHint(birth.value, unknown.checked, options.year());
  };
  /** An event with a later "Ends on" is a range; ranges have no time, so the Time field hides (its value is kept). */
  const multiDay = () => kind === 'event' && endDate.value !== '' && start() !== '' && endDate.value > start();
  const show = () => {
    for (const f of fields) f.wrap.hidden = !f.kinds.includes(kind);
    if (multiDay()) timeField.hidden = true;
    unknownRow.hidden = hint.hidden = kind !== 'birthday';
    if (kind !== 'birthday') {
      title.text.textContent = TITLE_LABELS[kind];
      title.control.placeholder = kind === 'vacation' ? 'Where to?' : '';
    }
  };
  const onBirthEdit = () => {
    if (autoUnknown) unknown.checked = autoUnknown = false;
    syncHint();
  };
  birth.addEventListener('input', onBirthEdit);
  birth.addEventListener('change', onBirthEdit);
  unknown.addEventListener('change', () => {
    autoUnknown = false;
    syncHint();
  });
  for (const node of [endDate, date]) {
    node?.addEventListener('input', show);
    node?.addEventListener('change', show);
  }

  const ready = (): boolean => {
    if (kind === 'birthday') return first.value.trim() !== '' && birth.value !== '';
    if (title.control.value.trim() === '' || start() === '') return false;
    return kind !== 'vacation' || until.value !== '';
  };

  const read = (): { input: EntryInput } | { problems: string[] } => {
    const problems: string[] = [];
    const year = options.year();
    const inYear = `Pick a date in ${year}.`;
    if (kind === 'birthday') {
      if (first.value.trim() === '') problems.push('Add a first name.');
      const by = Number(birth.value.slice(0, 4));
      if (birth.value === '') problems.push('Pick a birth date.');
      else if (!unknown.checked && (by < MIN_YEAR || by > MAX_YEAR)) problems.push(`Pick a birth year from ${MIN_YEAR} to ${MAX_YEAR}.`);
      if (problems.length > 0) return { problems };
      const names = { first: first.value, ...(last.value.trim() === '' ? {} : { last: last.value }) };
      // Year unknown: only month and day count; a date in the viewed year never sets a birth year.
      const input: EntryInput = unknown.checked
        ? { kind, ...names, date: `${year}${birth.value.slice(4)}` }
        : { kind, ...names, date: birth.value, birthDate: birth.value };
      return { input };
    }
    const name = title.control.value.trim();
    const s = start();
    if (kind === 'vacation') {
      if (sidebar) {
        if (s === '' || until.value === '') problems.push('Pick a date.');
        else if (until.value < s) problems.push('"Until" must be on or after "From".');
        else if (s > `${year}-12-31` || until.value < `${year}-01-01`) problems.push(inYear);
      } else if (until.value === '' || until.value < s) problems.push('"Until" must be on or after this day.');
      if (name === '') problems.push('Add a destination.');
      return problems.length > 0 ? { problems } : { input: { kind, title: name, date: s, until: until.value } };
    }
    if (s === '') problems.push('Pick a date.');
    else if (sidebar && !s.startsWith(`${year}-`)) problems.push(inYear);
    if (kind === 'event' && endDate.value !== '' && s !== '' && endDate.value < s) {
      problems.push(sidebar ? '"Ends on" must be on or after the date.' : '"Ends on" must be on or after this day.');
    }
    if (name === '') problems.push(kind === 'todo' ? 'Add a to-do.' : 'Add a title.');
    if (problems.length > 0) return { problems };
    if (kind === 'todo') return { input: { kind, title: name, date: s } };
    return {
      input: {
        kind, title: name, date: s,
        ...(time.value === '' || multiDay() ? {} : { time: time.value }),
        ...(location.value.trim() === '' ? {} : { location: location.value.trim() }),
        ...(endDate.value === '' ? {} : { endDate: endDate.value }),
      },
    };
  };

  const reset = () => {
    for (const f of fields) f.control.value = '';
    defaults();
    show();
    syncHint();
  };

  defaults();
  show();
  syncHint();

  return {
    root,
    get kind() {
      return kind;
    },
    set kind(next: EntryKind) {
      kind = next;
      show();
    },
    first: () => fields.find((f) => !f.wrap.hidden)?.control ?? first,
    ready,
    read,
    reset,
  };
}
