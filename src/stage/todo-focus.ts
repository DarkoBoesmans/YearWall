export type FocusTarget = { kind: 'item'; id: string } | { kind: 'title' };

/** Where focus goes after a to-do is deleted: the next item, else the previous one, else the block title. */
export function focusAfterDelete(ids: readonly string[], removedId: string): FocusTarget {
  const at = ids.indexOf(removedId);
  const neighbour = at < 0 ? undefined : (ids[at + 1] ?? ids[at - 1]);
  return neighbour === undefined ? { kind: 'title' } : { kind: 'item', id: neighbour };
}
