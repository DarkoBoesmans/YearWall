import { pageSize } from '../core/paper';
import { periodOptions } from '../core/period';
import type { CalendarDocument } from '../model/document';

/** Quiet one-line answer to "how big is this on paper?", e.g. `A1 · 841 × 594 mm`; a split period adds the sheet count. */
export function paperReadout(doc: CalendarDocument): string {
  const { widthMm, heightMm } = pageSize(doc.poster.paper, doc.poster.orientation);
  const base = `${doc.poster.paper} · ${widthMm} × ${heightMm} mm`;
  const paper = doc.poster.bleed.enabled ? `${base} + ${doc.poster.bleed.mm} mm bleed` : base;
  const sheets = periodOptions(doc.poster.period.kind).length;
  return sheets > 1 ? `${paper} · ${sheets} sheets` : paper;
}

export interface PaperReadoutHandle {
  update(doc: CalendarDocument): void;
}

/** Appends the readout as a direct child of the stage; screen only (print hides every stage child but the poster). */
export function mountPaperReadout(stage: HTMLElement): PaperReadoutHandle {
  const node = document.createElement('p');
  node.className = 'sheet-stage__paper';
  node.setAttribute('aria-live', 'polite');
  stage.append(node);
  return {
    update(doc) {
      node.textContent = paperReadout(doc);
    },
  };
}
