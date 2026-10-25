# E-02: challenge source in the Roadmap node editor

Traceability: E-02 and E-13 of the Roadmap handoff. No Taiga identifier was supplied.

The Identity panel and the node assistant distinguish existing challenges from new
ones. Both use the institutional GenericSegmented control. Selecting a mode never
navigates, creates a challenge or saves a node. Only the explicit authoring action
opens the existing Challenges authoring route (`/challenges/new`). Roadmap does not
implement a second challenge editor or change Challenges/Motor contracts.

## Behavior

- Existing mode selects from the Motor pool and retains its current loading,
  empty and error/retry states. Switching modes keeps the selected challenge.
- New mode has one authoring action, gated by `authorChallenges`. The old duplicate
  action above the source selector is removed. A role without permission gets an
  explanation and can still choose an existing challenge.
- Saving is disabled in new mode so a previously selected, now hidden challenge
  cannot accidentally be saved. Switch back to existing to keep that selection.
- The node title is never passed to challenge creation. A challenge has its own
  title; returning does not rename the node (E-13).
- A pending navigation disables repeated authoring and saving. A cancelled or
  rejected navigation leaves the mounted form intact and reports how to recover.
- Storage refusal prevents navigation instead of losing the node draft.
- The existing editor roundtrip now retains availability windows, limits, item
  effects, prerequisites and, for an existing node, its identity. Returning to an
  existing node edits that node rather than silently creating another one.
- The assistant roundtrip retains raw fields, including incomplete values, unit,
  insertion position. Node prerequisite steps removed by the develop revert are not restored. It resumes at Detail. Its host
  unit anchors the return even when the teacher selected another destination unit.
- A returned draft challenge is linked with `available=false`; creating a challenge
  never creates the node automatically. Publish the challenge and review node
  availability before exposing it to students.
- If the returned challenge cannot be read, the node draft stays available and the
  existing feedback explains the failure. The teacher can retry the catalog or
  choose another existing challenge.

Only Roadmap source, its documentation and its es/en keys change. No Courses,
Challenges, core/shared, UI kit, backend or cerebro files are modified. New draft
fields are local browser session state, not HTTP/Kafka payload aliases.

## Validation

Tests cover mode switching, permission and busy guards, form retention on failed
navigation, storage refusal, existing-node identity, draft validation, assistant
restoration and the independently named returned challenge. The human runs the
Angular tests; a passing result must be recorded before claiming runtime validation.

Static checks: Angular templates/TypeScript, changed-file lint and formatting,
UI kit/token checks and the UI review audit. No local production build is run.

Manual review still required in a browser: keyboard navigation of both source
controls, focus after navigating back, error announcements, 320px layout and zoom.
No visual or full verify approval is implied by static checks.

Adapted to develop d9575654a after revert #1285: retains retriesFromMotor and the current wizard steps; does not restore Motor defaults, help hints or node prerequisite steps. Previous test results predate this adaptation.

Current static validation passed: ngc (application templates), focused spec TypeScript, changed-file ESLint and Prettier, tokens, UI kit and overlay focus coverage. UI review with kit 0.12.0 found no new findings. Angular execution on this base is pending.

## Return lifecycle correction

Challenge drafts now survive section component remounts until the teacher saves or
explicitly cancels the node. The hand-back stores the selected challenge and its
independent title alongside the original node fields before consuming navigation
state. Restoring never overwrites an already open editor on a store refresh.
Resource-upload drafts retain their existing take-once semantics.
The selected challenge is visible even when the published catalog is empty;
empty-state copy explains that unpublished drafts are excluded from the catalog.
Regression tests cover remount, cancellation cleanup and selection with an empty
published catalog. Their runtime result remains pending.

Human run: 103 passed, one obsolete pre-revert nested-zone creation test failed because the ancestors input no longer exists. Removed that accidentally retained test; the existing regression still asserts that a subsection does not create its own Roadmap unit. Focused rerun pending.

Human validation after the lifecycle correction: section-nodes 91 passed; editor/assistant four files 137 passed. The earlier two-file run had 103 passing tests and the obsolete nested-zone test, now removed. Browser roundtrip confirmation and full verify remain pending.

## General information initialization

The browser retest still showed empty general fields while the selected challenge
was visible. Replaced constructor queueMicrotask initialization with ngOnInit,
which reads initial inputs only after Angular binds them. A regression delays the
portal inputs beyond the construction microtask and checks both model values and
the rendered title input. This latest change still needs its runtime rerun and a
browser roundtrip; the previous passing suites do not certify this correction.

Latest editor rerun after ngOnInit correction: one file, 66 tests passed. Focused template compilation and ESLint passed. Browser confirmation remains pending.

## Develop integration for the PR

The human confirmed that the node general fields persist and the challenge is
selected on return. Full verify passed on the previous base (152 warnings, zero
errors). Before publishing, origin/develop advanced to 9dea3a0a0 and was integrated;
its new content-upload flow is preserved. The wizard import conflict was resolved
without restoring reverted features. Focused tests must be rerun on this combined
base; prior runtime evidence applies to the previous base.
