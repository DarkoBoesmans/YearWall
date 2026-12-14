import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyPageRule, confirmPrint, printPoster, pageRule } from '../../src/export/print';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';

function docWith(orientation: 'landscape' | 'portrait'): CalendarDocument {
  const doc = createDefaultDocument(2026);
  return { ...doc, poster: { ...doc.poster, paper: 'A1', orientation } };
}

describe('pageRule', () => {
  it('formats A1 landscape', () => {
    expect(pageRule(docWith('landscape'))).toBe('@page { size: 841mm 594mm; margin: 0; }');
  });

  it('formats A1 portrait', () => {
    expect(pageRule(docWith('portrait'))).toBe('@page { size: 594mm 841mm; margin: 0; }');
  });
});

describe('pageRule with bleed and crop marks', () => {
  it('uses the sheet size', () => {
    const doc = createDefaultDocument(2026);
    const bleed = { ...doc, poster: { ...doc.poster, paper: 'A3' as const, bleed: { enabled: true, mm: 3 } } };
    expect(pageRule(bleed)).toBe('@page { size: 426mm 303mm; margin: 0; }');
    const crop = { ...bleed, poster: { ...bleed.poster, cropMarks: true } };
    expect(pageRule(crop)).toBe('@page { size: 436mm 313mm; margin: 0; }');
    const only = { ...crop, poster: { ...crop.poster, bleed: { enabled: false, mm: 3 } } };
    expect(pageRule(only)).toBe('@page { size: 434mm 311mm; margin: 0; }');
  });
});

describe('applyPageRule', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
  });

  it('creates the style once and updates it when the orientation changes', () => {
    applyPageRule(docWith('landscape'), document);
    expect(document.getElementById('yearwall-page')?.textContent).toBe(pageRule(docWith('landscape')));
    applyPageRule(docWith('portrait'), document);
    expect(document.querySelectorAll('style#yearwall-page')).toHaveLength(1);
    expect(document.getElementById('yearwall-page')?.textContent).toBe(pageRule(docWith('portrait')));
  });
});

describe('printPoster', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
  });

  it('keeps exactly one #yearwall-page style and prints once per call', () => {
    const print = vi.fn();
    const win = { document, print } as unknown as Window;

    printPoster(docWith('landscape'), win);
    printPoster(docWith('portrait'), win);

    const styles = document.querySelectorAll('style#yearwall-page');
    expect(styles).toHaveLength(1);
    expect(styles[0]?.textContent).toBe('@page { size: 594mm 841mm; margin: 0; }');
    expect(print).toHaveBeenCalledTimes(2);
  });
});

describe('confirmPrint', () => {
  const NOTE = "Night is made for screens and wallpapers. Printing uses lots of ink and you can't write on it.";
  const withPreset = (preset: 'soft' | 'night'): CalendarDocument => {
    const doc = createDefaultDocument(2026);
    return { ...doc, theme: { ...doc.theme, preset } };
  };

  it('does not ask for a light preset', () => {
    const confirm = vi.fn(() => false);
    expect(confirmPrint(withPreset('soft'), { confirm } as unknown as Window)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks for Night and follows the answer', () => {
    const confirm = vi.fn(() => false);
    const win = { confirm } as unknown as Window;
    expect(confirmPrint(withPreset('night'), win)).toBe(false);
    expect(confirm).toHaveBeenCalledWith(NOTE);
    confirm.mockReturnValue(true);
    expect(confirmPrint(withPreset('night'), win)).toBe(true);
  });
});
