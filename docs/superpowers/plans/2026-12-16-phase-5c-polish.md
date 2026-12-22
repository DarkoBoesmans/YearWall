# Phase 5c: Polish, Jury Fixes and Owner Requests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clear the phase 5b minors, apply the jury fixes, then build the owner's requests:
- zoom to one sheet;
- school holidays off by default;
- richer birthday and event entries;
- colour per month across the whole sheet;
- title styles;
- an onboarding tour.

Ship to GitHub Pages: a push to main deploys through `.github/workflows/deploy.yml`.

**Architecture:** Same vanilla TS editor and stage. One document version bump, to 7, covers the new optional entry fields and the title style. Fonts are self-hosted through `@fontsource/*` packages, which are the only new dependencies.

**Tech Stack:** TypeScript ~6 strict, Vite 8, Vitest 5 + happy-dom, ITCSS + BEM, Playwright `npm run check:print`.

**Spec:** `docs/superpowers/specs/2026-12-10-yearwall-design.md`. The owner decided the following on 2026-12-16:
- **Colour per month:** each single-month sheet takes its month colour as the whole sheet ground. On multi-month posters each month is a full colour band. Colours stay within the theme.
- **Title styles:** Classic (current), Condensed caps, Thin lowercase, Display serif and Chunky rounded, each placed left or centred.
- **Birthdays:** first name, last name and birth date, showing the age.
- **Events:** a location and the small details that matter.
- **School holidays:** off by default, and clearly switchable.
- **Onboarding:** a tour that can be skipped, is remembered, and can be replayed.
- **Zoom:** you can focus one sheet in the overview.

## Global Constraints

- UI text is English and sentence case. No em dashes in prose. En dashes in date ranges stay (owner ruling in 5b).
- A choice of 2 to 5 options is a `choiceGroup` radio set, never a `<select>`.
- Each `DocUpdate` touches only the fields its emitter owns.
- Print and capture stay clean. No editor chrome, tour, popover, hover mark or overview chrome appears in print, the print set, PNG or display mode.
- Accessibility:
  - visible `:focus-visible` on every control;
  - Escape closes overlays and focus returns to where it came from;
  - hover styles sit inside `@media (hover: hover)`;
  - motion respects `prefers-reduced-motion`.
- UI-only state lives in localStorage under `yearwall:ui:*`, never in the document.
- Old documents must load: a v6 document parses to v7 with defaults, and the parse tests cover it.
- Gates stay green: `npm test`, `npm run test:tz`, `npm run lint`, `npm run build` and `npm run check:print`.

## Review Focus

1. **A v6 document from localStorage or a JSON backup.** It loads unchanged: the same events, titles and theme. New fields are absent, not invented.
2. **A birthday without a birth year.** It shows the name only and no age. An age is never negative or `NaN`. A 29 Feb birthday shows on 28 Feb in non-leap years, as it does today.
3. **Colour per month on a month sheet.** All text, lines, marks, blocks and the header stay readable: contrast is at least 4.5:1 for body text. Print and PNG render the same colours.
4. **A title style font that has not loaded yet.** The title fit uses that style's width factor, so a long title never overflows, even with fallback fonts. Print waits for fonts: `document.fonts.ready` before `window.print()`.
5. **The tour in odd states.** On a narrow window, after a tab switch, or in display mode, the tour never shows. It never blocks typing, and replaying it starts at step 1.

---

### Task 1: Phase 5b minors

**Files:**
- Modify:
  - `src/stage/day-popover.ts`, `src/styles/components/_day-popover.css`;
  - `src/editor-app.ts`;
  - `src/stage/zoom-controls.ts`, `src/styles/components/_zoom.css`;
  - `src/editor/tabs.ts`, `src/editor/editor.ts`;
  - `src/styles/components/_poster.css`;
  - `src/core/title.ts`;
  - their tests.

**Steps:**
- [ ] **Popover width.** Make it 20rem and let the Type radios fit their labels without touching the edges. Labels never wrap mid-word. Check-print measures that no `.choice__label` overflows its box in the popover.
- [ ] **Keyboard focus after choosing a sheet.** After Enter or Space on a sheet, focus lands on the new current sheet's item: give the current item `tabindex="-1"` and focus it. Do not move focus to the stage. Add a test.
- [ ] **Pan and the popover.** A pan that starts anywhere on the stage (poster chrome included) no longer closes the popover. Only a click without drag outside it does.
- [ ] **Escape scope.** Escape closes the popover only when focus is inside the popover or on the stage. Escape inside the sidebar does not close it.
- [ ] **Zoom hover.** The pressed Fit/zoom button gets a hover state. `zoom-controls.ts` `button()` takes an options object `{ label, ariaLabel?, title?, onClick }`.
- [ ] **Tab ids.** Export `TAB_IDS` from `tabs.ts` and derive `TabId` from it. `editor.ts` uses that export.
- [ ] **Month header trim.** The month numeral and name get the same cap and baseline trim as the title. Apply `text-box` to the spans, and the `@supports not` fallback too. Remove the redundant `font-size` on `.poster__period--month`.
- [ ] **Numeral reservation.** `monthPeriodWidthMm` uses `CHAR_EM` for the digits and honours `MIN_TITLE_MM`. Its test asserts the value from layout constants, not a re-derived formula.
- [ ] **Layout test.** The layout grid-change test starts from `position: 'bottom'` and asserts it survives a grid change.
- [ ] Gates green. Commit: `chore: phase 5b minors`.

### Task 2: Jury fixes

**Files:**
- Modify:
  - `src/editor/editor.ts`, `src/editor/plan-panel.ts`, `src/editor/blocks-panel.ts`, `src/editor/data-panel.ts`, `src/editor/export-panel.ts`;
  - styles under `src/styles/components/` and `src/styles/objects/_layout.css`;
  - `index.html`, `public/og.png` (new), `scripts/check-print.mjs`.

**Steps:**
- [ ] **Phone layout, viewport ≤ 900px wide.** The stage comes first, as a sticky preview 45vh tall at the top. The editor scrolls below it. Fit uses that preview box. Nothing overflows horizontally at 390px. Check-print screenshots a phone at 390×844 and asserts the poster's top is above 50% of the viewport height.
- [ ] **Tab contents.** Block content moves to the Content tab: the Notes text, the Year plan (big goal, adventures, habits, Track habits, Rename). Poster keeps the block switches, position, size and line spacing. Content order: Add, This year, To-do, Year plan, Notes, Categories, Holidays, Calendars.
- [ ] **Add form.** Drop the duplicate Category select. Type decides the category. A Category choice (a `choiceGroup` if there are 5 or fewer options, otherwise a select) appears only for Event, and only when the user has created custom categories. Every category row in Categories gets a Remove button, except the 3 built-ins, which get a disabled one with `title="Built-in category"`, so the rows line up.
- [ ] **Headings.** The sidebar uses two heading levels only:
  - tab section headings use the serif `editor__subheading` style;
  - group labels use a small uppercase sans `editor__group` style (Adventures, Habits, Show, Print set, Wallpaper, Backup);
  - "Rename" and "Fine-tune" `<summary>` use the group style.
- [ ] **Export hierarchy.**
  - "Print poster" is the only filled button. Every other Export button uses the outlined quiet style.
  - The bleed mm field and its hint are hidden unless Bleed is checked.
- [ ] **Tab hover.** On hover the tab gets an ink underline that grows from the centre (`transform: scaleX`, 150 ms ease-out), inside `@media (hover: hover)`. The underline is still under reduced motion.
- [ ] **Sharing meta in `index.html`:**
  - `<link rel="canonical" href="https://darkoboesmans.github.io/YearWall/">`;
  - `og:title` "YearWall", plus `og:description` and `twitter:description` with the same text as the meta description;
  - `og:type` website;
  - `og:image` `https://darkoboesmans.github.io/YearWall/og.png`;
  - `twitter:card` summary_large_image.
- [ ] **og.png.** Add `scripts/make-og.mjs`. It uses Playwright on the built app to screenshot the default poster at 1200×630 into `public/og.png`. Run it once and commit the PNG.
- [ ] Gates green. Commit: `fix(ui): jury round 2 (phone layout, tab contents, add form, export hierarchy, meta)`.

### Task 3: Zoom to one sheet

**Files:**
- Modify: `src/core/zoom.ts`, `src/editor-app.ts`, `src/stage/zoom-controls.ts`, `src/stage/paper-readout.ts`
- Test: `tests/core/zoom.test.ts`, `tests/stage/zoom-controls.test.ts`

**Interfaces:**
- `ZoomSetting = 'fit' | 'all' | number`. `parseZoomSetting` accepts `'all'`. Storage keeps the same key.

**Steps:**
- [ ] **Fit in the overview.** With split periods, "Fit" fits the current sheet: it scales so the current item fills the stage, and scrolls so it is centred.
- [ ] **New "All" button.** It sits in the zoom bar, visible only in the overview, with `aria-pressed` when active. It fits the whole set, as Fit does today.
- [ ] **Choosing a sheet.** A click on another sheet makes it current and, when the zoom is `'all'` or `'fit'`, switches to `'fit'`. The result: the chosen month fills the screen.
- [ ] **Keys.** `0` means Fit and `a` means All (no modifiers, not while typing).
- [ ] **Single-sheet periods.** For year periods "All" is hidden and `'all'` behaves as `'fit'`.
- [ ] **Tests:**
  - `parseZoomSetting('all') === 'all'`;
  - check-print: Month gives 12 sheets → Fit makes the current sheet's width at least 80% of the stage width or its height at least 80% of the stage height;
  - All shows every sheet within the stage;
  - clicking the 5th sheet in All gives May current and fitted.
- [ ] Gates green. Commit: `feat(stage): fit focuses the current sheet, All shows the set`.

### Task 4: School holidays off by default

**Files:**
- Modify: `src/model/document.ts` (`createDefaultDocument`), `src/editor/data-panel.ts`, tests and check-print cases that expect school holidays on.

**Steps:**
- [ ] **New documents.** They get `schoolHolidays.enabled: false`. Stored documents keep their value: parse falls back to `false` only when the field is missing.
- [ ] **Holidays section copy.**
  - Checkbox label "School holidays".
  - Hint, always visible: "Off by default. Turn on to shade Belgian school holidays on the poster." Below it sits the community choice, shown only when the checkbox is on, and the attribution.
- [ ] **Legend.** No "School holidays" entry when they are off. Check this already holds and test it.
- [ ] Gates green. Commit: `feat(data): school holidays off by default`.

### Task 5: Richer birthdays and events

**Files:**
- Modify: `src/model/document.ts` (v7, parse), `src/model/entries.ts`, `src/core/marks.ts` (labels), `src/stage/day-popover.ts`, `src/editor/data-panel.ts`
- Test: `tests/model/document.test.ts`, `tests/model/entries.test.ts`, `tests/core/marks.test.ts`, `tests/stage/day-popover.test.ts`

**Interfaces:**
- `DOCUMENT_VERSION = 7`.
- Yearly events get the optional `person?: { first: string; last?: string }`. `sinceYear` keeps meaning birth year.
- Day and range events get the optional `location?: string` and `time?: string` (`HH:MM`, 24 h, day events only).
- `EntryInput` gains `first`, `last`, `birthDate?: IsoDate` (sets month, day and `sinceYear`), `location`, `time` and `endDate?` (an Event with an end date becomes a range).
- `ageOn(event, year): number | null` gives `year - sinceYear` when `sinceYear` is set and ≤ year, otherwise `null`.

**Steps:**
- [ ] **Parse tests:**
  - a v6 doc parses to v7 with identical events and no new fields;
  - invalid `time` (`'25:00'`) or a non-string location is dropped;
  - `person.first` empty makes the person absent.
- [ ] **Birthday form** (popover and sidebar, the same fields through `addEntry`):
  - First name (required), Last name (optional), Birth date (date input; the year may be the current year when it is unknown, so offer a "Year unknown" checkbox that drops `sinceYear`).
  - Title = `first + (last ? ' ' + last : '')`.
  - Live hint under the date: "Turns 34 on Thu 12 Mar 2026", or "Birthday on Thu 12 Mar" without a year.
- [ ] **Poster label for birthdays.** `Anna (34)`: the first name plus the age they turn that year. Without a year, the first name only. The list and the popover show the full name and "turns 34".
- [ ] **Event form.**
  - Fields: Title (required), Time (optional `<input type="time">`), Location (optional), "Ends on" (optional date, which makes it multi-day).
  - Poster label: `19:30 Concert` when a time is set, otherwise the title.
  - The popover item line shows the time, title and `· Location`.
- [ ] **Vacation form.** Destination is the title, with the placeholder "Where to?". From and Until stay.
- [ ] **To-do form.** A single "What needs doing?" field.
- [ ] **Popover.** It keeps the 4 type radios. Fields swap per type, and focus goes to the first field of the type. Enter in any text field submits when the required fields are filled.
- [ ] **Tests:**
  - `addEntry` birthday with `birthDate 1992-03-12` gives yearly 3/12 with `sinceYear 1992` and person `{first:'Anna', last:'Peeters'}`;
  - the 2026 label is `Anna (34)`;
  - with year unknown the label is `Anna`;
  - an event with time and location gives the label `19:30 Concert`;
  - an event with `endDate` gives a range;
  - `ageOn` with a future `sinceYear` gives `null`.
- [ ] **check-print.** Add a birthday in the popover and assert the poster cell text contains `(34)`.
- [ ] Gates green. Commit: `feat(data): birthdays with names and age, events with time and location`.

### Task 6: Colour per month as the sheet ground

**Files:**
- Modify: `src/render/poster.ts`, `src/render/ground.ts`, `src/styles/utilities/_month-ground.css`, `src/styles/components/_poster.css`, `src/styles/components/_blocks.css`, `src/themes/theme.ts` (only if contrast needs a per-month ink)
- Test: `tests/render/poster.test.ts`, `tests/themes/theme.test.ts`

**Steps:**
- [ ] **Single-month sheet with `theme.monthColors`.** The `.poster` itself gets the month ground:
  - `--color-paper` becomes the month colour;
  - ink, lines, the header, blocks and marks use the month ink (`.poster.month-ground--sheet`);
  - day cells do not repeat the ground per cell.
  - The trim area, and the bleed when on, fill with the month colour.
- [ ] **Multi-month posters with `monthColors`.** Each month is a full colour band. The month label cell and every day cell of that month share the colour. The paper strip between months stays. The header and blocks keep the theme's paper. This mostly works already: verify it and fix any month whose label is not banded.
- [ ] **Contrast test.** For every preset and month 1 to 12, the contrast of month ink on the month colour is at least 4.5. Where it fails, give the theme a per-month ink: `--month-ink-<n>`, chosen as the paper or the ink of the preset, whichever contrasts more.
- [ ] **Tests:**
  - a month sheet with monthColors has `.poster` with class `month-ground--sheet` and `--ground: var(--month-3)` for March;
  - its cells have no `month-ground` class;
  - a year poster is unchanged.
- [ ] **check-print.** Screenshot the overview of 12 month sheets with monthColors on the Paper preset into `.check-out/p5c-month-colours.png`. A PNG wallpaper of March has its centre pixel equal to the March colour.
- [ ] Gates green. Commit: `feat(theme): colour per month fills the whole month sheet`.

### Task 7: Title styles and placement

**Files:**
- Create: `src/themes/title-styles.ts`, `src/editor/title-style-panel.ts` (in the Style tab)
- Modify: `src/themes/theme.ts` (Theme gains `title`), `src/model/document.ts` (parse), `src/core/title.ts`, `src/render/poster.ts`, `src/styles/components/_poster.css`, `src/export/print.ts`, `src/export/print-set.ts`, `src/export/png.ts`, `package.json`
- Test: `tests/themes/title-styles.test.ts`, `tests/core/title.test.ts`, `tests/render/poster.test.ts`

**Interfaces:**
- `TitleStyle = 'classic' | 'condensed' | 'light' | 'serif' | 'rounded'`.
- `Theme.title: { style: TitleStyle; align: 'left' | 'center' }`, defaulting to `{ style: 'classic', align: 'left' }`. Missing or invalid values parse to the default.
- `TITLE_STYLES: Record<TitleStyle, { label: string; fontFamily: string; weight: number; transform: 'none' | 'uppercase' | 'lowercase'; tracking: string; charEm: number }>`.

**Values:**

| Style | Label | Font | Transform | charEm |
|---|---|---|---|---|
| classic | Classic | current | current | 0.72 |
| condensed | Condensed | Oswald 700 | uppercase | 0.55 |
| light | Thin | Jost 200 | lowercase | 0.55 |
| serif | Serif | Fraunces 600 | none | 0.62 |
| rounded | Chunky | Fredoka 700 | uppercase | 0.75 |

**Steps:**
- [ ] **Fonts.**
  - Install `@fontsource/oswald`, `@fontsource/jost`, `@fontsource/fraunces` and `@fontsource/fredoka`, importing only the weights used.
  - The title font applies to `.poster__title` and the month numeral and name. Weekday and day numbers keep the theme font.
- [ ] **Placement.**
  - `align: 'center'`: the title is centred over the full width, with the subtitle centred under it.
  - The period label or month numeral moves under the subtitle, also centred, instead of to the right.
  - `headerOf` reserves no side width in this mode, and the header height grows by one period line when there is a label.
- [ ] **Fit.** `titleSizeMm` takes the style's `charEm`.
  - Test: a 30-char title in the Chunky style on A4 never exceeds two lines of the available width.
  - Centred mode uses the full width.
- [ ] **Style tab.** Add a "Title" section:
  - Position as a `choiceGroup` (Left, Centred);
  - Style as a `choiceGroup` of 5 whose labels render the word "2027" in each font;
  - the whole section emits `theme.title` only.
- [ ] **Waiting for fonts.** Print, the print set and PNG `await document.fonts.ready` before printing or capturing.
- [ ] **Tests:**
  - parse defaults;
  - the poster gets `data-title-style="condensed"` and `poster--title-center`;
  - the centred header has no side reservation.
- [ ] **check-print.** Screenshot each style centred on A1 landscape into `.check-out/p5c-title-<style>.png`. The title box never overflows the header width.
- [ ] Gates green. Commit: `feat(theme): title styles and centred titles`.

### Task 8: Onboarding tour

**Files:**
- Create: `src/editor/tour.ts`, `src/styles/components/_tour.css`
- Modify: `src/editor/editor.ts` (a "Tour" button in the sidebar header next to the wordmark), `src/editor-app.ts` (start on first visit)
- Test: `tests/editor/tour.test.ts`

**Interfaces:**
- `startTour(steps: TourStep[], opts: { onDone(): void; showTab(id: TabId): void }): { stop(): void }`
- `TourStep = { target: string /* selector */; tab?: TabId; title: string; body: string }`

**Steps (copy is exact):**
1. **Welcome**, on `.sheet-stage`: "This is your poster. Everything you change on the left shows here right away."
2. **Poster tab**, tab poster, on `[role=tab][id$=poster]`: "Year, title, period and paper size live here."
3. **Add things**, tab content, on the Add section: "Add birthdays, trips, events and to-dos. Holidays and school holidays are switched on and off further down."
4. **Click a day**, on the first day cell of the current poster: "Or click any day on the poster to add something to it."
5. **Style**, tab style, on the Style tab: "Pick a theme, colours per month and a title style."
6. **Print and share**, tab export, on the Export tab: "Print up to A1, make a wallpaper, back up your calendar or open the wall-screen view."

**Behaviour:**
- [ ] The tour is a `role="dialog"` card with `aria-labelledby` pointing at its title.
  - It shows "Step n of 6" and the buttons Back (hidden on step 1), Next or "Done" on the last step, and "Skip tour".
  - It sits next to the target, which gets a highlight ring: an accent outline 3px wide with an offset, with no full-screen dim so typing stays possible.
  - Escape skips the tour. Focus starts on Next and returns to the Tour button or the body at the end.
- [ ] It shows on the first visit when `yearwall:ui:tour` is not `'done'`. Skip or Done writes `'done'`. The "Tour" button replays it from step 1 at any time.
- [ ] It never shows in display mode or when the window is narrower than 700px. On narrow windows the Tour button is hidden.
- [ ] **Tests:**
  - it starts at step 1;
  - Next and Back move;
  - a step with a `tab` calls `showTab`;
  - Skip calls `onDone` and stores `'done'`;
  - with `'done'` stored, the first-visit start does not run;
  - Escape skips.
- [ ] **check-print.**
  - A fresh profile shows the tour, and Skip hides it.
  - A reload shows no tour.
  - The Tour button shows it again.
  - Existing cases seed `yearwall:ui:tour = 'done'` so the tour does not interfere.
- [ ] Gates green. Commit: `feat(editor): onboarding tour with skip and replay`.
