import { beforeEach, describe, expect, it, vi } from 'vitest';
import { printPoster, pageRule } from '../../src/export/print';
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
