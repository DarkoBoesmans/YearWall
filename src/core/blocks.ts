export const BLOCK_KINDS = ['plan', 'todo', 'notes', 'legend'] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];
export type BlockPosition = 'right' | 'bottom';
export type BlockSize = 's' | 'm' | 'l';
export interface Blocks { items: BlockKind[]; position: BlockPosition; size: BlockSize }

export const DEFAULT_BLOCKS: Blocks = { items: ['plan', 'notes', 'legend'], position: 'right', size: 'm' };

/** Always returns a fresh object; unknown kinds and duplicates drop out and the order is canonical. */
export function parseBlocks(value: unknown): Blocks {
  const input = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const items = Array.isArray(input['items'])
    ? BLOCK_KINDS.filter((kind) => (input['items'] as unknown[]).includes(kind))
    : [...DEFAULT_BLOCKS.items];
  const position = input['position'] === 'right' || input['position'] === 'bottom' ? input['position'] : DEFAULT_BLOCKS.position;
  const size = input['size'] === 's' || input['size'] === 'm' || input['size'] === 'l' ? input['size'] : DEFAULT_BLOCKS.size;
  return { items, position, size };
}
