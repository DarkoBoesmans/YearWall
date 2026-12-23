import type { SizeMm } from './paper';
export const BLOCK_KINDS = ['plan', 'todo', 'notes', 'legend'] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];
export type BlockPosition = 'right' | 'bottom';
export type BlockSize = 's' | 'm' | 'l';
export type BlockLines = 'narrow' | 'normal' | 'wide';
export const BLOCK_LINES: readonly BlockLines[] = ['narrow', 'normal', 'wide'];
export interface Blocks { items: BlockKind[]; position: BlockPosition; size: BlockSize; lines: BlockLines }

export const DEFAULT_BLOCKS: Blocks = { items: ['plan', 'notes', 'legend'], position: 'right', size: 'm', lines: 'normal' };

/** Always returns a fresh object; unknown kinds and duplicates drop out and the order is canonical. */
export function parseBlocks(value: unknown): Blocks {
  const input = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const items = Array.isArray(input['items'])
    ? BLOCK_KINDS.filter((kind) => (input['items'] as unknown[]).includes(kind))
    : [...DEFAULT_BLOCKS.items];
  const position = input['position'] === 'right' || input['position'] === 'bottom' ? input['position'] : DEFAULT_BLOCKS.position;
  const size = input['size'] === 's' || input['size'] === 'm' || input['size'] === 'l' ? input['size'] : DEFAULT_BLOCKS.size;
  const lines = BLOCK_LINES.find((l) => l === input['lines']) ?? DEFAULT_BLOCKS.lines;
  return { items, position, size, lines };
}

/**
 * Block row sizes (mm) shared by the renderer and the area floor, so they cannot drift. Keep in step with _blocks.css.
 * A1 values scale with the paper; the floors hold on A4/A3. Steps stay 3 : 4 : 5. Writing benchmarks (also used by the
 * wall mockup): a marker needs a pitch of 8 mm (fine) to 10 mm (whiteboard), a pen 6 mm. So every
 * spacing gives at least 8 mm on A2/A1 (Narrow on A2: 8.5 mm), Normal at least 10 mm there, and 6 mm or more on A4/A3.
 */
const PITCH: Record<BlockLines, { mm: number; floorMm: number }> = {
  narrow: { mm: 12, floorMm: 6 },
  normal: { mm: 16, floorMm: 7 },
  wide: { mm: 20, floorMm: 8 },
};

/** `readFloorMm`: the paper's reading floor (render/labels.ts readFloorOf); the block title never goes under it. */
export function blockMetrics(scale: number, lines: BlockLines, readFloorMm = 2.2): { pitchMm: number; gapMm: number; titleMm: number } {
  const pitch = PITCH[lines];
  return {
    pitchMm: Math.max(pitch.floorMm, pitch.mm * scale),
    gapMm: Math.max(4, 10 * scale),
    // Title row: font-size x line-height 1.2 + padding + rule (see .block__title).
    titleMm: 1.2 * Math.max(3.6, readFloorMm, 8 * scale) + scale + 0.4,
  };
}

/** Rows the Year plan's habits column needs: its label, Q1-Q4 and one spare row. */
export const PLAN_MIN_ROWS = 6;

const FRACTION: Record<BlockSize, number> = { s: 0.2, m: 0.26, l: 0.32 };
const floorTenth = (value: number): number => Math.floor(value * 10 + 1e-6) / 10;

/**
 * Space reserved for the blocks next to (right) or under (bottom) the grid, gap included.
 * A fraction of the content box (page minus margins; for bottom also minus the header). Zero without items.
 */
export function blockArea(blocks: Blocks, page: SizeMm, marginMm: number, headerMm: number, scale: number, readFloorMm = 2.2): SizeMm {
  if (blocks.items.length === 0) return { widthMm: 0, heightMm: 0 };
  const { gapMm: gap, pitchMm, titleMm } = blockMetrics(scale, blocks.lines, readFloorMm);
  const fraction = FRACTION[blocks.size];
  if (blocks.position === 'right') {
    return { widthMm: floorTenth((page.widthMm - 2 * marginMm) * fraction + gap), heightMm: 0 };
  }
  const fractional = (page.heightMm - 2 * marginMm - headerMm) * fraction;
  // The plan block must always have room for its habits: the cells shrink instead.
  const floor = blocks.items.includes('plan') ? titleMm + PLAN_MIN_ROWS * pitchMm : 0;
  return { widthMm: 0, heightMm: floorTenth(Math.max(fractional, floor) + gap) };
}
