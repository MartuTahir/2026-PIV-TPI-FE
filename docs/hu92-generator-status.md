# Status and pending work: theory question generator (front)

> **Cut-off date:** 2026-10-20.
> **Branch:** `feature/G04-HU92-ai-question-generation` (PR #862).
> **Purpose:** anyone, person or agent, who picks up this work knows what is done, what is
> verified, what is not, and which commands are still to run. If this document contradicts the
> code, the code wins; fix this document at the same time.

## 1. What is done

### 1.1 In the branch

Everything is pushed. The head is `7a59f125`.

- The generator sends and receives `SHORT_ANSWER` and `OPEN_ANSWER`, the bank names.
  `type_percent` travels with `short_answer` and `open_answer`. The import into the bank is direct,
  with no translation of types.
- The import sends `course_cohort_id` in the origin (HU91), and a short answer without an answer
  sends `answers: []`. The development proxy has the `/api/llm` route with a professor identity.
- A failed request can be retried with the same data, or adjusted in the form (§1.2).
- The labels of the generated types are the bank labels: "Respuesta corta" and "Respuesta abierta"
  (`8fcd094f`).
- `AI_DISABLED` is neither retried nor adjusted (`7a59f125`, §1.2).
- `develop` is merged into the branch (`1b27098f`). The only conflict was with HU111, where
  `importItem` gets the cohort as a query param: both changes are kept.
- **Type scope (decided 2026-10-20):** the generator writes 4 of the 15 bank types
  (`MULTIPLE_CHOICE`, `TRUE_FALSE`, `SHORT_ANSWER`, `OPEN_ANSWER`). The other types are not
  generated for now; the bank handles them in its own screens.
- These changes ship in the same deployment window as llm-service 4.0.0 (§3).

### 1.2 Retry and adjustment of failed requests

What the generator page offers for a `FAILED` request:

| Case                                                                               | "Volver a pedir con los mismos datos" button | "Ajustar el pedido" button  |
| ---------------------------------------------------------------------------------- | -------------------------------------------- | --------------------------- |
| Retryable failure (`GENERATION_FAILED`, `ATTEMPTS_EXHAUSTED` or a new code)        | Yes                                          | No                          |
| Failure fixed by changing the request (`INSUFFICIENT_MATERIAL`, `INVALID_REQUEST`) | No                                           | Yes                         |
| Course without AI (`AI_DISABLED`)                                                  | No                                           | No                          |
| The retry answered 400                                                             | **No** (hidden)                              | Yes, inside the explanation |

- A 400 on a retry is a validation rejection: the body sent has something that is no longer valid
  (for example, a document removed from the course). Sending the same body gets the same 400, so it
  is not offered.
- `AI_DISABLED` means the course does not use AI, or llm-service could not confirm that it does.
  No change to the request fixes that, so neither action is offered and the message says why. A
  `409 ai_disabled` when sending a request, or when regenerating a draft question, gets the same
  message and is not retryable.
- "Ajustar el pedido" loads the form with the parameters of the request, removes the documents and
  page ranges that no longer exist, and says what was removed. Submitting it creates a new request,
  with a new idempotency key.
- An invalid page range is removed like one that does not fit in the document: a page lower than 1,
  or a first page greater than the last one. The document stays, without a range.
- The rules live in `question-generator.rules.ts`: `ADJUSTABLE_FAILURES` and
  `NON_RETRYABLE_FAILURES`. They are lists, so a new llm-service code is retryable by default.
- A retry rejected with 400 is not offered again for that request. If the professor follows another
  request, the explanation is cleared.
- **Course without documents (decided):** "Ajustar el pedido" is not offered. If the course has no
  documents, the page replaces the generator block with the empty state ("Este curso no tiene
  material para generar preguntas"). That block holds the form and the failure explanation, so the
  professor sees neither button. Adjusting would make no sense: removing the documents that no
  longer exist would leave a request with no material to generate from. The request history stays
  visible.

## 2. What is verified and what is not

| Check                                          | Result                                                                                                                                                                                           | Source                                |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| Full `npm run verify` on `8d930aa4`            | **Passes** (exit 0). Lint: 0 errors, 67 warnings, none in files of this PR. `check:commits` OK. `test:ui-review`: 0 failures. Tests: 1010 files and 14154 tests pass, 1 expected fail and 3 todo | Review comment by Carrión, 2026-10-20 |
| Full `npm run verify` on `e2fe8986`            | Passes                                                                                                                                                                                           | Approval by Ceccarelli, 2026-10-20    |
| `1b27098f`, `8fcd094f`, `7a59f125`             | **Not verified.** Pushed with `--no-verify`; neither `verify` nor the new specs were run                                                                                                         | PR comments, 2026-10-20               |
| GitHub Actions (`verify`, `check-branch-name`) | The jobs do not start: the organization's Actions billing failed. It happens on every PR of the repo, so it says nothing about this code                                                         | Check run annotations                 |
| Cross-check of validators with the bank        | 55 green tests in theoretical challenges (§4)                                                                                                                                                    | Run in `tpi-theoristcal-challenge`    |

The merge gate is the `local-verify` status, which `npm run verify:push` publishes. A push made with
`--no-verify` does not publish it, so the head has none yet.

## 3. Pending work in the front

1. **Run `npm run verify:push` on the head** so that `local-verify` is published. Without it the PR
   cannot be merged. Use more memory if the run needs it
   (`NODE_OPTIONS=--max-old-space-size=8192`).
2. **Commit messages:** the three `--no-verify` commits lack the `Harness-Bypass` trailer that
   `AGENTS.md` asks for, and 11 commits of the branch are in Spanish. Fixing both rewrites the
   history (force push), so it needs the team's agreement first.
3. **Deployment order:** llm-service PR #247 (unified types) is merged into llm `develop`, but llm
   `main` still has `SINGLE_WORD` and `ESSAY`. The front and llm-service must reach `main` together;
   otherwise every generation request answers 400.
4. **E2E** with the runbook `docs/hu92-generator-e2e-local.md`. Nobody has run it yet.
5. **Courses service (Tema 02):** without it the front has no cohorts. It is a separate repo.
6. **Slow test in `question-generator.flow.spec.ts`:** scenario 1 timed out at 5 s in one full run
   of the specs (reported in Carrión's review). It passes alone and in the two full `verify` runs
   of §2. The timeout is not raised to hide it: if it fails again in a full run, look at what the
   test waits for.
7. **Accessibility and screenshots:** the WCAG 2.2 AA runtime pass and the PR screenshots are not
   done (see `docs/hu92-ai-question-generation.md`, Pending).

## 4. What was not tested end to end

- **Full flow** front → llm-service (`dev` profile, `demo` producer) → theoretical challenges bank
  (import with `origin`). Pending.
- **Cross-check of validators:** run in theoretical challenges with the exact format that
  `toImportedItem` sends. It is a contract test, not an integration test.

## 5. Commands to run

```bash
# Front: full gate, and publish local-verify for the head
NODE_OPTIONS=--max-old-space-size=8192 npm run verify:push

# Front: specs touched by the last three commits
npx ng test --no-watch --include "src/app/features/challenges/theoretical-challenges/{data-access/question-import,data-access/question-generator.rules,data-access/draft-review.rules,data-access/theory-translate,data-access/wire-contract,question-generator.flow}.spec.ts"
npx ng test --no-watch --include "src/app/features/challenges/theoretical-challenges/{pages/draft-review-page/draft-review-page.component,ui/generation-request-form/generation-request-form.component}.spec.ts"
```

llm-service and theoretical challenges: see `docs/estado-y-pendientes.md` in the `tpi-llm` repo.
