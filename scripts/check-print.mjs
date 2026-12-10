/* global process, console, document, getComputedStyle, setTimeout, fetch */
// Real-browser check: screenshots, persistence, long title, print emulation, 1-page PDFs.
// Usage: npm run check:print   (starts its own Vite dev server)
// One-time setup: npx playwright install chromium
// Output goes to ./.check-out (override with the OUT env var).
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.OUT ?? '.check-out';
const PORT = 5199;
const URL = `http://localhost:${PORT}/YearWall/`;
const MM_PT = 72 / 25.4;
mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
};

const server = spawn('node_modules/.bin/vite', ['--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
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
  await page.fill('[name=title]', 'Persist me');
  await page.screenshot({ path: `${OUT}/yearwall-landscape.png` });
  await page.selectOption('[name=orientation]', 'portrait');
  await page.screenshot({ path: `${OUT}/yearwall-portrait.png` });
  await page.selectOption('[name=orientation]', 'landscape');

  // b) persistence
  await page.reload();
  await page.waitForSelector('.poster');
  check('title persists after reload', (await page.inputValue('[name=title]')) === 'Persist me');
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
    await page.fill('[name=title]', title);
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
  await page.fill('[name=title]', 'Persist me');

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
  check('no page errors', errors.length === 0, errors.join('; '));
} finally {
  await browser?.close();
  stop();
}
process.exit(results.every(Boolean) ? 0 : 1);
