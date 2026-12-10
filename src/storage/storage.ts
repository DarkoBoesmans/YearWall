import type { CalendarDocument } from '../model/document';

export interface Storage {
  /** Set by load(): true when stored data was unreadable and a backup was kept. */
  readonly lastLoadWasCorrupt?: boolean;
  listYears(): Promise<number[]>;
  load(year: number): Promise<CalendarDocument | null>;
  save(doc: CalendarDocument): Promise<void>;
}
