import { describe, expect, it } from 'vitest';
import { buildMarks } from '../../src/core/marks';
import { createDefaultDocument } from '../../src/model/document';
import { daysInQuarter, quarterOf, toggleHabitDay } from '../../src/model/habits';

describe('habit tracking', () => {
  it('finds the quarter of a date', () => {
    expect(quarterOf('2026-01-01')).toBe('q1');
    expect(quarterOf('2026-04-01')).toBe('q2');
    expect(quarterOf('2026-09-30')).toBe('q3');
    expect(quarterOf('2026-12-31')).toBe('q4');
  });

  it('toggles a day on and off, keeping the log sorted', () => {
    let doc = createDefaultDocument(2026);
    doc = toggleHabitDay(doc, 'q2', '2026-05-02');
    doc = toggleHabitDay(doc, 'q2', '2026-04-10');
    expect(doc.habitLog.q2).toEqual(['2026-04-10', '2026-05-02']);
    expect(daysInQuarter(doc.habitLog, 'q2')).toBe(2);
    doc = toggleHabitDay(doc, 'q2', '2026-05-02');
    expect(doc.habitLog.q2).toEqual(['2026-04-10']);
  });

  it('adds no marks to the grid', () => {
    const doc = createDefaultDocument(2026);
    const logged = toggleHabitDay(doc, 'q1', '2026-02-02');
    expect(buildMarks(logged)).toEqual(buildMarks(doc));
  });
});
