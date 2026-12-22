import { sheetSize } from '../core/paper';
import type { CalendarDocument } from '../model/document';
import { fontsReady } from './fonts';

const STYLE_ID = 'yearwall-page';

export function pageRule(doc: CalendarDocument): string {
  const { paper, orientation, bleed, cropMarks } = doc.poster;
  const { widthMm, heightMm } = sheetSize(paper, orientation, bleed, cropMarks).sheet;
  return `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }`;
}

/** Keeps the @page rule in sync with the document, so any print path (menu, Ctrl+P) uses the right paper. */
export function applyPageRule(doc: CalendarDocument, target: Document = document): void {
  let style = target.getElementById(STYLE_ID);
  if (!style) {
    style = target.createElement('style');
    style.id = STYLE_ID;
    target.head.appendChild(style);
  }
  style.textContent = pageRule(doc);
}

/** Makes sure the @page rule is current and the fonts are in, then opens the browser print dialog. */
export async function printPoster(doc: CalendarDocument, win: Window = window): Promise<void> {
  applyPageRule(doc, win.document);
  await fontsReady(doc, win);
  win.print();
}
