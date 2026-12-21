import { describe, expect, it } from 'vitest';
import { BLOCK_KINDS, DEFAULT_BLOCKS, parseBlocks } from '../../src/core/blocks';
import { isRealDate } from '../../src/core/dates';
import { parseHabitLog } from '../../src/model/habits';
import { defaultPlan, parsePlan, planStructure } from '../../src/model/plan';
import { parseTodos } from '../../src/model/todos';
import { parseTheme } from '../../src/themes/theme';

describe('isRealDate', () => {
  it('accepts real dates only', () => {
    expect(isRealDate('2028-02-29')).toBe(true);
    expect(isRealDate('2027-02-29')).toBe(false);
    expect(isRealDate('2027-2-1')).toBe(false);
    expect(isRealDate(5)).toBe(false);
  });
});

describe('parseBlocks', () => {
  it('defaults', () => {
    expect(DEFAULT_BLOCKS).toEqual({ items: ['plan', 'notes', 'legend'], position: 'right', size: 'm', lines: 'normal' });
    expect(parseBlocks(undefined)).toEqual(DEFAULT_BLOCKS);
    expect(BLOCK_KINDS).toEqual(['plan', 'todo', 'notes', 'legend']);
  });
  it('drops unknown kinds and duplicates, keeps canonical order', () => {
    const r = parseBlocks({ items: ['legend', 'x', 'plan', 'legend', 7], position: 'bottom', size: 's', lines: 'normal' });
    expect(r).toEqual({ items: ['plan', 'legend'], position: 'bottom', size: 's', lines: 'normal' });
  });
  it('allows no items and falls back per invalid field', () => {
    expect(parseBlocks({ items: [], position: 'left', size: 'xl' })).toEqual({ items: [], position: 'right', size: 'm', lines: 'normal' });
    expect(parseBlocks({ items: 'plan' }).items).toEqual(DEFAULT_BLOCKS.items);
  });
});

describe('parsePlan', () => {
  it('defaults', () => {
    expect(defaultPlan()).toEqual({
      title: 'Year plan',
      goal: { label: 'Big goal', text: '', show: true },
      adventures: { label: 'Adventures', show: true, slots: 5, items: [] },
      habits: { label: 'Habits', show: true, items: { q1: '', q2: '', q3: '', q4: '' } },
      tracking: false,
    });
    expect(parsePlan('nope')).toEqual(defaultPlan());
  });
  it('clamps slots to 1-12', () => {
    expect(parsePlan({ adventures: { slots: 0 } }).adventures.slots).toBe(1);
    expect(parsePlan({ adventures: { slots: 99 } }).adventures.slots).toBe(12);
    expect(parsePlan({ adventures: { slots: 'x' } }).adventures.slots).toBe(5);
  });
  it('strips dates from adventures with end before start or end without start', () => {
    const r = parsePlan({ adventures: { items: [
      { id: 'a', title: 'A', start: '2027-05-09', end: '2027-05-01' },
      { id: 'b', title: 'B', end: '2027-05-01' },
      { id: 'c', title: 'C', start: '2027-05-01' },
      { id: 'd', title: 'D', start: '2027-05-01', end: '2027-05-01' },
    ] } });
    expect(r.adventures.items).toEqual([
      { id: 'a', title: 'A' },
      { id: 'b', title: 'B' },
      { id: 'c', title: 'C', start: '2027-05-01' },
      { id: 'd', title: 'D', start: '2027-05-01', end: '2027-05-01' },
    ]);
  });
  it('keeps adventures with an empty title (a row just added in the editor survives a reload)', () => {
    const r = parsePlan({ adventures: { items: [{ id: 'a', title: '  ' }, { id: 'b', title: ' Ok ' }, { id: 'c' }] } });
    expect(r.adventures.items).toEqual([{ id: 'a', title: '' }, { id: 'b', title: 'Ok' }, { id: 'c', title: '' }]);
    const again = parsePlan(JSON.parse(JSON.stringify({ adventures: { items: [{ id: 'x', title: '' }] } })));
    expect(again.adventures.items).toEqual([{ id: 'x', title: '' }]);
  });
  it('planStructure clears texts and items only', () => {
    const plan = defaultPlan();
    plan.goal.text = 'x';
    plan.adventures.items = [{ id: 'a', title: 'A' }];
    plan.habits.items.q1 = 'y';
    plan.tracking = true;
    plan.adventures.slots = 8;
    const s = planStructure(plan);
    expect(s).toEqual({ ...defaultPlan(), adventures: { ...defaultPlan().adventures, slots: 8 }, tracking: true });
    expect(plan.goal.text).toBe('x');
  });
});

describe('parseTodos', () => {
  it('drops empty text, bad dates and bad ids; trims text', () => {
    const r = parseTodos([
      { id: 'a', date: '2027-01-02', text: ' Call ', done: true },
      { id: 'b', date: '2027-01-02', text: '  ', done: false },
      { id: 'c', date: '2027-02-30', text: 'x', done: false },
      { id: '', date: '2027-01-02', text: 'x', done: false },
      { id: 'd', date: '2027-01-03', text: 'y', done: 'yes' },
    ]);
    expect(r).toEqual([
      { id: 'a', date: '2027-01-02', text: 'Call', done: true },
      { id: 'd', date: '2027-01-03', text: 'y', done: false },
    ]);
    expect(parseTodos(3)).toEqual([]);
  });
});

describe('parseHabitLog', () => {
  it('dedupes, sorts and keeps only real dates', () => {
    const r = parseHabitLog({ q1: ['2027-01-03', '2027-01-02', '2027-01-03', '2027-02-30', 4], q2: 'x' });
    expect(r).toEqual({ q1: ['2027-01-02', '2027-01-03'], q2: [], q3: [], q4: [] });
    expect(parseHabitLog(null)).toEqual({ q1: [], q2: [], q3: [], q4: [] });
  });
});

describe('parseTheme', () => {
  it('defaults', () => {
    expect(parseTheme(undefined)).toEqual({ preset: 'paper', overrides: {}, monthColors: false, title: { style: 'classic', align: 'left' } });
    expect(parseTheme({ preset: 'neon' }).preset).toBe('paper');
    expect(parseTheme({ preset: 'navy', monthColors: true, title: { style: 'classic', align: 'left' } })).toEqual({ preset: 'navy', overrides: {}, monthColors: true, title: { style: 'classic', align: 'left' } });
  });
  it('drops invalid colours and clamps scales', () => {
    const r = parseTheme({ overrides: { paper: 'red', ink: '#12345', accent: '#AABBCC', weekend: 5, titleScale: 9, dayScale: 0.1 } });
    expect(r.overrides).toEqual({ accent: '#AABBCC', titleScale: 1.6, dayScale: 0.6 });
  });
  it('ignores non-finite scales', () => {
    expect(parseTheme({ overrides: { titleScale: 'big', dayScale: NaN } }).overrides).toEqual({});
  });
  it('drops an ink override equal to the paper override', () => {
    expect(parseTheme({ overrides: { paper: '#ffffff', ink: '#FFFFFF' } }).overrides).toEqual({ paper: '#ffffff' });
  });
  it('compares effective values: an ink close to the preset paper (or the reverse) is dropped below 1.5:1', () => {
    // preset soft paper is #fdfcfa: a near-white ink override is unreadable
    expect(parseTheme({ overrides: { ink: '#f8f8f8' } }).overrides).toEqual({});
    // paper override close to the preset ink, ink not overridden: the paper stays, ink is the preset's
    expect(parseTheme({ overrides: { paper: '#2b2a28' } }).overrides).toEqual({ paper: '#2b2a28' });
    // ink override near the effective (overridden) paper
    expect(parseTheme({ overrides: { paper: '#223344', ink: '#253545' } }).overrides).toEqual({ paper: '#223344' });
    // a readable pair is kept
    expect(parseTheme({ overrides: { paper: '#ffffff', ink: '#222222' } }).overrides).toEqual({ paper: '#ffffff', ink: '#222222' });
    // the effective preset matters: ink preset paper is white
    expect(parseTheme({ preset: 'ink', overrides: { ink: '#fafafa' } }).overrides).toEqual({});
  });
});
