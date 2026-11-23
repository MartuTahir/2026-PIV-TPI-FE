# Inline attempt recovery: accessibility audit

## Scope and outcome

PR #728, reviewed application commit `e5dc91de194b3722ff5150732dd4c133e1c0334f`.
The changed surface is the practical attempt page's result retry callout and action.
This report applies the Impeccable technical audit and the repository accessibility
and Nielsen guidelines. It is a **partial source audit**, not a completed browser
or assistive technology acceptance pass.

No new source-level defect was confirmed. The requested desktop visual evidence is
now supplied below. Manual accessibility acceptance remains open.

## Supplied visual evidence

![Result retrieval failure with a visible Retry action](evidence/pr728/result-retry-desktop.png)

The maintainer supplied this actual rendered capture on 2026-10-18. It shows the
local submitted bug-hunting attempt `pr728-retry-demo` on application commit
`130527b7`, with a deliberately mocked HTTP 503 from its result endpoint. All
challenge, answer, and student data are local fixtures; no real attempt was changed.
The dark-theme capture is 1852 by 1275 pixels; CSS viewport size, browser zoom, and
device pixel ratio were not independently measured. It confirms that the failure
message and Retry action render visibly. It does not prove focus visibility,
keyboard activation, screen-reader announcements, contrast ratios, or narrow reflow.

## Independently executed checks

- `npm run ui:review:pr`: no new harness blockers or suggestions on changed lines.
- Impeccable `detect` on `pages/practical-attempt-page`: three files scanned;
  no findings reported. The detector explicitly used regex matching only and did
  not run parsed-page rules such as contrast and text sizing.
- Inspected the retry template, stylesheet, result polling lifecycle, translations,
  and installed `GenericButton` implementation. The action renders a native button
  with translated visible text. The failure includes text and `role="alert"`;
  the graded result has a polite live region. No new color-only state, custom
  keyboard handler, modal, CSS animation, or hardcoded visual token is introduced.
- Earlier full verification on the same application commit: 878 test files passed;
  11,796 tests passed, one expected failure, three TODOs. This is automated evidence,
  not evidence of keyboard navigation, spoken announcements, or rendered contrast.

## Impeccable dimensions

| Dimension                | Source assessment                                                          | Remaining evidence                                   |
| ------------------------ | -------------------------------------------------------------------------- | ---------------------------------------------------- |
| Accessibility            | Named native action and textual status; no new custom interaction          | Keyboard focus, announcements, contrast, target size |
| Performance              | OnPush and computed state; polling capped at 15 retries; timers cleaned up | Browser measurements not performed                   |
| Theming                  | Existing institutional components and tokens; no added feature colors      | Rendered light/dark contrast                         |
| Responsive design        | No new fixed-width wrapper or animation in the changed markup              | 320px reflow, 200% zoom, text spacing                |
| Implementation integrity | UI-kit composition and explicit recovery; detector found no source issues  | Runtime detector and visual inspection               |

No overall score is assigned: the source-only checks cannot establish the rendered
WCAG AA criteria required for a meaningful completed audit score.

Nielsen source findings for the changed recovery state: status visibility,
consistency, recognition, minimal presentation, error recovery, and contextual help
have no confirmed source-level issue (severity 0 on the repository's 0-4 scale).
User control, error prevention, and efficiency need runtime interaction evidence;
wording comprehension needs human validation. These unverified items are not scored.

## Required browser acceptance and evidence

Use an owned inline attempt with its deadline expired. In a local test environment,
make the result endpoint fail or return `IN_PROGRESS` through the polling limit to
display the retry callout. Do not change production data to reproduce the state.

1. Keyboard: reach Retry with Tab/Shift+Tab, inspect visible focus, activate with
   Enter and Space, and check focus remains understandable through loading,
   repeated failure, and successful grading. Confirm no trap or unexpected action.
2. Screen reader: with NVDA, verify the failure announcement, button name, loading
   feedback, and final grade announcement. Confirm countdown announcements do not
   overwhelm the recovery feedback.
3. Vision: inspect light and dark themes and available arcade/normal variants;
   emulate protanopia, deuteranopia, tritanopia, and achromatopsia. Measure AA text
   and control/focus contrast; do not infer ratios from token names.
4. Layout: check desktop, 320px width, 200% browser zoom, and text-spacing overrides.
   The retry content must remain readable and operable; code may scroll separately.
5. Motion: enable reduced motion and verify the loading/recovery transition remains
   understandable without unnecessary animation.
6. Run axe or Lighthouse on the rendered retry state; fix serious/critical findings
   attributable to this change and document any inherited findings separately.
7. Capture a screenshot or recording of the actual retry state, including the focus
   indicator, plus its narrow layout. Attach it to PR #728 with viewport, theme,
   application commit, reproduction steps, and whether data was mocked.

Browser inventory returned no apps or browsers, and creating an in-app browser
failed with `Browser is not available: iab`. None of the manual checks was performed
by the agent. The desktop screenshot above was subsequently supplied by the
maintainer; a focused-control/narrow-layout capture and the remaining manual
acceptance checks are still pending.

## Verification status identity

The `local-verify` status is attached to commit `e5dc91de`. Its description names
tree `d14dea22`, which is correct: `git rev-parse 'e5dc91de^{tree}'` resolves to
`d14dea22236c75a24426fbbd8c8f7d5d65b7f29a`. The reporting script intentionally
records the Git tree rather than repeating the commit identifier. This is not a
verification mismatch and does not require changing the shared harness.
