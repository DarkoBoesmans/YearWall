import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readFloorMm, SOFA_CAP_MM, TYPE_FLOOR_MM } from '../../src/core/legibility';
import { paperScale } from '../../src/core/paper';
import { capRatioOf, STYLES, type TitleStyle } from '../../src/themes/styles';

/** One table of a WOFF 1 file (zlib-compressed when smaller than the original). */
function woffTable(file: Buffer, tag: string): Buffer {
  const count = file.readUInt16BE(12);
  for (let i = 0; i < count; i++) {
    const entry = 44 + i * 20;
    if (file.toString('latin1', entry, entry + 4) !== tag) continue;
    const offset = file.readUInt32BE(entry + 4);
    const length = file.readUInt32BE(entry + 8);
    const original = file.readUInt32BE(entry + 12);
    const raw = file.subarray(offset, offset + length);
    return length < original ? inflateSync(raw) : raw;
  }
  throw new Error(`no ${tag} table`);
}

/** OS/2 sCapHeight / head unitsPerEm of a bundled @fontsource face. */
function capRatioOfFile(path: string): number {
  const file = readFileSync(path);
  const unitsPerEm = woffTable(file, 'head').readUInt16BE(18);
  const os2 = woffTable(file, 'OS/2');
  expect(os2.readUInt16BE(0)).toBeGreaterThanOrEqual(2); // sCapHeight exists from OS/2 version 2
  return os2.readInt16BE(88) / unitsPerEm;
}

type Bundled = Exclude<TitleStyle, 'swiss' | 'brutal'>;
const BUNDLED: Record<Bundled, string> = { tiles: 'fredoka', editorial: 'fraunces', graph: 'jost', pop: 'oswald' };

describe('cap height per style face', () => {
  it.each(Object.entries(BUNDLED) as [Bundled, string][])('%s (%s) matches the font file at its label and numeral weights', (style, family) => {
    const { labels, numerals, months } = STYLES[style];
    const faces = [`${labels.weight}-normal`, `${numerals.weight}-${numerals.italic ? 'italic' : 'normal'}`, `${months.weight}-${months.italic ? 'italic' : 'normal'}`];
    for (const face of faces) {
      expect(capRatioOfFile(`node_modules/@fontsource/${family}/files/${family}-latin-${face}.woff`)).toBeCloseTo(capRatioOf(style), 3);
    }
  });
  it('Swiss (system grotesk) takes Liberation Sans, the shortest capitals of its stack', () => {
    expect(capRatioOf('swiss')).toBe(0.688);
    expect(capRatioOf('swiss')).toBeLessThanOrEqual(Math.min(0.717, 0.716)); // Helvetica, Arial
  });
  it('Brutal (system monospace) takes JetBrains Mono, first in its stack (OS/2 sCapHeight 730 of 1000)', () => {
    expect(capRatioOf('brutal')).toBe(0.73);
  });
});

describe('reading floor', () => {
  it('is the 2.2 mm type floor on A4 and A3', () => {
    expect(readFloorMm(paperScale('A4', 'portrait'), 0.7)).toBe(TYPE_FLOOR_MM);
    expect(readFloorMm(paperScale('A3', 'landscape'), 0.81)).toBe(TYPE_FLOOR_MM);
  });
  it('gives 4 mm capitals on A2 and A1 in every style', () => {
    for (const paper of ['A2', 'A1'] as const) {
      for (const style of Object.keys(STYLES) as TitleStyle[]) {
        const floor = readFloorMm(paperScale(paper, 'landscape'), capRatioOf(style));
        expect(floor * capRatioOf(style)).toBeGreaterThanOrEqual(SOFA_CAP_MM);
        expect(floor * capRatioOf(style)).toBeLessThan(SOFA_CAP_MM + 0.01);
      }
    }
    expect(readFloorMm(1, 0.81)).toBe(4.94); // Oswald
    expect(readFloorMm(1, 0.688)).toBe(5.82); // Classic
  });
});
