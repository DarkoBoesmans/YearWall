/* global process, console, fetch, setTimeout, document, window, Event, URL */
// Makes the sharing image public/og.png (1200 x 630): the default poster on its stage, without editor chrome.
// Usage: node scripts/make-og.mjs   (builds the app, serves dist with vite preview on its own port, stops it afterwards)
// One-time setup: npx playwright install chromium
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VITE = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const PORT = 5198;
const APP_URL = `http://localhost:${PORT}/YearWall/`;
const OUT = `${ROOT}public/og.png`;

const build = spawnSync('npm', ['run', 'build'], { stdio: 'inherit', cwd: ROOT });
if (build.status !== 0) process.exit(build.status ?? 1);

const server = spawn(process.execPath, [VITE, 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', cwd: ROOT });
const stop = () => server.kill();
process.on('exit', stop);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(1));

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(APP_URL)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Preview server did not start');
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(APP_URL);
  await page.waitForSelector('.poster');
  // The stage alone fills the window: no editor, zoom bar, paper readout, skip link or tour.
  await page.addStyleTag({
    content: '.editor, .zoom-controls, .sheet-stage__paper, .skip-link, .tour { display: none !important; }',
  });
  // The default poster marks today; the sharing image must look the same on any day.
  await page.evaluate(() => document.querySelectorAll('[class*="__cell--today"]').forEach((e) => e.classList.remove('year-grid__cell--today', 'week-grid__cell--today')));
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: OUT });
  console.log(`Wrote ${OUT}`);
} finally {
  await browser?.close();
  stop();
}
