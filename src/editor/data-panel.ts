import { daysInMonth, toIsoDate, type IsoDate } from '../core/dates';
import {
  DEFAULT_CATEGORIES,
  EVENT_COLOR,
  FALLBACK_CATEGORY,
  removeCategory,
  type CalendarDocument,
  type CalendarEvent,
} from '../model/document';
import { newId } from '../model/id';
import { addEntry, eventDetails, type EntryInput, type EntryKind } from '../model/entries';
import { entryFields } from './entry-fields';
import { removeTodo, toggleTodo } from '../model/todos';
import { choiceGroup } from './choice';
import { mountSourcesPanel } from './sources-panel';
import type { DocUpdate } from './editor';
import {
  COMMUNITIES,
  hasSchoolHolidayData,
  SCHOOL_HOLIDAY_ATTRIBUTION,
  type Community,
} from '../sources/school-holidays';

const NEW_CATEGORY_NAME = 'New category';
const BUILT_IN = new Set(DEFAULT_CATEGORIES.map((c) => c.id));
/** Up to this many options the Event category is a radio group; more need a select. */
const MAX_CATEGORY_CHOICES = 5;
const COMMUNITY_LABELS: Record<Community, string> = {
  'BE-NL': 'Flemish',
  'BE-FR': 'French',
  'BE-DE': 'German-speaking',
};

export interface DataPanelHandle {
  /** Re-renders the lists from the latest document; a list holding focus is left alone. */
  refresh(doc: CalendarDocument): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function input(name: string, type: string, value = ''): HTMLInputElement {
  const node = el('input', 'editor__input');
  node.name = name;
  node.type = type;
  node.value = value;
  return node;
}

/** `quiet` is the secondary style used for Delete and Remove. */
function button(label: string, ariaLabel?: string, quiet = false): HTMLButtonElement {
  const node = el('button', `editor__button data-panel__button${quiet ? ' editor__button--quiet' : ''}`, label);
  node.type = 'button';
  if (ariaLabel) node.setAttribute('aria-label', ariaLabel);
  return node;
}

function labelled(label: string, control: HTMLElement): HTMLLabelElement {
  const wrap = el('label', 'editor__field');
  wrap.append(el('span', 'editor__label', label), control);
  return wrap;
}

function section(title: string): { root: HTMLElement; body: HTMLElement } {
  const root = el('section', 'data-panel__section');
  const heading = el('h3', 'editor__subheading', title);
  root.append(heading);
  const body = el('div', 'data-panel__body');
  root.append(body);
  return { root, body };
}

function select(name: string, options: ReadonlyArray<[string, string]>): HTMLSelectElement {
  const node = el('select', 'editor__input');
  node.name = name;
  setOptions(node, options);
  return node;
}

function setOptions(node: HTMLSelectElement, options: ReadonlyArray<[string, string]>, fallback?: string): void {
  const previous = node.value;
  node.replaceChildren(
    ...options.map(([value, label]) => {
      const option = el('option', undefined, label);
      option.value = value;
      return option;
    }),
  );
  const has = (v: string | undefined) => v !== undefined && options.some(([value]) => value === v);
  if (has(previous)) node.value = previous;
  else if (has(fallback)) node.value = fallback ?? '';
}

interface Entry {
  event: CalendarEvent;
  sortKey: IsoDate;
  when: string;
}

function entriesFor(doc: CalendarDocument): Entry[] {
  const yearStart = `${doc.year}-01-01`;
  const yearEnd = `${doc.year}-12-31`;
  const entries: Entry[] = [];
  doc.events.forEach((event) => {
    if (event.kind === 'day') {
      if (event.date.startsWith(`${doc.year}-`)) entries.push({ event, sortKey: event.date, when: event.date });
    } else if (event.kind === 'range') {
      if (event.start <= yearEnd && event.end >= yearStart) {
        const sortKey = event.start < yearStart ? yearStart : event.start;
        entries.push({ event, sortKey, when: `${event.start} to ${event.end}` });
      }
    } else {
      const day = Math.min(event.day, daysInMonth(doc.year, event.month));
      const date = toIsoDate(doc.year, event.month, day);
      entries.push({ event, sortKey: date, when: date });
    }
  });
  return entries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
}

/** Adds `.data-panel` to `container` (the Content tab panel). Emits `DocUpdate`s touching only events, categories, sources and to-dos.
 *  `blocks` (the Year plan and Notes sections) are placed after To-do; they emit through their own panels. */
export function mountDataPanel(
  container: HTMLElement,
  doc: CalendarDocument,
  onChange: (update: DocUpdate) => void,
  blocks: HTMLElement[] = [],
): DataPanelHandle {
  let current = structuredClone(doc);
  // `current` only feeds rendering and validation; emitted updates never read it.
  const emit = (update: DocUpdate) => {
    current = update(current);
    onChange(update);
  };

  const panel = el('div', 'data-panel');

  // --- Add ---
  const add = section('Add');
  add.root.dataset['tour'] = 'add'; // the onboarding tour points here
  const type = choiceGroup<EntryKind>(
    'type',
    'Type',
    [
      { value: 'birthday', label: 'Birthday' },
      { value: 'vacation', label: 'Vacation' },
      { value: 'event', label: 'Event' },
      { value: 'todo', label: 'To-do' },
    ],
    'event',
    () => syncType(),
  );
  const fields = entryFields({ prefix: 'event', year: () => current.year });
  // Event only, and only once the user has made a category of their own: Type already picks the built-in one.
  const categoryField = el('div', 'data-panel__category');
  let categoryKey = '';
  let categoryValue: () => string = () => FALLBACK_CATEGORY;
  const eventCategories = () => current.categories.filter((c) => c.id === FALLBACK_CATEGORY || !BUILT_IN.has(c.id));
  const syncCategoryChoice = () => {
    const options = eventCategories();
    const key = JSON.stringify(options.map((c) => [c.id, c.name]));
    if (key === categoryKey) return;
    categoryKey = key;
    const previous = categoryValue();
    const selected = options.some((c) => c.id === previous) ? previous : FALLBACK_CATEGORY;
    if (options.length <= 1) {
      categoryField.replaceChildren();
      categoryValue = () => FALLBACK_CATEGORY;
    } else if (options.length <= MAX_CATEGORY_CHOICES) {
      const group = choiceGroup<string>('category', 'Category', options.map((c) => ({ value: c.id, label: c.name })), selected, () => {});
      categoryField.replaceChildren(group.root);
      categoryValue = () => group.value;
    } else {
      const node = select('category', options.map((c) => [c.id, c.name]));
      node.value = selected;
      categoryField.replaceChildren(labelled('Category', node));
      categoryValue = () => node.value || FALLBACK_CATEGORY;
    }
    syncCategoryHidden();
  };
  const syncCategoryHidden = () => {
    categoryField.hidden = kind() !== 'event' || categoryField.childElementCount === 0;
  };
  const errors = el('p', 'data-panel__error');
  errors.setAttribute('role', 'alert');
  const addButton = button('Add');

  const kind = (): EntryKind => type.value;
  const syncType = () => {
    fields.kind = kind();
    syncCategoryHidden();
    errors.textContent = '';
  };

  const submit = () => {
    const k = kind();
    const result = fields.read();
    if ('problems' in result) {
      errors.textContent = result.problems.join(' ');
      return;
    }
    errors.textContent = '';
    const id = newId();
    const entry: EntryInput = k === 'event' ? { ...result.input, categoryId: categoryValue() } : result.input;
    fields.reset();
    emit((d) => addEntry(d, entry, id));
    if (k === 'todo') renderTodos();
    else renderList();
  };
  addButton.addEventListener('click', submit);
  // Enter in an Add field adds the entry (once the required fields are filled) instead of submitting the editor form.
  for (const field of [type.root, fields.root, categoryField]) {
    field.addEventListener('keydown', (e: Event) => {
      if ((e as KeyboardEvent).key !== 'Enter') return;
      e.preventDefault();
      if (fields.ready()) submit();
    });
  }

  add.body.append(type.root, fields.root, categoryField, errors, addButton);

  // --- This year ---
  const list = section('This year');
  const listEl = el('ul', 'data-panel__list');
  const empty = el('p', 'editor__note', 'Nothing added for this year yet.');
  list.body.append(listEl, empty);

  const renderList = () => {
    const entries = entriesFor(current);
    empty.hidden = entries.length > 0;
    listEl.replaceChildren(
      ...entries.map(({ event, when }) => {
        const item = el('li', 'data-panel__item');
        const text = el('span', 'data-panel__item-text');
        text.append(el('span', 'data-panel__item-title', event.title), el('span', 'editor__hint', [when, ...eventDetails(event, current.year)].join(' · ')));
        const del = button('Delete', `Delete ${event.title}`, true);
        const target = JSON.stringify(event);
        del.addEventListener('click', () => {
          // Match by content, not index (the live document may differ) and not id alone (ids can repeat).
          emit((d) => {
            const at = d.events.findIndex((e) => JSON.stringify(e) === target);
            return at < 0 ? d : { ...d, events: d.events.filter((_, i) => i !== at) };
          });
          renderList();
        });
        item.append(text, del);
        return item;
      }),
    );
  };

  // --- To-do ---
  const todos = section('To-do');
  const todoEl = el('ul', 'data-panel__list');
  const noTodos = el('p', 'editor__note', 'No to-dos yet.');
  todos.body.append(todoEl, noTodos);

  const renderTodos = () => {
    const sorted = [...current.todos].sort((a, b) => a.date.localeCompare(b.date));
    noTodos.hidden = sorted.length > 0;
    todoEl.replaceChildren(
      ...sorted.map((todo, i) => {
        const item = el('li', 'data-panel__item data-panel__todo');
        const text = el('span', 'data-panel__item-text');
        text.append(el('span', 'data-panel__item-title', todo.text), el('span', 'editor__hint', todo.date));
        const done = el('label', 'data-panel__check-row');
        const box = input('todoDone', 'checkbox');
        box.className = 'data-panel__check';
        box.checked = todo.done;
        box.setAttribute('aria-label', `Done: ${todo.text}`);
        box.addEventListener('change', () => emit((d) => toggleTodo(d, todo.id)));
        done.append(box, el('span', undefined, 'Done'));
        const del = button('Delete', `Delete to-do ${todo.text}`, true);
        del.addEventListener('click', () => {
          emit((d) => removeTodo(d, todo.id));
          renderTodos();
          const next = sorted[i + 1] ?? sorted[i - 1];
          const target = next ? [...todoEl.querySelectorAll<HTMLInputElement>('input[type=checkbox]')].find((b) => b.getAttribute('aria-label') === `Done: ${next.text}`) : undefined;
          (target ?? fields.first()).focus();
        });
        item.append(text, done, del);
        return item;
      }),
    );
  };

  // --- Categories ---
  const cats = section('Categories');
  const catList = el('ul', 'data-panel__list');
  const addCategory = button('Add category');
  cats.body.append(catList, addCategory);

  const renderCategories = () => {
    syncCategoryChoice();
    catList.replaceChildren(
      ...current.categories.map((c) => {
        const item = el('li', 'data-panel__item');
        const name = input('categoryName', 'text', c.name);
        name.setAttribute('aria-label', `Name of category ${c.name}`);
        const color = input('categoryColor', 'color', c.color);
        color.className = 'data-panel__color';
        color.setAttribute('aria-label', `Color of category ${c.name}`);
        const update = (patch: { name?: string; color?: string }) =>
          emit((d) => ({ ...d, categories: d.categories.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) }));
        name.addEventListener('input', () => {
          if (name.value.trim() === '') return;
          update({ name: name.value.trim() });
          syncCategoryChoice();
        });
        color.addEventListener('input', () => update({ color: color.value }));
        item.append(name, color);
        const remove = button('Remove', `Remove category ${c.name}`, true);
        if (BUILT_IN.has(c.id)) {
          // Kept (disabled) so every row lines up.
          remove.disabled = true;
          remove.title = 'Built-in category';
        } else {
          remove.addEventListener('click', () => {
            emit((d) => removeCategory(d, c.id));
            renderCategories();
          });
        }
        item.append(remove);
        return item;
      }),
    );
  };
  addCategory.addEventListener('click', () => {
    const created = { id: newId(), name: NEW_CATEGORY_NAME, color: EVENT_COLOR };
    emit((d) => ({ ...d, categories: [...d.categories, created] }));
    renderCategories();
  });

  // --- Holidays ---
  const holidays = section('Holidays');
  const publicBox = input('publicHolidays', 'checkbox');
  publicBox.checked = current.sources.publicHolidays;
  publicBox.className = 'data-panel__check';
  const schoolBox = input('schoolHolidays', 'checkbox');
  schoolBox.checked = current.sources.schoolHolidays.enabled;
  schoolBox.className = 'data-panel__check';
  const community = choiceGroup<Community>(
    'community',
    'Community',
    COMMUNITIES.map((c) => ({ value: c, label: COMMUNITY_LABELS[c] })),
    current.sources.schoolHolidays.community,
    () => emitSources(),
  );
  const schoolHint = el('p', 'editor__note', 'Off by default. Turn on to shade Belgian school holidays on the poster.');
  const noData = el('p', 'editor__note', 'No school holiday data for this year');
  const attribution = el('p', 'editor__note', SCHOOL_HOLIDAY_ATTRIBUTION);
  const checkRow = (label: string, box: HTMLInputElement) => {
    const row = el('label', 'data-panel__check-row');
    row.append(box, el('span', undefined, label));
    return row;
  };
  const syncHolidays = () => {
    community.root.hidden = !schoolBox.checked;
    attribution.hidden = !schoolBox.checked;
    const { enabled, community: c } = current.sources.schoolHolidays;
    noData.hidden = !enabled || hasSchoolHolidayData(current.year, c);
  };
  const emitSources = () => {
    const sources = {
      publicHolidays: publicBox.checked,
      schoolHolidays: { enabled: schoolBox.checked, community: community.value as Community },
    };
    emit((d) => ({ ...d, sources: { ...d.sources, ...sources } }));
    syncHolidays();
  };
  publicBox.addEventListener('change', emitSources);
  schoolBox.addEventListener('change', emitSources);
  holidays.body.append(
    checkRow('Belgian public holidays', publicBox),
    checkRow('School holidays', schoolBox),
    schoolHint,
    community.root,
    noData,
    attribution,
  );

  const sourcesPanel = mountSourcesPanel(doc, emit);
  for (const block of blocks) block.classList.add('data-panel__section');
  panel.append(add.root, list.root, todos.root, ...blocks, cats.root, holidays.root, sourcesPanel.root);
  container.querySelector('.data-panel')?.remove();
  container.append(panel);
  syncType();
  renderList();
  renderTodos();
  renderCategories();
  syncHolidays();

  const holdsFocus = (node: HTMLElement) => node.contains(document.activeElement);

  return {
    refresh(next) {
      current = next;
      if (!holdsFocus(categoryField)) syncCategoryChoice();
      if (!holdsFocus(listEl)) renderList();
      if (!holdsFocus(todoEl)) renderTodos();
      if (!holdsFocus(catList)) renderCategories();
      publicBox.checked = next.sources.publicHolidays;
      schoolBox.checked = next.sources.schoolHolidays.enabled;
      community.value = next.sources.schoolHolidays.community;
      syncHolidays();
      sourcesPanel.refresh(next);
    },
  };
}
