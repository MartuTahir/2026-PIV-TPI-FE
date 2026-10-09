# HU2/5 (frontend) — docente personalized-message field (#1129-#1131)

## Objective

Implement the frontend half of HU2/5 that never existed on any branch: a self-contained,
presentational field for the docente's personalized notification text, with a character
counter + auto-truncation at 300 (#1129), a live preview mirroring the backend's exact
composition logic (#1130), and client-side sanitization so pasted HTML/`<script>` never
renders as markup (#1131). Plus a "vista simulada" demo page with three mock scenarios so the
work is visible without needing the (currently broken, separately-owned) login flow or any real
backend call. Full plan: `C:\Users\Bussines\.claude\plans\o-sea-la-parte-eager-blossom.md`.

## Scope (explicitly confirmed with the user)

- IN: the message field component + its pure logic, the demo page, the new route.
- OUT: the real "Publicar" trigger, cohort/comisión picker, `studentUserIds` sourcing, the real
  HTTP call/proxy entry, and touching `app.routes.ts` (demo route stays inside the normal
  session-guarded `/challenges/**` tree).

## TDD mode

Strict TDD is enabled for this session (system-level directive). RED → GREEN → REFACTOR per
file: write the failing spec first, confirm it fails for the right reason, then implement until
green. Test runner: `npm run test` (Vitest), from the repo root.

## Tasks

- [x] T1 — `challenge-publish-message.logic.ts` + `.logic.spec.ts`: pure functions
      `stripHtmlToPlainText`, `truncateWithEllipsis`, `formatDueDate`, `composeNotificationBody`.
      Exact behavior spec'd in the plan file section 1. RED first (write the table-driven spec
      against the not-yet-existing module), then implement.
      Verified: spec written first, ran RED (missing-module compile error), implemented, ran
      GREEN — 16/16 passed. Deviation from the plan's verbatim code: see "Notes" below
      (script-content leak fix).
- [x] T2 — `challenge-publish-message.component.ts/.html/.css` + `.component.spec.ts`: the
      presentational field. `title`/`dueDate` required inputs, internal `customText` signal,
      `confirmed` output, computed `sanitizedText`/`formattedDueDate`/`composedBody`. Uses
      `generic-textarea[maxLength][showCount]` (native `maxlength` handles truncation — no
      custom paste/keydown code), `GenericButton`, `GenericCard`, `GenericCallout` from the
      single `'@2026-p4-fe/ui'` entry point. Text interpolation only, never `[innerHTML]`.
      RED first.
      Verified: spec written first, ran RED (missing-module compile error), implemented, ran
      GREEN — 5/5 passed.
- [x] T3 — `challenge-publish-preview-page.component.ts` + `.spec.ts`: demo page, 3 scenarios
      (normal / blank / html-paste-sample via `GenericCodeBlock`), each scenario a fresh
      `<app-challenge-publish-message>` instance, `(confirmed)` shown via a `generic-callout`
      with `| json`. RED first.
      Verified: spec written first, ran RED (missing-module compile error), implemented, ran
      GREEN — 4/4 passed.
- [x] T4 — Register the route in `challenges.routes.ts`: `'demo/publish-message'`, lazy
      `loadComponent`, placed before the `:challengeId` catch-all.
      Verified: added directly before the `:challengeId` route, matching the existing
      `practical`/`theoretical` lazy-route style.
- [x] T5 — Verification: `npm run test` full suite green, `npm run lint:all` clean. Report any
      deviation honestly (skip/partial), do not fabricate a pass.
      Verified: `npm run test` — 222 files / 2155 tests, all passed. `npm run lint:all` — ESLint
      0 errors (12 pre-existing warnings in unrelated files, untouched), Stylelint clean,
      Prettier clean after `prettier --write` on the new files it flagged.

## Follow-up (same session, after live browser testing)

User tested the demo live in the browser (via a temporary, uncommitted `main.ts`/`index.html`
bootstrap swap, reverted before every commit) and asked for two changes:

- [x] T6 — Make the default fallback text ("Nuevo desafío: {title}. Fecha límite: {dueDate}")
      **editable and clearable** instead of only visible read-only in the preview. Implemented
      via `linkedSignal(() => this.defaultMessage())` seeding `customText`, plus a new
      `buildFallbackMessage(...)` export in the logic module (refactored out of
      `composeNotificationBody`'s blank branch, DRY) so the seed and the fallback branch can
      never drift apart. An `isUntouchedDefault` check (string equality against the live-computed
      default) keeps `composedBody` using the backend's blank-fallback branch until the docente
      actually changes the text, so leaving it untouched and confirming still sends blank
      (matches the PRD's CA3/BDD Escenario 2 fallback contract) instead of the seed sentence
      getting double-wrapped.
      RED first (`customText_startsSeededWithTheFallbackMessage_editableAndNotEmpty` failing
      against the empty-signal implementation), then GREEN.
- [x] T7 — Bug found while reproducing live: editing the seeded text by typing _at the cursor_
      (without clearing first) appended instead of replacing, leaving the seed's own "Nuevo
      desafío: ... Fecha límite: ..." boilerplate mixed into what then became the docente's
      "custom fragment" — composedBody showed it duplicated/wrapped a second time. Fixed with a
      select-all-on-focus guard (`onFieldFocus()`, bound via `(focusin)` on `generic-textarea`):
      selects the whole field on focus only while `customText` still equals the untouched seed,
      so the very first keystroke/paste replaces it wholesale; does nothing once the docente has
      actually edited the text, so it never clobbers their own in-progress edits. RED first
      (`focusingThePristineField_selectsAllText_...` asserting `selectionStart`/`selectionEnd`),
      then GREEN. Verified live in the browser afterward: pasted the HTML/script sample directly
      into a freshly-focused pristine field (no manual clear) — preview composed cleanly with no
      duplication, no `<script>`, no `<b>`.
- User asked whether real bold/italic (`<b>` etc.) could work: confirmed **no** — the backend's
  `HtmlSanitizer.stripToPlainText` strips all markup unconditionally (verified by running the
  backend's own tests earlier in this session) and the student-facing bell has no HTML renderer
  either, so any formatting toolbar would be non-functional theater. User agreed to leave it as
  plain text; not implemented.
- User asked why an emptied field still falls back to the auto-generated sentence instead of
  going truly blank: traced to the original Taiga export (`temp-US2-5.txt` in the backend repo)
  — the business rule, CA3, and BDD Escenario 2 all state this explicitly. Not a bug, not a
  choice made in this repo; left as-is.

## Notes for whoever resumes this

- Backend's exact truncation/compose algorithm is assumed (documented with a `// TODO` comment
  in the logic file confirming it against `ChallengePublishNotificationService`'s own tests)
  since the backend source isn't in this repo — locked down by T1's own unit tests instead.
- Login is broken in this app (separate bug, deliberately left alone this session) — the demo
  route can't be opened in a real browser yet; verification for this task is test-driven, not a
  live click-through. Manual browser check is documented in the plan for whenever login is
  fixed.
- **Deviation from the plan's verbatim `stripHtmlToPlainText`**: the plan's code
  (`DOMParser` + plain `documentElement.textContent`) leaks a pasted `<script>`'s raw source
  into the "sanitized" text, because a browser DOM (unlike the backend's Jsoup-based sanitizer)
  keeps a `<script>` tag's body as ordinary text nodes — `textContent` recurses into it. Caught
  by the RED-first test `stripHtmlToPlainText_scriptTag_neverExecutesAndStripsContent`, which
  failed with `expected 'alert("pwned")Hola' not to contain 'alert('`. Fixed by removing
  `script, style` elements via `querySelectorAll` before reading `textContent`. No security
  regression either way (`DOMParser` output is always inert, so the script never executed in
  the original version) — this only affects what leaks into the composed/preview text.

## Follow-up 2 (after PR #140 opened)

User asked to drop the demo page/route from the PR — only the functional field belongs in this
slice, not a demo harness. Removed `challenge-publish-preview-page.component.ts/.spec.ts` and
the `'demo/publish-message'` route entry from `challenges.routes.ts` in a follow-up commit
(history kept linear, no rebase/force-push — the branch already had an open PR). T3 and T4 above
are superseded by this removal; T1, T2, T6, T7 (the field itself) stand as shipped.

## Commits

- `9fde4f3` — feat(challenges): add publish-message compose and sanitize logic
- `adc6de1` — feat(challenges): add docente personalized-message field and vista simulada demo
- `<pending>` — chore(challenges): drop the publish-message demo page and route from the PR

## Status

Done. Field itself (T1, T2, T6, T7) implemented and verified; demo page/route (T3, T4) built,
then removed per user request after PR #140 was opened — only the functional field ships.
Final gate after removal: `npm run verify` — lint 0 errors (12 pre-existing warnings, untouched
files), Prettier clean, 225 test files / 2191 tests passing. Branch
`feature/tema-11-mensaje-personalizado-docente`, PR
https://github.com/2026-P4-FE/2026-PIV-TPI-FE/pull/140 against `develop`.
