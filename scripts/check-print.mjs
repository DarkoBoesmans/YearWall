/* global process, console, document, getComputedStyle, setTimeout, fetch, localStorage, structuredClone, window, Event, Image, Buffer */
// Real-browser check: screenshots, persistence, long title, print emulation, 1-page PDFs.
// Usage: npm run check:print   (starts its own Vite dev server; --bypass-lock lets it run next to another one)
// One-time setup: npx playwright install chromium
// Output goes to ./.check-out (override with the OUT env var).
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.OUT ?? '.check-out';
const PORT = 5199;
const URL = `http://localhost:${PORT}/YearWall/`;
const TITLE = '.editor [name=title]';
const MM_PT = 72 / 25.4;
/**
 * In the page: how the sheet draws a public holiday (the first holiday day in `poster`) and its legend swatch. Each style
 * draws its own mark (a band with the name knocked out, or a glyph on the day: dot, sticker, asterisk, corner flag,
 * quarter disc; components/_marks.css and _style-*.css). `colour` is the mark's colour and `shape` a key of its shape,
 * for the cell and for the swatch, so the swatch can be checked to match exactly. `tint` is the contrast of the holiday
 * day's ground against the plain paper (the day stays writable).
 */
const HOLIDAY_LOOK = () => {
  window.__holidayLook = (poster) => {
    const clear = (c) => !c || c === 'transparent' || /,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);
    const text = (cs) => (cs.content && cs.content !== 'none' && cs.content !== 'normal' ? cs.content.replace(/^["']|["']$/g, '') : null);
    const fill = poster.querySelector('.day-fill--holiday');
    const swatch = poster.querySelector('.legend__swatch--holiday');
    if (!fill) return null;
    const label = fill.querySelector('.day-marks__label--holiday');
    const before = getComputedStyle(fill, '::before');
    const band = label ? getComputedStyle(label).backgroundColor : 'transparent';
    const glyph = text(before);
    const cellColour = !clear(band) ? band : glyph === null ? null : !clear(before.backgroundColor) ? before.backgroundColor : before.color;
    const shapeOf = (cs, t) => (t === null || t === '') && cs.clipPath === 'none' && parseFloat(cs.borderBottomLeftRadius) === 0 ? 'square' : `${cs.clipPath}|${cs.borderBottomLeftRadius}|${t ?? ''}`;
    const cellShape = !clear(band) ? 'square' : glyph === null ? null : shapeOf(before, glyph);
    let swatchColour = null;
    let swatchShape = null;
    if (swatch) {
      const cs = getComputedStyle(swatch);
      const after = getComputedStyle(swatch, '::after');
      const t = text(after);
      swatchColour = !clear(cs.backgroundColor) ? cs.backgroundColor : after.color;
      swatchShape = t ? shapeOf(cs, t) : shapeOf(cs, null);
    }
    const stripe = fill.querySelector('.day-fill__stripe--holiday');
    return {
      band: !clear(band),
      glyph,
      colour: cellColour,
      shape: cellShape,
      swatchColour,
      swatchShape,
      hatch: !!stripe && getComputedStyle(stripe).backgroundImage !== 'none',
      ground: stripe ? getComputedStyle(stripe).backgroundColor : null,
    };
  };
};

/** The sheet styles (src/themes/styles.ts TITLE_STYLE_IDS). */
const STYLE_IDS = ['swiss', 'brutal', 'tiles', 'editorial', 'graph', 'pop'];
mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
};

const server = spawn('node_modules/.bin/vite', ['--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: 'ignore' });
const stop = () => server.kill();
process.on('exit', stop);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(1));

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(URL)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Dev server did not start');
}

/** Opens a sidebar tab; every sidebar interaction calls this first (the open tab persists across reloads). */
const openTab = (p, label) => p.getByRole('tab', { name: label, exact: true }).click();

function pdfInfo(path) {
  const text = readFileSync(path).toString('latin1');
  const pages = (text.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
  const box = text.match(/\/MediaBox\s*\[\s*([\d.\s-]+)\]/);
  const [x0, y0, x1, y1] = box[1].trim().split(/\s+/).map(Number);
  return { pages, wMm: (x1 - x0) / MM_PT, hMm: (y1 - y0) / MM_PT };
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch();
  // Every page from browser.newPage() starts with the onboarding tour done, so it never covers what a case checks.
  // The tour cases use their own fresh context (browser.newContext()), which is not seeded.
  const newPage = browser.newPage.bind(browser);
  browser.newPage = async (options) => {
    const p = await newPage(options);
    await p.addInitScript(() => {
      try {
        if (localStorage.getItem('yearwall:ui:tour') === null) localStorage.setItem('yearwall:ui:tour', 'done');
      } catch {
        // about:blank has no storage
      }
    });
    return p;
  };
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.addInitScript(HOLIDAY_LOOK);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  await page.waitForSelector('.poster');

  // a) screenshots
  await openTab(page, 'Poster');
  await page.fill(TITLE, 'Persist me');
  await page.screenshot({ path: `${OUT}/yearwall-landscape.png` });
  await page.check(`[name=orientation][value=portrait]`);
  await page.screenshot({ path: `${OUT}/yearwall-portrait.png` });
  await page.check(`[name=orientation][value=landscape]`);

  // b) persistence
  await page.reload();
  await page.waitForSelector('.poster');
  check('title persists after reload', (await page.inputValue(TITLE)) === 'Persist me');
  check('poster shows persisted title', (await page.textContent('.poster__title')) === 'Persist me');

  // b2) keyboard: skip link first, and Tab reaches the zoom controls (no focus loop)
  await page.reload();
  await page.waitForSelector('.poster');
  await page.keyboard.press('Tab');
  const firstFocus = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80));
  const skipBox = await page.evaluate(() => { const r = document.querySelector('.skip-link').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
  check('skip link is the first focusable element and visible on focus', firstFocus.includes('skip-link') && skipBox.top >= 0 && skipBox.bottom > 0, `${firstFocus} ${JSON.stringify(skipBox)}`);
  let reached = false;
  const seen = [];
  for (let i = 0; i < 60 && !reached; i++) {
    await page.keyboard.press('Tab');
    const d = await page.evaluate(() => ({ zoom: !!document.activeElement?.closest('.zoom-controls'), id: document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName }));
    seen.push(d.id);
    reached = d.zoom;
  }
  check('keyboard: Tab from the skip link reaches a zoom control within 60 presses', reached, seen.slice(-6).join(' > '));

  // c) long titles: no clipping, grid inside the poster, still one page of the right size
  const longTitles = [
    ['landscape', 'lowercase', 'x'.repeat(120), 841, 594],
    ['portrait', 'lowercase', 'x'.repeat(120), 594, 841],
    ['portrait', 'all-caps', 'W'.repeat(120), 594, 841],
    ['landscape', 'all-caps', 'W'.repeat(120), 841, 594],
  ];
  for (const [orientation, kind, title, w, h] of longTitles) {
    const label = `${orientation} 120-char ${kind} title`;
    await openTab(page, 'Poster');
    await page.check(`[name=orientation][value=${orientation}]`);
    await page.fill(TITLE, title);
    // text-box-trim shrinks the title box, so scrollHeight is no clip test any more: count the laid-out lines instead.
    const t = await page.$eval('.poster__title', (e) => {
      const range = document.createRange();
      range.selectNodeContents(e);
      return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
    });
    check(`${label} not clipped`, t <= 2, `${t} line(s)`);
    await page.emulateMedia({ media: 'print' });
    const inside = await page.evaluate(() => {
      const p = document.querySelector('.poster').getBoundingClientRect();
      const g = document.querySelector('.year-grid').getBoundingClientRect();
      return { ok: g.bottom <= p.bottom + 1 && g.right <= p.right + 1, g: [g.right, g.bottom], p: [p.right, p.bottom] };
    });
    check(`${label}: grid within poster in print`, inside.ok, `grid ${inside.g.map(Math.round)} poster ${inside.p.map(Math.round)}`);
    await page.emulateMedia({ media: null });
    // No click on "Print poster": the @page rule must already be right (Ctrl+P path).
    writeFileSync(`${OUT}/yearwall-longtitle-${orientation}-${kind}.pdf`, await page.pdf({ preferCSSPageSize: true }));
    const lt = pdfInfo(`${OUT}/yearwall-longtitle-${orientation}-${kind}.pdf`);
    check(
      `${label}: PDF is 1 page, ${w} x ${h} mm`,
      lt.pages === 1 && Math.abs(lt.wMm - w) <= 1 && Math.abs(lt.hMm - h) <= 1,
      `${lt.pages} page(s), ${lt.wMm.toFixed(1)} x ${lt.hMm.toFixed(1)} mm`,
    );
  }
  await openTab(page, 'Poster');
  await page.check(`[name=orientation][value=landscape]`);
  await page.fill(TITLE, 'Persist me');

  // d) print emulation
  await page.emulateMedia({ media: 'print' });
  const vis = await page.evaluate(() => {
    const shown = (sel) => [...document.querySelectorAll(sel)].some((e) => getComputedStyle(e).display !== 'none');
    const look = (e) => {
      const c = getComputedStyle(e);
      return [c.backgroundColor, c.border, c.outline, c.boxShadow].join(' | ');
    };
    const today = document.querySelector('.year-grid__cell--today');
    const kind = today?.classList.contains('year-grid__cell--weekend') ? '.year-grid__cell--weekend' : ':not(.year-grid__cell--weekend)';
    const normal = document.querySelector(`.year-grid__cell${kind}:not(.year-grid__cell--today):not(.year-grid__cell--empty)`);
    return {
      editorShown: shown('.editor'),
      posterShown: shown('.poster'),
      hasToday: Boolean(today),
      todayLook: today ? look(today) : null,
      normalLook: look(normal),
      transform: getComputedStyle(document.querySelector('.poster')).transform,
    };
  });
  check('print: editor hidden, poster visible', !vis.editorShown && vis.posterShown);
  check('print: no transform on poster', vis.transform === 'none', vis.transform);
  check('print: today cell exists', vis.hasToday);
  check('print: today cell looks like a normal cell', vis.hasToday && vis.todayLook === vis.normalLook, `today ${vis.todayLook}, normal ${vis.normalLook}`);
  await page.emulateMedia({ media: null });

  // e) PDFs straight after an orientation change, without clicking Print (window.print is a no-op headless)
  for (const [orientation, w, h] of [['landscape', 841, 594], ['portrait', 594, 841]]) {
    await openTab(page, 'Poster');
    await page.check(`[name=orientation][value=${orientation}]`);
    const path = `${OUT}/yearwall-${orientation}.pdf`;
    writeFileSync(path, await page.pdf({ preferCSSPageSize: true }));
    const info = pdfInfo(path);
    check(`${orientation} PDF has exactly 1 page`, info.pages === 1, `${info.pages} page(s)`);
    check(
      `${orientation} PDF is ${w} x ${h} mm`,
      Math.abs(info.wMm - w) <= 1 && Math.abs(info.hMm - h) <= 1,
      `${info.wMm.toFixed(1)} x ${info.hMm.toFixed(1)} mm`,
    );
  }

  // f) marks with data, and a v1 document (Review Focus 1 and 4)
  const year = new Date().getFullYear();
  const key = `yearwall:doc:${year}`;
  const iso = (m, d) => `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const ev = (id, kind, title, categoryId, rest) => ({ id, kind, title, categoryId, ...rest });
  const v2 = {
    version: 2,
    year,
    title: 'Data poster',
    subtitle: 'With marks',
    poster: { paper: 'A1', orientation: 'landscape', marginMm: 15 },
    layout: { cell: {}, gutterMm: 0 },
    theme: { preset: 'soft' },
    categories: [
      { id: 'birthday', name: 'Birthday', color: '#C8553D' },
      { id: 'vacation', name: 'Vacation', color: '#3A7CA5' },
      { id: 'event', name: 'Event', color: '#6A994E' },
    ],
    events: [
      ev('b1', 'yearly', 'Anna', 'birthday', { month: 3, day: 14 }),
      ev('b2', 'yearly', 'Bram', 'birthday', { month: 9, day: 10 }),
      ev('b3', 'yearly', 'Cato', 'birthday', { month: 9, day: 10 }),
      ev('v1', 'range', 'Trip', 'vacation', { start: iso(9, 8), end: iso(10, 2) }),
      ev('e1', 'day', 'Concert', 'event', { date: iso(5, 20) }),
      ev('e2', 'day', 'Dinner', 'event', { date: iso(9, 10) }),
    ],
    sources: { publicHolidays: true, schoolHolidays: { enabled: true, community: 'BE-NL' } },
    updatedAt: new Date().toISOString(),
  };
  const seed = async (doc) => {
    await page.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify(d)), [key, doc]);
    await page.reload();
    await page.waitForSelector('.poster');
  };
  const cell = (date) => `.year-grid__cell[data-date="${date}"]`;
  const count = (sel) => page.locator(sel).count();

  await seed(v2);
  check('v2 doc: title loads', (await page.textContent('.poster__title')) === 'Data poster');
  check('birthday fill on 14 Mar', (await count(`${cell(iso(3, 14))} .day-fill__stripe`)) === 1);
  check('event fill on 20 May', (await count(`${cell(iso(5, 20))} .day-fill__stripe`)) === 1);
  check('vacation fill on 8 Sep and 2 Oct (crosses month boundary)',
    (await count(`${cell(iso(9, 8))} .day-fill__stripe`)) >= 1 && (await count(`${cell(iso(10, 2))} .day-fill__stripe`)) >= 1);
  check('Belgian National Day fill on 21 Jul', (await page.locator(`${cell(iso(7, 21))} .day-fill`).getAttribute('aria-label')).includes('Belgian National Day')
    && (await count(`${cell(iso(7, 21))} .day-fill__stripe`)) >= 1);
  check('school-holiday wash present for BE-NL (15 Jul)', (await count(`${cell(iso(7, 15))} .day-fill__wash`)) >= 1);
  const busy = cell(iso(9, 10));
  check('4-mark day shows +N overflow', (await count(`${busy} .day-fill__more`)) === 1 && (await count(`${busy} .day-fill__stripe`)) === 2, await page.locator(`${busy} .day-fill`).getAttribute('aria-label'));
  const geometry = (sel) => page.evaluate((cellSel) => {
    const c = document.querySelector(cellSel).getBoundingClientRect();
    const f = document.querySelector(`${cellSel} .day-fill`).getBoundingClientRect();
    const stripes = [...document.querySelectorAll(`${cellSel} .day-fill__stripe`)].map((e) => e.getBoundingClientRect());
    const label = document.querySelector(`${cellSel} .day-marks__label`);
    const l = label.getBoundingClientRect();
    return {
      fillMatchesCell: Math.abs(f.top - c.top) <= 1 && Math.abs(f.bottom - c.bottom) <= 1 && Math.abs(f.left - c.left) <= 1 && Math.abs(f.right - c.right) <= 1,
      stripesInside: stripes.length > 0 && stripes.every((r) => r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5 && r.left >= c.left - 0.5 && r.right <= c.right + 0.5),
      stripesStack: stripes.every((r, i) => i === 0 || Math.abs(r.top - (stripes[i - 1]?.bottom ?? 0)) <= 0.5),
      labelShown: getComputedStyle(label).display !== 'none',
      labelInBottom30: l.top >= c.top + c.height * 0.7 - 1 && l.bottom <= c.bottom + 0.5,
    };
  }, sel);
  const busyBox = await geometry(busy);
  check('4-mark day: stripes lie inside the cell and the label stays in the bottom 30%', busyBox.fillMatchesCell && busyBox.stripesInside && busyBox.stripesStack && busyBox.labelInBottom30, JSON.stringify(busyBox));
  const soloBox = await geometry(cell(iso(5, 20)));
  check('A1 year: one stripe covers the full day cell', soloBox.fillMatchesCell && soloBox.stripesInside, JSON.stringify(soloBox));
  await page.screenshot({ path: `${OUT}/yearwall-data.png` });

  await page.emulateMedia({ media: 'print' });
  check('print: marks still visible',
    await page.evaluate(() => [...document.querySelectorAll('.day-fill__stripe')].some((e) => {
      const r = e.getBoundingClientRect();
      return getComputedStyle(e).display !== 'none' && r.width > 0 && r.height > 0;
    })));
  await page.emulateMedia({ media: null });
  for (const [orientation, w, h] of [['landscape', 841, 594], ['portrait', 594, 841]]) {
    await openTab(page, 'Poster');
    await page.check(`[name=orientation][value=${orientation}]`);
    const path = `${OUT}/yearwall-data-${orientation}.pdf`;
    writeFileSync(path, await page.pdf({ preferCSSPageSize: true }));
    const info = pdfInfo(path);
    check(`data ${orientation} PDF is 1 page, ${w} x ${h} mm`, info.pages === 1 && Math.abs(info.wMm - w) <= 1 && Math.abs(info.hMm - h) <= 1,
      `${info.pages} page(s), ${info.wMm.toFixed(1)} x ${info.hMm.toFixed(1)} mm`);
  }

  // v1 document: no categories/events/sources, version 1
  await seed({
    version: 1,
    year,
    title: 'Old poster',
    subtitle: 'Phase one',
    poster: { paper: 'A2', orientation: 'portrait', marginMm: 12 },
    layout: { cell: {}, gutterMm: 0 },
    theme: { preset: 'soft' },
    updatedAt: new Date().toISOString(),
  });
  check('v1 doc: title intact', (await page.textContent('.poster__title')) === 'Old poster' && (await page.inputValue(TITLE)) === 'Old poster');
  check('v1 doc: subtitle and orientation intact', (await page.isChecked('[name=orientation][value=portrait]'))
    && (await page.textContent('.poster__subtitle')) === 'Phase one');
  check('v1 doc: default sources give Belgian National Day', (await count(`${cell(iso(7, 21))} .day-fill__stripe`)) >= 1);

  // g) layout and zoom (phase 2b)
  await seed(v2);
  const setZoomSetting = async (value) => {
    await page.waitForTimeout(300); // let a pending debounced zoom write settle (pagehide would flush it over `value`)
    await page.evaluate((v) => localStorage.setItem('yearwall:ui:zoom', v), value);
    await page.reload();
    await page.waitForSelector('.poster');
  };
  const readout = () => page.textContent('.zoom-controls__readout');
  const percent = async () => Number.parseInt((await readout()) ?? '', 10);
  const btn = (label) => page.locator(`.zoom-controls [aria-label="${label}"], .zoom-controls [title="${label}"]`);

  await page.setViewportSize({ width: 1400, height: 900 });
  const editorW = await page.$eval('.editor', (e) => e.getBoundingClientRect().width);
  check('editor is about 38.2% of a 1400 px viewport', Math.abs(editorW / 1400 - 0.382) <= 0.02, `${editorW.toFixed(1)} px = ${(editorW / 1400).toFixed(3)}`);
  await page.screenshot({ path: `${OUT}/yearwall-layout-1400.png` });

  // tabs: each tab shows only its own panel, with its first control visible; the tablist stays on top while the editor scrolls
  for (const [label, first] of [['Poster', '[name=year]'], ['Content', '[name=type]'], ['Style', '[name=style]'], ['Export', '[name=bleed]']]) {
    await openTab(page, label);
    const panels = page.locator('[role=tabpanel]:not([hidden])');
    const control = panels.locator('input, select, textarea, button, summary').first();
    const shown = { panels: await panels.count(), visible: await control.isVisible(), first: await control.evaluate((e, sel) => e.matches(sel), first) };
    check(`tab ${label}: only its panel shows and its first control (${first}) is visible`, shown.panels === 1 && shown.visible && shown.first, JSON.stringify(shown));
  }
  await openTab(page, 'Content');
  await page.$eval('.editor', (e) => e.scrollTo(0, e.scrollHeight));
  const stuck = await page.evaluate(() => {
    const editor = document.querySelector('.editor');
    return { scrolled: editor.scrollTop, gap: document.querySelector('.tabs__header').getBoundingClientRect().top - editor.getBoundingClientRect().top };
  });
  check('tabs: the tab header (tablist and status) sticks to the top of the scrolled editor', stuck.scrolled > 0 && Math.abs(stuck.gap) <= 1, JSON.stringify(stuck));
  await page.$eval('.editor', (e) => e.scrollTo(0, 0));
  await openTab(page, 'Poster');

  await setZoomSetting('fit');
  check('default zoom is Fit (aria-pressed)', (await btn('Fit to screen').getAttribute('aria-pressed')) === 'true');
  await openTab(page, 'Poster');
  await page.check('[name=orientation][value=portrait]');
  const gaps = await page.evaluate(() => {
    const st = document.querySelector('.sheet-stage');
    const pos = document.querySelector('.poster').getBoundingClientRect();
    const sb = st.getBoundingClientRect();
    return { left: pos.left - sb.left, right: sb.left + st.clientWidth - pos.right };
  });
  check('portrait poster is centred in the stage (gaps within 2 px)', Math.abs(gaps.left - gaps.right) <= 2, `${gaps.left.toFixed(1)} / ${gaps.right.toFixed(1)}`);
  await btn('Actual size').click();
  await openTab(page, 'Poster');
  await page.check('[name=orientation][value=landscape]');
  check('changing orientation at 100% returns to Fit', (await btn('Fit to screen').getAttribute('aria-pressed')) === 'true');
  const fitPercent = await percent();
  await btn('Zoom in').click();
  const afterIn = await percent();
  check('Zoom in raises the readout', afterIn > fitPercent, `${fitPercent}% -> ${afterIn}%`);

  await btn('Actual size').click();
  check('Actual size shows 100%', (await readout()) === '100%');
  const size = await page.evaluate(() => {
    const poster = document.querySelector('.poster');
    const cellMm = Number.parseFloat(poster.style.getPropertyValue('--cell-h'));
    const c = document.querySelector('.year-grid__cell[data-date]');
    return { cellMm, px: c.getBoundingClientRect().height };
  });
  const expectPx = (size.cellMm * 96) / 25.4;
  check('at 100% a cell is its mm height at 96 dpi (+-2%)', Math.abs(size.px - expectPx) <= expectPx * 0.02, `${size.px.toFixed(1)} px, expected ${expectPx.toFixed(1)} px (${size.cellMm} mm)`);

  // ctrl+wheel keeps the point under the pointer
  await setZoomSetting('50');
  const stageBox = await page.$eval('.sheet-stage', (e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  const px = stageBox.x + stageBox.w / 2;
  const py = stageBox.y + stageBox.h / 2;
  const probe = () =>
    page.evaluate(([x, y]) => {
      const c = document.elementFromPoint(x, y)?.closest('.year-grid__cell[data-date]');
      if (!c) return null;
      const r = c.getBoundingClientRect();
      return { date: c.dataset.date, left: r.left, top: r.top, w: r.width, h: r.height };
    }, [px, py]);
  const before = await probe();
  await page.mouse.move(px, py);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  await page.waitForTimeout(100);
  const zoomedTo = await percent();
  const after = before
    ? await page.evaluate((d) => {
        const r = document.querySelector(`.year-grid__cell[data-date="${d}"]`).getBoundingClientRect();
        return { left: r.left, top: r.top, w: r.width, h: r.height };
      }, before.date)
    : null;
  if (before && after) {
    const fx = (px - before.left) / before.w;
    const fy = (py - before.top) / before.h;
    const dx = Math.abs(after.left + fx * after.w - px);
    const dy = Math.abs(after.top + fy * after.h - py);
    check('ctrl+wheel keeps the cell under the pointer (+-8 px)', dx <= 8 && dy <= 8, `off by ${dx.toFixed(1)}, ${dy.toFixed(1)} px`);
  } else check('ctrl+wheel keeps the cell under the pointer (+-8 px)', false, 'no cell under the pointer');
  check('ctrl+wheel zooms in', zoomedTo > 50, `50% -> ${zoomedTo}%`);

  // keyboard: typing 0 in a field must not change zoom
  await setZoomSetting('100');
  await openTab(page, 'Poster');
  await page.click(TITLE);
  await page.keyboard.press('End');
  await page.keyboard.type('0');
  check('typing 0 in the title does not change zoom', (await readout()) === '100%' && (await page.inputValue(TITLE)).endsWith('0'), await readout());
  await page.fill(TITLE, 'Data poster');

  // click vs drag on a day (zoomed beyond fit, so the stage is pannable)
  await setZoomSetting('100');
  const target = await page.evaluate(() => {
    const stage = document.querySelector('.sheet-stage').getBoundingClientRect();
    const cells = [...document.querySelectorAll('.year-grid__cell[data-date]')];
    const c = cells.find((e) => {
      const r = e.getBoundingClientRect();
      return r.left > stage.left + 40 && r.right < stage.right - 120 && r.top > stage.top + 40 && r.bottom < stage.bottom - 80;
    });
    const r = c.getBoundingClientRect();
    return { date: c.dataset.date, x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  const scrollOf = () => page.$eval('.sheet-stage', (e) => ({ left: e.scrollLeft, top: e.scrollTop }));
  const scrollBefore = await scrollOf();
  await page.mouse.move(target.x, target.y);
  await page.mouse.down();
  await page.mouse.move(target.x - 30, target.y - 25, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(50);
  const scrollAfter = await scrollOf();
  const panX = scrollAfter.left - scrollBefore.left;
  const panY = scrollAfter.top - scrollBefore.top;
  check('a drag pans the stage by about the drag distance (30, 25 px +-4)', Math.abs(panX - 30) <= 4 && Math.abs(panY - 25) <= 4, `scrolled ${panX}, ${panY} px`);
  const dialog = page.locator('.day-popover[role=dialog]');
  check('a drag does not open the day popover', (await dialog.count()) === 0);
  await page.mouse.click(target.x - 30, target.y - 25);
  const clicked = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.year-grid__cell[data-date]')?.dataset.date, [target.x - 30, target.y - 25]);
  const popShown = await dialog.isVisible();
  const box = popShown ? await dialog.boundingBox() : null;
  const stageView = await page.$eval('.sheet-stage', (e) => {
    const r = e.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.left + e.clientWidth, bottom: r.top + e.clientHeight };
  });
  check('a click on a day opens its popover, inside the visible stage', clicked !== undefined && popShown && box !== null &&
    box.x >= stageView.left && box.y >= stageView.top && box.x + box.width <= stageView.right + 1 && box.y + box.height <= stageView.bottom + 1,
    `${clicked} ${await dialog.getAttribute('aria-label')} ${JSON.stringify(box)}`);
  await page.keyboard.type('Dentist');
  await page.keyboard.press('Enter');
  const marked = await page.evaluate((d) => {
    const cell = document.querySelector(`.poster .year-grid__cell[data-date="${d}"]`);
    return `${cell?.textContent ?? ''} ${[...(cell?.querySelectorAll('[aria-label]') ?? [])].map((e) => e.getAttribute('aria-label')).join(' ')}`;
  }, clicked);
  check('typing "Dentist" + Enter in the popover marks the day on the poster and keeps it open', marked.includes('Dentist') && (await dialog.isVisible()) && (await dialog.textContent()).includes('Dentist'), marked);
  await page.mouse.move(target.x - 30, target.y - 25); // hover the open day: the "+" shows on screen
  const hoverMark = await page.evaluate((d) => getComputedStyle(document.querySelector(`.poster .year-grid__cell[data-date="${d}"]`), '::after').content, clicked);
  await page.emulateMedia({ media: 'print' });
  const printed = await page.evaluate((d) => ({
    popover: [...document.querySelectorAll('.day-popover')].some((e) => getComputedStyle(e).display !== 'none'),
    plus: getComputedStyle(document.querySelector(`.poster .year-grid__cell[data-date="${d}"]`), '::after').content,
  }), clicked);
  await page.emulateMedia({ media: null });
  check('on screen the hovered day shows a "+"; a print snapshot has no popover and no "+"', hoverMark === '"+"' && !printed.popover && (printed.plus === 'none' || printed.plus === 'normal'), `${hoverMark} / ${JSON.stringify(printed)}`);
  await dialog.getByRole('button', { name: 'Remove Dentist' }).click();
  // A birthday through the popover: first name and a birth date 34 years back show "Anna (34)" on the poster.
  await page.locator('#choice-dayType-birthday').check({ force: true });
  await dialog.locator('[name=dayFirst]').fill('Anna');
  await dialog.locator('[name=dayBirthDate]').fill(`${Number(clicked.slice(0, 4)) - 34}${clicked.slice(4)}`);
  await dialog.locator('[name=dayFirst]').press('Enter');
  const bday = await page.evaluate((d) => document.querySelector(`.poster .year-grid__cell[data-date="${d}"]`)?.textContent ?? '', clicked);
  check('a birthday added in the popover shows the age it turns, "(34)", on the poster cell', bday.includes('Anna (34)') && (await dialog.textContent()).includes('turns 34'), bday);
  await dialog.getByRole('button', { name: 'Remove Anna' }).click();
  await page.keyboard.press('Escape');
  check('Escape closes the day popover', (await dialog.count()) === 0);

  // print after zooming to 200%, both orientations
  await setZoomSetting('200');
  check('zoom 200% reads 200%', (await readout()) === '200%');
  await page.$eval('.sheet-stage', (e) => e.scrollTo(e.scrollWidth, e.scrollHeight));
  await page.emulateMedia({ media: 'print' });
  const printState = await page.evaluate(() => ({
    posterAt: (({ left, top }) => ({ left, top }))(document.querySelector('.poster').getBoundingClientRect()),
    toolbarShown: getComputedStyle(document.querySelector('.zoom-controls')).display !== 'none',
    transform: getComputedStyle(document.querySelector('.poster')).transform,
  }));
  check('print after zoom 200%: toolbar hidden', !printState.toolbarShown);
  check('print after zoom 200%: poster has no transform', printState.transform === 'none', printState.transform);
  check('print after zoom 200% and scrolled bottom-right: poster starts at ~0,0', Math.abs(printState.posterAt.left) <= 1 && Math.abs(printState.posterAt.top) <= 1, `${printState.posterAt.left}, ${printState.posterAt.top}`);
  await page.emulateMedia({ media: null });
  for (const [orientation, w, h] of [['landscape', 841, 594], ['portrait', 594, 841]]) {
    await openTab(page, 'Poster');
    await page.check(`[name=orientation][value=${orientation}]`);
    const path = `${OUT}/yearwall-zoomed-${orientation}.pdf`;
    writeFileSync(path, await page.pdf({ preferCSSPageSize: true }));
    const info = pdfInfo(path);
    check(`zoomed 200% ${orientation} PDF is 1 page, ${w} x ${h} mm`, info.pages === 1 && Math.abs(info.wMm - w) <= 1 && Math.abs(info.hMm - h) <= 1,
      `${info.pages} page(s), ${info.wMm.toFixed(1)} x ${info.hMm.toFixed(1)} mm`);
  }
  await openTab(page, 'Poster');
  await page.check(`[name=orientation][value=landscape]`);

  // zoom survives a reload
  await btn('Actual size').click();
  await page.waitForTimeout(400); // the zoom write is debounced (200 ms)
  await page.reload();
  await page.waitForSelector('.poster');
  check('zoom setting survives a reload', (await readout()) === '100%' && (await page.evaluate(() => localStorage.getItem('yearwall:ui:zoom'))) === '100', await readout());

  // narrow viewport: no horizontal page overflow
  await page.setViewportSize({ width: 800, height: 900 });
  for (const z of ['fit', '200']) {
    await setZoomSetting(z);
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: document.documentElement.clientWidth }));
    check(`800 px wide, zoom ${z}: no horizontal page overflow`, o.sw <= o.iw, `scrollWidth ${o.sw}, clientWidth ${o.iw}`);
  }
  await page.setViewportSize({ width: 1400, height: 900 });
  await setZoomSetting('fit');

  // phone 390 x 844: the stage is a sticky preview on top, the editor scrolls below it, nothing overflows sideways
  {
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    phone.on('pageerror', (e) => errors.push(e.message));
    await phone.goto(URL);
    await phone.waitForSelector('.poster');
    await phone.evaluate(() => localStorage.setItem('yearwall:ui:zoom', 'fit'));
    await phone.reload();
    await phone.waitForSelector('.poster');
    await phone.screenshot({ path: `${OUT}/p5c-phone-390.png` });
    const top = await phone.evaluate(() => ({
      poster: document.querySelector('.poster').getBoundingClientRect().top,
      stageTop: document.querySelector('.sheet-stage').getBoundingClientRect().top,
      editorTop: document.querySelector('.editor').getBoundingClientRect().top,
      sw: document.documentElement.scrollWidth,
      iw: document.documentElement.clientWidth,
    }));
    check('phone 390: the poster top is above half the viewport height', top.poster < 844 / 2 && top.stageTop === 0, JSON.stringify(top));
    check('phone 390: the stage comes before the editor', top.stageTop < top.editorTop, JSON.stringify(top));
    check('phone 390: no horizontal page overflow', top.sw <= top.iw, `scrollWidth ${top.sw}, clientWidth ${top.iw}`);
    // The day popover is a bottom sheet on a phone: full width, at the bottom, at most 70vh, scrolling inside.
    await phone.locator('.poster .year-grid__cell[data-date]').nth(40).click();
    const sheet = phone.locator('.day-popover[role=dialog]');
    await phone.locator('#choice-dayType-birthday').check({ force: true });
    const sheetBox = await sheet.boundingBox();
    const sheetCss = await sheet.evaluate((e) => ({ position: getComputedStyle(e).position, overflow: getComputedStyle(e).overflowY, focused: e.contains(document.activeElement) }));
    check('phone 390: the day popover is a bottom sheet (fixed, full width, bottom, <= 70vh, scrolls inside, keeps focus)',
      sheetBox !== null && sheetCss.position === 'fixed' && sheetCss.overflow === 'auto' && sheetCss.focused && Math.abs(sheetBox.x) <= 1 && Math.abs(sheetBox.width - 390) <= 1 &&
      Math.abs(sheetBox.y + sheetBox.height - 844) <= 1 && sheetBox.height <= 844 * 0.7 + 1, `${JSON.stringify(sheetBox)} ${JSON.stringify(sheetCss)}`);
    await phone.screenshot({ path: `${OUT}/p5c-phone-390-day-sheet.png` });
    await phone.keyboard.press('Escape');
    check('phone 390: Escape closes the bottom sheet', (await sheet.count()) === 0);
    await openTab(phone, 'Content');
    await phone.evaluate(() => window.scrollTo(0, 1200));
    const stuck = await phone.evaluate(() => ({
      scrolled: window.scrollY,
      stageTop: document.querySelector('.sheet-stage').getBoundingClientRect().top,
      sw: document.documentElement.scrollWidth,
      iw: document.documentElement.clientWidth,
    }));
    check('phone 390: the stage stays on top while the editor scrolls', stuck.scrolled > 0 && Math.abs(stuck.stageTop) <= 1 && stuck.sw <= stuck.iw, JSON.stringify(stuck));
    await phone.screenshot({ path: `${OUT}/p5c-phone-390-scrolled.png` });
    await phone.close();
  }

  // h) phase 3 matrix: periods x papers x orientations x grids, bleed, crop marks
  const PAPER_MM = { A4: [210, 297], A3: [297, 420], A2: [420, 594], A1: [594, 841] };
  const v3 = (over) => {
    const base = structuredClone(v2);
    base.version = 3;
    base.title = 'Matrix';
    base.poster = { paper: 'A1', orientation: 'landscape', marginMm: 15, period: { kind: 'year' }, bleed: { enabled: false, mm: 3 }, cropMarks: false, ...over.poster };
    base.layout = { cell: {}, gutterMm: 0, grid: over.grid ?? 'months' };
    return base;
  };
  const todayIso = (() => {
    const n = new Date();
    return iso(n.getMonth() + 1, n.getDate());
  })();
  const v4 = (over = {}) => {
    const base = v3(over);
    base.version = 5;
    base.layout.blocks = { items: ['plan', 'todo', 'notes', 'legend'], position: 'right', size: 'm', ...over.blocks };
    base.plan = {
      title: 'Year plan',
      goal: { label: 'Big goal', text: 'Run a marathon', show: true },
      adventures: { label: 'Adventures', show: true, slots: 5, items: [{ id: 'a1', title: 'Alps', start: iso(7, 4), end: iso(7, 12) }, { id: 'a2', title: 'Rome', start: iso(10, 9) }] },
      habits: { label: 'Habits', show: true, items: { q1: 'Walk', q2: 'Read', q3: 'Stretch', q4: 'Write' } },
      tracking: true,
      ...over.plan,
    };
    base.habitLog = { q1: [], q2: [], q3: [], q4: [] };
    base.todos = over.todos ?? [{ id: 't1', date: todayIso, text: 'Buy paint', done: false }, { id: 't2', date: todayIso, text: 'Call Anna', done: false }];
    base.notes = over.notes ?? 'Remember the print shop.';
    if (over.theme) base.theme = over.theme;
    return base;
  };
  const sheetMm = (paper, orientation, bleedMm = 0, crop = false) => {
    const [pw, ph] = PAPER_MM[paper];
    const [w, h] = orientation === 'landscape' ? [ph, pw] : [pw, ph];
    const gap = Math.max(2, bleedMm);
    const off = crop ? Math.max(bleedMm, gap + 5) : bleedMm;
    return [w + 2 * off, h + 2 * off];
  };
  const fitsTrim = () =>
    page.evaluate(() => {
      // A split period shows every sheet: measure the current one (the one that prints).
      const sheet = document.querySelector('.sheet-set__item--current .poster') ?? document.querySelector('.poster');
      const trim = sheet.querySelector('.poster__trim');
      const t = trim.getBoundingClientRect();
      const g = sheet.querySelector('.year-grid, .week-grid').getBoundingClientRect();
      const inside = g.left >= t.left - 1 && g.top >= t.top - 1 && g.right <= t.right + 1 && g.bottom <= t.bottom + 1;
      const cellsInside = [...sheet.querySelectorAll('.week-grid__cell, .year-grid__cell')].every((c) => {
        const r = c.getBoundingClientRect();
        return r.left >= g.left - 1 && r.top >= g.top - 1 && r.right <= g.right + 1 && r.bottom <= g.bottom + 1;
      });
      const noOverflow = trim.scrollWidth <= trim.clientWidth + 1 && trim.scrollHeight <= trim.clientHeight + 1;
      return { inside, cellsInside, noOverflow, g: [g.left, g.top, g.right, g.bottom].map(Math.round), t: [t.left, t.top, t.right, t.bottom].map(Math.round) };
    });
  const matrixCase = async (label, doc, expected, tag) => {
    await seed(doc);
    const fit = await fitsTrim();
    check(`${label}: grid inside trim, no overflow`, fit.inside && fit.noOverflow, `grid ${fit.g} trim ${fit.t}`);
    check(`${label}: every cell lies inside the grid box`, fit.cellsInside);
    const path = `${OUT}/matrix-${tag}.pdf`;
    writeFileSync(path, await page.pdf({ preferCSSPageSize: true }));
    const info = pdfInfo(path);
    check(`${label}: PDF 1 page, ${expected[0]} x ${expected[1]} mm`,
      info.pages === 1 && Math.abs(info.wMm - expected[0]) <= 0.5 && Math.abs(info.hMm - expected[1]) <= 0.5,
      `${info.pages} page(s), ${info.wMm.toFixed(1)} x ${info.hMm.toFixed(1)} mm`);
  };
  const periods = [
    { kind: 'year' }, { kind: 'half', index: 2 }, { kind: 'third', index: 3 }, { kind: 'quarter', index: 1 }, { kind: 'month', index: 2 },
  ];
  for (const period of periods) {
    for (const paper of ['A4', 'A1']) {
      for (const orientation of ['landscape', 'portrait']) {
        for (const grid of period.kind === 'month' ? ['weeks'] : ['months', 'weeks']) {
          const tag = `${period.kind}${period.index ?? ''}-${paper}-${orientation}-${grid}`;
          await matrixCase(tag, v3({ poster: { paper, orientation, period }, grid }), sheetMm(paper, orientation), tag);
        }
      }
    }
  }
  for (const paper of ['A2', 'A3']) {
    await matrixCase(`${paper} year landscape weeks`, v3({ poster: { paper, orientation: 'landscape' }, grid: 'weeks' }), sheetMm(paper, 'landscape'), `${paper}-year-weeks`);
  }
  await matrixCase('A1 landscape bleed 3', v3({ poster: { bleed: { enabled: true, mm: 3 } } }), sheetMm('A1', 'landscape', 3), 'bleed');
  await matrixCase('A1 landscape bleed 3 + crop marks', v3({ poster: { bleed: { enabled: true, mm: 3 }, cropMarks: true }, grid: 'weeks' }), sheetMm('A1', 'landscape', 3, true), 'crop');
  await page.emulateMedia({ media: 'print' });
  const lines = await page.evaluate(() => [...document.querySelectorAll('.crop-marks__line')].filter((e) => {
    const r = e.getBoundingClientRect();
    return getComputedStyle(e).display !== 'none' && (r.width > 0 || r.height > 0);
  }).length);
  check('crop marks: 8 lines visible in print', lines === 8, `${lines} lines`);
  await page.emulateMedia({ media: null });

  await matrixCase('A3 landscape bleed 3 + crop marks', v3({ poster: { paper: 'A3', orientation: 'landscape', bleed: { enabled: true, mm: 3 }, cropMarks: true } }), sheetMm('A3', 'landscape', 3, true), 'a3-crop');

  // long title + period label: the title block and the label never overlap, nothing leaves the trim
  for (const paper of ['A1', 'A4']) {
    const label = `${paper} 120-char title + quarter label`;
    await seed({ ...v3({ poster: { paper, orientation: 'landscape', period: { kind: 'quarter', index: 1 } } }), title: 'W'.repeat(120), subtitle: 'S'.repeat(120) });
    const m = await page.evaluate(() => {
      const sheet = document.querySelector('.sheet-set__item--current .poster');
      const box = (sel) => {
        const r = sheet.querySelector(sel).getBoundingClientRect();
        return { l: r.left, t: r.top, r: r.right, b: r.bottom };
      };
      const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
      const label = box('.poster__period');
      const trim = box('.poster__trim');
      const header = sheet.querySelector('.poster__header');
      const title = sheet.querySelector('.poster__title');
      const inTrim = (r) => r.l >= trim.l - 1 && r.r <= trim.r + 1 && r.t >= trim.t - 1 && r.b <= trim.b + 1;
      const titleLines = (e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      };
      return {
        titleHit: hit(box('.poster__title'), label),
        subtitleHit: hit(box('.poster__subtitle'), label),
        inside: [label, box('.poster__title'), box('.poster__subtitle')].every(inTrim),
        headerOverflow: header.scrollWidth > header.clientWidth + 1 || header.scrollHeight > header.clientHeight + 1,
        titleClipped: titleLines(title) > 2,
      };
    });
    check(`${label}: title and subtitle clear of the period label`, !m.titleHit && !m.subtitleHit);
    // On A4 a 120-char all-caps title at the 8 mm floor is truncated by the 2-line clamp (ellipsis) by design.
    check(`${label}: nothing overflows the trim or header${paper === 'A1' ? ', title not clipped' : ''}`, m.inside && !m.headerOverflow && (paper !== 'A1' || !m.titleClipped), JSON.stringify(m));
  }

  // compact cells (A4 portrait weeks, cell height set to 7 mm; segments make the fitted cell taller than 8 mm): holiday dot and school-holiday band both stay visible
  const compactDoc = v3({ poster: { paper: 'A4', orientation: 'portrait' }, grid: 'weeks' });
  compactDoc.layout.cell = { heightMm: 7 };
  await seed(compactDoc);
  check('A4 portrait weeks: poster is compact', await page.locator('.poster--compact').count() === 1);
  const weekCell = (date) => `.week-grid__cell[data-date="${date}"]`;
  for (const [m, d] of [[1, 1], [4, 6], [7, 21], [8, 15], [12, 25]]) {
    const r = await page.evaluate((sel) => {
      const c = document.querySelector(sel).getBoundingClientRect();
      const stripes = [...document.querySelectorAll(`${sel} .day-fill__stripe`)].map((e) => e.getBoundingClientRect());
      return {
        stripes: stripes.length,
        inside: stripes.every((r) => r.width > 0 && r.height > 0 && r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5 && r.left >= c.left - 0.5 && r.right <= c.right + 0.5),
        labelShown: getComputedStyle(document.querySelector(`${sel} .day-marks__label`)).display !== 'none',
        labelInside: (() => {
          const l = document.querySelector(`${sel} .day-marks__label`).getBoundingClientRect();
          return l.top >= c.top - 0.5 && l.bottom <= c.bottom + 0.5;
        })(),
      };
    }, weekCell(iso(m, d)));
    // every one of these days is a public holiday: compact cells keep its name (one line)
    check(`A4 portrait weeks ${iso(m, d)}: stripes inside the cell, the holiday name shown inside it`, r.stripes >= 1 && r.inside && r.labelShown && r.labelInside, JSON.stringify(r));
  }

  // week grid: a vacation crossing week lines is filled on every day, on at least two lines
  await seed(v3({ grid: 'weeks' }));
  const trip = await page.evaluate(([start, end]) => {
    const cells = [...document.querySelectorAll('.week-grid__cell[data-date]')].filter((c) => c.dataset.date >= start && c.dataset.date <= end);
    const lines = new Set(cells.map((c) => `${Math.round(c.getBoundingClientRect().top)}/${Math.round(c.getBoundingClientRect().left)}`));
    return { days: cells.length, filled: cells.filter((c) => c.querySelector('.day-fill__stripe')).length, cols: new Set(cells.map((c) => Math.round(c.getBoundingClientRect().left))).size, rows: new Set(cells.map((c) => Math.round(c.getBoundingClientRect().top))).size, lines: lines.size };
  }, [iso(9, 8), iso(10, 2)]);
  check('week grid: every vacation day is filled across week wraps', trip.days === 25 && trip.filled === 25 && (trip.rows >= 2 || trip.cols >= 2), JSON.stringify(trip));

  // month period: Grid field hidden, note visible, header shows the month
  await seed(v3({ poster: { period: { kind: 'month', index: 5 } }, grid: 'weeks' }));
  await openTab(page, 'Poster');
  check('month period: Grid field hidden', !(await page.locator('[name=grid]').first().isVisible()));
  check('month period: note "Month posters use weeks." visible', await page.getByText('Month posters use weeks.').isVisible());
  const periodLabel = await page.textContent('.sheet-set__item--current .poster__period');
  check('month period: header shows the month name', periodLabel?.includes('May') === true, periodLabel);
  // month sheet: no rail, so the Monday header and the first-column cells close the grid's left side themselves
  const frame = await page.evaluate(() => {
    const sheet = document.querySelector('.sheet-set__item--current .week-grid--month');
    const left = (n) => parseFloat(getComputedStyle(n).borderLeftWidth);
    const head = sheet.querySelector('.week-grid__segment > .week-grid__label');
    const cells = [...sheet.querySelectorAll('.week-grid__cell[data-date]')];
    const x0 = Math.min(...cells.map((c) => Math.round(c.getBoundingClientRect().left)));
    const first = cells.filter((c) => Math.round(c.getBoundingClientRect().left) === x0);
    return { style: sheet.closest('.poster').dataset.style, head: left(head), first: first.length, framed: first.filter((c) => left(c) > 0).length };
  });
  // Editorial is an open grid ruled only across: its weekday columns, the outer left one included, are open on purpose.
  check('month sheet: header and first-column cells have a left border (Editorial: open on purpose)', frame.style === 'editorial' ? frame.first >= 4 : frame.head > 0 && frame.first >= 4 && frame.framed === frame.first, JSON.stringify(frame));

  // months grid: the header is the date 1 ... 31 under a "Date" corner; each day sits in its date's column (row in portrait),
  // names its two-letter weekday, and appears once; the weekday text reads (not below the minimum type size, inside its cell)
  for (const orientation of ['landscape', 'portrait']) {
    await seed(v3({ poster: { orientation, period: { kind: 'year' } }, grid: 'months' }));
    const dated = await page.evaluate((o) => {
      const grid = document.querySelector('.sheet-stage .year-grid');
      const head = [...grid.querySelectorAll(o === 'landscape' ? '.year-grid__label--column' : '.year-grid__label--row')];
      const axis = (r) => Math.round(o === 'landscape' ? r.left : r.top);
      const slots = head.map((h) => axis(h.getBoundingClientRect()));
      const short = (d) => ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7];
      const seen = new Set();
      let bad = 0;
      let days = 0;
      let unread = 0;
      const minPx = (2.2 * 96) / 25.4 - 0.05; // the 2.2 mm type floor
      for (const c of grid.querySelectorAll('.year-grid__cell[data-date]')) {
        days++;
        seen.add(c.dataset.date);
        const w = c.querySelector('.year-grid__weekday');
        if (slots.indexOf(axis(c.getBoundingClientRect())) !== Number(c.dataset.date.slice(8)) - 1 || w?.textContent !== short(c.dataset.date) || c.querySelector('.year-grid__day')) bad++;
        const wr = w.getBoundingClientRect();
        const cr = c.getBoundingClientRect();
        if (wr.right > cr.right + 0.5 || wr.bottom > cr.bottom + 0.5 || parseFloat(getComputedStyle(w).fontSize) < minPx) unread++;
      }
      return {
        corner: grid.querySelector('.year-grid__corner')?.textContent,
        labels: head.map((h) => h.textContent).join(','),
        days,
        unique: seen.size,
        bad,
        unread,
        jan1: grid.querySelector('[data-date$="-01-01"] .year-grid__weekday')?.textContent,
        year: document.querySelector('.year-grid__cell[data-date]').dataset.date.slice(0, 4),
      };
    }, orientation);
    const expectJan1 = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][(new Date(`${dated.year}-01-01T00:00:00Z`).getUTCDay() + 6) % 7];
    const ok = dated.corner === 'Date' && dated.labels === Array.from({ length: 31 }, (_, i) => i + 1).join(',') && dated.days >= 365 && dated.unique === dated.days && dated.bad === 0 && dated.unread === 0 && dated.jan1 === expectJan1;
    check(`months grid ${orientation}: "Date" corner, header 1..31, each day in its date column with its weekday, once`, ok, JSON.stringify({ ...dated, labels: dated.labels.slice(0, 20) }));
  }

  // poster language: a Dutch months grid names corner, months and weekdays in Dutch; a French month sheet with long names
  // prints the full weekday header inside its cells; the editor's radios switch the language live
  {
    await seed({ ...v3({ poster: { period: { kind: 'year' } }, grid: 'months' }), locale: { lang: 'nl', weekdays: 'short', months: 'short' } });
    const nl = await page.evaluate(() => {
      const grid = document.querySelector('.sheet-stage .year-grid');
      const year = grid.querySelector('.year-grid__cell[data-date]').dataset.date.slice(0, 4);
      return {
        corner: grid.querySelector('.year-grid__corner')?.textContent,
        months: [...grid.querySelectorAll('.year-grid__label--month')].map((n) => n.textContent).join(','),
        jan1: grid.querySelector('[data-date$="-01-01"] .year-grid__weekday')?.textContent,
        expectJan1: ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'][(new Date(`${year}-01-01T00:00:00Z`).getUTCDay() + 6) % 7],
        holiday: grid.querySelector('[data-date$="-07-21"] .day-fill')?.getAttribute('aria-label') ?? '',
        lang: document.querySelector('.sheet-stage .poster')?.lang,
      };
    });
    check('poster language nl: "Datum" corner, Dutch months and weekdays, Dutch holiday name, lang=nl',
      nl.corner === 'Datum' && nl.months === 'Jan,Feb,Mrt,Apr,Mei,Jun,Jul,Aug,Sep,Okt,Nov,Dec' && nl.jan1 === nl.expectJan1 && nl.holiday.includes('Nationale feestdag') && nl.lang === 'nl', JSON.stringify(nl));
    await seed({ ...v3({ poster: { period: { kind: 'month', index: 2 } }, grid: 'weeks' }), locale: { lang: 'fr', weekdays: 'long', months: 'long' } });
    const fr = await page.evaluate(() => {
      const sheet = document.querySelector('.sheet-set__item--current');
      const heads = [...sheet.querySelectorAll('.week-grid__label')];
      const clipped = heads.filter((h) => h.scrollWidth > h.clientWidth + 1).length;
      return { heads: heads.map((h) => h.textContent).join(','), clipped, period: sheet.querySelector('.poster__period-name')?.textContent };
    });
    check('poster language fr month sheet: long weekday header, none clipped, "Février" title',
      fr.heads === 'Lundi,Mardi,Mercredi,Jeudi,Vendredi,Samedi,Dimanche' && fr.clipped === 0 && fr.period === 'Février', JSON.stringify(fr));
    await openTab(page, 'Poster');
    await page.locator('#choice-lang-de').check({ force: true });
    await page.waitForFunction(() => document.querySelector('.sheet-set__item--current .week-grid__label')?.textContent === 'Montag');
    check('poster language: the radio switches the poster to German live', true);
  }

  // split period overview: choosing Month shows all 12 sheets; a click on one makes it current; printing stays 1 page
  await seed(v3({ grid: 'weeks' }));
  await openTab(page, 'Poster');
  await page.locator('#choice-periodKind-month').check({ force: true });
  await page.waitForFunction(() => document.querySelectorAll('.sheet-stage .poster').length === 12);
  check('overview: Month shows 12 posters on the stage', (await count('.sheet-stage .poster')) === 12);
  check('overview: paper readout counts the sheets', (await page.textContent('.sheet-stage__paper')) === 'A1 · 841 × 594 mm · 12 sheets', await page.textContent('.sheet-stage__paper'));
  const stageFrac = () => page.evaluate(() => {
    const s = document.querySelector('.sheet-stage').getBoundingClientRect();
    const r = document.querySelector('.sheet-set__item--current').getBoundingClientRect();
    return { wf: r.width / s.width, hf: r.height / s.height, inside: r.left >= s.left - 1 && r.right <= s.right + 1 && r.top >= s.top - 1 && r.bottom <= s.bottom + 1 };
  });
  const fitFrac = await stageFrac();
  check('overview: Fit fills the stage with the current sheet', (fitFrac.wf >= 0.8 || fitFrac.hf >= 0.8) && fitFrac.inside, JSON.stringify(fitFrac));
  await page.locator('button[aria-label="Show all sheets"]').click();
  check('overview: All is pressed', (await page.getAttribute('button[aria-label="Show all sheets"]', 'aria-pressed')) === 'true');
  const overviewFits = await page.evaluate(() => {
    const s = document.querySelector('.sheet-stage').getBoundingClientRect();
    const r = document.querySelector('.sheet-set').getBoundingClientRect();
    return r.left >= s.left - 1 && r.right <= s.right + 1 && r.top >= s.top - 1 && r.bottom <= s.bottom + 1;
  });
  check('overview: All shows the whole set within the stage', overviewFits);
  await page.locator('.sheet-set__item').nth(4).click();
  await page.waitForFunction(() => document.querySelector('.sheet-set__item--current')?.dataset.periodIndex === '4');
  const mayFrac = await stageFrac();
  check('overview: clicking the 5th sheet in All gives May, fitted',
    (await page.textContent('.sheet-set__item--current .poster__period'))?.includes('May') === true
      && (mayFrac.wf >= 0.8 || mayFrac.hf >= 0.8) && mayFrac.inside
      && (await page.getAttribute('button[aria-label="Fit to screen"]', 'aria-pressed')) === 'true', JSON.stringify(mayFrac));
  // An edit re-render in overview Fit keeps the user's pan (it re-centres only on mode or sheet changes).
  const panned = await page.evaluate(() => {
    const s = document.querySelector('.sheet-stage');
    s.scrollTop = Math.max(0, s.scrollTop - 30);
    s.scrollLeft = Math.max(0, s.scrollLeft - 30);
    return { left: s.scrollLeft, top: s.scrollTop };
  });
  await openTab(page, 'Poster');
  await page.fill('[name=subtitle]', 'Panned edit');
  await page.waitForFunction(() => document.querySelector('.poster__subtitle')?.textContent === 'Panned edit');
  const keptScroll = await page.evaluate(() => {
    const s = document.querySelector('.sheet-stage');
    return { left: s.scrollLeft, top: s.scrollTop };
  });
  check('overview Fit: an edit keeps the panned scroll position', Math.abs(keptScroll.left - panned.left) <= 1 && Math.abs(keptScroll.top - panned.top) <= 1, `${JSON.stringify(panned)} -> ${JSON.stringify(keptScroll)}`);
  await page.locator('button[aria-label="Show all sheets"]').click();
  const currentIndex = () => page.getAttribute('.sheet-set__item--current', 'data-period-index');
  await page.locator('.sheet-set__item').nth(2).click();
  await page.waitForFunction(() => document.querySelector('.sheet-set__item--current')?.dataset.periodIndex === '2');
  check('overview: clicking the 3rd sheet makes it current (March)',
    (await currentIndex()) === '2' && (await page.textContent('.sheet-set__item--current .poster__period'))?.includes('March') === true
      && (await page.inputValue('[name=period]')) === '2');
  // A day on another sheet selects that sheet, never opens the popover (Review Focus 1); mouse.click, since that sheet is inert.
  await page.locator('button[aria-label="Show all sheets"]').click(); // the other sheets are in view again
  const otherDay = await page.evaluate(() => {
    const r = document.querySelector('.sheet-set__item[data-period-index="3"] .week-grid__cell[data-date]').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.click(otherDay.x, otherDay.y);
  await page.waitForFunction(() => document.querySelector('.sheet-set__item--current')?.dataset.periodIndex === '3');
  check('overview: a day on another sheet selects it, no popover', (await count('.day-popover')) === 0);
  await page.locator('.sheet-set__item').nth(2).focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.sheet-set__item--current')?.dataset.periodIndex === '2');
  check('overview: Enter on a sheet makes it current', (await currentIndex()) === '2');
  check('overview: focus lands on the new current sheet, not the stage', await page.evaluate(() => document.activeElement?.classList.contains('sheet-set__item--current') && document.activeElement.dataset.periodIndex === '2'));
  const marchCell = await page.evaluate(() => {
    const r = document.querySelector('.sheet-set__item--current .week-grid__cell[data-date$="-03-12"]').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.click(marchCell.x, marchCell.y);
  check('overview: a day on the current sheet opens the popover', (await count('.day-popover')) === 1);
  const labelOverflow = await page.evaluate(() => [...document.querySelectorAll('.day-popover .choice__label')].filter((l) => l.scrollWidth > l.clientWidth).map((l) => l.textContent));
  const popBox = await page.locator('.day-popover').boundingBox();
  check('day popover: no Type label overflows its box, and it is 20rem wide', labelOverflow.length === 0 && popBox !== null && Math.abs(popBox.width - 320) <= 2, `${JSON.stringify(labelOverflow)} ${popBox?.width}`);
  const chrome = await page.evaluate(() => {
    const r = document.querySelector('.sheet-set__item--current .poster__title').getBoundingClientRect();
    return { x: r.left + 4, y: r.top + r.height / 2 };
  });
  await page.mouse.move(chrome.x, chrome.y);
  await page.mouse.down();
  await page.mouse.move(chrome.x + 30, chrome.y + 20, { steps: 6 });
  await page.mouse.up();
  check('day popover: a pan starting on the poster chrome keeps it open', (await count('.day-popover')) === 1);
  await page.locator('.editor [name=title], form [name=title]').first().focus();
  await page.keyboard.press('Escape');
  check('day popover: Escape inside the sidebar does not close it', (await count('.day-popover')) === 1);
  await page.locator('.sheet-stage').focus();
  await page.keyboard.press('Escape');
  check('day popover: Escape on the stage closes it', (await count('.day-popover')) === 0);
  await page.emulateMedia({ media: 'print' });
  const printedSheets = await page.evaluate(() => [...document.querySelectorAll('.poster')].filter((p) => p.getBoundingClientRect().width > 0).map((p) => p.querySelector('.poster__period')?.textContent ?? ''));
  await page.emulateMedia({ media: null });
  check('overview: print shows only the March poster', printedSheets.length === 1 && printedSheets[0].includes('March'), JSON.stringify(printedSheets));
  {
    const path = `${OUT}/overview-march.pdf`;
    writeFileSync(path, await page.pdf({ preferCSSPageSize: true }));
    const info = pdfInfo(path);
    check('overview: March prints as 1 page, 841 x 594 mm', info.pages === 1 && Math.abs(info.wMm - 841) <= 0.5 && Math.abs(info.hMm - 594) <= 0.5,
      `${info.pages} page(s), ${info.wMm.toFixed(1)} x ${info.hMm.toFixed(1)} mm`);
  }

  // v2 document still migrates and renders
  await seed(v2);
  check('v2 doc seed migrates and renders', (await page.textContent('.poster__title')) === 'Data poster' && (await count('.year-grid__cell[data-date]')) > 300);

  // A4 year: marks within 30% of the cell
  await seed(v3({ poster: { paper: 'A4', orientation: 'landscape' } }));
  const a4 = await page.evaluate((sel) => {
    const c = document.querySelector(sel).getBoundingClientRect();
    const stripes = [...document.querySelectorAll(`${sel} .day-fill__stripe`)].map((e) => e.getBoundingClientRect());
    const label = document.querySelector(`${sel} .day-marks__label`).getBoundingClientRect();
    return { inside: stripes.length > 0 && stripes.every((r) => r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5 && r.left >= c.left - 0.5 && r.right <= c.right + 0.5), labelBottom: label.top >= c.top + c.height * 0.7 - 1 };
  }, cell(iso(9, 10)));
  check('A4 year: stripes inside the cell, label in the bottom 30%', a4.inside && a4.labelBottom, JSON.stringify(a4));

  // screenshots at deviceScaleFactor 2
  const shotPage = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  await shotPage.goto(URL);
  const shoot = async (doc, file) => {
    await shotPage.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify(d)), [key, doc]);
    await shotPage.reload();
    await shotPage.waitForSelector('.poster');
    await shotPage.screenshot({ path: `${OUT}/${file}` });
  };
  await shoot(v3({ poster: { orientation: 'portrait' }, grid: 'weeks' }), 'weeks-portrait.png');
  await shoot(v3({ grid: 'weeks' }), 'weeks-landscape.png');
  await shoot(v3({ poster: { period: { kind: 'month', index: 5 } }, grid: 'weeks' }), 'month-may.png');
  await shoot(v3({ poster: { paper: 'A4', orientation: 'landscape' } }), 'a4-year.png');
  await shoot(v3({ poster: { paper: 'A4', orientation: 'portrait' }, grid: 'weeks' }), 'a4-weeks.png');
  await shoot(v4({ poster: { paper: 'A1', orientation: 'landscape' } }), 'blocks-right.png');
  await shoot(v4({ poster: { paper: 'A4', orientation: 'portrait' }, blocks: { position: 'bottom', size: 'l' } }), 'blocks-bottom-a4.png');
  const a1 = { poster: { paper: 'A1', orientation: 'landscape' } };
  const themeDoc = (id, extra = {}, monthColors = id === 'spectrum') => v4({ ...a1, ...extra, theme: { preset: id, overrides: {}, monthColors } });
  await shoot(themeDoc('spectrum', { grid: 'weeks' }), 'theme-spectrum-weeks.png');
  await shotPage.locator('.poster').screenshot({ path: `${OUT}/theme-spectrum-weeks-poster.png` });
  await shoot(themeDoc('wine', { poster: { paper: 'A4', orientation: 'portrait' } }), 'theme-wine-a4.png');
  await shotPage.locator('.poster').screenshot({ path: `${OUT}/theme-wine-a4-poster.png` });
  await shoot(themeDoc('spectrum', { poster: { paper: 'A4', orientation: 'portrait' } }), 'theme-spectrum-a4.png');
  await openTab(shotPage, 'Style');
  await shotPage.locator('.theme-panel').screenshot({ path: `${OUT}/theme-panel-swatches.png` });
  await shoot(v4({ poster: { paper: 'A1', orientation: 'landscape' } }), 'polish-a1.png');
  await shoot(v4({ poster: { paper: 'A4', orientation: 'portrait' }, blocks: { position: 'bottom', size: 'm', lines: 'wide' } }), 'polish-a4.png');
  // all 8 presets as small tiles in one image; each at its own default, plus a Colour per month variant
  const tiles = [];
  for (const id of ['paper', 'wine', 'forest', 'navy', 'ochre', 'blush', 'spectrum', 'sand']) {
    await shoot(themeDoc(id), `theme-${id}.png`);
    tiles.push(await shotPage.locator('.poster').screenshot({ path: `${OUT}/theme-${id}-poster.png` }));
    if (id === 'sand') {
      await shotPage.setViewportSize({ width: 1400, height: 3200 });
      await openTab(shotPage, 'Style');
      await shotPage.locator('.theme-panel').screenshot({ path: `${OUT}/theme-picker.png` });
      await shotPage.setViewportSize({ width: 1400, height: 900 });
    }
    if (id !== 'spectrum') await shoot(themeDoc(id, {}, true), `theme-${id}-months.png`);
  }
  // month names follow the sheet style's size and are never clipped (label column / row grow with it)
  const monthLabels = () =>
    shotPage.evaluate(() => {
      const labels = [...document.querySelectorAll('.year-grid__label--month, .week-grid__rail-label')];
      const clipped = labels.filter((l) => {
        const box = l.closest('.year-grid__label, .week-grid__rail');
        return l.scrollWidth > box.clientWidth + 1 || l.getBoundingClientRect().height > box.clientHeight + 1;
      }).length;
      return { size: parseFloat(getComputedStyle(labels[0]).fontSize), clipped, count: labels.length };
    });
  const labelSizes = {};
  // version 8: an older Classic document on Spectrum would migrate to Condensed (the preset's former type).
  const styledDoc = (style, extra = {}, lang = 'en') => ({ ...themeDoc('spectrum', extra), version: 8, locale: { lang, weekdays: 'long', months: 'long' }, theme: { preset: 'spectrum', overrides: {}, monthColors: true, title: { style, align: 'left' } } });
  for (const style of STYLE_IDS) {
    for (const [tag, extra] of [['', {}], ['weeks', { grid: 'weeks' }], ['-a4', { poster: { paper: 'A4', orientation: 'portrait' } }], ['weeks-a4', { grid: 'weeks', poster: { paper: 'A4', orientation: 'landscape' } }]]) {
      for (const lang of tag === '' ? ['en', 'nl', 'fr', 'de'] : ['de']) {
        await shoot(styledDoc(style, extra, lang), `theme-label-probe.png`);
        labelSizes[`${style}${tag}-${lang}`] = await monthLabels();
      }
    }
  }
  // r6t4: on A1 the month name is the style's scale x max(5 mm, the size that gives 4 mm capitals in its face). The faces'
  // cap heights differ (Oswald 0.81, JetBrains Mono 0.73, Liberation Sans 0.688, the rest 0.70); each style is checked
  // against its own expected size. Swiss sets the name at the plain size under its big month number (the 1.25 scale
  // only widens the rail for the number).
  const monthMm = { swiss: 1 * 5.82, brutal: 1.2 * 5.48, tiles: 1.3 * 5.72, editorial: 1.45 * 5.72, graph: 1 * 5.72, pop: 1.6 * 5 };
  check('month labels: each style renders its month scale x max(5 mm, its 4 mm-capital floor) on A1',
    Object.entries(monthMm).every(([id, mm]) => Math.abs((labelSizes[`${id}-en`].size * 25.4) / 96 - mm) < 0.05), JSON.stringify(labelSizes));
  check('month labels: none clipped in any style (long names in en/nl/fr/de; months, weeks, A1 and A4)', Object.values(labelSizes).every((l) => l.count > 0 && l.clipped === 0), JSON.stringify(Object.entries(labelSizes).filter(([, l]) => l.clipped > 0)));
  const gridPage = await browser.newPage({ viewport: { width: 1600, height: 640 }, deviceScaleFactor: 2 });
  await gridPage.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px;background:#888">${tiles.map((t) => `<img style="width:100%" src="data:image/png;base64,${t.toString('base64')}">`).join('')}</body>`);
  await gridPage.screenshot({ path: `${OUT}/theme-grid.png` });
  await gridPage.close();
  await shotPage.close();

  // i) print set: one PDF, one page per period. window.print is stubbed (it cannot make a PDF here),
  // so the set stays in the DOM with .is-printing-set on, exactly as during a real print.
  const printSetCase = async (label, doc, split, pages, expected, tag) => {
    await seed(doc);
    await page.evaluate(() => {
      window.__prints = 0;
      window.print = () => { window.__prints += 1; };
    });
    await openTab(page, 'Export');
    await page.check(`[name=split][value=${split}]`);
    await page.click(`button:has-text("Print set (${pages} pages)")`);
    check(`${label}: print called once, ${pages} posters in the set`,
      (await page.evaluate(() => window.__prints)) === 1 && (await count('.print-set .poster')) === pages);
    const path = `${OUT}/printset-${tag}.pdf`;
    writeFileSync(path, await page.pdf({ preferCSSPageSize: true }));
    const info = pdfInfo(path);
    check(`${label}: PDF has exactly ${pages} pages, ${expected[0]} x ${expected[1]} mm`,
      info.pages === pages && Math.abs(info.wMm - expected[0]) <= 0.5 && Math.abs(info.hMm - expected[1]) <= 0.5,
      `${info.pages} page(s), ${info.wMm.toFixed(1)} x ${info.hMm.toFixed(1)} mm`);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    check(`${label}: set removed after printing`, (await count('.print-set')) === 0 && (await count('html.is-printing-set')) === 0);
  };
  await printSetCase('print set 12 months A1 landscape', v3({ poster: { paper: 'A1', orientation: 'landscape' } }), 'month', 12, sheetMm('A1', 'landscape'), 'months');
  await printSetCase('print set 4 quarters bleed 3 + crop marks', v3({ poster: { paper: 'A1', orientation: 'landscape', bleed: { enabled: true, mm: 3 }, cropMarks: true } }), 'quarter', 4, sheetMm('A1', 'landscape', 3, true), 'quarters');

  // j) blocks matrix (phase 4): position x size x paper x orientation, all blocks on
  const blockBoxes = () =>
    page.evaluate(() => {
      const box = (e) => {
        const r = e.getBoundingClientRect();
        return { l: r.left, t: r.top, r: r.right, b: r.bottom };
      };
      const trim = box(document.querySelector('.poster__trim'));
      const grid = box(document.querySelector('.year-grid, .week-grid'));
      const area = document.querySelector('.poster__blocks');
      const blocks = [...document.querySelectorAll('.poster__blocks .block')].map(box);
      const inTrim = (r) => r.l >= trim.l - 1 && r.t >= trim.t - 1 && r.r <= trim.r + 1 && r.b <= trim.b + 1;
      const a = box(area);
      const apart = a.l >= grid.r - 0.5 || a.t >= grid.b - 0.5 || a.r <= grid.l + 0.5 || a.b <= grid.t + 0.5;
      return { blocks: blocks.length, areaIn: inTrim(a), gridIn: inTrim(grid), apart, blocksIn: blocks.every(inTrim), a: [a.l, a.t, a.r, a.b].map(Math.round), g: [grid.l, grid.t, grid.r, grid.b].map(Math.round), t: [trim.l, trim.t, trim.r, trim.b].map(Math.round) };
    });
  const blocksCase = async (label, doc, expected, tag, kinds = 4) => {
    await seed(doc);
    const m = await blockBoxes();
    check(`${label}: ${kinds} blocks, blocks area and grid inside trim`, m.blocks === kinds && m.areaIn && m.gridIn && m.blocksIn, `area ${m.a} grid ${m.g} trim ${m.t}`);
    check(`${label}: blocks and grid do not intersect`, m.apart, `area ${m.a} grid ${m.g}`);
    const path = `${OUT}/blocks-${tag}.pdf`;
    writeFileSync(path, await page.pdf({ preferCSSPageSize: true }));
    const info = pdfInfo(path);
    check(`${label}: PDF 1 page, ${expected[0]} x ${expected[1]} mm`,
      info.pages === 1 && Math.abs(info.wMm - expected[0]) <= 0.5 && Math.abs(info.hMm - expected[1]) <= 0.5,
      `${info.pages} page(s), ${info.wMm.toFixed(1)} x ${info.hMm.toFixed(1)} mm`);
  };
  for (const position of ['right', 'bottom']) {
    for (const size of ['s', 'l']) {
      for (const paper of ['A4', 'A1']) {
        for (const orientation of ['landscape', 'portrait']) {
          const tag = `${position}-${size}-${paper}-${orientation}`;
          await blocksCase(`blocks ${tag}`, v4({ poster: { paper, orientation }, blocks: { position, size } }), sheetMm(paper, orientation), tag);
        }
      }
    }
  }

  // long content: 2,000-char note, 12 long adventures, long habits, 30 open to-dos (Review Focus 2 + 3)
  const longPlan = {
    goal: { label: 'Big goal', text: 'G'.repeat(300), show: true },
    adventures: {
      label: 'Adventures', show: true, slots: 12,
      items: Array.from({ length: 12 }, (_, i) => ({ id: `a${i}`, title: `Adventure ${i + 1} ${'long title '.repeat(12)}`, start: iso(i + 1, 5), end: iso(i + 1, 9) })),
    },
    habits: { label: 'Habits', show: true, items: { q1: 'H'.repeat(200), q2: 'I'.repeat(200), q3: 'J'.repeat(200), q4: 'K'.repeat(200) } },
  };
  const longTodos = Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, date: todayIso, text: `Open to-do ${i + 1} ${'with a rather long text '.repeat(4)}`, done: false }));
  const longCases = [
    ['A1 landscape right m', { paper: 'A1', orientation: 'landscape' }, { position: 'right', size: 'm' }],
    ['A4 portrait bottom l', { paper: 'A4', orientation: 'portrait' }, { position: 'bottom', size: 'l' }],
    ['A4 landscape right l', { paper: 'A4', orientation: 'landscape' }, { position: 'right', size: 'l' }],
  ];
  for (const [name, posterOver, blocks] of longCases) {
    const label = `long content ${name}`;
    await seed(v4({ poster: posterOver, blocks, notes: 'N'.repeat(2000), plan: longPlan, todos: longTodos }));
    const m = await blockBoxes();
    const trimBottom = await page.$eval('.poster__trim', (e) => e.getBoundingClientRect().bottom);
    const bottoms = await page.$$eval('.poster__blocks .block', (els) => els.map((e) => e.getBoundingClientRect().bottom));
    check(`${label}: every block bottom at or above the trim bottom`, bottoms.every((b) => b <= trimBottom + 1), `max ${Math.max(...bottoms).toFixed(1)} trim ${trimBottom.toFixed(1)}`);
    check(`${label}: blocks and grid inside trim, apart`, m.areaIn && m.gridIn && m.blocksIn && m.apart, `area ${m.a} grid ${m.g} trim ${m.t}`);
    const path = `${OUT}/long-${posterOver.paper}-${posterOver.orientation}.pdf`;
    writeFileSync(path, await page.pdf({ preferCSSPageSize: true }));
    const info = pdfInfo(path);
    const want = sheetMm(posterOver.paper, posterOver.orientation);
    check(`${label}: PDF 1 page, ${want[0]} x ${want[1]} mm`, info.pages === 1 && Math.abs(info.wMm - want[0]) <= 0.5 && Math.abs(info.hMm - want[1]) <= 0.5,
      `${info.pages} page(s), ${info.wMm.toFixed(1)} x ${info.hMm.toFixed(1)} mm`);
  }

  // to-dos beyond the block height scroll: with 30 open to-dos the last one can be reached and ticked on the poster
  await seed(v4({ poster: { paper: 'A4', orientation: 'landscape' }, blocks: { position: 'right', size: 'm' }, todos: longTodos }));
  const scrollable = await page.$eval('.todo__list', (e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY === 'auto');
  check('30 to-dos: the list scrolls (overflow-y auto, content taller than the box)', scrollable);
  const lastBox = page.locator('.todo__check').last();
  await lastBox.scrollIntoViewIfNeeded();
  const reachable = await page.evaluate(() => {
    const list = document.querySelector('.todo__list').getBoundingClientRect();
    const box = [...document.querySelectorAll('.todo__check')].at(-1).getBoundingClientRect();
    return box.top >= list.top - 1 && box.bottom <= list.bottom + 1;
  });
  check('30 to-dos: the last item scrolls into view inside the list', reachable);
  await lastBox.click();
  await page.waitForTimeout(400);
  const lastStored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').todos?.find((t) => t.id === 't29'), key);
  check('30 to-dos: ticking the last item on the poster is stored', lastStored?.done === true, JSON.stringify(lastStored));
  check('30 to-dos: the data panel lists all 30 with a Done box and Delete', (await count('.data-panel__todo')) === 30 && (await count('.data-panel__todo button')) === 30);

  // Year plan on A4 portrait with blocks at the bottom: every habit row and the Done today button stay inside the block
  const fullPlan = {
    goal: { label: 'Big goal', text: 'Run a marathon', show: true },
    adventures: {
      label: 'Adventures', show: true, slots: 5,
      items: Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, title: `Adventure ${i + 1}`, start: iso(i + 2, 3), end: iso(i + 2, 8) })),
    },
    habits: { label: 'Habits', show: true, items: { q1: 'Walk the dog', q2: 'Read a chapter', q3: 'Stretch daily', q4: 'Write a page' } },
    tracking: true,
  };
  for (const size of ['m', 'l']) {
    await seed(v4({ poster: { paper: 'A4', orientation: 'portrait' }, blocks: { position: 'bottom', size }, plan: fullPlan }));
    const m = await page.evaluate(() => {
      const block = document.querySelector('.block--plan').getBoundingClientRect();
      const inside = (e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.top >= block.top - 0.5 && r.bottom <= block.bottom + 0.5 && r.left >= block.left - 0.5 && r.right <= block.right + 0.5;
      };
      const habits = [...document.querySelectorAll('.plan__habit')];
      const tick = document.querySelector('.plan__habit-tick');
      return { habits: habits.length, habitsIn: habits.every(inside), tick: tick !== null && inside(tick), slots: document.querySelectorAll('.plan__slot, .plan__more').length, shown: document.querySelectorAll('.plan__slot-title').length, more: document.querySelector('.plan__more')?.textContent ?? '' };
    });
    check(`plan A4 portrait bottom ${size.toUpperCase()}: 4 habit rows inside the block`, m.habits === 4 && m.habitsIn, JSON.stringify(m));
    check(`plan A4 portrait bottom ${size.toUpperCase()}: Done today button inside the block`, m.tick, JSON.stringify(m));
    // Roomier lines (12 mm at A1) leave M one adventure row fewer on A4; habits keep priority, so M only needs 4.
    check(`plan A4 portrait bottom ${size.toUpperCase()}: the typed adventures are kept`, m.slots >= (size === 'm' ? 4 : 5), `${m.slots} slots`);
    check(`plan A4 portrait bottom ${size.toUpperCase()}: adventures that do not fit say how many are left out`, m.shown + Number(m.more.match(/\d+/)?.[0] ?? 0) >= 5 && (m.shown >= 5 || m.more !== ''), JSON.stringify(m));
  }

  // Wide lines on the smallest paper: all blocks at the bottom, Large, still 1 page, habits and Done today inside
  {
    await seed(v4({ poster: { paper: 'A4', orientation: 'portrait' }, blocks: { position: 'bottom', size: 'l', lines: 'wide' }, plan: fullPlan }));
    const m = await page.evaluate(() => {
      const block = document.querySelector('.block--plan').getBoundingClientRect();
      const inside = (e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.top >= block.top - 0.5 && r.bottom <= block.bottom + 0.5 && r.left >= block.left - 0.5 && r.right <= block.right + 0.5;
      };
      const habits = [...document.querySelectorAll('.plan__habit')];
      const tick = document.querySelector('.plan__habit-tick');
      return { habits: habits.length, habitsIn: habits.every(inside), tick: tick !== null && inside(tick), blocks: document.querySelectorAll('.poster__blocks .block').length };
    });
    check('wide A4 portrait bottom L, all blocks: 4 habit rows inside the plan block', m.habits === 4 && m.habitsIn, JSON.stringify(m));
    check('wide A4 portrait bottom L, all blocks: Done today inside the plan block', m.tick, JSON.stringify(m));
    const path = `${OUT}/wide-a4-bottom.pdf`;
    writeFileSync(path, await page.pdf({ preferCSSPageSize: true }));
    const info = pdfInfo(path);
    check('wide A4 portrait bottom L, all blocks: PDF is 1 page', info.pages === 1, `${info.pages} page(s)`);
  }

  // long notes: the text area is a whole number of line pitches high (no half-clipped last line)
  for (const [paper, orientation, position] of [['A4', 'portrait', 'bottom'], ['A4', 'landscape', 'right'], ['A1', 'landscape', 'right']]) {
    await seed(v4({ poster: { paper, orientation }, blocks: { position, size: 'm' }, notes: 'N'.repeat(2000) }));
    const lines = await page.evaluate(() => {
      const text = document.querySelector('.block__text');
      const pitch = parseFloat(getComputedStyle(text).lineHeight);
      return { ratio: text.getBoundingClientRect().height / (pitch * (text.getBoundingClientRect().height / text.offsetHeight)) , h: text.offsetHeight, pitch };
    });
    check(`notes ${paper} ${orientation} ${position}: text height is a whole number of lines`, Math.abs(lines.ratio - Math.round(lines.ratio)) < 0.02 && Math.round(lines.ratio) >= 1, JSON.stringify(lines));
  }

  // ruled lines fill their block: the last whole line's bottom sits on the block body's bottom edge (within 0.5 mm)
  for (const [paper, orientation, position, size, lines] of [['A4', 'portrait', 'bottom', 'm', 'wide'], ['A1', 'landscape', 'right', 'm', 'normal']]) {
    await seed(v4({ poster: { paper, orientation }, blocks: { position, size, lines } }));
    const gaps = await page.evaluate(() =>
      [...document.querySelectorAll('.poster__blocks .block')].flatMap((block) => {
        const rows = [...block.querySelectorAll('.block__line, .todo__row')];
        const body = block.querySelector('.block__body');
        if (rows.length === 0 || !body) return [];
        const pitchMm = parseFloat(block.style.getPropertyValue('--block-pitch'));
        const bodyBox = body.getBoundingClientRect();
        const first = rows[0].getBoundingClientRect();
        const mmPerPx = pitchMm / first.height;
        const last = Math.max(...rows.map((r) => r.getBoundingClientRect().bottom).filter((b) => b <= bodyBox.bottom + 0.5));
        return [{ block: block.className, gapMm: (bodyBox.bottom - last) * mmPerPx }];
      }));
    check(`lines fill the block ${paper} ${orientation} ${position}: last line within 0.5 mm of the bottom`, gaps.length >= 2 && gaps.every((g) => Math.abs(g.gapMm) <= 0.5), JSON.stringify(gaps));
  }

  // writing-line pitch per paper at the tightest spacing (Narrow): a marker needs 8 mm on A2/A1, a pen 6 mm on A4/A3;
  // block text never under the 2.2 mm type floor
  for (const paper of ['A4', 'A3', 'A2', 'A1']) {
    for (const orientation of ['portrait', 'landscape']) {
      await seed(v4({ poster: { paper, orientation }, blocks: { position: 'right', size: 's', lines: 'narrow' } }));
      const m = await page.evaluate(() => {
        const poster = document.querySelector('.poster');
        // Rendered rows, on screen at the stage zoom: mm per screen px from the sheet's known width.
        const mmPerPx = parseFloat(poster.style.getPropertyValue('--sheet-w')) / poster.getBoundingClientRect().width;
        const rows = [...document.querySelectorAll('.poster__blocks .block__line, .poster__blocks .todo__row')];
        const text = [...document.querySelectorAll('.poster__blocks .block__text, .poster__blocks .plan, .poster__blocks .legend__item')];
        return {
          rows: rows.length,
          minPitchMm: Math.min(...rows.map((r) => r.getBoundingClientRect().height * mmPerPx)),
          minTextMm: Math.min(...text.map((t) => (parseFloat(getComputedStyle(t).fontSize) * 25.4) / 96)),
        };
      });
      const floor = paper === 'A2' || paper === 'A1' ? 8 : 6;
      check(`writing lines ${paper} ${orientation} Narrow: pitch ${floor} mm or more, block text 2.2 mm or more`, m.rows > 0 && m.minPitchMm >= floor - 0.05 && m.minTextMm >= 2.2 - 0.02, JSON.stringify(m));
    }
  }

  // short bottom blocks: habits and Done today stay inside the plan block
  for (const [paper, orientation] of [['A4', 'landscape'], ['A4', 'portrait']]) {
    await seed(v4({ poster: { paper, orientation }, blocks: { position: 'bottom', size: 's' }, plan: fullPlan }));
    const m = await page.evaluate(() => {
      const block = document.querySelector('.block--plan').getBoundingClientRect();
      const inside = (e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.top >= block.top - 0.5 && r.bottom <= block.bottom + 0.5 && r.left >= block.left - 0.5 && r.right <= block.right + 0.5;
      };
      const habits = [...document.querySelectorAll('.plan__habit')];
      const tick = document.querySelector('.plan__habit-tick');
      return { habits: habits.length, habitsIn: habits.every(inside), tick: tick !== null && inside(tick) };
    });
    check(`plan ${paper} ${orientation} bottom S: 4 habit rows and Done today inside the block`, m.habits === 4 && m.habitsIn && m.tick, JSON.stringify(m));
  }

  // dragging the to-do list's scrollbar does not pan the stage (100 % zoom, A1 so the stage is pannable)
  await seed(v4({ poster: { paper: 'A1', orientation: 'landscape' }, todos: longTodos }));
  await page.keyboard.press('1');
  await page.locator('.todo__list').scrollIntoViewIfNeeded();
  const listBox = await page.locator('.todo__list').boundingBox();
  const panBefore = await page.evaluate(() => [document.querySelector('.sheet-stage').scrollLeft, document.querySelector('.sheet-stage').scrollTop]);
  if (listBox) {
    await page.mouse.move(listBox.x + listBox.width / 2, listBox.y + 20);
    await page.mouse.down();
    await page.mouse.move(listBox.x + listBox.width / 2, listBox.y + 80, { steps: 5 });
    await page.mouse.up();
  }
  const panAfter = await page.evaluate(() => [document.querySelector('.sheet-stage').scrollLeft, document.querySelector('.sheet-stage').scrollTop]);
  check('dragging inside the to-do list (text area) does not pan the stage', listBox !== null && panBefore.join() === panAfter.join(), `${panBefore} -> ${panAfter}`);

  // Fit: the zoom toolbar never covers the poster
  for (const [paper, orientation] of [['A4', 'portrait'], ['A4', 'landscape'], ['A1', 'landscape']]) {
    await seed(v4({ poster: { paper, orientation } }));
    await page.keyboard.press('0');
    await page.evaluate(() => document.activeElement?.blur());
    const fit = await page.evaluate(() => {
      const bar = [...document.querySelectorAll('.zoom-controls > *')].map((e) => e.getBoundingClientRect());
      const p = document.querySelector('.poster').getBoundingClientRect();
      return { hit: bar.some((b) => b.left < p.right && b.right > p.left && b.top < p.bottom && b.bottom > p.top), p: [p.left, p.top, p.right, p.bottom].map(Math.round), b: bar.map((b) => [b.left, b.top, b.right, b.bottom].map(Math.round)) };
    });
    check(`Fit ${paper} ${orientation}: the zoom toolbar does not intersect the poster`, !fit.hit, JSON.stringify(fit));
  }
  await seed(v4({ poster: { paper: 'A4', orientation: 'portrait' } }));
  await page.keyboard.press('0');
  await page.screenshot({ path: `${OUT}/stage-fit.png` });

  // weeks grid + bottom + Large, A4 and A1; a print set (Quarters) with all blocks on
  for (const paper of ['A4', 'A1']) {
    for (const orientation of ['portrait', 'landscape']) {
      await blocksCase(`weeks bottom l ${paper} ${orientation}`, v4({ poster: { paper, orientation }, grid: 'weeks', blocks: { position: 'bottom', size: 'l' } }), sheetMm(paper, orientation), `weeks-bottom-l-${paper}-${orientation}`);
    }
  }
  await seed(v4({ poster: { paper: 'A4', orientation: 'portrait' } }));
  await page.evaluate(() => {
    window.print = () => {};
  });
  await openTab(page, 'Export');
  await page.check('[name=split][value=quarter]');
  await page.click('button:has-text("Print set (4 pages)")');
  const setBlocks = await page.evaluate(() => [...document.querySelectorAll('.print-set .poster')].map((p) => p.querySelectorAll('.block').length));
  check('print set quarters with all blocks: 4 posters, 4 blocks each', setBlocks.length === 4 && setBlocks.every((n) => n === 4), setBlocks.join());
  const setPath = `${OUT}/printset-quarters-blocks.pdf`;
  writeFileSync(setPath, await page.pdf({ preferCSSPageSize: true }));
  const setInfo = pdfInfo(setPath);
  check('print set quarters with all blocks: PDF has exactly 4 pages', setInfo.pages === 4 && Math.abs(setInfo.wMm - 210) <= 0.5 && Math.abs(setInfo.hMm - 297) <= 0.5, `${setInfo.pages} page(s), ${setInfo.wMm.toFixed(1)} x ${setInfo.hMm.toFixed(1)} mm`);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

  // print hides screen-only parts; today has no highlight
  await seed(v4());
  const onScreen = [await count('.todo__list'), await count('.plan__habit-tick'), await count('.plan__habit-count')];
  check('screen: to-do list, habit tick and count exist', onScreen.every((n) => n > 0), onScreen.join(', '));
  await page.emulateMedia({ media: 'print' });
  const hidden = await page.evaluate(() =>
    ['.todo__list', '.plan__habit-tick', '.plan__habit-count'].map((sel) => [...document.querySelectorAll(sel)].some((e) => getComputedStyle(e).display !== 'none')));
  check('print: to-do list, habit tick and habit count are not displayed', hidden.every((shown) => !shown), hidden.join(', '));
  const todayLook = await page.evaluate(() => {
    const look = (e) => {
      const c = getComputedStyle(e);
      return [c.backgroundColor, c.border, c.outline, c.boxShadow].join(' | ');
    };
    const today = document.querySelector('.year-grid__cell--today');
    const weekend = today?.classList.contains('year-grid__cell--weekend');
    const normal = document.querySelector(`.year-grid__cell${weekend ? '' : ':not(.year-grid__cell--weekend)'}${weekend ? '.year-grid__cell--weekend' : ''}:not(.year-grid__cell--today):not(.year-grid__cell--empty)`);
    return today && normal ? look(today) === look(normal) : false;
  });
  check('print with blocks: today has no highlight', todayLook);
  await page.emulateMedia({ media: null });

  // themes: each preset prints 1 page and its paper colour is applied to the trim
  for (const preset of ['paper', 'wine', 'forest', 'navy', 'ochre', 'blush', 'spectrum', 'sand']) {
    await seed(v4({ theme: { preset, overrides: {}, monthColors: preset === 'spectrum' } }));
    const paper = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.background = getComputedStyle(document.querySelector('.poster')).getPropertyValue('--color-paper').trim();
      document.body.append(probe);
      const expected = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { expected, actual: getComputedStyle(document.querySelector('.poster__trim')).backgroundColor };
    });
    check(`theme ${preset}: --color-paper is the trim background`, paper.expected !== 'rgba(0, 0, 0, 0)' && paper.expected === paper.actual, `${paper.expected} vs ${paper.actual}`);
    const path = `${OUT}/theme-${preset}.pdf`;
    writeFileSync(path, await page.pdf({ preferCSSPageSize: true }));
    const info = pdfInfo(path);
    check(`theme ${preset}: PDF 1 page`, info.pages === 1, `${info.pages} page(s)`);
  }

  // Dark paper prints without a question: Print poster and Print set go straight to the browser dialog
  await seed(v4({ theme: { preset: 'wine', overrides: {}, monthColors: false } }));
  {
    await page.evaluate(() => {
      window.__prints = 0;
      window.__confirms = [];
      window.print = () => { window.__prints += 1; };
      window.confirm = (m) => { window.__confirms.push(m); return false; };
    });
    await openTab(page, 'Export');
    await page.click('button:has-text("Print poster")');
    await page.click('button:has-text("Print set")');
    const r = await page.evaluate(() => ({ prints: window.__prints, confirms: window.__confirms }));
    check('Wine print: both go to the print dialog without a confirm', r.prints === 2 && r.confirms.length === 0, JSON.stringify(r));
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  }
  await openTab(page, 'Style');
  check('Wine: dark paper note shown, Colour surfaces gone', (await page.locator('.theme-panel__note').isVisible()) && (await page.getByLabel('Colour surfaces').count()) === 0);

  // one sheet: no header band, and Colour per month makes each month a solid block
  await seed(v4({ theme: { preset: 'spectrum', overrides: {}, monthColors: true } }));
  {
    const look = await page.evaluate(() => {
      const probe = (css) => {
        const p = document.createElement('div');
        p.style.background = css;
        document.body.append(p);
        const c = getComputedStyle(p).backgroundColor;
        p.remove();
        return c;
      };
      const poster = document.querySelector('.poster');
      const v = (n) => getComputedStyle(poster).getPropertyValue(n).trim();
      const bg = (sel) => getComputedStyle(document.querySelector(sel)).backgroundColor;
      const jan = [...document.querySelectorAll('.year-grid__cell[data-date$="-01-05"], .year-grid__cell[data-date$="-01-06"]')].find((c) => !c.classList.contains('year-grid__cell--weekend'));
      const mar = [...document.querySelectorAll('.year-grid__cell[data-date$="-03-03"]')][0];
      const label = [...document.querySelectorAll('.year-grid__label--row')][0];
      const header = document.querySelector('.poster__header');
      const trim = document.querySelector('.poster__trim');
      return {
        jan: getComputedStyle(jan).backgroundColor, month1: probe(v('--month-1')),
        mar: getComputedStyle(mar).backgroundColor, month3: probe(v('--month-3')),
        label: getComputedStyle(label).backgroundColor, janInk: getComputedStyle(jan).color, monthInk: probe(v('--month-ink')),
        header: getComputedStyle(header).backgroundColor, trimImage: getComputedStyle(trim).backgroundImage, bleedless: bg('.poster__trim'),
      };
    });
    check('Colour per month: a weekday cell in January is month 1', look.jan === look.month1, `${look.jan} vs ${look.month1}`);
    check('Colour per month: a cell in March is month 3', look.mar === look.month3, `${look.mar} vs ${look.month3}`);
    check('Colour per month: the January label cell is month 1, text in the month ink', look.label === look.month1 && look.janInk === look.monthInk, JSON.stringify(look));
    check('no header band: the header is transparent and the trim has no gradient', look.header === 'rgba(0, 0, 0, 0)' && look.trimImage === 'none', JSON.stringify(look));
    await page.emulateMedia({ media: 'print' });
    const printed = await page.evaluate(() => {
      const jan = [...document.querySelectorAll('.year-grid__cell[data-date$="-01-05"], .year-grid__cell[data-date$="-01-06"]')].find((c) => !c.classList.contains('year-grid__cell--weekend'));
      return getComputedStyle(jan).backgroundColor;
    });
    check('Colour per month survives print', printed === look.month1, printed);
    await page.emulateMedia({ media: null });
    // weeks grid: both a January day and the rail take the month colour
    await seed(v4({ grid: 'weeks', theme: { preset: 'spectrum', overrides: {}, monthColors: true } }));
    const weeks = await page.evaluate(() => {
      const probe = (css) => {
        const p = document.createElement('div');
        p.style.background = css;
        document.body.append(p);
        const c = getComputedStyle(p).backgroundColor;
        p.remove();
        return c;
      };
      const v = (n) => getComputedStyle(document.querySelector('.poster')).getPropertyValue(n).trim();
      const day = [...document.querySelectorAll('.week-grid__cell[data-date$="-02-10"]')][0];
      return { day: getComputedStyle(day).backgroundColor, month2: probe(v('--month-2')) };
    });
    check('Colour per month (weeks): a February day is month 2', weeks.day === weeks.month2, `${weeks.day} vs ${weeks.month2}`);
  }

  // poster actions: tick a to-do on the poster, edit the title through the editor, reload (Review Focus 1)
  await seed(v4({ poster: { paper: 'A4', orientation: 'landscape' } }));
  await page.locator('.todo__check').first().click();
  await openTab(page, 'Poster');
  await page.fill(TITLE, 'Edited after tick');
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForSelector('.poster');
  const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), key);
  check('poster action: to-do stays done in storage after a title edit and reload', stored.todos?.some((t) => t.id === 't1' && t.done === true) && stored.title === 'Edited after tick', JSON.stringify(stored.todos));
  check('poster action: the checkbox is still ticked after reload', await page.locator('.todo__check').first().isChecked());

  // migration: a v3 seed gets the default blocks
  await seed(v3({}));
  const kinds = await page.$$eval('.poster__blocks .block', (els) => els.map((e) => e.className.replace('block block--', '')));
  check('v3 seed migrates to the default blocks (plan, notes, legend, right)',
    kinds.join() === 'plan,notes,legend' && (await count('.poster__blocks--right')) === 1, kinds.join());

  // paper readout under the zoom toolbar follows the paper setting and the bleed
  await seed(v4({ poster: { paper: 'A1', orientation: 'landscape' } }));
  const readoutText = () => page.textContent('.sheet-stage__paper');
  check('paper readout: A1 landscape', (await readoutText()) === 'A1 · 841 × 594 mm', await readoutText());
  await openTab(page, 'Poster');
  await page.check('[name=paper][value=A4]');
  check('paper readout updates on a paper change (A4)', (await readoutText()) === 'A4 · 297 × 210 mm', await readoutText());
  await openTab(page, 'Poster');
  await page.check('[name=orientation][value=portrait]');
  check('paper readout updates on an orientation change', (await readoutText()) === 'A4 · 210 × 297 mm', await readoutText());

  // migration: a real v4 doc (no blocks.lines) with the old Soft theme opens as v6: Sand, no surfaces
  const v4doc = v4({ theme: { preset: 'soft', overrides: {}, monthColors: false, surfaces: false } });
  v4doc.version = 4;
  delete v4doc.layout.blocks.lines;
  await seed(v4doc);
  check('v4 seed: Line spacing defaults to Normal', await page.locator('[name=lines][value=normal]').isChecked());
  check('v4 seed: Soft becomes Sand and Colour surfaces is gone', await page.locator('[name=theme-preset][value=sand]').isChecked() && (await page.getByLabel('Colour surfaces').count()) === 0);
  await openTab(page, 'Poster');
  await page.fill(TITLE, 'Migrated');
  await page.waitForTimeout(400);
  const migrated = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), key);
  check('v4 seed: saved back as version 8 with lines, Sand, no surfaces and the English short locale', migrated.version === 8 && migrated.locale?.lang === 'en' && migrated.locale?.weekdays === 'short' && migrated.locale?.months === 'short' && migrated.layout?.blocks?.lines === 'normal' && migrated.theme?.preset === 'sand' && !('surfaces' in migrated.theme), `v${migrated.version} ${migrated.layout?.blocks?.lines} ${JSON.stringify(migrated.theme)}`);

  // equal white space (phase 4b): trim -> title cap top, grid left, content right, content bottom, all within 0.5 mm of the margin
  for (const paper of ['A4', 'A1']) {
    for (const orientation of ['portrait', 'landscape']) {
      for (const [titleKind, title] of [['short', 'Year'], ['long', 'x'.repeat(120)]]) {
        for (const position of ['right', 'bottom']) {
          const label = `white space ${paper} ${orientation} ${titleKind} title, blocks ${position}`;
          await seed({ ...v4({ poster: { paper, orientation }, blocks: { position, size: 'm' } }), title });
          await page.emulateMedia({ media: 'print' });
          const gaps = await page.evaluate(([pageMm]) => {
            const box = (e) => e.getBoundingClientRect();
            const trim = box(document.querySelector('.poster__trim'));
            const grid = box(document.querySelector('.year-grid, .week-grid'));
            const blocks = document.querySelector('.poster__blocks');
            const b = blocks ? box(blocks) : grid;
            const mmPerPx = pageMm / trim.width;
            return {
              top: (box(document.querySelector('.poster__title')).top - trim.top) * mmPerPx,
              left: (grid.left - trim.left) * mmPerPx,
              right: (trim.right - Math.max(grid.right, b.right)) * mmPerPx,
              bottom: (trim.bottom - Math.max(grid.bottom, b.bottom)) * mmPerPx,
            };
          }, [sheetMm(paper, orientation)[0]]);
          await page.emulateMedia({ media: null });
          const off = Object.values(gaps).map((g) => Math.abs(g - 15));
          check(label, off.every((o) => o <= 0.5), Object.entries(gaps).map(([k, g]) => `${k} ${g.toFixed(2)}`).join(', '));
        }
      }
    }
  }
  await seed(v4({ poster: { paper: 'A1', orientation: 'landscape' } }));
  await page.screenshot({ path: `${OUT}/whitespace-a1-screen.png` });

  // final review fixes: weekend shade shows under a fill, and every to-do row fits whole
  for (const [media, label] of [[null, 'screen'], ['print', 'print']]) {
    await seed(v4({ poster: { paper: 'A1', orientation: 'landscape' } }));
    await page.emulateMedia({ media });
    const stripeColours = await page.evaluate(() => {
      const single = [...document.querySelectorAll('.year-grid__cell[data-date]')].filter((c) => {
        const s = c.querySelectorAll('.day-fill__stripe');
        return s.length === 1 && s[0].style.getPropertyValue('--mark-color').toLowerCase() === '#3a7ca5' && c.querySelector('.day-fill__wash') === null && !c.classList.contains('year-grid__cell--today');
      });
      const colour = (c) => getComputedStyle(c.querySelector('.day-fill__stripe')).backgroundColor;
      const weekend = single.find((c) => c.classList.contains('year-grid__cell--weekend'));
      const weekday = single.find((c) => !c.classList.contains('year-grid__cell--weekend'));
      return { weekend: weekend ? colour(weekend) : null, weekday: weekday ? colour(weekday) : null };
    });
    if (media === null) {
      const box = await page.evaluate(() => {
        const c = [...document.querySelectorAll('.year-grid__cell--weekend[data-date]')].find((e) => e.querySelector('.day-fill__stripe'));
        const r = c?.getBoundingClientRect();
        return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
      });
      if (box) await page.screenshot({ path: `${OUT}/fill-weekend-a1.png`, clip: { x: Math.max(0, box.x - box.w * 4), y: Math.max(0, box.y - box.h * 0.5), width: box.w * 9, height: box.h * 2 } });
    }
    await page.emulateMedia({ media: null });
    check(`weekend under a fill (${label}): the stripe is shaded differently from a weekday stripe`, stripeColours.weekend !== null && stripeColours.weekday !== null && stripeColours.weekend !== stripeColours.weekday, JSON.stringify(stripeColours));
  }
  for (const [name, posterOver, blocks] of [['A4 portrait bottom wide', { paper: 'A4', orientation: 'portrait' }, { position: 'bottom', size: 'm', lines: 'wide' }], ['A1 default', { paper: 'A1', orientation: 'landscape' }, { position: 'right', size: 'm' }]]) {
    for (const [media, label] of [[null, 'screen'], ['print', 'print']]) {
      await seed(v4({ poster: posterOver, blocks: { ...blocks, items: ['plan', 'todo', 'notes', 'legend'] } }));
      await page.emulateMedia({ media });
      const todo = await page.evaluate(() => {
        const block = document.querySelector('.block--todo').getBoundingClientRect();
        const inside = (e) => {
          const r = e.getBoundingClientRect();
          return r.top >= block.top - 0.5 && r.bottom <= block.bottom + 0.5;
        };
        const rows = [...document.querySelectorAll('.todo__row')];
        const boxes = [...document.querySelectorAll('.todo__box')];
        return { rows: rows.length, rowsIn: rows.every(inside), boxesIn: boxes.every(inside), blockBottom: Math.round(block.bottom), lastRowBottom: Math.round(rows.at(-1)?.getBoundingClientRect().bottom ?? 0) };
      });
      await page.emulateMedia({ media: null });
      check(`to-do rows ${name} (${label}): every row and box lies inside the block`, todo.rows > 0 && todo.rowsIn && todo.boxesIn, JSON.stringify(todo));
    }
  }

  // Capture host: the wallpaper hides editor-only UI like print does, but keeps today's highlight
  await seed(v4({ blocks: { position: 'right', size: 'm', items: ['plan', 'todo', 'notes', 'legend'] }, plan: { tracking: true } }));
  {
    const capture = await page.evaluate(() => {
      const visible = (e) => getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0;
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-100000px;top:0;';
      const clone = document.querySelector('.poster').cloneNode(true);
      clone.classList.add('poster--capture');
      host.append(clone);
      document.body.append(host);
      const out = {
        buttons: [...clone.querySelectorAll('button')].filter(visible).length,
        todoList: [...clone.querySelectorAll('.todo__list')].filter(visible).length,
        today: clone.querySelectorAll('.year-grid__cell--today').length > 0 && getComputedStyle(clone.querySelector('.year-grid__cell--today')).outlineStyle !== 'none',
      };
      host.remove();
      return out;
    });
    check('capture host: no visible button and no visible .todo__list', capture.buttons === 0 && capture.todoList === 0, JSON.stringify(capture));
    check("capture host: today's highlight is kept", capture.today, JSON.stringify(capture));
  }

  // PNG wallpaper: exact size, opaque, corners take the paper colour, the poster sits in the middle
  const wallpaper = async (label, file, pick) => {
    await openTab(page, 'Export');
    if (pick) await pick();
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('button:has-text("Download PNG")')]);
    const path = `${OUT}/${file}`;
    await download.saveAs(path);
    const bytes = readFileSync(path);
    const signature = bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
    const size = { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) };
    const paperColour = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.background = getComputedStyle(document.querySelector('.poster')).getPropertyValue('--color-paper').trim();
      document.body.append(probe);
      const rgb = getComputedStyle(probe).backgroundColor.match(/\d+/g).slice(0, 3).map(Number);
      probe.remove();
      return rgb;
    });
    const pixels = await page.evaluate(async (b64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${b64}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const at = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];
      return { corner: at(0, 0), far: at(image.width - 1, image.height - 1), centre: at(Math.floor(image.width / 2), Math.floor(image.height / 2)) };
    }, bytes.toString('base64'));
    return { label, path, signature, size, paperColour, ...pixels };
  };
  const wallpaperChecks = (r, w, h) => {
    const near = (px) => px[3] === 255 && px.slice(0, 3).every((v, i) => Math.abs(v - r.paperColour[i]) <= 2);
    check(`wallpaper ${r.label}: a PNG of exactly ${w}x${h}`, r.signature && r.size.w === w && r.size.h === h, JSON.stringify(r.size));
    check(`wallpaper ${r.label}: centre pixel is not transparent`, r.centre[3] === 255, JSON.stringify(r.centre));
    check(`wallpaper ${r.label}: corner pixels equal the paper colour`, near(r.corner) && near(r.far), `${JSON.stringify(r.corner)} ${JSON.stringify(r.far)} vs ${JSON.stringify(r.paperColour)}`);
  };
  for (const [preset, file] of [['paper', 'p5-wallpaper-1920.png'], ['wine', 'p5-wallpaper-wine-1920.png']]) {
    await seed(v4({ theme: { preset, overrides: {}, monthColors: false } }));
    wallpaperChecks(await wallpaper(preset, file), 1920, 1080);
  }
  await seed(v4({ theme: { preset: 'paper', overrides: {}, monthColors: false } }));
  await openTab(page, 'Export');
  await page.check('[name=wallpaperSize][value=custom]');
  await page.fill('[name=width]', '1000');
  await page.fill('[name=height]', '1000');
  wallpaperChecks(await wallpaper('custom 1000x1000', 'p5-wallpaper-custom.png'), 1000, 1000);

  for (const [w, h] of [[2560, 1440], [3840, 2160]]) {
    await seed(v4({ theme: { preset: 'paper', overrides: {}, monthColors: false } }));
    wallpaperChecks(await wallpaper(`preset ${w}x${h}`, `p5-wallpaper-${w}.png`, () => page.check(`[name=wallpaperSize][value="${w}x${h}"]`)), w, h);
  }

  // Colour per month on month sheets (Paper preset): each sheet is its month colour, text in the month ink, bleed included;
  // the cells don't repeat the ground; a PNG of March is March in the middle and at the corners.
  {
    const doc = v4({ poster: { period: { kind: 'month', index: 3 }, bleed: { enabled: true, mm: 3 } }, grid: 'weeks', theme: { preset: 'paper', overrides: {}, monthColors: false } });
    // a mark of every category in March, so the wallpaper shows them apart
    doc.events.push(ev('mv', 'range', 'Ski trip', 'vacation', { start: iso(3, 9), end: iso(3, 11) }), ev('me', 'day', 'Gig', 'event', { date: iso(3, 20) }));
    await seed(doc);
  }
  await openTab(page, 'Style');
  await page.locator('[name=theme-month-colors]').check();
  await page.waitForFunction(() => document.querySelectorAll('.sheet-stage .poster.month-ground--sheet').length === 12);
  {
    const sheets = await page.evaluate(() => {
      const rgb = (css) => {
        const p = document.createElement('div');
        p.style.color = css;
        document.body.append(p);
        const c = getComputedStyle(p).color;
        p.remove();
        return c;
      };
      return [...document.querySelectorAll('.sheet-stage .poster')].map((poster, i) => {
        const v = (n) => getComputedStyle(poster).getPropertyValue(n).trim();
        const month = rgb(v(`--month-${i + 1}`));
        const trim = poster.querySelector('.poster__trim');
        const bleed = poster.querySelector('.poster__bleed');
        const day = poster.querySelector('.week-grid__cell[data-date]:not(.week-grid__cell--weekend)');
        return {
          ok: getComputedStyle(trim).backgroundColor === month && getComputedStyle(bleed).backgroundColor === month
            && getComputedStyle(day).backgroundColor === month
            && getComputedStyle(poster.querySelector('.poster__title')).color === rgb(v('--month-ink'))
            && getComputedStyle(poster.querySelector('.poster__period-number')).color === rgb(v('--month-ink'))
            // block titles read in the month ink, or (a banded style) knocked out of a month-ink band in the month colour
            && (getComputedStyle(poster.querySelector('.block__title')).color === rgb(v('--month-ink'))
              || (getComputedStyle(poster.querySelector('.block__title')).backgroundColor === rgb(v('--month-ink')) && getComputedStyle(poster.querySelector('.block__title')).color === month)),
          banded: poster.querySelectorAll('.month-ground').length,
          month, trim: getComputedStyle(trim).backgroundColor,
        };
      });
    });
    check('Colour per month: 12 month sheets, each trim, bleed, day and header in its month colour and the month ink', sheets.length === 12 && sheets.every((s) => s.ok), JSON.stringify(sheets.filter((s) => !s.ok)));
    check('Colour per month: month sheet cells do not repeat the ground', sheets.every((s) => s.banded === 0), JSON.stringify(sheets.map((s) => s.banded)));
    check('Colour per month: the 12 sheets have 12 different colours', new Set(sheets.map((s) => s.trim)).size === 12, JSON.stringify(sheets.map((s) => s.trim)));
    // marks and legend on the March sheet: non-text contrast >= 3:1 against the month colour, one edge colour per category
    const marks = await page.evaluate(() => {
      // Any CSS colour (rgb() or the color(srgb ...) that color-mix computes to) through a canvas pixel.
      const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgbOf = (css) => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = '#000';
        ctx.fillStyle = css;
        ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
      };
      const lum = (css) => {
        const [r, g, b] = rgbOf(css).map((v) => {
          const c = v / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ratio = (a, b) => {
        const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
        return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
      };
      const poster = document.querySelector('.sheet-set__item--current .poster');
      const ground = getComputedStyle(poster.querySelector('.poster__trim')).backgroundColor;
      const edgeOf = (stripe) => {
        const colour = getComputedStyle(stripe).boxShadow.match(/(rgba?|color)\([^)]*\)/)?.[0];
        return colour ? `rgb(${rgbOf(colour).join(', ')})` : 'none';
      };
      // box-shadow computes to "<colour> 0px <y>px 0px 0px inset": the edge width is the second length.
      const edgeWidth = (stripe) => parseFloat(getComputedStyle(stripe).boxShadow.replace(/(rgba?|color)\([^)]*\)/, '').match(/[\d.]+px/g)?.[1] ?? '0');
      const stripes = [...poster.querySelectorAll('.day-fill__stripe:not(.day-fill__stripe--adventure)')];
      const edges = {};
      for (const s of stripes) edges[s.dataset.source + ':' + s.style.getPropertyValue('--mark-color')] = edgeOf(s);
      const swatches = [...poster.querySelectorAll('.legend__swatch:not(.legend__swatch--adventure)')].map((sw) => {
        const cs = getComputedStyle(sw);
        return { border: ratio(cs.borderTopColor, ground), fill: ratio(cs.backgroundColor, ground) };
      });
      const day = [...poster.querySelectorAll('.week-grid__cell[data-date]')].find((c) => c.querySelector('.day-fill__stripe'));
      return {
        ground, edges, swatches,
        edgeRatios: Object.values(edges).map((e) => (e === 'none' ? 0 : ratio(e, ground))),
        dayOnStripe: ratio(getComputedStyle(day.querySelector('.week-grid__day')).color, getComputedStyle(day.querySelector('.day-fill__stripe')).backgroundColor),
        edgePx: edgeWidth(day.querySelector('.day-fill__stripe')),
        dayClearsEdge: edgeWidth(day.querySelector('.day-fill__stripe')) > 0
          && day.querySelector('.week-grid__day').getBoundingClientRect().top >= day.querySelector('.day-fill__stripe').getBoundingClientRect().top + edgeWidth(day.querySelector('.day-fill__stripe')) * (document.querySelector('.sheet-set').getBoundingClientRect().width / document.querySelector('.sheet-set').offsetWidth) - 0.5,
      };
    });
    check('month sheet: every legend swatch border is >= 3:1 on the month colour', marks.swatches.length >= 3 && marks.swatches.every((s) => s.border >= 3), JSON.stringify(marks.swatches));
    check('month sheet: every legend swatch fill is >= 3:1 on the month colour', marks.swatches.every((s) => s.fill >= 3), JSON.stringify(marks.swatches));
    check('month sheet: marks of 3 categories have a solid edge >= 3:1 on the month colour', Object.keys(marks.edges).length >= 3 && marks.edgeRatios.every((r) => r >= 3), JSON.stringify(marks));
    check('month sheet: each category has its own edge colour', new Set(Object.values(marks.edges)).size === Object.keys(marks.edges).length, JSON.stringify(marks.edges));
    check('month sheet: the day number on a marked day is >= 4.5:1 and clears the edge', marks.dayOnStripe >= 4.5 && marks.dayClearsEdge, JSON.stringify(marks));
    await page.locator('button[aria-label="Show all sheets"]').click();
    await page.mouse.move(0, 0);
    const opacities = await page.evaluate(() => [...document.querySelectorAll('.sheet-set__item:not(.sheet-set__item--current)')].map((i) => getComputedStyle(i).opacity));
    check('overview with Colour per month: the 11 other sheets are not dimmed', opacities.length === 11 && opacities.every((o) => o === '1'), JSON.stringify(opacities));
    await page.locator('.sheet-stage').screenshot({ path: `${OUT}/p5c-month-colours.png` });
    await page.emulateMedia({ media: 'print' });
    const printed = await page.evaluate(() => {
      const poster = document.querySelector('.sheet-set__item--current .poster');
      return { trim: getComputedStyle(poster.querySelector('.poster__trim')).backgroundColor, bleed: getComputedStyle(poster.querySelector('.poster__bleed')).backgroundColor };
    });
    await page.emulateMedia({ media: null });
    check('Colour per month: the March sheet prints in March, bleed included', printed.trim === sheets[2].month && printed.bleed === sheets[2].month, JSON.stringify(printed));
    const march = await wallpaper('March sheet', 'p5c-wallpaper-march.png');
    const marchRgb = sheets[2].month.match(/\d+/g).map(Number);
    const near = (px) => px[3] === 255 && px.slice(0, 3).every((v, i) => Math.abs(v - marchRgb[i]) <= 2);
    check('wallpaper March sheet: the centre pixel is the March colour', near(march.centre), `${JSON.stringify(march.centre)} vs ${JSON.stringify(marchRgb)}`);
    check('wallpaper March sheet: the corners are the March colour', near(march.corner) && near(march.far), `${JSON.stringify(march.corner)} ${JSON.stringify(march.far)}`);
  }

  // Task 7 (5c): title styles and centred titles. Each style centred on A1 landscape; the title box never overflows the header.
  {
    const titled = (style, align, extra = {}) => {
      const base = v4({ poster: { paper: 'A1', orientation: 'landscape', ...extra.poster } });
      return { ...base, title: extra.title ?? 'My 2027 Wall Calendar', subtitle: 'Our year at a glance', theme: { preset: 'paper', overrides: {}, monthColors: false, title: { style, align } } };
    };
    const headerFit = () =>
      page.evaluate(async () => {
        await document.fonts.ready;
        const poster = document.querySelector('.sheet-set__item--current .poster') ?? document.querySelector('.poster');
        const rect = (e) => e.getBoundingClientRect();
        const header = poster.querySelector('.poster__header');
        const title = poster.querySelector('.poster__title');
        const h = rect(header);
        const t = rect(title);
        const range = document.createRange();
        range.selectNodeContents(title);
        const lineRects = [...range.getClientRects()];
        const lines = new Set(lineRects.map((r) => Math.round(r.top))).size;
        const textLeft = Math.min(...lineRects.map((r) => r.left));
        const textRight = Math.max(...lineRects.map((r) => r.right));
        const period = poster.querySelector('.poster__period');
        const p = period ? rect(period) : null;
        const subtitle = rect(poster.querySelector('.poster__subtitle'));
        const cs = getComputedStyle(title);
        return {
          family: cs.fontFamily.split(',')[0],
          inHeader: t.left >= h.left - 0.5 && t.right <= h.right + 0.5 && textLeft >= h.left - 0.5 && textRight <= h.right + 0.5,
          noScroll: title.scrollWidth <= title.clientWidth + 1 && header.scrollWidth <= header.clientWidth + 1 && header.scrollHeight <= header.clientHeight + 1,
          lines,
          centred: Math.abs((textLeft + textRight) / 2 - (h.left + h.right) / 2) <= 2,
          periodUnder: p === null || (p.top >= subtitle.bottom - 0.5 && p.bottom <= h.bottom + 0.5 && Math.abs((p.left + p.right) / 2 - (h.left + h.right) / 2) <= 2),
          fontLoaded: document.fonts.check(`${cs.fontWeight} 16px ${cs.fontFamily}`),
        };
      });
    const FAMILY = { tiles: 'Fredoka', editorial: 'Fraunces', graph: 'Jost', pop: 'Oswald' };
    for (const style of STYLE_IDS) {
      await seed(titled(style, 'center'));
      const m = await headerFit();
      await page.locator('.poster').first().screenshot({ path: `${OUT}/p5c-title-${style}.png` });
      check(`title ${style} centred A1: title box inside the header width, nothing overflows, at most 2 lines`, m.inHeader && m.noScroll && m.lines <= 2, JSON.stringify(m));
      check(`title ${style} centred A1: centred over the header`, m.centred, JSON.stringify(m));
      if (FAMILY[style]) check(`title ${style}: set in ${FAMILY[style]}, font loaded`, m.family.replace(/['"]/g, '') === FAMILY[style] && m.fontLoaded, JSON.stringify(m));
      // a long title and the period line under it (month numeral, quarter label) stay inside the header too.
      // Real wording: the width factors are averages for text; Serif keeps the typed case, so all-caps W runs are not its case.
      for (const [kind, period, title] of [
        ['month', { kind: 'month', index: 9 }, 'The Van den Berg family calendar: birthdays, trips and school'],
        ['quarter', { kind: 'quarter', index: 1 }, 'Our big family wall calendar for the whole year with birthdays, trips, school and sport'],
      ]) {
        await seed(titled(style, 'center', { title, poster: { period } }));
        const long = await headerFit();
        check(`title ${style} centred A1 ${kind}: long title inside the header, period line centred under the subtitle`, long.inHeader && long.noScroll && long.lines <= 2 && long.periodUnder, JSON.stringify(long));
      }
    }
    // A4 portrait, 30-char Chunky title: two lines at most, left and centred
    for (const align of ['left', 'center']) {
      await seed(titled('tiles', align, { title: 'The Big Family Calendar 2027!!', poster: { paper: 'A4', orientation: 'portrait', period: { kind: 'month', index: 3 } } }));
      const m = await headerFit();
      check(`title tiles A4 portrait ${align}: 30 chars in at most 2 lines inside the header`, m.inHeader && m.noScroll && m.lines <= 2, JSON.stringify(m));
    }
    await page.locator('.poster').first().screenshot({ path: `${OUT}/p5c-title-tiles-a4-month.png` });
    // all-caps Serif keeps the typed case: it is fitted at the capitals width, so the header never clips the numeral or subtitle
    for (const title of ['A'.repeat(60), 'THE JANSSENS FAMILY CALENDAR WITH BIRTHDAYS, TRIPS AND SCHOOL']) {
      for (const align of ['center', 'left']) {
        await seed(titled('editorial', align, { title, poster: { period: { kind: 'month', index: 9 } } }));
        const m = await page.evaluate(async () => {
          await document.fonts.ready;
          const poster = document.querySelector('.sheet-set__item--current .poster') ?? document.querySelector('.poster');
          const header = poster.querySelector('.poster__header');
          const h = header.getBoundingClientRect();
          const inside = (sel) => {
            const r = poster.querySelector(sel).getBoundingClientRect();
            return r.bottom <= h.bottom + 0.5 && r.right <= h.right + 0.5;
          };
          return { numeral: inside('.poster__period-number'), name: inside('.poster__period-name'), subtitle: inside('.poster__subtitle'), noScroll: header.scrollHeight <= header.clientHeight + 1 };
        });
        check(`title editorial all caps (${title.length} chars) A1 month ${align}: header keeps the numeral and subtitle whole`, m.numeral && m.name && m.subtitle && m.noScroll, JSON.stringify(m));
      }
    }
    await page.locator('.poster').first().screenshot({ path: `${OUT}/p5c-title-editorial-caps-month.png` });

    // the Style tab: Title section, choices emit theme.title only, labels fit their cards
    await seed(titled('swiss', 'left'));
    await openTab(page, 'Style');
    await page.locator('#choice-title-align-center').check({ force: true });
    await page.locator('#choice-style-editorial').check({ force: true });
    await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k) ?? '{}').theme?.title?.style === 'editorial', key);
    const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).theme, key);
    check('Style tab: Title choices store theme.title, the rest of the theme unchanged', JSON.stringify(stored.title) === JSON.stringify({ style: 'editorial', align: 'center' }) && stored.preset === 'paper' && stored.monthColors === false && Object.keys(stored.overrides).length === 0, JSON.stringify(stored));
    check('Style tab: the poster follows (editorial, centred)', await page.evaluate(() => {
      const poster = document.querySelector('.poster');
      return poster.dataset.style === 'editorial' && poster.classList.contains('poster--title-center');
    }));
    const panel = await page.evaluate(() => {
      const labels = [...document.querySelectorAll('.style-panel .choice__label, .style-panel__title .choice__label')];
      return { count: labels.length, overflow: labels.filter((l) => l.scrollWidth > l.clientWidth + 1).map((l) => l.textContent) };
    });
    check('Style tab: the 6 style cards and the 2 title positions fit their boxes', panel.count === 8 && panel.overflow.length === 0, JSON.stringify(panel));
    await page.locator('.style-panel').screenshot({ path: `${OUT}/p5c-title-panel.png` });
    // print waits for the title face: at window.print() the font is in
    await page.evaluate(() => {
      window.__titleFontAtPrint = null;
      window.print = () => { window.__titleFontAtPrint = document.fonts.check(`italic 300 16px Fraunces`); };
    });
    await openTab(page, 'Export');
    await page.click('button:has-text("Print poster")');
    await page.waitForFunction(() => window.__titleFontAtPrint !== null);
    check('print: the title face is loaded when window.print() runs', await page.evaluate(() => window.__titleFontAtPrint === true));
  }

  // r6: every grid cell closed on all four sides, each edge drawn exactly once (by the cell or the visible neighbour across it).
  // The border model follows the sheet style (bold styles):
  // - 'closed' (Swiss, Brutal, Graph, Pop): every side of every cell, label and corner is drawn exactly once.
  // - 'across' (Editorial): an open grid ruled only across, so the sides along the rules (the day columns of the months
  //   grid, the weekday columns of a week grid) are deliberately open; the ruled sides must still be closed, never doubled.
  // - 'tiles' (Tiles): every cell is a rounded tile with an open gutter around it, so no cell draws a line at all; the
  //   gutter (grid gap) and the rounding are checked instead.
  {
    const edges = (mode = 'closed') => page.evaluate((mode) => {
      const poster = document.querySelector('.sheet-set__item--current .poster') ?? document.querySelector('.poster');
      const root = poster.querySelector('.year-grid, .week-grid');
      const ruled = root.matches('.year-grid--landscape, .week-grid--portrait') ? ['top', 'bottom'] : ['left', 'right'];
      const items = [...root.querySelectorAll('.year-grid__corner, .year-grid__label, .year-grid__cell, .week-grid__corner, .week-grid__label, .week-grid__rail, .week-grid__cell, .week-grid__blank')];
      const hidden = (e) => e.matches('.year-grid__cell--empty, .week-grid__cell--outside, .week-grid__blank');
      const OPP = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' };
      const drawn = (e, side) => {
        const cs = getComputedStyle(e);
        const c = cs[`border-${side}-color`];
        return parseFloat(cs[`border-${side}-width`]) > 0 && cs[`border-${side}-style`] !== 'none' && c !== 'transparent' && !/,\s*0\)$/.test(c);
      };
      const boxes = items.map((e) => ({ e, r: e.getBoundingClientRect() }));
      if (mode === 'tiles') {
        const visible = boxes.filter(({ e }) => !hidden(e));
        const lined = visible.filter(({ e }) => ['top', 'right', 'bottom', 'left'].some((side) => drawn(e, side))).map(({ e }) => e.className.split(' ')[0]);
        const square = visible.filter(({ e }) => parseFloat(getComputedStyle(e).borderTopLeftRadius) <= 0).map(({ e }) => e.className.split(' ')[0]);
        const grids = [...root.querySelectorAll('.year-grid, .week-grid__segment')].concat(root.matches('.year-grid') ? [root] : []);
        const gutter = Math.min(...grids.map((g) => parseFloat(getComputedStyle(g).rowGap)), ...grids.map((g) => parseFloat(getComputedStyle(g).columnGap)));
        return { items: boxes.length, gapCount: 0, doubleCount: 0, lined: lined.slice(0, 5), linedCount: lined.length, squareCount: square.length, gutter };
      }
      const at = (x, y, self) => boxes.find((b) => b.e !== self && x > b.r.left && x < b.r.right && y > b.r.top && y < b.r.bottom);
      const gaps = [];
      const doubles = [];
      for (const { e, r } of boxes) {
        if (hidden(e)) continue;
        const cx = (r.left + r.right) / 2;
        const cy = (r.top + r.bottom) / 2;
        const probe = { top: [cx, r.top - 0.75], bottom: [cx, r.bottom + 0.75], left: [r.left - 0.75, cy], right: [r.right + 0.75, cy] };
        for (const side of Object.keys(OPP)) {
          const n = at(...probe[side], e);
          const mine = drawn(e, side);
          const theirs = n && !hidden(n.e) ? drawn(n.e, OPP[side]) : false;
          const label = `${e.dataset.date ?? e.textContent.trim().slice(0, 6)} ${e.className.split(' ')[0]} ${side}`;
          if (!mine && !theirs && (mode === 'closed' || ruled.includes(side))) gaps.push(label);
          if (mine && theirs) doubles.push(label);
        }
      }
      return { items: boxes.length, gaps: gaps.slice(0, 5), gapCount: gaps.length, doubles: doubles.slice(0, 5), doubleCount: doubles.length };
    }, mode);
    for (const paper of ['A4', 'A1']) {
      for (const orientation of ['landscape', 'portrait']) {
        for (const grid of ['months', 'weeks']) {
          for (const period of [{ kind: 'year' }, { kind: 'half', index: 1 }, { kind: 'third', index: 2 }, { kind: 'quarter', index: 1 }, { kind: 'month', index: 2 }]) {
            if (period.kind === 'month' && grid === 'months') continue;
            const d = v4({ grid, poster: { paper, orientation, period } });
            d.theme = { preset: 'spectrum', overrides: {}, monthColors: paper === 'A1' };
            await seed(d);
            const m = await edges();
            check(`borders ${paper} ${orientation} ${grid} ${period.kind}: every cell, label and corner closed on four sides, no doubled line`, m.items > 0 && m.gapCount === 0 && m.doubleCount === 0, JSON.stringify(m));
          }
        }
      }
    }
    // every sheet style keeps its border model (see edges above): closed, ruled across (Editorial) or tiles (Tiles)
    const MODEL = { editorial: 'across', tiles: 'tiles' };
    for (const style of STYLE_IDS) {
      for (const [paper, orientation, grid, period] of [['A4', 'landscape', 'months', { kind: 'year' }], ['A1', 'portrait', 'weeks', { kind: 'quarter', index: 1 }], ['A3', 'portrait', 'weeks', { kind: 'month', index: 2 }], ['A2', 'landscape', 'weeks', { kind: 'half', index: 2 }]]) {
        const d = v4({ grid, poster: { paper, orientation, period } });
        d.theme = { preset: 'paper', overrides: {}, monthColors: paper === 'A1', title: { style, align: 'left' } };
        await seed(d);
        const mode = MODEL[style] ?? 'closed';
        const m = await edges(mode);
        if (mode === 'tiles') {
          check(`borders ${style} ${paper} ${orientation} ${grid} ${period.kind}: open tiles, every one rounded, no line, an open gutter between them`, m.items > 0 && m.linedCount === 0 && m.squareCount === 0 && m.gutter > 0, JSON.stringify(m));
        } else {
          check(`borders ${style} ${paper} ${orientation} ${grid} ${period.kind}: ${mode === 'across' ? 'every ruled side closed (the open grid), ' : 'every cell, label and corner closed on four sides, '}no doubled line`, m.items > 0 && m.gapCount === 0 && m.doubleCount === 0, JSON.stringify(m));
        }
      }
    }
    // the corner of the months grid draws its right and bottom lines (the "Date" corner the owner saw open)
    await seed(v4({ poster: { paper: 'A4', orientation: 'landscape' } }));
    const corner = await page.evaluate(() => {
      const el = document.querySelector('.sheet-set__item--current .year-grid__corner') ?? document.querySelector('.year-grid__corner');
      const cs = getComputedStyle(el);
      return { style: el.closest('.poster').dataset.style, widths: ['Top', 'Right', 'Bottom', 'Left'].map((s) => parseFloat(cs[`border${s}Width`])) };
    });
    // Editorial rules only across: the corner keeps its top and bottom rules, its sides are open like the day columns.
    check('months grid corner: a line on all four sides (Editorial: top and bottom)', corner.style === 'editorial' ? corner.widths[0] > 0 && corner.widths[2] > 0 : corner.widths.every((w) => w > 0), JSON.stringify(corner));
  }

  // public holidays carry the style's mark (no hatch) and are always named (readable size, two lines at most); the legend
  // explains the weekend and shows the same holiday mark
  {
    for (const [paper, orientation, grid] of [['A4', 'landscape', 'months'], ['A1', 'landscape', 'months'], ['A4', 'portrait', 'weeks']]) {
      await seed(v4({ grid, poster: { paper, orientation } }));
      const h = await page.evaluate((date) => {
        const poster = document.querySelector('.sheet-set__item--current .poster') ?? document.querySelector('.poster');
        const c = poster.querySelector(`[data-date="${date}"]`);
        const stripe = c.querySelector('.day-fill__stripe--holiday');
        const label = c.querySelector('.day-marks__label');
        const cs = getComputedStyle(label);
        const lh = parseFloat(cs.lineHeight);
        const lr = label.getBoundingClientRect();
        const cr = c.getBoundingClientRect();
        return {
          marked: !!stripe && (() => {
            const h = window.__holidayLook(c);
            return h !== null && (h.band || h.glyph !== null) && !h.hatch;
          })(),
          named: label.classList.contains('day-marks__label--holiday') && label.textContent.startsWith('Belgian National Day') && cs.display !== 'none',
          fontOk: parseFloat(cs.fontSize) >= (2.2 * 96) / 25.4 - 0.05,
          lines: Math.round(label.clientHeight / lh),
          inside: lr.top >= cr.top - 0.5 && lr.bottom <= cr.bottom + 0.5 && lr.left >= cr.left - 0.5 && lr.right <= cr.right + 0.5,
        };
      }, iso(7, 21));
      check(`public holiday ${paper} ${orientation} ${grid}: the style's mark (no hatch), named first at 2.2 mm or more, at most 2 lines, inside the cell`, h.marked && h.named && h.fontOk && h.lines <= 2 && h.inside, JSON.stringify(h));
    }
    for (const [lang, word] of [['en', 'Weekend'], ['nl', 'Weekend'], ['fr', 'Week-end'], ['de', 'Wochenende']]) {
      await seed({ ...v4({ poster: { paper: 'A3', orientation: 'landscape' } }), locale: { lang, weekdays: 'short', months: 'short' } });
      const l = await page.evaluate(() => {
        const poster = document.querySelector('.sheet-set__item--current .poster') ?? document.querySelector('.poster');
        const items = [...poster.querySelectorAll('.legend__item')];
        const weekend = items.find((i) => i.querySelector('.legend__swatch--weekend'));
        const holiday = items.find((i) => i.querySelector('.legend__swatch--holiday'));
        const cell = poster.querySelector('.year-grid__cell--weekend:not(:has(.day-fill))');
        return {
          name: weekend?.textContent,
          swatch: weekend ? getComputedStyle(weekend.querySelector('.legend__swatch')).backgroundColor : null,
          cell: cell ? getComputedStyle(cell).backgroundColor : null,
          holiday: holiday ? window.__holidayLook(poster) : null,
        };
      });
      const same = l.holiday !== null && l.holiday.colour === l.holiday.swatchColour && l.holiday.shape === l.holiday.swatchShape;
      check(`legend ${lang}: "${word}" entry in the weekend shade, public-holiday swatch the same mark as the days`, l.name === word && l.swatch === l.cell && same, JSON.stringify(l));
    }
    await page.locator('.block--legend').first().screenshot({ path: `${OUT}/r6-legend.png` });
  }

  // r6: no title style clips its title or period label: the text's line boxes (accents, ascenders, descenders) stay inside the
  // title's clip (its box plus overflow-clip-margin) and inside the trim, for every style, paper, orientation and period kind
  for (const style of STYLE_IDS) {
    const bad = [];
    for (const paper of ['A4', 'A3', 'A2', 'A1']) {
      for (const orientation of ['portrait', 'landscape']) {
        for (const period of [{ kind: 'year' }, { kind: 'quarter', index: 1 }, { kind: 'month', index: 2 }]) {
          for (const align of ['left', 'center']) {
            await seed({ ...v4({ poster: { paper, orientation, period } }), title: 'Février 2027 — Famille Ågjy', locale: { lang: 'fr', weekdays: 'short', months: 'long' }, theme: { preset: 'paper', overrides: {}, monthColors: false, title: { style, align } } });
            const over = await page.evaluate(async () => {
              await document.fonts.ready;
              const poster = document.querySelector('.sheet-set__item--current .poster') ?? document.querySelector('.poster');
              const trim = poster.querySelector('.poster__trim').getBoundingClientRect();
              const out = [];
              for (const el of poster.querySelectorAll('.poster__title, .poster__period-number, .poster__period-name, .poster__period:not(.poster__period--month)')) {
                const range = document.createRange();
                range.selectNodeContents(el);
                const rects = [...range.getClientRects()];
                const top = Math.min(...rects.map((r) => r.top));
                const bottom = Math.max(...rects.map((r) => r.bottom));
                const box = el.getBoundingClientRect();
                const title = el.classList.contains('poster__title');
                const scale = box.width / el.offsetWidth || 1;
                const margin = title ? (parseFloat(getComputedStyle(el).overflowClipMargin) || 0) * scale : Infinity;
                const clipTop = Math.max(box.top - margin, trim.top);
                const clipBottom = Math.min(box.bottom + margin, trim.bottom);
                if (top < clipTop - 0.5 || bottom > clipBottom + 0.5) out.push(`${el.className} ${Math.round(clipTop - top)}/${Math.round(bottom - clipBottom)}`);
              }
              return out;
            });
            for (const o of over) bad.push(`${paper} ${orientation} ${period.kind} ${align}: ${o}`);
          }
        }
      }
    }
    check(`title ${style}: title and period label never clipped (all papers, orientations, periods, alignments; "Février", "Å", descenders)`, bad.length === 0, bad.slice(0, 4).join('; '));
  }

  // r6t6: each sheet style designs the whole sheet. Its distinguishing properties are applied (type, lines, frame, header,
  // block titles, swatches), its public-holiday mark and the Weekend legend match, marker cells stay empty paper, nothing is below
  // 2.2 mm, and print shows what the screen shows.
  {
    const FACE = { swiss: 'Helvetica Neue', brutal: 'JetBrains Mono', tiles: 'Fredoka', editorial: 'Fraunces', graph: 'Jost', pop: 'Oswald' };
    const looks = {};
    const probeLook = () =>
      page.evaluate(async () => {
        await document.fonts.ready;
        const poster = document.querySelector('.sheet-set__item--current .poster') ?? document.querySelector('.poster');
        const cs = (sel, pseudo) => {
          const e = poster.querySelector(sel);
          return e ? getComputedStyle(e, pseudo) : null;
        };
        const family = (sel) => cs(sel)?.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
        const grid = poster.querySelector('.year-grid, .week-grid');
        const frame = getComputedStyle(grid, '::after');
        const date = cs('.year-grid__label--date');
        const month = cs('.year-grid__label--month');
        const cell = cs('.year-grid__cell:not(.year-grid__cell--empty)');
        const title = cs('.block__title');
        const swatch = poster.querySelector('.legend__swatch:not(.legend__swatch--weekend)');
        const sw = swatch.getBoundingClientRect();
        const trim = getComputedStyle(poster.querySelector('.poster__trim')).backgroundColor;
        // A plain weekday with no mark, not today: empty paper for the marker.
        const plain = [...poster.querySelectorAll('.year-grid__cell[data-date]:not(.year-grid__cell--weekend):not(.year-grid__cell--today)')].find((c) => !c.querySelector('.day-fill'));
        const small = [...poster.querySelectorAll('.year-grid__label, .year-grid__weekday, .year-grid__corner, .legend__item, .block__title, .day-marks__label--holiday')]
          .filter((e) => e.textContent.trim() !== '' && getComputedStyle(e).display !== 'none')
          .filter((e) => parseFloat(getComputedStyle(e).fontSize) < (2.2 * 96) / 25.4 - 0.05)
          .map((e) => `${e.className.split(' ')[0]} ${getComputedStyle(e).fontSize}`);
        const items = [...poster.querySelectorAll('.legend__item')];
        const weekend = items.find((i) => i.querySelector('.legend__swatch--weekend'));
        const holiday = items.find((i) => i.querySelector('.legend__swatch--holiday'));
        const weekendCell = poster.querySelector('.year-grid__cell--weekend:not(:has(.day-fill))');
        // Text contrast of any CSS colour pair (rgb() or the color(srgb ...) that color-mix computes to), via a canvas pixel.
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const lum = (css) => {
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = '#000';
          ctx.fillStyle = css;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => {
            const c = v / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const contrastOf = (a, b) => {
          const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
          return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
        };
        return {
          style: poster.dataset.style,
          titleFace: family('.poster__title'),
          monthFace: family('.year-grid__label--month'),
          dateFace: family('.year-grid__label--date'),
          legendFace: family('.legend__item'),
          monthItalic: month.fontStyle,
          lineStyle: cell.borderRightStyle,
          lineWidth: parseFloat(cell.borderRightWidth),
          frameWidth: parseFloat(frame.borderTopWidth),
          frameStyle: frame.borderTopStyle,
          radius: parseFloat(getComputedStyle(grid).borderTopLeftRadius),
          dateBg: date.backgroundColor,
          dateColor: date.color,
          dateContrast: contrastOf(date.color, date.backgroundColor),
          dateRule: parseFloat(date.borderBottomWidth),
          ink: getComputedStyle(poster).color,
          blockBg: title.backgroundColor,
          blockRadius: parseFloat(title.borderTopLeftRadius),
          blockCase: title.textTransform,
          // a heavy rule is a border or an inset shadow along the bottom (the box keeps its height)
          blockRule: Math.max(parseFloat(title.borderBottomWidth), Math.abs(parseFloat((title.boxShadow.match(/-?[\d.]+px/g) ?? [])[1] ?? '0'))),
          swatchRadius: getComputedStyle(swatch).borderTopLeftRadius,
          swatchRatio: sw.width / sw.height,
          plainCell: plain ? { bg: getComputedStyle(plain).backgroundColor, text: plain.textContent.trim().length } : null,
          trim,
          small,
          legendWeekend: weekend ? getComputedStyle(weekend.querySelector('.legend__swatch')).backgroundColor === (weekendCell ? getComputedStyle(weekendCell).backgroundColor : '') : false,
          holiday: holiday ? window.__holidayLook(poster) : null,
          weekendBg: weekendCell ? getComputedStyle(weekendCell).backgroundColor : null,
          holidayTint: (() => {
            const h = holiday ? window.__holidayLook(poster) : null;
            return h && h.ground ? contrastOf(h.ground, trim) : null;
          })(),
          titleColor: cs('.poster__title').color,
          titleBg: cs('.poster__title').backgroundColor,
          titleStroke: parseFloat(cs('.poster__title').webkitTextStrokeWidth) || 0,
          titleSize: parseFloat(cs('.poster__title').fontSize),
          titleItalic: cs('.poster__title').fontStyle,
          accent: getComputedStyle(poster).getPropertyValue('--color-accent').trim(),
          dateRuleColor: date.borderBottomColor,
          monthBg: month.backgroundColor,
          monthNumber: cs('.year-grid__label--month', '::before')?.content ?? 'none',
          gridGap: parseFloat(getComputedStyle(grid).columnGap) || 0,
          cellRadius: parseFloat(cell.borderTopLeftRadius),
          cellImage: cell.backgroundImage,
          cellLeft: parseFloat(cell.borderRightWidth),
          cellBottom: parseFloat(cell.borderBottomWidth),
          registration: getComputedStyle(poster.querySelector('.poster__trim'), '::before').content !== 'none',
          shapes: getComputedStyle(poster.querySelector('.poster__header'), '::after').content !== 'none',
        };
      });
    for (const style of STYLE_IDS) {
      for (const [paper, orientation] of [['A1', 'landscape'], ['A4', 'portrait']]) {
        const d = v4({ poster: { paper, orientation } });
        d.theme = { preset: 'paper', overrides: {}, monthColors: false, title: { style, align: 'left' } };
        await seed(d);
        const m = await probeLook();
        if (paper === 'A1') looks[style] = m;
        check(`style ${style} ${paper}: data-style set, title, month names, dates and legend in ${FACE[style]}`, m.style === style && [m.titleFace, m.monthFace, m.dateFace, m.legendFace].every((f) => f === FACE[style]), JSON.stringify(m));
        const h = m.holiday;
        check(`style ${style} ${paper}: public holidays carry the style's mark (a band or a glyph, no hatch), the legend swatch the same colour and shape, apart from the weekend; Weekend in the legend`,
          h !== null && (h.band || h.glyph !== null) && !h.hatch && h.colour !== null && h.colour === h.swatchColour && h.shape === h.swatchShape && h.colour !== m.weekendBg && m.legendWeekend, JSON.stringify({ h, weekendBg: m.weekendBg, legendWeekend: m.legendWeekend }));
        check(`style ${style} ${paper}: a public holiday stays writable (its ground at most a breath of colour over the paper)`, m.holidayTint !== null && m.holidayTint <= 1.3, String(m.holidayTint));
        check(`style ${style} ${paper}: no grid, legend or block-title text below 2.2 mm`, m.small.length === 0, m.small.slice(0, 5).join('; '));
        check(`style ${style} ${paper}: a plain weekday cell is empty paper (light enough to write on)`, m.plainCell !== null && m.plainCell.bg === m.trim && m.plainCell.text <= 2, JSON.stringify(m.plainCell));
        // print shows exactly what the screen shows
        await page.emulateMedia({ media: 'print' });
        const printed = await probeLook();
        await page.emulateMedia({ media: 'screen' });
        const keys = ['monthFace', 'dateFace', 'monthItalic', 'lineStyle', 'lineWidth', 'frameWidth', 'frameStyle', 'radius', 'dateBg', 'dateRule', 'blockBg', 'blockRadius', 'swatchRadius'];
        check(`style ${style} ${paper}: print matches the screen (type, lines, frame, header, block titles, swatches)`, keys.every((k) => printed[k] === m[k]), JSON.stringify(keys.filter((k) => printed[k] !== m[k]).map((k) => [k, m[k], printed[k]])));
      }
    }
    const L = looks;
    check('styles: the six set month names in six different faces', new Set(STYLE_IDS.map((s) => L[s].monthFace)).size === 6, JSON.stringify(STYLE_IDS.map((s) => L[s].monthFace)));
    // Each bold concept shows its signature on the A1 year (default colours): told apart across the room.
    check('style Swiss: a huge title (at least 3x the 20 mm step), one accent bar under the date header, big month numbers',
      L.swiss.titleSize >= (3 * 20 * 96) / 25.4 && L.swiss.dateRule >= 2 * L.swiss.lineWidth && L.swiss.dateRuleColor !== L.swiss.ink && L.swiss.monthNumber.includes('01') && L.swiss.frameWidth === 0, JSON.stringify(L.swiss));
    check('style Brutal: the title knocked out of an ink block, an inverted date header, a heavy frame over a full-ink grid',
      L.brutal.titleBg === L.brutal.ink && L.brutal.dateBg === L.brutal.ink && L.brutal.frameWidth >= 3 * L.brutal.lineWidth && L.brutal.blockBg === L.brutal.ink, JSON.stringify(L.brutal));
    check('style Tiles: rounded tiles with an open gutter, no lines, the title in the accent, pill block titles',
      L.tiles.gridGap > 0 && L.tiles.cellRadius > 0 && L.tiles.titleColor !== L.tiles.ink && L.tiles.blockRadius > 0, JSON.stringify(L.tiles));
    check('style Editorial: an italic title and month names, an open grid ruled only across (no day side lines), spaced caps block titles',
      L.editorial.titleItalic === 'italic' && L.editorial.monthItalic === 'italic' && L.editorial.cellLeft === 0 && L.editorial.cellBottom > 0 && L.editorial.blockCase === 'uppercase', JSON.stringify(L.editorial));
    check('style Graph: the title in outline, graph paper in the days, accent lines, registration marks',
      L.graph.titleStroke > 0 && L.graph.cellImage.includes('linear-gradient') && L.graph.registration, JSON.stringify(L.graph));
    check('style Pop: each month name on a colour block (not the paper), shapes beside the title, accent block titles',
      L.pop.monthBg !== L.pop.trim && L.pop.monthBg !== L.pop.ink && L.pop.shapes && L.pop.blockBg !== L.pop.ink && L.pop.blockBg !== 'rgba(0, 0, 0, 0)', JSON.stringify(L.pop));
    // the Style tab picker: six radio cards, each a miniature in its own type, cell shape and holiday mark
    await openTab(page, 'Style');
    const picker = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.style-panel input[name=style] + .choice__label')];
      return {
        radios: document.querySelectorAll('.style-panel input[type=radio][name=style]').length,
        selects: document.querySelectorAll('.style-panel select').length,
        faces: cards.map((c) => getComputedStyle(c.querySelector('.style-swatch__title')).fontFamily.split(',')[0].replace(/['"]/g, '')),
        gaps: cards.map((c) => parseFloat(getComputedStyle(c.querySelector('.style-swatch__grid')).columnGap) || 0),
        holiday: cards.map((c) => getComputedStyle(c.querySelector('.style-swatch__cell--holiday'), '::after').content !== 'none'),
        overflow: cards.filter((c) => c.scrollWidth > c.clientWidth + 1).length,
      };
    });
    check('Style picker: six radio cards (no select), each "2027" in its own face, Tiles with gaps, every card with its holiday mark, nothing overflows',
      picker.radios === 6 && picker.selects === 0 && new Set(picker.faces).size === 6 && picker.gaps[2] > 0 && picker.holiday.every(Boolean) && picker.overflow === 0, JSON.stringify(picker));
    await page.locator('.style-panel').screenshot({ path: `${OUT}/bold-check-picker.png` });
  }

  // r6t4: "See it on your wall" draws the room to scale (person 175 cm, sofa 210 cm, poster centre at 150 cm), keeps the
  // document's paper while trying another, and Escape closes it with focus back on its button
  {
    await seed(v4({ poster: { paper: 'A1', orientation: 'portrait' } }));
    await openTab(page, 'Export');
    const opener = page.getByRole('button', { name: 'See it on your wall' });
    await opener.click();
    await page.waitForSelector('dialog.wall[open]');
    await page.waitForTimeout(800); // the camera move (if motion is allowed) has settled
    const scale = async () => page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const u = r('.wall__scene').width / 420;
      const floor = r('.wall__wall').bottom;
      const sheet = r('.wall__sheet');
      const poster = document.querySelector('.wall__sheet > .poster').getBoundingClientRect();
      return { personCm: r('.wall__person').height / u, sofaCm: r('.wall__sofa').width / u, wCm: sheet.width / u, hCm: sheet.height / u,
        centreCm: (floor - (sheet.top + sheet.bottom) / 2) / u, fill: poster.width / sheet.width };
    });
    const a1 = await scale();
    const near = (a, b) => Math.abs(a - b) <= 0.6;
    check('wall mockup A1 portrait: person 175 cm, sofa 210 cm, sheet 59.4 x 84.1 cm, centre at 150 cm, live sheet fills the frame',
      near(a1.personCm, 175) && near(a1.sofaCm, 210) && near(a1.wCm, 59.4) && near(a1.hCm, 84.1) && near(a1.centreCm, 150) && Math.abs(a1.fill - 1) < 0.01, JSON.stringify(a1));
    await page.check('#choice-wall-paper-A4', { force: true });
    const a4 = await scale();
    const paper = await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('yearwall:doc:')))).poster.paper);
    check('wall mockup A4 try: sheet 21 x 29.7 cm, the document stays A1', near(a4.wCm, 21) && near(a4.hCm, 29.7) && paper === 'A1' && Math.abs(a4.fill - 1) < 0.01, JSON.stringify({ ...a4, paper }));
    // The stage behind the modal does not zoom on its shortcuts; Tab stays inside the dialog.
    const zoomBefore = await page.textContent('.zoom-controls__readout');
    for (const key of ['+', '1', 'a']) await page.keyboard.press(key);
    const zoomAfter = await page.textContent('.zoom-controls__readout');
    check('wall mockup: + 1 a do not zoom the stage behind the dialog', zoomBefore === zoomAfter, `${zoomBefore} -> ${zoomAfter}`);
    let outside = 0;
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press(i % 2 ? 'Shift+Tab' : 'Tab');
      await page.keyboard.press('Tab');
      // The modal keeps the page inert: focus may pass to the browser itself (body), never to the editor behind.
      if (!(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest('dialog.wall')))) outside++;
    }
    check('wall mockup: Tab and Shift+Tab never reach the page behind the dialog', outside === 0, `${outside} presses left it`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('dialog.wall') === null, null, { timeout: 2000 }).catch(() => {});
    const closed = await page.evaluate(() => ({ open: document.querySelectorAll('dialog.wall').length, focus: document.activeElement?.textContent }));
    check('wall mockup: Escape closes and focus returns to its button', closed.open === 0 && closed.focus === 'See it on your wall', JSON.stringify(closed));
  }

  // r6t4: grid text read from the sofa. On A2 and A1 every style's date numerals, month and weekday names, block titles and
  // legend have capitals of 4 mm or more (font size x the face's cap height); on A4 nothing is under 2.2 mm.
  {
    const capRatio = { swiss: 0.688, brutal: 0.73, tiles: 0.7, editorial: 0.7, graph: 0.7, pop: 0.81 };
    const kinds = {
      date: '.year-grid__label--date, .week-grid__day',
      month: '.year-grid__label--month, .week-grid__rail-label',
      weekday: '.year-grid__weekday, .week-grid__label, .year-grid__corner',
      blockTitle: '.block__title',
      legend: '.legend__item',
    };
    const cases = [
      ['A1', 'landscape', 'months', { kind: 'year' }],
      ['A1', 'portrait', 'weeks', { kind: 'year' }],
      ['A1', 'portrait', 'months', { kind: 'month', index: 3 }],
      ['A2', 'portrait', 'months', { kind: 'year' }],
      ['A2', 'landscape', 'weeks', { kind: 'year' }],
      ['A4', 'portrait', 'months', { kind: 'year' }],
    ];
    for (const style of Object.keys(capRatio)) {
      for (const [paper, orientation, grid, period] of cases) {
        const doc = v4({ poster: { paper, orientation, period }, blocks: { position: 'right', size: 'm', lines: 'narrow' } });
        doc.layout.grid = grid;
        doc.theme = { preset: 'paper', overrides: {}, monthColors: false, title: { style, align: 'left' } };
        await seed(doc);
        const m = await page.evaluate((kinds) => {
          const poster = document.querySelector('.poster');
          const out = {};
          for (const [kind, sel] of Object.entries(kinds)) {
            const sizes = [...poster.querySelectorAll(sel)].filter((n) => n.textContent.trim() !== '').map((n) => (parseFloat(getComputedStyle(n).fontSize) * 25.4) / 96);
            if (sizes.length > 0) out[kind] = Math.round(Math.min(...sizes) * 100) / 100;
          }
          return out;
        }, kinds);
        const wall = paper !== 'A4';
        const caps = Object.fromEntries(Object.entries(m).map(([k, mm]) => [k, Math.round(mm * capRatio[style] * 100) / 100]));
        const ok = wall ? Object.values(caps).every((c) => c >= 4 - 0.02) : Object.values(m).every((mm) => mm >= 2.2 - 0.02);
        check(`reading type ${style} ${paper} ${orientation} ${grid} ${period.kind}: ${wall ? 'capitals 4 mm or more' : 'nothing under 2.2 mm'}`,
          ok && Object.keys(m).length >= (period.kind === 'month' ? 4 : 5), JSON.stringify(wall ? caps : m));
      }
    }
    // r6 fix: the "Datum" corner at the reading floor fits its column in every style (the portrait date column widens for it).
    const clipped = [];
    for (const style of Object.keys(capRatio)) {
      for (const [paper, orientation] of [['A1', 'portrait'], ['A2', 'portrait'], ['A4', 'portrait'], ['A1', 'landscape'], ['A2', 'landscape']]) {
        const doc = { ...v4({ poster: { paper, orientation } }), version: 8, locale: { lang: 'nl', weekdays: 'short', months: 'short' } };
        doc.theme = { preset: 'paper', overrides: {}, monthColors: false, title: { style, align: 'left' } };
        await seed(doc);
        const c = await page.evaluate(() => {
          const n = document.querySelector('.year-grid__corner');
          return { text: n.textContent, sw: n.scrollWidth, cw: n.clientWidth };
        });
        if (c.text !== 'Datum' || c.sw > c.cw + 1) clipped.push(`${style} ${paper} ${orientation} ${c.text} ${c.sw}/${c.cw}`);
      }
    }
    check('corner: "Datum" at the reading floor fits its column in every style (A1, A2, A4; portrait and landscape)', clipped.length === 0, clipped.join('; '));
  }

  // iCal upload, CORS failure, JSON round-trip and display mode, on a page at deviceScaleFactor 2 (it also takes the screenshots)
  {
    const cal = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
    cal.on('pageerror', (e) => errors.push(e.message));
    await cal.goto(URL);
    const wasteDate = readFileSync('tests/fixtures/ical/waste.ics', 'utf8').match(/DTSTART;VALUE=DATE:(\d{4})(\d\d)(\d\d)/);
    const wasteDay = wasteDate ? `${wasteDate[1]}-${wasteDate[2]}-${wasteDate[3]}` : '';
    const wasteYear = wasteDate ? Number(wasteDate[1]) : year;
    // waste.ics must stay single-year (no RRULE spanning years): the seeded document is that one year
    const wasteDoc = { ...v4(), year: wasteYear };
    const wasteKey = `yearwall:doc:${wasteYear}`;
    await cal.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify(d)), [wasteKey, wasteDoc]);
    await cal.goto(`${URL}`);
    await cal.waitForSelector('.poster');
    await openTab(cal, 'Poster');
    await cal.fill('[name=year]', String(wasteYear));
    await cal.waitForSelector(`.year-grid__cell[data-date="${wasteDay}"]`);
    const calCount = (sel) => cal.locator(sel).count();

    check(`waste.ics upload: no mark on ${wasteDay} before the upload`, (await calCount(`.year-grid__cell[data-date="${wasteDay}"] .day-fill__stripe`)) === 0);
    // upload waste.ics
    await openTab(cal, 'Content');
    await cal.check('[name=sourceOrigin][value=file]');
    await cal.fill('[name=sourceName]', 'Waste');
    await cal.setInputFiles('[name=sourceFile]', 'tests/fixtures/ical/waste.ics');
    await cal.click('button:has-text("Add calendar")');
    await cal.waitForSelector('.sources-panel__item');
    check('waste.ics upload: the source is listed with its event count', /\d+ events/.test((await cal.textContent('.sources-panel__item')) ?? ''), (await cal.textContent('.sources-panel__item')) ?? '');
    check(`waste.ics upload: a mark sits on ${wasteDay}`, (await calCount(`.year-grid__cell[data-date="${wasteDay}"] .day-fill__stripe`)) >= 1);
    check('waste.ics upload: the legend lists the calendar', ((await cal.locator('.legend__item').allTextContents()).join('|')).includes('Waste'));
    await openTab(cal, 'Content');
    await cal.locator('.sources-panel').screenshot({ path: `${OUT}/p5-calendars-panel.png` });

    // CORS / network failure: the request is aborted; the panel says why and adds nothing
    await cal.route('https://blocked.example/**', (route) => route.abort());
    await openTab(cal, 'Content');
    await cal.check('[name=sourceOrigin][value=url]');
    await cal.fill('[name=sourceUrl]', 'https://blocked.example/cal.ics');
    await cal.click('button:has-text("Add calendar")');
    const errorText = () => cal.evaluate(() => [...document.querySelectorAll('.sources-panel .data-panel__error')].map((e) => e.textContent).find(Boolean) ?? '');
    await cal.waitForFunction(() => [...document.querySelectorAll('.sources-panel .data-panel__error')].some((e) => e.textContent));
    const corsMessage = await errorText();
    check('blocked URL: shows the CORS message', corsMessage === "This calendar can't be loaded from the browser. Its site blocks it. Download the .ics file and upload it instead.", corsMessage ?? '');
    check('blocked URL: no source was added', (await calCount('.sources-panel__item')) === 1);

    // JSON export, remove the calendar, import it back
    await cal.waitForFunction(([k]) => (JSON.parse(localStorage.getItem(k) ?? '{}').sources?.ical ?? []).length === 1, [wasteKey]);
    await openTab(cal, 'Export');
    const [download] = await Promise.all([cal.waitForEvent('download'), cal.click('button:has-text("Export JSON")')]);
    const jsonPath = `${OUT}/p5-backup.json`;
    await download.saveAs(jsonPath);
    const exported = JSON.parse(readFileSync(jsonPath, 'utf8'));
    check('JSON export: file name and one iCal source', download.suggestedFilename() === `yearwall-${wasteYear}.json` && exported.sources.ical.length === 1 && exported.sources.ical[0].events.length > 0, download.suggestedFilename());
    await openTab(cal, 'Content');
    await cal.click('.sources-panel button:has-text("Remove")');
    const markGone = await cal.waitForFunction((sel) => document.querySelectorAll(sel).length === 0, `.year-grid__cell[data-date="${wasteDay}"] .day-fill__stripe`).then(() => true, () => false);
    check('JSON round-trip: removing the calendar clears the mark', markGone);
    // the doc has this year in storage, so the import must ask before replacing it
    await openTab(cal, 'Export');
    const [confirm] = await Promise.all([cal.waitForEvent('dialog', { timeout: 5000 }), cal.setInputFiles('[name=importJson]', jsonPath)]);
    check('JSON import: asks to replace the year', confirm.type() === 'confirm' && confirm.message() === `Replace your ${wasteYear} calendar with this file?`, confirm.message());
    await confirm.accept();
    await cal.waitForSelector('.sources-panel__item', { state: 'attached' }); // the Export tab is open: the list is in the hidden Content tab
    await cal.waitForFunction(([k]) => (JSON.parse(localStorage.getItem(k) ?? '{}').sources?.ical ?? []).length === 1, [wasteKey]);
    check('JSON round-trip: the mark is back after import', (await calCount(`.year-grid__cell[data-date="${wasteDay}"] .day-fill__stripe`)) >= 1);
    const restored = await cal.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), wasteKey);
    const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
    const strip = (doc) => JSON.stringify(canon({ ...doc, updatedAt: null }));
    check('JSON round-trip: the stored document equals the export (apart from updatedAt)', strip(restored) === strip(exported), strip(restored) === strip(exported) ? '' : `${strip(restored).slice(0, 200)} vs ${strip(exported).slice(0, 200)}`);
    // an invalid file must not ask anything, must say so, and must leave storage as it was
    const storedBefore = await cal.evaluate((k) => localStorage.getItem(k), wasteKey);
    let dialogs = 0;
    const onDialog = (d) => { dialogs += 1; void d.dismiss(); };
    cal.on('dialog', onDialog);
    await cal.setInputFiles('[name=importJson]', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') });
    await cal.waitForFunction(() => document.querySelector('.editor__status')?.textContent === "This file isn't a YearWall calendar.");
    cal.off('dialog', onDialog);
    const storedAfter = await cal.evaluate((k) => localStorage.getItem(k), wasteKey);
    check('JSON import: an invalid file shows the error message', (await cal.textContent('.editor__status')) === "This file isn't a YearWall calendar.");
    check('JSON import: the error shows on the Export tab, under the tablist', await cal.locator('.editor__status').isVisible());
    await cal.$eval('.editor', (e) => e.scrollTo(0, e.scrollHeight));
    const seen = await cal.evaluate(() => {
      const editor = document.querySelector('.editor').getBoundingClientRect();
      const box = document.querySelector('.editor__status').getBoundingClientRect();
      return { top: box.top - editor.top, bottom: editor.bottom - box.bottom, height: box.height };
    });
    check('JSON import: the error stays inside the viewport with the Export tab scrolled to the bottom', seen.height > 0 && seen.top >= -1 && seen.bottom >= 0, JSON.stringify(seen));
    check('JSON import: an invalid file asks nothing, the calendar and storage stay untouched', dialogs === 0 && (await calCount('.sources-panel__item')) === 1 && storedBefore !== null && storedAfter === storedBefore);

    // display mode
    await cal.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify(d)), [wasteKey, { ...v4({ theme: { preset: 'wine', overrides: {}, monthColors: false } }), year: wasteYear }]);
    await cal.goto(`${URL}?mode=display&year=${wasteYear}`);
    await cal.waitForSelector('.display__poster');
    const display = await cal.evaluate(() => {
      const r = document.querySelector('.display__poster').getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      return { editors: document.querySelectorAll('.editor').length, big: r.width >= 0.9 * vw || r.height >= 0.9 * vh, centred: Math.abs(r.left - (vw - r.right)) <= 2 || Math.abs(r.top - (vh - r.bottom)) <= 2, inside: r.left >= -1 && r.top >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1, box: [r.left, r.top, r.right, r.bottom].map(Math.round) };
    });
    check('display mode: no .editor in the page', display.editors === 0);
    check('display mode: the poster lies inside the viewport', display.inside, JSON.stringify(display.box));
    check('display mode: the poster fills the viewport on one axis and is centred', display.big && display.centred, JSON.stringify(display));
    await cal.screenshot({ path: `${OUT}/p5-display-wine.png` });
    await cal.close();
  }

  // onboarding tour (fresh profiles: their own contexts, not seeded)
  {
    const fresh = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const tp = await fresh.newPage();
    tp.on('pageerror', (e) => errors.push(e.message));
    await tp.goto(URL);
    await tp.waitForSelector('.tour__card');
    const tourState = () =>
      tp.evaluate(() => {
        const card = document.querySelector('.tour__card');
        if (!card) return null;
        const c = card.getBoundingClientRect();
        const ring = document.querySelector('.tour__ring').getBoundingClientRect();
        const covers = !(c.right <= ring.left || c.left >= ring.right || c.bottom <= ring.top || c.top >= ring.bottom);
        const label = document.getElementById(card.getAttribute('aria-labelledby') ?? '')?.textContent;
        const inside = c.left >= 0 && c.top >= 0 && c.right <= window.innerWidth && c.bottom <= window.innerHeight;
        return { role: card.getAttribute('role'), label, step: card.querySelector('.tour__count')?.textContent, covers, inside, focus: document.activeElement?.textContent };
      });
    const first = await tourState();
    check('tour: a fresh profile shows the tour at step 1, a labelled dialog with focus on Next', first?.role === 'dialog' && first.label === 'Welcome' && first.step === 'Step 1 of 6' && first.focus === 'Next', JSON.stringify(first));
    const placed = [];
    for (let i = 0; i < 6; i++) {
      const st = await tourState();
      placed.push(st && !st.covers && st.inside ? 'ok' : JSON.stringify(st));
      if (i < 5) await tp.locator('.tour__card').getByRole('button', { name: 'Next' }).click();
    }
    check('tour: every step sits beside its target inside the window without covering it', placed.every((x) => x === 'ok'), placed.join(' '));
    check('tour: the last step says Done', (await tp.locator('.tour__card').getByRole('button', { name: 'Done' }).count()) === 1);
    await tp.emulateMedia({ media: 'print' });
    check('tour: print hides the tour', !(await tp.locator('.tour__card').isVisible()) && !(await tp.locator('.tour__ring').isVisible()));
    await tp.emulateMedia({ media: 'screen' });
    // Typing stays possible while the tour is open.
    await tp.locator('.tour__card').getByRole('button', { name: 'Back' }).click();
    await openTab(tp, 'Poster');
    await tp.fill(TITLE, 'Typed during the tour');
    await tp.keyboard.type('!');
    check('tour: typing in the sidebar works while the tour is open', (await tp.inputValue(TITLE)) === 'Typed during the tour!' && (await tp.locator('.tour__card').count()) === 1);
    await tp.locator('.tour__card').getByRole('button', { name: 'Skip tour' }).click();
    const skipped = await tp.evaluate(() => ({ tour: document.querySelectorAll('.tour').length, stored: localStorage.getItem('yearwall:ui:tour') }));
    check('tour: Skip hides it and remembers it', skipped.tour === 0 && skipped.stored === 'done', JSON.stringify(skipped));
    await tp.reload();
    await tp.waitForSelector('.poster');
    await tp.waitForTimeout(300);
    check('tour: a reload shows no tour', (await tp.locator('.tour').count()) === 0);
    await tp.getByRole('button', { name: 'Tour', exact: true }).click();
    const replay = await tourState();
    check('tour: the Tour button shows it again from step 1', replay?.step === 'Step 1 of 6' && replay.label === 'Welcome', JSON.stringify(replay));
    await tp.locator('.tour__card').getByRole('button', { name: 'Next' }).click();
    await tp.keyboard.press('Escape');
    const escaped = await tp.evaluate(() => ({ tour: document.querySelectorAll('.tour').length, focus: document.activeElement?.textContent }));
    check('tour: Escape skips it and focus returns to the Tour button', escaped.tour === 0 && escaped.focus === 'Tour', JSON.stringify(escaped));
    // Escape with the day popover open closes the popover first; the tour stays.
    await tp.getByRole('button', { name: 'Tour', exact: true }).click();
    await tp.locator('.sheet-stage .year-grid__cell[data-date]').first().click();
    await tp.waitForSelector('.day-popover');
    await tp.keyboard.press('Escape');
    const layered = await tp.evaluate(() => ({ popover: document.querySelectorAll('.day-popover').length, tour: document.querySelectorAll('.tour').length }));
    check('tour: Escape in the day popover closes only the popover', layered.popover === 0 && layered.tour === 1, JSON.stringify(layered));
    await tp.screenshot({ path: `${OUT}/p5c-tour-replay.png` });
    await fresh.close();

    const narrowCtx = await browser.newContext({ viewport: { width: 650, height: 900 } });
    const narrow = await narrowCtx.newPage();
    await narrow.goto(URL);
    await narrow.waitForSelector('.poster');
    await narrow.waitForTimeout(300);
    check('tour: a window narrower than 700px shows no tour and hides the Tour button', (await narrow.locator('.tour').count()) === 0 && !(await narrow.locator('.editor__tour').isVisible()));
    await narrowCtx.close();

    const displayCtx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const display = await displayCtx.newPage();
    await display.goto(`${URL}?mode=display`);
    await display.waitForSelector('.display__poster');
    await display.waitForTimeout(300);
    check('tour: display mode never shows the tour', (await display.locator('.tour').count()) === 0);
    await displayCtx.close();
  }

  check('no page errors', errors.length === 0, errors.join('; '));
} finally {
  await browser?.close();
  stop();
}
process.exit(results.every(Boolean) ? 0 : 1);
