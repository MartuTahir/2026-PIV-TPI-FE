# us-9323-t9331-offer-publication-duration — frontend (marketplace)

## Objective

The professor configures an offer's publication duration with three keyboard inputs (days / hours /
minutes), sees the cohort end and the remaining time at all times, can create an inactive offer in
one request, and gets the approved restart question when editing. The frontend consumes the new
tpi-market contract; the backend stays the authority.

## Problem and why

Today the form has a single "Publicación visible por (días)" field sent as `publicationTtlMinutes`
(create only), and an inactive offer is created by publishing and then pausing (it is briefly
active and consumes time). Product decisions: plan
`tpi/.mercado-coordination/plan-publicacion-oferta-9331.md` (revision 1, decisions 1-19).
Approved visual design: https://claude.ai/artifact/BXNKqFr51m7hzzyYRHosg6 (boards 1, 2, 3; board 4 =
no visual change in management; 3b modal rejected).

## Backend contract (tpi-market, branch feature/tema-09-offer-publication-duration, uncommitted)

- Publish: `active` (boolean, omitted = active) and `publication_duration_minutes` (whole minutes,
  0/null/omitted = until cohort end, max = minutes left until the cohort cutoff).
- PATCH: `publication_duration_minutes` (the edit form ALWAYS sends it; its presence marks an
  explicit edit save) and `restart_publication` (boolean). The quick Pause/Activate toggle must NOT
  send `publication_duration_minutes`.
- Retired inputs rejected with 400: `publication_ttl_minutes`, `publication_expires_at`.
- Manage response adds `publication_duration_minutes`, `publication_remaining_minutes`,
  `publication_expired_at`; `publication_expires_at` = effective deadline of an active offer.
- Storefront `publication_expires_at` is never null for an active offer (at most the cohort cutoff).
- Errors: `validation-error` for duration, `offer-update-not-allowed` for rejected reactivation
  (detail in Spanish, shown by the existing toast) or expired offers.

## Constraints

- GitFlow: branch `feature/tema-09-offer-publication-duration` from `origin/develop` 5992bd2c.
- NO commit, push, PR, merge or deploy without explicit human authorization.
- Quality: `npm run verify` (no local `ng build`). Impeccable approved by the human 2026-10-17
  (installed globally for Codex). UI Kit `@2026-p4-fe/ui` 0.9.0 installed: use real exports.
- Scope: `src/app/features/marketplace/**` and `src/assets/i18n/{es,en}.json`.

## Tasks

- [x] **F1 — duration inputs, publish/edit integration, restart question** (route: delegated, 1
      Codex worker; trigger: 2+ non-trivial files).
- [x] **F2 — no-scroll layout of the "Precio y publicación" step** (route: delegated, 1 Codex Orca
      worker; browser fit at 1366×768 and assistive-technology QA still pending; diff artifact
      https://claude.ai/artifact/C3iehyFAQSTj42ayuqcXxt). Design approved by the human 2026-10-17 («si acepto el disenio»): canvas boards 5 and
      5b (https://claude.ai/artifact/BXNKqFr51m7hzzyYRHosg6), target 1366×768 desktop without page
      scroll; narrow layouts keep reflow.

## F1 implementation and evidence

Routes: `/marketplace/manage/:courseId/publish` and
`/marketplace/manage/:courseId/edit/:offerId`. The management route retains its existing visual
composition and quick-toggle payload.

The shared offer form now accepts days, hours and minutes, rejects invalid insertions without
changing the accepted text, and displays the cohort cutoff and a 30-second remaining-time clock.
The pure cutoff helper interprets the cohort calendar date in Buenos Aires and uses exclusive
midnight on the next day. Missing context fails closed. Submission refreshes the clock and blocks
a duration that no longer fits. Expired publications and cohorts with less than one minute left
disable the duration inputs.

Create includes active state and own duration in a single POST. Edit always includes duration,
preserves the balance by default, and offers the inline restart choice only for real edits with an
unchanged own duration. Changed durations explain the discarded balance and activation timing;
removing a duration names the cohort deadline instead of falsely showing an immediate expiry.
The response mapper includes own duration, remaining balance and explicit expiry. Explicit expiry
also drives the existing EXPIRED badge and hidden management toggle.

Spanish copy follows the existing marketplace Rioplatense voseo (for example, "Ingresá",
"Revisá", "Si la publicás"). Backend error details continue to display unchanged.

### Test-first evidence from the continuation

The previous attempt's implementation and specs were retained. Its earlier RED runs are not
available to this continuation and are not claimed here. Observed runs:

- Initial focused run: **257 passed, 1 failed** across 9 files. The inactive one-POST test failed
  because its expected toast had `qued?` instead of `quedó`; the expectation was corrected. The
  installed 0.9.0 radio API compiled and its selection test passed without changing the bindings.
- Added `blocks submission until the cohort deadline is known even with no own duration` before
  the guard fix: **RED**, emitted an update with `publicationDurationMinutes: 0` instead of no
  requests. Added an unconditional remaining-time guard; follow-up run passed this test.
- Added `describes the cohort deadline when removing an own duration` before the warning fix:
  **RED**, expected `23:59`, received a warning expiring at the current time (`23:00`). Added
  explicit cohort-only warning copy instead of calculating an own-duration deadline for zero.
- Additional specs cover expiry while the editor remains open and changed inactive-duration
  activation timing. Existing focused coverage includes cutoff boundaries, input events and
  announcements, previews, stale submission, wire casing, single-request create, edit duration,
  restart visibility/selection, disabled states and the unchanged quick-toggle payload.

### Checks

- [x] Final focused specs: **262 tests passed across 9 files**, exit 0. Includes both new RED
      regressions now GREEN. Command:

  ```text
  npm run test -- --include="src/app/features/marketplace/**/*publication*.spec.ts" --include="src/app/features/marketplace/ui/offer-form/*.spec.ts" --include="src/app/features/marketplace/pages/publish-offer-page/*.spec.ts" --include="src/app/features/marketplace/pages/edit-offer-page/*.spec.ts" --include="src/app/features/marketplace/data-access/catalog-manage.service.spec.ts" --include="src/app/features/marketplace/data-access/course-market-context.service.spec.ts"
  ```

- [x] `npm run verify`: **exit 0**. All 767 Angular test files passed: **10,023 tests passed,
      1 expected failure, 3 TODOs** (10,027 total); all 85 UI-review harness tests passed. ESLint
      finished with zero errors and 42 pre-existing warnings; Stylelint, Prettier, overlay-focus,
      tokens, UI-kit and commit checks passed. Non-failing diagnostics included jsdom's
      `HTMLCanvasElement.getContext()` message and Stylelint's `[csstree-match] BREAK after 15000
iterations`; no dependencies or configuration were changed. First run found four unsafe
      test body accesses and one unused import in this diff; both causes were fixed without
      changing any quality gate.
- [x] `npm run ui:review -- src/app/features/marketplace/ui/offer-form --json`: exit 0, no findings,
      inactive rules, debt or regressions.
- [x] `npm run ui:review:pr -- --json`: exit 0, no findings or regressions.
- [x] Impeccable `detect --json` over the shared form TS/CSS and publish/edit containers: exit 0,
      empty findings array.
- [x] `npm ls @2026-p4-fe/ui`: installed 0.9.0 matches the declared dependency.
- [x] `git diff --check`: exit 0; Git only warns about its configured LF-to-CRLF conversion.
- [ ] Runtime visual and assistive-technology QA: keyboard, NVDA, 200% zoom, 320px viewport,
      contrast measurements in both themes and vision-deficiency emulation remain for review.

### Impeccable audit of publish and edit

Code-level integrity verdict: pass. Both routed screens compose the same presentational form
using installed `GenericInput`, `GenericRadioGroup`, `GenericSwitch` and `GenericCallout` APIs.
No new modal, duplicate primitive, dependency or literal color/font was introduced. The existing
wizard supplies the information grouping; the duration group uses a fieldset and visible labels,
with ranges and empty-value hints before errors occur. Rejection feedback is visible through the
inputs' errors and announced through a persistent polite live region. The 30-second cohort clock
is deliberately not a live region, preventing repetitive announcements. Danger callouts use the
kit's alert behavior. Duration fields stack at narrow widths and use inherited tokens.

Findings fixed: missing-context submission (P1/error prevention), misleading zero-duration
deadline (P1/status accuracy), missing range hints (P2/recognition), stale comments and obsolete
copy (P3/consistency). No unresolved code-level P0/P1 finding was identified. Runtime evidence is
not available, so contrast, actual focus presentation, screen-reader behavior and reflow are not
certified by this audit.

Provisional code-audit health scores (0–4, higher is better): accessibility 3, performance 4,
theming 3, responsiveness 3, implementation integrity 4 = **17/20**. Theme and responsive scores
are provisional pending runtime checks. Nielsen severity scores (0 = no observed issue, 4 =
catastrophe): H1 0, H2 0, H3 0, H4 0, H5 0, H6 0, H7 0, H8 1, H9 0, H10 0. H8 retains the
approved inline warning/restart information because it informs the save decision; it is shown
only in the relevant edit state. Scores describe source inspection and automated checks only.

### Deviations and decisions

No dependencies, shared core, external routing, package files, hooks or quality configuration
were changed. No stage, commit, branch change, push or external message was performed. There is
no missing UI-kit primitive and no medium/high product decision awaiting the human. The reported
radio binding failure was not reproducible against the actual installed package: both its public
types and runtime metadata expose `options`, `value` and `valueChange`.

### Changed-file inventory

Paths below are relative to `src/app/features/marketplace/` unless otherwise stated. Counts
include retained changes from the previous attempt and are relative to the original checkout.

| File                                                            | + / −    | Change                                                                                       |
| --------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------- |
| `data-access/catalog-manage.models.ts`                          | 10 / 6   | Replaces retired request fields and adds duration, balance and expiry response fields.       |
| `data-access/catalog-manage.service.spec.ts`                    | 43 / 1   | Verifies the new fields, snake_case wire payloads and absence of retired inputs.             |
| `data-access/catalog-manage.service.ts`                         | 6 / 0    | Maps duration, remaining balance and explicit expiry.                                        |
| `data-access/cohort-publication-cutoff.spec.ts`                 | 21 / 0   | Covers Buenos Aires midnight, ISO calendar dates, the last minute and invalid dates.         |
| `data-access/cohort-publication-cutoff.ts`                      | 23 / 0   | Computes the exclusive cutoff and complete minutes remaining as pure functions.              |
| `data-access/course-market-context.service.spec.ts`             | 7 / 0    | Verifies endDate uses the existing cached cohort lookup.                                     |
| `data-access/course-market-context.service.ts`                  | 7 / 0    | Exposes the cohort calendar endDate to editor containers.                                    |
| `data-access/course-market-context.testing.ts`                  | 18 / 0   | Extends the shared context double inside the allowed feature scope.                          |
| `data-access/offer-publication.ts`                              | 2 / 1    | Treats explicit backend expiry as EXPIRED, including paused offers.                          |
| `pages/edit-offer-page/edit-offer-page.component.spec.ts`       | 1 / 1    | Uses the context double that includes endDate.                                               |
| `pages/edit-offer-page/edit-offer-page.component.ts`            | 3 / 0    | Passes cohort deadline and name to the edit form.                                            |
| `pages/publish-offer-page/publish-offer-page.component.spec.ts` | 25 / 86  | Replaces two-step pause tests with inactive single-request and retry coverage.               |
| `pages/publish-offer-page/publish-offer-page.component.ts`      | 14 / 48  | Removes publish-then-pause and uses the submitted active flag for outcome copy.              |
| `ui/offer-form/offer-form.component.css`                        | 23 / 0   | Groups the deadline and duration fields and stacks inputs on narrow screens.                 |
| `ui/offer-form/offer-form.component.spec.ts`                    | 17 / 49  | Updates existing form expectations for the duration and active contract.                     |
| `ui/offer-form/offer-form.component.ts`                         | 373 / 41 | Implements constrained duration inputs, live context, restart choices and submit validation. |
| `ui/offer-form/offer-price.spec.ts`                             | 1 / 0    | Supplies a known future cohort deadline to existing price tests.                             |
| `ui/offer-form/offer-publication-duration.spec.ts`              | 251 / 0  | Covers duration interaction, feedback, previews, restart rules and clock-driven states.      |
| `src/assets/i18n/en.json`                                       | 33 / 7   | Adds English duration copy and removes obsolete duration/pause messages.                     |
| `src/assets/i18n/es.json`                                       | 33 / 7   | Adds the matching voseo copy and removes obsolete duration/pause messages.                   |

This new ODD document contains the contract, RED/GREEN evidence, checks, audit and handoff.

### F1 rev2 — retained balance and rejection feedback

The cohort-duration limit now applies to create, a changed edit duration, or an explicit restart.
An unchanged configured duration may exceed the remaining cohort time when the edit keeps its
balance; numeric/range validation still applies. Insertion checks compare the proposed total to
the original duration so replacing a prefilled value does not trap the user. Paused balance now
uses the shared days/hours/minutes format. Rejection notices identify the field, reason, retained
text (or translated "empty"), and remaining cohort time when applicable, in both dictionaries.

RED: before production changes, the duration spec ran **33 tests: 14 failed, 19 passed**. Failures
covered the name-only retained-balance save, four replacement event paths, restart/change
validation, paused balance formatting, four rejection event paths, remaining-time feedback,
empty-value feedback and English formatting. An earlier test-compilation attempt used an
unsupported assertion helper; it was replaced with an exact payload assertion before this RED.
For example, `saves a name-only edit keeping a balance when its configured duration exceeds the
cohort` expected no validation error but received the cohort-limit error; `formats the paused
balance in days hours and minutes` received `1690 min` instead of `1 d 4 h 10 min`; rejection
specs received the generic range message without the retained value.

- [x] GREEN: `npm run test -- --include="src/app/features/marketplace/ui/offer-form/*.spec.ts"`
      exited 0: **176 tests passed across 3 files**, including all 14 new regressions.
- [x] `npm run verify`: exit 0; **767 test files passed, 10,037 tests passed, 1 expected failure,
      3 TODOs** (10,041 total); all 85 UI-review harness tests passed. Lint had zero errors and the
      same 42 existing warnings; formatting, overlay-focus, tokens, UI-kit and commit checks passed.
      The existing Stylelint iteration and jsdom canvas diagnostics were non-failing. No build
      command, dependency/config changes or commits were made.
- [x] Impeccable detector on the revised form: exit 0, no findings.
- [x] `npm run ui:review -- src/app/features/marketplace/ui/offer-form --json`: exit 0, no findings,
      inactive rules, debt or regressions.
- [x] `npm run ui:review:pr -- --json`: exit 0, no findings or regressions.
- [x] `git diff --check`: exit 0; only the existing LF-to-CRLF informational warnings.

Rev2 ownership is limited to the form component, its duration spec, both dictionaries and this
F1 note; the inventory above records the earlier F1 handoff. No product decision is needed.

## F2 — compact pricing layout

Route: delegated to one supervised Orca frontend writer (`task_7f188dac365d`). Screens:
`/marketplace/manage/:courseId/publish` and `/marketplace/manage/:courseId/edit/:offerId`.
The human approved canvas boards 5/5b on 2026-10-17. The artifact URL could not be retrieved by
the available web reader; implementation follows the explicit approved requirements in the dispatch.

The cohort context now appears only beside the pricing duration legend. Price and stock retain
their two-column grid; three narrow duration inputs share one visible polite help line, and their
preview sits alongside them with a token border. Restart option labels include balance and timing.
The switch and its visible hint share a row. One callout slot uses the requested priority:
expired, cohort under one minute, submission review, duration changed, paused balance, protected
stock. No payload, validation, restart visibility or rejection text rule changed.

The form retains its 21.25rem preview aside and existing 61.25rem single-column breakpoint.
Narrow layouts allow wrapping and scrolling; there are no fixed heights, clipped text, internal
kit style overrides, new primitives, dependencies or configuration changes.

### Test-first evidence and checks

Observed RED: duration spec **37 tests, 4 failed / 33 passed**, exit 1. New failures showed cohort
context on other steps, hidden shared help, missing compact restart composition and independent
callout rendering. The restart acceptance test follows the human-approved vertical exception
below; it does not claim inline rendering. Priority coverage traverses all six callout states.

Existing assertion changes (four): the stale-submit and under-one-minute submit specs now
check `durationSubmitError()` instead of expecting the review title. The higher-priority cohort
callout intentionally wins in those states; request-blocking assertions remain unchanged.
The two price-help assertions now expect the approved shorter copy; the rejection/recovery,
error linkage and numeric-keyboard assertions remain unchanged. No existing selectors or
payload assertions were removed or relaxed.

First integrated run: **177 passed / 3 failed**. Two failures expected the former price-help
copy; the third used a translation key instead of its Spanish text in the new priority test.
Expectations were corrected without altering production behavior.

- [x] GREEN: `npm run test -- --include="src/app/features/marketplace/ui/offer-form/*.spec.ts"`:
      **180 tests passed across 3 files**, exit 0, including all four new regressions.
- [x] `npm run verify`: **exit 0**; **767 Angular test files passed, 10,041 tests passed,
      1 expected failure, 3 TODOs** (10,045 total), and all **85 UI-review harness tests passed**.
      ESLint had zero errors and the same 42 pre-existing warnings; Stylelint, Prettier,
      overlay-focus coverage, tokens, UI-kit and commit checks passed. The known Stylelint
      iteration and jsdom canvas diagnostics were non-failing. No `ng build` was run.
- [x] `npm run check:fast`: exit 0; the new explicit-return-type warning was corrected afterward.
- [x] `npm run ui:review -- src/app/features/marketplace/ui/offer-form --json`: exit 0,
      no findings, inactive rules, debt or regressions.
- [x] Impeccable detector over changed form TS/CSS: exit 0, empty findings array.
- [x] Installed public APIs verified in `node_modules`: `@2026-p4-fe/ui` 0.9.0.
- [x] `git diff --check`: exit 0; only configured LF-to-CRLF informational warnings.
- [ ] Runtime layout, keyboard, NVDA, 200% zoom/320px, both themes and contrast QA remain open.
      jsdom checks DOM and state but does not measure browser layout; no 1366×768 no-scroll
      verification is claimed, especially for the longest edit state with supported vertical radios.

### Approved UI-kit gaps — published issues #152 and #153

The initial human decision relayed by the coordinator on 2026-10-17 was to retain supported
vertical radios and per-input error links and record both issue drafts without styling kit internals.
Both drafts were subsequently published at the human's request on 2026-10-17:
[GenericRadioGroup inline orientation (#152)](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/152)
and [GenericInput external aria-describedby (#153)](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/153).
The latter is related to, but distinct from, #147. The composition points are now tagged
`TODO(ui-kit#152)` and `TODO(ui-kit#153)` in code. These comments document missing enhancements;
they do not exempt any native-control or token violation. The original draft text is retained below.

**Draft 1: GenericRadioGroup inline orientation**

- Component/change: add a public `orientation: 'vertical' | 'horizontal'` input, default vertical.
- Use case: offer publication restart question and its two options must occupy a compact desktop
  band in the approved boards 5/5b while wrapping naturally below the editor breakpoint.
- Proposed API: `<generic-radio-group orientation="horizontal" ... />`; public token-driven gap
  and wrapping should preserve the existing kit typography and target dimensions.
- States: default, selected, hover, visible focus, disabled, error and long translated labels.
- Accessibility: retain the fieldset/legend, visible labels, native shared-name radio behavior,
  keyboard navigation and focus indicators; reflow without horizontal scrolling at 320px/200% zoom.
- Why existing components do not cover it: 0.9.0 exposes only name/options/label/error/value;
  its internal `.tpi-radio-group` uses `flex-direction: column` with no orientation input or
  custom property. Host-only CSS cannot reorder those internal options. F2 retains one vertical
  `GenericRadioGroup` without overriding internals or creating substitute controls.

**Draft 2: GenericInput external description IDs**

- Component/change: add public `ariaDescribedBy: string` (or equivalent external-description input).
- Use case: three duration fields should reference the same visible range/help/rejection line.
- Proposed API: `[ariaDescribedBy]="durationHelpId"`; merge and deduplicate external IDs with
  internal hint/error IDs, preserving internal error-first ordering and removing absent IDs.
- States: help-only, rejection, validation/server error, disabled, saving and recovery after input.
- Accessibility: forward IDs to the native input; retain visible labels and `aria-invalid`, keep
  one persistent polite shared live region, and avoid duplicate announcements on ordinary typing.
- Why existing components do not cover it: 0.9.0 computes `describedBy` from its own hint/error
  IDs and has no external input. Setting ARIA on the host does not describe the native control.
  F2 keeps existing input error IDs and error state, removes individual hints, and announces the
  shared visible help/rejection line politely; external shared-line linkage remains a kit gap.

### Impeccable audit

Implementation integrity: pass at source level; detector and UI review found no drift. The
incumbent wizard and approved composition remain recognizable, use verified kit controls/tokens,
and preserve the fieldset/legend and keyboard DOM order (price, stock, days/hours/minutes, restart,
switch, actions). No added animation, modal, clipping or focus override. The cohort clock stays
outside live regions; rejection help retains its persistent polite announcement behavior.

Provisional audit scores: accessibility 3, performance 4, theming 3, responsiveness 3,
implementation integrity 4 = **17/20**. No source-level P0/P1 defect was observed. Two approved
P2 kit gaps are drafted above; actual viewport fit and assistive-technology results remain
unverified. Nielsen severities H1–H10: **0, 0, 0, 0, 0, 1, 0, 1, 0, 0**. H6 reflects missing
shared description linkage; H8 reflects the kit's vertical restart layout. Both are documented
exceptions rather than claims that the requested inline composition shipped.

### F2 file inventory

Counts are incremental to the start of F2, preserving all pre-existing F1/rev2 changes.

| File                                                    | + / −   | Change                                                                                             |
| ------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------- |
| `ui/offer-form/offer-form.component.ts`                 | 94 / 91 | Moves context into pricing, composes one priority callout slot and puts restart facts in labels.   |
| `ui/offer-form/offer-form.component.css`                | 89 / 4  | Uses compact token spacing and responsive rows while preserving the editor columns and breakpoint. |
| `ui/offer-form/offer-publication-duration.spec.ts`      | 64 / 2  | Adds four structural regressions and retains submission checks under the new callout priority.     |
| `ui/offer-form/offer-price.spec.ts`                     | 2 / 2   | Updates two expectations for the shorter price hint.                                               |
| `src/assets/i18n/es.json`                               | 6 / 2   | Adds shared help and compact option labels, and shortens cohort and price text in Spanish.         |
| `src/assets/i18n/en.json`                               | 6 / 2   | Supplies matching English copy and keys.                                                           |
| `odd/tasks/us-9323-t9331-offer-publication-duration.md` | 120 / 0 | Records F2 evidence, the audit, limits and the two unpublished UI-kit issue drafts.                |

No stage, commit, push, branch change, dependency/configuration edit or external message was made.

## F2 rev2 - declutter the pricing step

Human-directed revision of 2026-10-17, Mercado Task #9331. The protected-stock information
moves below the preview in the right-hand aside and remains independent of pricing callouts.
The remaining pricing priority is expired > cohort under one minute > submit review > duration
changed > paused balance. Zero duration has no preview; positive active/inactive previews retain
their existing copy. The persistent polite duration notice contains rejection feedback only,
with unchanged F1 rev2 rejection copy. Maximum-price feedback keeps its live-region semantics
and valid-price behavior and uses the kit error token through a dedicated presentation class.

Removed unused keys from both dictionaries (all under marketplace.offerForm.duration):
sharedHelp, daysHint, hoursHint, minutesHint, untilCohort, keep, restart, balance.
Reference checks include dynamic duration translations; payload, validation and restart rules
are outside this revision and remain covered by the existing suite.

### Test-first evidence and checks

Observed RED before production edits: **181 tests, 5 failed / 176 passed**, exit 1, across
three form spec files. Failures covered the protected-stock position, its removal from the
pricing priority chain, the default-empty notice, zero-duration preview and the price feedback
error class. The complete RED run includes all acceptance assertions.

- [x] Impeccable detector on changed form TS/CSS and preview TS: exit 0, empty findings array.
- [x] UI review for the form: exit 0; no findings, inactive rules, debt or regressions.
- [x] npm run ui:review:pr -- --json: exit 0; no findings, inactive rules or regressions.
- [x] Installed institutional package: @2026-p4-fe/ui 0.9.0; no API or dependency changes.
- [x] git diff --check: exit 0, only configured LF-to-CRLF informational warnings.

The source audit retains the prior provisional scores: accessibility 3, performance 4,
theming 3, responsiveness 3 and implementation integrity 4 (**17/20**). No new source-level
P0/P1 finding; the two prior P2 kit limitations remain documented above. Nielsen H1-H10
severities remain **0, 0, 0, 0, 0, 1, 0, 1, 0, 0**. This change removes redundant copy and
separates stock context without introducing controls or changing keyboard DOM order. Runtime
layout, keyboard/NVDA, both themes, measured contrast and 200% zoom/320px QA remain open;
jsdom and static checks do not establish those results. No product decision is needed.

### Incremental file inventory

Counts below are relative to the start of F2 rev2, preserving pre-existing F1/F2 edits.

| File                                                  | + / -   | Change                                                                                                          |
| ----------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| ui/offer-form/offer-form.component.ts                 | 30 / 28 | Projects protected stock below the preview, removes default duration text and marks price feedback as an error. |
| ui/offer-form/offer-form.component.css                | 9 / 0   | Adds token-based spacing for protected stock and the kit urgent color for price feedback.                       |
| ui/offer-form/offer-publication-duration.spec.ts      | 34 / 9  | Covers stock location and priority, an empty persistent notice and zero-duration preview suppression.           |
| ui/offer-form/offer-price.spec.ts                     | 4 / 0   | Verifies the maximum-price error class and polite status semantics while retaining valid submission.            |
| ui/offer-preview/offer-preview.component.ts           | 1 / 0   | Adds content projection at the end of the existing aside.                                                       |
| src/assets/i18n/es.json                               | 0 / 8   | Removes eight unused Spanish duration keys.                                                                     |
| src/assets/i18n/en.json                               | 0 / 8   | Removes the matching unused English keys.                                                                       |
| odd/tasks/us-9323-t9331-offer-publication-duration.md | 64 / 0  | Records this revision, evidence, removed keys and source-audit limits.                                          |

Paths starting ui/ are relative to src/app/features/marketplace/. No stage, commit, push,
branch, dependency/configuration/UI-kit change or external-channel message was made.

- [x] GREEN: npm run test -- --include="src/app/features/marketplace/ui/offer-form/*.spec.ts":
      exit 0, **181 tests passed across 3 files**, including all five previously failing checks.
      Positive active/inactive previews, rejection/recovery, payloads and restart tests still pass.
- [x] npm run check:fast: exit 0; ESLint, Stylelint, Prettier, UI-kit and token checks passed.
- [x] npm run verify: **exit 0**; **767 Angular test files passed, 10,042 tests passed,
      1 expected failure and 3 TODOs (10,046 total)**; all **85 UI-review harness tests passed**.
      ESLint had zero errors and the existing 42 warnings; Stylelint, Prettier, overlay-focus,
      tokens, UI-kit and commit checks passed. The known Stylelint iteration and jsdom canvas
      diagnostics were non-failing. No ng build, bypass or configuration/dependency change was used.

## F2 rev3 - screenshot-directed layout refinements

Human-directed revision of 2026-10-17, Mercado Task #9331. The cohort deadline and
remaining time move out of the duration legend into a stacked context beside the three
inputs, followed by the existing positive-duration preview. The context aligns to the
input row and stacks below it at the existing 61.25rem breakpoint. Existing polite notices,
validation, rejection, payload, restart and announcement behavior are unchanged.

The initial two-row grid passed its structural tests but would move the left form card down.
After this tradeoff was raised through Orca ask, the human explicitly approved content-relative
header anchoring on 2026-10-17: position:absolute and bottom:calc(100% + var(--space-3))
relative to the preview aside, with normal flow below 61.25rem. The form and preview content
share grid row one, preserving the left form card's original position. The heading remains a
sibling before the preview content inside the existing labelled aside. No negative pixel
offsets, shared-page edits or kit-internal overrides are used. Browser QA must check the
residual risk: the header may overlap preceding content if the available space above the
cards is shorter than the heading. No bounding boxes, subtitle alignment or no-scroll
viewport fit were measured; structural jsdom assertions cannot establish those results.

Descriptions longer than **180 trimmed characters** are clamped to three lines by default.
This is the explicitly allowed character-threshold fallback, not measured text overflow;
shorter text stays fully visible, including unusually wide characters or narrow viewports.
The installed 0.9.0 GenericDisclosure uses native details and hides its closed content;
it cannot retain the requested three-line excerpt. The permitted GenericButtonStyle on
a native button supplies the kit appearance and focus treatment while native aria-expanded
and aria-controls expose expansion and its unique description target. The translated
labels are Mostrar más/Mostrar menos and Show more/Show less. Expansion resets when the description changes. Long words wrap anywhere.
No animation, focus movement, live region, kit-internal override or custom primitive was added.

CodeGraph and a reference search found OfferPreviewComponent used only by OfferFormComponent;
the student shop uses its own catalog presentation and is unaffected. Required local design,
accessibility, Nielsen, disclosure and institutional UI-kit guidance were consulted; SkillHub
confirmed frontend-ui-kit-compliance version 4 and installed public APIs were checked.

### Test-first evidence and verification

- RED before production edits: **190 tests, 3 failed / 187 passed** across four files.
  Failures observed cohort context still inside the legend, missing heading/content grid
  structure and a long description without collapsed state or an expansion toggle.
  The short-description no-toggle case already passed, as expected.
- GREEN focused run: **190 tests passed across four files**, exit 0, using the form and
  preview spec globs. It covers expansion, collapse, labels, ARIA linkage, short text,
  cohort placement and the initial grid structure while retaining existing behavior assertions.
- After the human chose anchoring, the revised structural test was observed RED again:
  **39 tests, 1 failed / 38 passed**, exit 1; the form still occupied grid row two.
- Final anchoring GREEN: **190 tests passed across four files**, exit 0, using both
  component spec globs; the approved content-relative header assertions now pass.
- Final npm run check:fast: exit 0; ESLint, Stylelint, formatting, tokens and UI-kit pass.
- Full npm run verify: **exit 0**; **767 Angular test files passed, 10,045 tests passed,
  1 expected failure and 3 TODOs (10,049 total)**; all **85 UI-review harness tests passed**.
  ESLint had zero errors and the existing 42 warnings. Stylelint, formatting, overlay-focus,
  token, UI-kit and commit checks passed. Known Stylelint iteration, Node harness
  deprecation and jsdom canvas diagnostics were non-failing. No ng build or bypass was used.
  The final fast check also covered the anchoring revision while the complete suite ran.
- Impeccable detect over both components and styles: exit 0, empty findings.
- Form UI review: exit 0, no findings, inactive rules, debt or regressions.
- Preview UI review: exit 0, six existing suggestions/review findings, no regressions.
  UI-003 flags five unchanged pending-price spacing declarations; these predate rev3
  and were preserved to avoid changing the incumbent card. UI-035 counts two disabled
  primary purchase actions in mutually exclusive price branches; only one can render.
  ui-review: these existing findings do not concern the new kit-styled disclosure toggle.
- git diff --check: exit 0, only configured line-ending informational warnings.

Impeccable source audit: implementation integrity passes; no new P0/P1 finding observed.
Provisional accessibility/performance/theming/responsiveness/integrity scores remain
**3/4/3/3/4 = 17/20**. Nielsen H1-H10 severities remain **0,0,0,0,0,1,0,1,0,0**;
the earlier approved shared-input-description and vertical-radio kit limitations remain.
Browser QA for desktop/mobile alignment and viewport fit, keyboard/NVDA, both themes,
contrast and 200% zoom/320px remains open. jsdom verifies structure and state, not layout.
The layout decision is resolved as recorded above; no stage, commit, push, branch, dependency, configuration,
UI-kit or external-channel change was made.

### Incremental file inventory

Counts are relative to the start of F2 rev3; earlier F1/F2 changes are preserved.
Paths beginning ui/ are relative to src/app/features/marketplace/.

| File                                                  | + / -    | Change                                                                                    |
| ----------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------- |
| ui/offer-form/offer-form.component.ts                 | 6 / 4    | Moves cohort context beside the duration inputs and stacks the positive preview below it. |
| ui/offer-form/offer-form.component.css                | 29 / 12  | Keeps both cards on their original row and stacks context at the existing breakpoint.     |
| ui/offer-form/offer-publication-duration.spec.ts      | 24 / 2   | Verifies cohort placement and the heading/content grid structure.                         |
| ui/offer-preview/offer-preview.component.ts           | 113 / 75 | Separates the heading from content and adds the accessible translated description toggle. |
| ui/offer-preview/offer-preview.component.css          | 21 / 5   | Anchors the heading above the content and clamps long descriptions to three lines.        |
| ui/offer-preview/offer-preview.component.spec.ts      | 31 / 0   | Covers collapsed state, expansion, collapse, ARIA linkage and short descriptions.         |
| src/assets/i18n/es.json                               | 2 / 0    | Adds the Spanish expansion and collapse labels.                                           |
| src/assets/i18n/en.json                               | 2 / 0    | Adds matching English labels.                                                             |
| odd/tasks/us-9323-t9331-offer-publication-duration.md | 89 / 0   | Records this revision, test evidence, audit findings and verification limits.             |

## F2 rev4 - separate locked mechanics from summary facts

Restores the intended `var(--space-4)` top margin on the edit-mode mechanics summary.
The summary now owns its explicit top margin after the margin reset, rather than sharing
the callout selector. Pricing callout spacing and all other layout and behavior stay unchanged.

Test-first RED: the new rendered mechanics-step assertion received `0px` instead of
`var(--space-4)`; **1 failed / 106 passed**, exit 1. A shorthand-margin attempt returned
`0` in jsdom, so the final CSS uses the equivalent explicit `margin-top` declaration.
The test also verifies that the summary immediately follows the locked-mechanic callout.
Source audit: token-only spacing, no new accessibility or Nielsen finding; semantics,
focus order, themes and responsive rules are unchanged. Browser visual QA remains open.

- GREEN: `npm run test -- --include="src/app/features/marketplace/ui/offer-form/*.spec.ts"`:
  exit 0, **183 tests passed across three files**.
- `npm run check:fast`: exit 0; ESLint, Stylelint, Prettier, UI-kit and tokens passed.
- Impeccable CSS detector: exit 0, no findings; `git diff --check`: exit 0.
- `npm run verify`: exit 0; **767 Angular test files passed, 10,046 tests passed,
  1 expected failure and 3 TODOs (10,050 total)**; all **85 UI-review harness tests passed**.
  All static gates passed; ESLint retained the existing 42 warnings and no errors.
  Known Stylelint iteration and jsdom canvas diagnostics were non-failing.

Incremental edits: form CSS **+2/-2** restores summary spacing; form spec **+12/-0**
adds the rendered spacing regression; this ODD note records the evidence and limits.
No staging, commit, push, branch, dependency, configuration or UI-kit changes were made.

## F2 rev5 - link the published UI-kit issues

On 2026-10-17, tagged the existing radio-orientation and external-description workarounds with
`ui-kit#152` and `ui-kit#153`, respectively, and updated the publication record above while retaining
both issue drafts. Only comments and documentation changed; behavior and the key-hint TODO are unchanged.
`npm run verify` is not required for this comment-only revision; the requested checks are
`npm run check:fast` and the focused offer-form specs.
