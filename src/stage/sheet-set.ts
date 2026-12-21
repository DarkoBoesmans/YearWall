import type { IsoDate } from '../core/dates';
import { overviewColumns } from '../core/overview';
import { periodOptionLabel, periodOptions } from '../core/period';
import type { CalendarDocument } from '../model/document';
import { renderPoster } from '../render/poster';

/** Space between the sheets of the overview, in mm (paper units, so it scales with the set). */
export const SET_GAP_MM = 12;
/** Stage aspect assumed until the stage measures itself (see `layoutSheetSet`). */
const DEFAULT_STAGE_ASPECT = 16 / 9;

const mm = (value: string): number => parseFloat(value) || 0;

/**
 * Every sheet of the year for a split period: one `.sheet-set__item` per period, each the poster for that period.
 * The current period's item gets `--current`; the others are buttons that select their period.
 */
export function renderSheetSet(doc: CalendarDocument, today: IsoDate): HTMLElement {
  const set = document.createElement('div');
  set.className = 'sheet-set';
  // Colour per month: the set is a wall of coloured sheets, none dimmed (the current one keeps its outline).
  if (doc.theme.monthColors) set.classList.add('sheet-set--wall');
  const current = periodOptionLabel(doc.poster.period);
  periodOptions(doc.poster.period.kind).forEach((period, index) => {
    const item = document.createElement('div');
    item.className = 'sheet-set__item';
    item.dataset['periodIndex'] = String(index);
    const poster = renderPoster({ ...doc, poster: { ...doc.poster, period } }, today);
    if (periodOptionLabel(period) === current) {
      item.classList.add('sheet-set__item--current');
      item.tabIndex = -1; // focusable by script only: keyboard focus lands here after choosing this sheet
    } else {
      item.tabIndex = 0;
      item.setAttribute('role', 'button');
      item.setAttribute('aria-label', `Show ${periodOptionLabel(period)}`);
      poster.setAttribute('inert', ''); // the whole sheet is one button: no clicks or tab stops inside it
    }
    item.append(poster);
    set.append(item);
  });
  layoutSheetSet(set, DEFAULT_STAGE_ASPECT);
  return set;
}

/** Picks the columns for the stage's aspect and writes the set's size in mm (`--set-w` / `--set-h`). */
export function layoutSheetSet(set: HTMLElement, stageAspect: number): void {
  const items = set.querySelectorAll('.sheet-set__item');
  const poster = set.querySelector<HTMLElement>('.poster');
  const sheetW = mm(poster?.style.getPropertyValue('--sheet-w') ?? '');
  const sheetH = mm(poster?.style.getPropertyValue('--sheet-h') ?? '');
  const count = items.length;
  const cols = overviewColumns(count, sheetW / (sheetH || 1), stageAspect);
  const rows = Math.ceil(count / cols);
  set.style.setProperty('--set-cols', String(cols));
  set.style.setProperty('--set-gap', `${SET_GAP_MM}mm`);
  set.style.setProperty('--set-w', `${cols * sheetW + (cols - 1) * SET_GAP_MM}mm`);
  set.style.setProperty('--set-h', `${rows * sheetH + (rows - 1) * SET_GAP_MM}mm`);
}

/** The poster being edited: the current sheet of the overview, or the lone poster. */
export function currentPoster(stage: ParentNode): HTMLElement | null {
  const set = stage.querySelector('.sheet-set');
  return set ? set.querySelector<HTMLElement>('.sheet-set__item--current > .poster') : stage.querySelector<HTMLElement>('.poster');
}
