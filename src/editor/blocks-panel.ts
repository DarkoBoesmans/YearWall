import { BLOCK_KINDS, type BlockKind, type BlockLines, type BlockPosition, type BlockSize } from '../core/blocks';
import type { CalendarDocument } from '../model/document';
import { choiceGroup } from './choice';
import type { DocUpdate } from './editor';

export interface BlocksPanel {
  root: HTMLElement;
  /** Takes over the latest document; a focused notes field keeps what the user is typing. */
  refresh(doc: CalendarDocument): void;
}

const LABELS: Record<BlockKind, string> = { plan: 'Year plan', todo: 'To-do', notes: 'Notes', legend: 'Legend' };
const LINES_HINT = 'Normal suits markers on glass.';
const NOTES_HINT = 'Printed in the Notes block. Leave it empty to write on the glass.';

/** Which blocks, where, how big, and the notes text. Emits updates touching only layout.blocks and notes. */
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

  const notes = document.createElement('textarea');
  notes.name = 'notes';
  notes.className = 'editor__input blocks-panel__notes';
  notes.rows = 4;
  notes.value = doc.notes;
  notes.setAttribute('aria-describedby', 'blocks-notes-hint');
  notes.addEventListener('input', () => {
    const value = notes.value;
    onChange((d) => ({ ...d, notes: value }));
  });
  const notesField = document.createElement('label');
  notesField.className = 'editor__field';
  const notesLabel = document.createElement('span');
  notesLabel.className = 'editor__label';
  notesLabel.textContent = 'Notes';
  notesField.append(notesLabel, notes);
  const hint = document.createElement('p');
  hint.className = 'editor__note';
  hint.id = 'blocks-notes-hint';
  hint.textContent = NOTES_HINT;

  root.append(heading, checks, positionGroup.root, sizeGroup.root, linesGroup.root, linesHint, notesField, hint);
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
      if (document.activeElement !== notes) notes.value = next.notes;
    },
  };
}
