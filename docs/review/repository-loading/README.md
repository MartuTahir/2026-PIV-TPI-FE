# Practical repository preparation loading

The setup page now consumes `GenericPageLoading` from the published
`@2026-p4-fe/ui` 0.9.0 package (UI Kit PR #108), replacing its spinner-only branch.
The component owns spacing, typography, spinner, theme tokens and reduced-motion
behavior. No local loading card or duplicate spinner styles are introduced.

While the existing preparation request is pending, the visible Spanish copy is
“Estamos preparando tu repositorio”, followed by a short explanation of the wait.
English translations are included. Loading challenge files alone retains the
general challenge-loading message. Request, navigation and retry behavior remain
unchanged.

The component stays mounted with its `loading` input so its polite live region
survives empty, pending, success and failure transitions. Its level-one accessible
heading replaces the content heading during loading; both are not rendered at
the same time. The spinner is decorative inside the textual status.

## Browser evidence

Captured on 2026-10-16 from the Angular development server using the published
package. An isolated local proxy supplies a synthetic professor/cohort and holds
the preparation response pending. These screenshots do not demonstrate a real
repository being created or a live backend integration. The proxy and development
configuration are not included in this change.

| Dark                            | Light                             |
| ------------------------------- | --------------------------------- |
| ![Dark loading state](dark.png) | ![Light loading state](light.png) |

[320 CSS px screenshot](mobile.png): title and supporting text wrap; document
scroll width and viewport width were both 320 px. This is an emulated viewport,
not a physical device or an actual 200% browser zoom test.

## Focused review

- 44 setup-page tests pass, including pending-to-success, pending-to-error and
  general file loading. Tests assert the shared component, visible copy, stable
  live region, heading semantics and preserved navigation/recovery.
- UI-review with kit 0.9.0 reports no new harness blockers or suggestions on changed
  lines; ten findings remain in untouched lines.
- The Impeccable mechanical detector reports no findings for the changed component.
- Focused Nielsen severity scores (0 = no issue, 4 = critical): H1–H10 are 0 for
  this loading change. The status explains the wait, offers no false progress or
  duration promise, preserves the back link and adds no blocking overlay.
- Full manual accessibility approval is pending: NVDA announcements, actual zoom,
  text-spacing overrides, vision-deficiency emulation and contrast measurements
  were not executed. Existing authoring-form debt is outside this change.

The dependency bump also resolves the published UI Kit's QR-code dependency and
ECharts peer dependencies in the lockfile; those packages were not added for a
custom loading implementation.
