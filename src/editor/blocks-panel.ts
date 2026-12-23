import { BLOCK_KINDS, type BlockKind, type BlockLines, type BlockPosition, type BlockSize } from '../core/blocks';
import type { CalendarDocument } from '../model/document';
import { choiceGroup } from './choice';
import type { DocUpdate } from './editor';

export interface BlocksPanel {
  root: HTMLElement;
  /** Takes over the latest document. */
  refresh(doc: CalendarDocument): void;
}

const LABELS: Record<BlockKind, string> = { plan: 'Year plan', todo: 'To-do', notes: 'Notes', legend: 'Legend' };
const LINES_HINT = 'Size is how much of the sheet the blocks take. Line spacing sets the writing lines: on A2 and A1, Narrow suits a fine marker, Normal and Wide a whiteboard marker.';

/** Which blocks, where and how big. Emits updates touching only layout.blocks. (The Notes text lives in the Content tab.) */
export function mountBlocksPanel(doc: CalendarDocument, onChange: (update: DocUpdate) => void): BlocksPanel {
  let position: BlockPosition = doc.layout.blocks.position;
  let size: BlockSize = doc.layout.blocks.size;
  let lines: BlockLines = doc.layout.blocks.lines;

  const root = document.createElement('section');
  root.className = 'editor__section blocks-panel';
  const heading = document.createElement('h3');
  heading.className = 'editor__subheading';
  heading.textContent = 'Blocks';

  const checks = document.createElement('div');
  checks.className = 'blocks-panel__checks';
  const inputs = new Map<BlockKind, HTMLInputElement>();
  for (const kind of BLOCK_KINDS) {
    const wrap = document.createElement('label');
    wrap.className = 'layout-panel__check blocks-panel__check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'block';
    input.value = kind;
    input.checked = doc.layout.blocks.items.includes(kind);
    const text = document.createElement('span');
    text.textContent = LABELS[kind];
    wrap.append(input, text);
    checks.append(wrap);
    inputs.set(kind, input);
  }
  const checkedKinds = () => BLOCK_KINDS.filter((k) => inputs.get(k)?.checked);

  const positionGroup = choiceGroup<BlockPosition>(
    'position',
    'Position',
    [
      { value: 'right', label: 'Right' },
      { value: 'bottom', label: 'Bottom' },
    ],
    position,
    (value) => {
      position = value;
      emitBlocks();
    },
  );
  const sizeGroup = choiceGroup<BlockSize>(
    'size',
    'Size',
    [
      { value: 's', label: 'Small' },
      { value: 'm', label: 'Medium' },
      { value: 'l', label: 'Large' },
    ],
    size,
    (value) => {
      size = value;
      emitBlocks();
    },
  );
  const linesGroup = choiceGroup<BlockLines>(
    'lines',
    'Line spacing',
    [
      { value: 'narrow', label: 'Narrow' },
      { value: 'normal', label: 'Normal' },
      { value: 'wide', label: 'Wide' },
    ],
    lines,
    (value) => {
      lines = value;
      emitBlocks();
    },
  );
  const linesHint = document.createElement('p');
  linesHint.className = 'editor__note';
  linesHint.textContent = LINES_HINT;
  const syncDisabled = () => {
    const none = checkedKinds().length === 0;
    positionGroup.disabled = none;
    sizeGroup.disabled = none;
    linesGroup.disabled = none;
  };
  syncDisabled();

  const emitBlocks = () => {
    const owned = { items: checkedKinds(), position, size, lines };
    syncDisabled();
    onChange((d) => ({ ...d, layout: { ...d.layout, blocks: { ...owned, items: [...owned.items] } } }));
  };
  for (const input of inputs.values()) input.addEventListener('change', emitBlocks);

  root.append(heading, checks, positionGroup.root, sizeGroup.root, linesGroup.root, linesHint);
  return {
    root,
    refresh(next) {
      position = next.layout.blocks.position;
      size = next.layout.blocks.size;
      lines = next.layout.blocks.lines;
      positionGroup.value = position;
      sizeGroup.value = size;
      linesGroup.value = lines;
      for (const kind of BLOCK_KINDS) {
        const input = inputs.get(kind);
        if (input) input.checked = next.layout.blocks.items.includes(kind);
      }
      syncDisabled();
    },
  };
}
