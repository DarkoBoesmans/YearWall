import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultDocument } from '../../src/model/document';

const toCanvas = vi.fn();
vi.mock('html-to-image', () => ({ toCanvas }));

const { clampDimension, exportPng, pngFileName, wallpaperLayout, WALLPAPER_MAX, WALLPAPER_MIN, WALLPAPER_TOO_LARGE } = await import('../../src/export/png');

const A1 = { widthMm: 841, heightMm: 594 };

describe('wallpaperLayout', () => {
  it('fits an A1 landscape poster into 1920x1080 by height and centres it', () => {
    const l = wallpaperLayout(A1, { w: 1920, h: 1080 });
    expect(l.h).toBe(1080);
    expect(l.y).toBe(0);
    expect(l.w).toBe(1529);
    expect(l.x).toBe(196);
    expect(l.scale).toBeCloseTo(1080 / 594, 5);
  });

  it('fits by width when the target is taller than the paper', () => {
    const l = wallpaperLayout(A1, { w: 1000, h: 1000 });
    expect(l.w).toBe(1000);
    expect(l.x).toBe(0);
    expect(l.h).toBe(706);
    expect(l.y).toBe(147);
  });

  it('keeps everything integer and inside the target', () => {
    for (const t of [{ w: 2560, h: 1440 }, { w: 3840, h: 2160 }, { w: 641, h: 777 }]) {
      const l = wallpaperLayout(A1, t);
      for (const n of [l.x, l.y, l.w, l.h]) expect(Number.isInteger(n)).toBe(true);
      expect(l.x).toBeGreaterThanOrEqual(0);
      expect(l.y).toBeGreaterThanOrEqual(0);
      expect(l.x + l.w).toBeLessThanOrEqual(t.w);
      expect(l.y + l.h).toBeLessThanOrEqual(t.h);
    }
  });
});

describe('clampDimension', () => {
  it('clamps to 640-7680 and rounds', () => {
    expect(WALLPAPER_MIN).toBe(640);
    expect(WALLPAPER_MAX).toBe(7680);
    expect(clampDimension(100)).toBe(640);
    expect(clampDimension(99999)).toBe(7680);
    expect(clampDimension(1920.4)).toBe(1920);
    expect(clampDimension(Number.NaN)).toBe(640);
  });
});

describe('pngFileName', () => {
  it('names the file by year and size', () => {
    expect(pngFileName(2026, { w: 1920, h: 1080 })).toBe('yearwall-2026-1920x1080.png');
  });
});

describe('exportPng', () => {
  const drawImage = vi.fn();
  const fillRect = vi.fn();

  beforeEach(() => {
    toCanvas.mockReset();
    drawImage.mockReset();
    fillRect.mockReset();
    toCanvas.mockResolvedValue(document.createElement('canvas'));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage, fillRect, fillStyle: '' } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['x'], { type: 'image/png' })));
  });

  it('renders the poster without bleed or crop marks and draws it centred on the target canvas', async () => {
    const doc = createDefaultDocument(2026);
    doc.poster = { ...doc.poster, paper: 'A1', orientation: 'landscape', bleed: { enabled: true, mm: 3 }, cropMarks: true };
    let seen = '';
    let captured = false;
    toCanvas.mockImplementation(async (node: HTMLElement) => {
      captured = node.classList.contains('poster--capture');
      seen = `${node.style.getPropertyValue('--sheet-w')}x${node.style.getPropertyValue('--sheet-h')}`;
      return document.createElement('canvas');
    });
    const blob = await exportPng(doc, { w: 1920, h: 1080 }, '2026-06-01');
    expect(blob.type).toBe('image/png');
    expect(seen).toBe('841mmx594mm');
    expect(captured).toBe(true);
    const options = toCanvas.mock.calls[0]?.[1] as { pixelRatio: number };
    const cssWidth = (841 * 96) / 25.4;
    expect(options.pixelRatio * cssWidth).toBeCloseTo(1529, 0);
    expect(fillRect).toHaveBeenCalledWith(0, 0, 1920, 1080);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 196, 0, 1529, 1080);
    expect(document.body.querySelector('.poster')).toBeNull();
  });

  it('removes the host when rendering fails', async () => {
    toCanvas.mockRejectedValue(new Error('boom'));
    await expect(exportPng(createDefaultDocument(2026), { w: 1920, h: 1080 }, '2026-06-01')).rejects.toThrow('boom');
    expect(document.body.querySelector('.poster')).toBeNull();
  });

  it('rejects sizes over the canvas area limit before rendering', async () => {
    await expect(exportPng(createDefaultDocument(2026), { w: 7680, h: 4320 }, '2026-06-01')).rejects.toThrow(WALLPAPER_TOO_LARGE);
    expect(toCanvas).not.toHaveBeenCalled();
  });

  it('rejects an empty blob', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob([], { type: 'image/png' })));
    await expect(exportPng(createDefaultDocument(2026), { w: 1920, h: 1080 }, '2026-06-01')).rejects.toThrow(WALLPAPER_TOO_LARGE);
  });

  it('captures only after the title face is loaded and document.fonts is ready', async () => {
    const order: string[] = [];
    const fonts = { load: vi.fn(async () => { order.push('load'); return []; }), get ready() { order.push('ready'); return Promise.resolve(); } };
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    toCanvas.mockImplementation(async () => {
      order.push('capture');
      return document.createElement('canvas');
    });
    const doc = createDefaultDocument(2026);
    doc.theme = { ...doc.theme, title: { style: 'editorial', align: 'left' } };
    try {
      await exportPng(doc, { w: 1920, h: 1080 }, '2026-06-01');
    } finally {
      Reflect.deleteProperty(document, 'fonts');
    }
    // Every face of the Editorial style (italic 300 title, labels 400, italic month names) is requested before the capture.
    expect(fonts.load).toHaveBeenCalledWith(expect.stringContaining('italic 300 16px'));
    expect(fonts.load).toHaveBeenCalledWith(expect.stringMatching(/^italic 400 16px 'Fraunces'/));
    expect(order.slice(-2)).toEqual(['ready', 'capture']);
    expect(order.slice(0, -2).length).toBeGreaterThan(1);
    expect(order.slice(0, -2).every((step) => step === 'load')).toBe(true);
  });
});
