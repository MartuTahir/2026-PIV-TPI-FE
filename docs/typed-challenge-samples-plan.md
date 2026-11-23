# Valid sample templates for bug fixing and refactoring

Continuation (2026-11-04): the implemented Java work and the open Spring Boot/selector requirements below are organized into executable checkpoints in [typed-challenge-samples-next-increments.md](typed-challenge-samples-next-increments.md). Preserve this document as the original plan and execution history.

Updated: 2026-11-02 by Codex. Status: **planning only; implementation not authorized**.

## Request and acceptance

Extend the existing explorer toolbar action, "Cargar desafío de ejemplo", so bug-fixing and refactoring teachers get a complete challenge template appropriate to that type, without manually fixing the supplied code, tests, build descriptor or policy before saving.

Reuse the button, confirmation, editor replacement, draft persistence and save/preview infrastructure. Ordinary challenge samples must remain unchanged. The two new templates need not resemble the current library example.

"Ready to save" means the supplied content meets the real baseline requirements under a working supported runtime. It does **not** mean a static frontend fixture can certify a baseline, bypass save guards, fabricate a READY response or guarantee infrastructure availability. Loading remains local; the teacher explicitly saves. Any async validation and commit remain the existing backend's responsibility.

Acceptance criteria:

- On a supported target type/language, clicking the existing button loads the correct complete file set after the existing replacement confirmation.
- Bug-fixing starter compiles; visible tests pass; at least one private test executes and fails because of the deliberate bug; at least one private test passes to exercise regression protection. No skipped/ignored tests or compilation failure stand in for the bug.
- Refactoring starter compiles and passes all visible/private regression tests, has analyzable metrics, and has a valid `tests/refactoring.yml` with achievable improvement thresholds.
- A fresh challenge can be loaded and saved without editing fixture files. Confirm saved refs and official baseline readiness, not just a successful editor action or preview.
- Both examples admit a genuine passing student solution, proved with an instructor-only test artifact outside the shipped template.
- Ordinary challenge fixtures, rubric configuration, language support, permissions and Git/Sandbox contracts retain their current behavior.

## Initial checkpoint and authority

Current authorization: read-only investigation and writing this plan. No implementation, application tests, verify, commit, push, PR or deploy authorized by this request.

| Repository        | Worktree                                                                 | Branch / HEAD at inspection                                                           |
| ----------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Frontend          | `C:/Users/gabi-/orca/workspaces/2026-PIV-TPI-FE/New-types-of-challenges` | `feature/bug-fixing-refactoring-rubrics` / `621b74dbe771e9fbf394279652570a823d46fffe` |
| Practical backend | `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`     | HEAD `ba57121d05fcf32b5b401d99303df3c3518e67aa`; re-read branch at resume             |

Backend was clean; frontend had three untracked documents: `bug-fixing-refactoring-rubrics-plan.md`, `practical-challenge-types-guidance.md`, `preview-unification-handoff.md`. Preserve them. This new document is the only planned edit in this turn. Preserve the backend TEMP worktree.

Real repository state outranks this checkpoint; the user's latest instructions outrank both. Never overwrite undocumented work or assume another agent's changes are safe to replace.

## Observed implementation and why specialization is needed

Frontend paths below are relative to `src/app/features/challenges/practical-challenges/`:

- `pages/template-authoring-v2-page/template-authoring-v2-page.component.ts`: `sampleAvailable` currently allows Java; `requestSampleLoad()` opens the existing confirmation for a nonempty/dirty draft; `loadSample()` lazy-loads `data-access/sample-challenge.fixture`, replaces files, persists the draft and selects the main file. It does not automatically save.
- `data-access/sample-challenge.fixture.ts`: `buildSampleChallenge()` supplies the Java/Maven library project. Its documentation says all tests pass by default. That is not a valid bug-fixing starter because no private test detects an original defect.
- Current refactoring loading appends the generic `REFACTORING_POLICY_TEMPLATE` to the same fixture and clears the preview. A valid policy alone does not prove useful baseline metrics or an achievable refactoring exercise.
- Existing tests: `sample-challenge.fixture.spec.ts` and sample-action cases in `template-authoring-v2-page.component.spec.ts`. Current fixture tests mainly inspect file shapes/text, which cannot prove real compilation or the expected execution outcomes.
- Strings already live under `practicalAuthoringV2.loadSample` in es/en/pt. The existing control and `GenericConfirmModal` should be reused.

Backend evidence, under `src/main/java/ar/edu/utn/frc/tup/p4/`:

- `bugfix/domain/DraftPreviewVerdict`: a failing private test is required. All tests green is INVALID; visible-only failures are insufficient.
- `bugfix/application/BugFixPreviewSaveGuard`: the current save path starts/follows an execution bound to the exact save request and validates its result before the write. Loading trusted sample files must not bypass it.
- `refactoring/domain/BaselineOutcome`: READY requires executable passing cases, no skipped/ignored cases, a complete run, and metrics.
- `refactoring/domain/RefactoringPolicyParser`: validates the actual policy schema and percentage bounds.
- Existing complete-draft previews and official baselines are separate evidence. Preserve that distinction.

SkillHub was searched for sample/baseline guidance; it returned a provisional PR-review skill, not a relevant template contract. This plan does not treat that unrelated entry as a new template rule. Refresh applicable current contracts before implementation/integration. The TPI readiness entry point was read; its automated check was not run for this planning-only task.

## Scope and technical design

### Dispatch by persisted challenge type and supported language

Use the existing normalized challenge type from the loaded backend model and the current language definition. Never guess type from a title, file name or profile name. Exact `BUG_FIXING` selects the bug-fixing sample; exact `REFACTORING` selects the refactoring sample. Existing eligible ordinary Java challenges keep `buildSampleChallenge()` and its bytes unchanged.

Initial support is **Java 21/Maven/JUnit**, matching the existing button. Do not imply that the new samples work for every language supported by the challenge engine. Preserve the existing absence of the sample action for unsupported languages; expose no Java fixture under a JavaScript/C#/SQL selection. Additional languages are a separate increment, not a hidden obligation of this first delivery.

Prefer two small dedicated fixture builders next to the current one, each returning fresh `WorkspaceFileDto` objects and a main-file path. Keep lazy imports. A short type-aware selection in the existing action is enough; no remote template service, new endpoint, global plugin registry or duplicate editor component is planned.

### Candidate bug-fixing sample

Use a small deterministic domain, such as shipping fees in integer cents:

- A boundary-condition defect: free shipping should apply at a documented cart threshold, but the starter uses `>` instead of `>=`.
- Visible tests demonstrate an ordinary below-threshold case and an above-threshold case; both pass.
- A private boundary test at exactly the threshold fails on the starter.
- Other private tests pass and protect behavior against regressions. Inputs/output expectations are explicit in the assignment; hidden tests do not invent undocumented requirements.
- A minimal instructor reference fix changes only the intended comparison and passes all cases. It belongs in verification artifacts, never the returned file array or student README.
- Avoid network, random values, clock dependence, performance timing assertions and floating-point rounding.

This is a proposed domain, not prevalidated code. The implementer must prove the actual fixture's counts/outcomes and record them before wiring it to the button.

### Candidate refactoring sample

Use a compact, intentionally repetitive implementation of a documented calculation/decision table. Prefer a domain independent of the ordinary library fixture:

- Starter behavior is correct, all tests pass, and metrics expose meaningful complexity/repetition that the registered analyzer actually measures.
- A compact reference refactoring preserves behavior and meets the policy using the real analyzer. Do not merely assume fewer lines imply a better score.
- Both visible and private tests cover the documented cases and boundaries. All suites actually run.
- Set modest nonzero complexity improvement and a justified style-regression limit only after measuring the starter and reference. No zero-threshold workaround, empty implementation, fake metrics or disabling checks to obtain READY.
- Policy syntax follows the current parser (`schema_version`, `type`, required behavior/maintainability flags and percentage thresholds). The grading manifest follows its own current schema; do not confuse the two formats.
- Check default rubric style checks and supported selections. A custom teacher rubric may make a sample inapplicable; do not silently replace their rubric. Report a precise compatibility/validation outcome rather than claiming universal validity.

### Complete file contract

Each fixture supplies the required main entry point and selected editable main source, build descriptor pinned to the supported toolchain/dependencies, visible tests in the language layout, private tests under `tests/`, `tests/grading.yml`, README and appropriate repository hygiene files. Refactoring also supplies `tests/refactoring.yml`; bug fixing does not inherit an unrelated refactoring manifest.

Reuse descriptor/layout helpers if present; avoid changing the common fixture just to share a few strings. All paths must be safe, unique and within existing file/UTF-8 byte limits. No credentials, generated build output, reference solution, instructor-only tests, local paths or private runtime dependencies in the returned array.

README explains the assignment, expected starter behavior and how to validate. It distinguishes intentional failing bug-detection tests from infrastructure/compilation errors. It must not provide the completed fix/refactoring. Source identifiers/comments follow repository English-language rules; end-user instructional prose follows the project's UI/content conventions.

### Editor replacement and async safety

- Preserve the confirmation before replacing existing files. Cancellation must leave all files, open tabs and preview state intact.
- Replace the resulting draft as a whole, including removal of old tests and manifests; do not append a new fixture onto an old tree. Preserve saved baseline refs as the comparison anchor so save computes correct deletions/conflicts.
- Do not change challenge type, language, rubric, Git organization or saved configuration as a side effect.
- Clear obsolete preview/request/signature state for the affected type through the existing services. Do not display a previous sample's READY result as evidence for the new tree.
- Reconcile current save-operation IDs/digests and stale markers so replacing files cannot reuse validation for different content. Reuse invalidation already used for normal editor changes.
- Guard double clicks and lazy-import races: capture challenge/type/language identity before import, recheck before applying, and avoid overwriting edits made while loading. Prefer an existing operation/dirty revision guard; add a minimal one only if necessary.
- Loading errors leave the original draft intact and report the existing translated error pattern. Ensure the control cannot modify read-only/locked/variant states through direct method invocation.
- Persist the resulting draft using existing draft recovery. Open the fixture's actual main file and clean invalid selections/open tabs using the existing editor reset behavior.
- No automatic save, hidden commit, automatic rubric replacement, synthetic baseline status or automatic student submission.

## Save and baseline lifecycle

Expected teacher flow: **load sample -> confirm replacement if needed -> Save changes -> normal backend validation/commit -> official baseline ready**. A separate manual preview is optional if the current save orchestrator already validates the exact snapshot; do not add a redundant mandatory click.

Increment 0 must trace both current save paths rather than assuming refactoring and bug fixing share the same orchestration. Preserve save request IDs, polling/retry behavior, immutable commit bindings and optimistic refs. Distinguish validation started, still pending, content invalid, commit failed and official baseline ready. A successful preview alone is not a successful save.

If the healthy-runtime flow cannot save a fresh refactoring sample without an extra manual action because of a genuine save-lifecycle limitation, document the exact dependency and implement the smallest **type-scoped** orchestration fix as its own increment. Do not weaken validation, alter ordinary saves or fake the result to satisfy "direct save".

Git configuration, service scopes/grants and Sandbox workers must work. A sample cannot correct a 403 from Courses, missing integration, unclaimed job or compilation toolchain outage. Infrastructure failures remain actionable failures, not "bad sample" or student failure. No new Git destination, M2M scope, Kafka topic or worker profile is expected.

## Verification strategy

| Layer            | Required evidence                                                                                                                                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixture shape    | Safe/unique paths, byte/count limits, required entry point/manifests, fresh copies, no reference solution shipped                                                     |
| Real build/test  | Bug starter compiles, exact expected private failures and passing visible/regression cases; refactoring starter has zero failures/skips                               |
| Domain rules     | Actual backend draft split/parsers and verdict semantics recognize each fixture; no fabricated READY                                                                  |
| Analyzer         | Refactoring starter yields metrics and a reference refactoring meets the declared thresholds with the real checks                                                     |
| Mutation proof   | Fixing the seeded bug removes its failure; deliberately breaking a previously passing case produces a regression; refactoring behavior change fails a regression test |
| Editor           | Correct type dispatch, confirmation/cancel, unsupported language, exact replacement/deletions, preview invalidation, import failure/race, no writes during loading    |
| Save integration | Fresh challenge saved without manual content edits; stored template/tests refs and official baseline correspond to loaded files                                       |
| Student attempt  | New attempt can start; private tests/reference code do not leak; a genuine solution can meet the mandatory conditions                                                 |
| Isolation        | Ordinary fixture content and action behavior unchanged; no new rubric or save restrictions for other types                                                            |

Execute the **same fixture bytes returned by the frontend builder**, not a hand-maintained Java copy that can drift. Prefer existing fixture execution tooling; if absent, propose one bounded verification harness that exports the files to a verified scratch directory, overlays private tests as the real runtime does and runs the supported toolchain. Never modify a teacher repository, delete computed unverified paths or package reference solutions in production frontend assets. A string assertion saying "baseline valid" is not execution proof.

Do not execute the full application build locally (`ng build` is forbidden). Focused application tests and sample-project Maven/JUnit execution are distinct checks. Real Sandbox execution remains necessary to demonstrate the deployed contract; a local simulation is not proof of compilation or official baseline readiness.

## Increment plan using checkpoint-handoff

All increments below are **Pending**. No parallel agent work is authorized.

### 0. Reconcile state and characterize the existing action — Verified OK

- Read this plan, repository instructions and the checkpoint skill; record current HEAD/status in both worktrees and preserve preexisting work.
- Trace action callers, type/language/read-only gating, existing sample tests, preview invalidation and both save lifecycles. Refresh current relevant contracts and run read-only TPI readiness when implementation/integration work is authorized.
- Record the actual Java/Maven/Sandbox layout, grading schema and analyzer checks; identify how to execute exact fixture bytes.
- Done-condition: known save prerequisites and a test/execution path for both types; ordinary behavior characterized. No production changes.

### 1. Bug-fixing fixture with executable proof — Verified OK

- Add the dedicated builder/tests without connecting the toolbar yet.
- Execute the starter and instructor-only reference against the same tests; verify private failure identity, visible/private passing cases, compilation and no skipped tests. Validate the grading manifest with current backend behavior.
- Done-condition: exact expected outcomes and log paths recorded; loaded output excludes the reference solution. No ordinary fixture changes.
- Checkpoint: isolated, verified fixture. Next: increment 2.

### 2. Refactoring fixture with achievable policy — Verified OK

- Add its builder/tests, still isolated from the toolbar.
- Execute starter/regression tests, parse policy and grading manifest, measure actual baseline/reference metrics and prove improvement within declared limits. Keep rubric selections unchanged.
- Done-condition: starter can become READY and a real reference refactoring can satisfy the policy; counts/metrics/checks logged. No solution shipped.
- Checkpoint: both complete fixtures proven independently. Next: increment 3.

### 3. Wire the existing action by type — Verified OK

- Reuse `requestSampleLoad`, `loadSample`, confirmation and draft persistence; select the dedicated builder/main path only for the two target Java types.
- Preserve ordinary action output; replace refactoring's unconditional generic-policy append with the complete typed fixture path. Audit both types' invalidation, save-operation reset, deletions, locked states and async identity guards.
- Tests: correct type/main file, ordinary equivalence, no cross-type manifest pollution, no confirmation side effects on cancel, repeated loads, pending save, type/challenge switch during import, edited draft during import, import rejection.
- Done-condition: focused editor/service tests pass and sample loading performs no HTTP save/commit or fake baseline mutation.
- Checkpoint: complete local editor behavior. Next: increment 4.

### 4. Prove direct save and resolve scoped lifecycle gaps — Blocked

- Load each fixture on a fresh owned challenge and use the existing save operation with healthy test infrastructure.
- Assert validation/polling/commit/ref binding, deletion of old files, retries/conflicts, invalid content rejection and final official baseline readiness. Verify no repeated submission from polling and no stale preview reuse.
- Only if increment 0 found a blocking orchestration gap: implement the smallest target-only fix with a failing integration test first. Otherwise this increment adds verification, not new runtime code.
- Done-condition: sample -> Save succeeds without edits or manual test repair; actual persisted refs/baseline match. Ordinary save controls remain unchanged.
- Checkpoint: end-to-end authoring behavior. Next: increment 5.

### 5. Copy and accessible feedback — Verified OK

- Reuse the same button/tooltip/modal. Explain type-specific expected behavior only where current copy is misleading, with es/en/pt parity; distinguish intentional bug-detection failures from failed execution.
- Do not label content "validated" before backend execution. Preserve keyboard access, translated accessible labels, focus restoration and dirty-state messaging. Use current UI-kit controls/tokens; read design/Impeccable guidance before UI edits.
- Done-condition: no new screen/control system; relevant component/i18n tests and focused lint/format pass; ordinary copy/behavior unchanged unless a neutral wording correction is justified.
- Checkpoint: reviewable teacher flow. Next: increment 6.

### 6. Runtime and regression acceptance — Blocked

- Run supported real-runtime teacher save/preview and student attempt cases for both types, including replacing an existing tree. Keep credential/query/tenant contracts unchanged.
- Run ordinary Java sample controls and unsupported language controls. Confirm loaded test files are only visible to authorized teacher authoring; private tests/reference solutions do not reach student content.
- Record exact image/profile/toolchain versions, commands, counts, test names where safe, resulting snapshot refs and baseline status without secrets/private payloads.
- Full frontend/backend verify and integration stack checks only with current authorization. Record inherited failures separately, fix new failures, never bypass hooks or claim failed checks passed.
- Done-condition: acceptance matrix supported by evidence, no sample-specific workaround for infrastructure failure, remaining limitations explicit. No automatic commit/push/PR/deploy.

## Checkpoint protocol and resume template

Use [checkpoint-handoff](../.claude/skills/checkpoint-handoff/SKILL.md). This plan is the initial checkpoint. Before implementing, mark one increment In progress and append a compact execution entry:

```markdown
### <number/name> — In progress

- Agent/date, worktree, branch, HEAD:
- Goal/done-condition:
- Files/components in play:
- Authorized now:
- Commands -> actual results/counts/logs:
- Not checked / failed attempts / blockers:
- Next single action:
```

Use the skill's statuses: `Pending`, `In progress`, `Implemented, unverified`, `Verified OK`, `Verified with errors`, `Blocked`. Written fixtures are not "valid" until their required execution checks pass. Update the entry immediately after each increment. No new increment until the previous one has a verifiable checkpoint; unfinished work remains isolated rather than half-wired.

On interruption, compare real diffs/status/logs with the last checkpoint. Preserve preexisting/untracked files and TEMP worktrees. Stop on unknown overlapping edits and ask about them. A handoff document is not a code backup; commits require separate authorization and normal hooks. Do not wait until the last tokens to write the handoff, since there is no guaranteed cleanup turn after quota exhaustion.

### Initial execution entry — Pending

- Agent/date: Codex, 2026-11-02.
- Completed: read-only code investigation and this plan; no feature implementation.
- Checks: no application tests, sample execution, real Sandbox or full verify run in this planning pass.
- Next single action: after implementation authorization, increment 0: trace and record the current sample/save flows and executable fixture verification path.

Resume prompt:

> Read `docs/typed-challenge-samples-plan.md`, `.claude/skills/checkpoint-handoff/SKILL.md` and repository instructions. Reconcile both worktrees with the checkpoint and preserve existing work. Only if implementation is now authorized, start increment 0. Reuse the sample button and ordinary fixture unchanged; specialize Java BUG_FIXING and REFACTORING. Prove the supplied baselines through execution without bypassing backend validation. No full verify, commit, push, PR or deploy without current authorization.

## Execution log

### 0. Reconcile state and characterize the existing action — Verified OK (2026-11-02)

- Agent/date, worktree, branch, HEAD: Claude, 2026-11-02, FE `New-types-of-challenges`, new local branch `feature/typed-challenge-samples` (no upstream) cut from `origin/develop` `f5b8376a0`. Backend worktree `tpi-preview-snapshot-transaction` still on `feature/bug-fixing-refactoring-rubrics` `ba57121d0` (PR #418 merged; branch 165 commits behind develop; untouched, no backend change planned yet).
- Reconciliation: both HEADs matched the plan checkpoint. `develop` now contains the sample action, `mandatory-conditions.ts` and the rubric panel (PR #2049 was merged), so every path was re-checked against develop. The four untracked docs in `docs/` are preserved.
- Authorized now (user, 2026-11-02): implement this plan using checkpoint-handoff; focused tests only. NOT authorized: full verify, commit, push, PR, deploy. Never bypass hooks, never `ng build`.
- Findings (paths relative to `src/app/features/challenges/practical-challenges/`):
  - Action: `requestSampleLoad()` returns when `saving()` or not `sampleAvailable()` (`language().code === 'JAVA'`, no type check) and opens `GenericConfirmModal` when `draftFiles().length > 0 || isDirty()`. `loadSample()` lazy-imports the fixture, replaces `draftFiles` as a whole, resets tabs and selection, calls `persistDraft()` and selects `SAMPLE_CHALLENGE_MAIN_PATH`. For `isRefactoring()` it appends the generic `REFACTORING_POLICY_TEMPLATE` and calls `service.clearRefactoringPreview()`. Nothing is saved. Type dispatch exists only through `isBugFixing()` / `isRefactoring()` (exact `ChallengeType` match on the loaded challenge).
  - Gaps to close in increment 3: after the lazy `import()` the code re-checks only `saving()`, not the challenge identity or edits made while loading; no read-only/locked check besides `saving()` (the button is also `[disabled]="saving()"`).
  - Existing tests: `data-access/sample-challenge.fixture.spec.ts`; in `pages/template-authoring-v2-page/template-authoring-v2-page.component.spec.ts` the case 'adds the refactoring policy when the sample is loaded' (~line 3155) and the describe 'sample challenge button' (~line 5867: offered for Java, confirm/cancel, not offered outside Java).
  - Save lifecycle, same for both types: `saveOnCurrentBaseline` (reads template refs) then `sendTemplateSync` = `service.syncTemplate(files, deletedPaths, message)`, deletions computed against `baseline()`. After success `completeSave`: bug fixing runs `awaitNewBaseline(commitSha)`; refactoring runs `awaitNewRefactoringBaseline(commitSha)` and `clearRefactoringPreview()`. Bug fixing shows 'validatingSave' while the backend validates the exact request before writing. By design no extra manual preview click is needed and the official baseline is read after the commit. No type-scoped orchestration gap found yet (to be proven in increment 4).
  - Backend contracts (read only): private test classes are the files under `tests/src/test/java/` (`DraftSnapshot`); `tests/grading.yml` selects them by class; `DraftPreviewVerdict`: no private test executed is INVALID, only visible failures is INVALID, a failing private test is READY; `RefactoringPolicyParser` needs `schema_version`, `type: REFACTORING`, `require_all_regression_tests_pass: true`, `maintainability.require_improvement: true`, `complexity.min_improvement_pct`, `style.max_regression_pct`; `RefactoringAnalyzer` is a local component (no Sandbox) over `RefactoringSourceSet.analysisFiles` with the rubric style checks, so metrics can be measured locally.
  - Ordinary sample (library): 16 files, Java 21/Maven/JUnit 5.11.0, private tests under `tests/src/test/java/ar/edu/utn/hidden`, `tests/grading.yml` with four suites. Executed with the real bytes: 26 tests, 0 failures, 0 skipped (hidden 7+10+4+4, visible 1+1). So it is NOT a valid bug-fixing starter (no failing private test), as the plan states.
- Execution path for exact bytes: scratchpad script `export-fixture.mjs` (outside the repo) evaluates a builder, writes its files to a scratch dir, overlays `tests/src/test/java` onto `src/test/java` and `mvn -B -q test` runs them (Maven Central reachable; junit 5.11.0 and surefire 3.5.2 downloaded). Refactoring metrics: a throwaway harness over the backend `RefactoringAnalyzer` (to build in increment 2, not committed).
- Commands -> results: `git switch -c feature/typed-challenge-samples --no-track origin/develop` OK; `package.json` only gained scripts (no dependency change); `node export-fixture.mjs ... buildSampleChallenge` exported 16 files; `mvn -B -q test` exit 0 (log: scratchpad `work/ordinary.log`).
- Not checked: TPI readiness script (not needed until integration work); real Sandbox.
- Next single action: increment 1, bug-fixing fixture (mark In progress first).

### 1. Bug-fixing fixture with executable proof — Verified OK (2026-11-02)

- Agent/date, worktree, branch, HEAD: Claude, 2026-11-02, FE `New-types-of-challenges`, `feature/typed-challenge-samples`, `f5b8376a0` (+ uncommitted new files only). Backend worktree untouched (a throwaway probe test was created there and deleted; `git status` clean afterwards).
- Goal/done-condition: dedicated builder, isolated from the toolbar, proven by executing its exact bytes. Met.
- Files (all new, uncommitted): `data-access/sample-java-scaffold.ts` (shared pom, `.gitignore`, `sampleLines`), `data-access/sample-bug-fixing.fixture.ts` (`buildBugFixingSample(readme)`, `BUG_FIXING_SAMPLE_MAIN_PATH`), `data-access/sample-bug-fixing.fixture.spec.ts`; i18n key `practicalAuthoringV2.loadSample.bugFixingReadme` in es/en/pt (3 lines each). Untouched: `sample-challenge.fixture.ts`, the page component.
- Design decisions:
  - Domain: shipping cost in integer cents. Seeded defect: `qualifiesForFreeShipping` uses `>` instead of `>=` at the 5000-cent threshold. Reference fix is one character and lives only outside the repo (scratchpad).
  - The README is user-facing copy, so it is NOT hardcoded: the builder takes the already translated text (`readme` parameter) from the dictionaries; the `check:i18n` hook rejected hand-written Spanish in the fixture. The page (increment 3) must pass `i18n.t('practicalAuthoringV2.loadSample.bugFixingReadme')`.
  - Style precedent from the existing spec, applied: no UPPER_SNAKE constants and no block comments in the Java (the platform style analyzer flags them), so an untouched starter starts without style findings caused by the sample.
  - Files (9): README.md, pom.xml, .gitignore, `src/main/java/ar/edu/utn/Main.java`, `.../shipping/ShippingCalculator.java`, visible `ShippingCalculatorVisibleTest`, `tests/grading.yml` (2 suites, 40+60 points, same schema and values as the ordinary sample), private `ShippingBoundaryTest` and `ShippingRulesTest`.
- Commands -> results (Maven 3.9.16, JDK 21.0.11; scratchpad `export-typed.mjs` transpiles the real TS builder, `prove-bugfix.sh` runs the three variants; logs in scratchpad `work/bugfix-*.log`):
  - Starter: compiles (0 compilation errors); visible 2/2 pass; private `ShippingRulesTest` 5/5 pass; private `ShippingBoundaryTest` 3 run, 2 fail (`aCartExactlyAtTheThresholdShipsForFree`, `expressAtTheThresholdPaysOnlyTheSurcharge`) and 1 passes; 0 skipped. `mvn` exit 1 by design (the seeded bug).
  - Reference fix (one comparison): all 10 pass, exit 0 (a genuine solution is accepted).
  - Regression mutation (bug fixed AND an unrelated rule broken, express surcharge dropped on free carts): 3 private tests fail (`expressAtTheThresholdPaysOnlyTheSurcharge`, `expressOnALargeCartPaysOnlyTheSurcharge`, `aVeryLargeCartDoesNotOverflow`), so the regression tests protect the previously passing behavior.
  - Backend rules on the real files and results (throwaway `SampleFixtureProbeTest`, deleted): `DraftSnapshot.of` -> private classes `[ShippingBoundaryTest, ShippingRulesTest]`, visible `[ShippingCalculatorVisibleTest]`, hidden = grading.yml + 2 test classes; `DraftPreviewVerdict` on the starter run -> READY (failing = the 2 boundary tests, 8 passing); on the reference run used as "original code" -> INVALID "Every test passes with the original code, so none of them detects the bug".
  - `npx ng test --no-watch --include=.../sample-bug-fixing.fixture.spec.ts` -> 12/12 pass. `npm run check:fast` OK (eslint, prettier, ui-kit, i18n).
- Not checked / limits:
  - `tests/grading.yml` is validated by the **Sandbox service**, not by this backend (`LocalDraftGradingValidator` only simulates it locally). Its schema was copied from the ordinary sample that the real system accepts; real acceptance is only provable in increments 4 and 6 with the real Sandbox.
  - No real Sandbox, Git or save was exercised. The toolbar is not wired.
- Next single action: increment 2, refactoring fixture (mark In progress first).

### 2. Refactoring fixture with achievable policy — Verified OK (2026-11-02)

- Agent/date, worktree, branch, HEAD: Claude, 2026-11-02, FE `New-types-of-challenges`, `feature/typed-challenge-samples`, `f5b8376a0` (+ uncommitted new files from increments 1-2). Backend worktree: a throwaway probe test was created and deleted (`git status` clean).
- Goal/done-condition: dedicated builder isolated from the toolbar; starter passes every test with 0 skipped and has analyzable metrics; the policy parses with the real parser; a real reference refactoring meets the thresholds measured with the real analyzer; a behavior change fails a regression test. Met.
- Files (new, uncommitted): `data-access/sample-refactoring.fixture.ts` (`buildRefactoringSample(readme)`, `REFACTORING_SAMPLE_MAIN_PATH`, `REFACTORING_SAMPLE_POLICY_PATH`) and `sample-refactoring.fixture.spec.ts`; i18n key `practicalAuthoringV2.loadSample.refactoringReadme` in es/en/pt (4 lines each, next to `bugFixingReadme`). Reuses `sample-java-scaffold.ts`. Untouched: ordinary fixture, page.
- Design: ticket price table in integer cents (category by age with the student flag decided after age, weekend surcharge, member discount). The starter is correct but repeats the whole decision tree per category (nesting 5, cyclomatic 9). Same conventions as increment 1: README passed in already translated, no UPPER_SNAKE constants, no block comments. Files (10): README.md, pom.xml, .gitignore, `Main.java`, `tickets/TicketPricer.java`, visible `TicketPricerVisibleTest` (2 tests), `tests/grading.yml` (2 suites, 70+30), `tests/refactoring.yml`, private `TicketPriceTableTest` (4 tests, 16 prices) and `TicketCategoryRulesTest` (5 tests: age boundaries 11/12 and 64/65, age before student flag, newborn, negative age). The bug-fixing sample has no refactoring manifest and this one has no shipping code (spec asserts both).
- Policy (`tests/refactoring.yml`): `min_improvement_pct: 25`, `max_regression_pct: 0`, chosen after measuring (below), not the generic template's 10.
- Commands -> results (Maven 3.9.16, JDK 21.0.11; scratchpad `export-typed.mjs`, logs in `work/refactor-*.log`; the throwaway probe used the backend `RefactoringAnalyzer(new StaticAnalyzerRegistry())`, `RefactoringComparison` and `analyzer.policy`):
  - Starter: compiles; 11 tests pass (visible 2, private 4 + 5), 0 skipped, 0 failures, `mvn` exit 0.
  - Backend parser: policy -> `RefactoringPolicy[minComplexityImprovementPct=25, maxStyleRegressionPct=0]`.
  - Starter metrics: complexityScore 12.00, styleScore 92.00, cyclomatic 9, nesting 5, 2 complexity findings, 1 style finding.
  - Reference refactoring (small private helpers, scratchpad only): 11/11 pass; complexityScore 84.02, styleScore 100.00, cyclomatic 2, nesting 1, 0 findings -> complexity improvement +600.17 %, style regression -8.70 % (an improvement): meets 25 % / 0 %.
  - Lazy refactoring (member branches folded into one final `if`, structure otherwise kept): 11/11 pass; complexityScore 41.00, style 92.00 -> +241.67 % / 0.00 %: also meets the policy. A no-op (the starter itself) is 0 % and fails the 25 % threshold by definition.
  - Behavior mutations of the reference: weekend surcharge 100 -> 150 fails `TicketPriceTableTest.childPrices` and `seniorPrices`; `age >= 65` -> `age > 65` fails `TicketCategoryRulesTest.theSeniorCategoryStartsAtSixtyFive`.
  - `npx ng test --no-watch` on the three fixture specs (refactoring, bug fixing, the ordinary one unchanged) -> 35/35 pass. `npm run check:fast` OK. Re-exported bytes of both new builders are identical after Prettier.
- Not checked / limits: same as increment 1 (`tests/grading.yml` acceptance is the Sandbox service's; no real Sandbox/save). The metrics were measured with the default style checks (`StyleCheck.defaults()`); a teacher rubric with other selected style checks can change the baseline (increment 3/5 should report that precisely rather than claim validity). The threshold 25 % is deliberately lenient given a starter score of 12; raise it only with the teacher's agreement.
- Next single action: increment 3, wire the existing action by type (mark In progress first).

### 3. Wire the existing action by type — Verified OK (2026-11-02)

- Agent/date, worktree, branch, HEAD: Claude, 2026-11-02, FE `New-types-of-challenges`, `feature/typed-challenge-samples`, `f5b8376a0` (+ uncommitted files of increments 1-3).
- Goal/done-condition: `loadSample()` dispatches by type, ordinary output unchanged, refactoring's generic-policy append replaced by the typed fixture, async gaps closed, focused tests pass, no HTTP save/commit. Met.
- Files: `pages/template-authoring-v2-page/template-authoring-v2-page.component.ts` and its spec; i18n key `practicalAuthoringV2.loadSample.error` in es/en/pt.
- What changed in the page:
  - `sampleKind` (computed from the exact `isBugFixing()` / `isRefactoring()` match, never from a title or file name): bug fixing and refactoring get their own fixture (lazy imports, README taken from `practicalAuthoringV2.loadSample.bugFixingReadme` / `refactoringReadme`); any other Java challenge keeps the library sample byte for byte. The unconditional generic policy append is gone (the typed refactoring fixture ships its own `tests/refactoring.yml`); the now unused `REFACTORING_POLICY_TEMPLATE` import was removed.
  - `loadSample()` returns early when saving, when the sample is not available (not Java, also when called directly) or when a load is already in flight (`sampleLoading`). It captures the challenge id, the kind and the draft array before the import and applies the sample only if all three are unchanged afterwards (edits during the import, or a switch to another challenge, leave the draft alone). A failure while building the sample leaves the draft intact and sets `saveError` to the new translated message.
  - `applySample()` keeps the previous replacement steps (whole-draft replace, tabs and selection reset, `persistDraft()`, main file opened). Only the refactoring kind calls `clearRefactoringPreview()`; the bug-fixing preview is already marked outdated by its snapshot fingerprint when the draft changes.
  - No read-only/locked state exists in the page besides `saving()`: the route requires `authorChallenges` and every other edit method behaves the same, so none was added; saving keeps its own gates (`saveBlockedKey`, etc.).
- Commands -> results:
  - `npx ng test --no-watch --include=.../template-authoring-v2-page.component.spec.ts --filter sample` -> 18 passed (6 existing sample cases + 12 new in 'typed sample challenges': typed bug-fixing load with translated README and main file, typed refactoring load with policy and preview reset, ordinary library sample unchanged with no policy and no preview reset, no cross-type manifests or code, repeated loads replace instead of append, cancel on a typed challenge keeps everything, ignored while saving, ignored outside Java even when called directly, double call applied once, edit during load kept, challenge switch during load, import failure with message). No test calls `syncTemplate`.
  - Mutation check: removing the "draft unchanged" guard makes the edit-during-load test fail (1 failed, 17 passed); guard restored.
  - Whole page spec: 361/361 pass. `npm run check:fast` OK.
- Not checked / limits: the challenge-switch test also passes because the page reseeds the draft on a switch, so it does not isolate the identity guard by itself; the edit-during-load test is the one that proves the draft guard. Copy shown to the teacher is unchanged (increment 5). `ui:review` not run: no template or CSS changed yet.
- Next single action: increment 4 needs a real runtime (see below); do increment 5 (copy) first and record increment 4 as Blocked until a runtime is available.

### 4. Prove direct save and resolve scoped lifecycle gaps — Blocked (2026-11-02)

- Reason: the done-condition needs a real runtime that this session does not have: a fresh owned challenge saved through the gateway, the real Sandbox claiming the draft validation and the baseline job, a configured Git organization and healthy scopes. Local code cannot stand in for it (`LocalDraftGradingValidator` only simulates the manifest check; a mock server cannot produce an official baseline). Nothing was faked.
- What is already known without it (increment 0): both types use the same `syncTemplate` path; bug fixing validates the exact request before the write and both poll the official baseline after the commit; no type-scoped orchestration gap was found by reading, which still has to be proven end to end.
- Unblock: a teacher session on a healthy stack (the TPI readiness script, then the steps of increment 6) or explicit authorization to use one. No code change is pending for this increment.

### 5. Copy and accessible feedback — Verified OK (2026-11-02)

- Agent/date, worktree, branch, HEAD: Claude, 2026-11-02, FE `New-types-of-challenges`, `feature/typed-challenge-samples`, `f5b8376a0` (+ uncommitted files of increments 1-5).
- Goal/done-condition: same button, tooltip and `GenericConfirmModal`; tooltip and confirmation say what the typed sample is, es/en/pt parity, nothing labelled validated, keyboard/accessible name unchanged, ordinary copy unchanged. Met.
- Files: page component (two computed keys, `sampleTooltipKey` and `sampleConfirmMessageKey`, bound where `tooltip` and `confirmMessage` were) and spec; i18n keys `tooltipBugFixing`, `tooltipRefactoring`, `confirmMessageBugFixing`, `confirmMessageRefactoring` in es/en/pt under `practicalAuthoringV2.loadSample`. No new control, no template structure, no CSS.
- Copy: the bug-fixing texts say the starter has a defect that a private test detects on purpose; the refactoring texts say the starter works and the policy in `tests/refactoring.yml` measures the improvement; both confirmations keep "nothing is saved until you press Save". Ordinary challenges keep the previous `tooltip` and `confirmMessage`. The accessible name (`aria-label`) is the same for every kind.
- Commands -> results:
  - `npx ng test --no-watch --include=.../template-authoring-v2-page.component.spec.ts --filter sample` -> 21 passed (18 + 3 copy cases: tooltip per kind with unchanged `aria-label`, confirmation text per kind, no "valid*" wording). Whole page spec: 364/364. `npm run check:fast` OK (includes i18n parity).
  - Real browser (Chrome via Playwright against the mock; script `browser-sample.mjs`, screenshots `shots/e1-*`, `e2-*` in the scratchpad), teacher session on `demo-bugfix-valid` with the type forced by response interception (the mock was running with the launch profile, whose handler answers every id with an ordinary challenge): BUG_FIXING -> specific tooltip and confirmation, tree replaced by `shipping/ShippingCalculator.java` + `.gitignore` + visible and hidden tests, library files gone; REFACTORING -> `tickets/TicketPricer.java`; ordinary type (no forcing) -> library sample and the previous copy. No non-GET request to `/api/practical-challenge/` during any of the three flows (no save, no commit). No page errors.
  - `npm run ui:review:pr`: no blockers; one suggestion UI-058 ("`title` as help, use `<generic-tooltip>`") on the touched tooltip line.
- Decision on UI-058: kept `title` on purpose. Every sibling button of that explorer toolbar uses `title`, the plan asks to reuse the same control, and moving one button into a `generic-tooltip` wrapper would change the toolbar layout without a visual check of the whole bar. The essential explanation is also in the confirmation (an accessible alertdialog) and in the README, so it does not depend on the tooltip. Follow-up (not done): move the whole toolbar to `generic-tooltip` as one change.
- Not checked: keyboard walk and screen reader on the new texts (the control, `aria-label` and modal are unchanged and covered by the existing tests, but focus restoration after the modal was not re-verified in the browser); unlabelled `title` text on touch devices.
- Next single action: increments 4 and 6 need a healthy real stack. Nothing else is pending in code.

### 6. Runtime and regression acceptance — Blocked (2026-11-02)

- Reason: same as increment 4. It needs a real teacher session and a student attempt on a stack with the gateway, Git configured, Sandbox workers claiming jobs and the Courses scopes. Not available here; no simulation is offered as evidence.
- Evidence that does exist (local only): increments 1-3 and 5 above. Ordinary sample and unsupported-language controls are covered by the page spec (library sample byte for byte, no action outside Java).
- Steps to run when a stack is available (record versions, commands, counts, refs, baseline status; no secrets): (1) run the TPI readiness check; (2) create a fresh Java BUG_FIXING challenge, load the sample, save without editing, confirm the saved refs, then the official baseline READY with the 2 failing private tests; (3) same for REFACTORING (baseline READY with metrics 12.00 / 92.00 as measured locally); (4) replace an existing tree and confirm the deletions are committed; (5) start a student attempt on each and check that `tests/` and the reference solutions do not appear in student content; (6) apply the reference fix / reference refactoring (scratchpad copies, instructor-only) in an attempt and confirm it meets the mandatory conditions; (7) run an ordinary Java challenge sample and an unsupported-language challenge as controls.
- Full frontend/backend verify and integration checks were not authorized and were not run.

### 4/6 follow-up: real runtime (teacher) — Verified OK for the main flow (2026-11-03)

- Source: the user ran the local front (mesh stack, branch `feature/typed-challenge-samples`, uncommitted) against the real platform, with screenshots. Not independently reproduced by the agent.
- BUG_FIXING: sample loaded, saved without edits; toast "the tests detect the bug: 6 pass, 2 must be fixed by the student". Matches the local expectation (8 private tests, 2 failing).
- REFACTORING: sample loaded, saved; toast "starter is valid, 9 regression tests pass, metrics frozen as baseline, attempts enabled".
- Not run: student attempt, replacing an existing tree, ordinary-sample and unsupported-language controls, deletions committed (steps 4-7 of the manual script).
- Finding: in REFACTORING the "Probar el borrador" button stayed disabled until something was saved (disabled on `refactoringBaselineNotRun` / `refactoringBaselineStale`), although the action runs on the editor files. Fixed in the page template: those two conditions removed; still disabled while loading, pending, running, forbidden or without permission. Page spec updated (2 tests now expect enabled): 364/364 pass; prettier OK; eslint 0 errors. Not verified in the real browser yet.

### 4/6 follow-up 2: user report (2026-11-04) — Verified with errors / Open

- Source: user report with one screenshot, not reproduced by the agent.
- Replacing a saved tree with the sample works (user confirmed).
- Java + Angular challenge (language JAVA, `frontendKind=ANGULAR`, the only other combination the selector offers): the typed sample loads (it only checks `language().code === 'JAVA'`) but "Probar el borrador" ends in an execution failure. The sample replaces the whole draft with a Java-only tree, so the `frontend/` project the composition expects is gone. Exact toast text and challenge type not yet known. Not fixed.
- Student view: the challenge node shows "Bloqueado" although the node rule is "open on entering the unit". The state comes from `studentNodeState` (section-resources-container): `node.available === false`, `node.challengeUnavailable`, progress status `locked`, node missing from the student's progress, a failed progress read, or an unmet saved rule. The first four come from the Roadmap backend, not from this change. Reported by other people testing a local front against the mesh. Cause not identified; needs the student's progress/unit responses.
- Not touched by this feature: no file of the roadmap/courses areas was changed.

### 4/6 follow-up 3: user report with screenshots (2026-11-04) — Verified OK locally, runtime pending

- Student runtime (user report, not reproduced): BUG_FIXING attempt shows the right files (visible test only, no `tests/`), the reference fix (`>=`) scored 100/100 Aprobado. REFACTORING attempt shows the right files; a partial flatten of `TicketPricer` scored 98/100 Aprobado (breakdown of the 2 missing points not seen).
- Java + Angular BUG_FIXING: draft preview ran (6 pass, 2 fail, "Borrador: Válido"), but saving failed ("falta contenido obligatorio") because the sample replaced the whole draft and marked every `frontend/` file as deleted.
- Fix: `applySample` keeps the existing `frontend/` files when the challenge has a frontend (`frontendKind` not none), for every sample kind; no frontend folder is invented when there is none. Page spec 366/366 (2 new tests: Java+Angular keeps frontend for the three kinds and on repeated loads; no frontend challenge drops it). prettier OK, eslint 0 errors. Not re-checked in the real browser/save.
- Not covered: Spring Boot samples (user suspects they do not work; no detail yet); inconsistent challenge-type selector (user: "later"); the "Bloqueado" student state (Roadmap, see follow-up 2).

### 4/6 follow-up 4: Java + Angular BUG_FIXING on the real runtime (2026-11-04) — Verified OK for bug fixing (user report)

- After the `frontend/` preservation fix, the user loaded the sample on a Java + Angular bug-fixing challenge, saved and got the official baseline "Validación guardada: Válido" (6 pass, 2 for the student to fix). `frontend/` stayed in the tree. A student opened the attempt with the Angular project and only the Java part is evaluated (no Angular tests exist).
- Roadmap "Bloqueado" was a node configuration in Roadmap, not this change.
- Refactoring + Angular: not tried (the selector only offered Java for refactoring). Still unproven.
- Unreviewed: whether a student's submission on a Java + Angular challenge was scored (only the opening was reported).

## Open issue (documented, NOT fixed, 2026-11-04): Spring Boot templates and the sample action

Source: user report with 3 screenshots on a Java challenge of type BUG_FIXING with the Spring Boot technology. Not reproduced by the agent; no code was changed for this. Decision pending: same PR or another one.

1. Starting state: while the banner says "Creando el repositorio en GitHub…" the editor shows the plain Java starter (`src/main/java/ar/edu/utn/Main.java`, `tests/`, `.gitignore`, `pom.xml`, `README.md`) and "Guardar cambios" is disabled.
2. After the repository is created, the tree changes to the Spring Boot template: `components/api/` (`src/`, `examples/`, `pom.xml`, `.gitignore`, `README.md`), `tests/reference/ar/edu/utn/student/StudentService.java`, `tests/src/test/java/ar/edu/utn/hidden/StudentPrefixHiddenTest.java`, `tests/grading.yml`. The Java source and the private test live under `components/api/`, not at the repository root.
3. With that template untouched, "Probar el borrador" fails with: "No se pudo probar el borrador porque hay tests fuera de las carpetas admitidas. Revisá las carpetas de tests del lenguaje del desafío y volvé a probar el borrador." Banner title: "No se pudo completar la validación". This is independent of the sample action (nothing was loaded yet). Hypothesis, unverified: the preview validates the private-test location against the plain Java layout (`tests/src/test/java/`), while the Spring Boot template keeps its code under `components/api/`.
4. After "Cargar desafío de ejemplo" on that tree: the Java sample (root `src/`, `pom.xml`, `.gitignore`, `README.md`, tests under `tests/src/test/java/.../hidden/`) is added at the root; the template's `components/api/.gitignore`, `pom.xml`, `README.md` and `StudentPrefixHiddenTest.java` show as deleted; `components/api/src`, `components/api/examples` and `tests/reference` are collapsed folders (their state was not visible). The same draft-preview error remains. Hypothesis: the sample is a plain Java layout and does not belong in a Spring Boot (composed) challenge.
5. User suspicion, unconfirmed: loading the sample before the template has finished loading breaks the draft further. Not tested; the page applies the sample only if the draft array is unchanged after the import, and a late template seed was not examined.
6. Open questions: which component layout the Spring Boot template uses and what the backend preview considers an admitted tests folder; whether the typed samples should be offered at all for challenges whose technology is not plain Java (same family as the Java + Angular case, which is now solved by keeping `frontend/`); whether the action must wait or stay disabled until the template is loaded.
7. Next single action (when scheduled): reproduce with the Spring Boot technology on the local mesh front and read the preview request/response, before choosing a fix.

### Spring Boot, update (2026-11-04): template tree and a code-backed cause for the preview error (still NOT fixed)

- Expanded template (user screenshot): `components/api/{.gitignore, pom.xml, README.md, examples/EXAMPLES.md, examples/src/main/java/.../example, src/main/java/ar/edu/utn/{Application.java, student/{Student,StudentController,StudentService}.java}, src/main/resources/application.properties, src/test/java/ar/edu/utn/visible/StudentServiceVisibleTest.java}` and `tests/{reference/ar/edu/utn/student/StudentService.java, src/test/java/ar/edu/utn/hidden/StudentPrefixHiddenTest.java, grading.yml}`.
- Read-only finding in the backend worktree (no change made): `bugfix/domain/DraftSnapshot.misplacedTests()` lists every Java test path that does not start with `src/test/java/` or `tests/src/test/java/`, and `BugFixPreviewService` (line ~188) turns that list into "Test sources outside the canonical test trees". The Spring Boot template's visible test sits at `components/api/src/test/java/...`, so it is reported as misplaced even when untouched. This matches the error seen before loading any sample. The private test is at an accepted path.
- Consequence for the sample action on this tree: the Java sample adds a root `src/test/java/...` but the template's `components/api/src/test/java/...` file stays (not shown in the screenshot after loading), so the same error stays.
- Not verified at runtime: that this is the only cause, and what the saved-baseline run does with a composed (`components/api`) layout. The refactoring path was not checked for the same rule.
- Likely fix families (not chosen, not started): the backend accepts the component roots of a composition; or the template puts its visible test under a root the preview accepts; or the typed samples are not offered for non-plain-Java layouts.

## Requirement to plan later (recorded 2026-11-04, from the user; NOT designed, NOT started)

Scope: BUG_FIXING and REFACTORING challenges on the Spring Boot technology. A plan has to be written from this text before any work. Wording kept as the user gave it:

1. **Initial template.** When a BUG_FIXING or a REFACTORING Spring Boot challenge is created and its template loads, the starting content must be an _empty_ Spring Boot template that **compiles**. Its baseline may come out INVALID at most (it must never fail to run or be rejected before running).
2. **"Cargar desafío de ejemplo" button.** On a Spring Boot challenge, the action must load a **valid** Spring Boot template: for BUG_FIXING a starter that the platform accepts (as the plain Java sample does today: private test failing on purpose, baseline READY), and for REFACTORING a starter that passes its regression tests with the policy applied.

Context for the future plan (facts already recorded above, not decisions):

- Today the initial Spring Boot template fails "Probar el borrador" with "hay tests fuera de las carpetas admitidas" because its visible test sits under `components/api/src/test/java/`, a root `DraftSnapshot.misplacedTests()` does not accept (backend, read-only finding). Requirement 1 needs this to stop failing, wherever the fix belongs (backend rule, template layout, or both).
- Today the sample action only knows the plain Java layout, so on Spring Boot it adds a root `src/` tree next to `components/api/` and leaves the preview error in place. Requirement 2 needs a Spring Boot specific sample.
- The Java + Angular case is already handled by keeping `frontend/` when loading a sample; Spring Boot needs its own decision on what to keep or replace (`components/api/`, `tests/reference`, `tests/grading.yml`).
- The plain Java samples already proven (bug fixing 6 pass / 2 fail, refactoring 9 regression tests) are the reference for "valid".

Open questions for the plan: owner and repo of each part (frontend vs backend vs template repository); how the starting template is chosen for the two types; whether the refactoring path has the same test-location rule; what "compiles" must be proven with (a real Maven build of the generated tree, as done for the plain Java samples); the order of loading the sample versus the template (user suspects loading the sample before the template finishes breaks the draft, unverified); whether another PR is better than this one.

## Open issue (documented, NOT fixed, 2026-11-04): consistency of the challenge-creation selector ("Cómo se arma")

Source: user report with 5 screenshots, steps described by the user. Not reproduced by the agent and no code read for it; nothing here is a verified cause. Not part of the typed-samples change (commit `ff0b3f18b`). A plan is still to be written.

Screen: creation step "Armar ahora", card "Cómo se arma": a **Modalidad** select, the **Tecnologías** list (Java, C#, Angular, JavaScript, TypeScript as checkboxes, "Consultas SQL" as a separate radio-like option), and "Stack del backend".

1. **Choosing "Consultas SQL" locks the modality.** Ticking it sets the Modalidad select to "Completar código" by itself and the user cannot change it from there. The other technologies are disabled with "Un ejercicio de solo SQL no lleva otras tecnologías. Desmarcá SQL para elegir otras." The select only offers "Consulta SQL", "Encontrar el bug", "Completar código" and seems stuck on the first value picked. Way out found by the user: open the select, choose "Consulta SQL", untick the SQL checkbox; the select is then empty and a technology can be ticked again, which brings the select back to "Código base + tests". Expected (user): a clear way back without that detour.
2. **C# or TypeScript alone shows only 3 modalities.** With only C# or only TypeScript ticked, the Modalidad options are "Código base + tests", "Encontrar el bug" and "Completar código" (3 options). Whatever combination is chosen afterwards, the list keeps showing only those 3. The full list comes back only after ticking **Java**; any combination that keeps Java (except SQL) then shows every modality, always. So the list depends on the history of the selection, not only on the current combination.
3. **The select changes under the user.** With "Encontrar el bug" chosen on top, ticking C#, JavaScript or TypeScript switches the select to "Código base + tests" without notice, while other combinations keep the chosen modality. The user cannot tell when it will happen.

Expected behaviour stated by the user: **the modality select must never change by itself.** When a combination of modality and technology is not possible, the screen should say so directly, as it already does for other types, instead of rewriting the selection.

Questions for the plan: where the modality-by-technology rules live (frontend selector vs backend availability: `PracticalChallengeTypeAvailabilityResponse` exists in the backend and the frontend has `technology-selection.models.ts`); whether the state is derived from the current ticks or kept from earlier picks (points 1 and 2 suggest history); which modalities each technology really supports (BUG_FIXING and REFACTORING are Java-only today, see the typed-samples findings); how to show an unavailable combination (reason text, disabled option) in the same style the screen already uses; tests needed for every sequence of ticks, not only for single states.

### Review follow-up (2026-11-04): three blockers raised by an external review, all confirmed and fixed locally

1. Refactoring "Probar el borrador" sent a draft without tests. After merging `develop`, `refactoringPreviewFiles()` filtered out test files, grading and policy while the request still says `testSource: 'draft'`. Checked in the backend (my worktree and `origin/develop`): `RefactoringDraftSnapshot.of` requires `tests/grading.yml`, `tests/refactoring.yml` and a private regression test for DRAFT, so the request would be answered with 400 "The draft is missing ...". My earlier spec edit had adopted the filtered behaviour; it is reverted. The preview signature is built from the same files, so it covers tests and policy again. Note: the real-runtime preview check (9 pass, 0 fail) ran before the merge, i.e. with the complete draft.
2. The Java sample was offered over Spring Boot. `sampleAvailable` now also requires that no draft file lives under `components/` (the composed layout), for every sample kind. The action is hidden and the handler refuses.
3. No guard during provisioning. New `sampleTemplatePending`: provisioning status other than READY, a provisional snapshot as seed source, or the repository comparison in progress. It disables the button, makes `requestSampleLoad` and `loadSample` return, and is re-checked after the async import.

Tests: page spec 370/370 (4 new: complete draft restored, signature covers tests and policy, composed layout for the 3 kinds, provisioning disabled and in-flight sequence). Mutation checks: removing the composed-layout check fails its test; removing the post-import check fails the in-flight test. eslint 0 errors, prettier OK. Not re-run in the real browser after the merge.
