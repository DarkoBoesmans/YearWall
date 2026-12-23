import { describe, expect, it } from 'vitest';
import { MONTH_SHORT } from '../../src/core/grid';
import { createDefaultDocument } from '../../src/model/document';
import { fitCells, pageSize } from '../../src/core/paper';
import { buildWeekSegments } from '../../src/core/week-grid';
import { paperScale } from '../../src/core/paper';
import { chooseSegments, chromeMm, fittedCell, headerOf, renderPoster } from '../../src/render/poster';
import { weekGridShape } from '../../src/render/week-grid';
import { sheetPaper } from '../../src/render/ground';
import { PRESETS, themeVars } from '../../src/themes/theme';

const doc = createDefaultDocument(2027, new Date('2026-12-10T00:00:00Z'));

describe('label column and row follow the style\'s month label scale', () => {
  it('chromeMm grows the track that carries the month names, the other keeps its size', () => {
    const base = chromeMm(1, 10);
    expect(chromeMm(1, 10, 1, 'column')).toEqual(base);
    const column = chromeMm(1, 10, 1.6, 'column');
    expect(column.labelColumnMm).toBeCloseTo(base.labelColumnMm * 1.6, 0);
    expect(column.labelRowMm).toBe(base.labelRowMm);
    const row = chromeMm(1, 10, 1.6, 'row');
    expect(row.labelRowMm).toBeCloseTo(base.labelRowMm * 1.6, 0);
    expect(row.labelColumnMm).toBe(base.labelColumnMm);
    expect(chromeMm(1, 10, 1.6).labelRowMm).toBe(row.labelRowMm);
  });

  const track = (style: 'swiss' | 'graph' | 'pop', over: Partial<typeof doc.poster>, grid: 'months' | 'weeks' = 'months') => {
    const d = { ...doc, poster: { ...doc.poster, ...over }, layout: { ...doc.layout, grid }, theme: { preset: 'paper' as const, overrides: {}, monthColors: false, title: { style, align: 'left' as const } } };
    const poster = renderPoster(d, '2027-03-04');
    return { col: parseFloat(poster.style.getPropertyValue('--label-col-w')), row: parseFloat(poster.style.getPropertyValue('--label-row-h')) };
  };

  it('months landscape: the column grows 1.6x, the row does not', () => {
    const [paper, ochre] = [track('graph', { orientation: 'landscape' }), track('pop', { orientation: 'landscape' })];
    expect(ochre.col / paper.col).toBeCloseTo(1.6, 1);
    expect(ochre.row).toBe(paper.row);
  });

  it('months portrait: the row grows, the column does not (only the corner word sizes it)', () => {
    const [paper, ochre] = [track('graph', { orientation: 'portrait' }), track('pop', { orientation: 'portrait' })];
    expect(ochre.row / paper.row).toBeCloseTo(1.6, 1);
    expect(ochre.col).toBeLessThanOrEqual(paper.col);
    expect(paper.col).toBeLessThan(24); // only "DATE" sizes it (Graph spaced caps)
  });

  it('weeks: landscape grows the label row (month names above the columns), portrait the rail', () => {
    const [pl, ol] = [track('graph', { orientation: 'landscape' }, 'weeks'), track('pop', { orientation: 'landscape' }, 'weeks')];
    expect(ol.row / pl.row).toBeCloseTo(1.6, 1);
    expect(ol.col).toBe(pl.col);
    const [pp, op] = [track('graph', { orientation: 'portrait' }, 'weeks'), track('pop', { orientation: 'portrait' }, 'weeks')];
    expect(op.col / pp.col).toBeCloseTo(1.6, 1);
    expect(op.row).toBe(pp.row);
  });
});

describe('renderPoster', () => {
  it('renders 12 x 31 cells for landscape', () => {
    const poster = renderPoster(doc, '2027-03-04');
    expect(poster.classList.contains('poster')).toBe(true);
    expect(poster.querySelectorAll('.year-grid__cell')).toHaveLength(12 * 31);
    expect(poster.querySelectorAll('.year-grid__label')).toHaveLength(12 + 31);
    expect(poster.style.getPropertyValue('--page-w')).toBe('841mm');
    expect(poster.style.getPropertyValue('--page-h')).toBe('594mm');
    expect(poster.style.getPropertyValue('--cell-w')).toMatch(/mm$/);
    expect(poster.style.getPropertyValue('--cell-h')).toMatch(/mm$/);
  });

  it('renders 31 x 12 cells for portrait', () => {
    const portrait = { ...doc, poster: { ...doc.poster, orientation: 'portrait' as const } };
    const poster = renderPoster(portrait, '2027-03-04');
    expect(poster.querySelectorAll('.year-grid__cell')).toHaveLength(31 * 12);
    expect(poster.querySelectorAll('.year-grid__label')).toHaveLength(31 + 12);
    expect(poster.style.getPropertyValue('--page-w')).toBe('594mm');
  });

  it('marks weekends, empty cells and today', () => {
    const poster = renderPoster(doc, '2027-03-04');
    const sat = poster.querySelector('[data-date="2027-01-02"]');
    expect(sat?.classList.contains('year-grid__cell--weekend')).toBe(true);
    // The header gives the date: the cell shows only its weekday, and the corner names the axis.
    expect(sat?.querySelector('.year-grid__day')).toBeNull();
    expect(sat?.querySelector('.year-grid__weekday')?.textContent).toBe('Sa');
    expect(poster.querySelector('[data-date="2027-01-01"] .year-grid__weekday')?.textContent).toBe('Fr');
    expect(poster.querySelector('.year-grid__corner')?.textContent).toBe('Date');
    const head = [...poster.querySelectorAll('.year-grid__label--column')];
    expect(head.map((n) => n.textContent)).toEqual(Array.from({ length: 31 }, (_, i) => String(i + 1)));
    expect(head.every((n) => n.classList.contains('year-grid__label--date'))).toBe(true);
    // Sundays close the week with a stronger line: 52 of them in 2027.
    expect(poster.querySelectorAll('.year-grid__cell--week-end')).toHaveLength(52);
    expect(poster.querySelector('[data-date="2027-01-03"]')?.classList.contains('year-grid__cell--week-end')).toBe(true);
    const empty = poster.querySelectorAll('.year-grid__cell--empty');
    expect(empty.length).toBe(12 * 31 - 365);
    expect(empty[0]?.hasAttribute('data-date')).toBe(false);
    expect(poster.querySelectorAll('.year-grid__cell--today')).toHaveLength(1);
    expect(poster.querySelector('[data-date="2027-03-04"]')?.classList.contains('year-grid__cell--today')).toBe(true);
  });

  it('renders title, subtitle and keeps a 120-char title', () => {
    const poster = renderPoster(doc, '2027-03-04');
    expect(poster.querySelector('.poster__title')?.textContent).toBe(doc.title);
    expect(poster.querySelector('.poster__subtitle')?.textContent).toBe(doc.subtitle);
    const long = 'x'.repeat(120);
    const p2 = renderPoster({ ...doc, title: long }, '2027-03-04');
    expect(p2.querySelector('.poster__title')?.textContent).toBe(long);
  });

  it('clamps an oversized cell override to the auto-fit size', () => {
    const auto = renderPoster(doc, '2027-03-04');
    const big = renderPoster({ ...doc, layout: { ...doc.layout, cell: { widthMm: 500, heightMm: 500 } } }, '2027-03-04');
    expect(big.style.getPropertyValue('--cell-w')).toBe(auto.style.getPropertyValue('--cell-w'));
    expect(big.style.getPropertyValue('--cell-h')).toBe(auto.style.getPropertyValue('--cell-h'));
  });

  it('puts the mark labels in the cell tooltip', () => {
    const withEvents = {
      ...doc,
      events: [{ id: 'e1', kind: 'day' as const, title: 'Party', categoryId: 'event', date: '2027-03-04' }],
    };
    const poster = renderPoster(withEvents, '2027-03-05');
    expect(poster.querySelector<HTMLElement>('[data-date="2027-03-04"]')?.title).toBe('Party');
    expect(poster.querySelector<HTMLElement>('[data-date="2027-03-06"]')?.title).toBe('');
  });

  it('shrinks --title-size for long titles, more so in portrait', () => {
    const doc = createDefaultDocument(2027);
    const size = (d: typeof doc) =>
      renderPoster(d, '2027-03-04').style.getPropertyValue('--title-size');
    const long = { ...doc, title: 'W'.repeat(120) };
    expect(size(doc)).toBe('80mm'); // a short title takes the style's boosted step (Swiss: 20 mm x 4)
    expect(size(long)).toBe('14mm');
    expect(size({ ...long, poster: { ...long.poster, orientation: 'portrait' } })).toBe('10mm');
  });

  it('reserves room for the period label when sizing the title', () => {
    const base = { ...createDefaultDocument(2027), title: 'W'.repeat(100) };
    const q = { ...base, poster: { ...base.poster, period: { kind: 'quarter' as const, index: 1 as const } } };
    const size = (d: typeof base) => Number.parseFloat(renderPoster(d, '2027-03-04').style.getPropertyValue('--title-size'));
    expect(size(q)).toBeLessThan(size(base));
    const header = renderPoster(q, '2027-03-04').querySelector('.poster__header');
    expect(header?.querySelector('.poster__headline .poster__title')).not.toBeNull();
    expect(header?.querySelector('.poster__headline .poster__subtitle')).not.toBeNull();
    expect(header?.querySelector(':scope > .poster__period')).not.toBeNull();
  });

  it('marks cells shorter than 8 mm as compact', () => {
    const small = { ...doc, poster: { ...doc.poster, paper: 'A4' as const, orientation: 'portrait' as const }, layout: { ...doc.layout, grid: 'months' as const, blocks: { ...doc.layout.blocks, position: 'bottom' as const, size: 'l' as const } } };
    expect(renderPoster(small, '2027-03-04').classList.contains('poster--compact')).toBe(true);
    expect(renderPoster(doc, '2027-03-04').classList.contains('poster--compact')).toBe(false);
  });

  describe('portrait', () => {
    const portrait = { ...doc, poster: { ...doc.poster, orientation: 'portrait' as const } };
    const labels = (p: HTMLElement, kind: 'row' | 'column') =>
      Array.from(p.querySelectorAll('.year-grid__label--' + kind)).map((n) => n.textContent);
    const prop = (p: HTMLElement, name: string) => p.style.getPropertyValue(name);
    const expectedFit = () => {
      const { widthMm, heightMm } = pageSize('A1', 'portrait');
      expect([widthMm, heightMm]).toEqual([594, 841]);
      return fitCells({
        page: { widthMm, heightMm },
        marginMm: 15,
        headerMm: headerOf(portrait).headerMm,
        columns: 12,
        rows: 31,
        gutterMm: 0,
        // The date column holds the "DATE" corner at the A1 reading floor (5.82 mm Swiss bold caps): 22.2 mm, not 20.
        labelColumnMm: 22.2,
        labelRowMm: 10, // 8 mm x the Swiss month scale (1.25): the month names sit in the label row
        reservedWidthMm: 156.6, // default blocks: right, medium: (594 - 30) x 0.26 + 10 gap
      });
    };

    it('lists day labels as rows and month labels as columns in order', () => {
      const poster = renderPoster(portrait, '2027-03-04');
      expect(labels(poster, 'row')).toEqual(Array.from({ length: 31 }, (_, i) => String(i + 1)));
      expect(labels(poster, 'column')).toEqual(MONTH_SHORT);
      expect(labels(poster, 'column')[0]).toBe('Jan');
      expect(labels(poster, 'column')[11]).toBe('Dec');
    });

    it('marks weekends, empty cells and today', () => {
      const poster = renderPoster(portrait, '2027-03-04');
      expect(poster.querySelector('[data-date="2027-01-02"]')?.classList.contains('year-grid__cell--weekend')).toBe(true);
      const empty = poster.querySelectorAll('.year-grid__cell--empty');
      expect(empty).toHaveLength(7);
      expect(Array.from(empty).every((n) => !n.hasAttribute('data-date'))).toBe(true);
      expect(poster.querySelectorAll('.year-grid__cell--today')).toHaveLength(1);
      expect(poster.querySelector('[data-date="2027-03-04"]')?.classList.contains('year-grid__cell--today')).toBe(true);
    });

    it('uses portrait page size', () => {
      const poster = renderPoster(portrait, '2027-03-04');
      expect(prop(poster, '--page-w')).toBe('594mm');
      expect(prop(poster, '--page-h')).toBe('841mm');
    });

    it('fits cells to the portrait geometry', () => {
      const fit = expectedFit();
      const poster = renderPoster(portrait, '2027-03-04');
      expect(prop(poster, '--cell-w')).toBe(`${fit.widthMm}mm`);
      expect(prop(poster, '--cell-h')).toBe(`${fit.heightMm}mm`);
    });

    it('clamps an oversized override', () => {
      const fit = expectedFit();
      const big = renderPoster(
        { ...portrait, layout: { ...portrait.layout, cell: { widthMm: 500, heightMm: 500 } } },
        '2027-03-04',
      );
      expect(prop(big, '--cell-w')).toBe(`${fit.widthMm}mm`);
      expect(prop(big, '--cell-h')).toBe(`${fit.heightMm}mm`);
    });
  });
});

describe('renderPoster layouts', () => {
  const portrait = { ...doc, poster: { ...doc.poster, orientation: 'portrait' as const } };

  it('uses the week grid for layout.grid weeks', () => {
    const poster = renderPoster({ ...portrait, layout: { ...portrait.layout, grid: 'weeks' } }, '2027-03-04');
    expect(poster.querySelector('.year-grid')).toBeNull();
    expect(poster.querySelector('.week-grid--portrait')).not.toBeNull();
    // A year no longer fits one 53-line grid: it is split into segments side by side.
    const k = chooseSegments({ ...portrait, layout: { ...portrait.layout, grid: 'weeks' } });
    expect(k).toBeGreaterThan(1);
    expect(poster.querySelectorAll('.week-grid__segment')).toHaveLength(k);
    expect(poster.style.getPropertyValue('--grid-cols')).toBe(String(7 * k));
    expect(Number(poster.style.getPropertyValue('--grid-rows'))).toBeLessThan(53);
  });

  it('chooseSegments: a year on A1 portrait is split so cells stay near square', () => {
    const d = { ...portrait, layout: { ...portrait.layout, grid: 'weeks' as const } };
    const cell = fittedCell(d);
    expect(cell.widthMm / cell.heightMm).toBeGreaterThanOrEqual(0.8);
    expect(cell.widthMm / cell.heightMm).toBeLessThanOrEqual(1.8);
  });

  it('chooseSegments: a month is never split, a quarter takes the divisor with the best aspect', () => {
    const month = { ...doc, poster: { ...doc.poster, period: { kind: 'month' as const, index: 5 } } };
    expect(chooseSegments(month)).toBe(1);
    const q = { ...doc, layout: { ...doc.layout, grid: 'weeks' as const }, poster: { ...doc.poster, paper: 'A1' as const, orientation: 'landscape' as const, period: { kind: 'quarter' as const, index: 1 as const } } };
    const score = (k: number): number => {
      const segs = buildWeekSegments(q.year, q.poster.period, k);
      const { columns, rows } = weekGridShape(segs, 'landscape');
      const chrome = chromeMm(paperScale('A1', 'landscape'), headerOf(q).headerMm);
      const cell = fitCells({ page: pageSize('A1', 'landscape'), marginMm: q.poster.marginMm, columns, rows, gutterMm: q.layout.gutterMm, ...chrome, labelRowMm: chrome.labelRowMm * k });
      return Math.abs(Math.log(cell.widthMm / cell.heightMm / 1.2));
    };
    const best = [1, 3].reduce((a, b) => (score(b) < score(a) - 1e-9 ? b : a));
    expect(chooseSegments(q)).toBe(best);
  });

  it('always uses the week grid for a month period', () => {
    const may = { ...doc, poster: { ...doc.poster, period: { kind: 'month' as const, index: 5 } } };
    const poster = renderPoster(may, '2027-03-04');
    expect(poster.querySelector('.week-grid--portrait')).not.toBeNull();
    expect(poster.querySelectorAll('[data-date]')).toHaveLength(31);
    expect(poster.style.getPropertyValue('--grid-cols')).toBe('7');
    expect(poster.style.getPropertyValue('--grid-rows')).toBe('6');
    expect(poster.querySelector('.poster__period')?.textContent).toBe('05May');
    expect(parseFloat(poster.style.getPropertyValue('--cell-w'))).toBeGreaterThan(80);
    expect(renderPoster(doc, '2027-03-04').querySelector('.poster__period')).toBeNull();
  });

  describe('month sheet header', () => {
    const march = { ...doc, poster: { ...doc.poster, period: { kind: 'month' as const, index: 3 } } };

    it('shows a numeral and the month name in the header', () => {
      const header = renderPoster(march, '2027-03-04').querySelector('.poster__header');
      expect(header?.querySelector('.poster__period .poster__period-number')?.textContent).toBe('03');
      expect(header?.querySelector('.poster__period .poster__period-name')?.textContent).toBe('March');
    });

    it('drops the month rail label and the rail column', () => {
      const poster = renderPoster(march, '2027-03-04');
      expect(poster.querySelectorAll('.week-grid__rail-label')).toHaveLength(0);
      expect(poster.querySelectorAll('.week-grid__rail')).toHaveLength(0);
      expect(poster.style.getPropertyValue('--label-col-w')).toBe('0mm');
      expect(poster.querySelector('.week-grid--month')).not.toBeNull();
    });

    it('fits the cells to the full width, with no rail column', () => {
      const bare = { ...march, layout: { ...march.layout, blocks: { ...march.layout.blocks, items: [] } } };
      const cell = fittedCell(bare);
      const { widthMm } = pageSize(march.poster.paper, march.poster.orientation);
      expect(cell.widthMm * 7 + 6 * march.layout.gutterMm).toBeLessThanOrEqual(widthMm - 2 * march.poster.marginMm);
      expect(cell.widthMm * 7 + 6 * march.layout.gutterMm).toBeGreaterThan(widthMm - 2 * march.poster.marginMm - 1);
      const quarter = { ...march, layout: { ...march.layout, grid: 'weeks' as const }, poster: { ...march.poster, period: { kind: 'quarter' as const, index: 1 as const } } };
      expect(renderPoster(quarter, '2027-03-04').querySelectorAll('.week-grid__rail').length).toBeGreaterThan(0);
    });

    it('keeps a 30-character title beside the numeral on A4 portrait', () => {
      const long = { ...march, title: 'A'.repeat(30), poster: { ...march.poster, paper: 'A4' as const, orientation: 'portrait' as const } };
      const { titleMm } = headerOf(long);
      const scale = paperScale('A4', 'portrait');
      const numeralMm = 2 * titleMm * 0.6;
      const nameMm = 'March'.length * titleMm * 0.5 * 0.72;
      const textMm = pageSize('A4', 'portrait').widthMm - 2 * long.poster.marginMm - numeralMm - nameMm - 6 * scale;
      expect(30 * titleMm * 0.72).toBeLessThanOrEqual(2 * textMm);
    });
  });

  describe('colour per month', () => {
    const coloured = { ...doc, theme: { ...doc.theme, preset: 'paper' as const, monthColors: true, title: { style: 'swiss' as const, align: 'left' as const } } };
    const march = { ...coloured, poster: { ...coloured.poster, period: { kind: 'month' as const, index: 3 } } };

    it('a month sheet takes its month colour as the whole sheet ground', () => {
      const poster = renderPoster(march, '2027-03-04');
      expect(poster.classList.contains('month-ground--sheet')).toBe(true);
      expect(poster.style.getPropertyValue('--ground')).toBe('var(--month-3)');
    });

    it('its cells and labels do not repeat the ground', () => {
      const poster = renderPoster(march, '2027-03-04');
      expect(poster.querySelectorAll('[data-date]')).toHaveLength(31);
      expect(poster.querySelectorAll('.month-ground')).toHaveLength(0);
    });

    it('a year poster is unchanged: no sheet ground, every day cell on its month colour', () => {
      const poster = renderPoster(coloured, '2027-03-04');
      expect(poster.classList.contains('month-ground--sheet')).toBe(false);
      expect(poster.style.getPropertyValue('--ground')).toBe('');
      const cells = [...poster.querySelectorAll<HTMLElement>('[data-date]')];
      expect(cells.length).toBe(365);
      expect(cells.every((c) => c.classList.contains('month-ground'))).toBe(true);
    });

    it('a quarter bands each month label in its colour', () => {
      for (const grid of ['months', 'weeks'] as const) {
        const q1 = { ...coloured, layout: { ...coloured.layout, grid }, poster: { ...coloured.poster, period: { kind: 'quarter' as const, index: 1 as const } } };
        const poster = renderPoster(q1, '2027-03-04');
        const labels = [...poster.querySelectorAll<HTMLElement>('.year-grid__label--row, .year-grid__label--column, .week-grid__rail')].filter((l) => l.textContent !== '' || l.classList.contains('week-grid__rail'));
        const months = new Set(labels.filter((l) => l.classList.contains('month-ground')).map((l) => l.style.getPropertyValue('--ground')));
        expect(months, grid).toEqual(new Set(['var(--month-1)', 'var(--month-2)', 'var(--month-3)']));
      }
    });

    it('the sheet paper (PNG and display ground) is the month colour on a month sheet, the theme paper otherwise', () => {
      expect(sheetPaper(march)).toBe(PRESETS.paper.months[2]);
      expect(sheetPaper(march)).toBe(themeVars(march.theme)['--month-3']);
      expect(sheetPaper(coloured)).toBe(PRESETS.paper.vars['--color-paper']);
      expect(sheetPaper({ ...march, theme: { ...march.theme, monthColors: false, title: { style: 'swiss' as const, align: 'left' as const } } })).toBe(PRESETS.paper.vars['--color-paper']);
    });
  });

  it('labels every non-year period', () => {
    const q2 = { ...doc, poster: { ...doc.poster, period: { kind: 'quarter' as const, index: 2 as const } } };
    expect(renderPoster(q2, '2027-03-04').querySelector('.poster__period')?.textContent).toBe('Q2 (Apr – Jun)');
  });

  it('month rows show only the period months', () => {
    const q1 = { ...doc, poster: { ...doc.poster, period: { kind: 'quarter' as const, index: 1 as const } } };
    expect(renderPoster(q1, '2027-03-04').querySelectorAll('.year-grid__cell')).toHaveLength(3 * 31);
  });
});

describe('renderPoster paper scale', () => {
  const on = (paper: 'A4' | 'A3' | 'A2' | 'A1', orientation: 'landscape' | 'portrait' = 'landscape') =>
    renderPoster({ ...doc, poster: { ...doc.poster, paper, orientation } }, '2027-03-04');
  const mm = (poster: HTMLElement, name: string) => parseFloat(poster.style.getPropertyValue(name));

  it('sets --paper-scale from the short side (A1 = 1)', () => {
    expect(mm(on('A1'), '--paper-scale')).toBe(1);
    expect(mm(on('A2'), '--paper-scale')).toBeCloseTo(0.707, 2);
    expect(mm(on('A3'), '--paper-scale')).toBeCloseTo(0.5, 2);
    expect(mm(on('A4'), '--paper-scale')).toBeCloseTo(0.354, 2);
    expect(mm(on('A4', 'portrait'), '--paper-scale')).toBeCloseTo(0.354, 2);
  });

  it('derives the header from the title block and floors the chrome on A4', () => {
    const a1 = on('A1');
    // 80 (20 mm x the Swiss boost 4) + 7.2 + 6; the month rail 20 mm x the Swiss month scale 1.25
    expect([mm(a1, '--header-h'), mm(a1, '--label-col-w'), mm(a1, '--label-row-h')]).toEqual([93.2, 25, 8]);
    const a4 = on('A4');
    expect(mm(a4, '--header-h')).toBe(37.9); // 8 x 4 + 2.4 x 1.2 + 3
    expect(mm(a4, '--label-col-w')).toBe(8.8);
    expect(mm(a4, '--label-row-h')).toBe(4);
  });

  it('never sets a title below 8 mm, even for a long title on A4 portrait', () => {
    const long = renderPoster(
      { ...doc, title: 'x'.repeat(120), poster: { ...doc.poster, paper: 'A4', orientation: 'portrait' } },
      '2027-03-04',
    );
    expect(mm(long, '--title-size')).toBeGreaterThanOrEqual(8);
    expect(mm(on('A4'), '--title-size')).toBeGreaterThanOrEqual(8);
  });

  it('gives A4 cells that fit the page', () => {
    const a4 = on('A4');
    expect(mm(a4, '--cell-w') * 31 + mm(a4, '--label-col-w')).toBeLessThanOrEqual(297 - 2 * doc.poster.marginMm);
  });

  it('with bleed, a bleed box covers trim + bleed inside the sheet; marks come after it', () => {
    const doc = createDefaultDocument(2027);
    const bleed = renderPoster({ ...doc, poster: { ...doc.poster, bleed: { enabled: true, mm: 3 }, cropMarks: true } }, '2027-03-04');
    expect(bleed.style.getPropertyValue('--sheet-w')).toBe('857mm');
    expect(bleed.querySelector('.poster__bleed')).not.toBeNull();
    expect(bleed.style.getPropertyValue('--bleed')).toBe('3mm');
    expect(bleed.querySelector('.poster__trim')).not.toBeNull();
    expect(bleed.querySelectorAll('.crop-marks__line')).toHaveLength(8);
    expect(renderPoster(doc, '2027-03-04').querySelector('.poster__bleed')).toBeNull();
  });
});

describe('renderPoster theme', () => {
  it('puts the theme variables inline and the preset on data-theme', () => {
    const wine = { ...doc, theme: { ...doc.theme, preset: 'wine' as const } };
    const poster = renderPoster(wine, '2027-03-04');
    expect(poster.dataset['theme']).toBe('wine');
    expect(poster.style.getPropertyValue('--color-accent')).toBe('#C8553D');
    expect(poster.style.getPropertyValue('--color-scheme')).toBe('dark');
    expect(poster.style.getPropertyValue('--surface-header')).toBe('');
    expect(poster.style.getPropertyValue('--day-scale')).toBe('1');
  });

  it('an override wins over the preset', () => {
    const custom = { ...doc, theme: { ...doc.theme, overrides: { accent: '#123456', dayScale: 1.2 } } };
    const poster = renderPoster(custom, '2027-03-04');
    expect(poster.style.getPropertyValue('--color-accent')).toBe('#123456');
    expect(poster.style.getPropertyValue('--day-scale')).toBe('1.2');
  });

  it('titleScale multiplies the title size', () => {
    const base = parseFloat(renderPoster(doc, '2027-03-04').style.getPropertyValue('--title-size'));
    const big = { ...doc, theme: { ...doc.theme, overrides: { titleScale: 1.5 } } };
    expect(parseFloat(renderPoster(big, '2027-03-04').style.getPropertyValue('--title-size'))).toBeCloseTo(base * 1.5, 1);
  });

  it('Spectrum scales the title by its preset default', () => {
    const base = parseFloat(renderPoster(doc, '2027-03-04').style.getPropertyValue('--title-size'));
    const spectrum = { ...doc, theme: { ...doc.theme, preset: 'spectrum' as const } };
    expect(parseFloat(renderPoster(spectrum, '2027-03-04').style.getPropertyValue('--title-size'))).toBeCloseTo(base * 1.1, 1);
  });
});

describe('renderPoster month colours', () => {
  const on = { ...doc, layout: { ...doc.layout, grid: 'weeks' as const }, theme: { ...doc.theme, monthColors: true, title: { style: 'swiss' as const, align: 'left' as const } } };
  const off = { ...on, theme: { ...on.theme, monthColors: false, title: { style: 'swiss' as const, align: 'left' as const } } };

  it('has no header band: the header carries no background of its own', () => {
    const poster = renderPoster(on, '2027-03-04');
    expect(poster.querySelector('.poster__header')?.getAttribute('style')).toBeNull();
    expect(poster.querySelectorAll('[style*="--surface"]')).toHaveLength(0);
  });

  it('gives each day cell and rail its month as ground, only when on', () => {
    const poster = renderPoster(on, '2027-03-04');
    const cell = poster.querySelector<HTMLElement>('.week-grid__cell[data-date="2027-01-05"]');
    expect(cell?.classList.contains('month-ground')).toBe(true);
    expect(cell?.style.getPropertyValue('--ground')).toBe('var(--month-1)');
    expect(poster.querySelector<HTMLElement>('.week-grid__cell[data-date="2027-03-05"]')?.style.getPropertyValue('--ground')).toBe('var(--month-3)');
    expect(poster.querySelector<HTMLElement>('.week-grid__rail.month-ground')?.style.getPropertyValue('--ground')).toBe('var(--month-1)');
    const plain = renderPoster(off, '2027-03-04');
    expect(plain.querySelectorAll('.month-ground, [style*="--ground"]')).toHaveLength(0);
  });

  it('month rows: the cells and the month label take the month; the day labels stay on paper', () => {
    const rows = { ...doc, theme: { ...doc.theme, monthColors: true, title: { style: 'swiss' as const, align: 'left' as const } } };
    const poster = renderPoster(rows, '2027-03-04');
    expect(poster.querySelector<HTMLElement>('.year-grid__cell[data-date="2027-02-10"]')?.style.getPropertyValue('--ground')).toBe('var(--month-2)');
    const label = [...poster.querySelectorAll<HTMLElement>('.year-grid__label--row')][1];
    expect(label?.classList.contains('month-ground')).toBe(true);
    expect(label?.style.getPropertyValue('--ground')).toBe('var(--month-2)');
    expect(poster.querySelector('.year-grid__label--column')?.classList.contains('month-ground')).toBe(false);
    expect(renderPoster(doc, '2027-03-04').querySelectorAll('.month-ground')).toHaveLength(0);
  });

  it('marks month names so the label scale applies in both grids', () => {
    expect(renderPoster(doc, '2027-03-04').querySelectorAll('.year-grid__label--month')).toHaveLength(12);
    expect(renderPoster(off, '2027-03-04').querySelector('.week-grid__rail-label')).not.toBeNull();
  });
});

describe('title styles and placement', () => {
  const styled = (style: 'swiss' | 'pop' | 'graph' | 'editorial' | 'tiles', align: 'left' | 'center', poster: Partial<typeof doc.poster> = {}) => ({
    ...doc,
    poster: { ...doc.poster, ...poster },
    theme: { ...doc.theme, title: { style, align } },
  });
  const quarter = { period: { kind: 'quarter' as const, index: 1 as const } };
  const march = { period: { kind: 'month' as const, index: 3 } };

  it('marks the poster with the style and the centred placement', () => {
    const poster = renderPoster(styled('pop', 'center'), '2027-03-04');
    expect(poster.dataset['style']).toBe('pop');
    expect(poster.dataset['head']).toBe('none');
    expect(poster.dataset['blockHead']).toBe('accent');
    expect(poster.classList.contains('poster--title-center')).toBe(true);
    expect(poster.style.getPropertyValue('--font-title')).toMatch(/^'Oswald'/);
    expect(poster.style.getPropertyValue('--font-label')).toMatch(/^'Oswald'/);
    expect(poster.style.getPropertyValue('--title-transform')).toBe('uppercase');
    expect(poster.style.getPropertyValue('--frame-base')).toBe('0mm');
    const left = renderPoster(styled('swiss', 'left'), '2027-03-04');
    expect(left.dataset['style']).toBe('swiss');
    expect(left.dataset['head']).toBe('accent');
    expect(left.classList.contains('poster--title-center')).toBe(false);
    expect(left.style.getPropertyValue('--font-title')).toMatch(/Helvetica/);
    expect(left.style.getPropertyValue('--frame-base')).toBe('0mm');
  });

  it('reserves no side width when centred: the title gets the full width', () => {
    const full = pageSize(doc.poster.paper, doc.poster.orientation).widthMm - 2 * doc.poster.marginMm;
    expect(headerOf(styled('swiss', 'center', quarter)).titleWidthMm).toBe(full);
    expect(headerOf(styled('swiss', 'center', march)).titleWidthMm).toBe(full);
    expect(headerOf(styled('swiss', 'left', quarter)).titleWidthMm).toBeLessThan(full);
    expect(headerOf(styled('swiss', 'left', march)).titleWidthMm).toBeLessThan(full);
  });

  it('grows the header by one period line when centred with a label, not for a year', () => {
    const scale = paperScale(doc.poster.paper, doc.poster.orientation);
    const left = headerOf(styled('swiss', 'left', quarter));
    const centred = headerOf(styled('swiss', 'center', quarter));
    expect(centred.titleMm).toBe(left.titleMm);
    expect(centred.headerMm).toBeCloseTo(left.headerMm + Math.max(9, 26 * scale) + 2 * scale, 1);
    const month = headerOf(styled('swiss', 'center', march));
    expect(month.headerMm).toBeCloseTo(headerOf(styled('swiss', 'left', march)).headerMm + month.titleMm + 2 * scale, 1);
    expect(headerOf(styled('swiss', 'center')).headerMm).toBe(headerOf(styled('swiss', 'left')).headerMm);
  });

  it('puts the period label after the headline, inside the header', () => {
    const header = renderPoster(styled('editorial', 'center', quarter), '2027-03-04').querySelector('.poster__header');
    expect([...(header?.children ?? [])].map((n) => n.className)).toEqual(['poster__headline', 'poster__period']);
  });

  it('fits the title with the style width factor', () => {
    const title = 'A'.repeat(110);
    expect(headerOf({ ...styled('pop', 'left'), title }).titleMm).toBeGreaterThan(headerOf({ ...styled('tiles', 'left'), title }).titleMm);
    const a4 = { ...styled('tiles', 'left', { paper: 'A4', orientation: 'portrait' }), title: 'A'.repeat(30) };
    const { titleMm, titleWidthMm } = headerOf(a4);
    expect(30 * titleMm * 0.75).toBeLessThanOrEqual(2 * titleWidthMm);
  });

  it('counts an all-caps Serif title at the capitals width: 60 capitals on an A1 month sheet take two lines', () => {
    const caps = { ...styled('editorial', 'center', march), title: 'A'.repeat(60) };
    const mixed = { ...caps, title: 'a'.repeat(60) };
    const scale = paperScale(doc.poster.paper, doc.poster.orientation);
    const { titleMm, titleWidthMm, headerMm } = headerOf(caps);
    expect(60 * titleMm * 0.72).toBeGreaterThan(titleWidthMm); // two lines at the capitals width
    expect(headerMm).toBeCloseTo(2 * titleMm + Math.max(2.4, 6 * scale) * 1.2 + titleMm + 2 * scale + Math.max(3, 6 * scale), 1);
    // Mixed case is narrower, so it fits a bigger (boosted) step.
    expect(headerOf(mixed).titleMm).toBeGreaterThan(titleMm);
  });
});
