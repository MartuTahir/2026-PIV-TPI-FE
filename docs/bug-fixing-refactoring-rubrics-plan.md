# Bug fixing and refactoring rubrics: implementation plan and checkpoint handoff

Updated: 2026-11-01 by Codex. **Planning only; no implementation authorized.**

## 1. Request and acceptance

Provide configurable evaluation rubrics for `BUG_FIXING` and `REFACTORING` by reusing the existing rubric infrastructure. Their mandatory learning outcomes must remain enforceable regardless of weights, presets, library selections, or LLM criteria. Every other challenge type must retain its current behavior.

Acceptance means:

- Both types retain editable, applicable weights, criteria, presets/library selection, and existing prompt approval workflows.
- Bug fixing requires fixing the original failures **and preserving originally passing tests**.
- Refactoring requires preserving behavior and meeting the frozen improvement policy.
- Weights or LLM results cannot compensate for a failed mandatory condition.
- Changing authoring configuration affects future evaluations according to the existing activation lifecycle; it never silently rewrites the inputs or results of an existing attempt.
- Legacy profiles and hybrid grading plans enforce the same type-specific outcomes.
- Ordinary challenges retain identical defaults, mathematical calculation, applicable criteria, API behavior, and visible authoring behavior.
- Negative tests prove that the new behavior is restricted to these exact two catalog types.

This document proposes the pedagogical behavior below. It is not an institutional convention or an authorization to implement, commit, push, change other services, or open a PR.

## 2. Current evidence and locations

The user identifies backend PR #414 and frontend PR #2004 as the previous delivery. Their remote state/merge status was not queried for this planning task. Reconcile that status before selecting an implementation base.

| Repository        | Inspected worktree                                                       | Branch                             | Inspected HEAD                             |
| ----------------- | ------------------------------------------------------------------------ | ---------------------------------- | ------------------------------------------ |
| Frontend          | `C:/Users/gabi-/orca/workspaces/2026-PIV-TPI-FE/New-types-of-challenges` | `feature/new-types-of-challenges`  | `e04144ff3ac364be0e834c0e5eedd474fbcbd3f1` |
| Practical backend | `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`     | `fix/preview-snapshot-transaction` | `efc0a946accd3afa044879ebe0b35cde5eba78bf` |

Before this document was created, backend was clean. Frontend had untracked `docs/practical-challenge-types-guidance.md` and `docs/preview-unification-handoff.md`; preserve both. The backend worktree is in TEMP and must not be removed during cleanup.

Observed reusable foundations:

| Responsibility                                                                 | Existing code to read and reuse                                                                                                                                         |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profiles, custom weights, teacher library, compatibility, immutable selections | Backend `services/EvaluationRubricService.java`, profile entities/repositories and rubric DTOs                                                                          |
| Hybrid authoring, candidate/active versions, prompt approvals, projections     | `GradingPlanAuthoringService`, `GradingPlanNormalizer`, existing grading-plan version/run services                                                                      |
| Numeric aggregation and criterion minima                                       | `engine/rubric/plan/GradingPlanCalculator.java`                                                                                                                         |
| Bug-specific outcome and evidence                                              | `bugfix/domain/BugFixVerdict.java`, `bugfix/application/BugFixGrading.java`                                                                                             |
| Refactoring outcome, policy, metrics, baseline binding                         | `refactoring/application/RefactoringGrading.java`, baseline/preview services and `RefactoringPolicyParser`                                                              |
| Async completion                                                               | `engine/kafka/SandboxResultProcessor.java`                                                                                                                              |
| Re-evaluation paths                                                            | `assessment/regrade/application/RegradeEvaluator.java`, `RegradeInputs`, `assessment/regrade/infrastructure/LocalRegradeRunner.java`; discover retest consumers as well |
| Hybrid completion/publication/simulation                                       | `GradingPlanRunService`, `GradingPlanPublicationService`, `GradingPlanSimulationService` and callers                                                                    |
| Authoring UI                                                                   | Frontend `pages/rubric-authoring-tab`, `pages/grading-plan-tab`, existing item/template/simulation UI and data-access services                                          |
| Existing type context                                                          | `TemplateAuthoringV2PageComponent` already passes `challengeType` into the rubric tab                                                                                   |

Backend paths above are relative to `src/main/java/ar/edu/utn/frc/tup/p4/`. Frontend paths are relative to `src/app/features/challenges/practical-challenges/`.

Important observed details:

- These types already share rubric editing; this is a specialization of behavior and explanation, not a new rubric subsystem.
- `BugFixVerdict` already calculates `regressions`, but `met()` currently checks only `required > 0 && stillFailing.isEmpty()`. Closing this gap is a deliberate semantic change, requiring historical compatibility handling.
- `BugFixGrading` and `RefactoringGrading` currently force quality zero and `NOT_PASSED` when their type-specific condition fails. Preserve that treatment in the first delivery; do not redesign the grade scale.
- Refactoring baselines/previews use selected style checks and bind evaluation to baseline/test identities.
- The shared grading-plan calculator calculates a weighted grade and failed minima. It has no challenge-type context. **Do not add type-specific behavior to its generic mathematics.**
- Finding all post-calculation publishers and consumers remains necessary: calling a gate in the Sandbox completion path alone does not prove that later hybrid aggregation preserves it.

## 3. Decisions and scope boundaries

### 3.1 Configurable rubric plus mandatory conditions

| Topic                     | Bug fixing                                                                          | Refactoring                                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Reused configurable score | Existing applicable rubric/plan criteria, weights, thresholds and style checks      | Same infrastructure, using refactoring analyzer applicability                                                      |
| Mandatory condition       | Every original failure is fixed; every original passing test still passes           | All required regression tests execute and pass; complexity improvement and style regression meet the pinned policy |
| Incomplete evidence       | Never count missing/skipped/ignored required tests as passed                        | Never count missing/skipped/ignored required tests as preserved behavior                                           |
| Infrastructure failure    | Existing unavailable/partial/review lifecycle; no invented score or student failure | Same                                                                                                               |
| Compile failure           | Student-content failure with existing specific diagnostics                          | Same                                                                                                               |
| Weight changes            | Cannot disable the mandatory conditions                                             | Cannot disable behavior preservation or the policy                                                                 |
| LLM criteria              | May evaluate explanation/quality through existing approved criteria                 | May evaluate rationale/design through the same mechanism                                                           |
| LLM authority             | Cannot certify a broken fix or override deterministic evidence                      | Cannot certify behavior preservation or replace measured improvement                                               |

Passing requires **both** the existing rubric/plan acceptance and the type-specific mandatory conditions. Passing the conditions alone does not force approval if the configured rubric fails.

Do not turn mandatory conditions into ordinary weighted rows: zeroing their weight, deleting a criterion, or selecting an LLM-only plan must not disable them. Do not redefine the meaning of a criterion minimum for all challenges.

### 3.2 Narrow type isolation

- Resolve the persisted catalog type through existing `PracticalChallengeCatalog` helpers. Do not trust a request-supplied type or infer it from language, profile name, or file layout.
- All new validation/default selection/metadata/UI behavior is guarded by exact `BUG_FIXING` or `REFACTORING` matching.
- Missing or other types follow the existing path. No new global boolean, registry framework, or new inheritance hierarchy is needed.
- Shared helpers may be edited to accept contextual information only when necessary; existing callers/default overloads retain their current semantics.
- SQL, ordinary coding, fullstack, inline, theory, composition, architecture, and other challenge types receive no new restrictions or defaults. A composition must not acquire a new aggregate rule merely because a child is one of these types.
- Do not mutate global rubric presets, shared library rows, global grading-plan policy versions, or global translation meanings to specialize these types.
- Use the existing applicability rules; an unsupported analyzer or uncalibrated performance dimension must not become selectable because a type is special.

### 3.3 Presets and library reuse

The minimal delivery keeps existing compatible presets and library profiles, and explains mandatory conditions separately. It does not require new preset rows, new endpoints, or automatic replacement of a teacher's selection.

If a suitable existing template exists, offer it through the existing template mechanism. New bug-fixing/refactoring templates are optional follow-up work, not a prerequisite. Do not invent canonical weight distributions such as 60/20/20 without a pedagogical reason and a supported capability matrix. Do not silently change defaults for new ordinary challenges.

A library profile remains reusable numeric/criteria content. The challenge supplies its mandatory conditions; saving/selecting a library profile must neither copy those conditions into unrelated challenges nor erase them on these two types.

## 4. Backend behavior and data design

### 4.1 Bug-fixing evaluation

Use the baseline bound to the attempt/evaluation, not the latest baseline on the challenge. Compare stable test identifiers with that baseline's failing and passing sets.

For the new rule, acceptance requires a nonempty original failing set, no still-failing required test, and no regression among originally passing tests. A missing required result is not a pass. Confirm treatment of ignored/not-executed cases and duplicate identities in the actual runner adapters; do not rely solely on the `passed` flag if ignored cases can also carry it.

Record separate reasons for an unfixed bug and a regression, reusing current evidence/feedback. Do not expose private test bodies, assertions, or hidden data to students. Do not expand private test-name exposure beyond the current approved projection.

Try-draft has different semantics: a useful bug-fixing starter is expected to fail private tests that detect the bug. Do not apply the student's "all required tests now pass" rule to starter validation or draft previews.

### 4.2 Refactoring evaluation

Retain current frozen baseline, policy manifest and analyzer definitions. Confirm exact behavior-preservation semantics with the existing tests rather than adding an alternative interpretation.

- Applicable rubric weights and style checks remain configurable through current authoring.
- `tests/refactoring.yml` remains the source of policy thresholds. The initial delivery does not add duplicate threshold inputs in the rubric UI; show a read-only summary and route to the existing editor for changes.
- Preview compares the complete captured IDE draft, including unsaved policy/tests, without changing the official baseline or attempt readiness.
- An attempt uses pinned tests, policy/baseline and rubric inputs. Later authoring changes must not alter an in-flight evaluation.
- Changing selected style checks must continue to invalidate/recompute the relevant baseline through the existing event mechanism. A weight-only change should not unnecessarily rerun Sandbox unless current dependencies require it; prove the invalidation matrix before optimizing it.
- Invalid policy/weights are authoring errors with the existing 4xx contract. Compile errors and infrastructure failures retain distinct diagnostics.

### 4.3 Final publication and hybrid grading

Trace the complete lifecycle: deterministic result -> criterion rows -> LLM completion -> aggregate calculation -> persisted result -> external publication. Cover regrades/retests and replay/recovery.

Preserve the generic calculator. Apply/preserve the type-specific mandatory result at the narrow finalization boundary for these types. Reuse current grading/evidence services where possible. Do not create a second rubric calculator or execute Sandbox again to enforce a condition already evidenced.

Critical case: deterministic checks fail, then an LLM criterion returns 100. A later aggregate must not publish an approved result. Likewise, renormalizing not-applicable weights or satisfying minima must not erase the type condition.

If the existing hybrid evidence does not retain enough facts, add the smallest durable type-specific evidence required. Do not reconstruct an old gate from mutable current challenge state. Keep weighted contributions available for explanation, while preserving current type-gate quality-zero behavior at the effective result boundary. Clearly distinguish explanatory component scores from the effective result; do not publish contradictory numeric/approval fields.

Simulation must be explicit about its evidence: a simulation of weights alone does not prove the mandatory conditions. Reuse its existing model and mark the condition unverified when no execution evidence exists; never fabricate a passing outcome.

### 4.4 Historical compatibility and versioning

Stricter no-regression acceptance must not silently change existing attempts or replayed jobs.

Before modifying `BugFixVerdict.met()` globally, inventory all callers and stored inputs. Prefer an existing immutable evaluation-policy/snapshot version if it can express the new semantics **only for these types**. If it cannot, introduce a minimal nullable type-policy discriminator on the relevant existing pinned snapshot/binding, not a new policy service:

- Legacy/missing discriminator preserves historical behavior.
- New attempts/evaluations after activation pin the new rule explicitly.
- Retries/recovery reuse the pinned rule, including after a deployment.
- Regrading with original inputs preserves the original rule. Explicit regrading against current configuration follows the existing opt-in workflow and records the new binding; no background historical recalculation.
- In-flight legacy attempts must not start using the strict rule merely because the backend changed.
- Pin at the same lifecycle boundary as rubric/tests/baseline, with no race between those selections.

The exact field/location is an increment-1 design decision backed by the actual binding model. Do not add a new global `GradingPlanNormalizer.POLICY_VERSION` just to change bug-fixing semantics for everyone.

If persistence is needed, use a forward migration with the next free version at implementation time. Do not reserve a migration number in this plan or edit a migration already in develop. No organization defaults, TUP fallback or organization backfill. Test fresh Postgres and upgrade with legacy data; keep existing rows interpretable without rewriting them.

### 4.5 HTTP, security and integration contracts

- Reuse rubric/profile/plan read/write endpoints and access policies. No new permission catalogue entries are expected.
- Prefer deriving mandatory-condition display from existing type + existing evidence. Add a small optional explicit snake_case projection only if current DTOs cannot represent authoritative pinned conditions.
- If a new projection is necessary, make it read-only, scoped, and backward compatible. Never accept client booleans such as `conditions_passed` or `allow_regressions` as grading authority.
- Teacher authoring and student-visible criteria remain distinct projections. Students may understand public requirements and their pinned version without receiving private prompts or tests.
- Reuse existing candidate/active selections, approval flows and optimistic conflict behavior. GET must not create new authoring versions as a side effect of this feature.
- No new Sandbox job profile, Git destination, organization resolution rule, LLM transport contract, Kafka topic or microservice is planned.
- If final publication to Motor/another service requires a changed contract, stop that dependent increment with a concrete proposal. The plan does not authorize external changes. Preserve scoped service tokens, explicit `?organization_id=`, tenant ownership, envelope/header consistency and retry/DLT behavior.

## 5. Frontend interaction plan

Audience: teachers configuring these two challenge types, and students reading the requirements of their attempt. Preserve the current authoring layout and shared rubric controls.

Only for the exact two types, the rubric tab presents:

1. **Mandatory conditions**: a short read-only explanation of what must hold regardless of score. No switches to disable them; identify unvalidated/missing baseline states in words.
2. **Configurable evaluation**: the existing weights, criteria, preset/library and prompt approval controls. Explain that scoring is additional to the mandatory conditions.
3. **For refactoring**, the current policy summary and access to the existing editor; avoid a second form with its own unsaved threshold state.

Examples for later i18n review: "Corregir el error sin romper lo que ya funcionaba"; "Conservar el comportamiento y alcanzar la mejora configurada". These are draft interface strings, not approved glossary/help-hint definitions.

Teacher states: loading, configuration absent, invalid authoring, no permission, baseline missing/stale, preview pending/invalid/failed, unsaved changes, save conflict, pending prompt approval and unavailable service. A technical failure must not look like a failed pedagogical condition.

Student states: current public requirements before starting and pinned requirements once an attempt exists; explain failed conditions using approved public evidence. Never load private authoring DTOs merely to hide their fields in the template.

Use existing Generic components (for example `GenericCallout`, `GenericDisclosure`, `GenericDataList`) where their installed APIs fit; no local base component replacements or UI-kit dependency upgrade solely for this plan. Preserve keyboard access, focus, screen-reader order, contrast, 200% zoom and non-color state labels. Strings belong in es/en/pt. Read `docs/design/SKILL.md`, accessibility/standardization guidance and Impeccable before implementation. Ordinary challenge screenshots/DOM behavior must remain unchanged.

## 6. Regression and acceptance matrix

| Case                                                                      | Required result                                                           |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Bug fixed, all original passes retained, rubric passes                    | Eligible to pass                                                          |
| Bug still present, style/LLM score 100                                    | Not passed; mandatory reason retained                                     |
| Bug fixed but an original passing test fails or disappears                | New-rule attempt not passed with regression evidence                      |
| Required test skipped/ignored/not executed                                | Not accepted as passed                                                    |
| Baseline has no original failing test                                     | Invalid starter/reference, not a vacuous success                          |
| Refactoring preserves behavior and meets pinned thresholds, rubric passes | Eligible to pass                                                          |
| Refactoring improves complexity but breaks behavior                       | Not passed                                                                |
| Refactoring preserves behavior but misses improvement/style policy        | Not passed                                                                |
| Mandatory conditions pass but rubric score/minimum fails                  | Not passed under the existing rubric calculation                          |
| Zero correctness weight or LLM-only scoring                               | Does not bypass mandatory type conditions                                 |
| Later LLM callback, duplicate event, recovery or retest/regrade           | Same mandatory result for the same pinned inputs                          |
| Rubric/library/policy edited after attempt starts                         | Existing attempt uses original pinned inputs                              |
| Existing legacy bug-fix attempt replayed after deployment                 | Historical rule preserved unless explicitly regraded with current inputs  |
| Unsaved tests/policy changed in Try draft                                 | Only preview uses captured changes; official baseline untouched           |
| Infrastructure failure or missing execution evidence                      | Unavailable/partial/unverified, no invented approval or student fault     |
| Ordinary coding in the same language with the same numeric rubric         | Identical grade, minima, default selection, API behavior and UI           |
| SQL, inline, fullstack, other catalog types                               | Existing applicability/access paths unchanged                             |
| Shared library profile used by target and ordinary challenges             | Only the target receives type conditions; library content stays immutable |
| Unknown type, forged request type, cross-tenant/cross-owner request       | No specialization from client input; existing access rejection retained   |

Use focused tests at the real boundaries, not just helpers: DTO/wire, authoring, persisted reload, final publication and UI. Compare ordinary-type results before/after using deterministic fixtures, including rounding, minima and not-applicable handling. Do not modify shared expectations merely to make tests green.

## 7. Increment plan

All implementation increments are **Pending**. Dependencies below are sequential; this plan does not authorize parallel agents.

### 0. Baseline and characterization — Pending

- Goal: reconcile PR status, worktrees, latest develop, authoring modes and all finalization paths.
- Read-only first: record HEAD/status, inspect each caller of the type graders and generic calculator, map rubric/plan activation and attempt pinning.
- Run the installed readiness checker against the selected refs/worktrees, with the current permission catalogue where available. If Python or catalogue is unavailable, record the missing check instead of claiming readiness. Refresh SkillHub contracts without silently using stale caches.
- Add focused characterization tests only when implementation is authorized: current ordinary-type outputs, current special-type behavior, legacy/new inputs and hybrid publication.
- Done-condition: a caller/lifecycle map, non-target baseline fixtures and exactly one chosen binding point for the new type rule are recorded.
- Safe checkpoint: no runtime behavior change. Next: increment 1.

### 1. Frozen type-rule compatibility — Pending

- Depends on 0. Decide the smallest existing version/snapshot representation; document legacy/null, new-attempt, retry, recovery and explicit-regrade semantics.
- Files: existing attempt/evaluation binding, type-grading inputs and their tests; add a migration only if required.
- Done-condition: a persisted/reloaded new binding keeps its rule; old attempts retain theirs; ordinary attempts create no new effective behavior. Fresh/upgrade DB tests pass if schema changes.
- Safe checkpoint: representation is backward compatible and legacy behavior still active until a complete path can use the new rule.

### 2. Bug-fixing no-regression condition — Pending

- Depends on 1. Add strict acceptance using original failing and passing sets for new-rule evaluations. Keep starter/preview validation semantics distinct.
- Reuse `BugFixVerdict`, `BugFixGrading`, baseline evidence and feedback; inspect every caller before changing signatures.
- Tests: fixed/unfixed, regression, omitted/ignored test, compile failure, empty baseline, legacy rule and non-bug challenge. Include a red/green test for a high score that must still fail.
- Done-condition: focused grading tests pass and the runtime uses the rule only with the correct pinned binding.
- Safe checkpoint: one complete bug-fixing evaluation path; no unversioned global `met()` change.

### 3. Refactoring rubric/policy consistency — Pending

- Depends on 1. Preserve existing policy gates and bind selected style checks/metrics consistently to the same baseline as the rubric.
- Reuse baseline-change listeners and snapshot inputs. Confirm weight-only versus analyzer-check changes, rather than adding indiscriminate invalidation.
- Tests: preserved/broken behavior, threshold boundaries, missing metrics, pinned old policy, new style checks, invalid manifest -> 4xx, unsaved preview policy and SAVED preview compatibility.
- Done-condition: preview and final grading use their respective captured inputs, with no new shared defaults or duplicate threshold store.
- Safe checkpoint: baseline/policy behavior remains isolated to refactoring.

### 4. Hybrid finalization and replay — Pending

- Depends on 2 and 3. Carry mandatory results through plan completion/publication without changing `GradingPlanCalculator` mathematics.
- Files: discovered finalization/persistence/publication callers, regrade/retest runners and simulations only where needed.
- Tests: failed type gate + perfect LLM score; all-LLM rubric; callback order; duplicate callback; restart/recovery; regrade with original/current bindings; ordinary plan unchanged.
- Done-condition: no later aggregation/publication can restore approval; no unnecessary second Sandbox execution; persisted evidence explains the effective result.
- Safe checkpoint: all affected execution paths complete. Do not release a partial hybrid bypass.

### 5. Authoring/read projections — Pending

- Depends on 1–4. Reuse existing rubric/plan APIs; add optional scoped metadata only when required for accurate current/pinned condition summaries.
- Tests: authoritative type selection; preset/custom/library modes; public/private field allowlists; owner/tenant permissions; explicit snake_case serialization; old response compatibility; ordinary responses unchanged where promised.
- Done-condition: a UI can render current and attempt-pinned conditions without loading private authoring data or calculating verdicts client-side.
- Safe checkpoint: backend compatible with the existing frontend; no hidden writes or forced profile changes.

### 6. Teacher rubric UI — Pending

- Depends on 5. Use the existing rubric and grading-plan tabs. Add target-only mandatory summaries, preserve configurable controls, and show the refactoring policy without duplicating its editor.
- Files: rubric/plan tab containers and existing presentational children/data-access models; es/en/pt dictionaries.
- Tests: target summaries; ordinary-type absence; loading/invalid/stale/conflict states; zero correctness weight still visibly requires the gate; unsaved changes; exact selected type; existing saves unchanged.
- Done-condition: focused component/service tests, lint/format and keyboard/screen-reader checks pass. Existing generic components/tokens are used.
- Safe checkpoint: frontend consumes optional metadata compatibly, without pretending a missing policy/evidence is satisfied.

### 7. Student requirements and feedback — Pending

- Depends on 4–6. Extend existing student criteria/result views only if they lack the required explanation; otherwise close this increment with evidence and no new code.
- Tests: pre-attempt current criteria versus existing-attempt pinned criteria; no private instructions/test leakage; fixed bug with regression clearly explained; infrastructure distinct from content failure; ordinary feedback unchanged.
- Done-condition: students can understand required outcomes and the effective result without seeing private content or contradictory scores.
- Safe checkpoint: current public contracts/privacy guarantees preserved.

### 8. Regression proof and integration — Verified with errors (preexisting only), 2026-11-02

- Depends on 1–7. Run the acceptance matrix with ordinary-type controls, across supported languages/capabilities and both authoring modes.
- Existing suites to reuse include `BugFixGradingTest`, `RefactoringGradingTest`, rubric-service tests, `GradingPlanNormalizerRefactoringTest`, plan calculator/run/publication tests, regrade tests, Flyway resolution/upgrade tests and relevant wire tests. Discover exact current class names before executing commands.
- Focused command patterns: `mvn.cmd -B "-Dtest=<selected real classes>" test`; frontend `npx.cmd vitest run <selected specs>` or the repository-supported Angular test runner when TestBed compilation is required. The direct preview-diagnostics config alone does not cover the rubric tabs.
- Full `mvn.cmd -B verify`, `npm.cmd run verify`, readiness and real-gateway integration only when authorized for the implementation session. Never run `ng build` locally or bypass hooks.
- Record preexisting Checkstyle separately; do not fix unrelated develop debt in this feature or claim a failed verify passed. New violations must be corrected.
- Done-condition: exact commands/results/logs recorded, no unresolved feature regressions, a11y/UI evidence captured, and any external contract dependency explicitly resolved.
- Safe checkpoint: reviewable local implementation. Commit/push/PR/deploy remain separate authorizations; do not update PRs #414/#2004 without instruction.

## 8. Checkpoint-handoff operating protocol

Apply [the installed checkpoint-handoff skill](../.claude/skills/checkpoint-handoff/SKILL.md). This document is the initial plan/checkpoint; preserve the older preview handoff as historical context, not as authority for this new work.

Before implementation, append a new execution entry here or create a short dedicated execution handoff that links this plan. Keep design decisions in this plan and actual results in the execution entries; do not duplicate long diffs.

For each increment, record **before editing**:

```markdown
### <increment number/name> — In progress

- Agent/date:
- Worktree / branch / HEAD:
- Goal and concrete done-condition:
- Files/components in play:
- Current authorization: implementation / focused tests / verify / commit / push / PR / deploy
- Tests run: none yet
- Problems or differences from the last checkpoint:
- Next action:
```

Immediately after the focused check, record exact commands, actual counts/results, log paths, unrun checks and the next single action. Use only the skill statuses: `Pending`, `In progress`, `Implemented, unverified`, `Verified OK`, `Verified with errors`, `Blocked`.

Only `Verified OK` closes the tested scope. Mark a cut-off increment as unverified until the next agent checks the real diff and tests. Do not leave a half-connected production path merely to meet the increment schedule; combine the smallest dependent edits or keep unfinished work isolated.

At each handoff:

- Reconcile the document with `git status`, HEAD, tracked/untracked changes and exact test evidence in both repositories.
- Preserve all existing work, including TEMP worktrees. A Markdown checkpoint does not back up uncommitted code; a commit also requires current authorization and its hooks.
- Stop and ask about unknown/conflicting changes or overlap with another agent. Do not silently overwrite them.
- Update the checkpoint after each increment, not only when tokens are almost exhausted. The agent cannot guarantee an action immediately before a quota cutoff.
- No secrets, private tests, credentials, raw private payloads or invented test results in the handoff.

## 9. Initial execution checkpoint

- Agent/date: Codex, 2026-11-01.
- Status: **plan written; implementation not started**.
- Authorization: read-only analysis and creation of this Markdown only.
- Changes: this plan only. Preserve the two earlier untracked documents.
- Tests: no application tests or full verify run for this planning task.
- Readiness: skill instructions read; automated readiness/current remote PR status not checked in this planning pass. Run increment 0 before adoption work.
- SkillHub: consulted `public-criteria-and-private-rubric-authoring-projections`, version 1. It is **provisional and unreviewed**, used only as a cross-check against existing public/private separation, not as a new institutional requirement. No cache changes were made. Refresh relevant current contracts during implementation.
- Remaining design decision: choose the concrete pinned type-rule representation from the real binding model in increment 1. No schema field, new endpoint or preset distribution is approved by this plan.
- Next increment: **0 — reconcile the two PRs/branches and characterize the existing behavior**, only after the user authorizes implementation.

Resume prompt:

> Read `docs/bug-fixing-refactoring-rubrics-plan.md`, `.claude/skills/checkpoint-handoff/SKILL.md`, and repository instructions. Reconcile the listed worktrees with their actual state and confirm the status of backend PR #414 and frontend PR #2004. Preserve all existing work. Start increment 0 only if implementation is now authorized. Keep runtime changes restricted to BUG_FIXING and REFACTORING, reuse existing rubric infrastructure, and do not run full verify, commit, push, open/update a PR or deploy without current authorization.

## 10. Execution log

Authorization (2026-11-01, user): implement this plan on new `feature/bug-fixing-refactoring-rubrics` branches in both repos. **Not authorized yet**: commit, push, PR, full verify, deploy. Focused tests are allowed.

Reconciliation (increment 0, start): backend PR #414 and frontend PR #2004 are both **MERGED and APPROVED** (2026-11-01), so `origin/develop` already contains the preview work. New branches were cut from `origin/develop` with no upstream set (so a bare `git push` cannot target develop).

| Repository | Worktree                                                                 | Branch                                   | Base HEAD   |
| ---------- | ------------------------------------------------------------------------ | ---------------------------------------- | ----------- |
| Backend    | `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`     | `feature/bug-fixing-refactoring-rubrics` | `735f87e36` |
| Frontend   | `C:/Users/gabi-/orca/workspaces/2026-PIV-TPI-FE/New-types-of-challenges` | `feature/bug-fixing-refactoring-rubrics` | `7f53f7f72` |

Preserve: the three untracked docs in the frontend worktree (this plan, `practical-challenge-types-guidance.md`, `preview-unification-handoff.md`) and the TEMP backend worktree. The old branches `fix/preview-snapshot-transaction` and `feature/new-types-of-challenges` are merged and untouched.

### 0. Baseline and characterization — Verified OK (read-only scope)

- Agent/date: Claude, 2026-11-01. Both worktrees, branch `feature/bug-fixing-refactoring-rubrics`.
- Authorization: implementation / focused tests. No commit, push, PR, full verify or deploy.
- Edited: only this document. No runtime change; no tests were needed or run.

**Caller map** (backend paths under `src/main/java/ar/edu/utn/frc/tup/p4/`)

| Path                        | Where the type gate is applied                                                                                                                                                                                           | Notes                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| First grade (deterministic) | `engine/kafka/SandboxResultProcessor` ~l.220: `bugFixGrading.apply`, then `refactoringGrading.apply`, then `finishCorrection` -> `motorPublisher.publish(attempt, status, quality, correction)`                          | The gate sets `quality=0` and `NOT_PASSED` on `EngineResult`. |
| Sync evaluation             | `services/EvaluationService` ~l.204-206 (same two calls); it pins references in `referencesOf` / `refactoringReferencesOf`                                                                                               | Reads the baseline through `AttemptTemplateBindingService`.   |
| Regrade                     | `assessment/regrade/application/RegradeEvaluator` ~l.90-92, `infrastructure/LocalRegradeRunner` ~l.122-124; inputs in `RegradeInputs`                                                                                    | Original inputs come from the attempt binding.                |
| Retest                      | `assessment/retest/application/RetestBaselines`, `RetestChallenges` (pick the baseline kind by type); `PlanRetestGrader` calls `GradingPlanCalculator` directly                                                          |                                                               |
| Hybrid plan                 | `services/GradingPlanRunService`, `GradingPlanPublicationService` (l.117 `new GradingPlanCalculator().calculate(policy, rows)`, then `motor.publishPlan`), `GradingRecalculationService`, `GradingPlanSimulationService` | **None of them reference the type graders or any verdict.**   |

**Finding that confirms the plan's critical case.** In the hybrid path the published grade is `calculated.automaticGrade()`, computed from plan rows and policy only. A type gate that failed on the deterministic correction is never consulted at publication, so deterministic failure plus LLM 100 (or zero correctness weight, or an LLM-only plan) can publish an approved grade. Increment 4 must close this at the finalization boundary (`GradingPlanPublicationService.publish` and the retest/recalculation paths), not in `GradingPlanCalculator`.

**Other facts verified**

- `BugFixVerdict.met()` is `required > 0 && stillFailing.isEmpty()`. `regressions` is computed but only reported as a WARNING feedback item (`BugFixGrading.itemsOf`). The only caller of `BugFixVerdict.of` is `BugFixGrading` (l.151, l.160), so changing `met()` is contained, but it still has to be versioned for historical attempts.
- `CaseResult` has `passed`, `notExecuted` and `ignored`. `SandboxResultAdapter.mapToCase` sets `passed` only for state PASSED, so a skipped case is `passed=false, ignored=true` today. There is no live bypass, but `BugFixVerdict.passingIds` reads only `isPassed`. Add `!ignored && !notExecuted` as a defensive guard in increment 2 (the refactoring side already does it at `RefactoringGrading` l.241 and in `BaselineOutcome`).
- `BugFixGrading.verdictOf` already uses the baseline pinned on the evaluation (`evaluatedBaselineId`) and throws `BugFixBaselineException` when it does not match. Without a baseline it falls back to "every test must pass".
- Per-attempt pinning lives in `entities/AttemptTemplateBindingEntity`: immutable columns `bug_fix_baseline_id`, `refactoring_baseline_id`, `refactoring_tests_commit_sha`, `refactoring_source_hash`, `publication_id`, among others. It is written once in `AttemptTemplateBindingService.newBinding` and read through `AttemptTemplateBindingService` getters by `EvaluationService` and `RegradeInputs`.

**Chosen binding point for the new type rule (to confirm in increment 1):** a nullable immutable column on `AttemptTemplateBindingEntity` (for example a bug-fixing rule version), written in `newBinding` for the exact two types only. `null` means a legacy attempt and keeps today's behavior. It is pinned at the same moment and in the same transaction as the baselines, so there is no race. A forward Flyway migration is needed; take the next free number at that time (latest in develop now: V144).

**Existing tests to reuse as characterization:** `BugFixVerdictTest`, `BugFixGradingTest`, `RefactoringGradingTest`, `GradingPlanCalculatorTest`, `GradingPlanNormalizerRefactoringTest`, `AttemptTemplateBindingServiceTest`, `PlanRetestGraderTest`. No test classes exist with the names `GradingPlanRunServiceTest`, `GradingPlanPublicationServiceTest`, `RegradeEvaluatorTest` or `RegradeInputsTest`; discover the real ones in increment 4.

**Not done / unverified**

- The installed readiness checker was not run: there is no usable Python here (`python` resolves to the Microsoft Store shortcut). No permission catalogue was consulted.
- SkillHub contracts were not refreshed (not needed for read-only mapping).
- Non-target numeric fixtures are not written yet; they belong with increments 2 and 4 so they are compared before and after the change.
- How a failed deterministic correction becomes the deterministic rows of a hybrid run (seeding of `GradingPlanRunItemEntity`) was not traced. Do that first in increment 4.

**Next action:** increment 1, frozen type-rule compatibility: decide the exact column name, write the migration, pin it in `newBinding`, add the read getter and reload tests. Mark it In progress in this log before editing.

### 1. Frozen type-rule compatibility — Verified OK (backend, local only)

- Agent/date: Claude, 2026-11-01
- Worktree / branch / HEAD: backend `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`, `feature/bug-fixing-refactoring-rubrics`, base `735f87e36`, changes **uncommitted**. Frontend untouched.
- Goal and done-condition: met. A nullable, immutable `type_rule_version` on `attempt_template_bindings`, written in `AttemptTemplateBindingService.newBinding` only for an exact `BUG_FIXING` challenge, readable through `AttemptTemplateBindingService.typeRuleVersion(attempt)`. No grading behavior changes: nothing reads the value yet, so the historical rule stays active for every attempt until increment 2.
- Authorization: implementation / focused tests (no commit, push, PR, full verify, deploy).

**Decision.** Only bug fixing changes semantics (the no-regression rule), so only it gets a pinned version. Refactoring keeps its existing policy gates and pins `null`, which also keeps the column from becoming a generic registry. The value comes from `BugFixGrading.ruleVersionForNewAttempt(challenge)`, which decides from the persisted catalog type through `isBugFixing`, never from the request. Current constant: `BugFixGrading.NO_REGRESSION_RULE_VERSION = 1`. `null` means "historical rule" (legacy attempts, bindings written before this change, ordinary types, refactoring).

**Semantics fixed for the next increments**

| Situation                                      | Rule used                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Legacy attempt or binding without the value    | Historical `met()` (no regression check); unchanged by deployment                                 |
| New bug-fixing attempt after this change       | Pinned `1`, read from the binding in the same transaction that pins the baseline (no race)        |
| Retry, recovery, replay of the same evaluation | Reads the pinned value from the binding, never the current code default                           |
| Regrade with original inputs                   | Same pinned value (increment 2 must read it in `RegradeInputs`)                                   |
| Explicit regrade against current configuration | Existing opt-in workflow; recording a new binding is out of scope here and decided in increment 2 |
| Ordinary, refactoring, unknown type            | `null`; existing paths unchanged                                                                  |

**Files**

- New `src/main/resources/db/migration/V145__attempt_binding_type_rule_version.sql`: additive nullable `integer` column plus `CHECK (type_rule_version IS NULL OR type_rule_version >= 1)`. No existing row is touched. Take a new number if V145 is used in develop before merge.
- `entities/AttemptTemplateBindingEntity` (`@Column(updatable = false)`), `services/AttemptTemplateBindingService` (pin in `newBinding`, getter), `bugfix/application/BugFixGrading` (constant and `ruleVersionForNewAttempt`).
- Tests: `BugFixGradingTest.onlyABugFixingChallengePinsTheNoRegressionRuleForANewAttempt` (bug fixing -> 1; refactoring, ordinary, no type and null challenge -> null); `AttemptTemplateBindingIntegrationTest` (ordinary binding reads `null`; the bug-fixing attempt reads `1` after reload, including after the teacher edits the challenge); `FlywayUpgradePostgresTest` (now 54 migrations, latest `145`, column exists, no pre-existing row has a value).

**Tests run** (backend, `mvn clean test -Dtest='BugFixGradingTest,BugFixVerdictTest,AttemptTemplateBindingServiceTest,AttemptTemplateBindingIntegrationTest,AttemptTemplateBindingPostgresTest,FlywayUpgradePostgresTest,FlywayMigrationResolutionTest'`): **121 tests, 0 failures, 0 errors**, including the binding against real Postgres and the fresh/upgrade Flyway tests. Log: `C:/Users/gabi-/AppData/Local/Temp/inc1.log`.

- Red/green check: with the `newBinding` pin removed, `pinsTheCertifiedBaselineAndRefusesNewAttemptsAfterAnUnvalidatedEdit` fails; restored afterwards (log `inc1-red.log`).
- `checkstyle:check` and `pmd:check` report nothing in the touched files. The 26 Checkstyle violations from develop (`PublicationSnapshot`, `PublicationEvidence`, `PublishedCompositionPort`, `CompositionValidator`) remain and are not part of this work.

**Not run / open**

- Full `mvn verify` (not authorized). The JPA read path of `typeRuleVersion(attempt)` is only exercised through the binding entity in the integration test, not through the service getter itself.
- The in-flight legacy attempt case (binding row exists, value null) is covered by the column being nullable and by the read returning `null`, but no test reloads a pre-existing row after the migration beyond the Flyway upgrade assertion.
- Frontend: nothing needed for this increment.

**Next action:** increment 2, bug-fixing no-regression condition. Mark it In progress first. Read `typeRuleVersion` where the evaluation references are pinned (`EvaluationService.referencesOf`, `SandboxResultProcessor`, `RegradeInputs`), carry it on `EngineResult` like `evaluatedBaselineId`, and make `BugFixVerdict` strict only for version 1 (plus the `!ignored && !notExecuted` guard).

### 2. Bug-fixing no-regression condition — Verified OK (backend, local only)

- Agent/date: Claude, 2026-11-01
- Worktree / branch / HEAD: backend `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`, `feature/bug-fixing-refactoring-rubrics`, base `735f87e36`, increments 1 and 2 **uncommitted** (21 changed paths). Frontend untouched.
- Authorization: implementation / focused tests (no commit, push, PR, full verify, deploy).

**What changed**

- `BugFixVerdict`: `metWithoutRegressions()` (= `met()` and no regression) and `ofExecutedTests(...)`, which counts a case as passing only if it is `passed && !ignored && !notExecuted`. `of(...)` and `met()` are untouched (historical).
- `BugFixGrading.apply(challenge, result, ruleVersion)`: strict only when `ruleVersion >= NO_REGRESSION_RULE_VERSION` (1). Strict mode uses `ofExecutedTests` and `metWithoutRegressions`, and reports the regression item as `ERROR` instead of `WARNING`. The old `apply(challenge, result)` delegates with `null` (historical). Separate reasons are kept with the existing message keys: `NOT_FIXED_KEY` for an unfixed bug, `REGRESSIONS_KEY` for a regression (counts only, no test names or bodies). No new i18n key was needed.
- `BugFixEvaluationReferences` gained `typeRuleVersion` (4th component) and keeps a 3-argument constructor meaning "historical rule".
- The pinned version is read from the attempt binding and passed to `apply` in: `EvaluationService` (sync path, via `referencesOf`), `SandboxResultProcessor` (async production path; `AttemptTemplateBindingService` injected optionally, absent means historical), `RegradeInputs.references` and `retestReferences`, `RegradeEvaluator`, `LocalRegradeRunner`, and `RegradeCopies.bugFixReferencesOf` (a retest stores only commits and baseline, so the attempt's pinned version is re-attached when the stored override is read).
- Not touched: `BugFixVerdict.of` callers outside the grader (none exist), starter and draft preview validation, `GradingPlanCalculator`, refactoring.

**Tests run** (backend)

- `mvn test -Dtest='BugFixVerdictTest,BugFixGradingTest'` -> 29 tests, 0 failures.
- `mvn test -Dtest='RegradeCopiesTest,*Regrade*Test,RegradeInputs*Test,*Retest*Test,BugFix*Test,EvaluationService*Test,SandboxResultProcessor*Test,AttemptTemplateBinding*Test'` -> 554 tests, 0 failures, 0 errors (an earlier, broader run with `SandboxResultListener*Test` included reached 586, 0 failures). Logs: `C:/Users/gabi-/AppData/Local/Temp/inc2.log`, `inc2-wide.log`.
- Acceptance-matrix rows now covered at the grader boundary: fixed and all kept -> eligible; bug still present -> not passed with the unfixed reason and no regression blame; fixed but an original test fails -> not passed with the regression reason even with a perfect score; original test missing from the run -> not passed; skipped or not-executed counted as broken, not passed; baseline with no original failure -> not passed (no vacuous success); compile failure -> not passed; no pinned version -> regression still only warns and the attempt passes as before; pinned version on an ordinary or refactoring challenge -> result returned untouched, no baseline lookup. The same input passes under `null` and fails under `1`, which proves the version is what changes the outcome.
- Wiring: `SandboxResultProcessorTest.gradesWithTheRuleVersionPinnedToTheAttemptBinding` (the processor passes version 1 read from the binding); `RegradeInputsRetestReferencesTest` (retest references carry the attempt's version); `RegradeCopiesTest` (a stored retest override keeps the attempt's version).
- `checkstyle:check` and `pmd:check`: nothing in the touched files (Checkstyle first reported 3 `HiddenField` hits in `BugFixEvaluationReferences`, fixed). The 26 Checkstyle violations from develop remain.
- Existing tests changed because the call signature changed: `EvaluationServiceTest`, `RegradeEvaluatorRefactoringTest`, `SandboxResultProcessorTest` (2 bug-fix mocks) stub `apply` with three arguments now; `RegradeCopiesTest` first test no longer asserts instance identity. Refactoring mocks were deliberately left with two arguments.

**Not run / open (carry to the next increments)**

- Full `mvn verify` (not authorized).
- **Retest batch path**: `RetestRepository.findBugFixReferences` builds references from stored retest rows with the 3-argument constructor, so any consumer that reads it directly (instead of through `RegradeCopies`) still grades with the historical rule. Trace its consumers in increment 4 (retest and hybrid) before declaring retests covered.
- **Hybrid plan**: the strict result is applied to the deterministic correction only. `GradingPlanPublicationService` still ignores the type gate (increment 4).
- **Explicit regrade "with current configuration"** does not yet record a new binding; it keeps the attempt's pinned version. Decide in increment 4 whether current-config regrades should move an old attempt to the strict rule (default: no, it needs an explicit opt-in).
- Unit-built `SandboxResultProcessor` and `EvaluationService` instances without the binding service grade with the historical rule; production always has the bean. No test boots the full Spring context for this path.

**Next action:** increment 3, refactoring rubric/policy consistency. Mark it In progress first. Start read-only: confirm how the selected style checks, the pinned baseline and `tests/refactoring.yml` reach `RefactoringGrading`, and which parts of the plan (weight-only versus analyzer-check changes) already hold, before changing anything.

### 3. Refactoring rubric/policy consistency — Verified OK (backend, local only)

- Agent/date: Claude, 2026-11-01
- Worktree / branch / HEAD: backend `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`, `feature/bug-fixing-refactoring-rubrics`, base `735f87e36`; increments 1, 2 and 3 **uncommitted**. Frontend untouched.
- Authorization: implementation / focused tests (no commit, push, PR, full verify, deploy).
- Goal and done-condition: met. One real gap fixed (retest baseline selection ignored style checks) and the missing matrix rows now have tests. Preview and final grading use their own captured inputs; no new shared default, no duplicate threshold store, grading semantics of `RefactoringGrading.apply` unchanged.

**What changed (production)**

- `RefactoringBaselineRepository`: new `findAllByChallengeIdAndTemplateCommitShaAndTestsCommitShaAndStatusOrderByRequestedAtDesc` (derived query, no schema change, no migration).
- `RefactoringGrading.pinBaseline(challenge, template, tests, Set<StyleCheck>)`: newest READY baseline for the commits whose stored `style_checks` equal the given set; rows written before style checks were stored (null/blank) keep matching, as `styleChecksMatch` already does. No match -> existing 409 `PRACTICAL_REFACTORING_BASELINE_NOT_READY`. The 3-argument `pinBaseline` stays for the attempt-start path.
- `RegradeInputs.retestRefactoringReferences(attempt, styleChecks)` uses it; `AttemptRegradeService.requestRetest` now resolves the profile first and passes `profile.getStyleChecks()`, so a retest with the pinned rubric picks the baseline of the pinned checks and a retest with `currentRubric=true` picks the baseline of the current checks (or is refused until it is ready).

**Tests run** (backend; logs `C:/Users/gabi-/AppData/Local/Temp/inc3.log`, `inc3b.log`, `inc3-wide.log`)

- `mvn test -Dtest='RefactoringGradingTest,RegradeInputsRetestReferencesTest,AttemptRegradeServiceRetestTest'` -> 40 tests, 0 failures.
- `mvn test -Dtest=RefactoringBaselineServiceStateTest` -> 11 tests, 0 failures.
- Wide run `Refactoring*Test,*Regrade*Test,RegradeInputs*Test,*Retest*Test,EvaluationService*Test,SandboxResultProcessor*Test,SandboxResultListener*Test,GradingPlanNormalizer*Test,EvaluationRubricServiceTest,ChallengePoolDrawServiceTest` -> **601 tests, 0 failures, 0 errors**.
- New coverage: complexity threshold inclusive at exactly 10 % and failing at 9 %; style-regression limit inclusive at 0 % and failing at 1 %; thresholds read from the pinned baseline policy (a relaxed policy passes what the defaults would fail); invalid pinned manifest -> 409 `BASELINE_NOT_READY`, never ignored; baseline without frozen metrics -> `NOT_PASSED` with quality 0; ignored, not-executed and timed-out tests never preserve behavior even with perfect metrics; compile failure never preserves behavior; style-aware retest selection (newest match, older match, refusal, legacy permissive row); retest uses the pinned rubric's checks and the current rubric's checks respectively; weight-only rubric change leaves the READY baseline and requests nothing, while a style-check change requests another run.
- `checkstyle:check` and `pmd:check`: nothing in the touched files (26 Checkstyle violations from develop remain).

**Not run / open**

- Full `mvn verify` (not authorized). The incomplete-suite branch (`suite.completed()` false) of `behaviorPreserved` still has no dedicated test.
- `requestFor` for a style-check change is asserted through `save(...)` having been called (a new run, or the failed run recorded when the mocked workspace cannot be read); it does not boot a real Sandbox run.
- Not changed because no gap was found: preview comparison (already style-aware and DRAFT-policy aware from the earlier PR), first-grade pinning, attempt-start `requireReady`.
- Hybrid plan, retest batch consumers and published results still do not consult the type gates (increment 4).

**Findings recorded before the change (2026-11-01)**

- Already correct and left alone: `RefactoringGrading.apply` fails closed. Behavior is preserved only when there is at least one case, no compile error, every suite completed and every case is `!ignored && !timedOut && !notExecuted && passed`. Missing submitted metrics raise `PRACTICAL_REFACTORING_METRICS_UNAVAILABLE` (teacher review, not a pass). Frozen thresholds come from the pinned baseline's `policyJson`; an unparsable one raises `BASELINE_NOT_READY` (409).
- Already correct: first grade and non-current regrade use the attempt's pinned profile and baseline together. At attempt start `pinNewAttempt` and `requireReady` run on the same locked challenge, and `requireReady` rejects a baseline whose stored `style_checks` differ from the current profile's.
- Invalidation matrix as implemented: a rubric change publishes `RefactoringRubricChangedEvent` only for `REFACTORING`; `RefactoringBaselineService.requestFor` returns without any Sandbox run when the last baseline for the same commits is not FAILED and `styleChecksMatch`. So a weight-only change reruns nothing and a style-check change requests a new baseline. A test exists for the style-check change (`aChangedRubricDoesNotReuseAReadyBaselineWithOtherStyleChecks`) but none for the weight-only case.
- **Gap found.** `AttemptRegradeService.requestRetest` builds the refactoring references with `RegradeInputs.retestRefactoringReferences` -> `RefactoringGrading.pinBaseline(challenge, template, tests)`, which returns the latest READY baseline for the commits and ignores `style_checks`. The profile used for the retest is the pinned one or, with `currentRubric`, the current one. If either differs from the baseline's style checks, the submitted style score and the frozen one were computed with different rules and the style-regression gate compares unlike values. Plan for this increment: make that selection style-aware and fail closed (existing 409 `BASELINE_NOT_READY`) when no READY baseline matches the profile that will be used.
- Test coverage gaps to close: exact threshold boundaries, ignored/not-executed/timed-out/incomplete-suite/compile-failure cases, pinned policy different from the defaults, invalid pinned manifest, baseline without frozen metrics, weight-only rubric change, style-aware retest selection.

**Next action:** increment 4, hybrid finalization and replay. Mark it In progress first. Start read-only and in this order: (1) trace how a failed deterministic correction becomes the deterministic rows (`GradingPlanRunItemEntity`) of a hybrid run, (2) find every place that publishes or recalculates a grade from rows (`GradingPlanPublicationService`, `GradingRecalculationService`, `PlanRetestGrader`, `GradingPlanRunService.retestProgress`, `MotorCorrectionPublisher`), (3) trace the retest batch consumers of `RetestRepository.findBugFixReferences`. Only then choose the narrow finalization boundary that carries the type gate without touching `GradingPlanCalculator`.

### 4. Hybrid finalization and replay — In progress (4a Verified OK, 4b Blocked on a user decision)

- Agent/date: Claude, 2026-11-01
- Worktree / branch / HEAD: backend `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`, `feature/bug-fixing-refactoring-rubrics`, base `445ffb211` (increments 1 to 3, committed locally, not pushed). 4a is **uncommitted**. Frontend untouched.
- Authorization: implementation / focused tests (no push, PR, full verify, deploy). Commit only when asked.

**Read-only trace (what the hybrid path really is)**

- The hybrid plan belongs to attempts with `GradingEvaluator.LLM`. For them `SandboxResultProcessor.process` marks the engine correction `evidenceOnly` but still applies `BugFixGrading` and `RefactoringGrading`, so the gate is computed and stored only as `quality = 0` and `NOT_PASSED`, indistinguishable from an ordinary low grade. `GradingPlanRunRecovery`/`GradingPlanEvidenceRouting` start the run from that correction (`corrections.findByExecutionId`), which is the evidence of the same pinned inputs.
- The run itself ignores that gate. Each deterministic criterion is measured on its own by `GradingPlanDeterministicEvaluator` from frozen sources and Sandbox facts (it explicitly never invokes the legacy aggregator), and the grade is `GradingPlanCalculator.calculate(policy, rows)` over those rows.
- Four consumers compute or publish a grade from rows and none consults a type gate: (1) `GradingPlanPublicationService.publish` (l.117, then `motor.publishPlan`); (2) `PlanRetestGrader.grade` and `GradingPlanRunService.retestProgress` (retest proposals, rows from `retests.findPlanEvidence` plus the original AI scores); (3) `GradingRecalculationService` (arithmetic recalculation of already-accepted rows with a new plan version, never touches Sandbox); (4) `GradingPlanSimulationService` (must report the gate as unverified).
- Motor-facing facts that constrain the design: `MotorCorrectionPublisher.announce(...)` sends `automaticGrade`, a criteria array and a boolean `requiredMinimumsMet`. Motor recalculates the grade as the sum of `score * weight / 100` over the array (`AnnouncedPlanWeights`, `canAnnouncePlan`), and the agreed minimum-verdict contract lets the consumer **veto approval without changing the grade**. Practical's own adapter `MotorMinimumVerdictContract.requireCompatible` currently insists that the veto equals "some criterion is below its minimum".

**4a. Durable gate evidence — Verified OK (backend, uncommitted)**

- Why it is needed under any design: without it nothing can tell a failed gate from a low grade, and the plan forbids reconstructing it from mutable challenge state.
- `V146__engine_correction_type_gate.sql`: nullable `engine_corrections.type_gate_met boolean`. `null` means no gate recorded: all existing rows, other types, and bug-fixing attempts under the historical rule.
- `EngineResult.typeGateMet` (new nullable field), `EngineCorrectionEntity.typeGateMet` / `applyTypeGate`, persisted in `EngineCorrectionMapper.toCorrection` and `SandboxResultProcessor.finishCorrection`.
- `BugFixGrading.apply` records the gate only under the versioned rule (`typeGateMet = metWithoutRegressions`); under `null` it records nothing, so legacy attempts keep their behavior. `RefactoringGrading.apply` records `verdict.passed()`.
- Tests: `BugFixGradingTest.onlyTheVersionedRuleRecordsItsGateOnTheResult`, `RefactoringGradingTest.theResultRecordsWhetherTheMandatoryGateHeld`, `SandboxResultProcessorTest` (a failed gate is persisted; a correction without a gate keeps it empty), `FlywayUpgradePostgresTest` (55 migrations, latest `146`, column exists, no existing row has a value).
- Commands (backend, logs `C:/Users/gabi-/AppData/Local/Temp/inc4a.log`, `inc4a-wide.log`): `mvn clean test -Dtest='BugFixGradingTest,RefactoringGradingTest,SandboxResultProcessorTest,FlywayUpgradePostgresTest,FlywayMigrationResolutionTest,AttemptTemplateBinding*Test'` -> 185 tests, 0 failures; wider `*Correction*Test,EvaluationService*Test,*Regrade*Test,*Retest*Test,GradingPlan*Test,BugFix*Test,Refactoring*Test,SandboxResult*Test` -> 1282 tests, 0 failures. `checkstyle:check` and `pmd:check`: nothing in the touched files.
- Nothing reads `type_gate_met` yet, so no grade, publication or Motor payload changed.

**4b. Enforcing the gate at the finalization boundary — Blocked: needs a decision**

What is not yet decided is what the published result looks like when the gate failed. Each option reuses the existing payload shape; none changes `GradingPlanCalculator`.

- **Option A, effective grade zero (what the plan text asks for).** Publication and the other consumers wrap the calculated grade into an _effective_ result: grade 0, `requiredMinimumsMet = false`, and zero announced criterion scores so that Motor's recalculation still equals the published grade. The explanatory weighted scores stay in Practical's own persisted result. Matches the legacy `quality = 0` / `NOT_PASSED` parity. Cost: Motor shows every announced criterion as 0, including ones the student did well.
- **Option B, veto only.** Keep the weighted grade and the truthful criterion scores, announce `requiredMinimumsMet = false`, and let Motor veto approval. This is the existing channel, and approval can already be vetoed under a grade that looks high (a failed minimum). Cost: a student sees a high number with "not approved", and Practical's `MotorMinimumVerdictContract` must be relaxed so that a gate-caused veto is accepted. It also deviates from the plan sentence "preserve the type-gate quality-zero behavior".
- **Option C, a synthetic required criterion.** Not available: it needs a new Motor-visible criterion and therefore a changed contract, which this plan does not authorize.

Whichever is chosen, the same gate source has to feed four places: the original run (read `type_gate_met` of the correction of `run.executionId`), the retest proposal (needs the regrade result to keep the gate too, probably one more nullable column on the retest/regrade evidence), the bulk recalculation (read the original run's gate; it must never raise a grade above the gate), and the simulation (report the gate as `unverified`, never as passed). Enforcement applies only when a gate was recorded (`type_gate_met IS NOT NULL`), so legacy runs publish as before.

**Next action:** wait for the decision A or B. Then implement 4b in this order, one verified step each: original publication, replay/duplicate-callback behavior, recalculation, retest proposal, simulation label. Commit 4a first if asked.

### 4b. Enforcing the gate at the finalization boundary (option A) — In progress (steps 1 to 4 Verified OK, uncommitted; steps 5 and 6 Pending)

- Agent/date: Claude, 2026-11-01
- Worktree / branch / HEAD: backend `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`, `feature/bug-fixing-refactoring-rubrics`, HEAD `bb62396a7` (4a committed locally, not pushed); steps 1 to 4 are **uncommitted**. Frontend untouched.

**Steps 1 to 4 — Verified OK (backend)**

- Step 1, helper. New `engine/rubric/plan/GradingPlanTypeGate` (separate class, `GradingPlanCalculator` untouched). `apply(calculated, gateMet)` returns the same calculated result when the gate is null or held; when it failed it returns the effective result: grade `0.00`, `suggestedPass=false`, every applicable criterion with score and contributions zero (weights unchanged), not-applicable criteria untouched, and `failedMinimumItemIds` recomputed from the zero scores so the minimum verdict still matches the criteria (the veto itself travels in the gate flag). The weighted result stays available as `explanatory()`.
- Step 2, original publication. `GradingPlanPublicationService.publish` reads `type_gate_met` from the correction of `run.executionId`, applies the helper, and uses the effective result for `canAnnouncePlan`, the contract check, the stored `automaticGrade`, the student feedback criterion points and the Motor announcement. `MotorCorrectionPublisher.publishPlan(..., typeGateFailed)` (new overload; the 3-argument one delegates with `false`) announces `requiredMinimumsMet = noFailedMinimums && !typeGateFailed`. The persisted `GradingPlanViews.Result` keeps the weighted explanation and gained an optional `type_gate_met` (omitted when null, so old responses are unchanged). Motor payload shape is unchanged: zero grade, zero criterion scores, weights totalling 100, veto false.
- Step 3, replay. A duplicate publish returns the same publication and announces nothing twice (asserted in the new integration test; the existing `publications.existsById` guard is untouched). The gate is read once, before the first publication, from an immutable correction.
- Step 4, bulk recalculation. `GradingRecalculationService.recalculated` runs the calculated grade through the helper with the gate of the original run's correction, so a recalculation can never raise a failed-gate grade above zero. Constructor gained the corrections repository.
- Tests: `GradingPlanTypeGateTest` (8: untouched without or with a held gate, perfect weighted score and LLM 100 cannot compensate, plan order and effective weights kept, minima recalculated, plan without minima, LLM-only plan, not-applicable criterion); `MotorCorrectionPublisherTest` (zero grade announced with zero criteria, weights totalling 100 and the veto; no veto change without a failed gate); `GradingPlanRunIntegrationTest.aFailedMandatoryGateCannotBeRestoredByThePerfectScoresOfTheOtherCriteria` (real publication: outbox payload quality 0, `required_minimums_met=false`, zero criteria, weighted explanation kept, effective quality 0 for the student read, duplicate publish idempotent; it fails when the gate is ignored, checked by temporarily passing `null`); `GradingRecalculationServiceTest` (+2: failed gate keeps the recalculated grade at zero, a held gate leaves it as computed).
- Existing tests changed because the Motor call signature changed: two stubs of `publishPlan` in `GradingPlanRunIntegrationTest` (including one `never()` verification that would otherwise have passed vacuously) now use the 4-argument overload; `GradingRecalculationServiceTest` constructors take the corrections mock.
- Commands (logs `C:/Users/gabi-/AppData/Local/Temp/inc4b1.log`, `inc4b2.log`, `inc4b2-red.log`, `inc4b4.log`, `inc4b-wide.log`): `mvn test -Dtest='GradingPlanRunIntegrationTest'` -> 71 tests, 0 failures; `GradingRecalculationServiceTest` -> 22; wide `GradingPlan*Test,GradingRecalculation*Test,MotorCorrectionPublisherTest,Motor*Test,*Correction*Test,AttemptGradeAdjustment*Test,*Retest*Test,EvaluationService*Test,SandboxResult*Test,BugFix*Test,Refactoring*Test` -> **1354 tests, 0 failures, 0 errors**. `checkstyle:check` and `pmd:check`: nothing in touched files (one line-length hit of mine in `GradingRecalculationService` was fixed).
- Not run: full `mvn verify`.

**Steps 5 and 6 — Pending**

- Step 5, retest proposal (`PlanRetestGrader.grade`, `GradingPlanRunService.retestProgress`). Its measurements come from the regrade's plan evidence, and the regrade result (`RegradeEvaluator` -> `EngineRegradeMapper.finished`) drops `typeGateMet`, exactly as the correction did before 4a. It needs the gate stored with the regrade evidence (probably one more nullable column on the retest/regrade evidence) and then the same helper before the proposal is shown. Until then a retest proposal of a hybrid run can still show an approving number. Only a teacher-confirmed retest batch publishes it, but the number is misleading.
- Step 6, simulation (`GradingPlanSimulationService`). A weights-only simulation proves nothing about the mandatory condition. For the two exact types it must state the condition as unverified; never a pass. Needs a small optional field on the simulation response.
- Also open: the student-facing text. The effective result is zero with the veto, but the safe feedback content does not yet say that the mandatory condition failed (increment 7).

**Authorization and status lines of the original 4b entry**

- Decision (user, 2026-11-01): **option A**. When a recorded gate failed, the effective result is grade 0 with the approval veto, and the announced criteria carry zero scores so Motor's recalculation still equals the published grade. The explanatory weighted scores stay in Practical's own persisted result. Applies only where `type_gate_met` is not null; legacy runs publish as before.
- Goal and done-condition: original publication, replay/duplicate callbacks, recalculation, retest proposal and simulation all apply the same effective result for the same pinned inputs; `GradingPlanCalculator` untouched; ordinary plans identical; no second Sandbox run.
- Order, one verified step each: (1) a single pure helper that turns a `CalculatedGrade` plus the gate into the effective result; (2) original publication; (3) replay; (4) bulk recalculation; (5) retest proposal; (6) simulation label.
- Current authorization: implementation / focused tests (commit when asked; no push, PR, full verify, deploy).
- Tests run: none yet.
- Next action: read `GradingPlanPublicationService` end to end and `AnnouncedPlanWeights` to choose where the helper lives.

### 4b steps 5 and 6. Retest proposal gate and simulation label — Verified OK (backend, uncommitted)

- Agent/date: Claude, 2026-11-01
- Worktree / branch / HEAD: backend `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`, `feature/bug-fixing-refactoring-rubrics`, HEAD `d20781ccb` (4b steps 1 to 4, local, not pushed); steps 5 and 6 are **uncommitted** (20 paths). Frontend untouched.
- Authorization: implementation / focused tests (commit when asked; no push, PR, full verify, deploy).

**Step 5, retest proposal — Verified OK**

- Where the gate is kept: `attempt_regrade_plan_evidence.type_gate_met` (`V147__regrade_plan_evidence_type_gate.sql`, nullable boolean; `null` means no gate was recorded, so every existing row and every other type is unchanged). It is the evidence row the proposal already reads, so no new table and no column on `attempt_regrades`.
- How it travels: `RegradeOutcome` gained a non-persisted `typeGateMet` component (existing factories pass `null`; `finished(..., typeGateMet)` is new), `EngineRegradeMapper.finished` copies it from `EngineResult`, and both runners record it after grading through the new default method `RegradeEvidenceRecorder.recordTypeGate` (`LocalRegradeRunner` for local runs, `RegradeResultHandler` for remote ones), implemented by `PlanRetestEvidenceRecorder` with `RetestRepository.recordPlanEvidenceTypeGate` (write once, `WHERE type_gate_met IS NULL`; a recorder failure only logs, like the evidence insert).
- Where it is applied: `PlanRetestGrader.grade` (grade computed from the new measurements) goes through `GradingPlanTypeGate.apply`, and `PlanRetestGrader` progress (grade of a finished retest run) through the new `GradingPlanTypeGate.effectiveGrade`. A failed gate proposes `0.00`; a held or missing gate leaves the proposal untouched.
- Tests: `PlanRetestGraderTest` (+2), `PlanRetestReinferenceTest` (+2), `EngineRegradeMapperTypeGateTest` (new, 2), `RegradeResultHandlerTest` (+2: gate recorded only when one applies), `RetestRepositoryPostgresTest` (+1 against real Postgres: no row yet, no gate recorded, write once, read back), `FlywayUpgradePostgresTest` (56 migrations, latest `147`, column exists and no existing row has a value).
- Not covered by a test: `LocalRegradeRunner` recording the gate (no test class exists for that runner; the handler path is covered).

**Step 6, simulation — Verified OK**

- `GradingPlanSimulationViews.Response` gained an optional `mandatory_condition` (omitted when null). The service sets `UNVERIFIED` for exactly bug-fixing and refactoring challenges (persisted catalog type, never the request) and nothing for any other type. The weighted cases are still shown as before; the field only states that the simulation cannot prove the condition.
- Tests in `GradingPlanSimulationIntegrationTest` (+3): ordinary challenge omits the field; bug fixing and refactoring report `UNVERIFIED` while the weighted result is unchanged.

**Commands** (backend; logs `C:/Users/gabi-/AppData/Local/Temp/inc5a.log`, `inc5b.log`, `inc5c.log`, `inc5-wide.log`)

- `mvn clean test -Dtest='EngineRegradeMapperTypeGateTest,RegradeResultHandlerTest,RetestRepositoryPostgresTest,FlywayUpgradePostgresTest,FlywayMigrationResolutionTest,PlanRetest*Test,LocalRegrade*Test,SandboxRegradeRunnerTest'` -> 119 tests, 0 failures.
- `mvn test -Dtest=GradingPlanSimulationIntegrationTest` -> 27 tests, 0 failures.
- Wide `GradingPlan*Test,GradingRecalculation*Test,Motor*Test,*Correction*Test,AttemptGradeAdjustment*Test,*Retest*Test,*Regrade*Test,RegradeInputs*Test,EvaluationService*Test,SandboxResult*Test,BugFix*Test,Refactoring*Test,AttemptTemplateBinding*Test` -> **1537 tests, 0 failures, 0 errors**.
- `checkstyle:check` and `pmd:check`: nothing in the touched files (two Javadoc/line-length hits of mine were fixed; the 26 Checkstyle violations of develop remain).

**Increment 4 status:** 4a, 4b steps 1 to 6 are all implemented and verified for what the recorded tests cover. Still open for later increments: the student-facing text that says the mandatory condition failed (increment 7), the retest batch stored references (`RetestRepository.findBugFixReferences` builds references without the rule version; it is read through `RegradeCopies`, which re-attaches the attempt's version), and a full `mvn verify`.

**Next action:** increment 5, authoring/read projections. Mark it In progress first. Read-only start: check what the existing rubric and grading-plan read DTOs already expose for these two types and whether a teacher UI can show the mandatory condition from type alone, before adding any optional metadata.

### 5. Authoring/read projections — Verified OK (backend, uncommitted)

- Agent/date: Claude, 2026-11-01
- Worktree / branch / HEAD: backend `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`, `feature/bug-fixing-refactoring-rubrics`, HEAD `d20781ccb`; **uncommitted**: the 4b steps 5 and 6 plus this increment (30 paths). Frontend untouched.
- Authorization: implementation / focused tests (no commit unless asked, no push, PR, full verify, deploy).

**Inventory (read-only)**

- Teacher rubric read (`EvaluationRubricResponse`) has no type and no condition, and needs none: the teacher UI already receives the persisted `challengeType` in the rubric tab, and the refactoring policy summary and baseline state already come from the existing baseline and preview responses (`min_complexity_improvement_pct`, `max_style_regression_pct`, status). So **the teacher side needs no backend field**; increment 6 derives the mandatory-condition panel from the type.
- Student side: a refactoring correction already carries the `refactoring` evidence (behavior and maintainability) and a bug-fixing one carries `BUG_FIX` feedback items. What was missing is the **version of the rule pinned to the attempt** (a legacy bug-fixing attempt follows the historical rule, so a UI cannot assume the no-regression text), and two plan read fields that contradicted the effective result.
- Current requirements before an attempt starts need no field either: every new bug-fixing attempt is pinned to the current rule, so the pre-attempt text is the no-regression one.

**What changed (backend)**

- New `dtos/MandatoryConditionView(kind, rule_version)`: public, no tests/prompts/thresholds. `kind` is `BUG_FIXING` or `REFACTORING`, decided only by the persisted catalog type; `rule_version` is the version pinned to the attempt and is omitted for the historical rule and for refactoring. `of(challenge, version)` returns `null` for every other type.
- `AttemptDetailResponse.mandatory_condition` (optional, omitted when null), built in `AttemptService.toDetailResponse` from the attempt binding (`typeRuleVersion`). Ordinary attempts keep the response unchanged.
- Two contradictory approval fields fixed after the 4b effective result: `GradingPlanViews.Result.suggested_pass` is now false when the recorded gate failed (the weighted grade stays as the explanation), and `CorrectionQueryService` computes `required_minimums_met` as "no failed minimum **and** the gate did not fail", matching the veto Motor receives. Before this, the read API answered `true` next to a zero quality.
- No new endpoint, no permission entry, no migration, no write on GET.

**Tests and evidence** (backend; logs `C:/Users/gabi-/AppData/Local/Temp/inc5p.log`, `inc5sd.log`, `inc5-wide.log`)

- `MandatoryConditionViewTest` (5: bug fixing with and without version, refactoring, every other type and null, snake_case JSON with absent fields omitted); `AttemptQueryControllerTest` (ordinary attempt has no `mandatory_condition`; a bug-fixing one serializes `kind` and `rule_version`); `AttemptTemplateBindingIntegrationTest` (real attempt: bug fixing reads `BUG_FIXING` / version 1, the ordinary control reads `null`); `GradingPlanRunIntegrationTest` (a failed gate gives `suggested_pass=false` and `required_minimums_met=false` in the student read).
- Contract: `SpringDocConfigTest` now pins `GradingPlanResult` (+`type_gate_met`), `GradingPlanSimulationResponse.mandatory_condition`, `AttemptDetailResponse.mandatory_condition` and the `MandatoryCondition` schema (`kind`, `rule_version`). **This test had been failing since the 4b change that added `type_gate_met`; I had not run it after that change.** It was found and fixed here.
- `mvn test -Dtest='*Controller*Test,*Contract*Test,*Wire*Test,*OpenApi*Test,SpringDocConfigTest,GradingPlan*Test,Attempt*Test,Correction*Test,*Retest*Test,*Regrade*Test,MandatoryCondition*Test,BugFix*Test,Refactoring*Test,SandboxResult*Test,EvaluationService*Test'` -> **2566 tests, 0 failures, 0 errors**. `checkstyle:check` and `pmd:check`: nothing in the touched files.

**Not done / open**

- Full `mvn verify`, and a real HTTP gateway check, were not run.
- The student correction response for a **non-plan** bug-fixing attempt does not need the new field (its `feedback_items` already explain it); the published-plan response still sends `feedback_items: []`, so a bug-fixing plan result tells the student only through `grading_plan.type_gate_met` and the zero grade. Explaining it in words is increment 7.
- Retest batch views were not given a gate field; the proposal is already corrected server-side.

**Next action:** increment 6, teacher rubric UI (frontend). Mark it In progress first, in the frontend worktree on `feature/bug-fixing-refactoring-rubrics`. Read-only start: `docs/design/SKILL.md`, the accessibility and ui-standardization guidance, `AGENTS.md`, and the rubric/grading-plan tab containers; confirm the installed `@2026-p4-fe/ui` APIs of `GenericCallout`, `GenericDisclosure` and `GenericDataList` before writing markup. First fix the frontend base: it is still at `7f53f7f72` and `develop` has moved.

### 7. Student requirements and feedback — backend part Verified OK, student screen Pending (blocked on increment 6)

- Agent/date: Claude, 2026-11-01
- Worktree / branch / HEAD: backend `C:/Users/gabi-/AppData/Local/Temp/tpi-preview-snapshot-transaction`, `feature/bug-fixing-refactoring-rubrics`, HEAD `d20781ccb`; 30 paths uncommitted (4b steps 5 and 6, increment 5; the user has not answered the commit question). Frontend untouched.
- Dependency note: the plan lists 7 after 4 to 6. Increment 6 (teacher rubric UI) was skipped at the user's request; only the backend half of 7 is independent of it and is done here. Anything that needs a student screen is left open.
- Goal and done-condition: a student can understand the required outcome and the effective result without private content or contradictory scores. Backend: the published plan result of a bug-fixing or refactoring attempt whose mandatory condition failed explains it with the same student-safe items a non-plan attempt already gets; nothing private is added; ordinary feedback unchanged.
- Current authorization: implementation / focused tests (no commit unless asked, no push, PR, full verify, deploy).

**Status: backend part Verified OK (uncommitted). Student screen and pre-attempt wording: Pending, blocked on increment 6.**

**What changed (backend)**

- `CorrectionQueryService.publishedResponse`: when the published plan result carries `type_gate_met = false`, `feedback_items` and `feedback` now include the student-safe explaining items of the same attempt's evidence correction, filtered to the `BUG_FIX` and `REFACTORING` categories, and passed through the same hidden-case filter a non-plan student read already uses (`studentFeedbackItems`, `hiddenCaseNames`). They are the counts-only messages (`feedback.bugFix.notFixed`, `feedback.bugFix.regressions`, the refactoring behavior and maintainability messages), so no test name, body, prompt or threshold is added. With no gate recorded or a held gate the response is exactly as before (empty `feedback_items`, only the summary in `feedback`).
- `BugFixGrading.CATEGORY` and `RefactoringGrading.CATEGORY` became `public` so the read side does not duplicate the literals.
- No new endpoint, field, migration or message key was needed. Increment 5 already covers the pinned rule (`mandatory_condition`) and the consistent `required_minimums_met` / `suggested_pass`.

**Tests and evidence** (backend; logs `C:/Users/gabi-/AppData/Local/Temp/inc7a.log`, `inc7-wide.log`)

- `CorrectionQueryServiceTest` (+3, 41 total): a failed gate on a published plan yields exactly the `BUG_FIX` and `REFACTORING` items (an unrelated `STYLE` item is not leaked) and puts their messages next to the summary; a held gate and an absent gate leave `feedback_items` empty and `feedback` equal to the summary.
- `mvn test -Dtest='*Controller*Test,*Contract*Test,SpringDocConfigTest,GradingPlan*Test,Attempt*Test,Correction*Test,*Retest*Test,*Regrade*Test,MandatoryCondition*Test,BugFix*Test,Refactoring*Test,SandboxResult*Test,EvaluationService*Test'` -> **2500 tests, 0 failures**. `checkstyle:check` and `pmd:check`: nothing in the touched files (one Javadoc placement hit of mine was fixed).

**Open (cannot be closed without the frontend)**

- A student screen for the published plan result that renders the new items and the `mandatory_condition` text (pinned requirements once an attempt exists, current requirements before it starts, infrastructure failures worded differently from a content failure). Needs increment 6 first for the shared copy and components, and the i18n entries in es/en/pt.
- Not run: full `mvn verify`; a real-gateway check; an end-to-end test that stores real engine-correction feedback JSON instead of building it through `EngineCorrectionMapper`.
- Infrastructure versus content failure for hybrid results is already separated server-side (a missing correction or baseline refers to the teacher and never sets a gate), but no student-facing string for it was added.

**Next action:** increment 6, teacher rubric UI in the frontend worktree. Mark it In progress first, update the frontend base (`7f53f7f72` is stale), read `AGENTS.md`, `docs/design/SKILL.md`, the accessibility and ui-standardization skills, and confirm the installed `@2026-p4-fe/ui` component APIs before writing markup. Then 7's student screen.

### 6. Teacher rubric UI — Verified OK (frontend, uncommitted; manual accessibility checks Pending)

- Agent/date: Claude, 2026-11-01
- Worktree / branch / HEAD: frontend `C:/Users/gabi-/orca/workspaces/2026-PIV-TPI-FE/New-types-of-challenges`, `feature/bug-fixing-refactoring-rubrics`, fast-forwarded from `7f53f7f72` to `1bdc23330` (current `origin/develop`; develop no longer imports the deleted accent service, so its verify is expected to be green again). Untracked docs preserved. Backend: `dd70e5d54` (local, not pushed), all increments 1 to 5 and 7 (backend) committed.
- Goal and done-condition: only for the exact types `BUG_FIXING` and `REFACTORING`, the rubric tab shows (1) a read-only "mandatory conditions" explanation that no weight can disable, (2) the existing configurable controls untouched with a note that scoring is additional, and for refactoring (3) a read-only summary of the current policy that routes to the existing editor instead of a second form. Ordinary types render exactly as before. Strings in es/en/pt. Keyboard, focus, contrast, non-colour labels, 200 % zoom preserved. Existing shared Generic components only.
- Current authorization: implementation / focused tests (commit when asked; no push, PR, full verify, deploy).

**What changed (frontend, all under `src/app/features/challenges/practical-challenges/` unless noted)**

- `data-access/mandatory-conditions.ts` (+ spec): `mandatoryConditionKind(type)` matches only the exact catalog values `BUG_FIXING` and `REFACTORING` (no case folding, no guessing from language or name; anything else, including a missing type, returns null) and `referenceRunState(facts)` summarizes the reference run in one state: `unknown, ready, pending, notRun, stale, invalid, failed`. A technical failure (`FAILED` run or a failed read) is `failed`, kept apart from `invalid` (the code or tests are wrong).
- `ui/mandatory-conditions-panel/` (component, `.css`, spec): read-only panel composed from `GenericCallout` (tone info, `live=false` so it is not announced on every load) and `GenericButton`. It states the two conditions of the type, that no weight, preset, library profile or AI criterion can disable them, that the rubric scoring is additional, the reference run state in words, and for refactoring the thresholds the backend last reported (or says they are unknown and where they live) plus an "Edit the policy" button. No switch, input or checkbox exists in it. For bug fixing it says the no-regression rule applies to attempts started from now on and earlier ones keep the rule they started under (matches the backend pin).
- `pages/rubric-authoring-tab/`: new optional inputs `referenceRun`, `minComplexityImprovementPct`, `maxStyleRegressionPct`, output `editPolicy`, and `mandatoryKind` computed from `challengeType`. The panel is rendered above the editors in **every** mode (legacy rubric editor, LLM rubric, hybrid plan), outside the evaluator `@if` chain. Nothing below it changed.
- `pages/template-authoring-v2-page/`: `mandatoryReferenceRun` from the bug-fixing or refactoring baseline the page already holds (a 403 is not shown as a service failure), thresholds from the last refactoring preview, and `openRefactoringPolicy()` which uses the existing `selectTab('content')` + `selectFile('tests/refactoring.yml')` (it does not invent the file when absent). No second threshold form, no new request.
- `src/assets/i18n/{es,en,pt}.json`: `rubricAuthoring.mandatory.*` (27 lines added per language, nothing else changed). `check:i18n` OK.

**Tests and evidence** (frontend; logs `C:/Users/gabi-/orca/workspaces/2026-PIV-TPI-FE/fe-t1.log` ... `fe-t7.log`)

- Runner: `npx ng test --no-watch --include=<spec>` (the Angular builder, which now works because the UI kit is 0.14.0).
- New: `mandatory-conditions.spec.ts` (15), `mandatory-conditions-panel.component.spec.ts` (17), `rubric-authoring-tab` (+7: panel for bug fixing and refactoring, absent for other types, unknown type and a wrongly cased type, above the editor, forwards the reference run and thresholds, forwards the edit action, present in the hybrid-plan mode), `template-authoring-v2-page` (+5: reference run and thresholds, no thresholds before a preview, invalid versus failed, opens the policy file, does not invent it).
- The four affected suites together: **6 files, 523 tests, 0 failures**. `npm run check:fast`: OK (ESLint 0 errors, Prettier, ui-kit, i18n, tokens). `npm run ui:review:pr`: no remaining findings in the changed lines after moving the panel styles to a `.css` file (UI-010); it lists 12 findings in lines this work did not touch.
- The whole feature directory (`practical-challenges/**/*.spec.ts`): 262 of 263 files and 4201 tests pass. The one failing file, `challenge-content-page.http.spec.ts` (10 tests, SQL setup), **fails identically on a clean checkout of develop `1bdc23330`** (checked in a temporary worktree, removed afterwards), so it is not caused by this work and was left alone.

**Stale specs of my previous PR (#2004), fixed here.** Three tests in `template-authoring-v2-page.component.spec.ts` still expected the old preview that sent only non-test files; they never ran then because the Angular test runner was blocked. They now describe the real contract (the complete draft, tests included, is sent; the rejection copy names `tests/refactoring.yml`), plus one new test that an unsafe path is still refused before sending. This is a correction of expectations, not of behavior.

**Not done / open**

- `/impeccable audit` was not run (the Impeccable skill is not installed here). Manual checks are Pending: keyboard-only walk, a screen reader pass, contrast in light and dark themes, color-blindness emulation and 200 % zoom. The panel carries meaning in text only, no color, and is a callout of the kit, but none of that was verified by hand.
- Teacher states of the plan that were already handled by the tab (save conflict, pending prompt approval, evaluator unavailable) were left untouched and are not re-tested here. A "zero correctness weight still shows the panel" test was not written separately: the panel does not read any weight, so it cannot depend on one.
- No browser run; the screens were not looked at.
- Full `npm run verify` was not run.

**Next action:** 7's student screen. Mark it In progress first. It needs the backend `mandatory_condition` (attempt detail) and the explaining `feedback_items`: render the pinned requirement once an attempt exists, the current one before it starts, and word an infrastructure failure differently from a content failure. Read the student attempt and result screens first and reuse this panel's copy where it fits.

### 7. Student screen (frontend half) — Verified OK (uncommitted; manual checks Pending)

- Agent/date: Claude, 2026-11-01
- Worktree / branch / HEAD: frontend `C:/Users/gabi-/orca/workspaces/2026-PIV-TPI-FE/New-types-of-challenges`, `feature/bug-fixing-refactoring-rubrics`, `e99f1469d` (increment 6 committed locally, not pushed; the three user docs stay untracked). Backend: `dd70e5d54` (local, not pushed), which already exposes `mandatory_condition` on the attempt detail and the explaining `feedback_items` on a published plan result.
- Goal and done-condition: a student reads the required outcome and the effective result without private content or contradictory scores. (a) Before an attempt starts, the current requirement; (b) once it exists, the requirement pinned to that attempt (a legacy bug-fixing attempt keeps the historical wording); (c) a result whose mandatory condition failed says so with the explaining items, next to a zero grade; (d) an infrastructure failure reads differently from a content failure. Ordinary challenge types render exactly as before. es/en/pt. Only existing `Generic*` components and tokens.
- Current authorization: implementation / focused tests (commit when asked; no push, PR, full verify, deploy).

**Decision per point (read before writing)**

- (a) before an attempt starts and (b) once it exists needed new code: `AttemptDetail` had no `mandatoryCondition`, and neither the launch brief nor the context panel said what an attempt must meet.
- (c) a failed condition next to a zero grade and (d) a platform failure worded differently were **already covered by the existing `EvaluationResultPanelComponent`** (grade, "not passed" message and the `feedback` list; `ERROR` has its own warning tone and text). Since the backend now puts the explaining lines in `feedback`, no code was added there; the behavior is pinned by two new tests instead.

**What changed (frontend, under `src/app/features/challenges/practical-challenges/` unless noted)**

- `data-access/practical-challenges.models.ts`: `AttemptDetail.mandatoryCondition?: { kind, ruleVersion? }`.
- New `ui/attempt-requirement-notice/` (component, `.css`, spec): student-worded `GenericCallout` (info, `live=false`) saying that besides the grade the delivery must meet the requirement, otherwise it does not pass even with a high score. Bug fixing: the originally failing tests must pass and, when `keepsPassingTests` is true, the already passing ones must keep passing. Refactoring: regression tests must run and pass, and the code must improve in complexity without worsening style beyond what the assignment allows. It names no test, threshold or policy file.
- `ui/attempt-launch-brief`: optional `mandatoryKind` input, shows the notice for a new attempt. `pages/attempt-launch-page`: computes it from the exact challenge type (`mandatoryConditionKind`).
- `ui/attempt-context-panel`: optional `mandatoryCondition` input; `keepsPassingTests` is true unless the attempt is bug fixing without a pinned rule version (the historical rule), so the text never promises a check the attempt will not get. `pages/attempt-workspace-page` passes `attemptData.mandatoryCondition`.
- `src/assets/i18n/{es,en,pt}.json`: `practicalUi.requirement.*` (12 lines per language, nothing else changed). `check:i18n` OK.

**Tests and evidence** (frontend; logs `C:/Users/gabi-/orca/workspaces/2026-PIV-TPI-FE/fe-s1.log` ... `fe-s4.log`, `fe-all.log`)

- `attempt-requirement-notice` spec (6): bug fixing both lines, historical rule only the first, refactoring, the flag ignored for refactoring, no threshold/percent/policy file leaked, not a live region. `attempt-launch-brief` (+2), `attempt-context-panel` (+4), `attempt-launch-page` (+2: both types show it, an ordinary type does not), `attempt-workspace-page` (+3: pinned v1, historical rule, none), `evaluation-result-panel` (+2: zero grade with the reasons; platform error worded differently), `mandatory-conditions.spec.ts` (+1: the attempt detail of the backend arrives with the names of the model through the real case-converter interceptor).
- `npm run check:fast` OK (ESLint 0 errors). `ui:review:pr`: nothing reported on the changed lines.
- Whole feature directory: **263 of 264 files, 4221 tests pass**. The one failing file is `challenge-content-page.http.spec.ts` (10 tests), which fails identically on clean develop `1bdc23330` (see increment 6).

**Not done / open**

- Manual checks still Pending for this notice too: keyboard walk, screen reader, contrast in both themes, color-blindness emulation, 200 % zoom. No browser run. `/impeccable audit` not run (skill not installed).
- `attempt-preparing-page` also hosts the launch brief but was not given the kind: it appears after the student already started, and the working screen then shows the pinned requirement.
- A hybrid result with a **held** gate shows no verdict (the published plan response carries none), so `EvaluationResultPanel` renders it with the "not passed" wording. That is existing behavior of plan results, independent of this work, and was not touched.
- Full `npm run verify` and the backend `mvn verify` were not run (increment 8).

**Next action:** increment 8, regression proof and integration. Mark it In progress first. Run the acceptance matrix with ordinary-type controls; run the full `mvn -B clean verify` and `npm run verify` (authorization to be confirmed with the user); do the manual accessibility checks; re-check migration numbers V145 to V147 with `git fetch`; and decide with the user how to split and open the PRs (backend first, frontend after, since the frontend reads `mandatory_condition`).

### 7b. Manual browser checks of increments 6 and 7 — Verified with errors, then fixed (2026-11-01)

- How: mock (`MOCK_AUTH_PORT=8301 PRACTICAL_AUTHORING_MOCK=1 PRACTICAL_LAUNCH_MOCK=1 node mock-server/server.mjs`) + `ng serve --port 4301 --proxy-config proxy.conf.practical-mock.cjs`; driven with Playwright over the machine's Chrome (scripts kept in the scratchpad, not in the repo). Login at `/o/tup/login` (`/login` does not reach 2FA in the mock). Refactoring and student views use route interception (the mock has no such challenge/`mandatory_condition`).
- Found: the teacher panel showed the raw key `rubricAuthoring.mandatory.BUG_FIXING.lead` (key missing). Fixed with a type-neutral `rubricAuthoring.mandatory.lead` text; tests added for "no untranslated key" in both components (panel 19/19, notice 7/7 pass).
- Verified in browser: contrast (dark worst 7.36:1, light worst 4.92:1, no element under AA); keyboard (policy button reachable by Tab, 2 px focus ring, Enter opens the content tab on `refactoring.yml`); 200 % zoom (no sideways scroll, no clipped text); achromatopsia/deuteranopia/forced-colors screenshots readable (meaning is in text, not color); student notice renders for BUG_FIXING and REFACTORING with the expected list.
- Not done: real screen reader (NVDA/VoiceOver) run; only the accessibility tree was read. `/impeccable audit` not available in SkillHub (npm `impeccable`, install with `npx impeccable install`, not installed). Fix above is uncommitted.

### 7c. `/impeccable audit` of increments 6 and 7 — Verified OK (2026-11-01)

- Installed impeccable with `npx impeccable install` (project). The detector ran regex-only (pages are behind login): no findings, an undercount by its own warning.
- Score 18/20. Fixed: P2 redundant copy in the teacher panel (merged `cannotBeDisabled` + `additionalScoring` into one sentence, es/en/pt; panel spec 19/19). Measured: "Editar la política" is 126x32 px (meets WCAG 2.5.8 minimum 24x24, below the 44 px recommendation; kit `sm` size, left as is). Panel height 262 px at 1440, 559 px at 375.
- P2 title-as-heading: opened 2026-P4-FE/2026-PIV-TPI-UI-KIT#354 (GenericCallout `titleLevel`). No workaround in this repo; revisit when the kit ships it.
- Not done: real screen reader run. Installer files in `.cursor/` and `.github/` are uncommitted on purpose.

### 8a. Backend regression run and integration checks — Verified with errors (preexisting) (2026-11-01)

- `git fetch`: backend feature branch 4 ahead / 3 behind `origin/develop`; frontend 4 ahead / 103 behind. `git merge-tree --write-tree` against `origin/develop`: no conflicts in either repo (nothing merged or pushed). Develop migrations still end at V144, so V145 to V147 are free (re-check right before the PR).
- Backend wide run, from `tpi-preview-snapshot-transaction`: `mvn -B -q "-Dtest=ar.edu.utn.frc.tup.p4.{bugfix,refactoring,engine,attempt,regrade,retest,config,rubric}.**.*Test" test` (log `be-inc8.log` in the TEMP folder) -> 4127 tests, 0 failures, 1 error, 1 skipped.
- The one error is `HttpSandboxDispatcherDetachedAttemptTest.removeCommittedRows` (FK `profiles.language_id` on cleanup). It passes alone (1/1) and fails identically on a clean `origin/develop` worktree with the same command (4088 tests, 1 error): preexisting order-dependent failure, not from this feature. Control worktree removed.
- Not run: full `mvn verify` (Checkstyle/PMD, 26 preexisting violations from develop), `npm run verify`, frontend suite re-run after the 103 new develop commits, readiness / real-gateway integration. These need authorization or a rebase decision.

### 8b. Merge of develop and full verification — Verified with errors (preexisting only) (2026-11-02)

- Authorized by the user: merge `origin/develop` into both local feature branches and run both full verifications. Still not authorized: push, PR.
- Merges (no conflicts): backend `8870cd7df`, frontend `621b74dbe`.
- Backend `mvn -B clean verify`: first run found 2 errors in `EvaluationRubricLifecycleTest` (a package my earlier wide pattern did not include): the test stubbed the two-argument `BugFixGrading.apply`, the processor now calls the three-argument one, so the mock returned null. Fixed the stub (test passes 9/9), committed. Second run: 12366 tests, 0 failures, 0 errors, 38 skipped. The build then fails at Checkstyle with 26 violations, all in 4 files of develop that this branch does not touch (`PublicationSnapshot` 11, `PublicationEvidence` 9, `PublishedCompositionPort` 4, `CompositionValidator` 2). Logs: `be-verify.log`, `be-verify2.log` in the TEMP folder. Migrations V145 to V147 still free on develop (last V144).
- Frontend `npm run verify`: exit 0 (0 lint errors; 381 preexisting warnings in other people's specs; Prettier OK; commits OK). First run failed only on Prettier because of the impeccable installer files for Cursor and Copilot and my plan doc: removed the `.cursor`/`.github` installer output (regenerable with `npx impeccable install`; `.claude` kept) and formatted the plan.
- Frontend feature suite after the merge (`src/app/features/challenges/practical-challenges/**`): 4255 passed, 10 failed, all in `challenge-content-page.http.spec.ts`, which also fails on clean develop.
- Not run: readiness and real-gateway integration, real screen reader. Next: user decides push and PR order (backend first, then frontend).
