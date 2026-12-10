import type { CalendarDocument } from '../model/document';

export interface Storage {
  listYears(): Promise<number[]>;
  load(year: number): Promise<CalendarDocument | null>;
  save(doc: CalendarDocument): Promise<void>;
}
