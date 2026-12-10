import { pageSize } from '../core/paper';
import type { CalendarDocument } from '../model/document';

const STYLE_ID = 'yearwall-page';

export function pageRule(doc: CalendarDocument): string {
  const { widthMm, heightMm } = pageSize(doc.poster.paper, doc.poster.orientation);
  return `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }`;
}

/** Sets the @page size for the current paper, then opens the browser print dialog. */
export function printPoster(doc: CalendarDocument, win: Window = window): void {
  const { document: target } = win;
  let style = target.getElementById(STYLE_ID);
  if (!style) {
    style = target.createElement('style');
    style.id = STYLE_ID;
    target.head.appendChild(style);
  }
  style.textContent = pageRule(doc);
  win.print();
}
