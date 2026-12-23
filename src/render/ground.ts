import type { CalendarDocument } from '../model/document';
import { themeVars } from '../themes/theme';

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
  const vars = themeVars(doc.theme);
  const month = sheetMonth(doc);
  const colour = month === undefined ? undefined : vars[`--month-${month}`];
  return colour ?? vars['--color-paper'] ?? '#ffffff';
}

/**
 * Names the month a label stands for, whatever the colour setting: `data-month` (01 ... 12) and `--label-month`, its
 * month colour. Sheet styles may use them (Pop sets each month name on its colour block, Graph prints the number).
 */
export function markMonth<T extends HTMLElement>(node: T, month: number): T {
  if (month < 1 || month > 12) return node;
  node.dataset['month'] = String(month).padStart(2, '0');
  node.style.setProperty('--label-month', `var(--month-${month})`);
  return node;
}
