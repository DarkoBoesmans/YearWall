import type { IsoDate } from '../core/dates';
import type { CalendarDocument } from '../model/document';
import { newId } from '../model/id';
import { QUARTERS } from '../model/habits';
import { defaultPlan, MAX_SLOTS, MIN_SLOTS, type Adventure, type YearPlan } from '../model/plan';
import type { DocUpdate } from './editor';

export interface PlanPanel {
  root: HTMLElement;
  /** Takes over the latest document; focused controls keep what the user is typing. */
  refresh(doc: CalendarDocument): void;
}

const TRACKING_HINT = 'Tick a habit each day on screen. It never marks the grid.';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function textInput(name: string, type: string, value: string): HTMLInputElement {
  const node = el('input', 'editor__input');
  node.name = name;
  node.type = type;
  node.value = value;
  return node;
}

function field(label: string, control: HTMLElement): HTMLLabelElement {
  const wrap = el('label', 'editor__field');
  wrap.append(el('span', 'editor__label', label), control);
  return wrap;
}

function checkbox(name: string, label: string, checked: boolean): { root: HTMLLabelElement; input: HTMLInputElement } {
  const root = el('label', 'layout-panel__check plan-panel__check');
  const input = el('input');
  input.type = 'checkbox';
  input.name = name;
  input.checked = checked;
  root.append(input, el('span', undefined, label));
  return { root, input };
}

/** The Year plan section. Emits updates touching only `plan`. */
export function mountPlanPanel(doc: CalendarDocument, onChange: (update: DocUpdate) => void): PlanPanel {
  let current = structuredClone(doc);
  // `current` only feeds rendering and validation; emitted updates never read it.
  const emitPlan = (change: (plan: YearPlan) => YearPlan) => {
    const update: DocUpdate = (d) => ({ ...d, plan: change(d.plan) });
    current = update(current);
    onChange(update);
  };

  const root = el('section', 'editor__section plan-panel');
  root.append(el('h3', 'editor__subheading', 'Year plan'));

  // --- Big goal ---
  const goal = textInput('goal', 'text', doc.plan.goal.text);
  goal.addEventListener('input', () => {
    const text = goal.value;
    emitPlan((p) => ({ ...p, goal: { ...p.goal, text } }));
  });

  // --- Adventures ---
  const list = el('ul', 'plan-panel__list');
  const addButton = el('button', 'editor__button plan-panel__add', '+ Add adventure');
  addButton.type = 'button';
  const slots = textInput('slots', 'number', String(doc.plan.adventures.slots));
  slots.min = String(MIN_SLOTS);
  slots.max = String(MAX_SLOTS);
  slots.step = '1';

  const updateAdventure = (id: string, change: (a: Adventure) => Adventure) =>
    emitPlan((p) => ({
      ...p,
      adventures: { ...p.adventures, items: p.adventures.items.map((a) => (a.id === id ? change(a) : a)) },
    }));
  const withDates = (a: Adventure, start: IsoDate | undefined, end: IsoDate | undefined): Adventure => {
    const { id, title } = a;
    return { id, title, ...(start === undefined ? {} : { start }), ...(end === undefined ? {} : { end }) };
  };

  const buildRow = (item: Adventure): HTMLLIElement => {
    const row = el('li', 'plan-panel__row');
    const title = textInput('adventure-title', 'text', item.title);
    title.placeholder = 'Adventure';
    const from = textInput('adventure-from', 'date', item.start ?? '');
    const to = textInput('adventure-to', 'date', item.end ?? '');
    const error = el('p', 'data-panel__error plan-panel__error');
    error.setAttribute('role', 'alert');
    const remove = el('button', 'editor__button editor__button--quiet data-panel__button plan-panel__delete', 'Delete');
    remove.type = 'button';
    const labelRemove = (name: string) => remove.setAttribute('aria-label', `Delete adventure ${name}`.trim());
    labelRemove(item.title);

    const inYear = (value: string) => value.startsWith(`${current.year}-`);
    const outside = `Pick a date in ${current.year}.`;
    title.addEventListener('input', () => {
      const value = title.value;
      updateAdventure(item.id, (a) => ({ ...a, title: value }));
      labelRemove(value.trim());
    });
    const onFrom = () => {
      if (from.value !== '' && !inYear(from.value)) {
        error.textContent = `Pick a date in ${current.year}.`;
        return;
      }
      if (from.value === '') to.value = '';
      if (to.value !== '' && to.value < from.value) {
        error.textContent = 'End must be on or after start.';
        return;
      }
      error.textContent = '';
      const start = from.value === '' ? undefined : from.value;
      const end = to.value === '' ? undefined : to.value;
      updateAdventure(item.id, (a) => withDates(a, start, end));
    };
    const onTo = () => {
      if (to.value !== '' && !inYear(to.value)) {
        error.textContent = outside;
        return;
      }
      if (to.value !== '' && from.value === '') {
        error.textContent = 'Pick a start date first.';
        return;
      }
      if (to.value !== '' && to.value < from.value) {
        error.textContent = 'End must be on or after start.';
        return;
      }
      error.textContent = '';
      const end = to.value === '' ? undefined : to.value;
      updateAdventure(item.id, (a) => withDates(a, a.start, end));
    };
    for (const type of ['input', 'change']) {
      from.addEventListener(type, onFrom);
      to.addEventListener(type, onTo);
    }
    remove.addEventListener('click', () => {
      emitPlan((p) => ({
        ...p,
        adventures: { ...p.adventures, items: p.adventures.items.filter((a) => a.id !== item.id) },
      }));
      renderRows();
    });

    const dates = el('div', 'plan-panel__dates');
    dates.append(field('From', from), field('To (optional)', to));
    row.append(field('Title', title), dates, error, remove);
    return row;
  };

  let renderedIds = '';
  const idsOf = (plan: YearPlan) => plan.adventures.items.map((a) => a.id).join(',');
  const syncAdd = () => {
    addButton.disabled = current.plan.adventures.items.length >= MAX_SLOTS;
  };
  const renderRows = () => {
    list.replaceChildren(...current.plan.adventures.items.map(buildRow));
    renderedIds = idsOf(current.plan);
    syncAdd();
  };
  addButton.addEventListener('click', () => {
    if (current.plan.adventures.items.length >= MAX_SLOTS) return;
    const item: Adventure = { id: newId(), title: '' };
    emitPlan((p) => ({ ...p, adventures: { ...p.adventures, items: [...p.adventures.items, item] } }));
    renderRows();
  });
  slots.addEventListener('input', () => {
    const n = Math.round(slots.valueAsNumber);
    if (!Number.isFinite(n)) return;
    const value = Math.min(MAX_SLOTS, Math.max(MIN_SLOTS, n));
    emitPlan((p) => ({ ...p, adventures: { ...p.adventures, slots: value } }));
  });
  slots.addEventListener('change', () => {
    slots.value = String(current.plan.adventures.slots);
  });
  renderRows();

  // --- Habits ---
  const habitFields = QUARTERS.map((q) => {
    const input = textInput(`habit-${q}`, 'text', doc.plan.habits.items[q]);
    input.addEventListener('input', () => {
      const value = input.value;
      emitPlan((p) => ({ ...p, habits: { ...p.habits, items: { ...p.habits.items, [q]: value } } }));
    });
    return { q, input, root: field(q.toUpperCase(), input) };
  });

  // --- Show toggles and tracking ---
  const defaults = defaultPlan();
  const toggle = (name: string, label: string, checked: boolean, apply: (p: YearPlan, on: boolean) => YearPlan) => {
    const box = checkbox(name, label, checked);
    box.input.addEventListener('change', () => {
      const on = box.input.checked;
      emitPlan((p) => apply(p, on));
    });
    return box;
  };
  const showGoal = toggle('show-goal', 'Show big goal', doc.plan.goal.show, (p, on) => ({ ...p, goal: { ...p.goal, show: on } }));
  const showAdventures = toggle('show-adventures', 'Show adventures', doc.plan.adventures.show, (p, on) => ({
    ...p,
    adventures: { ...p.adventures, show: on },
  }));
  const showHabits = toggle('show-habits', 'Show habits', doc.plan.habits.show, (p, on) => ({ ...p, habits: { ...p.habits, show: on } }));
  const tracking = toggle('tracking', 'Track habits', doc.plan.tracking, (p, on) => ({ ...p, tracking: on }));
  tracking.input.setAttribute('aria-describedby', 'plan-tracking-hint');
  const trackingHint = el('p', 'editor__note', TRACKING_HINT);
  trackingHint.id = 'plan-tracking-hint';

  // --- Rename ---
  const renameInput = (name: string, label: string, value: string, fallback: string, apply: (p: YearPlan, v: string) => YearPlan) => {
    const input = textInput(name, 'text', value);
    input.addEventListener('input', () => {
      const text = input.value.trim() === '' ? fallback : input.value;
      emitPlan((p) => apply(p, text));
    });
    return { input, root: field(label, input) };
  };
  const rename = [
    renameInput('plan-title', 'Block title', doc.plan.title, defaults.title, (p, v) => ({ ...p, title: v })),
    renameInput('goal-label', 'Goal label', doc.plan.goal.label, defaults.goal.label, (p, v) => ({ ...p, goal: { ...p.goal, label: v } })),
    renameInput('adventures-label', 'Adventures label', doc.plan.adventures.label, defaults.adventures.label, (p, v) => ({
      ...p,
      adventures: { ...p.adventures, label: v },
    })),
    renameInput('habits-label', 'Habits label', doc.plan.habits.label, defaults.habits.label, (p, v) => ({ ...p, habits: { ...p.habits, label: v } })),
  ];
  const details = el('details', 'plan-panel__rename');
  details.append(el('summary', 'editor__summary editor__group', 'Rename'), ...rename.map((r) => r.root));

  const group = (title: string, ...children: HTMLElement[]) => {
    const wrap = el('div', 'plan-panel__group');
    wrap.append(el('h4', 'editor__group', title), ...children);
    return wrap;
  };
  root.append(
    field('Big goal', goal),
    group('Adventures', list, addButton, field('Slots on the poster', slots)),
    group('Habits', ...habitFields.map((h) => h.root)),
    group('Show', showGoal.root, showAdventures.root, showHabits.root),
    tracking.root,
    trackingHint,
    details,
  );

  const sync = (input: HTMLInputElement, value: string) => {
    if (document.activeElement !== input) input.value = value;
  };
  return {
    root,
    refresh(next) {
      current = structuredClone(next);
      const plan = next.plan;
      sync(goal, plan.goal.text);
      sync(slots, String(plan.adventures.slots));
      for (const h of habitFields) sync(h.input, plan.habits.items[h.q]);
      showGoal.input.checked = plan.goal.show;
      showAdventures.input.checked = plan.adventures.show;
      showHabits.input.checked = plan.habits.show;
      tracking.input.checked = plan.tracking;
      sync(rename[0]?.input ?? goal, plan.title);
      sync(rename[1]?.input ?? goal, plan.goal.label);
      sync(rename[2]?.input ?? goal, plan.adventures.label);
      sync(rename[3]?.input ?? goal, plan.habits.label);
      if (idsOf(plan) !== renderedIds && !list.contains(document.activeElement)) renderRows();
      else syncAdd();
    },
  };
}
