import { FALLBACK_CATEGORY, type CalendarDocument, type IcalSource } from '../model/document';
import { newId } from '../model/id';
import { IcalError, MAX_ICAL_EVENTS, parseIcal } from '../sources/ical';
import { fetchIcal, normaliseIcalUrl, readIcalFile } from '../sources/ical-fetch';
import { choiceGroup } from './choice';
import type { DocUpdate } from './editor';

export interface SourcesPanelHandle {
  root: HTMLElement;
  refresh(doc: CalendarDocument): void;
}

type Origin = 'url' | 'file';

const HINT =
  'Paste an .ics link (Google Calendar: "Secret address in iCal format") or upload an .ics file.';
const SKIPPED_NOTE =
  "Some repeating events use rules YearWall doesn't support yet; only their first date is shown.";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function field(name: string, type: string): HTMLInputElement {
  const node = el('input', 'editor__input');
  node.name = name;
  node.type = type;
  return node;
}

function labelled(label: string, control: HTMLElement): HTMLLabelElement {
  const wrap = el('label', 'editor__field');
  wrap.append(el('span', 'editor__label', label), control);
  return wrap;
}

function button(label: string, ariaLabel?: string, quiet = false): HTMLButtonElement {
  const node = el(
    'button',
    `editor__button data-panel__button${quiet ? ' editor__button--quiet' : ''}`,
    label,
  );
  node.type = 'button';
  if (ariaLabel) node.setAttribute('aria-label', ariaLabel);
  return node;
}

/** Fetches or reads the text, parses it and returns the parsed part of a source. Throws `IcalError`. */
async function load(origin: IcalSource['origin'], file: File | undefined, fetchFn: typeof fetch) {
  const text =
    origin.kind === 'url'
      ? await fetchIcal(origin.url, fetchFn)
      : await readIcalFile(requireFile(file));
  const parsed = parseIcal(text);
  const events = parsed.events.slice(0, MAX_ICAL_EVENTS);
  // parseIcal only counts; it cannot say which events were skipped, so the count is capped by the kept events.
  return {
    events,
    skippedRules: Math.min(parsed.skippedRules, events.length),
    fetchedAt: new Date().toISOString(),
  };
}

function requireFile(file: File | undefined): File {
  if (!file) throw new IcalError('Choose an .ics file.');
  return file;
}

/** The "Calendars (iCal)" subsection. Emits `DocUpdate`s that touch only `sources.ical`. */
export function mountSourcesPanel(
  doc: CalendarDocument,
  onChange: (update: DocUpdate) => void,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): SourcesPanelHandle {
  let current = structuredClone(doc);
  /** Control to focus after the list re-renders: the source id and which of its controls. */
  let focusTarget: { id: string; role: string } | 'form' | null = null;
  const emit = (update: DocUpdate) => {
    current = update(current);
    onChange(update);
    renderList();
    restoreFocus();
  };
  const restoreFocus = () => {
    const target = focusTarget;
    focusTarget = null;
    if (target === null) return;
    const node =
      target === 'form'
        ? name
        : [...listEl.querySelectorAll<HTMLElement>('[data-source-id]')].find(
            (n) => n.dataset.sourceId === target.id && n.dataset.role === target.role,
          );
    node?.focus();
  };
  const setIcal = (id: string, patch: Partial<IcalSource>) =>
    emit((d) => ({
      ...d,
      sources: {
        ...d.sources,
        ical: d.sources.ical.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      },
    }));

  const root = el('section', 'data-panel__section sources-panel');
  root.append(el('h3', 'data-panel__heading', 'Calendars (iCal)'));
  const body = el('div', 'data-panel__body');
  root.append(body);

  // --- Add form ---
  const name = field('sourceName', 'text');
  const category = el('select', 'editor__input');
  category.name = 'sourceCategory';
  const origin = choiceGroup<Origin>(
    'sourceOrigin',
    'Source',
    [
      { value: 'url', label: 'Link' },
      { value: 'file', label: 'File' },
    ],
    'url',
    () => syncOrigin(),
  );
  const url = field('sourceUrl', 'url');
  const file = field('sourceFile', 'file');
  file.accept = '.ics,text/calendar';
  const urlField = labelled('Link', url);
  const fileField = labelled('File', file);
  const hint = el('p', 'editor__note', HINT);
  const addError = el('p', 'data-panel__error');
  addError.setAttribute('role', 'alert');
  const addButton = button('Add calendar');

  const syncOrigin = () => {
    urlField.hidden = origin.value !== 'url';
    fileField.hidden = origin.value !== 'file';
    addError.textContent = '';
  };

  const syncCategories = () => {
    const previous = category.value;
    category.replaceChildren(
      ...current.categories.map((c) => {
        const option = el('option', undefined, c.name);
        option.value = c.id;
        return option;
      }),
    );
    category.value = current.categories.some((c) => c.id === previous)
      ? previous
      : FALLBACK_CATEGORY;
  };

  let busy = false;
  const run = async (
    work: () => Promise<DocUpdate>,
    errorTarget: HTMLElement,
    controls: HTMLButtonElement[],
  ) => {
    if (busy) return;
    busy = true;
    controls.forEach((c) => (c.disabled = true));
    errorTarget.textContent = '';
    try {
      emit(await work());
      return true;
    } catch (error) {
      errorTarget.textContent =
        error instanceof IcalError ? error.message : "This calendar couldn't be read.";
      return false;
    } finally {
      busy = false;
      controls.forEach((c) => (c.disabled = false));
      restoreFocus();
    }
  };

  addButton.addEventListener('click', () => {
    const kind = origin.value;
    const year = current.year;
    const picked = file.files?.[0];
    const categoryId = current.categories.some((c) => c.id === category.value)
      ? category.value
      : FALLBACK_CATEGORY;
    void run(
      async () => {
        let source: IcalSource['origin'];
        if (kind === 'url') {
          const href = normaliseIcalUrl(url.value);
          if (href === null)
            throw new IcalError('Enter a link starting with http://, https:// or webcal://.');
          source = { kind: 'url', url: href };
        } else source = { kind: 'file', fileName: requireFile(picked).name };
        const parsed = await load(source, picked, fetchFn);
        const fallbackName =
          source.kind === 'file' ? source.fileName : new URL(source.url).hostname;
        const added: IcalSource = {
          id: newId(),
          name: name.value.trim() || fallbackName,
          categoryId,
          enabled: true,
          origin: source,
          ...parsed,
        };
        // A result for another year's document is dropped (the user switched year while it loaded).
        if (current.year !== year)
          throw new IcalError('The year changed while loading; add the calendar again.');
        return (d) =>
          d.year !== year
            ? d
            : { ...d, sources: { ...d.sources, ical: [...d.sources.ical, added] } };
      },
      addError,
      [addButton],
    ).then((ok) => {
      if (!ok) return;
      name.value = '';
      url.value = '';
      file.value = '';
    });
  });
  for (const f of [name, url, file]) {
    f.addEventListener('keydown', (e: Event) => {
      if ((e as KeyboardEvent).key !== 'Enter') return;
      e.preventDefault();
      addButton.click();
    });
  }

  // --- List ---
  const listEl = el('ul', 'data-panel__list');
  const empty = el('p', 'editor__note', 'No calendars added yet.');
  const renderList = () => {
    const sources = current.sources.ical;
    empty.hidden = sources.length > 0;
    listEl.replaceChildren(
      ...sources.map((s) => {
        const item = el('li', 'sources-panel__item');
        const head = el('div', 'sources-panel__head');
        const swatch = el('span', 'sources-panel__swatch');
        swatch.setAttribute('aria-hidden', 'true');
        swatch.style.backgroundColor =
          current.categories.find((c) => c.id === s.categoryId)?.color ?? '';
        const text = el('span', 'data-panel__item-text');
        const detail =
          s.origin.kind === 'file'
            ? `${s.events.length} events · from ${s.origin.fileName}`
            : `${s.events.length} events · updated ${s.fetchedAt === null ? 'never' : s.fetchedAt.slice(0, 10)}`;
        text.append(
          el('span', 'data-panel__item-title', s.name),
          el('span', 'editor__note', detail),
        );
        head.append(swatch, text);

        const actions = el('div', 'sources-panel__actions');
        const show = field('sourceShow', 'checkbox');
        show.className = 'data-panel__check';
        show.checked = s.enabled;
        show.setAttribute('aria-label', `Show ${s.name}`);
        show.dataset.sourceId = s.id;
        show.dataset.role = 'show';
        show.addEventListener('change', () => {
          focusTarget = { id: s.id, role: 'show' };
          setIcal(s.id, { enabled: show.checked });
        });
        const showRow = el('label', 'data-panel__check-row');
        showRow.append(show, el('span', undefined, 'Show'));
        actions.append(showRow);

        const itemError = el('p', 'data-panel__error');
        itemError.setAttribute('role', 'alert');
        const sourceOrigin = s.origin;
        const year = current.year;
        if (sourceOrigin.kind === 'url') {
          const refresh = button('Refresh', `Refresh ${s.name}`, true);
          refresh.dataset.sourceId = s.id;
          refresh.dataset.role = 'refresh';
          refresh.addEventListener('click', () => {
            focusTarget = { id: s.id, role: 'refresh' };
          });
          refresh.addEventListener('click', () => {
            void run(
              async () => {
                const parsed = await load(sourceOrigin, undefined, fetchFn);
                if (current.year !== year)
                  throw new IcalError(
                    'The year changed while loading; refresh the calendar again.',
                  );
                return (d) =>
                  d.year !== year
                    ? d
                    : {
                        ...d,
                        sources: {
                          ...d.sources,
                          ical: d.sources.ical.map((x) =>
                            x.id === s.id ? { ...x, ...parsed } : x,
                          ),
                        },
                      };
              },
              itemError,
              [refresh],
            );
          });
          actions.append(refresh);
        }
        const remove = button('Remove', `Remove ${s.name}`, true);
        remove.dataset.sourceId = s.id;
        remove.dataset.role = 'remove';
        remove.addEventListener('click', () => {
          const rest = current.sources.ical;
          const next =
            rest[rest.findIndex((x) => x.id === s.id) + 1] ??
            rest[rest.findIndex((x) => x.id === s.id) - 1];
          focusTarget = next ? { id: next.id, role: 'remove' } : 'form';
          emit((d) => ({
            ...d,
            sources: { ...d.sources, ical: d.sources.ical.filter((x) => x.id !== s.id) },
          }));
        });
        actions.append(remove);

        item.append(head, actions);
        if (s.skippedRules > 0) item.append(el('p', 'editor__note', SKIPPED_NOTE));
        item.append(itemError);
        return item;
      }),
    );
  };

  body.append(
    listEl,
    empty,
    labelled('Name', name),
    labelled('Category', category),
    origin.root,
    urlField,
    fileField,
    hint,
    addError,
    addButton,
  );
  syncCategories();
  syncOrigin();
  renderList();

  return {
    root,
    refresh(next) {
      current = next;
      syncCategories();
      if (!listEl.contains(document.activeElement)) renderList();
    },
  };
}
