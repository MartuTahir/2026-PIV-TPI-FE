# AI question generation, from the request to the bank (G04-HU92)

> Overview of both entry points (bank and challenge): [ai-question-generator.md](ai-question-generator.md).
> Creating the questions from a challenge, reviewed inside the quiz: [ai-quiz-creation.md](ai-quiz-creation.md).

## Scope

[G04-HU92] (Taiga ref 8460, epic 8443 "G04 — Generación e importación de preguntas") is the
professor screen that closes the AI generation flow end to end. It builds on HU85 (request and
status), HU86 (draft review) and HU87 (import), and on the llm-service generator of G03 epic 4606.

- Branch: `feature/G04-HU92-ai-question-generation`, from `develop`.
- Routes: `/challenges/theoretical/generator` and
  `/challenges/theoretical/generator/:cohortId/requests/:requestId`, both behind
  `localRoleGuard('PROFESSOR')`. Reached from the theory navigation bar and from the question
  bank of a course: **Banco de preguntas** in the course header (since PR #2327, first among its
  buttons and hidden while the bank list is on screen), then **Nueva pregunta ▾** →
  **Generar con IA**, which opens the generator of that course.
- Code: `src/app/features/challenges/theoretical-challenges/` (`pages/question-generator-page`,
  `pages/draft-review-page`, `ui/generation-request-form`, `ui/draft-question-card`,
  `data-access/question-generator.*`, `data-access/question-import.ts`).

## Contract with llm-service

The source of truth is the llm-service contract
`docs/contracts/equipos/tema-04-desafios-teoricos.md` (repo `tpi-llm`, agreed 2026-10-10, §5.2
updated 2026-10-15). The front talks to llm-service directly through the gateway; the G04 backend
only takes part in the import. The two backends never call each other.

| Step  | Endpoint                                                                             | Used for                                                                       |
| ----- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| E1    | `POST /api/llm/v1/courses/{cohort}/generation-requests` (`Idempotency-Key` required) | Ask for questions, retry, adjusted request                                     |
| E2    | `GET …/generation-requests`                                                          | History of the professor's own requests                                        |
| E3    | `GET …/generation-requests/{id}`                                                     | Follow one request                                                             |
| E4–E9 | `…/generation-requests/{id}/draft…`                                                  | Read, edit (E5), review (E6), regenerate, approve the set (E8), open a version |
| E10   | `GET …/generation-material/documents`                                                | Course material the request can use                                            |
| G04   | `POST /items` with `origin { generation_request_id, position }`                      | Import an approved question (HU84: 201 new, 200 already there)                 |

- Wire format is snake_case; the global case converter maps it to the front models.
- Polling of E3: every 3 s while `PENDING`/`GENERATING`, every 10 s after the first minute.
  It stops on `READY`/`FAILED`, when leaving the page, and while a check fails.
- **`parameters`** (llm-service PR #207, merged into llm `develop` 2026-10-17): E1, E2 and E3
  return, only to the author, what was asked for: `type_percent`, `difficulty_percent`,
  `documents[{document_id, page_from?, page_to?}]`, `focus_topic?`, `instructions?`. Absent
  optionals are omitted. A retry is E1 with `kind` + `total_questions` + the fields of
  `parameters`. llm-service revalidates it like any new request, so it may answer 400.
- Failure codes (`failure_code` of a `FAILED` request) drive the UI; `failure_detail` is
  informative only and is not shown.

| `failure_code`                                     | Meaning                                                                                                                                  | Front action                            |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `GENERATION_FAILED`, `ATTEMPTS_EXHAUSTED`, unknown | The model failed                                                                                                                         | **Volver a pedir con los mismos datos** |
| `INSUFFICIENT_MATERIAL`                            | The chosen material has fewer usable fragments than the request needs (short documents, or fragments already used by approved questions) | **Ajustar el pedido**                   |
| `INVALID_REQUEST`                                  | A chosen document stopped being available before the request was processed                                                               | **Ajustar el pedido**                   |
| `AI_DISABLED`                                      | The course does not use AI, or llm-service could not confirm that it does                                                                | None: the message says why              |

A `409 ai_disabled` from E1 or from a draft regeneration gets the same message and is not
retryable: no change to the request makes the course use AI.

## What changed in this branch

| Commit     | Kind          | Change                                                                                                                                                                                                                                                                                                                                    |
| ---------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `5943ca8e` | Feature       | Retry a failed request with the same data (CA4). No retry for `INSUFFICIENT_MATERIAL` / `INVALID_REQUEST`: repeating it fails the same way.                                                                                                                                                                                               |
| `5e1ef9f0` | Fix           | Each retry click created a new idempotency key and could duplicate requests. The key is kept while the same failed request is retried; it is renewed after success, a 422 or a 400.                                                                                                                                                       |
| `adf830c1` | Feature       | The retry body comes from the server `parameters`, so requests from earlier visits can be retried. The in-memory map of sent payloads was removed. Without `parameters` no retry is offered.                                                                                                                                              |
| `b06975ef` | Fix           | `HttpResourceRef.value()` throws when the resource is in error, so one failed E3 check (503, network, 404) broke the follow screen. Reads go through `hasValue()`; the last known status stays visible with **Volver a consultar**.                                                                                                       |
| `4ca579c0` | Tests         | End-to-end flow against the real services and `HttpTestingController`: scenario 1 (request, polling, 5 drafts) and scenario 2 (approve 3, discard 2, exactly 3 `POST /items`).                                                                                                                                                            |
| `1962eeae` | Tests         | 10 s polling after one minute, approval of the set (E8), single import on double click, bank entry button.                                                                                                                                                                                                                                |
| `6c16cf2d` | Fix           | The hint of the instructions field was hardcoded in Spanish; it is now an i18n key.                                                                                                                                                                                                                                                       |
| `3bcecd53` | Accessibility | The follow status is announced from a live region that is always in the page, so the first status is not lost.                                                                                                                                                                                                                            |
| `e5133490` | Feature       | **Ajustar el pedido**: loads the failed request into the form, drops documents no longer in the material and page ranges beyond the current page count, says what was removed and why, and moves focus to the form heading. Submitting creates a new request; the old one stays `FAILED`. Also offered when a retry is rejected with 400. |

## What the professor sees

1. **Request form**: cohort, material (1–5 documents, optional page range), number of questions
   (1–30), split by type and by difficulty (each adds up to 100), optional topic and instructions.
   - **Personalizado** of a type (`ui/type-difficulty-custom`): the sum of its difficulties is the
     number of questions of the type. Since PR #2391, asking for more or fewer there changes the
     request on **Listo**; before, the sum had to match the count of the first view.
   - A multiple choice gets one row per question, with its options and right answers.
   - Each level goes up only while the request has room left (30 in total, counting the other
     types). **Listo** with no question shows an error instead of dropping the type.
     History of own requests below.
2. **Follow**: status label and message, updated by polling and announced to screen readers.
   **Revisar** when ready. If a check fails, the last status stays with an error and
   **Volver a consultar**.
3. **Failure**: the message says what happened. **Volver a pedir con los mismos datos** for model
   failures, **Ajustar el pedido** for missing material or an invalid request. If a retry is
   rejected, "Este pedido no se puede repetir tal cual…" with **Ajustar el pedido**.
4. **Draft review**: edit (by type), approve or discard each question, approve all pending, approve
   the set (read-only afterwards).
5. **Import**: only approved questions of an approved set reach the bank. Importing again does not
   duplicate (created vs. already there). A failed item does not stop the rest; the summary says
   which one failed and why. Categories are optional (HU110): with none chosen the questions stay
   without a category. The summary also says which questions already imported show in no course
   bank (imported before HU111) or did not get the categories, and links to the course bank when
   something was created.

## Decisions

- **CA1 "tema" is optional.** "Tema" is read as the chosen material; `focus_topic` only guides the
  preference, as in contract §5.1. Decided 2026-10-17.
- **No plain retry for `INSUFFICIENT_MATERIAL` / `INVALID_REQUEST`**: the same body fails the same
  way, so the action is **Ajustar el pedido**. Model failures get only **Volver a pedir**, so each
  case has one primary action.
- **Server `violations` of a rejected retry are not shown**: they may quote the professor's
  instructions. The front explains the case with its own text and uses the material list it already
  has to tell which documents were removed.
- **Polling stops while a check fails**: retrying a 404 or a dead connection by itself hides the
  problem; the professor decides with **Volver a consultar**.
- **The adjust notice is not a live region**: it is referenced by the heading through
  `aria-describedby` and read once when focus lands there, to avoid a double announcement.
- **Categories of a question already imported are added, not replaced**: the bank answers 200
  without touching the item, so the front adds the missing ones with `PUT /items/{id}/categories`.
  That endpoint replaces the whole set, so the front sends the categories the question already had
  plus the chosen ones. If that fails (for example, more than 20), the question still counts as
  imported and the summary says the categories were not added.
- **A question without a course is detected by its origin**: since HU111 the bank completes
  `origin.course_cohort_id` of every item in a course, so an item returned without it was imported
  before the banks by course (#11691).

## Security

- The generator pages never log instructions, answers or source fragments to the console nor store
  them in `localStorage`/`sessionStorage`; prefilled instructions only live in the form. A spec
  of `question-generator-page` checks the page itself: it mocks the service and fails the request
  with an empty body, so it does not cover what the HTTP interceptors log (see the next point).
- **A failed request never logs its body.** The global `loggingInterceptor` reduces every failure
  to one summary line (`describeHttpError`): `METHOD /path status CODE` in development, only
  `code` and `request_id` in production. `LoggerService` applies the same summary to any HTTP
  error it receives, at any depth of a payload, so the `violations` of a 400, which may quote the
  instructions, never reach the console. A 4xx is a `warn` (production only emits errors), a 5xx
  or a network failure is an `error`. The browser's Network tab still shows the full response;
  that cannot be hidden from the app. `logging.interceptor.spec.ts`, `logger.service.spec.ts` and
  `describe-http-error.spec.ts` cover it.
- llm-service returns `parameters` only to the author of the request (E2/E3 filter by requester),
  never logs `instructions`, and revalidates every re-sent request through E1, including the
  prompt-injection screen.
- Text from the service is rendered as text (Angular escaping), never as HTML.

## Testing

Run only through the Angular builder (plain vitest fails with a JIT error), never with a build:

```bash
npx ng test --no-watch --include='src/app/features/challenges/theoretical-challenges/**/*.spec.ts'
npx ng test --no-watch --include='src/app/features/challenges/theoretical-challenges/question-generator.flow.spec.ts'
```

- Last run of the feature plus i18n specs: 86 files, 1283 tests, all green.
- The flow spec covers scenarios 1, 2 and 4 (insufficient material, adjust, add a document, new
  request ready, old one still failed).
- The branch is rebased on `develop` (2026-10-17). Before that, `npm run verify` stopped at
  `check:tokens` because of font-size violations in the practical challenges pages that `develop`
  had already fixed. This branch changes no CSS.
- Merging a far-behind `develop` instead of rebasing makes the pre-commit fail on Windows:
  `scripts/harness/check-fast.mjs` batches the `npx` steps but passes every staged file at once to
  the `node` steps (ui-kit, tokens), which overflows the command line without printing an error.
- The full `npm run test` showed a few failures that changed between runs (`arcade-walkway`,
  `pool-overlay`, `advanced-settings.util`, `practical-challenges.models`, `attempt-page`). They
  pass when run alone and none is touched by this branch.

## Pending

- **Merge order**: llm-service PR #207 is already in llm `develop`. Until it is deployed, the
  status has no `parameters` and neither **Volver a pedir** nor **Ajustar el pedido** is shown.
- **Exact numbers for missing material** (llm-service): `InsufficientMaterialException` already
  knows the required and available fragments, but sends them only inside the Spanish
  `failure_detail`. A structured field such as `failure_info { required_fragments,
available_fragments }` would let the front say "your material is enough for about N questions"
  and offer to ask for N. It is an additive contract change that needs the llm team's approval.
- **WCAG 2.2 AA runtime pass**: keyboard only, NVDA, contrast in light and dark themes, 200% zoom
  and 320 px, axe or Lighthouse (`docs/skills/accessibility/SKILL.md` §3). Not done yet. These
  screens are not in `docs/accessibility/wcag-2.2-aa-evaluation.md`.
- **Manual check in the browser** with the llm-service generator demo
  (`scripts/up.sh local generador-demo` in `tpi-llm`). The FE proxy routes `/api/llm` to
  `localhost:8007`; see `docs/hu92-generator-e2e-local.md`.
- Taiga status of HU92 and its tasks (8461–8465) is not updated.
