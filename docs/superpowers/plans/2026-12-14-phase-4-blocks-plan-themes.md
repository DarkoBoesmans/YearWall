# YearWall Phase 4 — Side Blocks, Year Plan & Themes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Owner additions (2026-12-14, after the plan review):**
- The stage opens on Fit and centres the poster, and re-fits on every layout change.
- Week-grid fixes: borders next to blank cells, the February label, and readability for long periods by wrapping the weeks into segments.
- Leap years are already covered by tests; no change.
- An optional colour per month within a theme.
- A "print set": the whole year as one PDF with one page per month, quarter, third or half, to take to a print shop in one go.

**Goal:** The poster gets toggleable side blocks (Year plan, To-do, Notes, Legend), placed to the right of or below the grid. It also gets a motivational year plan (big goal, adventures marked boldly on the grid, a habit per quarter with optional tracking), a to-do list for today, and four editable themes (Soft, Bold, Ink, Sea).

**Architecture:**
- **Edits:** to stop stale copies, the editor emits *update functions* (`(doc) => doc`) instead of whole documents. `main.ts` is the single owner of the document. Clicks inside the poster (tick a to-do, tick a habit) use the same path.
- **Model:** new parts live in their own modules (`model/plan.ts`, `model/todos.ts`, `themes/theme.ts`). `document.ts` composes them in v4.
- **Space:** blocks reserve space through `core/blocks.ts`, which `fitCells` subtracts.
- **Themes:** themes are TS data turned into CSS custom properties on `.poster`. There are no new stylesheets per theme, so the later PNG export and display mode get the theme for free.

**Tech Stack:** As before: Vite, TypeScript, Vitest with happy-dom, Playwright check script. No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-10-yearwall-design.md` §2, §4 (anti-goals), §7.3 (`layout` side blocks, `theme`, `plan`, `habitLog`, `todos`, `notes`, new-year rules), §7.4 (adventures marker, today screen-only), §7.5, §7.6.

## Global Constraints

**Carried over**
- All earlier Global Constraints hold:
  - English, KISS, no frameworks, ITCSS + BEM.
  - `Date.UTC` date math, ISO dates, months 1–12, weeks start on Monday.
  - Marks take at most the bottom 30% of a cell; tints are at most 35%.
  - Print is exactly 1 page at the sheet size.
  - DOM contract `#app > .editor + .sheet-stage > .poster`; today is shown on screen only.
  - Choices with 2–4 options are styled radio groups (`choiceGroup`), never selects.
- **Anti-goals (§4):**
  - Never use The Big A## Calendar's or YAAG's names or methods (no "1-6-4", no "Misogi").
  - Default counts are **1 big goal, 5 adventure slots, 1 habit per quarter**.
  - The poster must stay writable on glass: light paper in every theme, mostly empty ruled writing zones.

**Blocks**
- `layout.blocks = { items: BlockKind[]; position: 'right' | 'bottom'; size: 's' | 'm' | 'l' }`.
  - `BlockKind = 'plan' | 'todo' | 'notes' | 'legend'`, always rendered in that order.
  - Default (new and migrated docs): `{ items: ['plan', 'notes', 'legend'], position: 'right', size: 'm' }`.
- **Copy (exact):**
  - Block titles: `Year plan` (renamable), `To-do`, `Notes`, `Legend`.
  - Panel section titles: `Blocks`, `Year plan`, `Theme`.
  - Radio labels: position `Right` / `Bottom`; size `Small` / `Medium` / `Large`.
- **Space:**
  - Block area = fraction of the content box (page minus 2 × margin; for bottom, also minus header). Fractions: s 0.20, m 0.26, l 0.32.
  - Plus a gap of `max(4, 10 × paperScale)` mm between grid and blocks. Values are rounded down to 0.1 mm.
  - No items means no reserved space.
- **Rendering:**
  - On paper: each block is a header plus lightly ruled lines (line pitch `max(6mm, 9mm × paperScale)`).
  - Typed text (notes, plan) is printed. Interactive bits (to-do list, habit ticks) are screen-only; print shows empty checkbox rows for To-do.
  - Text never overflows its block: clip with ellipsis or line-clamp.

**Year plan**
- Structure:
  ```
  plan = { title: 'Year plan',
           goal: { label: 'Big goal', text: '', show: true },
           adventures: { label: 'Adventures', show: true, slots: 5, items: Adventure[] },
           habits: { label: 'Habits', show: true, items: { q1: '', q2: '', q3: '', q4: '' } },
           tracking: false }
  ```
  - `Adventure = { id, title, start?: IsoDate, end?: IsoDate }`. Slots are 1–12; rendered slots = `min(12, max(slots, items.length))`.
  - Habit rows are labelled `Q1`…`Q4`.
- Dated adventures get a distinct, bolder marker on the grid:
  - mark source `'adventure'`, colour `var(--color-accent)`;
  - band 1.6× the normal band height;
  - single day: a diamond;
  - still inside the 30% rule.
- Habit tracking (off by default):
  - `habitLog: Record<'q1'|'q2'|'q3'|'q4', IsoDate[]>`.
  - Ticking is screen-only, in the Year plan block, for the quarter containing today, and only when today is in the document's year.
  - It never adds marks to the grid. Copy: button `Done today` with `aria-pressed`; count `N days this quarter`.

**To-do**
- `todos: { id, date: IsoDate, text, done }[]`.
- The To-do block on screen lists today's items plus unfinished earlier ones, oldest first. Earlier items show their date as `12 Mar`.
- Each item has a checkbox (toggles `done`) and a delete button (`aria-label="Delete to-do"`).
- Done earlier items disappear; done items from today stay, struck through.
- To-dos are added through the Add form: the type radio becomes `Birthday` / `Vacation` / `Event` / `To-do`. To-do hides Category. Click-a-day prefills the date.

**Notes**
- `notes: string`, edited in a textarea (`Notes`) in the Blocks panel.
- Hint: `Printed in the Notes block. Leave it empty to write on the glass.`

**Themes**
- Shape: `theme = { preset: 'soft' | 'bold' | 'ink' | 'sea'; overrides: { paper?, ink?, accent?, weekend? (#rrggbb), titleScale?, dayScale? (0.6–1.6) } }`.
- Presets: Soft is the current look and the default. Labels: `Soft`, `Bold`, `Ink`, `Sea`.
- Every preset has a light paper, ink-on-paper contrast of at least 7:1, and ink-soft of at least 4.5:1.
- Bold:
  - white paper, near-black ink, warm weekend tint, accent `#E4572E`;
  - heavy sans headline (weight 900) with `titleScale` 1.15.
- Ink:
  - white paper, black ink, grey lines and weekend;
  - marks rendered greyscale (`--marks-filter: grayscale(1)`), the most glass-friendly preset.
- Sea: pale blue-white paper, navy ink, teal accent.
- Exact palettes are left to the builder (§8) within these rules.
- Theme panel:
  - preset radio (swatch cards);
  - colour inputs `Paper`, `Ink`, `Accent`, `Weekend` showing the effective value;
  - ranges `Title size` and `Day number size` (60–160 %);
  - button `Reset to preset`.
  - Switching preset clears overrides.
  - When ink-on-paper contrast drops below 4.5:1, show `Low contrast: text may be hard to read.`

**Stage (owner)**
- With nothing stored, zoom is Fit. The poster is centred horizontally and vertically when it is smaller than the stage; when it is larger it scrolls, with the top-left reachable.
- Any layout change (paper, orientation, period, grid, cell size, blocks, bleed, crop marks) switches zoom back to Fit.

**Week grid (owner)**
- Every in-range cell draws a normal line on an edge whose neighbour is an outside cell or the grid edge, so no day ever lacks a top or left border. The same goes for month-rows cells next to non-existent days (e.g. 30 Feb).
- The rail label for a month sits on the line where that month has the most days (the earlier line on a tie). This fixes "Feb" showing beside a week that is mostly January.
- **Segments:** a period of more than one month is split into `k` equal groups of consecutive months, each its own week grid. Portrait places the segments side by side, each with its own weekday header and rail. Landscape stacks them, each with its own weekday rail.
- `k` is chosen from the divisors of the month count (at most 6) as the one whose fitted cell aspect (width / height) is closest to 1.2, minimising `|ln(aspect / 1.2)|`. A month period always has `k = 1`.
- A week that crosses a segment boundary appears in both segments; the days outside each segment are blank.

**Month colours (owner)**
- `theme.monthColors: boolean`, default `false`. Each preset has a 12-colour palette (`--month-1` … `--month-12`) that harmonises with the preset and is muted enough for marker writing.
- When on, each month's colour is used for:
  - its rail label and its first-day month tag;
  - a 1 mm strip in the rail beside that month's lines (week grid) or beside its row (month rows);
  - the period title of a month poster.
- No cell fills. Ink keeps greyscale shades.
- Panel checkbox `Colour per month`.

**Print set (owner)**
- Layout panel subsection `Print set`:
  - choiceGroup `split` with `Months` / `Quarters` / `Thirds` / `Halves`;
  - button `Print set (N pages)`.
- It prints one PDF with one page per period of the current year, all with the current paper, orientation, grid, bleed, crop marks, blocks and theme. Each page equals the single-poster output for that period.
- The page count is exactly N (12/4/3/2) at the sheet size.
- The DOM is a hidden `.print-set` container of posters, used only during that print. The normal one-page print is unchanged.

**Document and process**
- `DOCUMENT_VERSION` = 4.
- v3 (and older via the chain) migrates with defaults and no data loss.
- Invalid parts fall back to defaults; they never reject the document.
- **New year (§7.3):** keeps blocks, theme and the plan's *structure* (title, labels, show flags, slots, tracking). It clears goal text, adventures and habit texts, and drops todos, notes and habitLog.
- Every task: TDD, and a Conventional Commit with a Co-Authored-By trailer for the committing model.

## Review Focus

0. **Stage and week grid (owner reports):**
   - a portrait poster is centred, not hugging the editor;
   - Feb 2026 (starts on a Sunday) shows its label on the Feb 2 line;
   - Jan 1 2026 has a top and a left line;
   - a year week grid has cells close to square (Tasks 1, 2).
1. **Stale copies:** tick a to-do on the poster, then edit the title or add an event. The to-do stays ticked. Every editor path emits update functions (Task 3 test, Task 8 test).
2. **Small paper with big blocks:** A4 portrait, blocks at the bottom, size Large, every block on. Grid and blocks still fit on 1 page, nothing leaves the trim, and cells shrink instead (Task 5 fit test, Task 14 matrix).
3. **Long content:**
   - a 2,000-character note;
   - 12 adventures with long titles;
   - long habit texts;
   - 30 open to-dos.

   The blocks clip and never push the poster past one page (Task 6/7 tests, Task 14 check).
4. **Contrast-breaking overrides:** ink equals paper, or an invalid colour in storage. The stored value falls back to the preset, and a low-contrast choice shows the warning (Task 4 parse test, Task 12 test).
5. **Today at year edges:**
   - Viewing a past or future year: no habit ticking, and to-dos only up to today.
   - Unfinished to-dos from earlier dates carry over.
   - `test:tz` keeps "today" local (Task 8, Task 9 tests).

## Skills to use while executing

| Task | Skills |
|---|---|
| all | `superpowers:test-driven-development`, `superpowers:verification-before-completion` |
| 1, 2 | `official-skills-extras:frontend-design`, `ecc:typescript-patterns` |
| 3 | `ecc:typescript-patterns` |
| 4 | `ecc:database-migrations` |
| 5, 6, 7, 8, 9 | `official-skills-extras:frontend-design`, `ecc:accessibility` |
| 10, 11 | `design:ux-copy`, `ecc:accessibility` |
| 12 | `official-skills-extras:frontend-design`, `design:ux-copy` |
| 13 | `ecc:accessibility` |
| 14 | `playwright-cli` |
| end | `superpowers:requesting-code-review` |

## File Structure

```
src/editor/editor.ts           # (modify) emits DocUpdate; refresh(doc)
src/editor/data-panel.ts       # (modify) DocUpdate; To-do add type
src/editor/layout-panel.ts     # (modify) DocUpdate
src/editor/blocks-panel.ts     # which blocks, position, size, notes
src/editor/plan-panel.ts       # year plan editing
src/editor/theme-panel.ts      # preset + overrides
src/model/plan.ts              # YearPlan types, defaults, parse, plan structure copy
src/model/todos.ts             # Todo type, parse, todayList, add/toggle/remove
src/model/habits.ts            # habitLog parse, quarterOf, toggleHabitDay, countInQuarter
src/model/document.ts          # (modify) v4 composition + migration
src/model/new-year.ts          # (modify) new-year rules for the new parts
src/themes/theme.ts            # ThemeId, presets, parseTheme, themeVars, contrastRatio
src/core/blocks.ts             # Blocks type, blockArea
src/core/paper.ts              # (modify) fitCells reserved space
src/core/marks.ts              # (modify) adventure marks
src/render/poster.ts           # (modify) body = grid + blocks; theme vars
src/render/blocks.ts           # block container + plan/todo/notes/legend blocks
src/render/marks.ts            # (modify) adventure marker classes
src/main.ts                    # (modify) applies DocUpdate; poster actions
src/styles/components/_blocks.css, (modify) _poster.css, _marks.css, utilities/_print.css
scripts/check-print.mjs        # (modify) blocks/themes matrix
```

---

### Task 1: Stage opens on Fit, centred, re-fits on layout change

**Files:**
- Modify: `src/main.ts`, `src/core/zoom.ts` (if the default lives there), `src/styles/objects/_layout.css` and/or `_zoom.css`.
- Test: `tests/core/zoom.test.ts`, plus check-print assertions.

**Interfaces:**
- `parseZoomSetting(undefined | invalid)` → Fit.
- `layoutKey(doc): string` (in `main.ts` or `src/stage/layout-key.ts`): a string built from paper, orientation, period, grid, cell, blocks, bleed and cropMarks.
- When the key changes after an update, the zoom setting becomes Fit.
- Centring uses `margin: auto` on the poster inside the scroll container (not `justify-content: center`, which would cut off the left side when zoomed in).

- [ ] **Step 1: Write failing tests**
  - `parseZoomSetting(null)` is Fit.
  - `layoutKey` changes on orientation and stays the same on a title change.
  - check-print:
    - with fresh storage, the portrait poster's left and right gaps inside `.sheet-stage` differ by ≤ 2 px;
    - after switching orientation while zoomed to 100 %, the readout returns to Fit.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run check:print`. Expected: PASS. Screenshot the portrait and landscape stage at 1400 px wide and LOOK.
- [ ] **Step 5: Commit** `fix(stage): open on fit, centre the poster, re-fit on layout change`.

---

### Task 2: Week grid: borders, month labels, segments

**Files:**
- Modify: `src/core/week-grid.ts`, `src/render/week-grid.ts`, `src/render/poster.ts` (shape/fit), `src/render/month-rows.ts` and `_year-grid.css` (border next to non-existent days), `_week-grid.css`.
- Test: `tests/core/week-grid.test.ts`, `tests/render/week-grid.test.ts`, `tests/render/poster.test.ts`.

**Interfaces:**
- `WeekCell` gains `outer: { top; right; bottom; left }`, true where the neighbour is outside or absent.
- `WeekGrid.monthStarts` is replaced by `monthLabels: { month: number; line: number }[]` (the line with the most days of that month).
- New `buildWeekSegments(year: number, period: Period, k: number): WeekGrid[]`.
- New `chooseSegments(doc): number`, using the fit rule from Global Constraints.
- `weekGridShape` returns columns and rows for all segments, so `fitCells` gets `labelColumnMm × k` for portrait (or `labelRowMm × k` for landscape).
- `renderWeekGrid(segments: WeekGrid[], orientation, marks, today)` renders `.week-grid__segment` children.
- Band wrapping (line start/end) and edges work per segment.

- [ ] **Step 1: Write failing tests**
  - 2026: Jan 1 has `outer.top` and `outer.left`; Jan 5 has `outer.top` (Monday of line 1 is outside).
  - The Feb label is on the line with Feb 2–8, not Jan 26.
  - `chooseSegments`: a year on A1 portrait gives k > 1 and an aspect within [0.8, 1.8]; a month period gives 1; a quarter on A1 landscape gives the k with the best aspect (assert it is the argmin over candidates).
  - Segments of a year at k = 3 cover Jan–Apr, May–Aug and Sep–Dec. The Apr 27 – May 3 week is in segments 1 and 2, with outside cells.
  - Month rows: Mar 30 2026 (landscape, below the non-existent Feb 30) gets a top border class.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Frontend-design: segments separated by the rail, not by heavy rules; the stepped month line stays the strongest line.
- [ ] **Step 4: Run** `npm test && npm run test:tz && npm run lint && npm run check:print`. Expected: PASS. Screenshot the year weeks in portrait and landscape at A1 and A4, plus a quarter. LOOK: square-ish cells, Feb label right, no missing borders.
- [ ] **Step 5: Commit** `fix(week-grid): outer borders, month labels and segments for long periods`.

---

### Task 3: One owner for the document (editor emits updates)

**Files:**
- Modify: `src/editor/editor.ts`, `src/editor/data-panel.ts`, `src/editor/layout-panel.ts`, `src/main.ts`.
- Test: `tests/editor/editor.test.ts`, `tests/editor/data-panel.test.ts`, `tests/editor/layout-panel.test.ts`.

**Interfaces:**
- Produces:
  - `type DocUpdate = (doc: CalendarDocument) => CalendarDocument` (export from `src/editor/editor.ts`).
  - `mountEditor(root, doc, onChange: (update: DocUpdate) => void, onPrint): EditorHandle`.
  - `EditorHandle` gains `refresh(doc: CalendarDocument): void`. It updates every panel's view of the document (hints, lists) without replacing a focused element.
  - Panels: `mountDataPanel(root, doc, onChange: (update: DocUpdate) => void)` and `mountLayoutPanel(doc, onChange: (update: DocUpdate) => void)`. Both return handles with `refresh(doc)`.
- `main.ts`:
  - `onChange(update)` sets `doc = update(doc)`, then handles a year change as today, saves, re-renders and calls `editor.refresh(doc)`.
- Behaviour is unchanged for the user.

- [ ] **Step 1: Write failing tests**
  - `editor emits updates that keep fields it does not own`: apply the title update to a doc whose `events` changed after mount; the events are kept.
  - The same for a data-panel add after an external `todos`-like change (use `events` until Task 8) and for a layout-panel paper change.
  - `refresh(doc)` updates the cell `Max N mm` hints.
- [ ] **Step 2: Run** `npm test -- tests/editor`. Expected: FAIL (onChange receives a document, not a function).
- [ ] **Step 3: Implement** the refactor. Each emit becomes `onChange((d) => ({ ...d, <owned fields> }))`. Remove the panels' stale `current` reads from emits; keep `current` only to render.
- [ ] **Step 4: Run** `npm test && npm run lint && npm run check:print`. Expected: all PASS.
- [ ] **Step 5: Commit** `refactor(editor): emit document updates instead of copies`.

---

### Task 4: Document v4 (blocks, plan, habits, todos, notes, theme)

**Files:**
- Create: `src/model/plan.ts`, `src/model/todos.ts`, `src/model/habits.ts`, `src/themes/theme.ts` (types, defaults and parse only in this task), `src/core/blocks.ts` (types, defaults and parse only).
- Modify: `src/model/document.ts`, `src/model/new-year.ts`, `src/core/dates.ts` (export `isRealDate`, moved from document.ts).
- Test: `tests/model/document.test.ts`, `tests/model/plan.test.ts`, `tests/model/new-year.test.ts`.

**Interfaces:** Produces these types, exactly as in Global Constraints:
- `BlockKind`, `BLOCK_KINDS`, `Blocks`, `DEFAULT_BLOCKS`, `parseBlocks(value: unknown): Blocks` (`core/blocks.ts`).
- `YearPlan`, `Adventure`, `Quarter = 'q1'|'q2'|'q3'|'q4'`, `QUARTERS`, `defaultPlan(): YearPlan`, `parsePlan(value: unknown): YearPlan`, `planStructure(plan: YearPlan): YearPlan` (clears texts and items) (`model/plan.ts`).
- `Todo`, `parseTodos(value: unknown): Todo[]` (`model/todos.ts`).
- `HabitLog = Record<Quarter, IsoDate[]>`, `parseHabitLog(value: unknown): HabitLog` (`model/habits.ts`).
- `ThemeId`, `THEME_IDS`, `ThemeOverrides`, `Theme`, `parseTheme(value: unknown): Theme` (`themes/theme.ts`).
- `Theme` also has `monthColors: boolean` (default false).
- `CalendarDocument` gains `layout.blocks: Blocks`, `theme: Theme`, `plan: YearPlan`, `habitLog: HabitLog`, `todos: Todo[]`, `notes: string`. `DOCUMENT_VERSION = 4`.

Parse rules:
- Unknown block kinds are dropped and duplicates removed. The result is kept in `BLOCK_KINDS` order.
- Slots are clamped to 1–12.
- An adventure with `end < start`, or `end` without `start`, loses its dates.
- An adventure or to-do with empty trimmed text or title is dropped.
- habitLog dates are deduped, sorted and kept only if they are real dates.
- Overrides: invalid colours are dropped, scales are clamped to 0.6–1.6, an unknown preset becomes `'soft'`.

- [ ] **Step 1: Write failing tests**
  - A v3 doc gets the v4 defaults and is otherwise deep-equal (`toEqual({...v3, version: 4, layout: {...v3.layout, blocks: DEFAULT_BLOCKS}, ...})`).
  - Each parse rule above, one test each.
  - Round trip of a full v4 doc.
  - New year:
    - the plan structure is kept (labels, slots 8, tracking true);
    - goal text, adventures and habit texts are empty;
    - todos, notes and habitLog are dropped;
    - blocks and theme are kept.
- [ ] **Step 2: Run** `npm test -- tests/model`. Expected: FAIL.
- [ ] **Step 3: Implement.** `document.ts` delegates to the module parsers.
- [ ] **Step 4: Run** `npm test && npm run test:tz && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(model): document v4 with blocks, plan, todos, notes and theme`.

---

### Task 5: Block area, fitting and the empty blocks on the poster

**Files:**
- Modify: `src/core/blocks.ts`, `src/core/paper.ts`, `src/render/poster.ts`, `src/styles/components/_poster.css`.
- Create: `src/render/blocks.ts`, `src/styles/components/_blocks.css` (import in `main.css`).
- Test: `tests/core/blocks.test.ts`, `tests/core/paper.test.ts`, `tests/render/blocks.test.ts`, `tests/render/poster.test.ts`.

**Interfaces:**
- Produces:
  - `blockArea(blocks: Blocks, page: SizeMm, marginMm: number, headerMm: number, scale: number): { widthMm: number; heightMm: number }`. This is the space reserved next to (right) or under (bottom) the grid, gap included; `{0, 0}` when there are no items.
  - `FitInput` gains `reservedWidthMm?: number; reservedHeightMm?: number` (default 0).
  - `fittedCell(doc)` uses them.
  - `renderBlocks(doc: CalendarDocument, today: IsoDate, marks: Map<IsoDate, DayMark[]>): HTMLElement` → `.poster__blocks.poster__blocks--right|--bottom`, containing one `.block.block--<kind>`, each with `.block__title` and `.block__body`.
  - In this task every body is ruled lines only (`.block__lines`); Tasks 6–9 fill them.
  - Plan has flex 2, the others flex 1, and Legend sizes to its content.
- Poster DOM: `.poster__trim > header + .poster__body > (grid, .poster__blocks)`. `.poster__body` is a row for right and a column for bottom.

- [ ] **Step 1: Write failing tests**
  - `blockArea`:
    - A1 landscape (page 841×594, margin 15, header 60, scale 1): right m → width `floor((841−30)×0.26 + 10)` = 220.8;
    - bottom s → height `(594−30−60)×0.20 + 10` = 110.8;
    - no items → 0.
  - `fitCells` with `reservedWidthMm` 220.8 gives a narrower cell than without.
  - Poster:
    - `.poster__blocks--right` holds 3 blocks in order plan, notes, legend for the default doc;
    - no `.poster__blocks` when items are empty;
    - titles are `Year plan`, `Notes`, `Legend`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Frontend-design: calm headers in the display font, lines in `--color-line`, blocks aligned to the grid's top or left edge.
- [ ] **Step 4: Run** `npm test && npm run lint && npm run build && npm run check:print`. Expected: PASS; existing one-page checks still pass with default blocks. Visual check: throwaway Playwright screenshot of the default A1 landscape and an A4 portrait with bottom blocks at deviceScaleFactor 2. LOOK at both.
- [ ] **Step 5: Commit** `feat(render): side blocks area next to the grid`.

---

### Task 6: Notes and Legend blocks

**Files:**
- Modify: `src/render/blocks.ts`, `_blocks.css`.
- Test: `tests/render/blocks.test.ts`.

**Interfaces:**
- Consumes: `renderBlocks` (Task 5), `buildMarks` and categories.
- Produces: the Notes body and the Legend body.
- **Notes body:**
  - `.block__text` with `doc.notes` (pre-wrap), drawn over the ruled lines.
  - Overflow is hidden; the text is clipped at the block bottom.
- **Legend body:** `.legend__item` rows, each a swatch plus name, in this order:
  1. categories with at least one event in the doc (category colour; band swatch if any event of it is a range, otherwise a dot);
  2. `Public holidays` (if the source is on);
  3. `School holidays` (if on);
  4. `Adventures` (accent diamond, if any adventure is dated).
- Empty legend: the block shows only its title.

- [ ] **Step 1: Write failing tests**
  - Notes text is rendered.
  - A 2,000-character note keeps `.block--notes` at its flex size (assert CSS `overflow: hidden` on `.block__body` via the stylesheet text, plus the structure).
  - Legend order and names.
  - An unused category is absent.
  - Turning the holidays sources off removes those rows.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(render): notes and legend blocks`.

---

### Task 7: Year plan block and adventure marks

**Files:**
- Modify: `src/render/blocks.ts`, `src/core/marks.ts`, `src/render/marks.ts`, `_blocks.css`, `_marks.css`.
- Test: `tests/render/blocks.test.ts`, `tests/core/marks.test.ts`, `tests/render/marks.test.ts`.

**Interfaces:**
- `MarkSource` gains `'adventure'`. `buildMarks` adds dated adventures:
  - a range becomes bands, a single `start` becomes a dot;
  - colour `var(--color-accent)`;
  - label = adventure title;
  - clipped to the year with the existing `clippedDays`.
- The render adds `day-marks__item--adventure`. CSS: the band is 1.6× high, the dot is a diamond (rotated square), and it stays within the 30% cap.
- **Plan body**, one `.plan__section` per shown part, with `.plan__label` and these contents:
  - **Goal:** `.plan__goal` text, or one empty ruled line.
  - **Adventures:** rendered-slot rows `.plan__slot` numbered `1.`…; each shows the title and a date (`12 Mar` or `3 – 9 Aug`), or stays a blank line.
  - **Habits:** four rows `Q1`…`Q4` with the text, or a blank line.
- The block title is `plan.title`. Text is clamped to its row with an ellipsis.

- [ ] **Step 1: Write failing tests**
  - An adventure 2026-08-03..09 gives bands with source `adventure` and the accent colour.
  - A single-date adventure gives a dot.
  - An undated adventure gives no mark.
  - Plan block:
    - 5 slots by default;
    - 7 items with slots 5 give 7 rows;
    - 13 items are capped at 12;
    - hidden parts are absent;
    - labels are renamed;
    - date formatting is `3 – 9 Aug`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run test:tz`. Expected: PASS. LOOK at a screenshot with two dated adventures on the week grid and the month rows.
- [ ] **Step 5: Commit** `feat(plan): year plan block and bold adventure marks`.

---

### Task 8: To-do (model, block, add, poster actions)

**Files:**
- Modify: `src/model/todos.ts`, `src/render/blocks.ts`, `src/editor/data-panel.ts`, `src/main.ts`, `src/styles/utilities/_print.css`, `_blocks.css`.
- Test: `tests/model/todos.test.ts`, `tests/render/blocks.test.ts`, `tests/editor/data-panel.test.ts`.

**Interfaces:**
- `model/todos.ts`:
  - `todayList(todos: Todo[], today: IsoDate): Todo[]`;
  - `addTodo(doc, date, text, id): CalendarDocument`;
  - `toggleTodo(doc, id)`;
  - `removeTodo(doc, id)`.
- **To-do body:**
  - `.todo__list` (screen-only, `display: none` in print), with `li.todo__item` rows. Each row has:
    - `input[type=checkbox][data-action=todo-toggle][data-id]`;
    - text, with a date prefix for earlier items;
    - `button[data-action=todo-delete][data-id][aria-label="Delete to-do"]`.
  - Then `.todo__rows`: empty checkbox rows filling the rest of the block (always printed).
  - The list is clipped with overflow hidden, showing as many items as fit.
- **Add form:** the `Kind` radio gains `To-do` (value `todo`). Category is hidden, and Add calls `addTodo` with the date field. Error copy when the text is empty: the existing title-required message.
- **`main.ts`:**
  - A stage click on `[data-action]` inside `.poster` (and not after a drag) runs `toggleTodo`/`removeTodo` as a `DocUpdate`. It stops before the click-a-day handler.
  - After the re-render, focus returns to the element with the same `data-action` and `data-id`, if it still exists.

- [ ] **Step 1: Write failing tests**
  - `todayList`:
    - with today 2026-03-12, an open 03-01 item and a done 03-02 item → only 03-01 plus today's items, oldest first;
    - a done item from today stays;
    - future dates are excluded.
  - `toggleTodo` and `removeTodo`.
  - The block renders checkboxes with `data-action`.
  - The data panel's `To-do` add emits an update that keeps a todo ticked meanwhile (stale-copy test, Review Focus 1).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run test:tz && npm run check:print`. Expected: PASS. Manual check in Playwright: tick a to-do on the poster, edit the title, and confirm it is still ticked.
- [ ] **Step 5: Commit** `feat(todo): today's to-do block with add and tick`.

---

### Task 9: Habit tracking

**Files:**
- Modify: `src/model/habits.ts`, `src/render/blocks.ts`, `src/main.ts`, `_blocks.css`.
- Test: `tests/model/habits.test.ts`, `tests/render/blocks.test.ts`.

**Interfaces:**
- `model/habits.ts`:
  - `quarterOf(date: IsoDate): Quarter`;
  - `toggleHabitDay(doc, quarter, date): CalendarDocument`;
  - `daysInQuarter(log: HabitLog, quarter): number`.
- When `plan.tracking` is on and `today` is in `doc.year`, the Q-row for `quarterOf(today)` shows `button.plan__habit-tick[data-action=habit-toggle][data-quarter][aria-pressed]` labelled `Done today`. Every quarter row shows `N days this quarter` (screen-only, `.plan__habit-count`).
- Nothing is shown when tracking is off. Print hides both.
- No marks are added.

- [ ] **Step 1: Write failing tests**
  - `quarterOf('2026-04-01')` = `q2`.
  - Toggle adds, toggles again to remove, and the result is sorted.
  - The tick appears only for the current quarter and only when the year matches.
  - With tracking off: no tick and no count.
  - `buildMarks` is unchanged with a habit log present.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run test:tz`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(plan): optional habit tracking`.

---

### Task 10: Blocks panel (which, where, size, notes)

**Files:**
- Create: `src/editor/blocks-panel.ts`.
- Modify: `src/editor/editor.ts` (mount after Layout), `_editor.css` if needed.
- Test: `tests/editor/blocks-panel.test.ts`.

**Interfaces:**
- `mountBlocksPanel(doc, onChange: (update: DocUpdate) => void): { root: HTMLElement; refresh(doc): void }`.
- Section `Blocks` contains:
  - checkboxes `Year plan`, `To-do`, `Notes`, `Legend` (name `block`, values = kinds);
  - choiceGroup `position` with `Right`/`Bottom`;
  - choiceGroup `size` with `Small`/`Medium`/`Large`;
  - textarea `notes` with the Notes hint (Global Constraints).
- Position and size are disabled when no block is checked.
- Changes refresh the `Max N mm` hints (via `refresh`).

- [ ] **Step 1: Write failing tests**
  - Unchecking Notes emits items without `notes`, keeping the order.
  - Position and size updates.
  - Typing notes emits `notes`.
  - The update keeps unrelated fields (stale-copy).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run check:print`. Expected: PASS. LOOK at a screenshot of the panel.
- [ ] **Step 5: Commit** `feat(editor): blocks panel`.

---

### Task 11: Year plan panel

**Files:**
- Create: `src/editor/plan-panel.ts`.
- Modify: `src/editor/editor.ts`.
- Test: `tests/editor/plan-panel.test.ts`.

**Interfaces:**
- `mountPlanPanel(doc, onChange: (update: DocUpdate) => void): { root; refresh(doc) }`. Section `Year plan`:
  - **Big goal:** `Big goal` input (name `goal`).
  - **Adventures:** list rows, each with a `Title` input, a `From` date, an optional `To` date and a `Delete` button. Then a `+ Add adventure` button (disabled at 12) and `Slots on the poster` (number 1–12, name `slots`).
  - **Habits:** `Q1`…`Q4` inputs (name `habit-q1`…).
  - **Show toggles:** checkboxes `Show big goal`, `Show adventures`, `Show habits`.
  - **Tracking:** checkbox `Track habits`, with hint `Tick a habit each day on screen. It never marks the grid.`
  - **Rename:** a `<details>` named `Rename` with inputs for the block title and the three labels.
- Rebuild the list rows only on add or delete, never while typing.

- [ ] **Step 1: Write failing tests**
  - Typing a goal emits `plan.goal.text`.
  - Add adventure, then set From/To; an invalid To before From shows `End must be on or after start.` and is not emitted.
  - Delete.
  - The Add button is disabled at 12.
  - Slots are clamped.
  - Show toggles and renames.
  - Tracking toggle.
  - Focus stays in the title input while typing (no row rebuild).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`. Expected: PASS. LOOK at a screenshot of the panel.
- [ ] **Step 5: Commit** `feat(editor): year plan panel`.

---

### Task 12: Themes (presets, overrides, panel)

**Files:**
- Modify: `src/themes/theme.ts`, `src/render/poster.ts`, `src/styles/settings/_tokens.css` (add `--color-accent`, `--marks-filter: none`, `--title-weight`, `--title-font`, `--day-scale: 1`), poster, grid and marks CSS (use the vars).
- Create: `src/editor/theme-panel.ts`.
- Test: `tests/themes/theme.test.ts`, `tests/editor/theme-panel.test.ts`, `tests/render/poster.test.ts`.

**Interfaces:**
- `PRESETS: Record<ThemeId, { label: string; vars: ThemeVars }>`, where `ThemeVars` keys are:
  - `--color-paper`, `--color-ink`, `--color-ink-soft`, `--color-line`, `--color-weekend`, `--color-today`, `--color-accent`;
  - `--font-title`, `--title-weight`, `--marks-filter`.
- `themeVars(theme: Theme): Record<string, string>` returns the preset values merged with the overrides (`paper`→`--color-paper`, `ink`→`--color-ink`, `accent`→`--color-accent`, `weekend`→`--color-weekend`).
- `contrastRatio(a: string, b: string): number` (WCAG).
- `renderPoster` sets the theme vars inline on `.poster`, multiplies the title size by `titleScale` (preset default × override) and sets `--day-scale`.
- `mountThemePanel(doc, onChange): { root; refresh(doc) }`, with the copy from Global Constraints.

- [ ] **Step 1: Write failing tests**
  - `contrastRatio('#000000', '#ffffff')` = 21.
  - Every preset meets ink/paper ≥ 7 and ink-soft/paper ≥ 4.5 (loop over `PRESETS`).
  - `themeVars` with an ink override changes only `--color-ink`.
  - `renderPoster` puts `--color-accent` inline; `titleScale` 1.5 makes `--title-size` 1.5× larger.
  - Panel:
    - a preset switch clears overrides;
    - a colour input emits an override;
    - ink `#fdfcfa` on paper `#fdfcfa` shows the low-contrast warning;
    - `Reset to preset` clears overrides.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Frontend-design: give each preset a clear character but keep them all writable on glass. Ink uses greyscale marks.
- [ ] **Step 4: Run** `npm test && npm run lint && npm run build && npm run check:print`. Expected: PASS. Screenshot each preset at A1 landscape (deviceScaleFactor 1) and LOOK.
- [ ] **Step 5: Commit** `feat(themes): soft, bold, ink and sea presets with overrides`.
- [ ] **Step 6: Month colours** (Global Constraints).
  - Failing tests first:
    - every preset has `--month-1`…`--month-12`;
    - with `monthColors` on, rail labels carry `style="color: var(--month-N)"` (or a class `--month-N`);
    - with it off, they do not;
    - the panel checkbox `Colour per month` emits the change.
  - Implement, run `npm test`, and LOOK at Sea with month colours.
  - Commit `feat(themes): colour per month`.

---

### Task 13: Print set (one PDF, one page per period)

**Files:**
- Create: `src/export/print-set.ts`.
- Modify: `src/editor/layout-panel.ts`, `src/export/print.ts`, `src/main.ts`, `utilities/_print.css`.
- Test: `tests/export/print-set.test.ts`, `tests/editor/layout-panel.test.ts`.

**Interfaces:**
- `type SplitKind = 'month' | 'quarter' | 'third' | 'half'`.
- `periodsFor(split): Period[]`, giving 12/4/3/2 periods in order.
- `renderPrintSet(doc, split, today): HTMLElement` → `.print-set` holding one `renderPoster` per period, with `doc.poster.period` replaced.
- `printSet(doc, split, win = window)`:
  1. appends `.print-set` to `body`;
  2. adds `html.is-printing-set`;
  3. calls `print()`;
  4. removes both on `afterprint`.
- Print CSS:
  - with `.is-printing-set`, only `.print-set` shows;
  - every `.poster` there has `break-after: page` (except the last).
  - Today has no highlight.
- Layout panel subsection `Print set`: choiceGroup `split` (`Months`, `Quarters`, `Thirds`, `Halves`; default `Months`) and button `Print set (12 pages)`. The label follows the split.

- [ ] **Step 1: Write failing tests**
  - `periodsFor('third')` is the 3 thirds in order.
  - `renderPrintSet` with quarter gives 4 posters whose `.poster__period` reads `Q1 (Jan – Mar)`…`Q4 (Oct – Dec)`.
  - The button label updates to `Print set (4 pages)`.
  - `printSet` calls `print` once and cleans up on `afterprint`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run check:print`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(print): print a set of period posters as one PDF`.

---

### Task 14: Browser check matrix for blocks and themes

**Files:**
- Modify: `scripts/check-print.mjs`.

Add these cases:
- **Blocks matrix:** {right, bottom} × {s, l} × {A4, A1} × {portrait, landscape}, all blocks on. Each case checks:
  - the PDF is 1 page at the sheet size;
  - `.poster__blocks` and the grid stay inside `.poster__trim`;
  - their boxes do not intersect.
- **Long content:** a 2,000-character note, 12 long adventures and 30 open to-dos. Still 1 page, and every block's bottom is at or above the trim bottom.
- **Print hides:** with print emulation, `.todo__list`, `.plan__habit-tick` and `.plan__habit-count` are not displayed, and today has no highlight.
- **Themes:** each preset prints 1 page, and `--color-paper` is applied (the computed background of `.poster__trim`).
- **Poster actions:** tick a to-do on the poster, edit the title through the editor, reload; it is still ticked (stored).
- **Print set:**
  - Months on A1 landscape gives a PDF with exactly 12 pages, each at the sheet size.
  - Quarters with bleed and crop marks gives 4 pages.
- **Stage (Task 1) and week grid (Task 2):** the assertions from those tasks stay in.
- **Migration:** a v3 seed migrates and renders the default blocks.
- **Screenshots** at deviceScaleFactor 2: `blocks-right.png`, `blocks-bottom-a4.png`, `theme-bold.png`, `theme-ink.png`.

- [ ] **Step 1: Write the cases.** Run `npm run check:print`. Expected: 0 FAIL. Paste the full output into the report.
- [ ] **Step 2: LOOK** at the four screenshots.
- [ ] **Step 3: Commit** `test(print): cover blocks, long content and themes`.
