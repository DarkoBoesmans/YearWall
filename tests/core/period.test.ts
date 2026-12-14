import { describe, expect, it } from 'vitest';
import {
  PERIOD_KIND_LABELS,
  isValidPeriod,
  periodMonths,
  periodOptionLabel,
  periodOptions,
  periodRange,
} from '../../src/core/period';

describe('periodMonths', () => {
  it('covers each kind', () => {
    expect(periodMonths({ kind: 'year' })).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(periodMonths({ kind: 'half', index: 2 })).toEqual([7, 8, 9, 10, 11, 12]);
    expect(periodMonths({ kind: 'third', index: 2 })).toEqual([5, 6, 7, 8]);
    expect(periodMonths({ kind: 'quarter', index: 4 })).toEqual([10, 11, 12]);
    expect(periodMonths({ kind: 'month', index: 5 })).toEqual([5]);
  });
});

describe('periodRange', () => {
  it('year', () => {
    expect(periodRange(2027, { kind: 'year' })).toEqual({ start: '2027-01-01', end: '2027-12-31' });
  });
  it('handles leap February', () => {
    expect(periodRange(2028, { kind: 'quarter', index: 1 })).toEqual({ start: '2028-01-01', end: '2028-03-31' });
    expect(periodRange(2028, { kind: 'month', index: 2 }).end).toBe('2028-02-29');
    expect(periodRange(2027, { kind: 'month', index: 2 }).end).toBe('2027-02-28');
    expect(periodRange(2028, { kind: 'half', index: 1 }).end).toBe('2028-06-30');
  });
  it('third', () => {
    expect(periodRange(2027, { kind: 'third', index: 3 })).toEqual({ start: '2027-09-01', end: '2027-12-31' });
  });
});

describe('isValidPeriod', () => {
  it('accepts valid periods', () => {
    expect(isValidPeriod({ kind: 'year' })).toBe(true);
    expect(isValidPeriod({ kind: 'half', index: 2 })).toBe(true);
    expect(isValidPeriod({ kind: 'month', index: 12 })).toBe(true);
  });
  it('rejects invalid values', () => {
    expect(isValidPeriod(null)).toBe(false);
    expect(isValidPeriod('year')).toBe(false);
    expect(isValidPeriod({ kind: 'half', index: 3 })).toBe(false);
    expect(isValidPeriod({ kind: 'third', index: 4 })).toBe(false);
    expect(isValidPeriod({ kind: 'quarter', index: 0 })).toBe(false);
    expect(isValidPeriod({ kind: 'month', index: 13 })).toBe(false);
    expect(isValidPeriod({ kind: 'month', index: 1.5 })).toBe(false);
    expect(isValidPeriod({ kind: 'month' })).toBe(false);
    expect(isValidPeriod({ kind: 'week', index: 1 })).toBe(false);
  });
});

describe('labels', () => {
  it('kind labels', () => {
    expect(PERIOD_KIND_LABELS).toEqual({
      year: 'Year',
      half: 'Half year',
      third: 'Third of a year',
      quarter: 'Quarter',
      month: 'Month',
    });
  });
  it('option labels', () => {
    expect(periodOptionLabel({ kind: 'year' })).toBe('Year');
    expect(periodOptionLabel({ kind: 'half', index: 1 })).toBe('Jan – Jun');
    expect(periodOptionLabel({ kind: 'half', index: 2 })).toBe('Jul – Dec');
    expect(periodOptionLabel({ kind: 'third', index: 2 })).toBe('May – Aug');
    expect(periodOptionLabel({ kind: 'quarter', index: 1 })).toBe('Q1 (Jan – Mar)');
    expect(periodOptionLabel({ kind: 'quarter', index: 4 })).toBe('Q4 (Oct – Dec)');
    expect(periodOptionLabel({ kind: 'month', index: 5 })).toBe('May');
    expect(periodOptionLabel({ kind: 'month', index: 12 })).toBe('December');
  });
  it('periodOptions lists all in order', () => {
    expect(periodOptions('year')).toEqual([{ kind: 'year' }]);
    expect(periodOptions('third').map(periodOptionLabel)).toEqual(['Jan – Apr', 'May – Aug', 'Sep – Dec']);
    expect(periodOptions('month')).toHaveLength(12);
    expect(periodOptions('quarter')).toHaveLength(4);
  });
});
