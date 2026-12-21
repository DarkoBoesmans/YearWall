import type { CalendarDocument } from '../model/document';
import { PRESETS, themeVars } from '../themes/theme';

/** Colour per month: the element sits on its month's colour, with the month ink for text and lines (see .month-ground). */
export function applyMonthGround(node: HTMLElement, month: number): void {
  if (month < 1 || month > 12) return;
  node.classList.add('month-ground');
  node.style.setProperty('--ground', `var(--month-${month})`);
}

/** The month a sheet is coloured with: a single-month sheet with Colour per month on, otherwise none. */
export function sheetMonth(doc: CalendarDocument): number | undefined {
  const { period } = doc.poster;
  return doc.theme.monthColors && period.kind === 'month' ? period.index : undefined;
}

/** Colour per month on a month sheet: the whole sheet (trim and bleed) is the month colour, in the month ink (see .month-ground--sheet). */
export function applyMonthSheet(node: HTMLElement, month: number): void {
  if (month < 1 || month > 12) return;
  node.classList.add('month-ground--sheet');
  node.style.setProperty('--ground', `var(--month-${month})`);
}

/** The colour the finished sheet is on (#rrggbb): the month colour of a coloured month sheet, otherwise the paper. For grounds drawn outside the poster (PNG, display). */
export function sheetPaper(doc: CalendarDocument): string {
  const month = sheetMonth(doc);
  if (month !== undefined) {
    const colour = PRESETS[doc.theme.preset].months[month - 1];
    if (colour !== undefined) return colour;
  }
  return themeVars(doc.theme)['--color-paper'] ?? '#ffffff';
}
