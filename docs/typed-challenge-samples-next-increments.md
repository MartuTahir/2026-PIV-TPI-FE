# Spring Boot samples and creation selector: incremental delivery plan

Updated: 2026-11-04 by Codex. **Planning only. No application implementation started by this task.**

## 1. Source, scope and current authorization

This is the actionable continuation of [typed-challenge-samples-plan.md](typed-challenge-samples-plan.md), including its execution log and the requirements recorded on 2026-11-04. Keep that file as historical evidence; do not restart its already completed Java increments or overwrite their results.

The source now contains three different states:

| Area                            | Evidence in the source                                                             | Treatment in this plan                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Plain Java typed samples        | Implemented; fixture/page tests and teacher/student success reported               | Preserve and use as regression controls                                  |
| Java + Angular                  | `frontend/` preservation implemented; bug-fixing save and student opening reported | Preserve; no claim that Angular tests or all combinations were evaluated |
| Spring Boot starter and samples | Initial preview rejected; Java sample uses the wrong project shape                 | Workstream A                                                             |
| Creation selector               | Modality changes automatically and options depend on selection history             | Independent workstream B                                                 |

The Roadmap locked-node issue was reported resolved by configuration; it is not part of this work. Remaining runtime/accessibility checks from the first delivery remain unproven unless explicitly covered below.

Authorized now: analysis and Markdown planning only. Implementation, application tests, full verify, commits, push, PRs and deployment are not authorized by this request. No messages to other teams or changes to external template repositories/registry are authorized.

Read [checkpoint-handoff](../.claude/skills/checkpoint-handoff/SKILL.md) on every resume. User instructions outrank the real repository state, which outranks this document's claims. Increments below are all **Pending**; a proposed done-condition is not a test result.

## 2. Inspection checkpoint

| Repository        | Worktree                                                                 | Branch                                   | HEAD observed                              |
| ----------------- | ------------------------------------------------------------------------ | ---------------------------------------- | ------------------------------------------ |
| Frontend          | `C:/Users/gabi-/orca/workspaces/2026-PIV-TPI-FE/New-types-of-challenges` | `feature/typed-challenge-samples`        | `ff0b3f18b121ff9d9e73dc0f3a053360fefa8d20` |
| Practical backend | `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`     | `feature/bug-fixing-refactoring-rubrics` | `ba57121d05fcf32b5b401d99303df3c3518e67aa` |

Backend was clean. Frontend had four untracked documents: the source plan, `bug-fixing-refactoring-rubrics-plan.md`, `practical-challenge-types-guidance.md`, and `preview-unification-handoff.md`. Preserve all of them and the TEMP backend worktree. These snapshots are local inspection evidence, not proof of current remote develop or deployed versions.

Skills: TPI readiness and checkpoint-handoff were read. SkillHub synchronization reported all seven installed `.skill-hub` entries current on this date. The sample/Spring Boot search returned no directly applicable convention. Use surrounding verified contracts; do not invent a new institutional layout rule from this plan. Automated readiness, remote PR status and real runtime were not checked in this planning pass.

## 3. Findings that change the original plan

Backend paths below are relative to `src/main/java/ar/edu/utn/frc/tup/p4/`; frontend paths are relative to `src/app/features/challenges/practical-challenges/`.

1. `bugfix/domain/DraftSnapshot.misplacedTests()` accepts Java test paths only under root `src/test/java/` or private `tests/src/test/java/`. A visible test at `components/api/src/test/java/` is rejected. This supports the source document's reported failure; the full Spring Boot execution has not been reproduced here.
2. `refactoring/domain/RefactoringDraftSnapshot` requires a project descriptor through the language layout. The current preview runners choose profiles from language, not an inspected Spring Boot stack binding. Therefore fixing the one test-path check does not prove module builds, refactoring analysis or profile selection work.
3. `engine/toolchain/CompositeProjectLayout` documents root Java plus `frontend/`. It is not automatically a layout contract for the different `components/api/` composition shape. Do not treat every occurrence of "composition" as the same format.
4. `TemplateAuthoringV2PageComponent.sampleAvailable` checks Java language; `importSample` selects by challenge type; `applySample` keeps `frontend/` but does not adapt to Spring Boot module roots. The code already protects against draft changes during lazy import; provisioning/template refresh must also be included in the operation identity.
5. Selector mutations are concrete, not only a user hypothesis: `technology-selection.store.ts.toggle` can change `challengeType` and restore `previousSqlChallengeType`; `challenge-content-page.component.ts` has an effect that writes the store's type back into the form. Inspect the full flow before deciding which writes are defaults and which violate the user's explicit choice.

## 4. Delivery strategy and boundaries

Use two independently reviewable changes: **A — Spring Boot starter/sample lifecycle**, then **B — selector consistency**. A can use currently creatable combinations without waiting for B. B must not expand backend support just to make the list look consistent. Each implementation session needs its own branch/worktree decision after reconciling current PR status; this plan does not create branches or update previous PRs.

Reuse existing fixtures, snapshot ports, composition metadata, toolchain profiles, Generic controls and authoring orchestration. Do not introduce a general template marketplace, a second stack registry, a new rubric system, a global permissive path validator or a new Sandbox profile without first proving an existing capability cannot satisfy the requirement.

Scope A behavior changes to `BUG_FIXING` and `REFACTORING` with a supported Spring Boot stack. Preserve plain Java, Java + Angular and ordinary challenge behavior. Scope B necessarily covers selection behavior across listed technologies because its reported defects cross modality boundaries; it does not change their grading or runtime semantics.

## 5. Workstream A acceptance contract

### Empty initial Spring Boot starter

- Initial authoritative content is a minimal Spring Boot project that compiles. "Empty" means a bootable skeleton without a prepared exercise, not an empty directory or uncompilable TODO.
- Add only the minimal test/configuration inputs the real baseline API requires to execute. For example, a deterministic contract assertion against an unfinished behavior may fail and make the baseline INVALID; no missing-class or syntax error may substitute for a content-invalid result.
- Under healthy infrastructure the baseline execution terminates in READY or INVALID according to each existing domain rule, rather than an unsupported-path rejection, failed compilation or wrong-profile execution failure. Do not require an artificial INVALID if a valid empty skeleton naturally yields READY.
- An infrastructure outage may still produce FAILED/unavailable; this requirement does not hide real Git, token, worker or build-dependency failures.
- No temporary plain-Java files should masquerade as the definitive Spring Boot starter while provisioning. A loading state is acceptable until an authoritative stack-specific snapshot is available.

### Prepared Spring Boot examples

| Type        | Starter requirement                                                                                                    | Instructor-only proof                                                                             |
| ----------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Bug fixing  | Compiles; visible tests pass; private tests detect a deliberate bug; private passing cases protect against regressions | A real fix passes all required tests; a regression fails acceptance                               |
| Refactoring | Compiles; regression tests pass; real analyzer produces metrics; valid policy with achievable improvement              | A behavior-preserving refactoring meets the declared thresholds; a behavior-breaking one does not |

Run within the actual Spring Boot module/project shape and selected stack. A plain Java library copied to the root beside `components/api/` does not satisfy this requirement. Reuse the shipping/ticket business behavior if useful; adapt the build, entry point, test paths and metadata rather than copying unrelated application complexity.

Reference solutions are test-only evidence, never part of the files loaded into the teacher/student template. Existing `tests/reference` files require an explicit ownership decision: preserve only inputs required by the current runtime contract; remove obsolete reference content when replacing the exercise. Do not distribute a completed solution in a student-visible module or assume a collapsed directory is harmless.

### Canonical layout decision

Choose one stack-root mapping from the persisted, authorized composition/stack metadata after A0. Prefer the existing provisioned Spring Boot shape if the normal runtime already executes it. Frontend, initial provisioning, preview, save, baseline, static analysis and student submission must agree on it.

Build a small mapping table with repository root, backend module root, descriptor, source/visible/private test roots, grading/policy paths, working directory, selected execution profile and student projection. Reuse an existing stack/root abstraction if it already represents those facts.

Never fix misplaced tests with `path.contains("src/test/java")`, arbitrary recursive POM discovery or blanket acceptance of `components/**`. Only roots belonging to declared supported modules are allowed; traversal, duplicate normalized paths, undeclared components and production/private-test collisions remain rejected.

If adapting a tree into a runner workspace, preserve the original repository snapshot/digest for stale-save checks. The adapter's projection must not weaken hidden-test separation or permit a client to choose an arbitrary filesystem root/profile. Do not move only visible tests to root and assume the correct module will execute them.

### Loading and saving

The sample operation must wait for or use a definitive stack-bound template snapshot. Disable it during unresolved provisioning/template loading, and enforce the same guard inside the handler. Keep the existing confirmation for replacing content.

Capture challenge ID, type, stack/composition identity, template observation and draft revision when loading. If any changes before import completes, do not apply the old sample. After successful application, a late template read must reconcile with the draft rather than overwrite the teacher's sample/edits. Avoid a second provisioning state machine; use current store/readiness state.

Define an explicit replacement map before coding: replace the owned backend module and related private tests/manifests; preserve unrelated declared components/frontend files and root composition/build files required for the project to remain coherent. Remove obsolete files through existing deletion accounting. No duplicate root Java project; no automatic rubric or stack change.

Loading does not commit, submit, change official baseline state or certify READY. Save uses the existing exact-snapshot execution and commit workflow. A successful preview alone does not demonstrate saved baseline readiness.

## 6. Workstream B acceptance contract

- The modality remains the user's explicit selection when technologies, SQL or stack change. No silent fallback or restoration from an earlier SQL state.
- Keep the current selection visible when it becomes incompatible; show a translated reason and prevent submission until the user explicitly corrects modality or technologies.
- Defaults may be set only for a genuinely uninitialized form. Route/edit hydration is a separate deliberate initialization, not a license for subsequent automatic replacement.
- A selected SQL option has a directly usable uncheck action. Removing it must not require changing modality first; do not implicitly choose a different modality as an escape route.
- Derive technology/stack compatibility from current picks plus authoritative backend capabilities, not the order of clicks or a hardcoded Java/C#/TypeScript matrix.
- Preserve a stable list of modality identities where the API provides them; disable incompatible options with reasons where the current Generic component supports it. Always keep an already selected incompatible value renderable. Do not fabricate support absent from the catalogue.
- Cancel/ignore stale resolution responses. The result of an earlier selection must not replace the options or validation for a later one. Failed capability loading is unavailable, not permission to submit unchecked combinations.
- Existing backend validation remains authoritative even if a caller bypasses frontend controls.
- A failed request is explained once, by the screen or global toast according to the current `skipErrorToast` contract. Do not display raw backend `reason`, `detail` or `title`; map agreed codes/types to es/en/pt messages.

## 7. Increment execution cards

All cards start **Pending**. Each card records owner/date/worktree/branch/HEAD before editing, runs focused checks and closes its tested scope before the next begins. No concurrent agents are planned.

### A0. Reproduce and freeze the layout contract — Pending

- Goal: capture untouched Spring Boot bug-fixing and refactoring trees and trace their execution without changing runtime code.
- Read: provisioning template resolution/pins, composition planner/manifest, type availability, both preview/save/baseline/attempt runners, static analyzer and existing Sandbox stack contract. Locate the actual external template repository and immutable SHA rather than guessing it.
- Evidence: symptom/request/response with IDs and paths, no credentials or private bodies; table of canonical paths/profile/working directory; identify which stage rejects and whether refactoring is currently selectable/supported.
- Checks after implementation authorization: one characterization test for the observed root mismatch and plain-Java controls; read-only TPI readiness against current refs. Record unavailable tools/catalogues instead of claiming success.
- Done: a single justified layout decision, a list of all affected callers and an explicit ownership map (frontend, Practical, template repo, Sandbox if genuinely required).
- Safe cutoff: report only; no production mutation. Next: A1.

### A1. Stack-aware preview and baseline execution — Pending

- Depends on A0. Reuse existing composition and runner adapters for declared Spring Boot module roots, descriptors and profiles in both target types. Include saved baseline/student execution if they share the mismatch; do not stop at input acceptance.
- Tests: declared module accepted; undeclared/traversal roots rejected; visible tests really execute; hidden tests remain private; refactoring metrics use the right sources; profile/working directory and snapshot bindings match. Plain Java and Java + Angular retain current behavior.
- Done: an executable canonical Spring Boot tree reaches the intended runtime; no permissive validator bypass or fake READY. Pair validation/projection changes in one coherent increment if either alone would break production.
- Safe cutoff: a complete tested execution path. External contract changes, if required, become a concrete dependency before wiring them. Next: A2.

### A2. Empty initial templates and provisioning consistency — Pending

- Depends on A1. Supply minimal compiling starters for both types at the existing template/provisioning source. If external template content changes, prepare and validate it locally, then obtain authorization before remote modification; update only immutable pins through the existing process.
- Tests: fresh generated tree compiles/runs under the intended profile; domain response READY/INVALID, never malformed tests/descriptor; old/new template reads do not mix; repository retry/reload uses the same pinned content; private references stay outside student files.
- Done: both initial starters execute without manual edits in healthy infrastructure. Record exact tree/pin/profile and actual statuses; do not label a mocked execution as proof.
- Safe cutoff: independently usable initial templates. Next: A3.

### A3. Spring Boot bug-fixing example — Pending

- Depends on A1–A2. Add the dedicated Spring Boot fixture alongside the existing plain Java fixture, isolated from the toolbar until proven.
- Reuse the business defect if suitable; provide actual application/module build files, runnable visible/private tests and grading metadata. Never ship an instructor solution.
- Tests: exact exported fixture bytes compile; intended private failures plus passing regressions; real fix removes failures; broken regression remains rejected; limits, path safety and student projection hold.
- Done: valid bug-fixing baseline through real domain/runtime checks, with counts/logs recorded. Next: A4.

### A4. Spring Boot refactoring example — Pending

- Depends on A1–A2. Add a compiling starter with correct behavior, measurable improvement headroom and policy using the same source set/checks as actual evaluation.
- Tests: all regression cases executed and passing; real metrics; a test-only reference meets nonzero policy thresholds; unchanged/no-improvement and behavior-breaking submissions fail the appropriate condition. Check the actual selected rubric's analyzer compatibility without changing it automatically.
- Done: valid baseline plus achievable refactoring, with measured evidence. Next: A5.

### A5. Stack dispatch, replacement and loading races — Pending

- Depends on A2–A4. Update the existing button to select by authoritative type **and stack**, keeping ordinary/plain Java dispatch intact. Use the replacement map from A0, not an indiscriminate wipe or append.
- Files: existing `template-authoring-v2-page` container/specs and fixture builders; existing data-access models only if missing authoritative stack metadata.
- Tests: both target stacks, Angular preservation, deletion map, repeated load, cancel, locked state, provisioning -> ready transition, imports finishing after stack/type/challenge/draft changes, late template response after sample application, import rejection. Assert no automatic save/commit and no reused preview evidence.
- Done: frontend replacement is safe and resulting trees still build. If new copy is necessary, use existing controls, translations and one error channel. Next: A6.

### A6. Spring Boot runtime acceptance and regression closure — Pending

- Depends on A1–A5. On a healthy authorized stack, create both target types, test untouched starters, load prepared examples, preview and save without manual edits, then start student attempts and evaluate real solutions.
- Confirm official baseline refs/status, deletion commits, private-test/reference separation and no fallback to the plain Java runner. Repeat sample replacement on an existing saved tree.
- Controls: current Java samples and Java + Angular; compare ordinary sample output/authoring behavior. Record inherited failures independently.
- Done: all A acceptance rows below have evidence; unsupported combinations remain explicitly unsupported rather than silently downgraded. External-runtime blockers remain documented instead of being marked complete.

### B0. Characterize selector state and capability authority — Pending

- Independent of A; schedule after its focused delivery by default. Read `technology-selection.store.ts`, `technology-selection.models.ts`, `technology-pick`, `ui/technology-selector`, `pages/challenge-content-page` and their specs, plus backend availability/resolution DTOs/services.
- Tests: reproduce SQL dead end, modality mutation after a technology tick, and history-dependent options using sequences from the source document. Trace form/store writes, defaults, effects, previous-SQL state and catalogue queries.
- Done: one user-owned modality state identified; exact source of each reproduction recorded. Do not claim backend language support from the screenshot alone. Next: B1.

### B1. Preserve explicit modality and make SQL reversible — Pending

- Depends on B0. Remove the automatic compatibility fallback/SQL restoration writes, preserving deliberate initial route/form hydration. Reuse current store; avoid introducing competing selected-type signals.
- Tests: toggle SQL on/off while retaining modality; changing Java/C#/JS/TS/Angular never rewrites it; incompatible choice blocks submit and has a direct corrective action; edit and route initialization still work. Test interactions through the real store and form, not only a pure helper.
- Done: no technology event changes explicit modality, no SQL escape detour. Update any affected hints at the same time so the behavior remains understandable. Next: B2.

### B2. History-independent availability and stale-response handling — Pending

- Depends on B1. Derive options/disabled reasons from current state and authoritative capabilities. Remove cached/history artifacts only after proving they cause the issue; do not hardcode an expanded modality matrix.
- Tests: permutations leading to the same final picks produce the same options, reasons and submit eligibility; Java removed restores the right current state; SQL and persistence/H2 remain distinct; out-of-order/failed requests cannot revive old combinations; no unavailable combo is submitted.
- Done: selector is deterministic for its current state, with accurate pending/unavailable behavior. Next: B3.

### B3. Selector copy, accessibility and runtime validation — Pending

- Depends on B1–B2. Reuse current Generic select/options/callouts, with translated reasons and retained selected values. Read design, standardization, accessibility and Impeccable before any UI edits; no new base components or toolkit upgrade unless demonstrably necessary.
- Tests: keyboard/mobile use, screen-reader labels/reasons, loading/error/empty catalogue, direct SQL uncheck, 200% zoom and a visible incompatible selection. One failure notice per request. Test actual submit payloads against backend capabilities and verify denied combinations cannot be forced via direct HTTP.
- Done: reported interaction sequences work without hidden selection changes; A's template/sample results remain intact. Next: C0.

### C0. Final verification and review checkpoint — Pending

- Depends on the workstream being delivered. Verify A and B independently; there is no need to delay a complete A fix for unrelated B work.
- Run focused regression suites for changed callers, snapshot/save/attempt paths, selection store/models/page, fixture execution and mocks. Run real-gateway allow/deny and tenant checks where execution/projection changes affect integration.
- Only with current authorization run full `mvn.cmd -B verify`, `npm.cmd run verify` and readiness before a PR. Frontend `verify` currently runs lint/commit checks **without tests**; execute relevant `ng test --no-watch --include=...` suites separately. Never run local `ng build`, bypass hooks or silently clean other work.
- Record new versus inherited failures, exact commands/results/logs, environment versions, tested commits and remaining runtime limitations. No automatic volume deletion, deploy, commit, push or PR.
- Done: a reviewable checkpoint per workstream with evidence, not just a completed checklist. If a required test fails, status is not Verified OK.

## 8. Required acceptance matrix

| Case                                                   | Expected evidence                                                                 |
| ------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Fresh Spring Boot BUG_FIXING skeleton                  | Correct module builds; preview reaches a domain READY/INVALID outcome             |
| Fresh Spring Boot REFACTORING skeleton                 | Correct sources analyzed/tested; no pre-run path/descriptor failure               |
| Spring Boot bug sample                                 | Baseline READY with intentional private failures; correct solution passes         |
| Spring Boot refactoring sample                         | Baseline READY with actual metrics/policy; genuine improvement can pass           |
| Undeclared module/test path                            | Rejected safely; no arbitrary path admission                                      |
| Sample applied before authoritative template read      | Blocked safely or coherently reconciled; no mixed project                         |
| Sample import races with a late read/edit/route change | Newer draft survives; no obsolete READY or save-operation reuse                   |
| Existing composed tree replaced                        | Owned exercise replaced, unrelated components kept, deletions committed correctly |
| Student view/submission                                | No private reference leakage; actual selected stack executes                      |
| Plain Java and Java + Angular controls                 | Existing successful sample/baseline behavior retained                             |
| SQL on -> off                                          | Direct uncheck works; explicit modality does not change                           |
| Same final tech set reached through different orders   | Same modality options, validation and submit eligibility                          |
| Incompatible modality/stack/technology                 | Selection remains visible, reason explained, submit blocked                       |
| Slow/failed catalogue resolution                       | No stale replacement or unvalidated submission                                    |
| Infrastructure outage                                  | Existing actionable unavailable/failed behavior, no fake valid content status     |

## 9. Per-increment checkpoint protocol

Before editing, append this execution entry here; keep long design decisions above and short actual evidence below:

```markdown
### <A/B/C increment> — In progress

- Agent/date:
- Worktree / branch / HEAD:
- Goal / exact done-condition:
- Files/components in play:
- Current authorization:
- Commands -> actual results/counts/log paths:
- Not checked / failures / blockers:
- Next single action:
```

Allowed statuses: `Pending`, `In progress`, `Implemented, unverified`, `Verified OK`, `Verified with errors`, `Blocked`. Update immediately after a focused check and before starting another increment. An interrupted increment stays unverified until the next agent reads its diff and checks it. A fixture is not proven by regex/text assertions alone; a local Maven result is not proof of deployed Sandbox behavior.

Keep incomplete code isolated; never connect half a layout projection or broken selector state to a live path for the sake of finishing a checkpoint. If an increment is too large, split at a callable verified boundary, documenting the dependency before proceeding. No parallel agents unless explicitly authorized.

On resume, inspect only involved worktrees, compare HEAD/status/untracked files with the record, preserve previous work and ask about unknown overlapping changes. Do not reset, reapply or repeat a possible destructive operation blindly. A handoff is not a backup; commit/push require current authorization and normal hooks. Write checkpoints continuously because a final cleanup turn before quota exhaustion is not guaranteed.

## 10. Current execution record and next action

- Agent/date: Codex, 2026-11-04.
- Completed: source-document analysis, targeted read-only caller/layout/selector inspection, SkillHub current-version check and this plan.
- Not completed: reproducing the Spring Boot runtime or selector in browser, application tests, automated readiness, remote template ownership/pins, current remote PR state. No feature code was changed.
- Next single action: **A0 — reconcile the branches, capture the authoritative Spring Boot tree and trace its preview/save execution**, only when implementation is authorized.

Resume prompt:

> Read `docs/typed-challenge-samples-next-increments.md`, the source `docs/typed-challenge-samples-plan.md`, `.claude/skills/checkpoint-handoff/SKILL.md` and repository instructions. Reconcile worktrees with actual HEAD/status and preserve previous work. Only if implementation is authorized, start A0. Keep Spring Boot layout/runtime fixes and selector fixes independently reviewable. Reuse current typed samples, save guards and capability APIs. No full verify, commit, push, PR, external-template changes or deployment without current authorization.

## 11. Execution record

### A0. Reproduce and freeze the layout contract — Verified OK (read-only, static analysis; runtime not re-run)

- Agent/date: Claude, 2026-11-04. Frontend worktree `New-types-of-challenges`, branch `feature/spring-boot-typed-challenge-starter` (from `origin/develop` 628719118 after PR #2261 merged, plus `e40ea2574` that typed three spec providers, the only actionable review observation).
- Backend inspected read-only through `git show origin/develop:` in the TEMP worktree (HEAD `ba57121d0` of `feature/bug-fixing-refactoring-rubrics`, 303 commits behind `origin/develop`, untouched; only `git fetch`).
- Findings (backend `origin/develop`, paths under `src/main/java/ar/edu/utn/frc/tup/p4/`):
  1. `bugfix/domain/DraftSnapshot.misplacedTests()` (line 104) still accepts Java tests only under `src/test/java/` or `tests/src/test/java/`. `BugFixPreviewService.validatedDraft` (line 185) rejects with `PRACTICAL_TEST_SOURCE_MISPLACED` for every DRAFT preview. Confirms the user's error for `components/api/src/test/java/`.
  2. `grep -i "composition\|components/"` over `bugfix/` and `refactoring/` returns nothing: neither module knows composed layouts. The fix is not an extra path in one validator; preview, baseline, save and attempt runners all assume a root Java project.
  3. The composed shape is defined elsewhere: `composition/` (`docs/app_doc/composition-v2.md`). A stacked component's `root` must be exactly `components/<id>` (`STACK_ROOT_MISMATCH`); `StackTemplateScaffold` copies the stack template there and stages `examples/` that are copied to the component root only when the authoring request sets `include_examples`. Hidden tests are specified under `tests/components/<component id>/`, and the doc states Sandbox acceptance of that layout is NOT verified.
  4. Template source: `app.fullstack.stacks.spring-boot.template-repository` = `Plataforma-Unificada-TPI/base-template-java-springboot` (JPA variant `...-springboot-h2`). Template pin/SHA not read in this pass.
- Canonical layout candidate (to confirm, not decided): repository root `.`; backend module `components/api/`; visible tests `components/api/src/test/java/`; private tests/manifest under `tests/` (the composition doc says `tests/components/<id>/`, the observed tree has `tests/src/test/java/` and `tests/grading.yml`).
- Ownership: the A1 runtime fix (validation, runner projection, refactoring sources) lives in the **practical backend repo** (`2026-P4-BE/tpi-practical-challenge`); A2 needs the template repo; A3-A5 frontend. The frontend alone cannot make the preview accept the Spring Boot tree.
- Not checked: runtime reproduction, template pin, Sandbox contract, whether `include_examples` is exposed in the frontend API.
- Next single action: user decision on A1 ownership (backend change in a new worktree from `origin/develop`, or a dependency owned by another team).

### A1. Stack-aware preview and baseline execution — In progress (mapping done, no code yet)

- Agent/date: Claude, 2026-11-04. User decision: Claude implements the backend change.
- Worktree / branch / HEAD: backend `C:/Users/gabi-/orca/workspaces/tpi-practical-challenge/spring-boot-typed-starter`, `feature/spring-boot-typed-challenge-layout`, from `origin/develop` `68304d9a1` (no upstream set, nothing pushed). The TEMP worktree `tpi-preview-snapshot-transaction` stays untouched.
- Authorization: implement and commit locally in the backend worktree; no push, PR or external-template change until the user asks (backend AGENTS.md also requires explicit push authorization).
- Mapping (backend, `src/main/java/ar/edu/utn/frc/tup/p4/`):
  - `bugfix/domain/DraftSnapshot.misplacedTests()` (l.104-109) and `problems()` (l.84-96: "test source outside src/test/java") only know root `src/test/java/` and `tests/src/test/java/`. This is the rejection the user saw.
  - `bugfix/domain/DraftPathClassifier.isTestInput` already treats `/src/test/` at any module depth as a test input, so classification is module-aware but validation is not (inconsistent, a small fix point).
  - `refactoring/domain/RefactoringDraftSnapshot.of` splits sources from tests by `tests/` prefix only; `RefactoringSourceSet` and `RefactoringAnalyzer` assume root sources.
  - `engine/toolchain/JavaProjectLayout` holds the root layout (`src/test/java/ar/edu/utn/frc/tup/p4/hidden`, `tests/src/test/java/...`); `workspace/application/WorkspaceService` and `ChallengeTemplateContent` already carry an editor-root prefix, so saved/attempt paths may already handle a component root.
  - `SandboxBugFixPreviewRunner` publishes a Git snapshot and hands it to Sandbox; whether Sandbox runs the module at `components/api/` (working directory, profile) cannot be known from the backend source. This needs a runtime proof (the earlier user runs never got past the validation).
- Smallest coherent first slice proposed: (1) accept tests under the root of a declared component (`components/<id>/src/test/java/`), derived from the persisted composition and never from `contains("src/test/java")`; (2) keep rejecting undeclared roots, traversal, duplicates; (3) unit tests for both; (4) runtime check against Sandbox with the Spring Boot tree. Step 4 decides whether a Sandbox/adapter change is needed.
- Not checked: Sandbox behavior, saved baseline/attempt handling of the component root, refactoring analyzer on `components/api/src/main`, the template pin.
- Next single action: read how a challenge's persisted composition is available inside `BugFixPreviewService`/`RefactoringPreviewService` (to know the declared roots) and write the first failing test for `components/api/src/test/java/`.

### A1 progress, slice 1 (2026-11-04) — Implemented, partially verified

- Backend worktree `spring-boot-typed-starter`, commit on `feature/spring-boot-typed-challenge-layout` (local only).
- Change: `DraftSnapshot.misplacedTests()` also accepts tests under `components/<id>/src/test/java/` when the draft's `.tpi/composition.json` declares that component with `stack_id` and root exactly `components/<id>`. Roots come from the parsed composition, never from `contains`.
- Tests: `DraftSnapshotTest` 11/11 (6 new: declared accepted; undeclared, other component, no stack/different root, unreadable document and path outside the test tree rejected). Command: `mvnw.cmd -q -B test -Dtest=DraftSnapshotTest -Djacoco.skip=true`.
- Not run: `mvn verify` (Checkstyle/PMD/JaCoCo gate), the rest of the bugfix/refactoring suites, any runtime. A bare `checkstyle:check` reports 27 violations in unrelated `publication` files, which is not the project gate.
- Open assumption: the Spring Boot draft contains `.tpi/composition.json`. If the real tree has none, this change does not unblock it and the declaration source must change.
- Not covered yet: `RefactoringDraftSnapshot`/`RefactoringSourceSet` for `components/api/src/main`, Sandbox working directory/profile, saved baseline and attempt paths.
- Next single action: reproduce on the mesh with a Spring Boot bug-fixing challenge and check whether the editor tree includes `.tpi/composition.json`; then run the bugfix test package.

### A1 progress, slice 2 (2026-11-04) — assumption confirmed, Sandbox gap found

- Confirmed by reading: `InitialCompositionService.withStackTemplate` always returns `.tpi/composition.json` as the first proposed file followed by the stack template under `components/<id>` (stack_id set, root exactly `components/<id>`); the frontend sends every draft file in the preview request (`rerunBugFixBaseline` maps all `draftFiles()`). So slice 1's declaration source exists in the real flow. Not yet seen in a running tree.
- Backend `bugfix` tests: 231/231 pass with slice 1 (`mvnw.cmd -B test -Dtest=ar.edu.utn.frc.tup.p4.bugfix.**.*Test -Djacoco.skip=true`). Refactoring suites and `mvn verify` not run.
- **Gap that slice 1 does not close:** `SandboxBugFixPreviewRunner.start` builds a `SandboxExecutionRequest` with only profile id (from the language), source repo/sha, tests repo/sha and testsPath. There is no working directory or module path. `BugFixPreviewSnapshotStore.publishDraft` commits the draft as-is (`components/api/...` on the source branch). A Sandbox `java` profile will look for the build at the repository root, where a Spring Boot tree has no `pom.xml` (it is at `components/api/pom.xml`). The student-session adapter (`ConfiguredChallengeEnvironmentAdapter`, workdir `/workspace/<component.root>`) is a different path (Desktop), not Sandbox grading.
- Options for the runner input:
  1. Backend projection before dispatch: publish the declared component's files with the `components/<id>/` prefix removed (visible tests land at root `src/test/java`, `.tpi/` and other components dropped), private tests keep the existing tests-branch overlay; keep the original draft digest for stale-save checks. Backend-only, no Sandbox change; must be done identically in preview, baseline, save and refactoring.
  2. Sandbox/profile change to accept a module path: cross-team contract, not authorized.
- Recommendation: option 1, after one runtime check that a root-projected Spring Boot tree really runs on the existing `java` profile.
- Next single action: user confirms option 1 before touching the runners.

### A1 progress, slice 3 (2026-11-04) — Implemented, partially verified

- User chose option 1 (backend projection). Backend commit on `feature/spring-boot-typed-challenge-layout` (local only).
- `DraftSnapshot.runnerProject()`: when the draft declares exactly one stack component, the runner project is that component's files with `components/<id>/` removed (`.tpi/`, frontend and root files excluded); otherwise unchanged. `BugFixPreviewSnapshotStore.publishDraft` uses it. Digest still covers the original tree (test).
- Tests: `DraftSnapshotTest`, `BugFixPreviewSnapshotStoreTest`, `DraftPathClassifierTest` 32/32 (`mvnw.cmd -B test -Dtest=DraftSnapshotTest,BugFixPreviewSnapshotStoreTest,DraftPathClassifierTest -Djacoco.skip=true`).
- Not covered: SAVED-mode preview and saved baseline (`BugFixPreviewSnapshotStore.publish` commits `run.getFiles()` as given, and the composition file is not among sources), refactoring draft/saved publish (`RefactoringDraftSnapshot`, `RefactoringSourceSet`), whether the private tests overlay resolves with the projected root, and any real Sandbox run. `mvn verify` not run.
- Next single action: runtime proof, or extend the projection to the saved baseline and refactoring; the runtime proof comes first because it can still invalidate the projection.

### A1 progress, slice 4 (2026-11-05) - proof with a real Spring Boot JPA/H2 tree

- Source: a repo cloned by the user from a freshly created Spring Boot + H2 challenge (`stack_id` `spring-boot-jpa-h2`), `main` + `origin/tests`. Not committed or modified; derived tree only in `%TEMP%/proof-springboot-projected` (scratch).
- Real layout: `main` has `.tpi/composition.json` (component `api`, root `components/api`, `stack_id`), `components/api/{pom.xml,src,examples,...}` and the visible test in `components/api/src/test/java/ar/edu/utn/visible/`. `origin/tests` has `tests/composition-evaluation.json`, `tests/grading.yml`, `tests/reference/.../StudentService.java` and `tests/src/test/java/ar/edu/utn/hidden/StudentPrefixHiddenTest.java`. The assumption of slice 1 is confirmed with real bytes.
- Backend `DraftSnapshot` on that tree (throwaway test, deleted): before this slice it reported `misplacedTests=[tests/reference/.../StudentService.java]` (a real second blocker slice 1 did not cover); `problems()` empty once `tests/grading.yml` is read from the right path; private classes `[ar.edu.utn.hidden.StudentPrefixHiddenTest]`.
- Projection executed on the real bytes, hidden test overlaid under `src/test/java`: `mvn -B test` compiles and runs 7 tests, 3 pass and 4 fail (visible 2/3 and hidden 2/4 fail), the intended behaviour of a starter that ignores the prefix. Maven resolved Spring Boot 4.0.9.
- Fix: `tests/reference/` is excluded from `misplacedTests()`. Tests 15/15 + store 2/2 (`DraftSnapshotTest,BugFixPreviewSnapshotStoreTest`).
- Not proven: real Sandbox (profile, overlay, testsPath), the Spring Boot **without** H2 variant (user says it exists), refactoring, SAVED preview and saved baseline, the front against a backend with these commits. `mvn verify` not run. The `examples/` folder is projected into the runner root (not compiled; harmless but untidy).

### A1 progress, slice 5 (2026-11-05) - spring-boot (no DB), bug-fixing and refactoring clones

- User clones (read-only, untouched): `afasf-ramiroreyna421291` (stack `spring-boot`), `vvvvvv-ramiroreyna421291` (bug fixing), `vvvvvvvv-ramiroreyna421291` (refactoring). The three trees are byte-identical on `main` and on `origin/tests` (`cmp` over every file): the refactoring challenge starts from the same bug-fixing starter and has no `tests/refactoring.yml` and no regression test.
- Variant without DB (real bytes, backend commit `b339aca22`): `misplacedTests=[]`, `problems=[]`, private class `ar.edu.utn.hidden.StudentPrefixHiddenTest`; projected tree compiles at the root and `mvn -B test` runs 7 tests, 3 pass and 4 fail (visible 2/3, hidden 2/4), same as the H2 variant. Pins: `spring-boot` template commit `e4ea75d9...`, `spring-boot-jpa-h2` `695f13db...` (backend `application.properties`).
- New gap found: the Spring stacks declare `grading-profile-id=java21-spring` (backend `application.properties`, `WebStackContractReader` maps `java/spring_boot` to `java21-spring`, and `grading.yml` of the template says `profile: java21-spring`), while `SandboxBugFixPreviewRunner` takes the profile from the language (`JavaToolchainModule` -> `java21-junit`). The preview would run a Spring tree on the plain JUnit profile. Not changed; needs a decision on where the stack profile is read in preview/baseline.
- Refactoring: not run. By the file list alone, `RefactoringDraftSnapshot.of` (DRAFT) requires `tests/grading.yml`, `tests/refactoring.yml` and a private regression test, so the untouched refactoring template would be rejected as incomplete before any path rule matters (A2 initial template, not A1). Source split there is by `tests/` prefix only and has no component projection yet.
- Throwaway test deleted again. `mvn verify` not run. Real Sandbox not run.

### A1 progress, slice 6 (2026-11-05) - stack grading profile in the draft preview

- Backend commit `bb79b7ef8` (pushed to `origin/feature/spring-boot-typed-challenge-layout` together with `b339aca22`). Pushes were authorized by the user in this session.
- `DraftSnapshot.declaredStackId()` (single declared stack component) and `SandboxBugFixPreviewRunner` take the Sandbox profile from `WebStackProperties.settingsOf(stackId).gradingProfileId()` for a DRAFT preview; not enabled or blank profile ends the preview as failed with an explicit message (no fallback to `java21-junit`); drafts without a stack keep the language profile. Constructor gained `WebStackProperties`.
- Tests: `SandboxBugFixPreviewRunnerTest` 10 (3 new: stack profile, no fallback x3, plain Java keeps `java21-junit`); package `bugfix` 239/239 (`mvnw.cmd -B test -Dtest=ar.edu.utn.frc.tup.p4.bugfix.**.*Test -Djacoco.skip=true`).
- Scope: bug-fixing DRAFT preview only. Not done: saved baseline runner and SAVED preview (`SandboxBugFixBaselineRunner`), refactoring runners (same language-based profile; also no projection), and the real Sandbox run. `mvn verify` not run.
- Next single action: apply the same projection + stack profile to the saved baseline runner (the save flow), then refactoring.

### A1 progress, slice 7 (2026-11-05) - saved baseline: design fork found, no code

- `SandboxBugFixBaselineRunner` sends repo+sha of the real template commit and the tests commit; the Sandbox clones them. The backend never holds the file list there, so slice 3's projection cannot be applied the same way: it would need to read the tree at the SHA, project it and republish it to the platform repo (new Git read + commit step), then dispatch that.
- Existing platform mechanism: student attempts send `component_stacks` (`component_id`, `stack_id`) from the frozen composition (`ComponentStackDispatch`, `HttpSandboxDispatcher.withStacks`, `RestSandboxExecutionClient.stacksOf`). It is OFF by default (`app.fullstack.dispatch-component-stacks`) because the Sandbox refuses unknown members until its release accepts them. Whether the deployed Sandbox accepts it, and whether it resolves the module workdir and the profile from the stack, is not verifiable from this repo.
- Fork: (1) keep the projection + profile approach and add republishing for the saved baseline (works on the Sandbox as it is, more backend code); (2) send `component_stacks` in preview and baseline like attempts (aligned with the platform, small code, depends on the Sandbox release and makes slices 3 and 6 partly redundant). Awaiting the user's decision before any further runner change.

### A1 progress, slice 8 (2026-11-05) - deployed flag observed

- User, via ssh on the deployed server: `APP_FULLSTACK_DISPATCH_COMPONENT_STACKS=true` (Practical). Only this was checked; the other flags (`app.publication.freeze-enabled`, `app.challenge.publication-revision.enabled`), the Sandbox release and the Sandbox logs were not.
- Meaning: Practical already sends `component_stacks` for student attempts, taken from the frozen publication composition (`ComponentStackDispatch`). If the Sandbox did not accept it, every attempt with a stack would be rejected, so it probably does, but that is an inference, not a test. `regrade`, `retest`, bug-fixing and refactoring paths do NOT send it (backend `fullstack-provisioning.md`), and the preview has no publication to derive it from.
- Decisive test proposed: a student attempt on a Spring Boot challenge (publication frozen), to see whether Sandbox grades it with the right module and profile.

### A1 progress, slice 9 (2026-11-05) - Sandbox deployed commit and the stuck attempts

- Deployed Sandbox commit reported by the user: `ad1a96c4` (merge of PR #733, 2026-11-05 03:44). Read from `2026-P4-BE/tpi-sandbox` (temporary clone, deleted).
- At that commit: `CreateExecutionRequest` accepts `component_stacks`; `ComponentStackAuthority` decides the runner per component from it; the module of a component comes from `source_root` in the stored `tests/composition-evaluation.json` (Sandbox never reads `.tpi/composition.json`, doc `composition-per-component.md`). Practical has no `source_root` writer (grep), and the user's template repos have an evaluation file without it. Source slicing by `sourceRoot` in the grader agent only landed after the deployed commit (`da083f07`, PR #734, #725 PR-7a): the multi-component delivery is still in progress.
- `d66be866` (in the deployed commit): a `grading.yml` whose `profile` differs from the profile the job was accepted with is refused ("grading.yml declares profile X but the job was accepted with profile 'Y'"). Practical sends the language toolchain profile for attempts (`HttpSandboxDispatcher.sandboxProfileId`, `java21-junit`), while the Spring template `grading.yml` says `profile: java21-spring`. Hypothesis, not observed: a Spring attempt is refused for this reason.
- User report: a Spring Boot student attempt stays "pending correction" for a long time; the same happens with C#. C# is not explained by the profile hypothesis (its toolchain profile is the same dotnet profile), so a common cause (Sandbox worker/queue/result delivery) is also possible. Not diagnosed; server logs not seen.

### A1 progress, slice 10 (2026-11-05/06) - real trace of the stuck Spring Boot attempt (reported by Codex from the server)

- Attempt `6132936b-d164-4333-a691-cddeeabb64b1` (challenge "intento spring boot"), Argentine time 5/11: Engine created it 20:43:23 (201, after a first 503 while provisioning); Practical accepted the submission 20:48:32 (200); Sandbox accepted the execution 20:48:32 (202, job 115, execution `0358fb28-631d-4df7-bb8f-538125633c1d`); Sandbox closed the job 20:48:38 as `INFRA_FAILED: invalid composition: COMPOSITION_INCOMPLETE`; Practical received the failure at 20:48:40 and left the attempt ungraded for teacher review. No agent ever took the job.
- Sandbox received `component_stacks` = `{"api":"spring-boot"}`; deployed Sandbox revision `ad1a96c4f35b`.
- Consequences: (1) `component_stacks` is sent and accepted in attempts (confirmed); (2) the failure is `COMPOSITION_INCOMPLETE`, matching backend PR #514 (writes `suite_to_component` in `grading.yml`, which Sandbox `CompositionPlanReader` requires together with `composition-evaluation.json`); (3) the profile-mismatch hypothesis is NOT the observed cause (the job failed before profile checks, and `develop` already dispatches the stack profile via `ComponentStackDispatch.profileOf`); (4) `source_root` slicing was never reached, so whether Sandbox finds `components/api` is still unverified.
- Backend `develop` has moved 77 commits past the base of `feature/spring-boot-typed-challenge-layout` (includes PR #510 `composition-evaluation-source-root`, merged 2026-11-06 00:02 UTC). Next: merge `origin/develop` into the backend branch and re-evaluate which of the four local commits are still needed.

### A1 progress, slice 11 (2026-11-06) - develop merged, PR #514 assumed merged locally

- Backend `feature/spring-boot-typed-challenge-layout`: merged `origin/develop` (9f76b27ef) locally as `314ca3e9c`, not pushed. Conflict only in `SandboxBugFixPreviewRunner` (+ test): `develop` commit `28601c242` (Ibazeta) makes bug-fix preview AND baseline fail closed for a web-stack challenge ("a preview cannot run it without the component stacks of a publication"; Sandbox grades a service only with `component_stacks` of a frozen publication). Took the develop version, removed the unused `DraftSnapshot.declaredStackId`. `bugfix` package 239/239.
- Consequence: my slice 6 premise (profile alone is enough) was wrong: a web run needs `component_stacks`, and a preview has no publication to derive them from. Slices 1-4 (accept `components/<id>` tests, project the component, tolerate `tests/reference`) are now only reachable if the fail-closed decision is lifted; today a Spring preview is refused before them. Their value depends on that team decision.
- Local-only branch `local/spring-boot-with-pr514` = the above + `origin/feature/grading-contract-validation` (PR #514, open, by Ibazeta), clean merge. Tests: `bugfix.**` + `workspace.gradingcontract.*` + `DispatchProfileResolverTest` + `GradingContractRuleTest` = 293/293. Never push this branch.

### A3 progress, slice 1 (2026-11-06) - Spring Boot (no DB) bug-fixing sample as pure code, proven on real bytes

- Frontend commit `dabbb7f59` on `feature/spring-boot-typed-challenge-starter` (local, not pushed): `data-access/composed-stack.ts` (`declaredStackComponent`, reads the single stack component from `.tpi/composition.json`) and `data-access/sample-spring-boot-bug-fixing.fixture.ts` (`buildSpringBootBugFixingSample`, `replaceSpringBootExercise`, ownership map). Reuses the plain Java shipping exercise; `grading.yml` uses `profile: java21-spring`, no `image` line, like the template.
- Real-bytes proof (throwaway export via esbuild, deleted/scratch only): applied to the tree of the user's clone `afasf-ramiroreyna421291` (stack `spring-boot`), projected to the root, `mvn -B test`: starter = visible 2/2 pass, rules 5/5 pass, threshold 2/3 fail (the seeded defect); with `>` changed to `>=` = 10/10 pass. The replacement keeps `.tpi/composition.json`, `tests/composition-evaluation.json`, `pom.xml`, `Application.java`, `application.properties`, `examples/`, and removes the student package, old visible/hidden tests and `tests/reference`.
- Tests: `composed-stack.spec.ts` + `sample-spring-boot-bug-fixing.fixture.spec.ts` 15/15 (`ng test --include=...`), eslint and prettier clean.
- Not done: wiring into `template-authoring-v2-page` (`sampleAvailable`, `sampleKind`, `applySample`; today `sampleAvailable` hides the action on any `components/` tree), Spring + H2 (`spring-boot-jpa-h2`) variant, refactoring Spring sample, i18n copy for the Spring README, real Sandbox run (blocked by PR #514 and the preview restriction). `ng build` and full verify not run.
- Next single action: wire the Spring sample into the page for a draft whose declared stack is `spring-boot`, keeping the existing guards (provisioning, confirmation), and extend `sampleAvailable` instead of the current `components/` exclusion.

### A5 progress, slice 1 (2026-11-06) - Spring Boot sample wired into the load action (bug fixing, `spring-boot` only)

- Frontend commit `618ca6b0c` (local, not pushed). `template-authoring-v2-page`: new `SampleKind` `springBugFixing`; `springSampleRoot` (bug-fixing challenge whose draft composition declares the `spring-boot` stack, via `declaredStackComponent`); `sampleAvailable` stays false over any other `components/` tree; `importSample(kind, draft)` returns the whole new draft from `replaceSpringBootExercise`; guards unchanged (provisioning, confirmation, draft changed while importing). `SPRING_BOOT_STACK_ID` lives in `composed-stack.ts` so the fixture stays lazy-loaded.
- Tests: page + `composed-stack` + Spring fixture specs 390/390 (`ng test --include=` of the three); 5 new page tests (replace + keep project + open defect; idempotent and confirmation; only `spring-boot` and only bug fixing; composition without stack; provisioning); mutation check (any stack counts as Spring) was caught by the stack/type test and restored. eslint/prettier clean.
- Not done: `spring-boot-jpa-h2` variant, Spring refactoring sample, Spring-specific README copy (it reuses the bug-fixing README, which says `mvn test` without naming the `components/api` folder), real browser check on the mesh, real Sandbox run (depends on PR #514 and the preview restriction), `ng build` and full verify.

### State analysis (2026-11-06, evening) - what develop changed around our increment

- Backend `origin/develop` = `c86ad0293` (06/11 18:23). Our branch `feature/spring-boot-typed-challenge-layout` merges cleanly (trial `git merge --no-commit`, aborted); `bugfix.**` + `refactoring.**` + `workspace.gradingcontract.*` + `DispatchProfileResolverTest` on the merged result: 468/468. No develop commit touched the bugfix runners, `DraftSnapshot` or the preview snapshot store.
- Frontend `origin/develop` = `0e5230bb8a` (06/11 19:08). Our branch merges cleanly (trial, aborted); page + `composed-stack` + the three sample fixture specs on the merged result: 425/425. The authoring page got 17 commits on develop (refactoring evidence, composition-stack notices, tests per component) but none changed the sample logic. `package.json` moves `@2026-p4-fe/ui` 0.15 -> 0.16 (needs `npm install` after merging). Incident: `npm install` during the trial merge modified `package-lock.json` and the first `merge --abort` failed; after the tree was clean a second `merge --abort` succeeded, HEAD `8f6073efe`, nothing lost.
- PR #514 is MERGED, but with `app.grading-contract.mode` default `shadow` (commit `d3b166e75`): it evaluates and logs, does NOT write `suite_to_component`, does not reject saves. For the Spring attempt to stop failing with `COMPOSITION_INCOMPLETE` the server needs `APP_GRADING_CONTRACT_MODE=on` (or the block written by another way). Open PR #518 (ValentinoMellia) derives `suite_to_component` from the hidden-test folders for any number of components and states in its own merge note that it duplicates the writer of #514 (blocking until unified).
- Ibazeta's restriction (PR #501) is unchanged on develop: `SandboxBugFixBaselineRunner:78` and `SandboxBugFixPreviewRunner:59` still end `FAILED` for a web-stack challenge. New: open PR #521 (ValentinoMellia) lifts it for REFACTORING (reads `.tpi/composition.json` from the template commit stored in the run row, sends the stacks and their profile, `STACKS_UNRESOLVED` fails closed) and states that the bug-fixing runners still refuse and are out of its scope. That is the mechanism proposed for bug fixing.
- Sandbox `develop` (`182057a7`, 06/11 17:07) now has per-component grading (#725: v3 manifests, `source_root` handling, v2 fallback when a component lacks `source_root`, JUnit per-component reroot #754). The deployed revision last reported (`ad1a96c4`) predates all of it; the current one is unknown.
- Consequence for our backend commits: with `component_stacks` + Sandbox slicing by `source_root` the projection of slice 3 is likely redundant; the draft acceptance (slice 1) and `tests/reference` tolerance (slice 4) only matter if the bug-fixing preview is re-enabled for web stacks. Nothing is pushed beyond the three commits already on the remote.

### A1 redirection (2026-11-06) - bug-fix baseline of a web challenge, on top of PR #521

- Decision (user): all the backend work stays in `feature/spring-boot-typed-challenge-layout`; no new branch. `origin/develop` and `origin/fix/regrade-stack-parity` (PR #521, open, by ValentinoMellia) were merged into it (`1ec8eda97`, `92ce20254`), no rebase, no force-push. When #521 lands, merge `origin/develop` again and resolve.
- Finding: the head of #521 (`7bcb0bd14`) does not compile: an extra closing brace in `SandboxRefactoringBaselineRunner.start` (from its commit `64650f2c6`). Removed here in an isolated commit `59a07e7a7` ("drop when #521 lands with its own fix"). Valentino should be told.
- Commit `feat(bugfix): run the baseline of a web stack challenge with its own composition`: `BaselineRun` gets `composition` and `toBuilder`; `BugFixBaselineService.dispatch` reads the composition at the stored commits through `TemplateComposition` (reused from `refactoring.application`, to be relocated after #521); `SandboxBugFixBaselineRunner` uses `ComponentStackDispatch.planOf`, sends stacks + stack profile, fails closed with `STACKS_UNRESOLVED`. Tests: `bugfix.**` + `*Refactoring*Test` + `HttpSandboxDispatcher*Test` 477/477; new runner tests (stacks and profile sent, unresolved is never sent, console unchanged); the Spring slice test `BugFixBaselineFlowIntegrationTest` got a mock `WorkspaceService` bean.
- Not done: the bug-fix PREVIEW still refuses web challenges (`SandboxBugFixPreviewRunner`, same pattern but it needs the draft or saved composition), docs (`fullstack-provisioning.md`, CHANGELOG), the old local commits of slices 1-4 (now likely redundant), and a real Sandbox run, which also needs `APP_GRADING_CONTRACT_MODE=on` and a Sandbox with per-component grading. Not pushed.

### A1 progress, preview (2026-11-06 evening) - bug-fix PREVIEW of a web challenge, plus revert of the projection

- Backend commits on `feature/spring-boot-typed-challenge-layout`, pushed with the baseline one: `bab01a5e7` (baseline), `abd0d322b` (revert of the draft projection `62a6e427f`), `c2bc102b8` (preview + CHANGELOG).
- Why the projection was reverted: with `component_stacks` the Sandbox cuts the source by `source_root` from `tests/composition-evaluation.json`, so the snapshot must keep the original `components/<id>/...` tree. Kept: accept tests under `components/<id>` (slice 1) and tolerate `tests/reference` (slice 4), which the DRAFT validation (`misplacedTests`) still needs; the stack-profile override of slice 6 was already dropped.
- Preview: `BugFixPreviewRun` gets `templateCommitSha` and `composition` (`toBuilder`); `BugFixPreviewService.PreviewDispatch` resolves the composition outside the transaction (the submitted draft's `.tpi/composition.json` first, else `TemplateComposition.read` at the saved commits) through a new optional `setWorkspace` setter, like `setOrganizationAccess`; `SandboxBugFixPreviewRunner` uses `planOf`, sends stacks + stack profile, fails closed with `STACKS_UNRESOLVED`.
- Tests: `bugfix.**` + `*Refactoring*Test` + `HttpSandboxDispatcher*Test` + `WorkspaceServiceTest` 655/655. New: 3 runner tests (stacks and profile sent, unresolved never sent, console unchanged) and 3 service dispatch tests (draft composition wins, falls back to saved commits, unreadable travels without one).
- Not verified: a real Sandbox run (needs `APP_GRADING_CONTRACT_MODE=on` and a Sandbox with per-component grading); a draft whose `tests/composition-evaluation.json` lacks `source_root`; the frontend toast for `STACKS_UNRESOLVED`; `mvn verify` (checkstyle, PMD, JaCoCo) and the full suite.

### A1 progress (2026-11-06 night) - PR #521 head merged, startup cycle fixed

- Merged `origin/fix/regrade-stack-parity` at `f5d8774c6` (Valentino's own fix of the stray brace) into the backend branch, commit `d55802fb7`, no conflicts; our isolated stray-brace commit `59a07e7a7` stays as a harmless duplicate until #521 lands. #521 was reviewed (request changes, then re-review, then dismissed and approved by the user's account once the brace was fixed).
- **Defect of ours found and fixed:** the preview commit `c2bc102b8` (already pushed) made the Spring context unable to start: `WorkspaceService` needs `BugFixPreviewSaveGuard` -> `BugFixPreviewService`, whose `setWorkspace(WorkspaceService)` closed a cycle ("workspaceService is currently in creation"). Only `AttemptRegradeIsolationIntegrationTest` (full context) caught it; the unit tests and my usual patterns did not. Fixed in `bd4721065` (`setWorkspace(ObjectProvider<WorkspaceService>)`, resolved at dispatch), pushed. `*IntegrationTest` + `ApplicationTests` + `*ContextTest`: 924/924 (2 skipped), plus `bugfix.**`, refactoring, regrade, retest, dispatcher, `WorkspaceServiceTest` 941 ok before the fix except that one test.
- Lesson recorded: after any constructor/setter dependency change in the backend, run the full-context integration tests, not only the package patterns.
- Still not done on the backend: `mvn verify` (checkstyle, PMD, JaCoCo 80%), a real Sandbox run, the PR itself (not opened; the branch carries #521 commits until it lands).

### A4 progress (2026-11-06 night) - Spring Boot refactoring sample

- Frontend commit on `feature/spring-boot-typed-challenge-starter`: `data-access/sample-spring-boot-refactoring.fixture.ts` (`buildSpringBootRefactoringSample`, `replaceSpringBootRefactoringExercise`, `springBootRefactoringMainPath`), a shared `replaceOwnedFiles` in the bug-fixing Spring fixture, and the page wiring (`SampleKind` `springRefactoring`, `springSampleRoot` now also for refactoring challenges; loading clears the stale refactoring preview; tooltip and confirmation reuse the refactoring keys). The previous page test that said refactoring + `spring-boot` is not offered was updated: it is offered now, and `spring-boot-jpa-h2`, `aspnet-core` and other types are not.
- Real-bytes proof: the sample applied to the tree of the user's clone `vvvvvvvv-ramiroreyna421291` (the refactoring challenge, stack `spring-boot`), projected to the root, `mvn -B test`: 11/11 pass on the starter (visible 2, hidden price table 4, hidden rules 5), as a refactoring starter must. Files after the swap: composition and `pom.xml` kept, student package, old tests and `tests/reference` gone, `tests/refactoring.yml` added.
- Tests: page + `composed-stack` + both Spring fixtures + both plain fixtures 434/434; mutation check (refactoring gets the bug-fixing sample) caught and restored; eslint/prettier clean.
- Not verified: that the analyzer measures improvement headroom on this layout. `RefactoringSourceSet` analyses every non-test source accepted by `layout.isSourceFile`, so `Application.java` and the stack's `examples/` Java file may count in the baseline metrics; the policy needs a real run (backend refactoring baseline on a Spring Boot draft, #521) to confirm `min_improvement_pct: 25` is reachable. Spring README copy still reuses the plain README; the `spring-boot-jpa-h2` variant is not covered. Frontend branch pushed before this commit; this one is not pushed yet.

### A2 progress (2026-11-07) - Blocked on the external template repository (analysis only, no code)

- Agent/date: Claude, 2026-11-07. Read-only; nothing changed outside this note.
- Observed on the real provisioned clones (`vvvvvv-...` bug fixing, `vvvvvvvv-...` refactoring, both Spring Boot without database): the two types receive the same public tree, the generic `StudentService.namesStartingWith` exercise with a README written for a feature task and visible tests that fail on purpose. Nothing in it is specific to bug fixing or refactoring. The template is chosen per stack, not per challenge type (`app.fullstack.stacks.<stack>.template-repository`).
- Private content is split out at provisioning by `TemplateProvisioningSanitizer` (`grading.yml` and hidden tests move from `main` to the `tests` branch), so what the private side holds comes from the template repository too and is not visible in the clones.
- A type-specific initial starter therefore needs either a change in the template repository (external, needs authorization and a new pin) or a per-type template selection in the backend (a design decision, not a small fix). Neither was started.
- The template repository `Plataforma-Unificada-TPI/base-template-java-springboot` returns 404 for the current GitHub account, so its private tests and `grading.yml` could not be read or run.
- Interim coverage: the "Cargar desafio de ejemplo" action (A3, A4) already gives the teacher a valid starter per type, which is the working path until the template side is decided.
- Not run: fresh-tree compile/run under the profile, READY/INVALID status of an untouched template, pin read.
- Next single action: user decision between (a) type-specific templates in the external repository, (b) per-type template selection in the backend, (c) keep the sample action as the supported path and close A2 as not needed.

### B0 progress (2026-11-07) - Characterized, three writers of the modality found

- Agent/date: Claude, 2026-11-07, FE worktree `New-types-of-challenges`. No behaviour changed; only characterization tests and this note.
- The reported screen ("Armar ahora" > "Cómo se arma") is the roadmap `challenge-node-create-page`, which uses `createChallengeDraftForm` (`features/challenges/data-access/challenge-draft-form.ts`) and the page-level `TechnologySelectionStore`. The modality lives in TWO places kept in sync by effects: `practicalType` (form) and `selection.challengeType` (store). That is the competing state B1 has to collapse.
- Writers of the modality, by cause:
  1. `TechnologySelectionStore.toggle` (store l.396-401) calls `compatibleTypeOf` and moves the type to the first available one when the ticked technology does not accept the current one. Source of symptom 3 (BUG_FIXING becomes "Código base + tests" when C#/JS/TS is ticked). Pinned by the new B0 tests.
  2. `TechnologySelectionStore.toggle`, SQL branch (l.411-415): ticking SQL sets SQL_QUERY, unticking it writes a FIXED default (ALGORITHMS_WITH_AUTOMATIC_TESTS), so the earlier explicit choice is lost. Source of symptom 1 together with writer 4. Pinned.
  3. `challenge-draft-form.ts` effect l.381-387 mirrors `selection.challengeType` into `practicalType`; effect l.375-378 mirrors the other way. These two effects are how a store write becomes a visible select change.
  4. `challenge-draft-form.ts` effect l.407-420: a SQL answer forces SQL_QUERY (unless inline); a non-SQL answer with picks forces ALGORITHMS back. Not covered by a test in this pass.
- Option list (symptom 2): `creatableTypes` (l.94-103) filters `FORM_PRACTICAL_TYPES` by `publishedChallengeTypes(options, programmingLanguage())`, and `programmingLanguage` is only written from the LAST RESOLVED answer (l.367-374). While a pick is unresolved or loading it keeps the previous language, so the list can reflect an earlier pick. That is the history dependence; it is reasoned from the code, NOT reproduced in a test. Whether C#/TypeScript really support only three types is the backend catalogue's answer and is not claimed here.
- Not done: form-level test of the stale `programmingLanguage`, browser reproduction, backend availability DTO read.
- Next single action: B1, remove the writes 1-2 and 4 (keep deliberate route/edit hydration) and make SQL reversible; the B0 tests flip on purpose.

### A2 decision (2026-11-07) - Closed by decision: base templates stay untouched, the sample action is the path

- User decision: do NOT modify the base templates. A bug-fixing or refactoring challenge is created from the stack's base template as it is, and only the "Cargar desafío de ejemplo" action replaces its exercise with a valid one.
- Evidence behind it (read-only, with the access now granted to `Plataforma-Unificada-TPI`): `base-template-java-springboot` has `main` (the `StudentService` feature exercise under `src/`) and `tests` (`tests/grading.yml`, `tests/reference/...StudentService.java`, `tests/src/test/java/ar/edu/utn/hidden/StudentPrefixHiddenTest.java`), commits `e4ea75d9c`, `a7784240c`, `bf28a8f82`. The generated repos `e2e-java-springnodb-fixbug-...-1725` and `e2e-java-springnodb-refactor-...-1730` carry the same tree for both types, with no `tests/refactoring.yml`. Nothing was written to any remote.
- Consequence to keep visible: an untouched Spring Boot bug-fixing or refactoring challenge is not a valid exercise of its type until the sample (or the teacher's own content) is loaded. The sample's ownership map already replaces the template's `student/` sources, visible test, hidden test, reference and `grading.yml`, and keeps `composition`, `pom.xml`, `Application.java`, properties and `tests/composition-evaluation.json`.
- A2 acceptance rows that required initial templates per type are therefore out of scope by decision, not "verified". The A6 acceptance run must start from the untouched base template and load the sample, never assume a valid starter.
- Next single action: B1.

### Open item (2026-11-07) - Warn when a bug-fixing or refactoring challenge still has the untouched base template

- Not implemented; recorded at the user's request so it is not lost. Decided only as a candidate, not as scope.
- Problem: because the base templates stay untouched (A2 decision), a Spring Boot bug-fixing or refactoring challenge is created with the generic `StudentService` feature exercise. Nothing tells the teacher that it is not yet a valid exercise of its type. Saving it without loading the sample is refused later by the baseline, far from the cause.
- Candidate behaviour: in the template authoring editor, when the challenge type is bug fixing or refactoring and the draft still holds the template's own exercise (the owned files of `springBootSampleOwnership`, unchanged), show one inline callout that says the exercise is the generic starter and points to "Cargar desafío de ejemplo" or to replacing the content. It must disappear as soon as the owned files differ from the template.
- Design questions to settle before coding: how "untouched" is detected without comparing against the remote template (compare against the pinned template observation the store already holds, not a hardcoded copy of the `StudentService` bytes); whether it also applies to the plain Java and `spring-boot-jpa-h2` stacks; where it sits relative to the existing preview/baseline messages so the failure is explained once.
- Cost: a callout in the existing page using `GenericCallout`, es/en/pt copy, page spec cases (shown for the untouched tree, hidden after the sample, hidden for other types and stacks). Read `docs/design/SKILL.md` and the accessibility skill first, as it is UI.
- Where to schedule: after B1 to B3, or earlier if the team sees teachers saving invalid challenges.

### Open item implemented (2026-11-07) - Warning for the untouched base template

- Implemented, verified by specs only (no browser check, mesh stack is down). Not committed yet.
- Behaviour: `untouchedTemplateMessage` in `template-authoring-v2-page` shows one `generic-callout` (warning tone, `data-testid="untouched-template-callout"`) at the top of the content tab, above the other callouts, when: the draft is a bug-fixing or refactoring challenge whose composition declares `spring-boot` (`springSampleRoot`), the repository content is the real one (`sampleTemplatePending()` is false) and the draft still holds a file under `components/<id>/src/main/java/ar/edu/utn/student/`. The text differs by type (bug fixing needs a defect a private test detects; refactoring needs correct code with room to improve plus `tests/refactoring.yml`) and points to "Cargar desafío de ejemplo" or replacing the exercise. Copy in es, en and pt under `practicalAuthoringV2.loadSample.untouched*`.
- Decision recorded against the open item: "untouched" is detected by the template's own exercise folder (`springBootStarterExercisePrefix`, now in `composed-stack.ts` and reused by the sample ownership map), NOT by comparing against a pinned template observation, because the page holds none. Consequence: a teacher who edits `StudentService` in place without renaming its package keeps seeing the warning; one who replaces the exercise or loads the sample stops seeing it. The warning is advisory and never blocks saving.
- Scope kept to Spring Boot without a database. Plain Java, `spring-boot-jpa-h2` and ASP.NET stay silent, covered by a test.
- Specs: 6 new page cases (bug fixing, refactoring, gone after the sample, silent for other stacks and types, silent while the template arrives, silent after a manual replacement). Page, composed-stack and the two Spring fixture specs: 415 passed.
- Not run: browser check, `/impeccable audit` of the changed screen (required by the design skill for UI PRs), screen reader pass, `npm run verify`.

### B1 progress (2026-11-07) - Implemented, verified by specs, not committed

- Agent/date: Claude, 2026-11-07, FE worktree `New-types-of-challenges`. Not browser-checked (mesh stack is down).
- Removed the four writers of the modality found in B0:
  1. `TechnologySelectionStore.toggle` no longer calls `compatibleTypeOf` (the function and its spec were deleted: nothing else used it).
  2. `toggle` no longer writes `SQL_QUERY` on ticking SQL nor a fixed default on unticking it. Unticking SQL only drops SQL and its H2.
  3. `challenge-draft-form.ts`: removed the store-to-form mirror effect and the effect that forced `SQL_QUERY` or `ALGORITHMS` from the resolver's answer (and the `sqlResolved` signal it used).
  4. `challenge-content-page`: removed the same store-to-form mirror for its `type` control.
     `practicalType` (form) is now the only owner; the store's `challengeType` is only a copy that the form writes. Deliberate hydration (route type, edit, `selection.replace`) is untouched.
- Replacement behaviour, to avoid a dead end once nothing rewrites the modality:
  - `practicalTypeOptions` always includes the modality the author chose, even when the pick does not publish it, so a deliberate choice is never lost or hidden. Submitting it is still refused (`practicalChoiceValid` needs the chosen type to be creatable), and the existing confirm/cancel proposal (`pendingType`) still offers the modality the pick takes.
  - `creatableTypes` reads the language of what is ticked now (`pickedLanguage`, one language only) before falling back to the last resolved language. This is the minimum needed so ticking SQL offers `SQL_QUERY` immediately; the wider history-independence work stays in B2.
- Tests: new `challenge-draft-form.spec.ts` (7 cases) driven through the REAL store and form: modality unchanged for any tick order, SQL tick/untick keeps it, no restoration of an earlier SQL modality, query modality offered as soon as SQL is ticked, offered options equal for the same final pick reached in different orders, incompatible modality refuses submit until the author changes one side, hydration still sets a modality. Mutation check: against the previous store, models and form the new spec fails 4 of 7. The B0 characterization cases in the store spec were flipped on purpose, and the create-page case "turns the modality into the SQL query as soon as SQL resolves, without asking" was rewritten to "keeps the chosen modality ... and only proposes the query".
- Run: the 15 specs that touch the store, the draft form or the three pages: 674 passed. eslint and prettier clean on the changed files (the only warning, the missing return type of `createChallengeDraftForm`, predates this change).
- Not done: browser check; `/impeccable audit` of the roadmap and create screens; the hint texts that mention the old automatic switch (not searched yet, see B3); `npm run verify`.
- Open question for B2: the real catalogue decides which modalities each language publishes, so whether C# or TypeScript really offer only three modalities is still unverified.
- Next single action: B2.

### B2 progress (2026-11-07) - Implemented, verified by specs, not committed

- Agent/date: Claude, 2026-11-07, FE worktree `New-types-of-challenges`. Not browser-checked.
- Cause removed (proven by mutation): `creatableTypes` narrowed the modalities by `programmingLanguage`, which is only written from the LAST RESOLVED answer, so after resolving C# and unticking everything the list stayed narrow. It now narrows by `modalityLanguage`: the one language the ticked technologies stand for, or else the language the resolver answered for exactly the current pick (`selection.resolved()` already guarantees the answer belongs to it). With nothing ticked, or an unresolved mixed pick, it offers every modality the catalogue publishes (no hardcoded matrix).
- Already history-free and only covered by a test now: the store ignores an answer for an older request (the resource cancels it) and `resolved` needs the answer to match the current pick; `technologyBlocks` and `stackBlocks` are functions of the current pick.
- Tests (real store and form, `challenge-draft-form.spec.ts`, 7 new cases): same modalities with nothing ticked whatever came before; full list back when Java is removed; same options, blocks and eligibility for the same final pick reached in three orders; SQL alone (language) vs SQL next to Java (H2) stay distinct; an older answer is cancelled and never sets language or eligibility; a failed request is "unavailable" and blocks submit; a technology the catalogue marks unavailable is not submittable even if it resolved. Mutation: restoring the old fallback fails the first case.

### B3 progress (2026-11-07) - Partly done: code and unit checks only

- Done: a retained modality that the pick does not take is labelled in words inside the select (`technologySelector.modalityUnavailable`, es/en/pt), so it never relies on position or colour; the existing `typeReplace` callout (which already says nothing was changed) stays as the corrective action. No new component, no template change, only the option label.
- Unit checks added (6 cases in `challenge-draft-form.spec.ts`): label only on the retained choice, no mark when the pick takes it, no composition while unresolved/failed/unavailable, everything refused while the catalogue is loading, failed or empty, the resolver call carries `SKIP_ERROR_TOAST` (one failure notice, told by the screen). Direct SQL uncheck is covered by B1.
- Whole related set (15 spec files): 686 passed; eslint and prettier clean on changed files; the only warning (return type of `createChallengeDraftForm`) predates this work.
- NOT done, needs a browser, a screen reader or the backend: keyboard and mobile use; screen-reader reading of the select and the callouts; 200% zoom; `/impeccable audit` of the create and roadmap screens; denying a combination forced by direct HTTP (backend authority is assumed, not tested); real catalogue support for C# and TypeScript.
- Known asymmetry found: the roadmap create page's modality callout has a confirm button but no cancel, the challenge create page has both. Left as is.
- Next single action: C0 final verification, or A5 loading races if A is to be closed first.

### A5 progress, races (2026-11-07) - Reviewed, no code change needed; tests added, not committed

- Agent/date: Claude, 2026-11-07, FE worktree `New-types-of-challenges`. Specs only, not browser-checked.
- Review result: `loadSample` already applies an import only if, when it returns, the same challenge, the same sample kind (which carries type AND stack, via `springSampleRoot`), the same draft object, no save in flight and no pending template are still true; a second call while one runs is ignored; failures leave the draft and set one translated error; `applySample` does not save, commit or sync, and clears the refactoring preview (the bug-fixing preview is already outdated by its fingerprint). Nothing needed changing.
- Tests added (6 cases, each run for bug fixing and refactoring where it applies): a stack changed by an edit while the import runs is not overwritten; an edit to the exercise during the import is kept; a double call applies once and never calls `syncTemplate`; an import that cannot be built leaves the draft intact with the error; a frontend component and its files stay byte for byte next to the Spring Boot one; nothing happens after cancelling the confirmation or while saving. Page spec: 399 passed. Mutation: removing the draft-identity check fails the edit case; the stack case is also held by the availability and kind checks, which is why it does not fail alone.
- Not covered, and why: a late template read AFTER the sample was applied. The seeding effect runs once per challenge id and the rebase path (`reconcileBaseline`) keeps local edits and lists conflicts, but nothing here drives a re-seed after a sample, so it is reasoned from the code, not tested. Also not covered: a type change in the middle of an import (the harness cannot change the persisted type live) and provisioning going from pending to READY with a sample requested in between (covered for the plain sample by an existing test).
- Next single action: C0 final verification, or the small leftovers of A3/A4 (Spring README copy, `spring-boot-jpa-h2` sample).

### A3/A4 follow-up (2026-11-07) - Samples for Spring Boot with JPA and H2

- Implemented and proven on real bytes; not committed yet. No browser check.
- Wiring: `composed-stack.ts` now names both stacks (`SPRING_BOOT_STACK_ID`, `SPRING_BOOT_JPA_H2_STACK_ID`, `SPRING_BOOT_SAMPLE_STACK_IDS`) and `hasSpringBootSample(stackId)`; the page's `springSampleRoot` uses it, so the load action and the untouched-template warning now also apply to `spring-boot-jpa-h2`. The fixtures did not change: the ownership map already removes the whole `student/` folder (entity, repository, service, controller) and keeps `pom.xml`, `Application.java`, the properties, `schema.sql` and `data.sql`, which must stay because `spring.sql.init.schema-locations` names them and a missing file stops the application.
- Real-bytes proof: the two fixtures were applied to the tree of a real JPA/H2 challenge repository (`asfgasf-...`, 13 tracked files), projected to the module root with the private tests copied under `src/test/java/ar/edu/utn/hidden`, and run with Maven 3.9.16 on Java 21, offline. Bug fixing starter: 10 tests, 2 failures (`ShippingBoundaryTest.aCartExactlyAtTheThresholdShipsForFree` and `expressAtTheThresholdPaysOnlyTheSurcharge`), visible 2/2 and rules 5/5 pass; with the one-character real fix (`>` to `>=`) 10/10. Refactoring starter: 11/11. Same numbers as the no-database variant.
- Limit, said plainly: the exercises are pure logic and the visible tests are not Spring tests, so they prove the module builds with the JPA and H2 dependencies, not that a persistence layer is exercised. A sample that uses the repository would be a different exercise and was not written.
- Tests: `composed-stack.spec` (+3 describes), both fixture specs (+7 cases over an H2 tree), page spec (5 new cases, 2 flipped: the load action and the warning now apply to H2 and still stay away from ASP.NET). Related page, fixture and stack specs: 404 + 34 passed.

### Coverage round (2026-11-07) - README, analyzer, hardening, notices; not committed

- Agent/date: Claude, 2026-11-07. FE worktree `New-types-of-challenges` and BE worktree `spring-boot-typed-starter`. Nothing committed or pushed from this round. No browser check.
- **Analyzer on the composed layout (BE, `RefactoringAnalyzerComposedLayoutTest`, 8 cases).** Measured on the real ticket-price starter and a behavior-preserving refactoring that passes the sample's 11 regression tests with Maven. The 25 % minimum improvement is reachable under `components/api`: complexity score 12.00 to 80.00 (+566 %) with `Application.java` beside it, and still above 25 % with the template's `examples/ExampleController.java` as well. Findings that matter: (1) the baseline score depends on the other sources, because the complexity is averaged per file: 0.00 for the exercise alone, 12.00 with `Application.java`, 28.02 with the example controller too; (2) the analyzer reads an UPPER_CASE constant as a naming violation (-10 style), so a correct refactoring that extracts `MEMBER_DISCOUNT_CENTS` regresses style by 2.2 % against a policy that allows 0 %, while the same code with a camelCase constant gains style (92 to 100). The sample's `style.max_regression_pct: 0` is therefore strict for ordinary Java naming; it was NOT changed, that is a product decision. Test folders, `tests/reference`, `tests/grading.yml` and the README never count.
- **Hardening (BE, `DraftSnapshot.misplacedTests`).** A path with a `..` segment was accepted when it started with a canonical or declared root (`components/api/src/test/java/../../../x/Y.java`), because `misplacedTests` only checked the prefix. It is now always misplaced. Found by a failing test before the fix (2 of 12 new cases), 22 cases in `DraftSnapshotTest` now pass, plus the bug-fix service and runner tests. Other upstream layers may already reject such paths; this closes it at the snapshot too.
- **Javadoc and static checks (BE).** Javadoc added to the private methods this work introduced or changed (preview dispatch, run rebuilding, composition parsing, Sandbox request building). Checkstyle: passes. PMD: develop has 42 failures of its own; none remain in `bugfix` or `refactoring` after adding `@SuppressWarnings("PMD.CommentSize")` to four classes and `PMD.GodClass` to `BugFixPreviewService`, the suppressions the project already uses (1315 classes carry the first). JaCoCo and the full `mvn verify` were still not run.
- **README of the Spring samples (FE).** New `springBugFixingReadme` and `springRefactoringReadme` in es, en and pt, derived from the plain ones: they say the module is `components/api`, where code and tests live, and run `cd components/api` then `mvn test`. The page uses them for the Spring kinds; the plain README is untouched. New `sample-readme-copy.spec.ts` (18 cases) keeps the three languages aligned and checks they ship no solution and no private path.
- **Notices (FE).** The roadmap create page's modality notice now has the Cancel button the challenge create page already had. A web-stack failure that arrives with no error code is pinned to the generic translated text and never to the raw backend sentence (4 cases in `bug-fix-baseline-notice.spec`). A dedicated error code for "stacks unresolved" was NOT added: the preview error code is set when the preview is requested, not when the runner fails, so it is a cross-repo contract change that cannot be verified here.
- Tests: FE related set 1049 passed over 12 files; BE bug-fix and analyzer set 109 passed; the whole BE suite was started and its result is recorded separately.

### Selector redesign (2026-11-07) - The modality comes first; not committed

- Request (user, after trying B1 to B3 on the mesh): the select on top lists every modality at all times, with «Código base + tests» as the default; choosing a modality clears the ticked technologies; only the technologies that modality takes are offered; SQL stops showing up as a loose option under another modality because it is a special technology. This replaces the B1/B2 idea that the list of modalities follows the pick.
- What changed (FE): `TechnologySelectionStore.offeredOptions` decides what a screen draws, from the pairs the catalogue publishes per entry (`disabledReasonOf`), so there is no matrix of languages. It keeps what is ticked (so it can be unticked) and an entry the platform cannot offer at all (disabled, with its reason); it offers the SQL entry when the modality publishes it (the query and the inline modalities) or, for a project modality, once Java is ticked, where that entry stands for its H2 database; it offers the H2 entry only while Java is ticked. `createChallengeDraftForm` gets `chooseModality`: it sets the modality, clears the pick and the proposal, and does nothing when the modality is the same; a saved challenge or a route still sets the modality directly and keeps its technologies. `practicalTypeOptions` is now every `FORM_PRACTICAL_TYPES` entry, always; the "(no disponible con estas tecnologías)" mark only appears when something other than the select left a modality the pick does not take. The challenge create page and the roadmap page call `chooseModality` from the select and draw `offeredOptions`; the descriptions of SQL no longer say it moves the modality (es, en, pt).
- Decision to confirm: a technology the modality does not take is HIDDEN, not shown disabled, as asked. The H2 database next to Java now only appears through that Java-ticked SQL entry or the stack selector.
- Tests: 28 cases in `challenge-draft-form.spec` (11 new for the modality-first rules: default, full list always, clearing, no-op on the same modality, per-modality technologies from the catalogue, SQL only for the query and inline modalities, H2 only next to Java, ticked and platform-unavailable entries kept, hydration, no modality chosen), create page spec updated (8 narrowed-list assertions are now the full list), fake store gets `offeredOptions`. Related set: 15 files, 701 passed. Mutation check not repeated for this round.
- Not verified: the real catalogue's pairs. The rule trusts what each entry publishes per modality; if the real catalogue publishes SQL for a project modality, the SQL entry will show there. Needs the mesh to confirm. The roadmap suite uses a fake store that offers every entry, so its rows are not asserted to hide anything (the rule is asserted in the real-store spec).

### Stack filter and Angular under SQL (2026-11-07) - Confirmed on the mesh

- Request (user): on the roadmap "Armar ahora" screen, ticking Java still let the author pick ASP.NET as the stack; and Angular showed under the SQL query.
- Angular: a frontend framework publishes no pairs of its own, so the type filter let it through for every modality. `offeredOptions` now offers it only for the modalities where some language publishes a pair with that frontend (`hostedFor`); a catalogue that publishes no pair with that frontend at all does not hide it.
- Stacks: new `TechnologySelectionStore.offeredStacks`, drawn by both screens. It keeps the stacks of technologies the modality offers that do not contradict what is ticked (`TECHNOLOGY_REQUIRED` blocks drop out), plus the chosen stack. A platform-unavailable stack of an offered technology still shows with its reason. The "platform published no stacks" notice still counts the unfiltered list.
- Tests: 6 cases in the store spec ("which stacks a screen draws"), 74 pass; the related set passed (711). Checked by the user on the mesh: ticking Spring hides ASP.NET and the reverse.
