import type { IsoDate } from '../core/dates';
import type { DocUpdate } from '../editor/editor';
import { choiceGroup } from '../editor/choice';
import { entryFields } from '../editor/entry-fields';
import type { CalendarDocument } from '../model/document';
import { addEntry, formatDay, itemsOn, removeItem, type EntryKind } from '../model/entries';
import { newId } from '../model/id';
import { currentPoster } from './sheet-set';

export interface DayPopoverDeps {
  doc: () => CalendarDocument;
  emit: (update: DocUpdate) => void;
  /** Gets focus back when the popover closes while it holds focus. */
  returnFocus: HTMLElement;
  /** Called once, whatever closed the popover. */
  onClose?: () => void;
}

export interface DayPopoverHandle {
  /** Moves next to the day's (re-rendered) cell and refreshes the list; closes when the day is gone. */
  reposition(): void;
  close(): void;
}

/** Space (px) between the cell and the popover, and between the popover and the stage's visible edge. */
const GAP = 8;
/** Pointer travel (px) from which a press on the stage is a pan, not a click. */
export const DRAG_THRESHOLD_PX = 4;

/** At this width and below the popover is a bottom sheet (see _day-popover.css): CSS places it. */
const SHEET_QUERY = '(max-width: 600px)';
const isSheet = () => typeof window.matchMedia === 'function' && window.matchMedia(SHEET_QUERY).matches;

const CELL = (date: IsoDate) => `.year-grid__cell[data-date="${date}"], .week-grid__cell[data-date="${date}"]`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label: string, className: string, ariaLabel?: string): HTMLButtonElement {
  const node = el('button', className, label);
  node.type = 'button';
  if (ariaLabel) node.setAttribute('aria-label', ariaLabel);
  return node;
}

/** Opens a quick-add dialog for `date` next to its cell, inside `stage` (never inside the re-rendered poster). */
export function openDayPopover(stage: HTMLElement, date: IsoDate, deps: DayPopoverDeps): DayPopoverHandle {
  const label = formatDay(date);
  const root = el('div', 'day-popover');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', label);
  const heading = el('h2', 'day-popover__heading', label);

  const list = el('ul', 'day-popover__list');
  const empty = el('p', 'day-popover__empty', 'Nothing on this day yet.');

  const form = el('div', 'day-popover__form');
  /** Set while arrow keys move through the Type radios, so focus stays on the radios. */
  let arrowing = false;
  const type = choiceGroup<EntryKind>(
    'dayType',
    'Type',
    [
      { value: 'birthday', label: 'Birthday' },
      { value: 'vacation', label: 'Vacation' },
      { value: 'event', label: 'Event' },
      { value: 'todo', label: 'To-do' },
    ],
    'event',
    () => {
      syncType();
      if (!arrowing) fields.first().focus();
    },
  );
  type.root.addEventListener('keydown', (e) => {
    arrowing = e.key.startsWith('Arrow');
  });
  type.root.addEventListener('pointerdown', () => {
    arrowing = false;
  });
  const fields = entryFields({ prefix: 'day', day: date, year: () => deps.doc().year });
  const error = el('p', 'day-popover__error');
  error.setAttribute('role', 'alert');
  const add = button('Add', 'editor__button day-popover__add');
  form.append(type.root, fields.root, error, add);
  root.append(heading, list, empty, form);

  const syncType = () => {
    fields.kind = type.value;
    error.textContent = '';
  };

  const renderList = () => {
    const items = itemsOn(deps.doc(), date);
    empty.hidden = items.length > 0;
    list.replaceChildren(
      ...items.map((item) => {
        const row = el('li', 'day-popover__item');
        row.append(el('span', 'day-popover__label', item.label));
        if (item.removable) {
          const remove = button('Remove', 'editor__button editor__button--quiet day-popover__remove', `Remove ${item.title}`);
          remove.addEventListener('click', () => {
            deps.emit((d) => removeItem(d, item));
            renderList();
            fields.first().focus();
          });
          row.append(remove);
        }
        return row;
      }),
    );
  };

  const submit = () => {
    const result = fields.read();
    if ('problems' in result) {
      error.textContent = result.problems.join(' ');
      return;
    }
    error.textContent = '';
    const id = newId();
    fields.reset();
    deps.emit((d) => addEntry(d, result.input, id));
    renderList();
    fields.first().focus();
  };
  add.addEventListener('click', submit);
  // Enter in any field submits once the required fields are filled.
  fields.root.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    if (fields.ready()) submit();
  });

  let open = true;
  let cell: HTMLElement | null = null;

  const close = () => {
    if (!open) return;
    open = false;
    const hadFocus = root.contains(document.activeElement);
    cell?.classList.remove('is-open-day');
    root.remove();
    resize?.disconnect();
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('pointerdown', onPointer, true);
    if (hadFocus) deps.returnFocus.focus({ preventScroll: true });
    deps.onClose?.();
  };
  /** Escape closes only from inside the popover or the stage; the sidebar keeps its own Escape. */
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    // The popover lives inside the stage. Clicking its non-focusable text blurs the field, so the target is then the body.
    if (!(e.target instanceof Node) || !(stage.contains(e.target) || e.target === document.body)) return;
    e.preventDefault();
    close();
  };
  /**
   * A press outside closes; a day cell is left to the stage's click handler (same day closes, another day moves).
   * A press on the stage closes only when released without a drag, so a pan keeps the popover open.
   */
  const onPointer = (e: PointerEvent) => {
    const target = e.target instanceof Node ? e.target : null;
    if (target && root.contains(target)) return;
    if (target instanceof Element && stage.contains(target)) {
      if (target.closest('.year-grid__cell[data-date], .week-grid__cell[data-date]')) return;
      const { clientX, clientY } = e;
      const onUp = (up: PointerEvent) => {
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (up.type === 'pointerup' && Math.hypot(up.clientX - clientX, up.clientY - clientY) < DRAG_THRESHOLD_PX) close();
      };
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      return;
    }
    close();
  };

  const place = (target: HTMLElement) => {
    if (isSheet()) {
      root.style.removeProperty('left');
      root.style.removeProperty('top');
      return;
    }
    const box = stage.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    // Stage content coordinates: what `left` / `top` of an absolute child of the scrolled stage mean.
    const x0 = stage.scrollLeft - stage.clientLeft - box.left;
    const y0 = stage.scrollTop - stage.clientTop - box.top;
    const view = { left: stage.scrollLeft, top: stage.scrollTop, right: stage.scrollLeft + stage.clientWidth, bottom: stage.scrollTop + stage.clientHeight };
    const w = root.offsetWidth;
    const h = root.offsetHeight;
    const right = r.right + x0 + GAP;
    const left = right + w <= view.right - GAP ? right : r.left + x0 - GAP - w;
    const x = Math.max(view.left + GAP, Math.min(left, view.right - GAP - w));
    const y = Math.max(view.top + GAP, Math.min(r.top + y0, view.bottom - GAP - h));
    root.style.left = `${x}px`;
    root.style.top = `${y}px`;
  };

  const reposition = () => {
    if (!open) return;
    const next = currentPoster(stage)?.querySelector<HTMLElement>(CELL(date)) ?? null; // only the sheet being edited
    if (!next) {
      close();
      return;
    }
    if (next !== cell) cell?.classList.remove('is-open-day');
    cell = next;
    cell.classList.add('is-open-day');
    if (!list.contains(document.activeElement)) renderList();
    place(cell);
  };

  // The list, the Until field and errors change the height: stay clear of the stage's edges.
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    if (open && cell) place(cell);
  });
  stage.append(root);
  resize?.observe(root);
  syncType();
  renderList();
  reposition();
  if (open) {
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer, true);
    fields.first().focus({ preventScroll: true });
  }
  return { reposition, close };
}
