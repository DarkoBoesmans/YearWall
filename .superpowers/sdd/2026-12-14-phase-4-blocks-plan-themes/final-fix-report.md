# Final-fix report (phase 4)

Verify: npm test 385 pass (38 files); test:tz 385 pass x2; lint clean; build ok; check:print 306 PASS, 0 FAIL.
RED recorded: unit run before implementation = 14 failed tests + 2 missing modules (plan-rows, todo-focus). check:print run against old src = 7 FAIL
(to-do list scroll, data-panel to-do list, plan habits/Done today outside block at A4 portrait bottom M and L, Fit toolbar overlap).

1. To-dos unreachable: .todo__list overflow-y:auto + thin scrollbar; "To-do" section in the data panel (date, text, Done checkbox, quiet Delete). Tests: blocks css, data-panel list test. check:print: 30 to-dos, list scrolls, last item scrolled into view and ticked, stored.
2. Plan clipping: src/core/plan-rows.ts planRows(plan, rows, columns) (blank slots drop first, then typed from the end; habits never); bottom = two columns (goal+adventures | habits); adventures section is the shrinking flex child. Tests: tests/core/plan-rows.test.ts, render tests. check:print: A4 portrait bottom M and L, 5 adventures + 4 habits + tracking: all .plan__habit and Done today inside .block--plan.
3. focusAfterDelete (src/stage/todo-focus.ts, tested) used in main.ts; to-do title has tabindex -1.
4. parseTheme compares effective ink vs paper, drops ink below 1.5:1. Test in tests/model/plan.test.ts.
5. Dark-paper warning (luminance < 0.6). Test in theme-panel.test.ts.
6. .plan__slot-date uses ink-soft; pressed Done today = ink text, accent border, check mark. Tests: css + contrast >= 4.5 per preset.
7. parsePlan keeps empty-title adventures. Test.
8. .editor__button--quiet on plan/data-panel/category delete buttons; aria-label follows title. Test.
9. To-do add: `Pick a date in ${year}.` Test.
10. printSet removes stale .print-set and class. Test.
11. .block__text height: round(down, 100%, var(--block-pitch)); check:print asserts whole lines (A4 and A1).
12. Fit subtracts toolbar height + 2x offset (main.ts toolbarReserve). check:print: toolbar vs poster at Fit for A4 portrait/landscape, A1.
13. titleSizeMm(length, width, scale, titleScale) fits at the final size. Tests at 160 %.
14. check:print: weeks + bottom + L on A4/A1 (both orientations); Quarters print set with all blocks (4 pages A4).

Screenshots viewed: .check-out/blocks-bottom-a4.png (two-column plan, Done today inside; the Q4 count truncates with an ellipsis), .check-out/stage-fit.png (toolbar clear of poster).
