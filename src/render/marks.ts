import type { DayMark } from '../core/marks';

const MAX_BANDS = 3;

function mark(tag: string, className: string, color: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.style.setProperty('--mark-color', color);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Marks for one day cell: thin band stripes plus one line of dots with labels. */
export function renderMarks(marks: DayMark[], maxVisible = 2): HTMLElement {
  const root = document.createElement('div');
  root.className = 'day-marks';
  const labels = marks.map((m) => m.label).join(', ');
  root.title = labels;
  root.setAttribute('aria-label', labels);
  root.setAttribute('role', 'note');

  const bands = marks.filter((m) => m.shape === 'band');
  const dots = marks.filter((m) => m.shape === 'dot');
  const visibleBands = bands.slice(0, MAX_BANDS);
  const visibleDots = dots.slice(0, maxVisible);
  const hidden = bands.length - visibleBands.length + dots.length - visibleDots.length;

  if (visibleDots.length > 0 || hidden > 0) {
    const line = document.createElement('div');
    line.className = 'day-marks__line';
    for (const d of visibleDots) {
      line.append(mark('span', 'day-marks__dot', d.color), mark('span', 'day-marks__label', d.color, d.label));
    }
    if (hidden > 0) line.append(mark('span', 'day-marks__more', 'currentColor', `+${hidden}`));
    root.append(line);
  }
  for (const b of visibleBands) root.append(mark('div', `day-marks__band day-marks__band--${b.position}`, b.color));
  return root;
}
