# Creating a whole quiz with AI, from the composer (G04)

## Scope

The professor asks for a whole quiz from the composer and lands on its **Revisión y guardado** step
with the questions loaded and the points split. It chains what the question generator (HU85 to HU87,
HU92) already does by hand, with no screens in between. **It does not save the quiz**: that is still
the professor's decision, from the review step.

- Branch: `feature/G04-crear-cuestionario-con-ia`, from `develop`.
- Entry: the **Crear con IA** button of the composer (`/challenges/theoretical/authoring/:challengeId`),
  next to the bank and **Nueva pregunta**. It shows only when the authoring link carries a course
  (`courseCohortId`, HU51) and the quiz is new: the questions land in that course's bank, so without a
  course there is nowhere to put them.
- Code, in `src/app/features/challenges/theoretical-challenges/`:
  - `data-access/ai-quiz.service.ts`: the flow (`AiQuizService.run`).
  - `data-access/ai-quiz.rules.ts`: what is approved and what is discarded, the error of each step and
    its message.
  - `ui/ai-quiz-dialog/`: the dialog (form, progress, failure).
  - `pages/compose-quiz-page/`: the button, `onAiQuizCompleted` and the notice of the review step.
  - `QuestionGeneratorService.fetchRequest` and `fetchDraft`: the same reads as `requestResource` and
    `draftResource`, as observables, because the flow follows the request in code.

## The flow

| Step | Call                                                                           | Notes                                                                                                                                                     |
| ---- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `POST /api/llm/v1/courses/{cohort}/generation-requests` (E1)                   | Same form and payload as the generator. One `Idempotency-Key` per submission                                                                              |
| 2    | `GET …/generation-requests/{id}` (E3)                                          | Every 3 s for a minute, then every 10 s (`nextPollDelay`). `FAILED` ends the flow with its `failure_code`                                                 |
| 3    | `GET …/draft` (E4), then `PUT …/draft/questions/{id}/review` (E6) per question | llm-service **does not approve a set with pending questions** (`409 LLM_DRAFT_PENDING_QUESTIONS`), so each question is reviewed one by one before the set |
| 4    | `POST …/draft/approval` (E8)                                                   | Skipped when the draft is already `APPROVED` (a repeated run)                                                                                             |
| 5    | `POST /api/theoretical-challenge/items?cohortId=` with `origin`                | Same conversion as the draft review (`toImportedItem`). HU84: 201 new, 200 already there, so repeating never duplicates                                   |

Then the composer adds the bank questions with `addItems`, which already splits the points evenly with
`rebalancePoints` (the cents that do not divide go to the first questions, so 3 questions are 33,34 +
33,33 + 33,33), and opens the review step.

## Decisions

- **Approval without a person.** Pending questions the generator trusts are approved. The ones that
  could not be generated (`generation_failed`) and the ones whose fragment the generator flagged as
  carrying embedded instructions (`instruction_suspect`) are **discarded**: nobody read them, and
  approving them blind would take them into the course bank. The notice says how many did not get in.
- **Nothing is saved until the professor saves.** The questions do enter the bank (that is how the
  composer reads them), but the quiz does not exist until **Guardar cuestionario**. Leaving the review
  leaves the questions in the bank; the professor removes them from there if they want.
- **A failed flow imports nothing new.** If generation fails (`INSUFFICIENT_MATERIAL`, `AI_DISABLED`…),
  the dialog says why and the composer is left as it was. If the draft cannot be approved or nothing
  could be imported, the dialog offers **Revisar el borrador** to finish by hand in the draft review.
- **A question the bank returns twice** (two draft positions that end in the same bank question) goes
  in the quiz once: a quiz does not take the same question twice (`eachItemOnce`).
- **Same key on retry.** After a failure that could repeat (offline, 5xx) asking again sends the same
  idempotency key, so llm-service returns the same request instead of generating another one and
  spending the course's daily quota. After a failure that would repeat as is, the key is renewed.
- **The correction mode is not chosen here.** A quiz with an open answer is saved as `DEFERRED`
  (CI-73), as always; the review step shows it.
- **`usedInContents` is 0** for the questions the flow brings in: the bank answer to `POST /items` does
  not carry the count of the listing.

## Testing

Run only through the Angular builder:

```bash
npx ng test --no-watch --include='src/app/features/challenges/theoretical-challenges/data-access/ai-quiz*.spec.ts'
npx ng test --no-watch --include='src/app/features/challenges/theoretical-challenges/ui/ai-quiz-dialog/*.spec.ts'
npx ng test --no-watch --include='src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/*.spec.ts'
```

- `ai-quiz.service.spec.ts` runs the whole flow against `HttpTestingController` with the real services
  and the real snake_case converter, so it fails if a path, a verb or a wire name changes.
- The flow was also checked by hand against the real services (llm-service, the course bank and the
  composer) through the mesh, on 2026-10-25: generation, per-question review and approval, an
  idempotent import (10 × 200) and a composition with a remainder (8 × 11,11 + 11,12 = 100,00).

## Pending

- The dialog ran once with a new generation on the real services (3 questions, mesh, 2026-10-25): it
  reached the review step with 33,34 + 33,33 + 33,33 = 100,00 and the notice.
- The review of the draft by hand (**Revisar el borrador**) leaves the composer, so the questions
  already chosen in it are lost. Only offered when the flow added nothing.
