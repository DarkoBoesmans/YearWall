import { describe, expect, it } from 'vitest';
import { createDefaultDocument } from '../../src/model/document';
import { addTodo, removeTodo, todayList, toggleTodo, type Todo } from '../../src/model/todos';

const t = (id: string, date: string, done = false): Todo => ({ id, date, text: id, done });

describe('todayList', () => {
  it('lists open earlier items and all of today, oldest first', () => {
    const list = todayList([t('b', '2026-03-12'), t('done-old', '2026-03-02', true), t('a', '2026-03-01'), t('done-today', '2026-03-12', true)], '2026-03-12');
    expect(list.map((x) => x.id)).toEqual(['a', 'b', 'done-today']);
  });
  it('excludes future dates', () => {
    expect(todayList([t('f', '2026-03-13')], '2026-03-12')).toEqual([]);
  });
});

describe('todo updates', () => {
  const doc = createDefaultDocument(2026);
  it('adds, toggles and removes', () => {
    const added = addTodo(doc, '2026-03-12', '  Call  ', 'x1');
    expect(added.todos).toEqual([{ id: 'x1', date: '2026-03-12', text: 'Call', done: false }]);
    const ticked = toggleTodo(added, 'x1');
    expect(ticked.todos[0]?.done).toBe(true);
    expect(toggleTodo(ticked, 'x1').todos[0]?.done).toBe(false);
    expect(removeTodo(ticked, 'x1').todos).toEqual([]);
  });
  it('ignores empty text and unknown ids', () => {
    expect(addTodo(doc, '2026-03-12', '  ', 'x')).toBe(doc);
    expect(toggleTodo(doc, 'nope')).toBe(doc);
  });
});
