import type { CalendarDocument } from '../model/document';
import type { DocUpdate } from './editor';

export interface NotesPanel {
  root: HTMLElement;
  /** Takes over the latest document; a focused notes field keeps what the user is typing. */
  refresh(doc: CalendarDocument): void;
}

const NOTES_HINT = 'Printed in the Notes block. Leave it empty to write on the glass.';

/** The Notes text for the Notes block. Emits updates touching only `notes`. */
export function mountNotesPanel(doc: CalendarDocument, onChange: (update: DocUpdate) => void): NotesPanel {
  const root = document.createElement('section');
  root.className = 'editor__section notes-panel';
  const heading = document.createElement('h3');
  heading.className = 'editor__subheading';
  heading.textContent = 'Notes';

  const notes = document.createElement('textarea');
  notes.name = 'notes';
  notes.className = 'editor__input notes-panel__text';
  notes.rows = 4;
  notes.value = doc.notes;
  notes.setAttribute('aria-label', 'Notes');
  notes.setAttribute('aria-describedby', 'notes-hint');
  notes.addEventListener('input', () => {
    const value = notes.value;
    onChange((d) => ({ ...d, notes: value }));
  });
  const hint = document.createElement('p');
  hint.className = 'editor__note';
  hint.id = 'notes-hint';
  hint.textContent = NOTES_HINT;

  root.append(heading, notes, hint);
  return {
    root,
    refresh(next) {
      if (document.activeElement !== notes) notes.value = next.notes;
    },
  };
}
