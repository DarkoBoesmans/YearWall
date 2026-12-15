import { parseDocument, type CalendarDocument, type ParseResult } from '../model/document';
import type { Storage } from '../storage/storage';

export const IMPORT_ERROR = "This file isn't a YearWall calendar.";

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
export const IMPORT_TOO_LARGE = 'This file is larger than 20 MB.';

/** The file's text, refusing oversized files before they are read into memory. */
export async function readImportFile(file: File): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  if (file.size > MAX_IMPORT_BYTES) return { ok: false, error: IMPORT_TOO_LARGE };
  try {
    return { ok: true, text: await file.text() };
  } catch {
    return { ok: false, error: "This file couldn't be read." };
  }
}

export function exportJson(doc: CalendarDocument): { fileName: string; text: string } {
  return { fileName: `yearwall-${doc.year}.json`, text: JSON.stringify(doc, null, 2) };
}

/** Parses a backup through the normal document parser, so older versions migrate. */
export function readImport(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: IMPORT_ERROR };
  }
  const result = parseDocument(data);
  return result.ok ? result : { ok: false, error: IMPORT_ERROR };
}

export type ImportPlan =
  | { kind: 'replace'; doc: CalendarDocument }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string };

/** Decides what an import does; asks before overwriting a year that is already stored. */
export async function planImport(
  text: string,
  storage: Pick<Storage, 'listYears'> | null,
  confirm: (message: string) => boolean,
): Promise<ImportPlan> {
  const result = readImport(text);
  if (!result.ok) return { kind: 'error', message: result.error };
  const stored = (await storage?.listYears()) ?? [];
  if (stored.includes(result.doc.year) && !confirm(`Replace your ${result.doc.year} calendar with this file?`)) {
    return { kind: 'cancelled' };
  }
  return { kind: 'replace', doc: result.doc };
}

/** Downloads the document as a JSON file. */
export function downloadJson(doc: CalendarDocument): void {
  const { fileName, text } = exportJson(doc);
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
