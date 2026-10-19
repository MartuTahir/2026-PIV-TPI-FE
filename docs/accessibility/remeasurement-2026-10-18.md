# Accessibility and design remeasurement — 2026-10-18

Taiga: US #6096, tasks #6098 (repeat the technical audit) and #6099 (compare with the initial result). The usability heuristics part of #6096 is task #6097 and is not covered here.

## Baseline used

No standalone report of the first G13 audit is versioned in the repo or the Taiga wiki. The comparison uses the two baselines that are on record:

1. **[`wcag-2.2-aa-evaluation.md`](./wcag-2.2-aa-evaluation.md) (2026-10-09)**: static review and axe pass on 12 screens. Its numbers are recomputed below with the same `git grep` commands on `develop` at `eef81a0cb` (2026-10-09 23:54), so before and after are counted the same way.
2. **The harness debt baselines** (`.harness/tokens-baseline.json`, `.harness/ui-kit-baseline.json`), first committed on 2026-10-13 (`f52394d30`).

The G13 Sprint 02 user stories (theme breaking, sober mode, contrast, focus, fonts, motion, dead tokens) were written from the first audit and are used to map each finding to its status.

## Method

- **Code** (`origin/develop` at `6f46dc764`, 2026-10-18): same `git grep` counts as the baseline column.
- **Runtime**: `ng serve` with `mock-server` (auth only), Chromium 1.61 via Playwright, axe-core 4.10.2 with `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`. 16 screens (1 public, 12 student, 2 professor, 1 admin) in the **four combinations** arcade/sober × dark/light (63 runs; one admin run lost its context and was dropped), plus a 320 px reflow pass in arcade + dark.
- **Limit**: only the auth API is mocked, so screens that need other services render their loading, empty or error state. axe covers about a third of WCAG; a clean axe result is not a pass for a criterion. NVDA and keyboard walkthroughs were not repeated here (US #6105 covered the screen reader pass).

## Results by area

### Accessibility (code)

| Metric                                                  | 2026-10-09 | 2026-10-18 | Change                                                                                                                        |
| ------------------------------------------------------- | ---------: | ---------: | ----------------------------------------------------------------------------------------------------------------------------- |
| Route definitions with `title`                          |   10 / 110 |   42 / 164 | 9% → 26%. Still below target; every screen in the runtime pass kept the default `<title>`.                                    |
| Literal (untranslated) `aria-label` strings             |        130 |         47 | −64%                                                                                                                          |
| Native `title="…"` tooltips                             |        350 |         94 | −73%                                                                                                                          |
| Modal/drawer hosts with focus trap and return           |    3 of 45 |   84 of 84 | `core/a11y/OverlayFocusDirective` exists and `check-overlay-focus-coverage` passes on 511 components.                         |
| Files honouring `prefers-reduced-motion`                |         21 |         72 | ×3.4                                                                                                                          |
| Files with live regions (`aria-live` / `LiveAnnouncer`) |         58 |        124 | ×2.1                                                                                                                          |
| `autocomplete` on auth forms                            |         16 |         21 | Login now sets `username` / `current-password` (1.3.5 fixed).                                                                 |
| `outline: none/0` in component CSS                      |          5 |         20 | Most have a `:focus-visible` or `:focus-within` replacement. The two color pickers did not; fixed in this branch (see below). |
| `<canvas>` elements                                     |          3 |          8 | 1 has `aria-hidden`; hex world, worlds, icon-3d, avatar, mentor and shop canvases still lack a text alternative (1.1.1).      |
| Color-only states (1.4.1)                               |  not known |   13 found | 11 fixed in this branch; see [`color-blindness-review.md`](./color-blindness-review.md).                                      |

### Accessibility (runtime, axe)

| Finding on 2026-10-09                                   | 2026-10-18                                                                                                                                                                   |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary button white on `#0284c7` = 4.09:1 (1.4.3)      | **Fixed**: no primary button contrast failure in any combination.                                                                                                            |
| Marketplace view toggle label contrast                  | **Fixed** in arcade/dark. View-toggle labels still fail in sober/light (muted token, below), and a breadcrumb link fails in arcade/light (3.71:1).                           |
| `GenericTabs` `aria-controls` points to a missing panel | **Still open**: courses (professor) and profile, in all four combinations. UI kit.                                                                                           |
| 8 of 12 screens without a level-1 heading               | **Improved**: 7 of 13 distinct screens now expose one (`GenericTitle` renders `role="heading" aria-level="1"`). Missing: chat, AI tutor, surveys, notifications, admin home. |
| Same `<title>` on every screen (2.4.2)                  | **Still open** on all 16 audited screens.                                                                                                                                    |
| 1.3.5 autocomplete on login                             | **Fixed**.                                                                                                                                                                   |

New in this pass:

- **Contrast of the muted text token in sober + light**: `#64748b` on `#f2f4f7` = **4.31:1** (needs 4.5). It is behind most of the 32 contrast nodes found in sober/light (of 37 in total): breadcrumbs, empty-state text, view-toggle labels, alert bodies (4.0:1 on the danger tint). One token, so one fix in the UI kit.
- **Active tab in dark themes**: `#0369a1` on `#0f1117` = **3.18:1** (courses, profile). UI kit token.
- **`select-name`** on professor `/courses`: the sort `GenericSelect` has no accessible label.

axe violation nodes by combination: arcade/dark 5, arcade/light 4, sober/dark 5, **sober/light 35**. Sober + light is where the remaining contrast work is.

### Responsive

All 16 screens reflow to **320 px with no horizontal scroll** (`scrollWidth = clientWidth = 320`). On 2026-10-09 this was pending and never measured.

### Theming

- The theme and appearance chosen before login were applied on **63 of 63** screen runs, including the public `/login` (the problems behind US #5969 and #5973 did not reproduce on these routes).
- Hard-coded colors per the harness: **971 → 609** token violations (color 565 → 339, font-size 370 → 244, unknown tokens 21 → 13, font-family 15 → 13), in 101 → 73 files.
- A color blindness mode now exists (`VisionService`, `data-vision="colorblind"`) and swaps the success/danger tokens (ui-kit#106).

### Integrity (UI kit usage)

- Native controls instead of `Generic*` components (harness): **266 → 168** (buttons 157 → 86, inputs 66 → 54, selects 19 → 8, textareas 7 → 4, tables 17 → 16), in 91 → 60 files.
- `check:tokens` and `check:ui-kit` both report migrations below their baselines (4 and 5), so the baselines can be lowered again.
- 1 duplicated i18n key on `develop` (`saveOrderSuccess`, both dictionaries), seen as a build warning.

### Performance

`ng build` is not run locally (AGENTS.md), so no new bundle numbers here. The measured improvements on record are in [`HT-08-5-performance-remeasurement.md`](../performance/HT-08-5-performance-remeasurement.md): 3D world cold load 41.7 s → 12.4 s and warm load 7.5 s → 5.4 s (medians). Fonts load with `display=swap` (US #6074).

## Summary against the first measurement

| Area          | Then                                                                                  | Now                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Accessibility | 2 criteria met, 6 not met, modals without focus management, primary buttons at 4.09:1 | Focus management everywhere, 1.3.5 fixed, primary contrast fixed, color-only states mostly fixed. 2.4.2 and 1.1.1 open |
| Performance   | 3D world cold load 41.7 s                                                             | 12.4 s                                                                                                                 |
| Responsive    | Not measured                                                                          | 16/16 screens without horizontal scroll at 320 px                                                                      |
| Theming       | 971 hard-coded token values, theme/appearance breaking reported (US #5969, #5973)     | 609, theme and appearance applied on all runs, color blindness mode                                                    |
| Integrity     | 266 native controls                                                                   | 168                                                                                                                    |

## Still to do (by owner)

| Item                                                             | Owner         |
| ---------------------------------------------------------------- | ------------- |
| Muted text token in sober + light to ≥ 4.5:1                     | UI kit        |
| Active tab color in dark to ≥ 4.5:1                              | UI kit        |
| `GenericTabs` `aria-controls` without a rendered panel           | UI kit        |
| `GenericItemTile` scope shown only by a colored marker           | ui-kit#172    |
| Route titles through i18n for the remaining routes (2.4.2)       | Each group    |
| Level-1 heading on chat, AI tutor, surveys, notifications, admin | Owning groups |
| Text alternative for the 3D canvases (1.1.1)                     | Roadmap group |
| Label for the sort select on professor courses                   | Courses group |
| Lower the token and UI-kit baselines (`check:*:update`)          | Next PR       |
