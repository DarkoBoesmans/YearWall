import { describe, expect, it } from 'vitest';
import { renderCropMarks } from '../../src/render/crop-marks';

const mm = (el: HTMLElement, prop: 'left' | 'top' | 'width' | 'height'): number =>
  parseFloat(el.style[prop]);

describe('renderCropMarks', () => {
  const page = { widthMm: 420, heightMm: 297 };
  const offset = 7;
  const marks = renderCropMarks(page, offset, 2);
  const lines = Array.from(marks.querySelectorAll<HTMLElement>('.crop-marks__line'));

  it('draws 8 lines', () => {
    expect(marks.classList.contains('crop-marks')).toBe(true);
    expect(lines).toHaveLength(8);
  });

  it('keeps every line outside the trim, 0.25 mm thick and 5 mm long', () => {
    const trim = { l: offset, t: offset, r: offset + page.widthMm, b: offset + page.heightMm };
    for (const line of lines) {
      const l = mm(line, 'left');
      const t = mm(line, 'top');
      const r = l + mm(line, 'width');
      const b = t + mm(line, 'height');
      const intersects = l < trim.r && r > trim.l && t < trim.b && b > trim.t;
      expect(intersects).toBe(false);
      expect(Math.max(r - l, b - t)).toBeCloseTo(5);
      expect(Math.min(r - l, b - t)).toBeCloseTo(0.25);
    }
  });

  it('starts 2 mm from the trim corner (top-left horizontal line)', () => {
    const h = lines.find((x) => mm(x, 'width') === 5 && mm(x, 'left') === 0);
    expect(h).toBeDefined();
    expect(mm(h as HTMLElement, 'left') + 5).toBe(offset - 2);
  });
});

describe('renderCropMarks with bleed', () => {
  it('starts the marks outside the bleed (3 mm gap, offset 8)', () => {
    const marks = renderCropMarks({ widthMm: 420, heightMm: 297 }, 8, 3);
    const lines = Array.from(marks.querySelectorAll<HTMLElement>('.crop-marks__line'));
    const h = lines.find((x) => parseFloat(x.style.width) === 5 && parseFloat(x.style.left) === 0);
    expect(h).toBeDefined();
    expect(parseFloat((h as HTMLElement).style.left) + 5).toBe(8 - 3);
  });
});
