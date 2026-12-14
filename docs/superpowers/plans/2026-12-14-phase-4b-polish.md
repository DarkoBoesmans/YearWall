# YearWall Phase 4b — Polish: whitespace, writing lines, filled days, livelier themes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Act on the owner's feedback after phase 4. This covers:
- open to-dos carry over to a new year;
- the same white space on every side of the poster;
- paper size moves to a "Print & export" section with a visible paper readout;
- writing lines roomy enough for markers;
- marked days filled with their colour instead of a thin band or dot;
- livelier themes: coloured paper, colour surfaces, new presets, and a dark screen theme.

**Owner decisions (2026-12-14):**
- Unfinished to-dos carry over.
- Themes take all four directions: coloured paper, colour surfaces, new presets, and a dark theme for screens.
- Marks: one item fills the whole day; several items split the day into horizontal colour stripes; label text stays.

**Architecture:**
- The model changes are small. `createYearFrom` keeps open to-dos. Document v5 adds `layout.blocks.lines` and new theme ids.
- Rendering changes:
  - header height comes from the title block;
  - marks become cell fills;
  - block pitch comes from a line-spacing setting.
- Themes stay TS data turned into CSS custom properties. They gain surface tokens (`--surface-header`, `--surface-month`, `--surface-weekend`) and a `screenOnly` flag.

**Tech Stack:** As before. No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-10-yearwall-design.md` §4, §7.3, §7.4, §7.5, §7.6, §7.7. Update the spec in Task 1 (to-do carry-over), Task 5 (filled days) and Task 7 (screen-only dark theme).

## Global Constraints

**Carried over and process**
- All earlier Global Constraints hold:
  - English, KISS, ITCSS + BEM, `Date.UTC`;
  - print is exactly 1 page (a print set is N pages);
  - the DOM contract;
  - `DocUpdate` flow;
  - radio groups for 2–4 options.
- Every task: TDD with a recorded RED run, and a Conventional Commit with a Co-Authored-By trailer. Never commit anything under `.superpowers/`.

**To-do carry-over:** `createYearFrom` keeps to-dos with `done === false`, with their original dates. They show as "earlier, unfinished" in the new year's To-do block. Done to-dos are dropped.

**White space**
- The poster's outer white space is the same on all four sides: `marginMm`, measured from the trim to the ink of the title's cap height, the grid and the blocks.
- The header height is computed from the title block (title lines × title size × 1.0 line height, plus subtitle plus a gap of `max(3mm, 6mm × scale)`). It is no longer a fixed 60 mm at A1.
- The title is trimmed to its cap height with `text-box: trim-both cap alphabetic` (Chromium). Where that is unsupported, offset it by the font's measured leading.

**Print & export section**
- A new editor section `Print & export` follows `Theme`. It contains, in this order:
  - `Paper` (moved from Layout);
  - `Bleed for a print shop` with mm;
  - `Crop marks`;
  - the `Print poster` button and its hint (moved from Poster settings);
  - `Print set` (moved from Layout).
- Layout keeps Period, Which, Orientation and Grid.
- The stage shows a quiet paper readout under the zoom toolbar's left edge, `A1 · 841 × 594 mm` (with bleed: `A1 · 841 × 594 mm + 3 mm bleed`). It is screen only.

**Writing lines**
- `layout.blocks.lines: 'narrow' | 'normal' | 'wide'`, default `'normal'`.
- Pitch at A1: narrow 9 mm, normal 12 mm, wide 15 mm. Scaled by `paperScale`, with floors of 6 / 7 / 8 mm.
- UI: choiceGroup `Line spacing` with `Narrow` / `Normal` / `Wide` in the Blocks panel, and the hint `Normal suits markers on glass.`
- `PLAN_MIN_ROWS` and the row budget use the new pitch.

**Filled days**
- Every mark (event, public holiday, school holiday, adventure, iCal later) fills its day cell with a tint of its colour at **28 %** (within the 35 % rule) over the paper and weekend shading.
- If a day has n marks (n ≤ 3), the cell splits into n equal horizontal stripes, in source order: adventure, event, public holiday, school holiday. With more than 3, it shows the first 2 stripes and a `+N` in the third.
- A range is one continuous fill across days.
- An adventure also gets a 0.6 mm inset accent border (scaled, minimum 0.3 mm) on its days, so it stays the boldest.
- The label text (holiday or event name) stays at the bottom of the cell, in ink-soft, inside the 30 % text zone. Labels are hidden in compact cells as before.
- Dots and bands are removed. Legend swatches become small filled squares; adventures keep their bordered square.
- In Ink, fills are greyscale (`--marks-filter`).
- Today keeps its screen-only outline on top.

**Livelier themes**
- **Coloured paper:**
  - Every light preset gets a clearly tinted but light paper. Relative luminance is at least 0.80, so it stays writable on glass, and ink/paper contrast is at least 7.
  - Soft: warm cream `#F6EFE3`. Bold: warm white `#FFF7EE`. Sea: pale blue `#EAF3F6`. Ink: white.
  - The Theme panel adds paper swatches `White`, `Cream`, `Sage`, `Blush`, `Sky`, `Sand`, each with luminance ≥ 0.80. They set `overrides.paper`; a custom colour input stays.
- **Colour surfaces:**
  - Tokens `--surface-header` (a band behind the header, full trim width, with the title inside the band's padding = margin), `--surface-month` (a fill behind month labels and the weekday header) and `--surface-weekend`.
  - Each preset defines them. Ink keeps them neutral.
  - A Theme panel checkbox `Colour surfaces` (default on, stored as `theme.surfaces: boolean`) switches back to paper-coloured surfaces.
- **New presets:** `Sunset` (warm peach paper, coral/plum accents), `Forest` (sage paper, deep green ink and accents) and `Retro` (sand paper, mustard/brown, slab-ish title font stack). All are light and follow the same contrast rules.
- **Dark screen theme:**
  - `Night`: dark paper `#14161B`, light ink, muted accents, marks at 35 % tint.
  - It has `screenOnly: true`. The theme panel shows `Night is made for screens and wallpapers. Printing uses lots of ink and you can't write on it.`
  - `Print poster` and `Print set` ask `confirm()` with that sentence before printing.
- **Preset picker:** 8 presets as a swatch-card radio grid. It is not a dropdown; the cards are radios in a grid, 4 per row.
- `THEME_IDS` = `soft, bold, ink, sea, sunset, forest, retro, night`.

**Document:** `DOCUMENT_VERSION` = 5. v4 migrates with `blocks.lines 'normal'` and `theme.surfaces true`. Unknown values fall back to defaults.

## Review Focus

1. **White space is equal** on A4/A1 × portrait/landscape × title lengths: measured gaps trim→title-cap, trim→grid-left, trim→blocks-right and trim→grid/blocks-bottom are within 0.5 mm (Task 2 check).
2. **Filled days stay writable:** no fill above 28 % per stripe. Stripes never exceed the cell. Ranges stay continuous across week-line and segment wraps. Today and weekend still read (Task 5).
3. **Wider lines don't break small paper:** A4 bottom blocks with `wide` still fit on 1 page, and habits stay visible (Task 4 check).
4. **Theme contrast:** every light preset has paper luminance ≥ 0.80, ink/paper ≥ 7 and ink-soft/paper ≥ 4.5. Night has ink/paper ≥ 7. Month colours are ≥ 3:1 against paper and against `--surface-month` (Tasks 6–7, a loop test).
5. **Carry-over** keeps open to-dos and never duplicates them when a year is recreated (Task 1).

## File Structure

```
src/model/new-year.ts, src/model/document.ts (v5)
src/core/blocks.ts (lines → pitch), src/core/title.ts (header height)
src/render/poster.ts (header, readout var), src/render/marks.ts + _marks.css (fills/stripes), src/render/blocks.ts (legend swatches)
src/editor/editor.ts, layout-panel.ts, blocks-panel.ts, theme-panel.ts, export-panel.ts (new: Print & export)
src/themes/theme.ts (presets, surfaces, screenOnly, paper swatches)
src/main.ts (paper readout, Night confirm), src/stage/paper-readout.ts
scripts/check-print.mjs
```

---

### Task 1: Unfinished to-dos carry over

**Files:**
- Modify: `src/model/new-year.ts` and the spec §7.3.
- Test: `tests/model/new-year.test.ts`.

**Interfaces:** `createYearFrom(previous, year, now)` keeps `previous.todos.filter(t => !t.done)`.

- [ ] **Step 1: Write failing tests.** 2 open to-dos and 1 done to-do in 2026 → the 2027 doc has the 2 open ones with the same ids and dates. `todayList(doc2027.todos, '2027-01-02')` lists both.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Spec §7.3: "To-dos: unfinished ones carry over; done ones don't".
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(model): carry unfinished to-dos into a new year`.

---

### Task 2: Equal white space around the poster

**Files:**
- Modify: `src/core/title.ts`, `src/render/poster.ts` (`chromeMm`, header), `_poster.css`.
- Test: `tests/render/poster.test.ts`, check-print.

**Interfaces:**
- `headerHeightMm(titleSizeMm: number, titleLines: 1 | 2, scale: number): number`.
- `fittedCell` uses it, replacing the fixed `HEADER_MM` floor logic. Keep a floor so the subtitle fits.

- [ ] **Step 1: Write failing tests.**
  - `headerHeightMm` for an A1 title of 30 mm on 1 line equals `30 + subtitle + gap`.
  - check-print: on A4P, A4L, A1P and A1L with short and long titles, the gaps (title cap top − trim top) and (trim left → grid left) differ by ≤ 0.5 mm. Measure the cap top with a Range on the title's text.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** `text-box` trimming with a fallback.
- [ ] **Step 4: Run** `npm test && npm run check:print`. Expected: PASS. LOOK at the A1 and A4 PDFs rendered to PNG.
- [ ] **Step 5: Commit** `fix(render): equal white space on every side`.

---

### Task 3: Print & export section and paper readout

**Files:**
- Create: `src/editor/export-panel.ts`, `src/stage/paper-readout.ts`.
- Modify: `editor.ts`, `layout-panel.ts`, `main.ts`, `_zoom.css`.
- Test: `tests/editor/export-panel.test.ts`, `tests/editor/layout-panel.test.ts`, `tests/stage/paper-readout.test.ts`.

**Interfaces:**
- `mountExportPanel(doc, onChange, onPrint, onPrintSet): { root; refresh(doc) }`.
- `paperReadout(doc): string`, for example `A1 · 841 × 594 mm`, `A4 · 210 × 297 mm + 3 mm bleed`.
- Rendered as `.sheet-stage__paper` (screen-only, `aria-live="polite"`).

- [ ] **Step 1: Write failing tests.**
  - Layout no longer has `paper`, `bleed`, `cropMarks`, or the print set.
  - Export has them in order with the same names and values, so check-print selectors keep working.
  - The readout strings.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run check:print`. Expected: PASS. LOOK at a screenshot of the editor and stage.
- [ ] **Step 5: Commit** `feat(editor): print and export section with a paper readout`.

---

### Task 4: Roomier writing lines

**Files:**
- Modify: `src/core/blocks.ts`, `src/model/document.ts` (v5: `blocks.lines`, `theme.surfaces`), `blocks-panel.ts`, `render/blocks.ts`.
- Test: `tests/core/blocks.test.ts`, `tests/model/document.test.ts`, `tests/editor/blocks-panel.test.ts`.

**Interfaces:**
- `blockMetrics(scale, lines)` uses the Global Constraints pitches and floors.
- `DOCUMENT_VERSION = 5`; the v4 → v5 defaults.

- [ ] **Step 1: Write failing tests.**
  - Pitch at A1: normal = 12, wide = 15.
  - A4 normal = 7 (floor).
  - v4 doc → `lines 'normal'` and `surfaces true`, otherwise deep-equal.
  - The panel emits `lines`.
  - check-print: A4 portrait, bottom, Large, `wide`, all blocks → 1 page, and every habit row is inside.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run check:print`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(blocks): roomier writing lines with a line spacing choice`.

---

### Task 5: Filled days

**Files:**
- Modify: `src/render/marks.ts`, `_marks.css`, `src/render/blocks.ts` (legend swatches), `src/render/week-grid.ts` / `month-rows.ts` (fill layer below the number), spec §7.4.
- Test: `tests/render/marks.test.ts`, `tests/render/week-grid.test.ts`, check-print.

**Interfaces:**
- `renderMarks(marks, edges?)` returns `.day-fill` containing up to 3 `.day-fill__stripe` elements (`--mark-color` inline, `data-source`), plus `.day-fill__more` (`+N`) and `.day-marks__label` (text).
- Source order and the stripe rule are as in Global Constraints. An adventure stripe gets `.day-fill__stripe--adventure`.

- [ ] **Step 1: Write failing tests.**
  - 1 mark → 1 stripe at full height.
  - 2 marks → 2 stripes in source order.
  - 5 marks → 2 stripes plus `+3`.
  - The stylesheet tint is 28 %.
  - Legend swatch class.
  - check-print: on A1 and A4, a day's stripes lie inside the cell; a range across a week wrap has fills on both lines.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Frontend-design: fills sit under the day number, weekend shading stays visible under a fill, and today's outline is on top.
- [ ] **Step 4: Run** `npm test && npm run test:tz && npm run check:print`. Expected: PASS. LOOK at crops on A1 months, A1 weeks and A4 weeks.
- [ ] **Step 5: Commit** `feat(marks): fill marked days with their colour`.

---

### Task 6: Coloured paper and colour surfaces

**Files:**
- Modify: `src/themes/theme.ts`, `theme-panel.ts`, poster, grid and blocks CSS (use the surface tokens).
- Test: `tests/themes/theme.test.ts`, `tests/editor/theme-panel.test.ts`.

**Interfaces:**
- `PAPER_SWATCHES: { label: string; color: string }[]`.
- `Theme.surfaces: boolean`.
- `themeVars` emits the `--surface-*` vars, which equal the paper when surfaces are off.
- Panel: swatch buttons (radio group `paperSwatch` plus `Custom`) and the checkbox `Colour surfaces`.

- [ ] **Step 1: Write failing tests.**
  - Every light preset and every swatch has luminance ≥ 0.80 and ink/paper ≥ 7.
  - Surfaces off → `--surface-header` equals the paper.
  - A swatch click emits `overrides.paper`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run check:print`. Expected: PASS. LOOK at Soft, Bold and Sea at A1 Fit.
- [ ] **Step 5: Commit** `feat(themes): coloured paper and colour surfaces`.

---

### Task 7: New presets and a dark screen theme

**Files:**
- Modify: `src/themes/theme.ts`, `theme-panel.ts`, `main.ts` (confirm before printing Night), spec §7.6.
- Test: `tests/themes/theme.test.ts`, `tests/editor/theme-panel.test.ts`.

**Interfaces:**
- `THEME_IDS` gains `sunset`, `forest`, `retro`, `night`.
- `PRESETS[id].screenOnly?: boolean`.
- `confirmPrint(doc, win): boolean` returns true unless the theme is screen-only and the user cancels.

- [ ] **Step 1: Write failing tests.**
  - Contrast loop over all presets (light rules for the light ones; ink/paper ≥ 7 for Night).
  - The month colours of every preset are ≥ 3:1 against the paper and the month surface.
  - The Night note is shown.
  - `confirmPrint` with Night and `confirm → false` returns false and does not print.
  - The picker renders 8 radio cards.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Frontend-design: each preset has its own character, the light ones stay writable, and Night suits a wall screen.
- [ ] **Step 4: Run** `npm test && npm run check:print`. Expected: PASS. Screenshot all 8 presets at A1 landscape Fit (`.check-out/theme-<id>.png`) and LOOK.
- [ ] **Step 5: Commit** `feat(themes): sunset, forest, retro and a night screen theme`.

---

### Task 8: Browser checks and screenshots

**Files:**
- Modify: `scripts/check-print.mjs`.

Cases:
- the equal-white-space matrix (if not already complete from Task 2);
- every preset prints 1 page;
- Night print: the confirm stub returns false, so no print;
- filled days on A4 and A1 (stripes inside cells);
- `wide` lines on A4 bottom;
- the paper readout text updates on a paper change;
- v4 seed → v5.

Screenshots at deviceScaleFactor 2: `polish-a1.png`, `polish-a4.png`, `theme-grid.png` (all 8 presets as small tiles).

- [ ] **Step 1: Write the cases.** Run `npm run check:print`. Expected: 0 FAIL. Paste the full output into the report.
- [ ] **Step 2: LOOK** at the screenshots.
- [ ] **Step 3: Commit** `test(print): cover white space, fills, lines and new themes`.
