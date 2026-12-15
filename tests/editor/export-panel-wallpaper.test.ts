import { beforeEach, describe, expect, it, vi } from 'vitest';

const exportPng = vi.fn();
const downloadPng = vi.fn();
vi.mock('../../src/export/png', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/export/png')>()),
  exportPng,
  downloadPng,
}));

const { mountExportPanel } = await import('../../src/editor/export-panel');
const { createDefaultDocument } = await import('../../src/model/document');

function setup() {
  document.body.innerHTML = '';
  const panel = mountExportPanel(createDefaultDocument(2027), vi.fn(), vi.fn(), vi.fn());
  document.body.append(panel.root);
  const q = <T extends HTMLElement>(s: string) => panel.root.querySelector<T>(s);
  return { panel, q };
}

describe('Wallpaper (PNG) subsection', () => {
  beforeEach(() => {
    exportPng.mockReset();
    downloadPng.mockReset();
    exportPng.mockResolvedValue(new Blob(['x']));
  });

  it('offers the three sizes and Custom, with the exact hint', () => {
    const { panel, q } = setup();
    const labels = [...panel.root.querySelectorAll('.choice__label')].map((l) => l.textContent);
    expect(labels).toEqual(expect.arrayContaining(['1920 × 1080', '2560 × 1440', '3840 × 2160', 'Custom']));
    expect(q<HTMLInputElement>('[name=wallpaperSize]:checked')?.value).toBe('1920x1080');
    expect(panel.root.textContent).toContain('Fits the poster on your screen size; empty space takes the paper colour.');
    expect(q('.export-panel__custom')?.hidden).toBe(true);
  });

  it('shows Width and Height for Custom and clamps them to 640-7680', () => {
    const { q } = setup();
    q<HTMLInputElement>('[name=wallpaperSize][value=custom]')?.click();
    expect(q('.export-panel__custom')?.hidden).toBe(false);
    const width = q<HTMLInputElement>('[name=width]');
    if (!width) throw new Error('no width');
    width.value = '99999';
    width.dispatchEvent(new Event('change'));
    expect(width.value).toBe('7680');
    width.value = '10';
    width.dispatchEvent(new Event('change'));
    expect(width.value).toBe('640');
  });

  it('renders the chosen size, shows Rendering… while busy and downloads the file', async () => {
    const { q } = setup();
    q<HTMLInputElement>('[name=wallpaperSize][value=2560x1440]')?.click();
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Download PNG');
    if (!button) throw new Error('no button');
    button.click();
    expect(button.textContent).toBe('Rendering…');
    expect(button.disabled).toBe(true);
    await vi.waitFor(() => expect(downloadPng).toHaveBeenCalled());
    expect(exportPng.mock.calls[0]?.[1]).toEqual({ w: 2560, h: 1440 });
    expect(downloadPng.mock.calls[0]?.[1]).toBe('yearwall-2027-2560x1440.png');
    expect(button.textContent).toBe('Download PNG');
    expect(button.disabled).toBe(false);
  });

  it('uses the custom size', async () => {
    const { q } = setup();
    q<HTMLInputElement>('[name=wallpaperSize][value=custom]')?.click();
    const height = q<HTMLInputElement>('[name=height]');
    if (!height) throw new Error('no height');
    height.value = '900';
    height.dispatchEvent(new Event('change'));
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Download PNG')?.click();
    await vi.waitFor(() => expect(exportPng).toHaveBeenCalled());
    expect(exportPng.mock.calls[0]?.[1]).toEqual({ w: 1920, h: 900 });
  });

  it('clamps stale custom values at click time', async () => {
    const { q } = setup();
    q<HTMLInputElement>('[name=wallpaperSize][value=custom]')?.click();
    const width = q<HTMLInputElement>('[name=width]');
    if (!width) throw new Error('no width');
    width.value = '99999'; // typed, no change event yet
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Download PNG')?.click();
    await vi.waitFor(() => expect(exportPng).toHaveBeenCalled());
    expect(exportPng.mock.calls[0]?.[1]).toEqual({ w: 7680, h: 1080 });
  });

  it('shows a smaller-size hint, in a polite live region, when rendering fails', async () => {
    exportPng.mockRejectedValue(new Error('x'));
    const { q } = setup();
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Download PNG')?.click();
    await vi.waitFor(() => expect(q('.export-panel__wallpaper [aria-live=polite]')?.hidden).toBe(false));
    expect(q('.export-panel__wallpaper [aria-live=polite]')?.textContent).toBe('The wallpaper could not be created. Try a smaller size.');
  });
});
