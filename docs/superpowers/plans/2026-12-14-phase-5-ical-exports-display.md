# YearWall Phase 5 — iCal sources, JSON backup, PNG wallpaper, display mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the rest of the public-site features:
- iCal calendars, from a URL or an uploaded `.ics` file;
- JSON export and import of a year;
- a PNG wallpaper at screen resolutions;
- a fullscreen display mode (`?mode=display`);
- the 2 open follow-ups from phase 4b.

**Architecture:**
- iCal uses a small parser of our own in `src/sources/ical.ts`. It is pure: it parses into `IcalEvent` and expands occurrences per year.
- The document (v6) stores each source with its parsed, unexpanded events. Marks expand them for `doc.year`, so a new year keeps working without a refetch.
- Exports live in `src/export/` (`json.ts`, `png.ts`). They are wired through the existing **Print & export** section.
- Display mode is a separate boot path in `main.ts`: the same renderer, no editor, poster fitted to the viewport.

**Tech Stack:**
- As before.
- One new runtime dependency: `html-to-image` (MIT), lazily imported only for PNG export. It handles CSS and font inlining for the SVG `foreignObject` → canvas route.

**Spec:** `docs/superpowers/specs/2026-12-10-yearwall-design.md` §7.1 (display mode), §7.3 (`sources` iCal), §7.7 (PNG, JSON), §7.9 (iCal), §8 (own parser with RRULE basics).

## Global Constraints

**Carried over**
- All earlier Global Constraints hold:
  - English UI and code, KISS, ITCSS + BEM, `Date.UTC`;
  - print = exactly 1 page;
  - DOM contract, `DocUpdate` flow;
  - radio groups for 2–4 options.
- TDD with a recorded RED run; Conventional Commits with the Co-Authored-By trailer; never commit `.superpowers/`.

**iCal parsing**
- Line unfolding (CRLF/LF followed by a space or tab); `BEGIN:VEVENT … END:VEVENT`.
- Supported properties: `UID`, `SUMMARY` (unescape `\, \; \n \\`), `DTSTART`, `DTEND`, `RRULE`, `EXDATE`.
- `DTSTART;VALUE=DATE:YYYYMMDD` = all-day, and `DTEND` is exclusive.
- Date-times (`…THHMMSS[Z]`, with or without `TZID`) use **the date part as written** (no timezone conversion), and `DTEND` is inclusive of its date.
  - A missing `DTEND` means a single day.
  - A timed event ending at `T000000` on a later date ends the previous day.
- RRULE: `FREQ` DAILY / WEEKLY / MONTHLY / YEARLY, `INTERVAL`, `COUNT`, `UNTIL`, `BYDAY` (WEEKLY only, `MO..SU`), `BYMONTHDAY` (MONTHLY only, a single value).
  - Any other rule part → the event is kept as its first occurrence only, and the source counts it in `skippedRules`.
  - `EXDATE` removes occurrences, by date.
- Expansion is capped at 1000 occurrences per event per year.

**iCal source**
`IcalSource { id; name; categoryId; enabled; origin: { kind: 'url'; url } | { kind: 'file'; fileName }; events: IcalEvent[]; fetchedAt: string | null; skippedRules: number }`, stored in `doc.sources.ical`.

**iCal limits**
- A file or response larger than 2 MB is refused: `This calendar is larger than 2 MB.`
- At most 5000 events are kept per source.
- `webcal://` is turned into `https://`.
- Only `http(s)` URLs are accepted.

**CORS failure**
When the fetch throws or returns a non-2xx status, the message is: `This calendar can't be loaded from the browser — its site blocks it. Download the .ics file and upload it instead.` There is no proxy on the public site; that comes in phase 6.

**Marks**
- iCal occurrences become marks with source `'ical'`, label = the summary, colour = the category colour.
- Stripe order: adventure, event, ical, public holiday. The school wash stays separate.
- Disabled sources render nothing.

**JSON**
- Export downloads `yearwall-<year>.json` (pretty-printed, 2 spaces).
- Import uses `parseDocument`:
  - invalid → `This file isn't a YearWall calendar.`
  - valid → `confirm('Replace your <year> calendar with this file?')` when that year exists in storage. Then save, switch to that year and refresh the editor.

**PNG wallpaper**
- Sizes: radio `1920 × 1080`, `2560 × 1440`, `3840 × 2160`, plus `Custom` with width and height inputs (each 640–7680).
- The poster is rendered at the paper's aspect ratio, scaled to fit, and centred on a canvas filled with the theme's paper colour, with no bleed or crop marks.
- Download `yearwall-<year>-<w>x<h>.png`.
- Today's highlight is included; editor-only UI is excluded.

**Display mode**
- `?mode=display`: no editor, no zoom toolbar, no paper readout.
- The poster is fitted to the viewport and centred, on the paper colour as page background.
- It re-renders:
  - on a `storage` event for the current year (another tab saved);
  - on resize;
  - at midnight (today rolls over).
- The cursor hides after 3 s idle.
- Year: the URL parameter `year`, otherwise the current year's stored doc.
- Print & export gets a link `Open display mode` (opens in a new tab, same year).

**Follow-ups**
- Ctrl/Cmd+P in the editor goes through the same `onPrint` (`confirmPrint` for Night) instead of the browser's direct print.
- Ruled lines in a block are spread so the last line sits on the block's bottom edge. The pitch is `bodyHeight / rows`, never below the chosen pitch.

**Document:** `DOCUMENT_VERSION` = 6. v5 migrates with `sources.ical = []`. Invalid entries are dropped; unknown categories fall back to `event`. `createYearFrom` keeps iCal sources including their events.

## Review Focus

1. **Real-world .ics files:**
   - a Google Calendar export (timed events with TZID, weekly BYDAY, EXDATE, folded long SUMMARY);
   - an Outlook all-day export;
   - a waste-collection style file (many all-day single events, CRLF).
   
   All must parse without throwing, with correct dates. Fixtures go in `tests/fixtures/ical/` (Task 3).
2. **Leap and month edges:** a yearly 29 Feb event in non-leap years has no occurrence. A monthly BYMONTHDAY=31 skips short months. A weekly event crossing New Year shows only the doc year's days (Task 3).
3. **Hostile or broken input:** a file that isn't iCal, a 3 MB file, an unterminated VEVENT, `javascript:` or `file:` URLs. Each gives a clear message and leaves the document untouched (Tasks 3, 5).
4. **Import round-trip:** exporting then importing a doc with every feature (iCal sources, todos, habits, theme overrides) yields a deep-equal doc (apart from `updatedAt`). Importing another year's file switches to that year without overwriting the current one (Task 2).
5. **Display mode staleness:** another tab's save shows within one `storage` event, and today's highlight moves after midnight without a reload, using fake timers (Task 7).

## File Structure

```
src/sources/ical.ts            parse + expand (pure)
src/sources/ical-fetch.ts      fetch URL / read file with limits and messages
src/model/document.ts          v6: sources.ical
src/core/marks.ts              'ical' marks
src/editor/sources-panel.ts    Calendars (iCal) subsection
src/editor/export-panel.ts     Wallpaper (PNG), Backup (JSON), Open display mode
src/export/json.ts, src/export/png.ts
src/display/display.ts         display-mode boot
src/main.ts                    mode switch, Ctrl+P, import wiring
src/render/blocks.ts           lines fill the block
scripts/check-print.mjs
tests/fixtures/ical/*.ics
```

---

### Task 1: Follow-ups — Ctrl+P confirm and lines that fill the block

**Files:**
- Modify: `src/main.ts`, `src/render/blocks.ts`, `_blocks.css`.
- Test: `tests/render/blocks.test.ts`, check-print.

**Interfaces:** `linePitchMm(bodyMm: number, minPitchMm: number): { rows: number; pitchMm: number }`, with `rows = floor(body / min)` and `pitch = body / rows` (rows ≥ 1).

- [ ] **Step 1: Write failing tests.**
  - `linePitchMm(100, 12)` → `{ rows: 8, pitchMm: 12.5 }`.
  - `linePitchMm(5, 12)` → `{ rows: 1, pitchMm: 5 }`.
  - check-print:
    - on A4 portrait bottom wide and A1 right default, the last ruled line's bottom of every block is within 0.5 mm of the block bottom;
    - Night + Ctrl+P with confirm stubbed to false → `window.print` is not called.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run check:print`. Expected: PASS.
- [ ] **Step 5: Commit** `fix: ruled lines fill their block; Ctrl+P asks before printing Night`.

---

### Task 2: JSON backup

**Files:**
- Create: `src/export/json.ts`.
- Modify: `export-panel.ts`, `main.ts`.
- Test: `tests/export/json.test.ts`, `tests/editor/export-panel.test.ts`.

**Interfaces:**
- `exportJson(doc): { fileName: string; text: string }`.
- `readImport(text: string): ParseResult`, with the message from Global Constraints on failure.
- The panel gets a subsection `Backup`:
  - button `Export JSON`;
  - a visually styled file input `Import JSON` (`accept=".json,application/json"`);
  - hint `Saves this year's calendar as a file. Import replaces the calendar of the file's year.`
- `mountExportPanel` gains an `onImport(file: File)` callback.

- [ ] **Step 1: Write failing tests.**
  - The file name is `yearwall-2026.json`.
  - A round-trip of a feature-rich doc deep-equals (Review Focus 4).
  - Garbage text → `ok:false` with the exact message.
  - A v4 JSON imports as a migrated v6.
  - In main, importing a 2027 file while on 2026 with 2027 stored asks confirm; cancel keeps everything.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Download via a Blob + `a[download]`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(export): JSON backup and import`.

---

### Task 3: iCal parser and expansion

**Files:**
- Create: `src/sources/ical.ts`, `tests/fixtures/ical/google.ics`, `outlook-allday.ics`, `waste.ics`, `broken.ics`.
- Test: `tests/sources/ical.test.ts`.

**Interfaces:**

```ts
export interface IcalRule { freq: 'DAILY'|'WEEKLY'|'MONTHLY'|'YEARLY'; interval: number; count?: number; until?: IsoDate; byDay?: Weekday[]; byMonthDay?: number }
export interface IcalEvent { uid: string; summary: string; start: IsoDate; end: IsoDate /* inclusive */; rule?: IcalRule; exdates: IsoDate[] }
export function parseIcal(text: string): { events: IcalEvent[]; skippedRules: number } // throws IcalError('This file isn't a calendar (.ics).') when there's no BEGIN:VCALENDAR
export function occurrencesInYear(event: IcalEvent, year: number): Array<{ start: IsoDate; end: IsoDate }>
```

- [ ] **Step 1: Write failing tests.** Every rule in Global Constraints "iCal parsing", one test each, plus:
  - all fixtures parse (Review Focus 1);
  - Review Focus 2 cases;
  - an unterminated VEVENT is ignored;
  - `COUNT` counts from DTSTART even when earlier years are skipped;
  - multi-day occurrences that cross into the year are clipped by the caller, not here.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** with UTC date math only.
- [ ] **Step 4: Run** `npm test && npm run test:tz`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sources): small iCal parser with RRULE basics`.

---

### Task 4: Document v6 and iCal marks

**Files:**
- Modify: `src/model/document.ts`, `src/model/new-year.ts`, `src/core/marks.ts`, `src/render/marks.ts` (stripe order), `src/render/blocks.ts` (legend lists enabled iCal sources by name with their category colour).
- Test: `tests/model/document.test.ts`, `tests/core/marks.test.ts`.

**Interfaces:**
- `IcalSource` as in Global Constraints.
- `MarkSource` gains `'ical'`.
- `buildMarks` expands enabled sources for `doc.year` and clips ranges to the year.

- [ ] **Step 1: Write failing tests.**
  - v5 → v6 adds `ical: []`.
  - Malformed sources are dropped; an unknown category becomes `event`.
  - A weekly source makes marks on the right days with the category colour.
  - A disabled source makes none.
  - Stripe order with event + ical + holiday on one day.
  - The new year keeps sources.
  - The legend shows the source name.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run test:tz`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(model): iCal sources in the document and on the poster`.

---

### Task 5: Calendars panel (URL, upload, refresh)

**Files:**
- Create: `src/sources/ical-fetch.ts`, `src/editor/sources-panel.ts`, `_sources-panel.css`.
- Modify: `editor.ts` (subsection `Calendars (iCal)` inside the data panel, after the holiday toggles).
- Test: `tests/sources/ical-fetch.test.ts`, `tests/editor/sources-panel.test.ts`.

**Interfaces:**
- `normaliseIcalUrl(input): string | null` (webcal → https; only http(s)).
- `fetchIcal(url, fetchFn = fetch): Promise<string>`, which throws `IcalError` with the CORS or size message.
- `readIcalFile(file): Promise<string>` (size limit).
- Panel:
  - **Add form:** name; category select (`doc.categories`, more than 4 options so a select is fine); a radio `Link` / `File`; a URL input or a file input; button `Add calendar`.
  - **List:** per source: name, category swatch, `N events · updated <date>` or `from <file>`, a checkbox `Show`, button `Refresh` (URL only), button `Remove`.
  - **Notes:** if `skippedRules > 0`, the note `Some repeating events use rules YearWall doesn't support yet; only their first date is shown.`
  - **Errors:** shown inline with `role="alert"`, and the document stays unchanged.

- [ ] **Step 1: Write failing tests.**
  - URL normalisation incl. `webcal:`, `javascript:` → null.
  - `fetchIcal` with a rejecting fetch → CORS message; 404 → CORS message; 3 MB body → size message.
  - Add via a file emits a doc with a source and events.
  - Refresh replaces events and `fetchedAt`.
  - Remove deletes it.
  - Show toggles `enabled`.
  - An error leaves the doc unchanged (Review Focus 3).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Use `design:ux-copy` for the hint under the form: `Paste an .ics link (Google Calendar: "Secret address in iCal format") or upload an .ics file.`
- [ ] **Step 4: Run** `npm test`. Expected: PASS. LOOK at a screenshot of the panel with 2 sources and an error.
- [ ] **Step 5: Commit** `feat(editor): add iCal calendars by link or file`.

---

### Task 6: PNG wallpaper

**Files:**
- Create: `src/export/png.ts`.
- Modify: `export-panel.ts` (subsection `Wallpaper (PNG)`), `main.ts`, `package.json` (`html-to-image`).
- Test: `tests/export/png.test.ts`, check-print.

**Interfaces:**
- `wallpaperLayout(paper: SizeMm, target: { w: number; h: number }): { scale: number; x: number; y: number; w: number; h: number }` (fit and centre, integer px).
- `exportPng(doc, size, today, win?): Promise<Blob>`. It renders an off-screen poster (no bleed or crop marks) with `html-to-image`'s `toCanvas` at the scale, then draws it onto the target canvas over the paper colour.
- Panel:
  - radio `size` with `1920 × 1080` / `2560 × 1440` / `3840 × 2160` / `Custom`;
  - number inputs `Width` / `Height` (640–7680, shown when Custom is picked);
  - button `Download PNG`;
  - hint `Fits the poster on your screen size; empty space takes the paper colour.`

- [ ] **Step 1: Write failing tests.**
  - `wallpaperLayout` for an A1 landscape at 1920×1080: centred, height-bound or width-bound as computed.
  - A Custom value out of range is clamped.
  - check-print: the downloaded PNG is the exact size (read the PNG IHDR), the centre pixel isn't transparent, and the corner pixel equals the paper colour (±2).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Use a dynamic `import('html-to-image')`. Show "Rendering…" on the button while busy.
- [ ] **Step 4: Run** `npm test && npm run build && npm run check:print`. Expected: PASS. LOOK at the 1920×1080 Soft and Night PNGs.
- [ ] **Step 5: Commit** `feat(export): PNG wallpaper at screen sizes`.

---

### Task 7: Display mode

**Files:**
- Create: `src/display/display.ts`, `_display.css`.
- Modify: `main.ts` (if `?mode=display`, boot display instead of the editor), `export-panel.ts` (`Open display mode` link).
- Test: `tests/display/display.test.ts`.

**Interfaces:**
- `startDisplay(root, storage, opts: { year?: number; now?: () => Date; win?: Window }): { stop(): void }`.
- `displayUrl(base: string, year: number): string` → `…?mode=display&year=2026`.

- [ ] **Step 1: Write failing tests** (fake timers):
  - no `.editor` in the DOM;
  - the poster is scaled to fit the viewport;
  - a `storage` event with the current year's key re-renders with new data;
  - advancing past midnight moves `--today`;
  - the cursor class is added after 3 s idle and removed on mousemove;
  - `displayUrl`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`. Expected: PASS. LOOK at a 1920×1080 screenshot of display mode with Night and with Soft.
- [ ] **Step 5: Commit** `feat(display): fullscreen display mode for a wall screen`.

---

### Task 8: Browser checks and screenshots

**Files:**
- Modify: `scripts/check-print.mjs`.

Add only what Tasks 1–7 didn't cover:
- upload `waste.ics` → marks on the poster, and the legend lists it;
- a URL with a stubbed CORS failure shows the message;
- JSON export → import round-trip in the browser;
- display mode loads, with no `.editor` and the poster inside the viewport;
- PNG export sizes;
- all earlier checks stay green.

Screenshots (deviceScaleFactor 2): `p5-calendars-panel.png`, `p5-display-night.png`, `p5-wallpaper-1920.png`.

- [ ] **Step 1: Write the cases.** Run `npm run check:print`. Expected: 0 FAIL. Paste the summary into the report.
- [ ] **Step 2: LOOK** at the screenshots.
- [ ] **Step 3: Commit** `test(print): cover iCal, backup, wallpaper and display mode`.
