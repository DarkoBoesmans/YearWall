import type { CalendarDocument } from '../model/document';

/** Everything that changes the poster's size or arrangement (not its text). A new key means re-fit. */
export function layoutKey(doc: CalendarDocument): string {
  return JSON.stringify([doc.poster, doc.layout]);
}
