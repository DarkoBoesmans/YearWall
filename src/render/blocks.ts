import type { BlockKind } from '../core/blocks';
import type { CalendarDocument } from '../model/document';

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function titleOf(kind: BlockKind, doc: CalendarDocument): string {
  switch (kind) {
    case 'plan':
      return doc.plan.title;
    case 'todo':
      return 'To-do';
    case 'notes':
      return 'Notes';
    case 'legend':
      return 'Legend';
  }
}

/** The side blocks. For now every body is empty ruled lines; later tasks fill them. */
export function renderBlocks(doc: CalendarDocument, lineCount: number): HTMLElement {
  const { items, position } = doc.layout.blocks;
  const root = el('div', `poster__blocks poster__blocks--${position}`);
  for (const kind of items) {
    const block = el('section', `block block--${kind}`);
    const body = el('div', 'block__body');
    // Real elements, not a gradient: borders keep at least one device pixel at any zoom.
    const lines = el('div', 'block__lines');
    const count = kind === 'legend' ? 3 : lineCount;
    for (let i = 0; i < count; i++) lines.append(el('div', 'block__line'));
    body.append(lines);
    block.append(el('h2', 'block__title', titleOf(kind, doc)), body);
    root.append(block);
  }
  return root;
}
