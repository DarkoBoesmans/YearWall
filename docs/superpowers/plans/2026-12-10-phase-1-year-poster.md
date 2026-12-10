# YearWall Phase 1 — Year Poster Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working web page that shows one full year as a grid (A1, landscape), stores its document in `localStorage`, lets you edit title/subtitle/year/cell size, and prints to an A1 PDF.

**Architecture:** Vanilla TypeScript, built with Vite. Pure logic (`core/`, `model/`) is separated from DOM code (`render/`, `editor/`, `export/`) and storage (`storage/`). CSS follows ITCSS with BEM. Sizes are in millimetres so screen and print match.

**Tech Stack:** Node 22, Vite 8, TypeScript (latest version supported by `typescript-eslint`), Vitest 5 + happy-dom, ESLint + Prettier.

**Spec:** `docs/superpowers/specs/2026-12-10-yearwall-design.md` (this plan is phase 1 of §7.12; phases 2–7 get their own plans).

## Global Constraints

- All code, identifiers, UI text and commit messages in English.
- KISS: no UI framework, no state library, no CSS framework.
- CSS: ITCSS layers `settings, tools, generic, elements, objects, components, utilities`; class names BEM (`.year-grid__cell--weekend`).
- Vite `base: '/YearWall/'` (GitHub Pages project page).
- Dates are plain ISO strings `YYYY-MM-DD`; months are 1–12 in every public API; all date math via `Date.UTC` so local time zone/DST never shifts a day.
- Weeks start on Monday (Belgium). Weekday initials: `M T W T F S S`.
- Paper A1 = 594 × 841 mm (portrait); landscape = 841 × 594 mm.
- Today is highlighted on screen only, never in print.
- Pure modules (`core/`, `model/`) must not touch the DOM or `window`.
- Every task: TDD (failing test first), then commit with a Conventional Commit message ending in `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Time zone / DST** — a user in UTC+1/+2 must see 31 March and 27 October on the correct weekday; tests run with `TZ=Pacific/Kiritimati` and `TZ=America/Los_Angeles` as well (Task 2).
2. **Leap years** — 29 Feb exists in 2028, not in 2027 or 2100; 2000 is a leap year (Task 2, Task 4).
3. **Corrupt or old `localStorage` data** — invalid JSON or a document missing fields must not crash the page; fall back to a default document and keep the bad value under a backup key (Task 6).
4. **Cell override larger than the paper** — manual cell sizes that would overflow A1 are clamped to the auto-fit size, never producing a second printed page (Task 3).
5. **Long titles** — a 120-character title must stay on the poster (wraps or shrinks), not push the grid off the page (Task 7).

## Skills to use while executing

| Task | Skills |
|---|---|
| all | `superpowers:test-driven-development`, `superpowers:verification-before-completion` |
| 1 | `ecc:vite-patterns`, `ecc:typescript-patterns`, `ecc:coding-standards` |
| 2–5 | `ecc:typescript-patterns` |
| 7 | `impeccable` + `official-skills-extras:frontend-design` (poster look), `ecc:accessibility` |
| 8 | `modern-web-guidance` (print CSS) |
| 9 | `design:ux-copy`, `humanizer` (UI copy), `playwright-cli` (screenshot + print check) |
| end | `superpowers:requesting-code-review` |

Connectors: none needed in phase 1 (GitHub via `gh` in phase 7).

## File Structure

```
index.html
vite.config.ts            # base '/YearWall/', vitest config (happy-dom)
tsconfig.json             # strict
eslint.config.js, .prettierrc
src/
  main.ts                 # wires storage → editor → render
  core/dates.ts           # date math (pure)
  core/paper.ts           # paper sizes + cell fitting (pure)
  core/grid.ts            # year grid model (pure)
  model/document.ts       # CalendarDocument type, defaults, validation
  storage/storage.ts      # Storage interface
  storage/local-storage.ts
  render/poster.ts        # document + grid → DOM
  export/print.ts         # @page CSS + print trigger
  editor/editor.ts        # form panel
  styles/main.css         # imports ITCSS layers in order
  styles/settings/_tokens.css
  styles/generic/_reset.css
  styles/elements/_base.css
  styles/objects/_layout.css
  styles/components/_poster.css
  styles/components/_year-grid.css
  styles/components/_editor.css
  styles/utilities/_print.css
tests/ mirrors src/ (e.g. tests/core/dates.test.ts)
```

---

### Task 1: Project scaffold

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `eslint.config.js`, `.prettierrc`, `.gitignore`, `index.html`, `src/main.ts`, `src/styles/main.css` + empty ITCSS layer files listed above, `tests/smoke.test.ts`

**Interfaces:**
- Produces: scripts `npm run dev`, `npm test` (vitest run), `npm run lint`, `npm run build` (tsc --noEmit && vite build).

- [ ] **Step 1:** Scaffold with `npm create vite@latest . -- --template vanilla-ts`, delete the demo files (counter, logos, demo CSS).
- [ ] **Step 2:** Add Vitest, happy-dom, ESLint (`typescript-eslint` recommended + strict), Prettier. In `vite.config.ts` set `base: '/YearWall/'` and `test.environment: 'happy-dom'`. `tsconfig`: `strict`, `noUncheckedIndexedAccess`.
- [ ] **Step 3:** Write `tests/smoke.test.ts`: `expect(1 + 1).toBe(2)`.
- [ ] **Step 4:** Run `npm test && npm run lint && npm run build` — Expected: all pass, `dist/` created.
- [ ] **Step 5:** `src/styles/main.css` imports the layers in ITCSS order; `index.html` has `<main id="app">`.
- [ ] **Step 6:** Commit `chore: scaffold vite typescript project`.

---

### Task 2: Date math

**Files:** Create `src/core/dates.ts`, Test `tests/core/dates.test.ts`

**Interfaces:**
- Produces:
  - `type IsoDate = string` (`YYYY-MM-DD`)
  - `isLeapYear(year: number): boolean`
  - `daysInMonth(year: number, month: number): number`
  - `toIsoDate(year: number, month: number, day: number): IsoDate`
  - `weekdayIndex(date: IsoDate): number` — 0 = Monday … 6 = Sunday
  - `weekdayInitial(date: IsoDate): string` — `M T W T F S S`
  - `isWeekend(date: IsoDate): boolean`
  - `todayIso(now?: Date): IsoDate` — local calendar date of `now`

- [ ] **Step 1: Failing tests**

```ts
expect(isLeapYear(2028)).toBe(true); expect(isLeapYear(2027)).toBe(false);
expect(isLeapYear(2100)).toBe(false); expect(isLeapYear(2000)).toBe(true);
expect(daysInMonth(2027, 2)).toBe(28); expect(daysInMonth(2028, 2)).toBe(29);
expect(daysInMonth(2027, 4)).toBe(30); expect(daysInMonth(2027, 12)).toBe(31);
expect(toIsoDate(2027, 3, 5)).toBe('2027-03-05');
expect(weekdayIndex('2027-01-01')).toBe(4);      // Friday
expect(weekdayInitial('2027-01-04')).toBe('M');
expect(isWeekend('2027-03-27')).toBe(true);       // Saturday before DST switch
expect(weekdayIndex('2027-03-28')).toBe(6);       // DST Sunday
expect(weekdayIndex('2027-10-31')).toBe(6);       // DST end Sunday
expect(todayIso(new Date(2027, 0, 1, 0, 30))).toBe('2027-01-01');
```

- [ ] **Step 2:** Run `npx vitest run tests/core/dates.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3:** Implement in `src/core/dates.ts` using `Date.UTC` / `getUTCDay` for weekday math.
- [ ] **Step 4:** Run the test normally and with `TZ=Pacific/Kiritimati` and `TZ=America/Los_Angeles` — Expected: PASS all three.
- [ ] **Step 5:** Commit `feat(core): add date math`.

---

### Task 3: Paper sizes and cell fitting

**Files:** Create `src/core/paper.ts`, Test `tests/core/paper.test.ts`

**Interfaces:**
- Produces:
  - `type Paper = 'A4' | 'A3' | 'A2' | 'A1'` (only A1 used in phase 1, all four defined)
  - `type Orientation = 'landscape' | 'portrait'`
  - `interface SizeMm { widthMm: number; heightMm: number }`
  - `pageSize(paper: Paper, orientation: Orientation): SizeMm`
  - `interface FitInput { page: SizeMm; marginMm: number; headerMm: number; columns: number; rows: number; gutterMm: number; labelColumnMm: number; labelRowMm: number }`
  - `fitCells(input: FitInput): SizeMm` — largest cell (rounded down to 0.1 mm) such that the grid fits the printable area
  - `clampCells(requested: Partial<SizeMm>, fitted: SizeMm): SizeMm` — missing values take `fitted`; values above `fitted` are clamped to it

- [ ] **Step 1: Failing tests**

```ts
expect(pageSize('A1', 'landscape')).toEqual({ widthMm: 841, heightMm: 594 });
expect(pageSize('A4', 'portrait')).toEqual({ widthMm: 210, heightMm: 297 });
const f = fitCells({ page: { widthMm: 841, heightMm: 594 }, marginMm: 15, headerMm: 60,
  columns: 31, rows: 12, gutterMm: 0, labelColumnMm: 20, labelRowMm: 8 });
expect(f.widthMm).toBe(25.5);   // (841-30-20)/31 = 25.52 → floor 0.1
expect(f.heightMm).toBe(41.3);  // (594-30-60-8)/12 = 41.33 → floor 0.1
expect(clampCells({ widthMm: 100 }, f)).toEqual({ widthMm: f.widthMm, heightMm: f.heightMm });
expect(clampCells({ widthMm: 20 }, f)).toEqual({ widthMm: 20, heightMm: f.heightMm });
```

Gutters count `columns - 1` and `rows - 1` times.

- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement in `src/core/paper.ts`. Sizes (portrait, mm): A4 210×297, A3 297×420, A2 420×594, A1 594×841.
- [ ] **Step 4:** Run — Expected: PASS.
- [ ] **Step 5:** Commit `feat(core): add paper sizes and cell fitting`.

---

### Task 4: Year grid model

**Files:** Create `src/core/grid.ts`, Test `tests/core/grid.test.ts`

**Interfaces:**
- Consumes: Task 2 functions, `Orientation` from Task 3.
- Produces:
  - `interface GridCell { date: IsoDate | null; day: number; month: number; weekdayInitial: string; isWeekend: boolean }` — `date: null` for non-existent days (e.g. 30 Feb)
  - `interface YearGrid { orientation: Orientation; rowLabels: string[]; columnLabels: string[]; rows: GridCell[][] }`
  - `buildYearGrid(year: number, orientation: Orientation): YearGrid` — landscape: 12 rows (months) × 31 columns (days); portrait: 31 rows (days) × 12 columns (months)
  - `MONTH_SHORT = ['Jan', …, 'Dec']`

- [ ] **Step 1: Failing tests**

```ts
const l = buildYearGrid(2027, 'landscape');
expect(l.rows).toHaveLength(12); expect(l.rows[0]).toHaveLength(31);
expect(l.rowLabels[0]).toBe('Jan'); expect(l.columnLabels[0]).toBe('1');
expect(l.rows[1]![28]!.date).toBeNull();          // 29 Feb 2027
expect(buildYearGrid(2028, 'landscape').rows[1]![28]!.date).toBe('2028-02-29');
expect(l.rows[0]![1]!.isWeekend).toBe(true);      // 2 Jan 2027 = Saturday
const p = buildYearGrid(2027, 'portrait');
expect(p.rows).toHaveLength(31); expect(p.rows[0]).toHaveLength(12);
expect(p.rows[30]![3]!.date).toBeNull();          // 31 Apr
expect(p.columnLabels[11]).toBe('Dec');
```

- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement `buildYearGrid` in `src/core/grid.ts`.
- [ ] **Step 4:** Run — Expected: PASS.
- [ ] **Step 5:** Commit `feat(core): add year grid model`.

---

### Task 5: Calendar document model

**Files:** Create `src/model/document.ts`, Test `tests/model/document.test.ts`

**Interfaces:**
- Consumes: `Paper`, `Orientation`, `SizeMm` (Task 3).
- Produces:

```ts
export const DOCUMENT_VERSION = 1;
export interface CalendarDocument {
  version: number;
  year: number;
  title: string;
  subtitle: string;
  poster: { paper: Paper; orientation: Orientation; marginMm: number };
  layout: { cell: Partial<SizeMm>; gutterMm: number };
  theme: { preset: string };
  updatedAt: string; // ISO timestamp
}
```

  - `createDefaultDocument(year: number, now?: Date): CalendarDocument` — title `` `${year}` ``, subtitle `'Make it a big one.'`, A1 landscape, margin 15, cell `{}`, gutter 0, preset `'soft'`
  - `parseDocument(input: unknown): { ok: true; doc: CalendarDocument } | { ok: false; error: string }` — fills missing optional fields from defaults; rejects wrong types or `year` outside 1900–2200
  - `touch(doc: CalendarDocument, now?: Date): CalendarDocument` — returns copy with new `updatedAt`

Later phases extend this type; keep it in this one file.

- [ ] **Step 1: Failing tests** — default doc has the values above; `parseDocument(createDefaultDocument(2027))` is ok and deep-equal; `parseDocument({ year: 2027 })` is ok with defaults filled; `parseDocument({ year: 'x' })`, `parseDocument(null)`, `parseDocument({ year: 3000 })` are not ok; `touch` changes `updatedAt` only and does not mutate.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement in `src/model/document.ts` (hand-written validation, no schema library).
- [ ] **Step 4:** Run — Expected: PASS.
- [ ] **Step 5:** Commit `feat(model): add calendar document`.

---

### Task 6: Local storage adapter

**Files:** Create `src/storage/storage.ts`, `src/storage/local-storage.ts`, Test `tests/storage/local-storage.test.ts`

**Interfaces:**
- Consumes: `CalendarDocument`, `parseDocument`, `createDefaultDocument` (Task 5).
- Produces:

```ts
export interface Storage {
  listYears(): Promise<number[]>;
  load(year: number): Promise<CalendarDocument | null>;
  save(doc: CalendarDocument): Promise<void>;
}
export class LocalStorageAdapter implements Storage {
  constructor(store?: globalThis.Storage) // default window.localStorage
}
```

Keys: `yearwall:doc:<year>`; corrupt values are moved to `yearwall:corrupt:<year>:<timestamp>` and `load` returns `null`. `listYears` returns sorted ascending.

- [ ] **Step 1: Failing tests** — save then load returns equal doc; `listYears` after saving 2028 and 2027 is `[2027, 2028]`; `load(2030)` is `null`; with `'{not json'` stored under `yearwall:doc:2027`, `load(2027)` resolves `null` and a `yearwall:corrupt:2027:` key exists; same for valid JSON that fails `parseDocument`.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run — Expected: PASS.
- [ ] **Step 5:** Commit `feat(storage): add local storage adapter`.

---

### Task 7: Poster rendering + styles

**Files:** Create `src/render/poster.ts`, `src/styles/settings/_tokens.css`, `src/styles/generic/_reset.css`, `src/styles/elements/_base.css`, `src/styles/objects/_layout.css`, `src/styles/components/_poster.css`, `src/styles/components/_year-grid.css`; Test `tests/render/poster.test.ts`

**Interfaces:**
- Consumes: `CalendarDocument`, `buildYearGrid`, `pageSize`, `fitCells`, `clampCells`, `todayIso`.
- Produces: `renderPoster(doc: CalendarDocument, today: IsoDate): HTMLElement` — root `.poster` with inline CSS vars `--page-w`, `--page-h`, `--cell-w`, `--cell-h` (in `mm`); children `.poster__header` (`.poster__title`, `.poster__subtitle`) and `.year-grid` with `.year-grid__label`, `.year-grid__cell`, modifiers `--weekend`, `--empty`, `--today`; each cell has `data-date` and shows day number + weekday initial (`.year-grid__day`, `.year-grid__weekday`).

Header height for fitting: 60 mm; label column 20 mm; label row 8 mm (values to `fitCells`).

- [ ] **Step 1: Failing tests** — 12 × 31 cells for landscape; `[data-date="2027-01-02"]` has `--weekend`; 29 Feb 2027 cell has `--empty` and no `data-date`; cell matching `today` has `--today`; `--page-w` is `841mm`; title text equals `doc.title`; a 120-char title is rendered in `.poster__title` (CSS handles wrap, test only presence).
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement `renderPoster`. CSS: grid via CSS Grid using the vars; tokens for a calm "soft" look (thin 0.3 mm lines, light weekend shade, glass-friendly); poster scales to fit the viewport on screen with `transform: scale()` computed in `main.ts` (not in `renderPoster`); title uses `overflow-wrap: anywhere` and clamps to 2 lines.
- [ ] **Step 4:** Run — Expected: PASS.
- [ ] **Step 5:** Commit `feat(render): render year poster`.

---

### Task 8: Print export

**Files:** Create `src/export/print.ts`, `src/styles/utilities/_print.css`; Test `tests/export/print.test.ts`

**Interfaces:**
- Consumes: `CalendarDocument`, `pageSize`.
- Produces:
  - `pageRule(doc: CalendarDocument): string` → e.g. `@page { size: 841mm 594mm; margin: 0; }`
  - `printPoster(doc: CalendarDocument, win?: Window): void` — sets/updates a `<style id="yearwall-page">` with `pageRule`, then calls `win.print()`

Print CSS: hide everything except `.poster`, remove scale transform, remove `--today` styling, `print-color-adjust: exact`.

- [ ] **Step 1: Failing tests** — `pageRule` for A1 landscape equals `@page { size: 841mm 594mm; margin: 0; }`; for portrait `594mm 841mm`; `printPoster` with a fake window inserts exactly one `#yearwall-page` style (calling twice still one) and calls `print` once per call.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run — Expected: PASS.
- [ ] **Step 5:** Commit `feat(export): print poster to A1`.

---

### Task 9: Editor panel and wiring

**Files:** Create `src/editor/editor.ts`, `src/styles/components/_editor.css`; Modify `src/main.ts`, `index.html`; Test `tests/editor/editor.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: `mountEditor(root: HTMLElement, doc: CalendarDocument, onChange: (doc: CalendarDocument) => void, onPrint: () => void): void` — `.editor` form with fields: Year (number), Title, Subtitle, Orientation (landscape/portrait — portrait renders too, since `buildYearGrid` supports it), Cell width (mm, empty = auto), Cell height (mm, empty = auto), and a "Print poster" button.

`main.ts`: load current year's doc from `LocalStorageAdapter` (or create default), render editor + poster, on change → `touch` → save → re-render; changing Year loads/creates that year's doc.

- [ ] **Step 1: Failing tests** — typing in Title calls `onChange` with the new title; clearing Cell width sets `layout.cell.widthMm` to `undefined`; clicking "Print poster" calls `onPrint`; changing Orientation updates `poster.orientation`.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement editor + wiring.
- [ ] **Step 4:** Run `npm test && npm run lint && npm run build` — Expected: PASS.
- [ ] **Step 5: Real browser check (playwright-cli):** start `npm run dev`, open the page, screenshot landscape and portrait; reload and confirm the title persists; emulate print media and confirm only the poster is visible, one page, no today highlight. Generate a PDF with Chromium (`page.pdf({ preferCSSPageSize: true })`) and check it has 1 page sized 841 × 594 mm.
- [ ] **Step 6:** Commit `feat(editor): add editor panel and wire app`.

---

## Later phases (separate plans)

2. Data entry + Belgian holidays + school holidays — skills: `ecc:typescript-patterns`, `design:ux-copy`
3. Side blocks, year plan, themes — skills: `impeccable`, `design-taste-frontend`, `emil-design-eng`, `unslop`, `humanizer`
4. Periods × papers × orientations, bleed + crop marks — skills: `modern-web-guidance`, `playwright-cli`
5. iCal, PNG, JSON, display mode — skills: `ecc:api-design`, `ecc:frontend-patterns`
6. Home server (Node, SSE, Docker) — skills: `ecc:backend-patterns`, `ecc:docker-patterns`, `security-review`
7. GitHub Pages deploy — skills: `ecc:deployment-patterns`, `ecc:github-ops`; connector: GitHub via `gh` (Vercel optional for previews)
