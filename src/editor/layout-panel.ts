import type { Orientation } from '../core/paper';
import {
  periodOptionLabel,
  periodOptions,
  type Period,
  type PeriodKind,
} from '../core/period';
import type { CalendarDocument, GridKind } from '../model/document';
import { choiceGroup } from './choice';
import type { DocUpdate } from './editor';

export interface LayoutPanel {
  root: HTMLElement;
  /** Takes over the latest document; the controls are only changed by the user, so they stay put. */
  refresh(doc: CalendarDocument): void;
}

/** Short labels so five options fit one segmented row. */
const KIND_LABELS: Record<PeriodKind, string> = {
  year: 'Year',
  half: 'Half',
  third: 'Third',
  quarter: 'Quarter',
  month: 'Month',
};
const KINDS = Object.keys(KIND_LABELS) as PeriodKind[];

function field(label: string, control: HTMLElement): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'editor__field';
  const text = document.createElement('span');
  text.className = 'editor__label';
  text.textContent = label;
  wrap.append(text, control);
  return wrap;
}

function select(name: string): HTMLSelectElement {
  const node = document.createElement('select');
  node.name = name;
  node.className = 'editor__input';
  return node;
}

function option(label: string, value: string): HTMLOptionElement {
  const node = document.createElement('option');
  node.textContent = label;
  node.value = value;
  return node;
}

/** Period, which, orientation and grid. Emits updates touching only those fields. */
export function mountLayoutPanel(
  doc: CalendarDocument,
  onChange: (update: DocUpdate) => void,
): LayoutPanel {
  let poster = structuredClone(doc.poster);
  let layout = structuredClone(doc.layout);
  // Local view of the owned fields; the emitted update writes only these into whatever document is current.
  const emit = (position?: 'right' | 'bottom') => {
    const owned = { poster: structuredClone(poster), grid: layout.grid };
    onChange((d) => ({
      ...d,
      poster: {
        ...d.poster,
        orientation: owned.poster.orientation,
        period: owned.poster.period,
      },
      layout: {
        ...d.layout,
        grid: owned.grid,
        // Only an orientation change moves the blocks; period/grid changes keep a manual choice.
        blocks: position ? { ...d.layout.blocks, position } : d.layout.blocks,
      },
    }));
  };

  const root = document.createElement('section');
  root.className = 'editor__section layout-panel';
  const heading = document.createElement('h3');
  heading.className = 'editor__subheading';
  heading.textContent = 'Layout';

  const which = select('period');
  const whichField = field('Which', which);
  const fillWhich = (period: Period) => {
    which.replaceChildren();
    periodOptions(period.kind).forEach((o, i) => which.add(option(periodOptionLabel(o), String(i))));
    const index = periodOptions(period.kind).findIndex(
      (o) => periodOptionLabel(o) === periodOptionLabel(period),
    );
    which.value = String(Math.max(0, index));
    whichField.hidden = period.kind === 'year';
  };
  fillWhich(poster.period);

  const orientation = choiceGroup<Orientation>(
    'orientation',
    'Orientation',
    [
      { value: 'landscape', label: 'Landscape' },
      { value: 'portrait', label: 'Portrait' },
    ],
    poster.orientation,
    (value) => {
      poster = { ...poster, orientation: value };
      emit(value === 'portrait' ? 'bottom' : 'right');
    },
  );

  const grid = choiceGroup<GridKind>(
    'grid',
    'Grid',
    [
      { value: 'months', label: 'Months' },
      { value: 'weeks', label: 'Weeks' },
    ],
    layout.grid,
    (value) => {
      layout = { ...layout, grid: value };
      emit();
    },
  );
  const gridNote = document.createElement('p');
  gridNote.className = 'editor__note';
  gridNote.textContent = 'Month posters use weeks.';
  const syncGrid = () => {
    const isMonth = poster.period.kind === 'month';
    grid.root.hidden = isMonth;
    gridNote.hidden = !isMonth;
  };
  syncGrid();

  const setPeriod = (period: Period) => {
    poster = { ...poster, period };
    syncGrid();
    emit();
  };
  const kind = choiceGroup<PeriodKind>(
    'periodKind',
    'Period',
    KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] })),
    poster.period.kind,
    (value) => {
      const first = periodOptions(value)[0];
      if (!first) return;
      fillWhich(first);
      setPeriod(first);
    },
  );
  which.addEventListener('change', () => {
    const option = periodOptions(kind.value)[Number(which.value)];
    if (option) setPeriod(option);
  });

  root.append(
    heading,
    kind.root,
    whichField,
    orientation.root,
    grid.root,
    gridNote,
  );
  return {
    root,
    refresh(next) {
      const periodMoved = periodOptionLabel(next.poster.period) !== periodOptionLabel(poster.period) || next.poster.period.kind !== poster.period.kind;
      poster = structuredClone(next.poster);
      layout = structuredClone(next.layout);
      // The stage's sheet overview changes the period too: Period and Which follow it.
      if (periodMoved) {
        kind.value = poster.period.kind;
        fillWhich(poster.period);
        syncGrid();
      }
    },
  };
}
