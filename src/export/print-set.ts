import type { IsoDate } from '../core/dates';
import { periodOptions, type Period, type PeriodKind } from '../core/period';
import type { CalendarDocument } from '../model/document';
import { renderPoster } from '../render/poster';
import { fontsReady } from './fonts';
import { applyPageRule } from './print';

export type SplitKind = Exclude<PeriodKind, 'year'>;

export const SPLIT_LABELS: Record<SplitKind, string> = {
  month: 'Months',
  quarter: 'Quarters',
  third: 'Thirds',
  half: 'Halves',
};

/** The periods of a year for this split, in order (12, 4, 3 or 2). */
export function periodsFor(split: SplitKind): Period[] {
  return periodOptions(split);
}

/** A hidden container with one poster per period; each equals printing that period alone. */
export function renderPrintSet(doc: CalendarDocument, split: SplitKind, today: IsoDate): HTMLElement {
  const set = document.createElement('div');
  set.className = 'print-set';
  for (const period of periodsFor(split)) {
    set.append(renderPoster({ ...doc, poster: { ...doc.poster, period } }, today));
  }
  return set;
}

/** Adds the set to the page, waits for the fonts, prints it, and removes it again after printing. */
export async function printSet(doc: CalendarDocument, split: SplitKind, today: IsoDate, win: Window = window): Promise<void> {
  const root = win.document.documentElement;
  win.document.querySelectorAll('.print-set').forEach((stale) => stale.remove());
  root.classList.remove('is-printing-set');
  const set = renderPrintSet(doc, split, today);
  applyPageRule(doc, win.document);
  win.document.body.append(set);
  root.classList.add('is-printing-set');
  win.addEventListener(
    'afterprint',
    () => {
      set.remove();
      root.classList.remove('is-printing-set');
    },
    { once: true },
  );
  await fontsReady(doc, win);
  win.print();
}
