# Draft preview unification: continuation handoff

Updated: 2026-10-31. This document describes actual local state and the next requested increment. It is not evidence of deployment.

## User intent and operating constraints

The user wants **Try draft** for bug fixing and refactoring to execute the complete current IDE contents, including unsaved code, tests and grading configuration. Results must clearly distinguish compilation/test issues from server failures. Recovering results when a Sandbox completion event is lost is also desired.

- Do **not** run `verify` yet: the user explicitly deferred full verification until all increments are finished. Focused tests are allowed and have been used.
- Do not open a PR yet. The user wants the future PR to include several related increments.
- Only the initial transaction fix was authorized, committed and pushed. Later increments remain local; do not infer authorization for another push.
- Preserve all existing changes, including untracked files. Never use a destructive reset or overwrite the other backend checkout.
- Read installed `C:/Users/gabi-/.agents/skills/tpi-integration-readiness/SKILL.md` first for TPI work, then the applicable repository instructions and current SkillHub contracts.
- Frontend: no local `ng build`; use existing UI-kit components, i18n and signals. Read `docs/design/SKILL.md` before presentational edits. Do not bypass hooks or quality gates.

## Locations and branches

### Frontend

- Worktree: `C:/Users/gabi-/orca/workspaces/2026-PIV-TPI-FE/New-types-of-challenges`
- Branch: `412459-ANTICO/New-types-of-challenges`
- HEAD verified while writing this handoff: `454996c23`.
- Existing untracked `docs/practical-challenge-types-guidance.md` predates these increments. Preserve it; some of its support-status descriptions are older than current develop.
- Local changes: preview diagnostic mapping, tests, optional refactoring `errorCode`, translations in `es`, `en`, `pt`.
- New files: `src/app/features/challenges/practical-challenges/data-access/preview-execution-error.ts` and its spec.

### Practical backend — edit this isolated worktree

- Worktree: `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`
- Branch: `fix/preview-snapshot-transaction`
- HEAD: `4b904400b` (`fix(previews): register snapshots in independent transactions`). This commit is pushed to origin.
- Base develop at creation: `92b35ddec`.
- Repository: `2026-P4-BE/tpi-practical-challenge`.
- The worktree is in TEMP: preserve it before any cleanup. Uncommitted and untracked changes are essential.
- Original backend checkout: `C:/Users/gabi-/Desktop/Facultad/Prog-IV/TPI/TPI-real/tpi-practical-challenge`, branch `feature/tema-05-score-modular-dimensions`. It contains unrelated work/cache changes. Do not implement there.

### Sandbox reference

- Local checkout: `C:/Users/gabi-/Desktop/Facultad/Prog-IV/TPI/TPI-real/local-platform/repos/tpi-sandbox`.
- Last inspected `origin/develop`: `31ab06088a8c69c9f65bd46f367436749597f7ae`.
- No Sandbox code was changed.

## Completed increments

### 1. Snapshot transaction fix — committed and pushed

The server failed in `SandboxBugFixPreviewRunner.start()` at `recordSnapshot()` with `TransactionRequiredException: No active transaction for update or delete query`.

Dispatch runs after the request commits. Repository `@Transactional` with default REQUIRED could reuse completed transaction resources. Both `BugFixPreviewRepository.recordSnapshot` and `RefactoringPreviewRepository.recordSnapshot` now use **REQUIRES_NEW**, limited to snapshot registration; GitHub/Sandbox I/O remains outside that transaction.

Both JPA regression tests reproduced the exact failure before the fix and passed afterwards. Initial full suite: 11,859 tests, zero failures/errors, 38 skipped; coverage passed. Full verify was blocked by 26 preexisting Checkstyle violations. PMD reported 25 violations outside the fix. These results predate the later local increments and do not certify them.

This actual server failure was **not** caused by missing cohort Git configuration or Sandbox: the cohort existed, GitHub access succeeded, and execution was never submitted. Empty snapshot database columns do not prove no Git commits were created remotely, because publishing precedes registration.

### 2. Preview failure diagnostics — local, uncommitted

- Shared backend `workspace/application/PreviewFailureStage.java` defines fixed safe reasons and codes:
  - `PRACTICAL_PREVIEW_GIT_CONFIGURATION_FAILED`
  - `PRACTICAL_PREVIEW_SNAPSHOT_CREATION_FAILED`
  - `PRACTICAL_PREVIEW_SNAPSHOT_PERSISTENCE_FAILED`
  - `PRACTICAL_PREVIEW_SANDBOX_DISPATCH_FAILED`
- Both remote preview runners classify failures by stage and log `preview_id`, `challenge_id`, stage and exception. They do not put exception text in new persisted response reasons.
- Snapshot stores wrap configuration-resolution errors while retaining internal causes.
- Bug-fix error mapping recognizes the shared codes. Refactoring preview response adds snake_case `error_code` (optional `errorCode` in the frontend model).
- Frontend notice helpers map known codes to translated recovery messages; absent/unknown codes keep the generic fallback. No new layout was introduced.
- Backend: 174 focused tests passed; after final runner/mapper changes, 35 affected tests passed again. Frontend: 120 focused tests passed with direct Vitest; ESLint passed on changed TypeScript files.

### 3. Strict Sandbox Kafka tenant boundary — local, uncommitted

- New `engine/kafka/SandboxTenantValidator.java`, wired as a record interceptor in `SandboxKafkaConfiguration` before listener processing.
- For EXECUTION_COMPLETED: requires version 1, payload, envelope organization, exactly one canonical matching `organization_id` header, and matching persisted run ownership.
- Uses `SandboxOrganizationResolver.findExecutionOrganization`; for early technical results falls back to `requireOrganizationFor(correlation, executionId)`, which validates persisted baseline/preview/regrade ownership and execution claims.
- Throws a retryable exception for inconsistent context; existing retry/DLT handling applies before mutations. Other event types remain ignored. Valid duplicate handling is unchanged.
- New unit tests cover missing/malformed/duplicate/contradictory headers, foreign organization, duplicate delivery and early correlation.
- Updated valid Kafka integration fixtures to carry tenant in envelope and header, including the raw JSON fixture publication. Malformed fixtures remain malformed.
- **39 focused tests passed**, including 21 real-consumer tests with embedded Kafka. The added integration test proves a missing-header result reaches DLT, leaves the correction PARTIAL, and allows subsequent valid processing.

## Next increment — requested behavior, NOT implemented yet

**Implementation started, but no runtime behavior has been switched yet.** The first foundation is described below. Complete-draft endpoint/runner/frontend integration and bug-fix lost-event recovery remain pending.

### Implementation progress: first foundation

- Added backend `refactoring/domain/RefactoringDraftSnapshot.java` and adjacent `RefactoringDraftSnapshotTest.java`, both untracked in the isolated backend worktree.
- The new record splits a complete editor snapshot into immutable project files (including visible tests) and private `tests/` files, using the enabled language's ProjectLayout. It normalizes separators and rejects null file values, blank/unsafe/duplicate paths, missing descriptor/grading/policy and absence of a private test source. It parses the draft refactoring policy.
- This helper is **not yet wired** into request validation, persistence, local/remote runners or the frontend. It does not change actual preview execution yet.
- Focused command: `mvn.cmd -B "-Dtest=RefactoringDraftSnapshotTest" test`; **6 tests passed, zero failures/errors/skips**. Evidence: `C:/Users/gabi-/AppData/Local/Temp/refactoring-draft-snapshot.log` (2026-10-31 11:45 Argentina).
- Next: introduce explicit draft-vs-saved request semantics for refactoring, persist enough identity to reconstruct that choice, send immutable draft tests/config commits to Sandbox, handle comparison compatibility, then update frontend file capture/outdated detection. Preserve source-only clients and saved validation gates.
- Additional discovery: `LocalBugFixPreviewRunner` currently **simulates** complete draft results as READY without compilation, using `#localSimulation` case ids and an explanatory reason. Do not treat local-mode READY as proof that user code/tests compiled. This needs explicit handling in the unification work; do not copy that behavior to refactoring.
- Full verify remains deferred. No commit, push, PR or deploy was authorized for this increment.

### Current execution semantics

### Progress update: bug-fix lost-event recovery

- Local backend changes now add `BugFixPreviewRecoveryRequested` and a bounded oldest-first repository query for pending previews with a Sandbox execution id.
- `BugFixPreviewService.sweepPreviews()` runs once per minute, emits recovery requests outside a database transaction, handles individual failures, then expires remaining overdue rows in an independent transaction. At most 100 previews are selected per sweep. Existing terminal-state guards prevent late/duplicate answers from overwriting results.
- `SandboxResultListener.onBugFixPreviewRecoveryRequested()` reads the existing execution through the organization-scoped result client and completes the matching persisted preview by correlation. It does not submit a new execution. It accepts compilation results and completed test suites, leaving nonterminal/unavailable results pending until the recovery budget expires.
- Final focused run: **37 tests passed, zero failures/errors/skips**, including recovery-before-expiration ordering. Evidence: `C:/Users/gabi-/AppData/Local/Temp/bugfix-preview-recovery.log` (2026-10-31 11:52 Argentina).
- **Still pending:** connecting complete-draft refactoring to request/DTO, persistence, both runners and frontend. The button behavior is not switched. No full verify, commit, push or deployment in this increment.

Contrary to the user's observation about the deployed server, the inspected source already makes bug fixing send `test_source: draft` and the complete IDE snapshot. Refactoring still sends non-test source files and runs the saved hidden tests. Check deployed SHAs before claiming source and deployment match.

- Bug fixing: `BugFixPreviewSnapshotStore.publishDraft()` splits production/visible tests from private tests and grading configuration into immutable Git commits; `SandboxBugFixPreviewRunner` sends those draft references. `DraftSnapshot` and `DraftPreviewVerdict` are Java-oriented; do not assume they support every refactoring language.
- Refactoring: `SandboxRefactoringPreviewRunner` uses the draft source snapshot but the template's saved tests SHA. `RefactoringPreviewService` excludes test files and captures baseline/style metadata. The frontend calls `refactoringPreviewFiles()` and sends only non-test files.
- Refactoring supports Java and optionally JavaScript. Preserve both; do not introduce a Java-only shared abstraction.
- Upstream bug-fix previews expired PENDING rows after 300 seconds without fetching the Sandbox result. The local recovery increment above now reads dispatched executions before expiring them; this is not committed or deployed yet.
- Refactoring has recovery via `RefactoringPreviewRecoveryRequested`, `recoverLostPreviews()` and `SandboxResultListener.onRefactoringPreviewRecoveryRequested()`. Reuse that behavior appropriately rather than inventing a second execution protocol.

### Target behavior

1. Both Try draft buttons execute exactly the captured current IDE snapshot: code, visible/private tests, grading config and refactoring policy where applicable. Unsaved changes must participate.
2. Capture immutable references/digest. Mark a result outdated if relevant IDE content changes after the request.
3. Keep **draft preview** separate from **saved baseline**: preview must not update published tests, authoritative baseline or permission to start student attempts.
4. Clear outcomes:
   - Code/tests do not compile: show useful authorized compiler diagnostics, without calling it a server failure.
   - Tests ran: show pass/fail outcomes; apply modality-specific validity rules.
   - Infrastructure unavailable/failed: no student verdict; safe recovery copy and correlated logs.
   - Pending execution: recover its result before declaring timeout when possible.
5. Bug fixing: a failing private test can prove the planted bug is detected. A failing visible test alone is insufficient. All tests passing is not the desired baseline validity condition.
6. Refactoring: all regression tests must execute and pass; skipped/omitted/incomplete suites are not passes. Maintainability analysis remains deterministic.
7. Define and test comparability explicitly when draft tests/policy differ from the saved baseline. Do not silently compare incompatible tests/policy/style versions or let a preview certify the saved challenge.
8. Add bounded lost-event recovery for bug-fix previews using the existing Sandbox execution read contract. Avoid resubmitting work or unbounded polling. Late/duplicate results must not overwrite terminal records.

### Suggested order

- Trace current save gates as well as optional previews: bug-fix previews are also used in save-time validation. Preserve authoritative save semantics and operation/digest binding.
- Define the complete refactoring draft request/response and snapshot identity first; keep legacy saved-test clients compatible if still used.
- Implement language-aware snapshot splitting and analysis inputs, tests/policy references, persistence and Sandbox dispatch.
- Update frontend file selection, signatures/outdated detection, models and translated diagnostic presentation.
- Implement bounded bug-fix result recovery, preserving transaction boundaries and tenant checks.
- Add focused tests, then document exact evidence and limitations. Keep full verify deferred per user instruction.

## Files to read before editing

Backend paths below are relative to `src/main/java/ar/edu/utn/frc/tup/p4/`:

- `bugfix/application/BugFixPreviewService.java`, `BugFixPreviewListeners.java`, `BugFixPreviewErrors.java`
- `bugfix/domain/DraftSnapshot.java`, `DraftPreviewVerdict.java`, `BaselineOutcome.java`, `PreviewTestSource.java`
- `bugfix/infrastructure/BugFixPreviewEntity.java`, `BugFixPreviewRepository.java`, `BugFixPreviewSnapshotStore.java`, `SandboxBugFixPreviewRunner.java`
- `bugfix/web/BugFixBaselineController.java` and preview DTOs
- `refactoring/application/RefactoringPreviewService.java`, `RefactoringPreviewRun.java`, `RefactoringPreviewRecoveryRequested.java`
- `refactoring/infrastructure/RefactoringPreviewEntity.java`, `RefactoringPreviewRepository.java`, `RefactoringPreviewSnapshotStore.java`, `SandboxRefactoringPreviewRunner.java`
- `refactoring/domain/RefactoringSourceSet.java`, `RefactoringPolicyParser.java`, `BaselineOutcome.java`
- `engine/kafka/SandboxResultListener.java`, `SandboxTenantValidator.java`, `SandboxOrganizationResolver.java`, `RestSandboxResultClient.java`
- `workspace/application/RepositoryReadTokenService.java` and `workspace/infrastructure/PreviewSnapshotAuthorizationQuery.java`
- Adjacent specs; `SandboxAsyncFlowIntegrationTest`, snapshot persistence tests, preview service and runner tests; `AssessmentTelemetrySnakeCaseContractTest` for DTOs (or equivalent JSON contract coverage).

Frontend paths are under `src/app/features/challenges/practical-challenges/`:

- `pages/template-authoring-v2-page/template-authoring-v2-page.component.ts`: both action handlers, draft file selection, signatures, polling, save gate and feedback.
- `data-access/challenge-authoring.service.ts`, `challenge-authoring.models.ts`
- `data-access/bug-fix-baseline-notice.ts`, `refactoring-baseline-notice.ts`, `preview-execution-error.ts` and adjacent specs
- `data-access/practical-challenges.wire.spec.ts`
- `ui/refactoring-baseline-panel/`; existing error presentation and compiler diagnostics elsewhere before creating new UI.
- `src/assets/i18n/{es,en,pt}.json`.

## Architecture decisions to preserve

- Do **not** migrate preview snapshots to institutional Git as part of this increment. That earlier suggestion was explicitly retracted after reviewing the contract.
- Templates deliberately use institutional Git resolved by the persisted organization's Backoffice integration. Attempts and technical snapshots currently use authorized cohort Git. Changing destinations requires a separate justified contract decision and matching read-token authorization.
- Tenant context comes from persisted resources; no default tenant, no TUP fallback and no untrusted owner/cohort from consumer payloads.
- Service calls use destination/scoped M2M tokens through Gateway and explicit organization_id query parameters for tenant resources.
- Current Sandbox outbox relay puts the same persisted organization into the platform envelope and Kafka header, also for INTERNAL_ERROR. Missing durable organization is quarantined. Source support does not prove the server has deployed that SHA.
- The previously reported Sandbox `not_claimed` / Docker capability issue is independent infrastructure work. The diagnosed preview transaction error occurred before any Sandbox dispatch. Do not conflate them.
- Another observed shared security debt is the Git installation-token endpoint requiring MS without an operation-specific scope. It is not fixed by these increments; changing it also requires coordinating registry grants and Sandbox configuration.

## Focused verification and known environment limits

Backend examples (run in the isolated backend worktree; never append verify until authorized):

```powershell
mvn.cmd -B "-Dtest=*Preview*Test,BugFixPreviewErrorsTest,AssessmentTelemetrySnakeCaseContractTest" test
mvn.cmd -B "-Dtest=SandboxAsyncFlowIntegrationTest,SandboxTenantValidatorTest,SandboxOrganizationResolverTest" test
```

Do not run Maven commands concurrently in the same worktree: they share target/classes and test reports.

Frontend Angular test compilation is currently blocked by UI-kit input incompatibilities in unrelated screens (e.g. generic-select labelHidden). The restricted shell also initially prevented dependency resolution. Do not change unrelated UI or suppress compiler checks to hide this.

Pure notice/dictionary tests were run through direct Vitest with Angular compiler imported in setup. Temporary ignored helpers exist under `.angular/preview-diagnostics.vitest.config.mjs` and `.angular/preview-diagnostics.setup.mjs`. The config selects only both notice specs and `preview-execution-error.spec.ts`.

```powershell
npx.cmd vitest run --config .angular/preview-diagnostics.vitest.config.mjs
```

The full dictionary equality spec failed on **192 preexisting Spanish/Portuguese key discrepancies**; a HEAD comparison confirmed our increment did not change that set. New preview error messages are present and tested in all three dictionaries. Do not describe full frontend verification as green.

Evidence files in `C:/Users/gabi-/AppData/Local/Temp/` include:

- `preview-diagnostics-tests.log` (174 backend tests)
- `preview-diagnostics-final-tests.log` (35 affected backend tests after final diagnostic changes)
- `preview-diagnostics-unit-final.log` (120 frontend tests)
- `sandbox-tenant-integration.log` (latest successful 39 Kafka/ownership tests)
- `preview-snapshot-red.log`, `preview-snapshot-green.log`, `preview-snapshot-verify.log`, `preview-snapshot-static.log`, `preview-snapshot-coverage.log` (initial transaction increment)

Treat logs as local evidence, not deploy proof. Preserve secrets: never copy cookies, service tokens, credentials or raw private payloads into reports.

## Resume checklist

- [ ] Read this file, repository instructions and current diffs in **both** worktrees.
- [ ] Confirm local branches/SHAs and preserve uncommitted/untracked increments.
- [ ] Start with the complete-draft refactoring contract and its effect on save/baseline logic.
- [ ] Implement and test complete IDE snapshot execution across supported languages.
- [ ] Implement and test diagnostic separation and bounded bug-fix lost-event recovery.
- [ ] Update this handoff as implementation progresses; record exact work completed and next unresolved step.
- [ ] Do not run full verify, push, open a PR or deploy without the corresponding user authorization.

## Working protocol

Work in small checkpoints and update this file after each increment: see `.claude/skills/checkpoint-handoff/SKILL.md`. Next concrete step is still the complete-draft refactoring contract (see Resume checklist).

## Increment 6: refactoring request `test_source` — Verified OK (DTO only)

- Agent/date: Claude, 2026-10-31. Backend worktree `tpi-preview-snapshot-transaction`.
- Goal: `RefactoringPreviewRequest` accepts optional `test_source` (reuse `bugfix.domain.PreviewTestSource`), SAVED when absent. DTO only; service/runners NOT wired yet.
- Files: `refactoring/web/dto/RefactoringPreviewRequest.java` (+ its test).
- Done-condition: `mvn.cmd -B "-Dtest=RefactoringPreviewRequestTest" test` passes.
- Result: `RefactoringPreviewRequest` now has optional `test_source` and `effectiveTestSource()` (SAVED default). New `RefactoringPreviewRequestTest`: 2 tests passed. Log: `C:/Users/gabi-/AppData/Local/Temp/refactoring-request-testsource.log`.
- Not run: full verify, other suites. Controller/service still ignore the field (no runtime change).
- Next increment: pass `effectiveTestSource()` from `RefactoringBaselineController` into `RefactoringPreviewService.request(...)`; for DRAFT build `RefactoringDraftSnapshot` and reject invalid drafts; persist the choice on `RefactoringPreviewEntity` (needs a migration; check existing bug-fix `test_source` column migration as the model).

## Increment 7: request/persist `test_source` in refactoring — Verified OK (focused)

- Agent/date: Claude, 2026-10-31. Backend worktree `tpi-preview-snapshot-transaction`.
- Done: controller passes `request.effectiveTestSource()` to `RefactoringPreviewService.request(..., testSource)` (3-arg overload kept = SAVED). DRAFT validates with `RefactoringDraftSnapshot.of` (400 `PRACTICAL_REFACTORING_PREVIEW_INVALID` if incomplete/unsafe); SAVED path unchanged. `RefactoringPreviewRun.testSource` (default SAVED) persisted on `RefactoringPreviewEntity.testSource`; migration `V141__refactoring_preview_test_source.sql` (untracked).
- Tests: `mvn.cmd -B "-Dtest=RefactoringPreviewServiceTest,RefactoringPreviewRequestTest,RefactoringDraftSnapshotTest,RefactoringPreviewResponseTest,SandboxRefactoringPreviewRunnerTest" test` → 44 passed, 0 failures. Log: `C:/Users/gabi-/AppData/Local/Temp/refactoring-test-source-wiring.log`. Added 2 service tests (incomplete draft rejected; null → SAVED). The migration was NOT exercised against a real DB.
- WARNING: `SandboxRefactoringPreviewRunner` and `LocalRefactoringPreviewRunner` still ignore `testSource` (a DRAFT preview would still run saved tests). Frontend does not send DRAFT yet, so no user-visible effect. Do not ship before the runner step. No byte-size limit on DRAFT yet (only file count).
- Not run: full verify, Flyway/DB integration tests, commit/push.
- Next increment: `RefactoringPreviewSnapshotStore` publishes immutable draft commits (project + private tests/config) from `RefactoringDraftSnapshot` when DRAFT, and `SandboxRefactoringPreviewRunner` sends them instead of the saved tests SHA (model: `BugFixPreviewSnapshotStore.publishDraft`).

## Increment 8: publish draft commits + Sandbox runner uses them (refactoring) — Verified OK (focused)

- Agent/date: Claude, 2026-10-31. Backend worktree `tpi-preview-snapshot-transaction`.
- Files in play: `refactoring/infrastructure/RefactoringPreviewSnapshotStore.java`, `SandboxRefactoringPreviewRunner.java` (+ tests). Model: `BugFixPreviewSnapshotStore.publishDraft`.
- Done-condition: DRAFT publishes source + private-tests commits; runner sends them; focused tests pass. SAVED path unchanged.
- Done: `RefactoringPreviewSnapshotStore.publishDraft(run, draft)` commits project (sources + visible tests) and private tests/config as two commits (branch `refactoring-preview-<id>` and `-tests`, same as bug-fix). `SandboxRefactoringPreviewRunner` with DRAFT builds `RefactoringDraftSnapshot` via `toolchains.layoutOf(language)`, sends the draft tests repo/sha; SAVED path unchanged. `RefactoringPreviewService` rebuilds the run with `testSource` from the entity.
- Tests: `mvn.cmd -B "-Dtest=RefactoringPreview*Test,SandboxRefactoringPreviewRunnerTest,RefactoringDraftSnapshotTest,PreviewSnapshotConfigurationTest,SandboxResultListenerRefactoringTest" test` → 55 passed, 0 failures. Log: `C:/Users/gabi-/AppData/Local/Temp/refactoring-draft-runner.log`. New test: draft runner sends draft tests commit and never calls `publish`.
- Not run: real Git publish, real Flyway migration V141 (persistence test uses Hibernate-generated H2 schema), full verify, commit/push.
- Still pending: `LocalRefactoringPreviewRunner` ignores `testSource`; result evaluation for DRAFT (comparison/validity rules, ensure the preview never updates saved baseline); no byte-size limit on DRAFT; frontend capture of the complete IDE snapshot + outdated detection.
- Next increment: check that the completion path (`SandboxResultListener.onRefactoringPreviewCompleted` / `RefactoringPreviewEntity` completion) treats DRAFT correctly (private-tests commit differs from saved, comparison compatibility) and add a byte limit to DRAFT validation.

## Increment 9: DRAFT completion path review + byte limit — Verified OK (focused)

- Agent/date: Claude, 2026-10-31. Backend worktree `tpi-preview-snapshot-transaction`.
- Goal: review refactoring preview completion for DRAFT (never touches saved baseline; comparison valid) and add DRAFT byte limit in `RefactoringPreviewService.validateDraft`.
- Review result: previews live in `refactoring_previews`, separate from baselines, so a DRAFT cannot update the saved baseline or publish tests. Completion/recovery in `SandboxResultListener` is keyed by execution id and is independent of `testSource`. Caveat: the comparison still uses the preview's saved `testsCommitSha` to find the baseline; metrics compare against the starter baseline, so it is meaningful, but DRAFT test outcomes are NOT checked against the saved-tests baseline. Not verified end to end.
- Done: `validateDraft` rejects drafts over 512 KiB (400). Test `anOversizedDraftIsRejected`.
- Tests: `mvn.cmd -B "-Dtest=RefactoringPreviewServiceTest" test` → 25 passed. Log: `C:/Users/gabi-/AppData/Local/Temp/refactoring-draft-bytes.log`.
- Not run: full verify, commit/push.
- Next increment: frontend. Send `test_source: 'draft'` with the complete IDE snapshot from the refactoring Try draft, add `testSource` to the request model, and test it with the direct Vitest config (`npx.cmd vitest run --config .angular/preview-diagnostics.vitest.config.mjs`). Also `LocalRefactoringPreviewRunner` still ignores `testSource`.

## Increment 10: frontend sends the complete draft for refactoring — Verified OK (focused, partial)

- Agent/date: Claude, 2026-10-31. Frontend worktree (this repo), branch `412459-ANTICO/New-types-of-challenges`. AGENTS.md read: no `Co-Authored-By`, no `ng build`, no verify/commit/push without authorization.
- Plan: (1) `ChallengeAuthoringService.rerunRefactoringBaseline` sends `testSource` (default `'draft'`); (2) new `refactoringDraftPreviewProblem` in `refactoring-baseline-notice.ts` (limits + safe paths, tests allowed); (3) page `rerunRefactoringBaseline()` sends `draftFiles()` complete and the stale signature covers tests/config (documentation still excluded).
- Done-condition: focused Vitest (direct config) passes; ESLint on changed files passes.
- Done: `ChallengeAuthoringService.rerunRefactoringBaseline(files, signature, testSource='draft')` posts `{ files, testSource }` (wire: `test_source`). New `refactoringDraftPreviewProblem` (limits, safe paths, language source; tests allowed). `TemplateAuthoringV2Page.rerunRefactoringBaseline()` now sends `draftFiles()` complete; `refactoringPreviewFiles()` is the whole snapshot, so the outdated signature (`refactoringPreviewSignatureFiles`, still excluding documentation) now also reacts to test/config edits. Removed unused `isRefactoringTestFile` import from the page (function still exported).
- Tests: `npx.cmd vitest run --config .angular/preview-diagnostics.vitest.config.mjs` → 3 files, 122 tests passed (2 new for `refactoringDraftPreviewProblem`). ESLint + Prettier clean on all 6 changed TS files.
- Spec edits NOT executed: `challenge-authoring.service.spec.ts` and `practical-challenges.wire.spec.ts` now expect `testSource: 'draft'` in the POST body; they are outside the direct config (Angular test compilation blocked by unrelated UI-kit errors). Review them by reading.
- Not run: full verify, Angular test build, manual UI check, commit/push.
- Risk: the frontend now sends `test_source: draft` + all files; it requires the backend increments 6–9 deployed together (older backends would reject test paths). Do not merge the frontend alone.
- Remaining: `LocalRefactoringPreviewRunner` ignores `testSource` (local-mode READY is not proof of compile); unused `refactoringPreviewProblem` stays for tests; UI copy still describes preview as "non-test files" in i18n? (grep `refactoring` preview hint strings before finishing); end-to-end check of DRAFT result vs saved-tests baseline.
- Next increment: grep i18n/docs copy that says the preview excludes tests and update es/en/pt together; then handle `LocalRefactoringPreviewRunner` for DRAFT (explicit, non-misleading result).

## Increment 11: i18n copy for the complete-draft refactoring preview — Verified OK (static)

- Agent/date: Claude, 2026-10-31. Frontend worktree. Goal: update es/en/pt copy that says the refactoring preview excludes tests; keep dictionaries in sync.
- Done: refactoring `previewHint` and `previewRejected` rewritten in es/en/pt (lines ~24548 and ~24601 / pt ~24619 and ~24672): they now say the preview runs visible and private tests against the complete editor content, and rejection mentions `tests/refactoring.yml`; the old "uses the saved private tests" claim is gone.
- Checks: JSON parses in all three; `prettier --check` on dictionaries OK; `npm run check:i18n` OK. Dictionary-equality spec not run (192 preexisting es/pt discrepancies known). Keys unchanged, so no key drift.
- Left as is: `previewLanguageUnsupported` ("only Java challenges") may be outdated vs JavaScript support; `previewTestPath` still used only by the saved-mode helper `refactoringPreviewProblem`.
- Not run: full verify, commit/push.
- Next increment: `LocalRefactoringPreviewRunner` with DRAFT must not claim READY from saved/simulated tests: return an explicit "local mode unsupported for complete drafts" outcome (bug-fix already has `previewLocalUnsupported` copy; see how the refactoring notice maps it). Backend worktree.

## Increment 12: local runner rejects DRAFT refactoring explicitly — Verified OK (focused)

- Agent/date: Claude, 2026-10-31. Backend worktree. Files: `LocalRefactoringPreviewRunner.java` (+ test), maybe frontend notice mapping.
- Done: `LocalRefactoringPreviewRunner.start` returns `BaselineOutcome.failed(DRAFT_UNSUPPORTED)` for DRAFT without running anything ("Local mode cannot run complete drafts; use an environment connected to Sandbox"). Deliberately NOT added to `PreviewFailureStage` (a parameterized runner test iterates every stage), so the response has `reason` but no `error_code`.
- Test: `mvn.cmd -B "-Dtest=LocalRefactoringRunnersTest" test` → 3 passed; new test asserts FAILED + reason + no runner/test-file interaction. Log: `C:/Users/gabi-/AppData/Local/Temp/refactoring-local-draft.log`.
- Not run: full verify, commit/push.
- Consequence: in local-mode backends the new frontend Try draft for refactoring now fails with the generic copy (no mapped message).
- Next increment: give that failure a stable code (new `PracticalErrorCode` + a dedicated code path, keeping `PreviewFailureStage` tests green) and map it in the frontend `refactoring-baseline-notice.ts` + es/en/pt copy (model: bug-fix `previewLocalUnsupported`). Then re-run backend focused suites together and write a final PR-readiness summary (still no verify/push without authorization).

## Increment 13: stable code for local-mode DRAFT refusal (backend + frontend) — Verified OK (focused)

- Agent/date: Claude, 2026-10-31. Files: `PracticalErrorCode`, `PreviewFailureStage`/response mapping, frontend `refactoring-baseline-notice.ts`, i18n es/en/pt.
- Backend: `PracticalErrorCode.PRACTICAL_PREVIEW_LOCAL_DRAFT_UNSUPPORTED`; `PreviewFailureStage.LOCAL_DRAFT_UNSUPPORTED_REASON` (public constant, not an enum stage) and `codeOf` maps it; local runner uses that constant. Tests: `mvn.cmd -B "-Dtest=RefactoringPreviewResponseTest,LocalRefactoringRunnersTest,ErrorCodeOpenApiCustomizerTest,SpringDocConfigTest,BugFixPreviewErrorsTest" test` → 28 passed. Log: `C:/Users/gabi-/AppData/Local/Temp/refactoring-local-code.log`.
- Frontend: `previewExecutionErrorKey` maps the code to `practicalAuthoringV2.previewErrors.localDraftUnsupported` (es/en/pt added; no new keys elsewhere). Direct Vitest → 3 files, 123 tests passed; ESLint, Prettier, `check:i18n` OK. Applies to bug-fix too if its runner ever emits the code (it does not today).
- Not run: full verify, dictionary-equality spec, Angular test build, commit/push.
- Next: final consolidated run of all focused backend suites together + PR-readiness summary (no verify/push/PR without authorization). Remaining known gaps: DRAFT results vs saved-tests baseline not checked end to end; migration V141 not run on real DB; `previewLanguageUnsupported` copy may be outdated; frontend must ship with the backend increments.

## Increment 14: consolidated focused run — Verified OK (focused)

- Agent/date: Claude, 2026-10-31. Goal: one Maven run of all preview/refactoring/bug-fix/Kafka focused suites together. No verify.
- Backend: `mvn.cmd -B "-Dtest=*Preview*Test,BugFixPreviewErrorsTest,AssessmentTelemetrySnakeCaseContractTest,SandboxAsyncFlowIntegrationTest,SandboxTenantValidatorTest,SandboxOrganizationResolverTest,SandboxResultListener*Test,RefactoringDraftSnapshotTest,LocalRefactoringRunnersTest,ErrorCodeOpenApiCustomizerTest" test` → 267 passed, 0 failures/errors/skips. Log: `C:/Users/gabi-/AppData/Local/Temp/preview-consolidated.log`.
- Frontend: direct Vitest config → 3 files, 123 passed.
- Migration number: local `origin/develop` ref (92b35ddec, stale: base at worktree creation) tops out at V139, so V140 is free locally. MUST `git fetch` and re-check for a newer V140+ before opening a PR.
- State: backend worktree 36 changed paths (9 untracked incl. V141), frontend 16 (nothing committed since 454996c23). Nothing beyond increment 1 is committed/pushed.

## PR-readiness summary (not authorization)

- Done locally: tx fix (pushed), failure diagnostics, Kafka tenant validation, bug-fix lost-event recovery, refactoring complete-draft path (request `test_source`, validation, persistence + V140, draft Git commits, Sandbox runner, local-mode refusal with stable code), frontend sends complete draft, copy es/en/pt.
- Before PR (needs user authorization each): full `verify` in both repos (backend had 26 preexisting Checkstyle + 25 PMD violations, check new files add none), commit in logical chunks (AGENTS.md: no Co-Authored-By/AI attribution in frontend commits), fetch + re-check migration number, ship frontend with backend.
- Known gaps: DRAFT results vs saved-tests baseline not checked end to end; V141 and real Git publish never run against real infra; Angular test build blocked by unrelated UI-kit errors so service/wire spec edits were not executed; `previewLanguageUnsupported` copy may be outdated; no UI/manual check.

## Increment 15: update to develop + verify in both repos (user-authorized) — Done, with known external failures

- Agent/date: Claude, 2026-10-31. Authorized by the user: update branches with latest develop and run verify. NOT authorized: commit, push, PR.
- Backend (`tpi-preview-snapshot-transaction`): merged `origin/develop` (merge commit `5d1527d86`, no conflicts; develop still tops out at V139, so V140 stays valid). Full `mvn -B verify`: 11,996 tests, 0 failures in the run where nothing flaked; one later run had a single failure in `JavaCriteriaTest.aRunThatTimesOutIsPendingWithTheExactToolVersion` (timing-based, passed 2/2 alone, no diff in `criteria`) → treat as flaky.
- Tests I had to fix because of my own changes: `FlywayUpgradePostgresTest` (latest 140, 49 migrations), `RefactoringBaselineControllerTest` (mocks the 4-arg `request`), `MotorEventAsyncTest` (publishes EXECUTION_COMPLETED with envelope + header `organization_id`, as the strict `SandboxTenantValidator` requires).
- Static analysis: Checkstyle 26 violations, ALL in develop files (`PublishedCompositionPort`, `CompositionValidator`, `PublicationEvidence`, `PublicationSnapshot`); my 2 (`RefactoringDraftSnapshot` Javadoc) were fixed. PMD: fixed the findings in my files (comment sizes, literals first, field/method name, stack trace, instanceof in catch via `PreviewFailureStage.refine`, objects in loops); one `GodClass` on `BugFixPreviewService` remains (class was already large; not verified whether it failed before). Because of the 26 external Checkstyle violations `mvn verify` still ends in BUILD FAILURE regardless of this work.
- Frontend: fast-forwarded to `origin/develop` (419 commits, HEAD `189c69c82`); local changes re-applied via labelled stash, then dropped. Conflicts in `en.json`/`es.json` resolved: kept develop's `exitChallenges*` copy and my `previewErrors` block. `npm install` was needed (UI kit 0.10.0 → 0.14.0, package.json unchanged). `npm run verify`: ESLint 0 errors (288 pre-existing warnings), `check:commits` OK, but Prettier fails on `docs/practical-challenge-types-guidance.md` (your untracked file, NOT modified by me). Fix: `npx prettier --write` that file, or leave it out of the PR. My handoff file is formatted.
- Not run: Angular test build, dictionary-equality spec, manual UI check, commit/push/PR.
- Next: user decides (a) format or exclude `practical-challenge-types-guidance.md`, (b) whether to fix the 26 external Checkstyle violations or ask their owners, (c) commit split and push.

## Increment 16 — fix own PMD hit and update both branches to develop (2026-10-31)

- Status: Implemented, unverified (verify intentionally NOT run, per user).
- Done (BE): `BugFixPreviewService` `GodClass` (absent on a clean `origin/develop`, so it was mine) fixed by moving `requestRecovery` into the nested `PreviewDispatch`; `pmd:check` no longer reports that file; `BugFixPreviewServiceTest` passes.
- Done (BE): merged `origin/develop` (42de80005). Develop now has its own `V140__challenge_variant_name.sql`, so my migration was renamed to `V141__refactoring_preview_test_source.sql`; `FlywayUpgradePostgresTest` conflict resolved (now expects 50 migrations, latest "141"). `test-compile` OK. Flyway test not run.
- Done (FE): fast-forwarded to `origin/develop` (14bdabdf0), no conflicts, 16 changed paths intact.
- Clean-develop PMD baseline: 56 violations on develop itself (none in BugFixPreviewService).
- Next: run verify in both repos when the user asks; decide about the 26 Checkstyle hits from develop and the untracked guidance doc.

## Increment 17 — Codex review findings (2026-11-01)

- Status: In progress. Review claims, all confirmed by reading the code: (1) `RefactoringPreviewService.withComparison` takes thresholds from the saved baseline's `policyJson`, ignoring the unsaved `tests/refactoring.yml` of a DRAFT; (2) `RefactoringPreviewResponse.from` only maps `PreviewFailureStage` codes, so a refactoring compile failure has no `error_code` and the UI shows the generic `previewFailed`; (3) `SandboxResultListener.onRefactoringPreviewRecoveryRequested` uses `isTerminalBaselineResult` (needs non-empty cases), so a compile failure whose event was lost is dropped and ends as a timeout (bug fixing accepts `getCompilationError() != null`).
- Order: 17a recovery accepts compile failures (BE); 17b compile error code BE+FE+i18n; 17c draft policy in comparison (BE, needs persistence).
- 17a Verified OK (BE): `SandboxResultListener` now uses `isTerminalPreviewResult` (graded + (compilation error or complete suite)) for refactoring AND bug-fix preview recovery. New test `aLostRefactoringPreviewThatFailedToCompileIsRecoveredAsTerminal` fails without the fix (checked by reverting) and passes with it. Command: `mvn -q test -Dtest=SandboxResultListenerRefactoringTest`.
- 17b Verified OK (BE+FE): new `PRACTICAL_REFACTORING_PREVIEW_COMPILATION_FAILED`; `RefactoringPreviewResponse.failureCode` maps reasons starting with `BaselineOutcome.COMPILATION_PREFIX`; FE `previewExecutionErrorKey` maps it to `practicalAuthoringV2.previewErrors.compilationFailed` (es/en/pt). Commands: `mvn -q test -Dtest='RefactoringPreviewResponseTest,ErrorCodeOpenApiCustomizerTest,SpringDocConfigTest'`; FE `npx.cmd vitest run --config .angular/preview-diagnostics.vitest.config.mjs` (3 files, 124 tests), eslint + prettier + check:i18n OK on touched files.
- 17c In progress: persist the DRAFT `tests/refactoring.yml` on the preview (new column, migration V142 rather than editing the already pushed V141) and use it in `withComparison`.
- 17c Verified OK (BE): `refactoring_previews.draft_policy` (V142, new migration because V141 is already pushed) stores the unsaved `tests/refactoring.yml`; `RefactoringPreviewService.request` captures it via `RefactoringDraftSnapshot.policy()`, `withComparison` uses it over the saved baseline's `policyJson`. Tests: `anUnsavedDraftIsComparedAgainstItsOwnPolicyNotTheSavedOne` (fails if the line is reverted, checked) and `aSavedPreviewKeepsUsingThePolicyOfTheSavedBaseline`. Command: `mvn test -Dtest='FlywayUpgradePostgresTest,FlywayMigrationResolutionTest,RefactoringPreview*Test,RefactoringBaselineControllerTest,SandboxRefactoringPreviewRunnerTest,LocalRefactoringRunnersTest'` → 93 tests, 0 failures (Flyway now expects 51 migrations, latest "142", real Postgres). `pmd:check`: no findings in touched files.
- Not changed on purpose: the real verdict/grading still uses the saved baseline policy (`RefactoringGrading`); only the preview comparison shows the draft thresholds.
- Next: full verify in both repos, then commit/push only if the user asks.
- Increment 17 closed (2026-11-01): full `mvn -B clean verify` 12,019 tests, 0 failures; Checkstyle had 2 new hits of mine (Javadoc of `isTerminalPreviewResult`), fixed → back to the 26 hits from develop. FE `npm run verify` exit 0. NOT committed/pushed: BE changes (17a–c, V142) and FE changes (17b) are local only.

## Increment 18 — push and second develop update (2026-11-01)

- BE pushed (`865c11629`, then merge of develop + `c44578036`). develop took `V141__challenge_stack_id.sql`, so mine are now `V142__refactoring_preview_test_source.sql` and `V143__refactoring_preview_draft_policy.sql`; Flyway test expects 52 migrations / "143" (`mvn clean test -Dtest=FlywayUpgradePostgresTest,FlywayMigrationResolutionTest` → 34 tests OK). Verify NOT run, as requested. If anyone applied the old V141/V142 names from this branch, their Flyway history will mismatch.
- FE pushed (`de83fde53`, new remote branch `feature/new-types-of-challenges`). Merge of latest develop NOT completed: only conflict was i18n `exitContent*` vs my `previewErrors` (resolvable by keeping both), but the pre-commit hook fails on develop itself: `badge-award-celebration-host.component.ts` (roadmap) imports the deleted `core/accent/accent.service` (removed by `04ac51604`, "use the UI kit AccentService"). Merge aborted to leave the tree clean; hooks not bypassed.

## Increment 19 — invalid draft policy returned 500 (Codex review, 2026-11-01)

- Status: Verified OK (BE), not committed/pushed.
- Cause (confirmed): `InvalidRefactoringPolicyException extends RuntimeException`, but `RefactoringPreviewService.validateDraft` only caught `IllegalArgumentException`, so malformed YAML / out-of-range percentages in the draft's `tests/refactoring.yml` escaped as a 500.
- Fix: `validateDraft` also catches `InvalidRefactoringPolicyException` → 400 `PRACTICAL_REFACTORING_PREVIEW_INVALID` (cause kept, parser problem list not exposed).
- Tests: `aDraftWithAnInvalidRefactoringPolicyIsABadRequestNotAServerError` (3 cases: unclosed YAML, 150%, plain text) failed with the raw exception before the fix and passes after; `mapsAnInvalidDraftToABadRequestWithItsCode` covers the HTTP mapping (controller mocks the service, so service tests + this one together cover the chain). Command: `mvn test -Dtest='RefactoringBaselineControllerTest,RefactoringPreview*Test,RefactoringDraftSnapshotTest'` → 59 tests, 0 failures; pmd/checkstyle: no findings in `RefactoringPreviewService`.
- FE: no change needed; a 400 with that code already shows the `previewRejected` copy (mentions `tests/refactoring.yml`).
- Pending: commit + push; FE develop merge waits for the fix of `badge-award-celebration-host` import (user chose to wait; mention in the PR description and link the fixing PR if one exists).

## Increment 20 — develop update, verify, push and PRs (2026-11-01)

- BE: merged develop, `mvn -B clean verify` 12,200 tests / 0 failures; only the 26 Checkstyle hits from develop fail the build. Pushed; PR https://github.com/2026-P4-BE/tpi-practical-challenge/pull/414 (ready for review). Related Issue left as TODO in the PR body.
- FE: develop at its head breaks `npm run verify` (PR #1700 deleted `core/accent/accent.service`, PR #1953's `badge-award-celebration-host` still imports it; no open PR fixes it). A stale ESLint cache (`node_modules/.cache/eslint`) once hid this: clear it when lint results look inconsistent. The branch was reset to the merge with develop `945a4ed76` (`f33ac8ef5`), the last good point, so the pre-push verify passes; pushed; PR https://github.com/2026-P4-FE/2026-PIV-TPI-FE/pull/2004 (ready for review) explains the develop break.
- Re-merging the current develop was clean (no conflicts) but cannot be pushed until that import is fixed; redo with `git merge origin/develop`.
