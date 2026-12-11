# YearWall Phase 2b — Golden-Ratio Workspace & Calendar Zoom Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Owner feedback after phase 2. (1) The editor on the left is too narrow and unclear: split the screen by the golden ratio and give the editor clearer, roomier typography. (2) You can't see everything at a glance: let the user zoom and pan the calendar on screen, in a friendly way.

**Architecture:** Layout and type scale are CSS only (settings tokens + objects layout + editor component). Zoom is a small pure module (`core/zoom.ts`: clamp, steps, focal-point math) plus a stage toolbar (`stage/zoom-controls.ts`) and wiring in `main.ts`, which today scales the poster to fit (`fitPoster`). Print is untouched: print CSS already removes the transform.

**Tech Stack:** As phase 2. No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-10-yearwall-design.md` §1 intent 1 (see and plan a whole year quickly on a web page), §2 (one screen shows the period; that view is the poster).

## Global Constraints

- All phase 1 and 2 Global Constraints still hold (English, KISS, no frameworks, ITCSS + BEM, print 1 page at the chosen paper).
- Golden ratio φ = 1.618. Editor : stage = 1 : φ, so the editor takes 38.2% of the viewport width, clamped to `clamp(22rem, 38.2vw, 44rem)`. Spacing tokens follow φ: `--space-xs 0.382rem`, `--space-s 0.618rem`, `--space-m 1rem`, `--space-l 1.618rem`, `--space-xl 2.618rem`. Type tokens: `--text-s 0.875rem`, `--text-m 1rem`, `--text-l 1.25rem`, `--text-xl 1.618rem`.
- Below 900 px viewport width the layout stacks (editor on top, full width); zoom still works.
- DOM contract stays: `#app > .editor + .sheet-stage > .poster` (all direct children). The zoom toolbar is a direct child of `.sheet-stage` too and is hidden in print.
- Zoom range: 10% to 200% of the poster's real print size. "Fit" = the current fit-to-stage scale. Steps for − / +: 10, 15, 25, 33, 50, 67, 75, 100, 125, 150, 200 (%), plus Fit.
- Exact toolbar labels: buttons `−` (aria-label `Zoom out`), `+` (aria-label `Zoom in`), `Fit` (aria-label `Fit to screen`), `100%` (aria-label `Actual size`); a readout showing the current zoom as `NN%`.
- Ctrl/⌘ + mouse wheel (and trackpad pinch, which arrives as ctrl+wheel) zooms around the pointer. Keyboard (only when focus is not in an input/select/textarea): `+`/`=` zoom in, `-` zoom out, `0` fit, `1` actual size.
- Panning: the stage scrolls (overflow auto) when the poster is larger than it; mouse drag on the poster pans when zoomed beyond fit. A press-and-release with < 4 px movement is still a click (click-a-day keeps working).
- Zoom choice persists in `localStorage` key `yearwall:ui:zoom` as `"fit"` or a number (percent). Default `"fit"`. Not part of the calendar document.
- Resizing the window keeps "Fit" fitted; a numeric zoom stays numeric.
- Every task: TDD where there is logic, Conventional Commit with a Co-Authored-By trailer for the committing model.

## Review Focus

1. **Print untouched** — after zooming in, Print / Ctrl+P still gives exactly 1 page at the paper size, no transform, toolbar hidden (Task 3).
2. **Click-a-day vs drag-to-pan** — a click still focuses the day in the Add form; a drag never adds or focuses (Task 2).
3. **Zoom around the pointer** — the point under the cursor stays under the cursor after ctrl+wheel (Task 1 math, Task 2 wiring).
4. **Keyboard shortcuts don't steal typing** — `+`, `-`, `0`, `1` typed in a field go into the field (Task 2).
5. **Narrow screens** — below 900 px nothing overflows horizontally except the zoomed poster inside the stage (Task 1).

## Skills to use while executing

| Task | Skills |
|---|---|
| all | `superpowers:test-driven-development`, `superpowers:verification-before-completion` |
| 1 | `official-skills-extras:frontend-design`, `ecc:accessibility` |
| 2 | `ecc:typescript-patterns`, `ecc:accessibility` |
| 3 | `playwright-cli` |
| end | `superpowers:requesting-code-review` |

## File Structure

```
src/styles/settings/_tokens.css        # (modify) φ spacing + type tokens
src/styles/objects/_layout.css         # (modify) golden split, stacked below 900 px
src/styles/components/_editor.css      # (modify) clearer editor using tokens
src/styles/components/_data-panel.css  # (modify) use tokens
src/styles/components/_zoom.css        # zoom toolbar
src/core/zoom.ts                       # pure zoom math
src/stage/zoom-controls.ts             # toolbar DOM + events
src/main.ts                            # (modify) fit × zoom, wheel, keys, drag-to-pan, persistence
scripts/check-print.mjs                # (modify) layout + zoom + print checks
tests/... mirrors src/
```

---

### Task 1: Golden-ratio workspace and clearer editor

**Files:** Modify `src/styles/settings/_tokens.css`, `src/styles/objects/_layout.css`, `src/styles/components/_editor.css`, `src/styles/components/_data-panel.css`.

**Interfaces:** CSS only. Editor width `clamp(22rem, 38.2vw, 44rem)`; stage takes the rest. Editor sections (Poster settings, Add, This year, Categories, Holidays) get clear headings (`--text-l`), roomy spacing (`--space-*`), inputs at least 2.5rem tall, labels `--text-s` with good contrast (WCAG AA). The editor scrolls on its own (sticky full height) on wide screens. Below 900 px: stacked, editor full width, not sticky.

- [ ] **Step 1:** Implement tokens, layout and editor styles. Keep BEM; no new classes unless needed for section headings (`editor__section`, `editor__heading`).
- [ ] **Step 2:** Run `npm test && npm run lint && npm run build && npm run check:print` — Expected: PASS.
- [ ] **Step 3:** Screenshot at 1400×900 and 800×900 (`.check-out/`), describe them in the report.
- [ ] **Step 4:** Commit `style(layout): golden-ratio workspace and clearer editor`.

---

### Task 2: Calendar zoom and pan

**Files:** Create `src/core/zoom.ts`, `src/stage/zoom-controls.ts`, `src/styles/components/_zoom.css`; Modify `src/main.ts`, `src/styles/main.css`, `src/styles/utilities/_print.css`; Test `tests/core/zoom.test.ts`, `tests/stage/zoom-controls.test.ts`.

**Interfaces:**
- Produces `core/zoom.ts`:
  - `type ZoomSetting = 'fit' | number` (percent).
  - `ZOOM_STEPS = [10, 15, 25, 33, 50, 67, 75, 100, 125, 150, 200]`, `MIN_ZOOM = 10`, `MAX_ZOOM = 200`.
  - `clampZoom(percent: number): number`.
  - `nextZoom(currentPercent: number, direction: 1 | -1): number` — next step strictly above/below the current percent (works from Fit's arbitrary percent).
  - `wheelZoom(currentPercent: number, deltaY: number): number` — smooth: `current * exp(-deltaY * 0.002)`, clamped.
  - `focalScroll(input: { scrollLeft, scrollTop, pointerX, pointerY, oldScale, newScale }): { scrollLeft, scrollTop }` — keeps the content point under the pointer fixed (pointer relative to the stage's visible box).
  - `parseZoomSetting(raw: string | null): ZoomSetting` — `"fit"`, or a number clamped; anything else → `"fit"`.
- Produces `stage/zoom-controls.ts`: `mountZoomControls(stage: HTMLElement, handlers: { zoomIn, zoomOut, fit, actual }): { setPercent(percent: number, isFit: boolean): void }` — renders `.zoom-controls` with the exact labels; `Fit` has `aria-pressed` true when fitted.
- `main.ts`: `fitPoster` becomes `applyZoom()` — scale = fit scale when setting is `"fit"`, else `percent / 100` (relative to real print size, i.e. 1 = 100%). `.sheet-stage` gets `overflow: auto`. Ctrl/⌘+wheel on the stage → `wheelZoom` + `focalScroll`, `preventDefault`. Keyboard shortcuts per Global Constraints, ignored when the event target is an input, select, textarea or contenteditable. Drag-to-pan with pointer events when the poster is larger than the stage; suppress the click if moved ≥ 4 px. Persist to `yearwall:ui:zoom`. Poster re-render (`renderStage`) keeps the current zoom and scroll position.
- Print: `.zoom-controls { display: none }` in print.

- [ ] **Step 1: Failing tests** — `clampZoom(5) === 10`, `clampZoom(500) === 200`; `nextZoom(34.5, 1) === 50`, `nextZoom(34.5, -1) === 33`, `nextZoom(200, 1) === 200`; `wheelZoom(100, -100) > 100` and clamped; `focalScroll` keeps the pointer's content point (e.g. scroll 0,0, pointer 100,100, scale 0.5→1 gives scroll 100,100); `parseZoomSetting('fit'|'150'|'abc'|null)`; zoom-controls renders 4 buttons with the exact labels and aria-labels, calls handlers, `setPercent(34.5, true)` shows `35%` and `aria-pressed="true"` on Fit.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement + wire.
- [ ] **Step 4:** Run `npm test && npm run test:tz && npm run lint && npm run build` — Expected: PASS.
- [ ] **Step 5:** Commit `feat(stage): zoom and pan the calendar`.

---

### Task 3: Browser check for layout and zoom

**Files:** Modify `scripts/check-print.mjs`.

- [ ] **Step 1:** Add checks at 1400×900: editor width / viewport ≈ 0.382 (±0.02, or the clamp max); zoom `+` raises the readout; `100%` makes a cell's on-screen height ≈ its mm height × 96/25.4 (±2%); ctrl+wheel over a cell keeps that cell under the pointer (±8 px); typing `0` in the title field does not change zoom; a click on a day still fills the Add form date; a drag does not; after zoom 200% → print emulation: toolbar hidden, poster has no transform, PDF is 1 page at A1 in both orientations; zoom setting survives a reload. At 800×900: no horizontal page overflow (`document.documentElement.scrollWidth <= innerWidth`).
- [ ] **Step 2:** Run `npm run check:print` (coexists with a running dev server) — Expected: all PASS. Paste full output in the report.
- [ ] **Step 3:** Commit `test(print): cover layout and zoom in the browser check`.
