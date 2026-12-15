# YearWall — Design

Date: 2026-12-10
Status: draft, awaiting approval

## 1. Intent

YearWall is a calendar poster generator and planner. The owner wants to:

1. **See and plan a whole year (or part of it) quickly** on a web page: weekends, Belgian public holidays, school holidays, birthdays, vacations, external calendars (e.g. waste collection) and personal goals.
2. **Export it as a print-ready poster** for a real print shop (A4 up to A1). The main use: an A1 poster in a glass frame on the wall, written on with markers on the glass.
3. **Use it interactively**: on the public site in one browser, and on the owner's home server synced live across all their devices (laptop, phone, a wall screen, a wallpaper).

Inspiration, without copying either:

- *The Big A## Calendar* — the motivational power: a philosophy of planning big, bold colors, energetic design.
- *YAAG (Year At A Glance) by Yaag Studio* — free, simple, print-it-yourself, extras like notes and highlighted weekends, crop-mark files for print shops.

## 2. Goals

- One screen shows the chosen period; that same view is the poster.
- Adding a birthday, vacation or event takes seconds.
- Everything visible is customizable: title, subtitle, colors, font sizes, cell sizes, orientation, paper size, period, which side blocks appear and where.
- Posters for a **year, half year, third of a year (4 months), quarter or month**, each in **portrait and landscape**, on **A4, A3, A2 and A1**.
- Print-shop-ready output: bleed and crop marks.
- Several ready-made themes, each editable.
- A motivational "Year plan" layer.
- Public site: zero sign-up, everything stays in the visitor's browser.
- Home server: same app, synced live across devices, data stays in the house.
- Code is simple, modular and professional: TypeScript, ITCSS + BEM, English throughout.

## 3. Non-goals

- No accounts, no cloud backend, no Supabase.
- No sync on the public site.
- No multi-user calendars on the home server (one household user; one calendar per year).
- No UI translations (English only).
- No native app, no reminders/notifications.
- No unofficial / reverse-engineered APIs (e.g. Recycle! app internals).
- No offline editing queue on the home server (see 7.8).
- No CMYK conversion (RGB PDF; most print shops accept it).

## 4. Anti-goals (failure even if it "works")

- Copying The Big A## Calendar's or YAAG's branding, names or methods (e.g. "1-6-4", "Misogi"). The year plan is our own, generic and renamable.
- A poster that becomes unreadable once you write on the glass: too busy, too dark, too many filled cells.
- An editor that makes adding something slower than writing it by hand.
- Over-engineering: UI frameworks, state libraries or infrastructure the project doesn't need.

## 5. Constraints

- **Public hosting:** GitHub Pages at `darkoboesmans.github.io/YearWall` (project page of a `YearWall` repo; Vite `base: '/YearWall/'`). Static only.
- **Home hosting:** a Docker container on the owner's home server, which already runs several containers. Reached on the home network.
- **Paper sizes (mm):** A4 210 × 297, A3 297 × 420, A2 420 × 594, A1 594 × 841; portrait or landscape. Bleed default 3 mm.
- **Browser for export:** Chromium-based (custom `@page` sizes are reliable there). Documented in the UI.
- **Stack (owner's decision):** TypeScript, ITCSS with BEM, all code/UI in English, KISS, modular.

## 6. Approaches considered

Sync only on the home server; public site local-only.

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen)** | One static app (Vite + TS) + a small own Node/TS server in Docker on the home server: serves the app, stores the calendar as JSON files on disk, proxies iCal, pushes live updates | Same app everywhere, nothing in the cloud, backup = one folder. Owner maintains one more container (already runs several). |
| 2 | Home build talks to Supabase | Data in the cloud plus sign-in, for something the home server can do itself. |
| 3 | Self-hosted Supabase on the home server | ~10 containers for what one JSON file does. |

Earlier, before the owner clarified that only the home version syncs, "static app + Supabase" had been chosen; it is superseded by approach 1.

## 7. What was decided

### 7.1 Faces of the same app

- **Build (editor):** add data, configure period, paper, layout and theme, export.
- **Use (interactive view):** today highlighted, click a day to add, tick to-dos (and habits if enabled), edit notes.
- **Display mode:** fullscreen, no controls (`?mode=display`), for a wall screen or live wallpaper. On the home server it updates live.

All render the same document.

### 7.2 Runtime modes

The app checks for the server at start (`GET api/health`, relative to its base URL):

- **Server found (home):** `ServerStorage` — load/save via the API, live updates via Server-Sent Events.
- **No server (GitHub Pages, or opened as plain files):** `LocalStorage` — `localStorage`, plus JSON import/export.

Same build for both.

### 7.3 The calendar document

One JSON document **per year** (unit of storage, import and export). Conceptually:

- `version` (schema version, for migrations), `year`
- `title`, `subtitle`
- `poster`: period (`year` | `half` | `third` | `quarter` | `month`) + which one (e.g. Q2, March), paper (`A4`–`A1`), orientation, margins, bleed (on/off, mm), crop marks (on/off)
- `layout`: cell width/height (auto-fit to paper by default, manual override), gutter, side blocks (which, where, size)
- `theme`: preset id + overrides (colors, font sizes)
- `categories`: id, name, color (Birthday, Vacation, Adventure, Work, Waste…)
- `events`: single day, date range, or yearly recurring (birthday); title, category
- `sources`: Belgian public holidays (on/off), school holidays (community: Flemish default / French / German-speaking, on/off), iCal sources (URL or uploaded file, name, category, on/off, cached items + fetched-at)
- `plan` (Year plan): one big goal, adventures (each optionally linked to a date/range), habits per quarter; counts and labels editable, each part can be hidden; `habitTracking` off by default
- `habitLog` (only used if tracking is on): habit id → dates ticked
- `todos`: keyed by date (text, done). "Today" shows today's items plus unfinished earlier ones (carry over until ticked/deleted). Clicking a day can add a to-do for that date.
- `notes`: free text

**New year:** copies title, poster, layout, theme, categories, sources, the plan's structure and yearly recurring events (birthdays). Unfinished to-dos carry over (done ones don't). One-off events, ranges, notes and habit logs don't carry over.

### 7.4 Grid per period

- **Year, half, third, quarter:** months × days 1–31. Landscape: months as rows. Portrait: months as columns.
- **Month:** classic week grid, 7 columns, weeks start on Monday — big cells to write in.
- **Week grid** (alternative to month rows for year, half, third, quarter): one week per line, Mon–Sun. Months flow into each other, so there are no empty days at month ends. A heavier stepped line marks each month boundary. Days outside the period (before its start, after its end) are blank. Portrait: weeks as rows. Landscape: weeks as columns. A month period always uses the week grid. Longer periods split into segments of whole months (side by side in portrait, stacked in landscape), with the segment count chosen so cells stay close to square. Every day keeps its full border, also next to blank days.
- Each cell: day number + weekday initial (month view: weekday headers instead). Weekends shaded. Non-existent days (e.g. 30 Feb) visibly blank.
- Holidays, school holidays, events and iCal items **fill their day** with a light tint (28 %) of their colour. One mark fills the whole cell; several marks split it into equal horizontal stripes (adventure, event, public holiday, school holiday; from the 4th mark on, two stripes and a `+N`). A range is one continuous fill across days and week lines. The label text stays at the bottom of the cell, so the poster stays writable.
- Adventures get a distinct, bolder marker: their stripe also has an inset accent border.
- Today highlighted on screen only, never in print.
- Cell size auto-fits the paper minus margins and side blocks; user can override in mm (screen and print match).

### 7.5 Side blocks (YAAG-style extras)

Toggleable, positionable: **Notes**, **Today / To-do**, **Year plan** (goal, adventures, habits), **Legend**. On the poster: mostly empty, lightly ruled writing zones with a header. On screen: interactive.

Habits: by default a label only ("Q1: read 10 min a day"). Option "track habits" enables ticking per day in the interactive view; it never adds marks to the grid.

### 7.6 Themes

Each theme is **one colour per sheet**: the header, grid and blocks all sit on the paper, with no header band. Ink, accent and the month colours come from the preset. Eight presets: **Paper** (white), **Wine**, **Forest**, **Navy**, **Ochre**, **Blush**, **Spectrum** and **Sand**. Wine, Forest and Navy are dark. Every preset is editable (paper, ink, accent, weekend, title and day scale); overrides are stored in the document, and presets from older documents map to the nearest new one. Implemented with CSS custom properties (`src/themes/theme.ts` is the source of truth). Optional **colour per month** within a theme (each month's region is filled with `--month-N`, its label in `--month-ink`).

Contrast floors: an ink override below 1.5:1 against the paper is dropped on load, and text colours fall back to near-black or cream when the preferred one is under 7:1. Dark paper (relative luminance below 0.3) shades itself calmer: weekend, school wash and marks are lighter chips, and the theme panel shows a note that dark paper needs white or chalk markers on the glass and uses a lot of ink when printed. Dark themes print like any other; there is no screen-only flag and no print confirmation.

### 7.7 Export

- **PDF for the print shop:** the browser's print pipeline with print CSS. `@page` size = paper (+ bleed when on). With bleed on, backgrounds extend into the bleed and crop marks are drawn at the trim corners. Vector output, no PDF library. RGB.
- **Print set:** the whole year as one PDF with one page per month, quarter, third or half, to print everything in one go.
- **PNG wallpaper:** at a chosen resolution (1920×1080, 2560×1440, 3840×2160, custom).
- **JSON:** export/import a year's document.

### 7.8 Home server

- Node + TypeScript, one Docker image (multi-stage build), `docker-compose.yml` example, data in a mounted volume (`/data/<year>.json`).
- Endpoints (all under `api/`): `health`, list years, get/put a year's document, `events` (SSE stream of changes), `ical?url=…` (fetch proxy).
- **Saves:** whole document per PUT with `updated_at`; if the stored copy is newer, the server returns a conflict and the UI lets the user choose (keep mine / take theirs).
- **Live:** every successful save is pushed over SSE; open clients (incl. display mode) re-render.
- **Online-first:** the last loaded copy is mirrored to `localStorage` so it still shows if the server is down; editing requires the server.
- **Access:** home network. Optional shared password via env var (`YEARWALL_PASSWORD`); off by default.
- **iCal proxy:** only `http(s)`, timeout and size limit.

### 7.9 External sources

- **Belgian public holidays:** computed locally: New Year, Easter Monday, Labour Day, Ascension, Whit Monday, National Day (21 Jul), Assumption (15 Aug), All Saints (1 Nov), Armistice (11 Nov), Christmas. Easter via a standard computus.
- **School holidays:** OpenHolidays API (free, no key, ODbL, Belgium from 2020, per language community via `groups`). A build-time script fetches previous year to +2 years for all three communities into a JSON file shipped with the app — works on the public site and offline. Attribution shown in the app (ODbL).
- **iCal (generic):** any `.ics` URL or uploaded file → items with a category color. Covers waste collection (if the intercommunale offers iCal, or a manually made file), Google Calendar, clubs, schools. Home: fetched via the server proxy. Public: direct fetch if CORS allows, otherwise the UI explains and offers file upload. Results cached in the document; manual refresh.

### 7.10 Code structure

Vanilla TypeScript, no UI framework. Modules with one job each, pure logic separated from DOM. npm workspaces or two folders in one repo: `app/` and `server/`, plus `shared/` for the document types.

- `core/` — date math, period/grid model, paper/cell sizing, Easter/holidays (pure, tested)
- `model/` — document types, defaults, validation, migrations, new-year copy
- `sources/` — `be-holidays`, `school-holidays`, `ical`
- `storage/` — `Storage` interface, `local`, `server`
- `render/` — grid, side blocks, legend, print marks (document → DOM)
- `editor/` — panels and forms
- `export/` — print, PNG, JSON
- `themes/` — presets
- `styles/` — ITCSS layers (settings, tools, generic, elements, objects, components, utilities); BEM (`.year-grid__cell--weekend`)

Tests: Vitest for `core`, `model`, `sources` and server routes. ESLint + Prettier.

### 7.11 Deployment

- GitHub Actions: test, build, deploy `app` to GitHub Pages on push to `main`.
- Docker image built from the repo (`server` + built `app`); run with compose on the home server.

### 7.12 Build order (phases)

1. Year grid, A1 landscape, local storage, print to PDF.
2. Data entry: birthdays, vacations, events, categories; Belgian holidays; school holidays.
3. Layouts, periods, paper sizes, bleed and crop marks.
4. Side blocks, year plan, themes.
5. iCal sources, PNG export, JSON import/export, display mode.
6. Home server: storage, SSE live sync, iCal proxy, Docker.
7. GitHub Pages deploy.

Each phase ends usable.

## 8. Left to the builder

- Exact visual design of the presets (palette, typography), within the direction and anti-goals.
- Editor UX details (panel layout, click-a-day flow).
- PNG rendering technique.
- iCal parsing library vs. small own parser (at least `RRULE` daily/weekly/monthly/yearly basics).
- Server HTTP library (or plain `node:http`), limits in the proxy.
- Default cell sizes, margins and block sizes per paper/orientation/period.
- Crop mark style.
