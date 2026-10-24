# Status and pending work: theory question generator (front)

> **Cut-off date:** 2026-10-23.
> **Branch:** `feature/G04-HU92-new-question-types`, from `develop` (the five new types, §1.5).
> The first part of the story (`feature/G04-HU92-ai-question-generation`, PR #862) is merged into
> `develop` since 2026-10-21, and its closing (`feature/G04-HU92-complete-generator`, PR #1037)
> since 2026-10-22.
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
- A failed request can be retried with the same data, or adjusted in the form (§1.4).
- The labels of the generated types are the bank labels: "Respuesta corta" and "Respuesta abierta"
  (`8fcd094f`).
- `AI_DISABLED` is neither retried nor adjusted (`7a59f125`, §1.4).
- `develop` is merged into the branch (`1b27098f`). The only conflict was with HU111, where
  `importItem` gets the cohort as a query param: both changes are kept.
- **Type scope (decided 2026-10-20, replaced on 2026-10-23, §1.5):** the generator wrote 4 of the
  15 bank types (`MULTIPLE_CHOICE`, `TRUE_FALSE`, `SHORT_ANSWER`, `OPEN_ANSWER`). Since 2026-10-23
  it writes 9.
- These changes ship in the same deployment window as llm-service 4.0.0 (§3).

### 1.2 Closing of the story (`feature/G04-HU92-complete-generator`)

- **Help of the split by type (task 10910):** the group is titled "Reparto entre los tipos que
  genera la IA (%)" and a visible hint says that the AI generates these 4 types and that the other
  bank types are created by hand in the bank. The fieldset is described by the hint, the running
  sum and the error (`aria-describedby="type-hint type-sum [type-error]"`). The number of types
  comes from `GENERATED_QUESTION_TYPES`, so the text follows the list. The copy was approved by the
  team member who closes the story.
- **Page roots:** the generator page and the draft review page used their own `<main>` inside the
  `<main>` of the layout (two main landmarks). They are `<section>` now, as the UI standard asks.
- **Reflow at 320px:** the draft review page grew to the width of its title and of the filter, so
  the right side was cut off at 320px. The page grid has one shrinkable column, and the state filter
  is a `GenericSelect` with a visible label ("Mostrar preguntas") and the count in each option,
  instead of a `GenericSegmented` that does not wrap: the UI standard asks for a select when there
  is little room, and the accessibility skill allows no horizontal scrolling outside code, tables
  and the editor.
- **`GENERATOR_ENABLED` stays `false`** (it was turned off in HU74 until it works in production).
  Turning it on is a team decision tied to the deployment of llm-service 4.0.0 (§3).

- **HTTP errors behind `authInterceptor` (found in the real walkthrough of §2.2):** the global
  `authInterceptor` turns every `problem+json` answer (llm-service and the bank send them) into an
  `ApiError`, and the generator only read `HttpErrorResponse`. Every error of a call (a 400 with its
  violations, a 409 `ai_disabled`, a 422, a 429 with its wait, a 503) showed "Algo salió mal", a
  rejected retry did not get a new idempotency key, the draft conflicts lost their message and the
  bank rejections of the import lost their reason. `httpFailureOf` (`question-generator.rules.ts`)
  reads both shapes and every handler of the feature uses it. A regeneration answered with 409
  `ai_disabled` says that the course does not use AI instead of "the draft changed".

### 1.3 Type mapping, generator to bank (tasks 10908 and 10909)

Decision (2026-10-20): the generator writes 4 of the 15 bank types and uses the bank names, so
there is no translation when importing. `SINGLE_WORD` and `ESSAY` no longer exist in the front.

| Generated type    | Bank type         | Body built in `data-access/question-import.ts` | Spec (`question-import.spec.ts`)                                  |
| ----------------- | ----------------- | ---------------------------------------------- | ----------------------------------------------------------------- |
| `MULTIPLE_CHOICE` | `MULTIPLE_CHOICE` | lines 82-87: options and `correctIndex`        | "MULTIPLE_CHOICE keeps the options and the correct index"         |
| `TRUE_FALSE`      | `TRUE_FALSE`      | lines 88-89: `correctValue`                    | "TRUE_FALSE takes the correct value as its criterion"             |
| `SHORT_ANSWER`    | `SHORT_ANSWER`    | lines 90-96: `answers` (empty when none)       | "SHORT_ANSWER takes the expected word…" and "…without an answer…" |
| `OPEN_ANSWER`     | `OPEN_ANSWER`     | lines 97-104: statement as prompt, rubric      | "OPEN_ANSWER: the statement is the prompt and the guide answer…"  |
| any other         | not imported      | `default`: `undefined`                         | "leaves out a type the bank cannot hold"                          |

The five types added on 2026-10-23 (`MATCHING`, `ORDERING`, `MISSING_WORD`, `NUMERIC`, `CLOZE`)
are mapped in §1.5. The line numbers above are those of 2026-10-20.

The labels shown to the professor are the bank labels ("Respuesta corta", "Respuesta abierta").

### 1.4 Retry and adjustment of failed requests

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

### 1.5 Five new types (2026-10-23)

Tema 07 announced on 2026-10-23 (`T07-a-front-generador-tipos-nuevos.md`; llm-service `develop`,
PRs #271 and #282, contract 4.12.0 and later) that the generator also writes the five types that
use the course material, as agreed with Desafíos Teóricos. The names are those of the bank.
Still not generated, created by hand in the bank: the calculated ones, the drag-and-drop ones and
`RANDOM_MATCHING`.

- **Request (E1):** the split by type shows the 9 types (the new ones start at 0). The new keys
  (`matching`, `ordering`, `missing_word`, `numeric`, `cloze`) travel only when they are above 0,
  so a llm-service without PR #282 still takes a request that does not use them. Adjusting a failed
  request that returned only the old four keys starts the new ones at 0 (`toAdjustedForm`).
- **Review and edition (E4, E5):** `ui/draft-question-card/draft-answer-view.component.ts` shows
  the fields of each new type and `draft-answer-editor.component.ts` edits them. The edition keeps
  the numbers as typed text (`DraftQuestionForm`, a comma is a decimal point) and
  `toQuestionEdit` reads them. The limits of T07 §3 are in `draft-review.rules.ts`; the messages of
  a gap or blank start with its number. The gaps and blanks follow the `___` of the text, as in the
  bank's cloze editor.
- **Import (T07 §5):**

| Generated type | `payload`                              | `criterion`                                                 |
| -------------- | -------------------------------------- | ----------------------------------------------------------- |
| `MATCHING`     | `left` in order, `right` shuffled      | `pairs`                                                     |
| `ORDERING`     | `items` shuffled                       | `order`                                                     |
| `MISSING_WORD` | `text` and the `options` of each gap   | `correct_index` of each gap                                 |
| `NUMERIC`      | `{}`                                   | `expected_value`, `tolerance`                               |
| `CLOZE`        | `text` and the `payload` of each blank | `total_points` (sum of the blanks, 2 decimals) and `blanks` |

The shuffle (`shuffledCopy`) never leaves the original order when there are two or more items, so
the student does not see the answer. The options of a gap are not shuffled: `correct_index` points
to their order.

- **Known gap in the bank editor (not in this change):** an imported `CLOZE` keeps the sum of its
  blanks as `total_points` (3 for three blanks of 1 point, as T07 asks), but the bank's own cloze
  editor (`theory-item-form`, HU40) always writes `total_points: 100` and only accepts whole points.
  Editing such a question in the bank asks to share 100 points again. Found by the Codex inspection
  of 2026-10-23; it needs its own change in the bank editor.
- **Not verified yet:** the walkthrough against the llm-service demo, which writes the 9 types
  (`scripts/up.sh local generador-demo`, cohort `7777…`). In the demo `NUMERIC` comes out as a
  failed question, because the demo material has no numbers.

## 2. What is verified and what is not

| Check                                          | Result                                                                                                                                                                                           | Source                                |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| Full `npm run verify` on `8d930aa4`            | **Passes** (exit 0). Lint: 0 errors, 67 warnings, none in files of this PR. `check:commits` OK. `test:ui-review`: 0 failures. Tests: 1010 files and 14154 tests pass, 1 expected fail and 3 todo | Review comment by Carrión, 2026-10-20 |
| Full `npm run verify` on `e2fe8986`            | Passes                                                                                                                                                                                           | Approval by Ceccarelli, 2026-10-20    |
| `1b27098f`, `8fcd094f`, `7a59f125`             | **Not verified.** Pushed with `--no-verify`; neither `verify` nor the new specs were run                                                                                                         | PR comments, 2026-10-20               |
| GitHub Actions (`verify`, `check-branch-name`) | The jobs do not start: the organization's Actions billing failed. It happens on every PR of the repo, so it says nothing about this code                                                         | Check run annotations                 |
| Cross-check of validators with the bank        | 55 green tests in theoretical challenges (§4)                                                                                                                                                    | Run in `tpi-theoristcal-challenge`    |

### 2.1 Runtime accessibility pass (2026-10-22)

Done in the app's browser against a local mock of llm-service, the courses service and the bank
(kept out of the repository), with `GENERATOR_ENABLED` turned on only in the working tree and
restored afterwards. Checklist of `docs/skills/accessibility/SKILL.md` §3:

| Check                     | Result                                                                                                                                                                                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keyboard only             | Passes. Tab order follows the form; every control shows its focus; the discard confirmation starts on "Cancelar", closes with Esc and returns the focus to its button; "Ajustar el pedido" moves the focus to the form                                    |
| Screen reader (NVDA)      | **Pending, needs a person.** The accessibility tree was checked instead: the status region exposes "en cola", "escribiendo", "listas para revisar" and the failure text in order, and the type group is described by its hint                             |
| Color vision and contrast | axe-core 4.10.2 (WCAG 2.0/2.1/2.2 A and AA rules) with no violations on the form, the failure, the draft review and the import, in dark and light, sober and arcade, and with the color-blind mode. Failures and the correct option are also said in text |
| 200% zoom / 320px         | Passes after the fix of §1.2 (the draft review was cut off at 320px before it)                                                                                                                                                                            |
| `prefers-reduced-motion`  | The pages of the generator add no animation of their own                                                                                                                                                                                                  |
| Lighthouse / axe          | axe, as above                                                                                                                                                                                                                                             |

### 2.2 Real walkthrough (2026-10-22)

Against the real services, with `GENERATOR_ENABLED` turned on only in the working tree:

- **llm-service `develop`** (`204c0158d`) with `scripts/up.sh local generador-demo debug`: the fake
  provider, `LLM_GENERATOR_JOBS_ENABLED=true`, the `fake-generator` model assigned to `generator`
  from the demo page (`http://localhost:8092`) and the demo cohort forced as AI-enabled with
  `LLM_DEMO_FORCE_AI_COHORTS` (as the deployed server does). Without that variable every request
  answers 409 `ai_disabled`, because llm-service reads `ai_enabled` from the courses service.
- **Theoretical challenges `develop`** (`c23c98eb`), `dev` profile on H2.
- **Courses service:** a local mock of the professor's cohorts, the membership and the service
  token. The llm-service courses mock only knows professor `11111111-1111-1111-1111-111111111111`,
  so the local proxy sent that user to `/api/llm` instead of the one in `proxy.conf.json`.

Result: a request of 4 questions went from queued to ready in about 3 s; the draft showed the 4
types with their source fragment; 3 approved and 1 discarded; the set approved; the import created 3
items (3 × 201) and importing again created none (3 × 200). A request of 30 questions over 3
short documents failed with `INSUFFICIENT_MATERIAL` and offered "Ajustar el pedido". The same
walkthrough found the bug of §1.2 (HTTP errors behind `authInterceptor`), fixed in this branch.

Production depends on the llm-service image that is deployed: the image is built only from `main`
(still 1.0.0, with `SINGLE_WORD` and `ESSAY`) and the server compose defaults to tag `v12`.

BDD scenarios walked on the mock: 1 (a request is followed until its draft is ready), 2 (3 approved,
2 discarded, the set approved and 3 questions created in the bank, 3 POSTs) and 3 (a failed request
offers "Ajustar el pedido" and stays in the history as failed).

The merge gate is the `local-verify` status, which `npm run verify:push` publishes. A push made with
`--no-verify` does not publish it, so the head has none yet.

## 3. Pending work in the front

1. **Run `npm run verify:push` on the head of `feature/G04-HU92-complete-generator`** so that
   `local-verify` is published. Use more memory if the run needs it
   (`NODE_OPTIONS=--max-old-space-size=8192`).
2. **Commit messages of PR #862:** it was merged with three `--no-verify` commits without the
   `Harness-Bypass` trailer and 11 commits in Spanish. They are in `develop` now and are not
   rewritten.
3. **Deployment order:** llm-service PR #247 (unified types) is merged into llm `develop`, but llm
   `main` still has `SINGLE_WORD` and `ESSAY`. The front and llm-service must reach `main` together;
   otherwise every generation request answers 400.
4. **E2E** with the runbook `docs/hu92-generator-e2e-local.md`. Nobody has run it yet.
5. **Courses service (Tema 02):** without it the front has no cohorts. It is a separate repo.
6. **Slow test in `question-generator.flow.spec.ts`:** solved in `develop` by `87b5b0298`, which
   loads the lazy pages once before the scenarios instead of inside the first one.
7. **Screen reader pass (NVDA):** the rest of the runtime accessibility pass is done (§2.1). A
   person still has to listen to the status announcements and the type hint with NVDA.
8. **Turn the generator on:** `GENERATOR_ENABLED` (`generator-flag.ts`) stays `false` until
   llm-service 4.0.0 reaches `main` (item 3) and the team agrees.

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
