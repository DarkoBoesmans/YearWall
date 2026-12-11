/* global process, console, document, getComputedStyle, setTimeout, fetch, localStorage */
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
// The editor's own title field (the Add form has a second input named title).
const TITLE = '.editor [name=title]:not(.data-panel *)';
const MM_PT = 72 / 25.4;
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
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  await page.waitForSelector('.poster');

  // a) screenshots
  await page.fill(TITLE, 'Persist me');
  await page.screenshot({ path: `${OUT}/yearwall-landscape.png` });
  await page.selectOption('[name=orientation]', 'portrait');
  await page.screenshot({ path: `${OUT}/yearwall-portrait.png` });
  await page.selectOption('[name=orientation]', 'landscape');

  // b) persistence
  await page.reload();
  await page.waitForSelector('.poster');
  check('title persists after reload', (await page.inputValue(TITLE)) === 'Persist me');
  check('poster shows persisted title', (await page.textContent('.poster__title')) === 'Persist me');

  // c) long titles: no clipping, grid inside the poster, still one page of the right size
  const longTitles = [
    ['landscape', 'lowercase', 'x'.repeat(120), 841, 594],
    ['portrait', 'lowercase', 'x'.repeat(120), 594, 841],
    ['portrait', 'all-caps', 'W'.repeat(120), 594, 841],
    ['landscape', 'all-caps', 'W'.repeat(120), 841, 594],
  ];
  for (const [orientation, kind, title, w, h] of longTitles) {
    const label = `${orientation} 120-char ${kind} title`;
    await page.selectOption('[name=orientation]', orientation);
    await page.fill(TITLE, title);
    const t = await page.$eval('.poster__title', (e) => ({ s: e.scrollHeight, c: e.clientHeight }));
    check(`${label} not clipped`, t.s <= t.c + 1, `scrollHeight ${t.s}, clientHeight ${t.c}`);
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
  await page.selectOption('[name=orientation]', 'landscape');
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
    await page.selectOption('[name=orientation]', orientation);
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
  check('birthday dot on 14 Mar', (await count(`${cell(iso(3, 14))} .day-marks__dot`)) >= 1);
  check('event dot on 20 May', (await count(`${cell(iso(5, 20))} .day-marks__dot`)) >= 1);
  check('vacation band on 8 Sep and 2 Oct (crosses month boundary)',
    (await count(`${cell(iso(9, 8))} .day-marks__band`)) >= 1 && (await count(`${cell(iso(10, 2))} .day-marks__band`)) >= 1);
  check('Belgian National Day dot on 21 Jul', (await page.locator(`${cell(iso(7, 21))} .day-marks`).getAttribute('aria-label')).includes('Belgian National Day')
    && (await count(`${cell(iso(7, 21))} .day-marks__dot`)) >= 1);
  check('school-holiday band present for BE-NL (15 Jul)', (await count(`${cell(iso(7, 15))} .day-marks__band`)) >= 1);
  const busy = cell(iso(9, 10));
  check('4-mark day shows +N overflow', (await count(`${busy} .day-marks__more`)) === 1, await page.locator(`${busy} .day-marks`).getAttribute('aria-label'));
  const busyBox = await page.evaluate((sel) => {
    const c = document.querySelector(sel).getBoundingClientRect();
    const m = document.querySelector(`${sel} .day-marks`).getBoundingClientRect();
    return { cell: c.height, marks: m.height, top: m.top - c.top };
  }, busy);
  check('4-mark day: marks stay within the bottom 30% of the cell', busyBox.marks <= busyBox.cell * 0.3 + 1 && busyBox.top >= busyBox.cell * 0.7 - 1,
    `marks ${busyBox.marks.toFixed(1)} of ${busyBox.cell.toFixed(1)}, top ${busyBox.top.toFixed(1)}`);
  await page.screenshot({ path: `${OUT}/yearwall-data.png` });

  await page.emulateMedia({ media: 'print' });
  check('print: marks still visible',
    await page.evaluate(() => [...document.querySelectorAll('.day-marks__dot, .day-marks__band')].some((e) => {
      const r = e.getBoundingClientRect();
      return getComputedStyle(e).display !== 'none' && r.width > 0 && r.height > 0;
    })));
  await page.emulateMedia({ media: null });
  for (const [orientation, w, h] of [['landscape', 841, 594], ['portrait', 594, 841]]) {
    await page.selectOption('[name=orientation]', orientation);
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
  check('v1 doc: subtitle and orientation intact', (await page.inputValue('[name=orientation]')) === 'portrait'
    && (await page.textContent('.poster__subtitle')) === 'Phase one');
  check('v1 doc: default sources give Belgian National Day', (await count(`${cell(iso(7, 21))} .day-marks__dot`)) >= 1);

  check('no page errors', errors.length === 0, errors.join('; '));
} finally {
  await browser?.close();
  stop();
}
process.exit(results.every(Boolean) ? 0 : 1);
