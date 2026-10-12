# HU2/5: publish draft challenges without notifications

## Objective

Replace the publication panel on `challenge-detail-page` with a single "Publicar desafío"
button, available only while Motor reports `DRAFT`. The action sends
`PATCH /api/engine-challenge/challenges/{id}/estado` with `{ status: 'PUBLISHED' }`.
It does not notify anyone.

There is no unpublish action, toggle, confirmation modal, or new Motor transition.

## Decisions confirmed with the user

- Keep the publication tab and panel only for `DRAFT`. Hide both for `PUBLISHED`,
  `ARCHIVED`, and unknown lifecycle state.
- Remove cohort selection, cohort preload, enrollment lookup, the publish-time due date,
  custom message, preview, notification request, and notification retry state.
- Publishing changes the status in Motor only. It does not save unsaved form edits or
  publish to the marketplace.
- Keep the engine definition's submission deadline and its existing edit/save behavior.
- Keep Motor's publication validation, ownership checks, and lifecycle rules unchanged.
- Do not add a practical-only restriction to the shared page. The same status action works
  for either challenge type; Motor validates the appropriate content.
- Do not change attempts, results, roadmap nodes, marketplace sharing, or versioning.

## Verified starting point

- The frontend already changed the status before sending notifications after PR #463.
  Removing notifications eliminates that second mutation and the roster dependency.
- `ChallengesService.updateChallengeStatus(id, 'PUBLISHED')` already exists.
- Motor already permits `DRAFT → PUBLISHED`. Content confirmation and completeness checks
  run only for publication. No Motor code or Swagger snapshot change is required.
- `challenge-detail-page` is a shared route, not a practical-only page.
- Cohort selection and the publication date belonged to the notification payload. The
  saved definition's `deadline` is separate and must remain.
- The Motor checkout has unrelated local changes. This task must not modify it.

## Frontend tasks

- [x] T1: Replace the publication flow with a single Motor status PATCH. Remove
      `CoursesService`, `AuthService`, and `DesafioPublishService` from the page.
- [x] T2: Remove the publication inputs, message component, notification errors, payload,
      retry state, and obsolete RxJS composition.
- [x] T3: Require a known `DRAFT` status and challenge ID. Block repeated publication and
      simultaneous save/publication while a mutation is pending.
- [x] T4: Apply the returned status immediately, reload the existing resources, hide the
      publication tab and panel, and return to the basic panel. Move keyboard focus to
      the basic tab when the active publication panel disappears.
- [x] T5: Keep success feedback outside the disappearing panel. On PATCH failure, keep the
      draft action available and show the backend error inline using `challengeErrorMessage`.
- [x] T6: Delete the unused notification service, both service specs, notification models,
      and the entire `ui/challenge-publish-message/` component and logic with their specs.
- [x] T7: Remove notification-only keys from both dictionaries. Keep publication labels
      and errors; change publication success text so it does not claim anyone was notified.
- [x] T8: Verify focused specs for draft publication, hidden published/archived/unknown
      states, duplicate requests, save/publication exclusion, immediate status feedback,
      keyboard focus, PATCH failure/retry, and stale `?tab=publish` links.

## Verification

Run the focused component, service, and dictionary specs first, then `npm run verify`.
Do not run `ng build`.

Check that:

- The publication panel has one `GenericButton` and no publication inputs.
- Activating the button sends only the status mutation. Existing resource GET reloads are allowed.
- No notification or enrollment request is made from this page.
- The action is unavailable for published, archived, or unknown lifecycle states.
- Backend publication errors remain visible and permit retry.
- Success is announced with `role="status"`; failure uses `role="alert"`.
- Removing the active publication tab does not leave an empty panel or lose keyboard focus.
- The saved definition's deadline remains editable.

Record current verification results rather than assuming older CI outages or test failures
are still present. Browser, screen-reader, zoom, and responsive checks must be reported as
pending unless actually performed.

## Verification results

- Focused component, service, and dictionary specs: 34 tests passed across 3 files.
- `git diff --check`: passed.
- Impeccable mechanical detector on the changed template and component: no findings.
- Static UI audit: the action uses `GenericButton`, feedback uses `GenericCallout`, no new
  styles or tokens were introduced, and the removed tab restores focus in the component test.
  Scoped Nielsen severity scores were 0 for status visibility, consistency, error prevention,
  minimalist design, and error recovery. Visual checks are not covered by these scores.
- `npm run lint:all`: passed with 0 errors and 41 warnings in unchanged files.
- `npm run test`: 6206 passed, 304 failed, 1 expected failure, and 3 todo across 557 files.
  All 23 failing files are outside the changed files. Failures include unavailable
  `localStorage` in roadmap, authentication, accent, and language-preference tests.
  The full test log is `/tmp/hu2-5-publication-full-test.log`.
- Browser rendering, screen readers, contrast, zoom, and responsive interaction remain untested.

## Out of scope

Unpublishing is not part of this task. If it is requested later, resolve attempt behavior and
version immutability first: Motor currently overwrites the current version when editing a
draft, while attempts reference their original `challengeVersionId`. Merely allowing
`PUBLISHED → DRAFT` could make a previously used version mutable.

Notifications can return only as a separate, explicitly designed flow. They must not become
a prerequisite for changing the challenge status.
