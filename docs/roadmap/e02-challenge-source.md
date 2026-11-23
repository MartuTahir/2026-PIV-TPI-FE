# E-02: challenge source in the Roadmap node editor

Traceability: E-02 and E-13 of the Roadmap handoff. No Taiga identifier was supplied.

## Shared challenge wizard (create, edit, and read-only detail)

Creation, node editing, and read-only challenge detail (`/challenges/:challengeId/view`) all share
the exact same five-step wizard (`ChallengeNodeCreatePageComponent`): **Desafío**, **Reglas**,
**Curso**, **Contenido**, and **Revisión**, with the same stepper, cards, disclosures, quiz wizard
layout, review layout, and footer structure.

- **Editing (`/courses/:cohortId/general[/sections/:sectionId]/challenge/:nodeId/edit`)** prefills
  all five steps, locks the linked challenge's type and practical composition, distinguishes
  node-only rule overrides from general challenge rules inside `ChallengeRulesStepComponent`
  without reverting to a legacy two-column layout, and saves on **Revisión** instead of creating or
  publishing.
- **Read-only detail (`/challenges/:challengeId/view`)** mounts `ChallengeNodeCreatePageComponent`
  in `readOnly` mode (distinct from professor authoring permissions). Every step and disclosure is
  directly navigable while all write controls and mutation handlers are disabled. When opened from
  a course node, it resolves the node context; when opened without course/node context, it states
  that explicitly on **Curso** and **Revisión** without fabricating a node, while preserving
  archived-state handling, load retry, breadcrumbs, and safe return navigation.

## Original course-content flow (historical reference)

The initial creation flow below is retained for its persistence and hand-back contracts. Its
older visual descriptions are superseded by the shared five-step wizard above: editing and
read-only detail never skip steps, the current creation rules use disclosures, and course dates
are entered directly rather than enabled by a separate window switch. Node rule overrides are
also available in the wizard's node scope, not only in the original node drawer.

«Añadir a la sección → Desafío» no longer opens the node drawer. It opens
`/courses/:cohortId/general[/sections/:sectionId]/challenge/new?nodeUnitId=…&returnUrl=…`
(`roadmap/pages/challenge-node-create-page`), a full page with five steps:

The page has no back link (`<app-page backHidden>`): «Cancelar» leads out to where the teacher came from and the breadcrumb is the way up, so the step keeps that height. Its title is the name of the challenge once the teacher writes it (or picks one from the pool), «Nuevo desafío» before that. The steps sit beside the title (only the current one says its name below 90rem), and «Atrás» / «Cancelar» / «Siguiente» stay in the bar fixed under the step, as on every screen.

1. **Desafío**: create a new one (definition card of the challenge editor, without its
   practical fields) or use an existing one from the Motor pool; plus the node icon. The
   challenge title is the node name, validated with the stricter rule (2 to 80
   characters).
2. **Reglas**: the rules card of the challenge editor and, when items are allowed, the
   item picker. Skipped for an existing challenge: its rules are already set.
3. **Curso**: availability window, lives, mandatory, student visibility and
   the prerequisites (none means the node is available from the start, never chained to the
   previous node of the unit). The window is
   a switch: off (the default) sends no dates, so the node is open from its creation;
   the dates stay on screen, dimmed, while it is off.
4. **Contenido**: «Armar ahora» or «Más tarde». A theoretical challenge writes its quiz
   right there, with the quiz composer of the challenges feature embedded
   (`ComposeQuizPageComponent` with `embedded`: no heading, steps or review of its own,
   the course from `courseCohortId`, and `save(id)` reporting `saved` instead of
   leaving). It stays on the page from the first step, hidden outside this one, so its
   questions survive going back and forth. While the quiz is written now, the step gives the questions the room: «Armar ahora» / «Más tarde» sits in the head of the questions (the `quizHeadStart` slot of the composer) and keeps «Más tarde» switched off for a newly authored challenge, which is always published and requires content; the draw switch sits in the score bar with the other quiz modes; and why the step cannot go on (a quiz that does not add up, or no quiz for a newly authored challenge) is a passing toast, not a fixed warning. A quiz started must add up to go on; an
   empty one counts as not configured. A practical challenge written now asks here its
   modality (with what it asks of the student) and its technologies, one row each: the
   pick, what it runs as (JavaScript shows its backend or frontend choice there, always
   on screen and enabled once it is picked) and what it is for; SQL, a query challenge,
   sits apart. A technology the catalog does not offer yet is left out; its meaning is
   in the field help. «Generar el desafío» saves the challenge as a draft, prepares its
   workspace and opens its editor with `returnTo=content`: the editor names the way
   back «Volver a «Contenido»» and returns to this page with `resume=content`. The page
   keeps itself in the browser session meanwhile and reopens «Contenido» as it was left,
   reading whether the repository is ready (generated, still being created, or failed).
   When the editor comes back from saving the content (its hand-back state carries
   `contentSaved`, which the way back without saving leaves out), the page does not stop
   on «Contenido»: once the map, the course's AI and the repository are read, it goes on
   to «Revisión» and saves there, landing on the unit as «Guardar» does. A repository not
   ready, or a step that lacks a value, leaves it open for the teacher.
   From then on the definition and rules are the Motor's: those steps stay, out of
   reach. A practical challenge written now has to be generated to go on; «Más tarde»
   cannot defer the content of a newly authored challenge, even when hidden in the course.
   Skipped for an existing challenge.
5. **Revisión**: a summary per step with a way back to each, the content configured
   (with a check: its questions and points, or generated in the practical editor) or
   not, the modality and technologies of a practical challenge, and one action.

Every value is asked once and has one owner. The Motor keeps the challenge's rules
(attempts, time, items, AI, XP, coins, passing grade); the node inherits them, so
the page sends `allowedRetries`, `timeLimitMinutes` and `allowedItemEffects` absent
(no override). The per-course override stays in the node drawer when editing. The
roadmap keeps dates, lives, mandatory, icon, prerequisites and visibility.

Saving creates, in order and each only once (a retry continues from what failed):
the challenge as a draft, its practical workspace when practical, its course node
already linked, and then the quiz written in the content step. Once the content
is ready, the challenge is published regardless of the course visibility choice.
Publication still runs the existing validation and freeze checks; failures keep
the progress for retry without creating another challenge or node. A hidden
challenge requires complete content too.

The node keeps the teacher's visibility choice in `available`. Publication enables
the node only when visibility was requested. Every new challenge returns through
`nodeHandBackState` with `nodeId` and `publishVisible`; a false value stays false
on the course hand-back. Showing or hiding a completed challenge later changes
only the course node's availability, without changing the challenge's publication
status. Explicit recovery proposal draft actions keep their separate draft flow.
An existing challenge goes straight back to the course.

**Pending in the roadmap: the amount of lives per node.** The page offers «No consume vida»,
«Consume vida» or «Recupera vida». The roadmap keeps `livesPolicy` (`STANDARD`, `RECOVERY`,
`LLM`): «Consume» saves `STANDARD`, «Recupera» saves `RECOVERY` and «No consume» saves `LLM`, the
historic name of the profile that takes no life. How many lives a node takes or gives back has no
field in the roadmap, and the bank caps lives at 3 (PAR-12), so the page does not offer the amount
until both exist (`LivesMode` in the page says the same).

The node drawer neither creates nor edits challenges (no «Crear desafío nuevo» and no
«Editar original»; the `createChallenge` and `editChallenge` outputs are gone): it only picks
an existing one, and «Ver detalle» opens the read-only `/challenges/:id/view`. Creating and
editing happen in the course node wizard, which shares `createChallengeDraftForm` (values,
validation, request) and `challengeAuthoringDestination` (which content editor, with what
context) with the content editors.

The Identity panel and the node assistant distinguish existing challenges from new
ones. Both use the institutional GenericSegmented control. Selecting a mode never
navigates, creates a challenge or saves a node. Only the explicit authoring action
opens the course node wizard (`/courses/:cohortId/general[/sections/:sectionId]/challenge/(new|:nodeId/edit)`), which creates and edits the challenge and opens the content editors (`/challenges/practical/edit|setup/:id`, `/challenges/theoretical/authoring/:id`) from there; the old `/challenges/new` route only redirects to the course. Roadmap does not
implement a second challenge editor or change Challenges/Motor contracts.

## Behavior

- Existing mode selects from the Motor pool and retains its current loading,
  empty and error/retry states. Switching modes keeps the selected challenge.
- New mode has one authoring action, gated by `authorChallenges`. The old duplicate
  action above the source selector is removed. A role without permission gets an
  explanation and can still choose an existing challenge.
- Saving is disabled in new mode so a previously selected, now hidden challenge
  cannot accidentally be saved. Switch back to existing to keep that selection.
- For a theoretical or practical challenge node, the node name starts with the challenge
  title (E-13) but can be edited freely by the teacher; subsequent edits are preserved as long
  as the selected challenge does not change. In new mode, a non-empty trimmed node name is passed as the
  authoring title (at most 100 characters), shown prefilled and editable, unless it matches an existing
  challenge. On return, the node takes the created challenge's final title from Motor as a prefill,
  including any change made during authoring. With an empty name, the title starts free and the node also
  takes the created challenge title. In existing mode, selecting a catalog challenge copies its trimmed
  title into the node name (at most 80 characters); changing selection updates it. Opening a saved challenge
  node preserves its saved name. Saving the node never renames the catalog challenge. Non-challenge node names stay editable.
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

Only Roadmap and Challenges frontend source, its documentation, the Courses section card
(auto-expanding the unit of an owned roadmap when returning with a node draft, via
`waitingSectionIds` in `node-draft.storage`), and es, en and pt keys change. No core/shared,
UI kit, backend or cerebro files are modified. New draft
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

## PR #1460 review integration

Integrated origin/develop 6f918b928 after review. The current drawer and its compact
reading resource source picker, upload flow and inline HTML/Markdown editor are
preserved. Challenge source selection is confined to challenge nodes. Initialization
still runs after inputs bind, including the current rich-editor entry input, and
the resource notice timer retains its destruction cleanup. Save is blocked during
both resource upload and challenge-authoring navigation.

Added regressions for the two mutually exclusive source selectors, independent rich
content drafts and both busy guards. Previous tests and browser evidence predate
this integration: all four focal suites and the browser return flow must be rerun.
The old local-verify result does not certify the next commit. Screenshots, keyboard
review and an actual screen-reader run remain pending. No accessibility approval
or browser retest is implied by static checks.

Human focused validation after review integration: the six-file run had 256 passing
tests and one failure in the new coexistence test fixture, which omitted the
canAddResource input required by the current editor. After setting that input,
the editor file rerun passed all 76 tests. Thus the focal cases are covered across
those runs on the integrated base. TypeScript/templates and changed-file lint,
format and UI kit checks passed. UI rules on lines changed against the fetched
base found no new findings or harness regressions. Full verify/local-verify on the
next commit, screenshots and actual keyboard/screen-reader review remain pending.
