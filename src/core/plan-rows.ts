import { MAX_SLOTS, type YearPlan } from '../model/plan';
import { QUARTERS } from '../model/habits';

/** Rows (one pitch each) taken by the labelled sections other than the adventure slots. */
function fixedRows(plan: YearPlan, columns: 1 | 2): number {
  const goal = plan.goal.show ? 1 + (plan.goal.text === '' ? 1 : 2) : 0;
  const adventureLabel = plan.adventures.show ? 1 : 0;
  const habits = plan.habits.show ? 1 + QUARTERS.length : 0;
  return goal + adventureLabel + (columns === 1 ? habits : 0);
}

/**
 * How many adventure rows to draw in `rowsAvailable` pitches of block body.
 * Habits are never the part that disappears: they keep their rows (one column) or their own column (two),
 * so blank slots are dropped first, then typed adventures are clipped from the end.
 */
export function planRows(plan: YearPlan, rowsAvailable: number, columns: 1 | 2): number {
  if (!plan.adventures.show) return 0;
  const wanted = Math.min(MAX_SLOTS, Math.max(plan.adventures.slots, plan.adventures.items.length));
  return Math.max(0, Math.min(wanted, Math.floor(rowsAvailable - fixedRows(plan, columns))));
}
