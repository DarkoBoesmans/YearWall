import { describe, expect, it } from 'vitest';
import { defaultPlan } from '../../src/model/plan';
import { planRows } from '../../src/core/plan-rows';

const typed = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `a${i}`, title: `Trip ${i}` }));

describe('planRows', () => {
  it('keeps every slot when everything fits', () => {
    expect(planRows(defaultPlan(), 40, 1)).toBe(5);
  });

  it('drops blank slots before typed adventures', () => {
    const plan = defaultPlan();
    plan.adventures.items = typed(3);
    plan.adventures.slots = 8;
    // one column: goal 1 + 1 (empty text), adventures label 1, habits 1 + 4 => 8 rows besides the slots
    expect(planRows(plan, 8 + 5, 1)).toBe(5);
    expect(planRows(plan, 8 + 3, 1)).toBe(3);
  });

  it('clips typed adventures at the end, never the habits', () => {
    const plan = defaultPlan();
    plan.adventures.items = typed(5);
    expect(planRows(plan, 8 + 2, 1)).toBe(2);
    expect(planRows(plan, 3, 1)).toBe(0);
  });

  it('counts a goal text as two rows and ignores hidden sections', () => {
    const plan = defaultPlan();
    plan.goal.text = 'Run';
    expect(planRows(plan, 9 + 5, 1)).toBe(5);
    expect(planRows(plan, 9 + 4, 1)).toBe(4);
    plan.habits.show = false;
    expect(planRows(plan, 4 + 5, 1)).toBe(5);
    plan.goal.show = false;
    expect(planRows(plan, 1 + 5, 1)).toBe(5);
  });

  it('with two columns the habits sit beside the adventures and take no rows from them', () => {
    const plan = defaultPlan();
    plan.adventures.items = typed(5);
    expect(planRows(plan, 3 + 5, 2)).toBe(5);
    expect(planRows(plan, 3 + 4, 2)).toBe(4);
  });

  it('two columns: adventure rows never take rows from the habits column, whatever the budget', () => {
    const plan = defaultPlan();
    plan.adventures.items = typed(12);
    for (let rows = 0; rows <= 14; rows++) expect(planRows(plan, rows, 2)).toBeLessThanOrEqual(Math.max(0, rows - 3));
  });

  it('never goes negative or above the slot cap', () => {
    const plan = defaultPlan();
    plan.adventures.slots = 12;
    expect(planRows(plan, -4, 1)).toBe(0);
    expect(planRows(plan, 500, 2)).toBe(12);
  });
});
