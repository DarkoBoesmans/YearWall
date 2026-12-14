import { isRealDate, type IsoDate } from '../core/dates';
import { newId } from './id';
import { QUARTERS, type Quarter } from './habits';

export interface Adventure { id: string; title: string; start?: IsoDate; end?: IsoDate }
export interface YearPlan {
  title: string;
  goal: { label: string; text: string; show: boolean };
  adventures: { label: string; show: boolean; slots: number; items: Adventure[] };
  habits: { label: string; show: boolean; items: Record<Quarter, string> };
  tracking: boolean;
}

export const MIN_SLOTS = 1;
export const MAX_SLOTS = 12;

export function defaultPlan(): YearPlan {
  return {
    title: 'Year plan',
    goal: { label: 'Big goal', text: '', show: true },
    adventures: { label: 'Adventures', show: true, slots: 5, items: [] },
    habits: { label: 'Habits', show: true, items: { q1: '', q2: '', q3: '', q4: '' } },
    tracking: false,
  };
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown, fallback: string): string => (typeof v === 'string' ? v : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

/** Keeps an empty title: a row added in the editor must survive a reload. */
function parseAdventure(value: unknown): Adventure | undefined {
  const a = obj(value);
  const title = typeof a['title'] === 'string' ? a['title'].trim() : '';
  const id = typeof a['id'] === 'string' && a['id'] !== '' ? a['id'] : newId();
  const start = isRealDate(a['start']) ? a['start'] : undefined;
  const end = isRealDate(a['end']) ? a['end'] : undefined;
  if (start === undefined) return { id, title };
  if (end === undefined) return { id, title, start };
  return end < start ? { id, title } : { id, title, start, end };
}

export function parsePlan(value: unknown): YearPlan {
  const d = defaultPlan();
  const input = obj(value);
  const goal = obj(input['goal']);
  const adv = obj(input['adventures']);
  const habits = obj(input['habits']);
  const habitItems = obj(habits['items']);
  const slots = typeof adv['slots'] === 'number' && Number.isFinite(adv['slots'])
    ? Math.min(MAX_SLOTS, Math.max(MIN_SLOTS, Math.round(adv['slots'])))
    : d.adventures.slots;
  return {
    title: str(input['title'], d.title),
    goal: { label: str(goal['label'], d.goal.label), text: str(goal['text'], ''), show: bool(goal['show'], true) },
    adventures: {
      label: str(adv['label'], d.adventures.label),
      show: bool(adv['show'], true),
      slots,
      items: Array.isArray(adv['items']) ? (adv['items'] as unknown[]).flatMap((a) => parseAdventure(a) ?? []) : [],
    },
    habits: {
      label: str(habits['label'], d.habits.label),
      show: bool(habits['show'], true),
      items: Object.fromEntries(QUARTERS.map((q) => [q, str(habitItems[q], '')])) as Record<Quarter, string>,
    },
    tracking: bool(input['tracking'], false),
  };
}

/** The plan with only its structure (title, labels, show flags, slots, tracking); texts and items are cleared. */
export function planStructure(plan: YearPlan): YearPlan {
  const d = defaultPlan();
  const copy = structuredClone(plan);
  copy.goal.text = '';
  copy.adventures.items = [];
  copy.habits.items = d.habits.items;
  return copy;
}
