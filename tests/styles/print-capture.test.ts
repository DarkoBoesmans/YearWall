import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/styles/utilities/_print.css', 'utf8');

function selectorsOf(block: string): string[] {
  return block.split(',').map((s) => s.trim().replace(/^\.poster--capture\s+/, ''));
}

describe('capture hide rule', () => {
  it('hides exactly what print hides', () => {
    const capture = /((?:\.poster--capture [^,{]+,\s*)*\.poster--capture [^,{]+)\{\s*display: none;/.exec(css)?.[1];
    const print = /(\.plan__habit-tick,[^{]+)\{\s*display: none;/.exec(css)?.[1];
    expect(capture).toBeDefined();
    expect(selectorsOf(capture ?? '').sort()).toEqual(selectorsOf(print ?? '').sort());
  });

  it('hides the click-a-day mark in capture exactly as in print', () => {
    const capture = /((?:\.poster--capture [^,{]+,\s*)*\.poster--capture [^,{]+::after)\s*\{\s*content: none !important;/.exec(css)?.[1];
    const print = /@media print[\s\S]*?((?:\.[\w-]+::after,\s*)*\.[\w-]+::after)\s*\{\s*content: none !important;/.exec(css)?.[1];
    expect(capture).toBeDefined();
    expect(selectorsOf(capture ?? '').sort()).toEqual(selectorsOf(print ?? '').sort());
    expect(selectorsOf(print ?? '').sort()).toEqual(['.week-grid__cell::after', '.year-grid__cell::after']);
  });
});
