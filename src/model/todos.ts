import { isRealDate, type IsoDate } from '../core/dates';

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
