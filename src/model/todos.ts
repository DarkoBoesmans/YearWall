import { isRealDate, type IsoDate } from '../core/dates';
import type { CalendarDocument } from './document';

export interface Todo { id: string; date: IsoDate; text: string; done: boolean }

export function parseTodos(value: unknown): Todo[] {
  if (!Array.isArray(value)) return [];
  return (value as unknown[]).flatMap((t): Todo[] => {
    if (typeof t !== 'object' || t === null) return [];
    const o = t as Record<string, unknown>;
    if (typeof o['id'] !== 'string' || o['id'] === '' || !isRealDate(o['date']) || typeof o['text'] !== 'string') return [];
    const text = o['text'].trim();
    if (text === '') return [];
    return [{ id: o['id'], date: o['date'], text, done: o['done'] === true }];
  });
}

/** Today's items plus unfinished earlier ones, oldest first. Future items and done earlier items are left out. */
export function todayList(todos: Todo[], today: IsoDate): Todo[] {
  return todos.filter((t) => t.date === today || (t.date < today && !t.done)).sort((a, b) => a.date.localeCompare(b.date));
}

export function addTodo(doc: CalendarDocument, date: IsoDate, text: string, id: string): CalendarDocument {
  const clean = text.trim();
  return clean === '' ? doc : { ...doc, todos: [...doc.todos, { id, date, text: clean, done: false }] };
}

export function toggleTodo(doc: CalendarDocument, id: string): CalendarDocument {
  if (!doc.todos.some((t) => t.id === id)) return doc;
  return { ...doc, todos: doc.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) };
}

export function removeTodo(doc: CalendarDocument, id: string): CalendarDocument {
  return doc.todos.some((t) => t.id === id) ? { ...doc, todos: doc.todos.filter((t) => t.id !== id) } : doc;
}
