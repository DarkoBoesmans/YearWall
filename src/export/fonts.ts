import type { CalendarDocument } from '../model/document';
import { titleFontQuery } from '../themes/title-styles';

/**
 * Resolves once the poster's fonts are in: the title style's face is requested explicitly (a font only loads once
 * something uses it), then `document.fonts.ready`. A face that fails to load leaves the fallback, which the title fit
 * already allows for.
 */
export async function fontsReady(doc: CalendarDocument, win: Window = window): Promise<void> {
  const fonts = (win.document as Partial<Document>).fonts;
  if (fonts === undefined) return;
  const query = titleFontQuery(doc.theme.title.style);
  if (query !== undefined) await fonts.load(query).catch(() => []);
  await fonts.ready;
}
