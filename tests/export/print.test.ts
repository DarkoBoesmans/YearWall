import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyPageRule, printPoster, pageRule } from '../../src/export/print';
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

  it('keeps exactly one #yearwall-page style and prints once per call', async () => {
    const print = vi.fn();
    const win = { document, print } as unknown as Window;

    await printPoster(docWith('landscape'), win);
    await printPoster(docWith('portrait'), win);

    const styles = document.querySelectorAll('style#yearwall-page');
    expect(styles).toHaveLength(1);
    expect(styles[0]?.textContent).toBe('@page { size: 594mm 841mm; margin: 0; }');
    expect(print).toHaveBeenCalledTimes(2);
  });
});

describe('waiting for fonts', () => {
  afterEach(() => {
    Reflect.deleteProperty(document, 'fonts');
  });

  /** A fake FontFaceSet whose `ready` resolves only when `release` is called. */
  function fakeFonts() {
    let release = () => {};
    const ready = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fonts = { load: vi.fn(() => Promise.resolve([])), ready };
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    return { fonts, release: () => release() };
  }

  it('loads the title style face and prints only after document.fonts.ready', async () => {
    const { fonts, release } = fakeFonts();
    const print = vi.fn();
    const doc = docWith('landscape');
    const styled = { ...doc, theme: { ...doc.theme, title: { style: 'condensed' as const, align: 'center' as const } } };
    const done = printPoster(styled, { document, print } as unknown as Window);
    await Promise.resolve();
    expect(fonts.load).toHaveBeenCalledWith(expect.stringContaining('Oswald'));
    expect(print).not.toHaveBeenCalled();
    release();
    await done;
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('Classic only waits for ready', async () => {
    const { fonts, release } = fakeFonts();
    release();
    await printPoster(docWith('landscape'), { document, print: vi.fn() } as unknown as Window);
    expect(fonts.load).not.toHaveBeenCalled();
  });
});
