import { describe, expect, it } from 'vitest';
import { createDefaultDocument } from '../../src/model/document';
import { mountPaperReadout, paperReadout } from '../../src/stage/paper-readout';

function docWith(paper: 'A4' | 'A1', orientation: 'landscape' | 'portrait', bleedOn = false) {
  const d = createDefaultDocument(2027);
  d.poster = { ...d.poster, paper, orientation, bleed: { enabled: bleedOn, mm: 3 } };
  return d;
}

describe('paper readout', () => {
  it('names the paper and its trim size', () => {
    expect(paperReadout(docWith('A1', 'landscape'))).toBe('A1 · 841 × 594 mm');
    expect(paperReadout(docWith('A4', 'portrait'))).toBe('A4 · 210 × 297 mm');
  });

  it('adds the bleed when it is on', () => {
    expect(paperReadout(docWith('A4', 'portrait', true))).toBe('A4 · 210 × 297 mm + 3 mm bleed');
  });

  it('counts the sheets when the period splits the year', () => {
    const d = docWith('A1', 'landscape');
    d.poster = { ...d.poster, period: { kind: 'month', index: 3 } };
    expect(paperReadout(d)).toBe('A1 · 841 × 594 mm · 12 sheets');
    d.poster = { ...d.poster, period: { kind: 'half', index: 1 } };
    expect(paperReadout(d)).toBe('A1 · 841 × 594 mm · 2 sheets');
  });

  it('mounts a polite live region on the stage and updates it', () => {
    const stage = document.createElement('div');
    const handle = mountPaperReadout(stage);
    const node = stage.querySelector('.sheet-stage__paper');
    expect(node?.getAttribute('aria-live')).toBe('polite');
    handle.update(docWith('A1', 'landscape'));
    expect(node?.textContent).toBe('A1 · 841 × 594 mm');
  });
});
