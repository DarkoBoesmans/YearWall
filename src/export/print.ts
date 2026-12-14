import { sheetSize } from '../core/paper';
import type { CalendarDocument } from '../model/document';
import { PRESETS, SCREEN_ONLY_NOTE } from '../themes/theme';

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

/** Makes sure the @page rule is current, then opens the browser print dialog. */
export function printPoster(doc: CalendarDocument, win: Window = window): void {
  applyPageRule(doc, win.document);
  win.print();
}

/** True unless the theme is screen-only and the user cancels the warning. */
export function confirmPrint(doc: CalendarDocument, win: Window = window): boolean {
  return !PRESETS[doc.theme.preset].screenOnly || win.confirm(SCREEN_ONLY_NOTE);
}
