# Practical challenge types: implementation guidance

This note captures reusable lessons from the `BUG_FIXING` authoring work and the current frontend boundaries. It is a handoff for the people implementing **code review**, **code completion**, and **refactoring**. Treat each modality as its own learning activity while keeping shared editing, execution, and feedback behavior consistent.

## What the frontend currently contains

- The practical challenge domain already names `REFACTORING`, `ARCHITECTURE_AND_MICROSERVICES_MODELING`, `CODE_COMPLETION`, `BUG_HUNTING`, and `VIRTUAL_PEER_CODE_REVIEW` in `practical-challenges.models.ts`. An enum entry means the client can represent the API value; it does **not** prove that authoring, student resolution, grading, or desktop execution is complete.
- The practical authoring screen (`template-authoring-v2-page`) provides a multi-file worktree, Monaco editor, file explorer, open-file tabs, local draft recovery, repository baseline reconciliation, save handling, rubric/calibration tabs, and provisioning/error states. Reuse these pieces where a modality needs a project workspace.
- The same authoring screen contains BUG_FIXING-specific baseline validation and preview behavior. Keep this logic behind modality-aware code paths; do not change ordinary unit-test challenges as a side effect.
- `inline-attempt.models.ts` currently identifies bug hunting and code completion as inline types. `challenge-content-page` has inline-source and answer-key authoring for these formats. Reuse this only when the student interaction is genuinely an inline answer, rather than making it the universal representation for code projects.
- The student practical-attempt workspace currently lists only `ALGORITHMS_WITH_AUTOMATIC_TESTS` in `SUPPORTED_PRACTICAL_MODALITIES`. Thus, recognizing or authoring another enum type does not mean the student attempt flow is ready for it. Verify backend resolution mode, frontend attempt routing, evaluation, and desktop behavior separately.
- Drag-and-drop question editors live in theoretical challenges and use their own answer formats and interaction model. They are a useful accessibility and interaction reference, but not a practical-code execution abstraction.
- Architecture/modeling being present in the domain or challenge catalog is not evidence that the end-to-end student resolution flow is implemented. Confirm each layer before describing a modality as supported.

## Shared principles worth carrying forward

### 1. Agree on the contract before building a screen

For each type, document and review together:

- Authoring payload: statement, starter project/files, public examples, hidden tests or rubric, language, and modality-specific settings.
- Student payload: what the student can see and edit, and which reserved files or expected answers must remain hidden.
- Resolution mode: browser/inline or desktop/workspace, selected by an explicit backend contract rather than inferred from a UI label.
- Execution and grading: who runs it (practical service, sandbox, or evaluator), the request/response schema, terminal statuses, retry rules, timeout/resource limits, and how partial or infrastructure failures differ from student failure.
- Persistence/versioning: which repository commit and test/rubric version an attempt is based on, and what gets frozen at submission.

Keep DTOs aligned with the backend contract. Do not treat a successful HTTP response, a skipped test, or a missing result as proof that a test passed. An incomplete or infrastructure-failed run must not become a valid baseline or a passing grade.

### 2. Separate shared workspace behavior from modality grading

Share the editor, file tree, draft recovery, keyboard navigation, save/submit lifecycle, and generic execution feedback when the interaction is the same. Keep each modality's validation and grading policy separate. In particular, do not let a refactoring or bug-fixing rule alter the evaluation of ordinary algorithm challenges.

Represent the evaluation result with explicit states and counts, not colors alone or a transient toast. Translate state labels and explanatory messages through the app's i18n dictionaries. Preserve the source/version and timestamp of the result so users can tell which code and tests were evaluated.

### 3. Keep the evaluated input explicit

The author preview should evaluate the current editor draft when the action is “run/preview”. A saved-validation retry should clearly mean “retry the persisted project/version”. These are different operations and should not silently substitute for each other. Avoid persisting preview results as the authoritative baseline unless the contract says so.

For student submissions, freeze the source revision and evaluation configuration at submission. A teacher editing a challenge later must not rewrite the tests or rubric used by an attempt already under evaluation.

### 4. Make failure and validity distinguishable

At minimum, distinguish:

- A valid authoring baseline: the initial code compiles, the suite is complete, and the intended bug is detected (for BUG_FIXING).
- A student/test result: expected checks passed or failed against the frozen submission.
- Invalid configuration: for example, no test detects the planted bug, all tests fail for unrelated reasons, or required rubric data is absent.
- Execution failure: compile error, timeout, sandbox unavailable, malformed result, or incomplete run.

Saving an incomplete draft and publishing/enabling a challenge are separate product decisions. If drafts may be saved before validation, keep that behavior explicit and prevent publishing based on stale or failed validation.

### 5. Treat accessibility and localization as part of the interaction contract

Every modality must work with keyboard only, have visible focus, expose state and test results without relying on color, and remain usable at 200% zoom. For Monaco or custom trees, verify how focus enters and exits the editor, how files/folders are traversed, and whether actions are reachable without a pointer. Reuse the practical authoring screen's tested keyboard patterns instead of assuming a standard `Tab` order is sufficient.

Use `@2026-p4-fe/ui` generic controls and design tokens, keep strings in both `es` and `en`, and test translated errors as well as success states. Never expose hidden tests, expected answers, or correction-only files in the browser or desktop payload.

## Modality-specific recommendations

### Code completion

- Decide whether the task is truly filling marked blanks or editing a normal project. For blanks, the existing inline source/answer-key approach may fit; define stable blank identifiers and validation for duplicate, missing, or stale markers.
- Keep answer keys server-side/reserved. Check that starter edits cannot alter the expected answer or weaken the grader.
- If completion is project-based, use the multi-file workspace and a modality-specific grader instead of forcing the answer into a single inline key.
- Test empty answers, whitespace, syntax errors, multiple valid answers, and edits to the surrounding scaffold.

### Refactoring

- Grade behavioral preservation with regression tests as the primary criterion. Keep the expected behavior and test revision frozen for each attempt.
- Use static-analysis rules only when they are deterministic, explained to students, and aligned with the learning objective. Do not grade on wall-clock execution time or memory measurements unless the sandbox can make them stable and comparable; hardware and load noise make those poor default scores.
- Include tests that demonstrate the original behavior and edge cases, then test that stylistic/static rules cannot be passed by deleting or bypassing tests.
- Keep behavioral score and maintainability feedback separate so a style warning does not masquerade as a functional failure.

### Code review

- Decide what constitutes a review artifact: inline comments tied to file/line, prioritized findings, a written review, or a dialogue. Store that artifact in a structured form so it can be evaluated and shown back to the student.
- If an AI evaluator is involved, version the rubric/model configuration, preserve the submitted conversation or review, and distinguish evaluator unavailability from a low-quality student response.
- Assess evidence, severity, and reasoning rather than keyword matching. If students also submit code fixes, run those as a separate deterministic check; do not make execution a substitute for evaluating review quality.
- Define privacy and retention rules for submitted code and any AI-provider payload before enabling external evaluation.

## Minimum handoff checklist

Before implementation is called complete, verify:

1. The API contract and the owning execution service are documented and agreed with backend/desktop owners.
2. Authoring, student resolution, grading, and desktop/browser support are each tracked separately; an enum or catalog option is not counted as end-to-end support.
3. Public and hidden content are separated and access-controlled.
4. Evaluation states cover pending, valid/pass, invalid/fail, and infrastructure/incomplete outcomes without collapsing them.
5. Attempts are tied to immutable code/test/rubric revisions; retries have explicit semantics.
6. Tests cover the happy path, malformed/incomplete results, compilation failure, timeout/service outage, and modality-specific edge cases.
7. Keyboard-only and 200% zoom checks, accessible non-color status, both languages, and UI-kit/token checks are complete.
8. Any shared change to the practical workspace is regression-tested against ordinary algorithm challenges and the already supported inline flows.

## Frontend references

- `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/`
- `src/app/features/challenges/practical-challenges/pages/challenge-content-page/`
- `src/app/features/challenges/practical-challenges/pages/attempt-workspace-page/`
- `src/app/features/challenges/practical-challenges/data-access/authoring-draft.store.ts`
- `src/app/features/challenges/practical-challenges/data-access/authoring-baseline-reconcile.ts`
- `src/app/features/challenges/practical-challenges/data-access/inline-attempt.models.ts`
- `src/app/features/challenges/practical-challenges/data-access/inline-answer-key.ts`
- `src/app/features/challenges/practical-challenges/data-access/practical-challenges.models.ts` (`SUPPORTED_PRACTICAL_MODALITIES`)
- `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/` (interaction reference for drag-and-drop question types)
