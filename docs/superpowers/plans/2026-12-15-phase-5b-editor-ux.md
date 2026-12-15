# Phase 5b: Editor UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the editor easy to find your way in:
- a tabbed sidebar;
- portrait posters with the blocks at the bottom;
- a clear click-a-day popover;
- an overview of every sheet in the year when the period is not a year.

**Architecture:** This is editor and stage work only. The document model is unchanged except for one rule: changing orientation moves the blocks.
- New units: `src/editor/tabs.ts`, `src/stage/day-popover.ts`, `src/stage/sheet-set.ts`, and the pure helpers `src/model/entries.ts` and `src/core/overview.ts`.
- `renderPoster` stays the single renderer: the overview renders one poster per period.

**Tech Stack:** TypeScript ~6 strict, Vite 8, Vitest 5 + happy-dom, ITCSS + BEM, Playwright `npm run check:print`.

**Spec:** `docs/superpowers/specs/2026-12-10-yearwall-design.md`. The owner made these decisions on 2026-12-15:
- tabs at the top of the sidebar;
- a popover next to the clicked day;
- every sheet of the year shown in a grid;
- portrait puts the blocks at the bottom.

Input also came from a blind jury score (5.7 critic, about 6.8 jury). Its fixes are in Task 6.

## Global Constraints

- **Language:** UI text is English, in sentence case. No em or en dashes in visible text.
- **Choice controls:** a choice of 2 to 5 options uses the existing `choiceGroup` radio buttons (`src/editor/choice.ts`), never a `<select>`.
- **Updates:** every change goes through a `DocUpdate` that touches only the fields its emitter owns.
- **Print and capture stay clean:** nothing from this phase shows in print, the print set, the PNG wallpaper or display mode. That covers hover marks, popovers, overview chrome and tabs. The existing `@media print` and `.poster--capture` rules decide what is hidden.
- **Accessibility:** a visible `:focus-visible` style on every control, Escape closes overlays, focus returns to where it came from, and motion respects `prefers-reduced-motion`.
- **Gates:** `npm test`, `npm run test:tz`, `npm run lint`, `npm run build` and `npm run check:print` stay green. check:print cases that drive sidebar controls must switch to the right tab first.
- **UI keys:** UI-only preferences live in localStorage under `yearwall:ui:*`, never in the document.

## Review Focus

1. **Clicking a day in the overview.** A day on a sheet that is not the current one selects that sheet; it never opens the popover for a hidden period.
2. **A popover during a re-render.** The popover survives poster re-renders: it repositions on the same date and closes when the date no longer exists, for example after a year switch.
3. **Drag to pan.** Dragging still never opens the popover (the existing `dragged` guard).
4. **A hidden tab.** The Add form in the Content tab is still reachable by keyboard. Status messages (save errors) stay visible whichever tab is open.
5. **Turning to portrait.** It moves the blocks to the bottom. A manual Right/Bottom choice made afterwards is kept until the orientation changes again.

---

### Task 1: Portrait puts the blocks at the bottom

**Files:**
- Modify: `src/editor/layout-panel.ts`, `src/editor/blocks-panel.ts` (refresh shows the new position)
- Test: `tests/editor/layout-panel.test.ts`

- [ ] Test `orientation change moves blocks`. Choosing Portrait emits an update whose result has `layout.blocks.position === 'bottom'`. Choosing Landscape gives `'right'`. Other `layout.blocks` fields are unchanged.
- [ ] Implement: the orientation `choiceGroup` handler also writes `layout.blocks.position` (portrait → `'bottom'`, landscape → `'right'`) in the same emitted update.
- [ ] Check that `blocksPanel.refresh` reflects the position, so the Right/Bottom radio follows.
- [ ] Run `npm test`, then commit: `feat(layout): portrait puts side blocks at the bottom`.

### Task 2: Tabbed sidebar

**Files:**
- Create: `src/editor/tabs.ts`, `src/styles/components/_tabs.css` (import it in `main.css`)
- Modify: `src/editor/editor.ts`, `src/editor/layout-panel.ts`, `src/editor/export-panel.ts`, `src/editor/data-panel.ts`, `src/styles/components/_editor.css`, `scripts/check-print.mjs`
- Test: `tests/editor/tabs.test.ts`, `tests/editor/editor.test.ts`

**Interfaces:**
- Produces:
  - `type TabId = 'poster' | 'content' | 'style' | 'export'`
  - `mountTabs(tabs: { id: TabId; label: string; panel: HTMLElement }[], initial: TabId, onSelect: (id: TabId) => void): { root: HTMLElement; select(id: TabId): void }`
  - `EditorHandle.showTab(id: TabId): void`

**Tab contents, in this order:**
- **Poster:** Year, Title, Subtitle; then Period, Which, Orientation, Grid; then Paper (moved out of the export panel); then Blocks and Year plan; then a closed `<details>` named "Fine-tune" holding Cell width and Cell height.
- **Content:** Add, This year, To-do, Categories, Holidays, Calendars.
- **Style:** Theme.
- **Export:** Print poster (with bleed and crop marks), Print set, Wallpaper, Backup, Display mode.

**Steps:**
- [ ] Tests for tabs:
  - `role="tablist"` with 4 `role="tab"` buttons labelled Poster, Content, Style, Export;
  - only the active `role="tabpanel"` is not `hidden`;
  - ArrowRight, ArrowLeft, Home and End move selection and focus;
  - `aria-selected` and `aria-controls` are correct;
  - `onSelect` fires.
- [ ] Implement `mountTabs`. The tablist sticks to the top of the sidebar (`position: sticky; top: 0`) on the editor background. The active tab has an ink underline 2px thick.
- [ ] Persist the active tab under `yearwall:ui:tab` (default `'poster'`, an unknown value falls back to `'poster'`). Wrap reads and writes in try/catch.
- [ ] Wordmark: "YearWall" becomes an `<h1 class="editor__heading">` above the tablist. The poster title stays an `h1` inside `.poster` only if it already is one; otherwise leave it.
- [ ] Status: the status line (`.editor__status`, `role="status"`) moves out of the Poster tab to a spot under the tablist, so errors stay visible on every tab.
- [ ] Period kind becomes `choiceGroup('periodKind', 'Period', …)` with the labels Year, Half, Third, Quarter, Month. "Which" stays a `<select>`: 12 options are too many for radios.
- [ ] `mountExportPanel` returns the paper `choiceGroup` root separately (for example `paperRoot`) so the editor can place it in the Poster tab. The paper update keeps emitting through the export panel's emitter.
- [ ] `mountDataPanel` takes the container to append to (the Content panel) instead of the form.
- [ ] Editor test: the Content tab holds the Add form, the Poster tab holds `[name=year]`, and a stored `yearwall:ui:tab = 'export'` opens on Export.
- [ ] check-print:
  - add `openTab(page, label)`, which clicks the tab by role and name;
  - call it before every sidebar interaction;
  - every existing case passes;
  - add a case that clicks each tab and asserts that its first control is visible.
- [ ] Gates green. Commit: `feat(editor): tabbed sidebar (poster, content, style, export)`.

### Task 3: Click-a-day popover

**Files:**
- Create: `src/model/entries.ts`, `src/stage/day-popover.ts`, `src/styles/components/_day-popover.css`
- Modify: `src/editor/data-panel.ts` (its Add uses `addEntry`; drop `focusDate`), `src/editor/editor.ts` (drop `focusDate`), `src/editor-app.ts`, `src/styles/components/_year-grid.css`, `src/styles/components/_week-grid.css`
- Test: `tests/model/entries.test.ts`, `tests/stage/day-popover.test.ts`

**Interfaces:**
- Produces:
  - `type EntryKind = 'birthday' | 'vacation' | 'event' | 'todo'`
  - `addEntry(doc, input: { kind: EntryKind; title: string; date: IsoDate; until?: IsoDate; categoryId?: string }, id: string): CalendarDocument`, the same result the sidebar Add gives today;
  - `itemsOn(doc, date: IsoDate): { id: string | null; label: string; kind: string; removable: boolean }[]`, covering user events (day, range and yearly), to-dos for that date, holidays, school holidays and iCal events;
  - `openDayPopover(stage: HTMLElement, date: IsoDate, deps: { doc: () => CalendarDocument; emit: (u: DocUpdate) => void; returnFocus: HTMLElement }): { reposition(): void; close(): void }`;
  - `formatDay(date: IsoDate): string`, which gives `'Thu 12 Mar 2026'`.

**Steps:**
- [ ] Entry tests:
  - `addEntry` for each kind gives the same document as the current data-panel Add, with the sidebar code changed to call it;
  - `itemsOn` returns a range event on its middle day, a yearly birthday and a public holiday as not removable;
  - `formatDay('2026-03-12') === 'Thu 12 Mar 2026'`.
- [ ] Popover behaviour:
  - It is a `role="dialog"` with an `aria-label` of the formatted date.
  - It holds a heading with the date, then a list of `itemsOn` (removable items get a Remove button that emits a removal), then a quick-add form.
  - The quick-add form has the Type `choiceGroup` (Birthday, Vacation, Event, To-do), Title, "Until" (date input, shown only for Vacation, defaults to the same day), and an Add button.
  - Enter in Title submits. Add emits `addEntry`, clears the title and keeps the popover open, so the new item shows in its list.
  - Escape, a click outside, or clicking the same day again closes it. Focus goes back to `returnFocus`.
  - It is positioned in the stage next to the cell, on the right if there is room and otherwise on the left. It is flipped or clamped so it stays inside the stage's visible box, and it is 18rem wide.
- [ ] Popover tests:
  - it opens with the heading "Thu 12 Mar 2026";
  - Add with the title "Dentist" emits an update after which `itemsOn` contains "Dentist";
  - Escape closes it and focuses `returnFocus`;
  - the Until field is hidden unless the type is Vacation.
- [ ] Day affordance on screen, never in print or capture:
  - cells with `[data-date]` get `cursor: pointer`;
  - on hover they get a 2px accent inset outline and a small "+" in the bottom-right corner (CSS `::after`, `aria-hidden` by nature);
  - the open day keeps the outline (`.is-open-day`).
  - Add to the print and capture rules so none of this appears there, and extend `tests/styles/print-capture.test.ts` if it lists selectors.
- [ ] `editor-app.ts`: the click-a-day listener opens the popover instead of `editor.focusDate`. After each `renderStage()`, call `popover.reposition()`, which re-finds `[data-date="…"]` and closes if it is gone. Close on year switch and import.
- [ ] check-print case:
  - click a day, which shows the dialog;
  - type "Dentist" and press Enter, which shows the mark on the poster;
  - Escape closes it;
  - a print snapshot has no `.day-popover` and no "+" pseudo content.
- [ ] Gates green. Commit: `feat(stage): click a day opens a quick-add popover`.

### Task 4: Every sheet of the year when the period is not a year

**Files:**
- Create: `src/core/overview.ts`, `src/stage/sheet-set.ts`, `src/styles/components/_sheet-set.css`
- Modify: `src/editor-app.ts` (renderStage, applyZoom, click routing), `src/stage/paper-readout.ts`
- Test: `tests/core/overview.test.ts`, `tests/stage/sheet-set.test.ts`

**Interfaces:**
- Produces:
  - `overviewColumns(count: number, sheetAspect: number, stageAspect: number): number`. This is the column count (1 to count) whose grid aspect, `(cols * sheetAspect) / rows` with `rows = ceil(count / cols)`, is closest to `stageAspect` in log space. Ties go to fewer columns.
  - `renderSheetSet(doc, today): HTMLElement`. This is `.sheet-set` with one `.sheet-set__item` per `periodOptions(doc.poster.period.kind)`, each wrapping `renderPoster({ ...doc, poster: { ...doc.poster, period } }, today)`, with `data-period-index`. The item matching the current period gets `.sheet-set__item--current`. The CSS vars `--set-cols` and `--set-gap` are set, the gap being 12mm.

**Steps:**
- [ ] Overview tests:
  - `overviewColumns(12, 841/594, 16/9)` gives 4 and `overviewColumns(12, 594/841, 16/9)` gives 6 (verify these values by the formula, and fix the test if the formula says otherwise);
  - `overviewColumns(1, …)` gives 1;
  - `renderSheetSet` for a month doc gives 12 items, with exactly one current.
- [ ] Stage:
  - When `period.kind === 'year'`, nothing changes.
  - Otherwise the stage shows the sheet set.
  - Zoom and fit act on `.sheet-set` as one unit. Its size in mm is `cols * sheetW + (cols - 1) * gap` by `rows * sheetH + (rows - 1) * gap`. Generalise `applyZoom` to read the zoom target's size from `--sheet-w`/`--sheet-h`, or from the set's computed `--set-w`/`--set-h`.
- [ ] Items:
  - Non-current items are dimmed to opacity 0.55, back to 1 on hover or focus.
  - Each is `tabindex="0"`, with `role="button"` and `aria-label="Show <period label>"`.
  - A click (or Enter or Space) on a non-current item emits the period change and re-fits.
  - The current item has a 3px accent outline (outline, not border, so the layout does not change).
  - Day clicks only open the popover inside the current item. In other items the click selects that item.
- [ ] The paper readout shows `A1 · 841 × 594 mm · 12 sheets` in overview.
- [ ] Print, the print set, PNG and display mode keep rendering the single current period. They must not go through `renderSheetSet`.
- [ ] check-print case:
  - choosing Month shows 12 `.poster` elements on the stage;
  - clicking the 3rd makes it current (March);
  - printing still gives a 1-page PDF of March.
- [ ] Gates green. Commit: `feat(stage): show every sheet of the year for split periods`.

### Task 5: Month sheet header

Inspiration: big month numerals on monthly wall calendars.

**Files:**
- Modify: `src/render/poster.ts`, `src/render/week-grid.ts`, `src/styles/components/_poster.css`, `src/styles/components/_week-grid.css`
- Test: `tests/render/poster.test.ts`

**Steps:**
- [ ] Tests for a month poster:
  - the header holds `.poster__period` with a `.poster__period-number` of `"03"` and a `.poster__period-name` of `"March"`;
  - the week grid has no month rail label ("MAR") for a single-month sheet;
  - other periods are unchanged.
- [ ] Implement:
  - the number is set at the title size (`--title-size`), with tabular numerals and in the accent colour;
  - the name sits at 0.5 × title size;
  - the weekday header row on month sheets uses 1.5 × its current size;
  - recheck `periodLabelWidthMm`, so a long title still fits next to the numeral, and add a test with a 30-character title on A4 portrait;
  - remove the single-month rail label, so the cells gain that width (the fit stays correct because the rail width is 0 in that case; test it).
- [ ] check-print: the existing month cases pass. Refresh the month screenshot.
- [ ] Gates green. Commit: `feat(render): month sheets get a big month number`.

### Task 6: Jury fixes

**Files:**
- Modify: `index.html`, `src/styles/components/_editor.css`, `src/styles/components/_choice.css`, `src/styles/components/_zoom.css`, `src/stage/zoom-controls.ts`, `public/` (favicon, robots.txt)
- Test: `tests/stage/zoom-controls.test.ts`, check-print

**Steps:**
- [ ] Shared button treatment, defined once for `.editor__button` and the zoom buttons:
  - hover inverts to the ink fill, or for a dark button lifts it with an `--color-accent` 2px inset ring;
  - active is `translateY(1px)`;
  - transition is 150 ms ease-out on `background-color, color, box-shadow, transform`;
  - none of it applies under `prefers-reduced-motion: reduce`.
- [ ] Choice labels get a hover tint.
- [ ] Zoom "100%" button: drop the mismatched `aria-label` "Actual size" and use the visible text with `title="Actual size"` instead. Update its test.
- [ ] Add a skip link "Skip to poster" as the first focusable element. It targets the stage, which gets `tabindex="-1"` and `id="poster-stage"`, and it is visible on focus only.
- [ ] `index.html`:
  - `<meta name="description" content="Make a wall calendar poster for the year, print it up to A1 and plan on it with markers.">`;
  - an SVG favicon in `public/favicon.svg` (a simple 3×4 grid of squares in ink);
  - `public/robots.txt` allowing all.
- [ ] Find the keyboard loop the jury hit (`keyboard.stuck: true`: Tab cycling between 3 inputs) with a check-print or Playwright probe that tabs 60 times from the skip link and asserts that focus reaches the zoom controls. Fix the cause.
- [ ] Gates green. Commit: `fix(a11y): button states, skip link, meta and favicon`.
