# Inline workspace UI review

Reviewed on 2026-10-27 against `origin/develop` and `@2026-p4-fe/ui` 0.13.0.
Scope: the teacher content page, inline key editor, student attempt page, and
the editor-specific shell breakpoint.

## Automated inspection

- `npm run ui:review:pr -- --out docs/skills/ui-review/reports/refactor-ui-pr.md`:
  completed; no new blocking harness violations; six advisory findings on
  changed lines and eight findings on untouched lines.
- Impeccable `detect --json` on the content page, inline key editor, and student
  attempt page: `[]`, exit 0. This is a static source scan of TypeScript/CSS,
  not a rendered contrast, accessibility, or interaction test.

## Advisory dispositions

| Rule   | Location                                                   | Disposition                                                                                                                                                                                        |
| ------ | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI-058 | Teacher content page, bug removal button                   | ui-review: The translated native title repeats a fully named icon action. The accessible label includes the bug number; no essential instruction or concept definition is available only on hover. |
| UI-058 | Student attempt page, bug removal button                   | ui-review: Same redundant title pattern; the translated accessible name identifies the range being removed.                                                                                        |
| UI-058 | Inline key editor, blank removal button                    | ui-review: The title repeats the translated accessible name; removing a blank uses the existing kit confirmation.                                                                                  |
| UI-058 | Inline key editor, incorrect-option removal button         | ui-review: The translated accessible name identifies the option, and the title is a redundant convenience.                                                                                         |
| UI-035 | Student attempt submission controls                        | ui-review: The initial submit action and final confirm action are in mutually exclusive `@if` / `@else` branches. Only one primary submission button is rendered at a time.                        |
| UI-080 | Inline key editor, `@let correctAt = correctIndex(blank);` | ui-review: False positive: this is an Angular template variable declaration, not literal user-facing copy. Visible option labels use dictionary keys.                                              |

## Impeccable audit

The implementation-integrity review passes for the scoped composition: generic
kit cards, buttons, radio groups, badges, and callouts present domain-specific
code ranges and answer choices; validation has text as well as color. The
existing editor-background workaround references UI kit issue #280.

| Dimension                | Source/evidence score | Evidence and limits                                                                                                                                                                                |
| ------------------------ | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accessibility            | 3/4                   | Translated control names, keyboard alternatives to dragging/line marking, named focusable scroll regions, and visible focus styles. NVDA/axe and the complete keyboard walkthrough remain pending. |
| Performance              | 3/4                   | Deferred Monaco loading, tracked lists, and existing signals; no dependency added. No runtime profiling performed.                                                                                 |
| Theming                  | 3/4                   | Kit components and tokens; the documented #280 editor background exception remains. The screenshots cover the dark theme only.                                                                     |
| Responsive layout        | 3/4                   | Reviewed user captures at desktop and 200% zoom show stacked visible panels after the fixes. A full 320px/touch interaction pass remains pending.                                                  |
| Implementation integrity | 4/4                   | Static detector has no findings; composition preserves the existing project UI language and domain controls.                                                                                       |
| Total                    | 16/20                 | Good source/evidence assessment; not a complete WCAG conformance claim.                                                                                                                            |

No new P0/P1 defect was confirmed by this scoped static review and the supplied
final captures. The draft must still receive its pending runtime accessibility
checks before being represented as release-ready.

## Human-review checklist

- H-01: Existing kit confirmation components are retained; no new task modal.
- H-02: Primary actions checked in context, including mutually exclusive states.
- H-03/H-04: Validation feedback remains adjacent to the affected configuration
  and explains the next action; saving is disabled for incomplete answer keys.
- H-05: Bug labels, line numbers, status text, and warnings supplement color.
- H-06/H-07: Kit cards provide the neutral surfaces; no replacement base card.
- H-08: Teacher and student screens present their respective answer data and
  actions rather than introducing a second data representation.
- H-09: Names, focus styles, and keyboard alternatives inspected in source;
  complete keyboard/screen-reader execution remains pending.
- H-10: Supplied final 200% captures reviewed for teacher/student Bug Hunting
  and Code Completion; 320px interaction coverage remains pending.

## Remaining validation

Complete keyboard, NVDA/axe, light-theme/vision-deficiency, and physical-touch
checks. Live Git/Sandbox persistence is separate from this mocked inline UI
evidence. These limits are explicitly recorded in the draft PR.
