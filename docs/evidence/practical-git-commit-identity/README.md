# Practical Git commit message: visual evidence

These captures document the user-designed interaction on `/challenges/practical/edit/{id}`:
the existing **Guardar cambios** action opens an anchored popover with the commit message field
and **Enviar** / **Cancelar** actions. No new screen, modal or setup presentation was introduced.

`user-popover-reference.png` is the user's supplied reference. The implementation captures are
`popover-desktop.png` (default state), `popover-required-desktop.png` (blank message, invalid and
focused field) and `popover-320.png` (narrow viewport, fully visible panel). These captures were
refreshed on HEAD `13451f9c26bff4e95f42d6ef854dc77282e3a25b`; the only product repair in the final
candidate is unrelated to this flow (the rich-text trigger focus), and the `/edit` source is
unchanged. `popover-200-equivalent.png` is a CSS `zoom: 200%` capture; the filename keeps the
original "200-equivalent" label.

The setup screen does not get this popover. By explicit user decision, its file save temporarily
sends a generic commit message; replacing it with a professor-entered message remains pending and
is recorded in `/home/kron/TUP/code/prog_4/tpi/PENDIENTES.md`. An isolated statement `PATCH` still
requires no message.

## Verification scope and limits

The captures came from Playwright Chromium headless with a local Angular serve and the explicit
authoring mock, including real Monaco click/keyboard edits. The source review recorded keyboard
Tab into the field, blank `aria-invalid=true` with focus, `aria-describedby`, Escape returning focus
and Enter reopening, and the POST carrying snake_case `commit_message`, files, deletions and refs
without a query message. At 320 px the document `scrollWidth` was 320; at CSS zoom 200% the panel
fitted the viewport. The current browser refresh is recorded in `visual-current.log`, which confirms
those interaction checks; the rendered detector command exited 2 in that run, so no detector pass is
claimed.

This is mock-browser verification, not a deployed backend smoke test, not a physical-device pass,
and not screen-reader testing (no NVDA/VoiceOver, axe or Lighthouse run). The scoped review kept the
pre-existing tree contrast debt out of scope. Full limits and the original review are in the
execution evidence `visual-review.md`. These files are not a claim of a deployed integration.
