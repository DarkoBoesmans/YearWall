import { todayIso } from '../core/dates';
import { pageSize, type Paper } from '../core/paper';
import { choiceGroup } from '../editor/choice';
import type { CalendarDocument } from '../model/document';
import { renderPoster } from '../render/poster';
import { benchmarkNote, formatLarge, formatSize, measurePoster, readUnits, realSizeRows, writeUnits, type Units } from './real-size';
import { FRAME_CM, HANG_CENTRE_CM, PERSON_CM, SOFA_CM, WALL_CM, wallScene, type WallBox } from './scene';

const PAPERS: Paper[] = ['A4', 'A3', 'A2', 'A1'];
const SVG_NS = 'http://www.w3.org/2000/svg';
/** Where the floor-to-centre dimension stands (cm from the wall's left edge): between the sofa and the person. */
const CENTRE_MARK_X = 283;
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

export interface WallOptions {
  /** The latest document (paper and orientation are read from it). */
  doc: () => CalendarDocument;
  /** "Use this size": the document takes the paper chosen in the mockup. */
  onUseSize: (paper: Paper) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Places a scene part: the box (cm) goes into custom properties, _wall.css turns them into lengths. */
function place(node: HTMLElement, box: WallBox): HTMLElement {
  node.style.setProperty('--x', String(box.x));
  node.style.setProperty('--y', String(box.y));
  node.style.setProperty('--w', String(box.w));
  node.style.setProperty('--h', String(box.h));
  return node;
}

/** A 175 cm person, drawn in cm: the viewBox is the person's own size, so the SVG scales exactly with the room. */
function person(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 48 ${PERSON_CM}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'wall__person-figure');
  const parts = [
    'M24 0a11 11 0 1 1 0 22a11 11 0 1 1 0-22z',
    'M20.5 21h7v7h-7z',
    'M10 27q14-4 28 0l5 6l3 59q0 4-3 4h-3l-3-51l-2 50h-22l-2-50l-3 51h-3q-3 0-3-4l3-59z',
    'M13 93h22l-1.5 82h-8l-1-66h-1l-1 66h-8z',
  ];
  for (const d of parts) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

function sofa(box: WallBox): HTMLElement {
  const node = place(el('div', 'wall__part wall__sofa'), box);
  for (const part of ['back', 'base', 'arm wall__sofa-arm--left', 'arm wall__sofa-arm--right', 'leg wall__sofa-leg--left', 'leg wall__sofa-leg--right']) {
    node.append(el('span', `wall__sofa-${part}`));
  }
  return node;
}

/** A dimension line with end ticks and its label; `axis` x runs along the box's width, y along its height. */
function dimension(axis: 'x' | 'y', box: WallBox, label: string, labelAtTop = false): HTMLElement {
  const node = place(el('div', `wall__part wall__dim wall__dim--${axis}${labelAtTop ? ' wall__dim--top' : ''}`), box);
  node.append(el('span', 'wall__dim-label', label));
  return node;
}

/**
 * "See it on your wall": a modal dialog with the poster hung to scale over a sofa, beside a person, with its real sizes.
 * The paper can be tried here without touching the document until "Use this size".
 */
export function openWallMockup(opener: HTMLElement, options: WallOptions): HTMLDialogElement {
  let units: Units = readUnits();
  let paper: Paper = options.doc().poster.paper;

  const dialog = el('dialog', 'wall');
  dialog.setAttribute('aria-labelledby', 'wall-title');
  const header = el('header', 'wall__header');
  const title = el('h2', 'wall__title', 'See it on your wall');
  title.id = 'wall-title';
  const close = el('button', 'editor__button editor__button--quiet wall__close', 'Close');
  close.type = 'button';
  header.append(title, close);

  const sceneWrap = el('figure', 'wall__stage');
  const scene = el('div', 'wall__scene');
  scene.setAttribute('role', 'img');
  const caption = el('figcaption', 'editor__note wall__caption');
  sceneWrap.append(scene, caption);

  const side = el('div', 'wall__side');
  const paperGroup = choiceGroup<Paper>('wall-paper', 'Paper', PAPERS.map((p) => ({ value: p, label: p })), paper, (value) => {
    paper = value;
    update();
  });
  const unitsGroup = choiceGroup<Units>(
    'units',
    'Units',
    [
      { value: 'metric', label: 'Metric (cm/mm)' },
      { value: 'imperial', label: 'Imperial (in)' },
    ],
    units,
    (value) => {
      units = value;
      writeUnits(value);
      update();
    },
  );
  const use = el('button', 'editor__button wall__use', 'Use this size');
  use.type = 'button';
  const status = el('p', 'editor__note wall__status');
  status.setAttribute('aria-live', 'polite');
  use.addEventListener('click', () => {
    options.onUseSize(paper);
    update();
    status.textContent = `The poster is now ${paper}.`;
  });

  const real = el('section', 'wall__real');
  real.setAttribute('aria-labelledby', 'wall-real-title');
  const realTitle = el('h3', 'wall__real-title', 'Real size');
  realTitle.id = 'wall-real-title';
  const list = el('dl', 'wall__list');
  const benchmarks = el('p', 'editor__note');
  real.append(realTitle, list, benchmarks);
  side.append(paperGroup.root, unitsGroup.root, use, status, real);

  const layout = el('div', 'wall__layout');
  layout.append(sceneWrap, side);
  // The dialog box itself has no padding, so a click on it (not on this content) is a click on the backdrop.
  const inner = el('div', 'wall__inner');
  inner.append(header, layout);
  dialog.append(inner);

  // The live sheet is scaled to the frame's opening: its width in CSS px over the page's (exact, from mm).
  let sheet: HTMLElement | null = null;
  let poster: HTMLElement | null = null;
  let pagePx = 1;
  const fit = (openingPx: number) => {
    if (poster && openingPx > 0) poster.style.transform = `scale(${openingPx / pagePx})`;
  };
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((entries) => fit(entries[0]?.contentRect.width ?? 0));

  function update(): void {
    const doc = options.doc();
    const page = pageSize(paper, doc.poster.orientation);
    const layoutOf = wallScene(page);
    const { poster: box } = layoutOf;

    // The sheet as it prints, without bleed or crop marks: the frame shows the trimmed page.
    const sheetDoc = structuredClone(doc);
    sheetDoc.poster = { ...sheetDoc.poster, paper, bleed: { ...sheetDoc.poster.bleed, enabled: false }, cropMarks: false };
    const nextPoster = renderPoster(sheetDoc, todayIso());
    nextPoster.classList.add('poster--capture');

    const room = el('div', 'wall__room');
    const wall = el('div', 'wall__wall');
    const frame = place(el('div', 'wall__part wall__frame'), { x: box.x - FRAME_CM, y: box.y - FRAME_CM, w: box.w + 2 * FRAME_CM, h: box.h + 2 * FRAME_CM });
    const nextSheet = el('div', 'wall__sheet');
    nextSheet.inert = true;
    nextSheet.append(nextPoster);
    frame.append(nextSheet);
    const figure = place(el('div', 'wall__part wall__person'), layoutOf.person);
    figure.append(person(), el('span', 'wall__tag wall__tag--person', formatLarge(PERSON_CM * 10, units)));
    const len = (cm: number) => formatLarge(cm * 10, units);
    const gap = FRAME_CM + 5;
    wall.append(
      el('div', 'wall__skirting'),
      sofa(layoutOf.sofa),
      frame,
      figure,
      dimension('x', { x: box.x, y: box.y + box.h + gap, w: box.w, h: 0 }, len(box.w)),
      dimension('y', { x: box.x - gap, y: box.y, w: 0, h: box.h }, len(box.h)),
      // The hanging height: a guide from the poster's centre to a floor-to-centre dimension between sofa and person.
      place(el('div', 'wall__part wall__guide'), { x: box.x + box.w + FRAME_CM, y: HANG_CENTRE_CM, w: CENTRE_MARK_X - box.x - box.w - FRAME_CM, h: 0 }),
      dimension('y', { x: CENTRE_MARK_X, y: 0, w: 0, h: HANG_CENTRE_CM }, len(HANG_CENTRE_CM), true),
    );
    room.append(wall, el('div', 'wall__floor'));
    scene.replaceChildren(room);

    resize?.disconnect();
    sheet = nextSheet;
    poster = nextPoster;
    pagePx = (page.widthMm * 96) / 25.4;
    fit(sheet.clientWidth);
    resize?.observe(sheet);

    const size = formatSize(page, units, formatLarge);
    scene.setAttribute(
      'aria-label',
      `${paper} poster, ${size}, hung with its centre ${len(HANG_CENTRE_CM)} above the floor, over a ${len(SOFA_CM.width)} sofa, beside a ${len(PERSON_CM)} person.`,
    );
    benchmarks.textContent = benchmarkNote(units);
    caption.textContent = `${paper} \u00b7 ${size}, its centre ${len(HANG_CENTRE_CM)} above the floor. Drawn to scale: sofa ${len(SOFA_CM.width)} wide (seat ${len(SOFA_CM.seat)}), person ${len(PERSON_CM)}, wall ${len(WALL_CM.height)} high.`;

    const rows = realSizeRows(measurePoster(nextPoster), units);
    list.replaceChildren(
      ...rows.flatMap((row) => {
        const term = el('dt', 'wall__term', row.label);
        const detail = el('dd', 'wall__detail');
        detail.append(el('span', 'wall__value', row.value));
        if (row.verdict) detail.append(el('span', `wall__verdict wall__verdict--${row.verdict.tone}`, row.verdict.text));
        return [term, detail];
      }),
    );

    const current = doc.poster.paper === paper;
    use.disabled = current;
    status.textContent = current ? `The poster is ${paper}.` : `Trying ${paper}: the poster stays ${doc.poster.paper} until you use this size.`;
  }

  const trap = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => !n.closest('[inert]'));
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  dialog.addEventListener('keydown', trap);
  close.addEventListener('click', () => dialog.close());
  // Escape fires cancel and then close; a click on the backdrop (the dialog box itself, outside the content) closes too.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    resize?.disconnect();
    dialog.remove();
    opener.focus();
  });

  document.body.append(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  update();
  close.focus();
  return dialog;
}
