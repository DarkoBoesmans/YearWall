# YearWall Phase 3 — Layouts, Periods, Paper Sizes & Print-Shop Output Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every poster can be a year, half year, third of a year, quarter or month; on A4, A3, A2 or A1; portrait or landscape; laid out either as **month rows** (today's grid) or as a **week grid** (one week per row, months flowing into each other, so there are no awkward empty days at month ends); with optional bleed and crop marks for a print shop.

**Owner decisions (2026-12-12/14):** phase order swapped — this "layouts & periods" phase comes before side blocks/themes (now phase 4). Week grid inspired by a "52 weekends" calendar reel: borrow the layout idea only, never its name, art or branding. Choices with 2–3 options are styled radio groups, never dropdowns (helper `src/editor/choice.ts` from branch feat/radio-choices).

**Architecture:** Pure models in `core/` (`period.ts` date range per period; `week-grid.ts` week layout; existing `grid.ts` generalised to a month subset; `paper.ts` gains bleed). Document v3 adds period, grid kind, bleed and crop marks (migration from v2). Rendering splits into `render/month-rows.ts` and `render/week-grid.ts` behind `renderPoster`. Print rule and crop marks in `export/print.ts` + `render/crop-marks.ts`. Mark sizes scale with the cell (`--cell-h`) so small papers stay legible and within the 30% rule.

**Tech Stack:** As before. No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-10-yearwall-design.md` §2, §5 (paper sizes, bleed 3 mm), §7.3 `poster`, §7.4, §7.7, §7.12.

## Global Constraints

- All earlier Global Constraints hold (English, KISS, no frameworks, ITCSS + BEM, `Date.UTC` date math, ISO dates, months 1–12, weeks start Monday, marks ≤ bottom 30% of a cell, tints ≤ 35%, print = exactly 1 page of the sheet size, DOM contract `#app > .editor + .sheet-stage > .poster`).
- **Periods** (`poster.period`): `{ kind: 'year' }`, `{ kind: 'half', index: 1|2 }` (Jan–Jun, Jul–Dec), `{ kind: 'third', index: 1|2|3 }` (Jan–Apr, May–Aug, Sep–Dec), `{ kind: 'quarter', index: 1..4 }`, `{ kind: 'month', index: 1..12 }`. Labels, exactly: `Year`, `Half year`, `Third of a year`, `Quarter`, `Month`; which-one labels `H1`/`H2` shown as `Jan – Jun`/`Jul – Dec`, thirds `Jan – Apr`/`May – Aug`/`Sep – Dec`, quarters `Q1 (Jan – Mar)`…, months full English names.
- **Grid kinds** (`layout.grid`): `'months'` (month rows/columns, days 1–31; today's grid) and `'weeks'` (one week per line, Mon–Sun). UI labels `Months` / `Weeks`. A `month` period always renders as weeks (classic month calendar, big cells; grid choice hidden).
- **Week grid**: portrait → weeks are rows, 7 day columns (Mon … Sun header); landscape → weeks are columns, 7 day rows. Lines cover only the period's dates; days before the period start in the first week and after the period end in the last week are rendered as **blank outside cells** (no number, no marks, not clickable). Each cell shows the day number; the first day of each month shows the month's short name with it. A month boundary is a heavier line (`--line-month`, 0.8 mm) drawn on the cell edges between two months (a stepped line). A label rail beside the weeks shows each month's short name next to the week its 1st falls in. Weekend columns/rows shaded. ISO week numbers in the rail are optional — not in this phase.
- **Paper**: A4 210×297, A3 297×420, A2 420×594, A1 594×841 mm. UI as a radio group `A4 A3 A2 A1`. Orientation radio `Landscape` / `Portrait`.
- **Bleed & crop marks** (`poster.bleed: { enabled: boolean; mm: number }`, default `{ enabled: false, mm: 3 }`; `poster.cropMarks: boolean`, default `false`): with bleed on, the printed sheet is paper + 2×bleed in each direction, the poster's background extends into the bleed, all content stays inside the trim minus margin. Crop marks: 0.25 mm black lines, 5 mm long, offset 2 mm from the trim corner, drawn outside the trim (they need bleed or margin space: crop marks force at least a 7 mm outer area — when bleed is off and crop marks on, the sheet grows by 7 mm per side). Print sheet size = the `@page` size. Screen Fit uses the sheet size (incl. bleed).
- **Default sizes** per paper (screen and print): header, label rail and text sizes scale with the paper short side relative to A1 (`scale = shortSide / 594`), with floors so A4 stays readable: day number ≥ 2.2 mm, title ≥ 8 mm. Mark sizes derive from the cell height (`--cell-h`): bands `max(0.8mm, 3% of cell-h)`, dots `max(1.2mm, 4%)`, labels `max(1.6mm, 5%)`, still capped by the 30% rule.
- `DOCUMENT_VERSION` = 3; v2 (and v1 via v2) migrate with defaults `period {kind:'year'}`, `grid 'months'`, bleed off, crop marks off. No data loss.
- Every task: TDD, Conventional Commit with a Co-Authored-By trailer for the committing model.

## Review Focus

1. **One page, exact size** — every period × paper × orientation × grid (× bleed on/off) prints exactly 1 page at the sheet size; nothing overflows the trim (Task 9).
2. **Week grid correctness** — first/last partial weeks, years starting on Sunday, leap years, 53-week years (e.g. 2026 starts Thursday), month boundary step lines on the right edges, months starting on Monday (boundary is a straight horizontal line) (Task 3).
3. **Marks on every layout** — events, holidays, ranges spanning months show on both grids; range band positions (`start/middle/end`) still read right when a range wraps to the next week line (Task 5).
4. **Small paper** — A4 year poster stays legible: marks scale, 30% rule holds, title fits (Tasks 6, 9).
5. **v2 documents** migrate without loss (Task 2).

## Skills to use while executing

| Task | Skills |
|---|---|
| all | `superpowers:test-driven-development`, `superpowers:verification-before-completion` |
| 1, 3 | `ecc:typescript-patterns` |
| 2 | `ecc:database-migrations` |
| 4, 5, 6, 7 | `official-skills-extras:frontend-design`, `ecc:accessibility` |
| 8 | `design:ux-copy`, `ecc:accessibility` |
| 9 | `playwright-cli` |
| end | `superpowers:requesting-code-review` |

## File Structure

```
src/core/period.ts           # Period type, periodRange, periodMonths, labels (pure)
src/core/week-grid.ts        # week layout model (pure)
src/core/grid.ts             # (modify) month-rows grid for a month subset
src/core/paper.ts            # (modify) sheetSize with bleed/crop area
src/model/document.ts        # (modify) v3 + migration
src/render/poster.ts         # (modify) dispatch to month-rows / week-grid, sheet + trim boxes
src/render/month-rows.ts     # today's grid body, extracted
src/render/week-grid.ts      # week grid body
src/render/crop-marks.ts     # crop mark elements
src/export/print.ts          # (modify) @page = sheet size
src/editor/layout-panel.ts   # Period / which one / Paper / Orientation / Grid / Bleed / Crop marks
src/styles/components/_week-grid.css, _crop-marks.css, (modify) _marks.css, _poster.css
docs/superpowers/specs/2026-12-10-yearwall-design.md  # (modify) week grid + phase order
scripts/check-print.mjs      # (modify) matrix
```

---

### Task 1: Period model + spec update

**Files:** Create `src/core/period.ts`; Modify `docs/superpowers/specs/2026-12-10-yearwall-design.md` (§7.4 add the week grid; §7.12 phase order: 3 layouts & periods, 4 side blocks/plan/themes); Test `tests/core/period.test.ts`.

**Interfaces:** Produces
- `type Period = { kind: 'year' } | { kind: 'half'; index: 1|2 } | { kind: 'third'; index: 1|2|3 } | { kind: 'quarter'; index: 1|2|3|4 } | { kind: 'month'; index: number }`.
- `periodMonths(period): number[]` (e.g. third 2 → [5,6,7,8]).
- `periodRange(year, period): { start: IsoDate; end: IsoDate }`.
- `isValidPeriod(value: unknown): value is Period`.
- `PERIOD_KIND_LABELS`, `periodOptionLabel(period): string` (exact labels per Global Constraints).

- [ ] Step 1: failing tests (each kind's months and range; leap Feb in a quarter/half; invalid index rejected; labels exact).
- [ ] Step 2: Run — FAIL. Step 3: implement + spec edit. Step 4: `npm test` PASS.
- [ ] Step 5: Commit `feat(core): period model`.

---

### Task 2: Document v3 + migration

**Files:** Modify `src/model/document.ts`, `src/model/new-year.ts` (copies poster/layout as before); Test `tests/model/document.test.ts`.

**Interfaces:** `poster: { paper; orientation; marginMm; period: Period; bleed: { enabled: boolean; mm: number }; cropMarks: boolean }`, `layout: { cell; gutterMm; grid: 'months' | 'weeks' }`. `DOCUMENT_VERSION = 3`. Parse v1/v2 → v3 defaults; invalid period/grid/bleed → defaults (not rejection); bleed mm clamped 0–10.

- [ ] Steps: failing tests (v2 doc → v3 defaults, all else equal; v1 doc still migrates; invalid values → defaults; round trip) → FAIL → implement → PASS → commit `feat(model): document v3 with period, grid and bleed`.

---

### Task 3: Week grid model

**Files:** Create `src/core/week-grid.ts`; Modify `src/core/grid.ts` (month-rows for `periodMonths`); Test `tests/core/week-grid.test.ts`, `tests/core/grid.test.ts`.

**Interfaces:** Produces
- `interface WeekCell { date: IsoDate | null; day: number; month: number; isWeekend: boolean; isMonthStart: boolean; edges: { top: boolean; right: boolean; bottom: boolean; left: boolean } }` — `date: null` for outside cells; `edges.* = true` where a month boundary runs along that edge (in reading order of the line: for a week line, `left` boundary between the previous day of another month; `top` boundary against the same weekday one line above in another month; etc.).
- `interface WeekGrid { lines: WeekCell[][]; monthStarts: { month: number; line: number }[] }` — each line is one week Mon→Sun.
- `buildWeekGrid(range: { start: IsoDate; end: IsoDate }): WeekGrid`.
- `buildYearGrid` becomes `buildMonthGrid(year, months: number[], orientation)` (keep `buildYearGrid` as a thin wrapper for existing callers).

- [ ] Step 1: failing tests — 2026 (starts Thu): 53 lines, first line Mon–Wed outside; 2027 (starts Fri) line count; 2028 leap; a month starting on Monday has only `top` edges on its first line; Feb 2026 → Mar boundary step; quarter Q2 range; single month (May 2026) lines; weekend flags; `monthStarts`.
- [ ] Step 2 FAIL → Step 3 implement → Step 4 PASS (`npm test`, `npm run test:tz`) → commit `feat(core): week grid model`.

---

### Task 4: Render the week grid (+ extract month rows)

**Files:** Create `src/render/month-rows.ts` (extract current body from poster.ts, months subset), `src/render/week-grid.ts`, `src/styles/components/_week-grid.css`; Modify `src/render/poster.ts`; Test `tests/render/week-grid.test.ts`, `tests/render/poster.test.ts`.

**Interfaces:** `renderWeekGrid(grid: WeekGrid, orientation, marks, today): HTMLElement` → `.week-grid` (`--portrait`/`--landscape`), cells `.week-grid__cell` with `data-date` (not on outside cells, which get `--outside`), `--weekend`, `--today`, month boundary classes `--edge-top/right/bottom/left`, month label `.week-grid__month` in the first cell of a month, rail `.week-grid__rail` with `.week-grid__rail-label`; header of weekday initials (`M T W T F S S`). Landscape: transpose (weeks as columns). `renderPoster` picks month rows vs week grid from `layout.grid` (month period → weeks) and fits cells for that layout. Click-a-day keeps working (`data-date`).

- [ ] Steps: failing DOM tests (cell count = lines×7; outside cells have no data-date; boundary classes on the Feb/Mar step; month label on 1st; landscape transposed; poster uses week grid when `grid: 'weeks'` and for a month period) → FAIL → implement (frontend-design: calm, the month step line must read clearly, light rail) → PASS → commit `feat(render): week grid layout`.

---

### Task 5: Marks on both layouts

**Files:** Modify `src/render/marks.ts`, `src/render/week-grid.ts`, `src/core/marks.ts` only if needed; Test `tests/render/week-grid.test.ts`.

Range bands are positional (`start/middle/end/single`) per day; on the week grid a band must visually break at the line end and restart on the next line: a band day that is the last cell of a line renders as `end`, the first cell of a line as `start` (unless it is the range's own start/end). Same on month rows already (row = month). Implement as a render-time adjustment, keep `buildMarks` unchanged.

- [ ] Steps: failing tests (a Mon–Sun-crossing range gets `end` on Sunday and `start` on the next Monday; single-day range on a line edge stays `single`) → FAIL → implement → PASS → commit `feat(render): marks wrap on week lines`.

---

### Task 6: Paper sizes and scaling

**Files:** Modify `src/render/poster.ts`, `src/styles/components/_poster.css`, `_year-grid.css`, `_week-grid.css`, `_marks.css`; Test `tests/render/poster.test.ts`.

Header height, label rail, title/subtitle and day-number sizes scale per Global Constraints (`--paper-scale` custom property set by `renderPoster`); mark sizes derive from `--cell-h`. Check `titleSizeMm` still fits on A4.

- [ ] Steps: failing tests (A4 sets `--paper-scale` ≈ 0.354; title on A4 portrait ≥ 8 mm; marks CSS uses `--cell-h` — assert via computed custom properties where happy-dom allows, otherwise via the inline vars) → FAIL → implement → PASS → commit `feat(render): scale poster to paper size`.

---

### Task 7: Bleed and crop marks

**Files:** Modify `src/core/paper.ts` (`sheetSize(paper, orientation, bleed, cropMarks): { sheet: SizeMm; trimOffsetMm: number }`), `src/export/print.ts` (`@page` = sheet), `src/render/poster.ts` (poster = sheet box with a `.poster__trim` box inside), `src/main.ts` (Fit uses sheet), `src/styles/utilities/_print.css`; Create `src/render/crop-marks.ts`, `src/styles/components/_crop-marks.css`; Test `tests/core/paper.test.ts`, `tests/export/print.test.ts`, `tests/render/crop-marks.test.ts`.

- [ ] Steps: failing tests (A1 landscape bleed 3 → 847×600 sheet, offset 3; crop marks without bleed → +7 per side; `pageRule` uses sheet; 8 crop mark lines at the 4 trim corners, outside the trim) → FAIL → implement → PASS → commit `feat(print): bleed and crop marks`.

---

### Task 8: Layout panel in the editor

**Files:** Create `src/editor/layout-panel.ts`, `src/styles/components/_layout-panel.css` (if needed); Modify `src/editor/editor.ts` (move Orientation into it; keep `name` attributes stable); Test `tests/editor/layout-panel.test.ts`.

Section heading `Layout`. Controls, in order: `Period` (5 kinds → select), `Which` (select of the kind's options; hidden for Year), `Paper` (radio `A4 A3 A2 A1`), `Orientation` (radio), `Grid` (radio `Months`/`Weeks`; hidden for Month period, with a note `Month posters use weeks.`), `Bleed` (checkbox `Bleed for a print shop` + number `mm`, 0–10), `Crop marks` (checkbox). Uses the `choiceGroup` helper. Emits only `poster`/`layout` changes; cell-size hints ("Max N mm") update for the new layout.

- [ ] Steps: failing tests (labels exact; switching to Quarter shows Q1–Q4; Month hides Grid and shows note; emits doc changes; radios are real radio groups) → FAIL → implement → PASS → commit `feat(editor): layout panel for period, paper and grid`.

---

### Task 9: Browser check matrix

**Files:** Modify `scripts/check-print.mjs`.

- [ ] Step 1: For every period kind (year, half 2, third 3, quarter 1, month 2) × paper (A4, A1) × orientation × grid (months, weeks; month period weeks only): PDF is exactly 1 page at the sheet size; poster content inside the trim; no page errors. Plus: A2 + A3 year landscape weeks; bleed on (A1 landscape → 847×600); crop marks on (8 lines visible in print); a seeded vacation crossing a week line shows `end`/`start` bands; A4 year: marks within 30% of the cell; v2 document seed migrates. Screenshots: `.check-out/weeks-portrait.png`, `weeks-landscape.png`, `month-may.png`, `a4-year.png`.
- [ ] Step 2: Run `npm run check:print` — all PASS; paste full output. Step 3: Commit `test(print): cover periods, papers, grids and bleed`.
