import type { CalendarDocument } from '../model/document';
import { styleFontQueries } from '../themes/styles';

/**
 * Resolves once the poster's fonts are in: every face of the sheet style is requested explicitly (a font only loads once
 * something uses it), then `document.fonts.ready`. A face that fails to load leaves the fallback, which the title fit
 * already allows for.
 */
export async function fontsReady(doc: CalendarDocument, win: Window = window): Promise<void> {
  const fonts = (win.document as Partial<Document>).fonts;
  if (fonts === undefined) return;
  await Promise.all(styleFontQueries(doc.theme.title.style).map((query) => fonts.load(query).catch(() => [])));
  await fonts.ready;
}
