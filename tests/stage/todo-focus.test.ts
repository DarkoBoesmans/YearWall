import { describe, expect, it } from 'vitest';
import { focusAfterDelete } from '../../src/stage/todo-focus';

describe('focusAfterDelete', () => {
  it('prefers the next item', () => {
    expect(focusAfterDelete(['a', 'b', 'c'], 'b')).toEqual({ kind: 'item', id: 'c' });
    expect(focusAfterDelete(['a', 'b'], 'a')).toEqual({ kind: 'item', id: 'b' });
  });
  it('falls back to the previous item', () => {
    expect(focusAfterDelete(['a', 'b', 'c'], 'c')).toEqual({ kind: 'item', id: 'b' });
  });
  it('falls back to the block title when nothing is left', () => {
    expect(focusAfterDelete(['a'], 'a')).toEqual({ kind: 'title' });
    expect(focusAfterDelete([], 'a')).toEqual({ kind: 'title' });
  });
});
