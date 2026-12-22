import type { IsoDate } from '../core/dates';
import { pageSize, type SizeMm } from '../core/paper';
import type { CalendarDocument } from '../model/document';
import { renderPoster } from '../render/poster';
import { sheetPaper } from '../render/ground';
import { fontsReady } from './fonts';

export interface WallpaperSize {
  w: number;
  h: number;
}

export const WALLPAPER_MIN = 640;
export const WALLPAPER_MAX = 7680;

export const WALLPAPER_PRESETS: readonly WallpaperSize[] = [
  { w: 1920, h: 1080 },
  { w: 2560, h: 1440 },
  { w: 3840, h: 2160 },
];

/** Safari/iOS canvas area limit (4096 x 4096); beyond it canvases silently come out blank. */
const MAX_CANVAS_AREA = 16_777_216;
export const WALLPAPER_TOO_LARGE = 'The wallpaper could not be created. Try a smaller size.';

const CSS_PX_PER_MM = 96 / 25.4;

/** A custom wallpaper side: a whole number of pixels from 640 to 7680. */
export function clampDimension(n: number): number {
  if (!Number.isFinite(n)) return WALLPAPER_MIN;
  return Math.min(WALLPAPER_MAX, Math.max(WALLPAPER_MIN, Math.round(n)));
}

export function pngFileName(year: number, size: WallpaperSize): string {
  return `yearwall-${year}-${size.w}x${size.h}.png`;
}

/** Fits the paper inside the target and centres it. `scale` is pixels per millimetre; the rest is whole pixels. */
export function wallpaperLayout(paper: SizeMm, target: WallpaperSize): { scale: number; x: number; y: number; w: number; h: number } {
  const scale = Math.min(target.w / paper.widthMm, target.h / paper.heightMm);
  const w = Math.min(target.w, Math.round(paper.widthMm * scale));
  const h = Math.min(target.h, Math.round(paper.heightMm * scale));
  return { scale, x: Math.round((target.w - w) / 2), y: Math.round((target.h - h) / 2), w, h };
}

/**
 * Renders the poster (no bleed, no crop marks, today's highlight included) off-screen, scales it to fit the target
 * and draws it centred on a canvas in the sheet's colour (the paper, or the month colour of a coloured month sheet). html-to-image is loaded on first use only.
 */
export async function exportPng(doc: CalendarDocument, size: WallpaperSize, today: IsoDate, win: Window = window): Promise<Blob> {
  if (size.w * size.h > MAX_CANVAS_AREA) throw new Error(WALLPAPER_TOO_LARGE);
  const { toCanvas } = await import('html-to-image');
  const plain: CalendarDocument = { ...doc, poster: { ...doc.poster, bleed: { ...doc.poster.bleed, enabled: false }, cropMarks: false } };
  const page = pageSize(plain.poster.paper, plain.poster.orientation);
  const layout = wallpaperLayout(page, size);

  const host = win.document.createElement('div');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;';
  const poster = renderPoster(plain, today);
  poster.classList.add('poster--capture');
  host.append(poster);
  let rendered: HTMLCanvasElement;
  try {
    win.document.body.append(host);
    await fontsReady(plain, win);
    rendered = await toCanvas(poster, { pixelRatio: layout.w / (page.widthMm * CSS_PX_PER_MM), cacheBust: false });
  } finally {
    host.remove();
  }

  const canvas = win.document.createElement('canvas');
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  ctx.fillStyle = sheetPaper(plain);
  ctx.fillRect(0, 0, size.w, size.h);
  ctx.drawImage(rendered, layout.x, layout.y, layout.w, layout.h);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob && blob.size > 0 ? resolve(blob) : reject(new Error(WALLPAPER_TOO_LARGE))), 'image/png');
  });
}

/** Downloads a rendered wallpaper. */
export function downloadPng(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
