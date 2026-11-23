# Creating quiz questions with AI, from the challenge (G04)

> Overview of both entry points (bank and challenge): [ai-question-generator.md](ai-question-generator.md).

## Scope

From the quiz composer of a challenge, the professor asks the AI for questions and **reviews them
inside the quiz**, where they land. Only the questions the professor approves reach the course bank
and the quiz. Nothing is approved without a person, and the quiz is not saved until the professor
saves it.

The first version approved the whole draft by itself (`AiQuizService.run` with `planDraftReview`),
so questions nobody had read reached the bank and the students. That is gone: since PR #2391 the
review happens in the quiz.

- Entry: **Crear con IA** in the head of the composer, next to **Agregar del banco**. It shows when:
  - the quiz is for a course (`courseCohortId` of the authoring link, or the course of the page that
    embeds the composer);
  - the professor can write it;
  - the course allows AI;
  - the quiz is new, not an edit of a published version.
- Where the composer lives:
  - **Standalone:** `/challenges/theoretical/authoring/:challengeId`.
  - **Embedded** in the creation of a challenge node (`challenge-node-create-page`), in the
    **Contenido** step, before the challenge exists.

## The flow

| Step        | What the professor does                                                                                                                                                                                                                | Calls                                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1. Ask      | **Crear con IA** opens a right side drawer (`xl`) with the generator form, already filled from the challenge                                                                                                                           | E10 lists the material                                                                                                |
| 2. Generate | Sends the form; the drawer shows _Enviando el pedido_ → _Generando las preguntas_. **Cancelar** stops following the request; it goes on, under **Tus pedidos**                                                                         | E1 (one `Idempotency-Key` per submission), E3 polling, E4 once ready                                                  |
| 3. Review   | The drawer closes. The questions appear at the end of the quiz list, numbered after its questions, marked **IA · sin revisar**. Per row: **Ver** (the generator card under the row, to edit or regenerate), **Aprobar**, **Descartar** | E5 edit, E6 review, E7 regenerate                                                                                     |
| 4. Add      | **Agregar N al cuestionario** (only with at least one approved)                                                                                                                                                                        | E6 `DISCARDED` for each pending question, E8 approves the set, then `POST /items` with `origin` for each approved one |
| 5. Compose  | The approved questions join the quiz with the points split evenly; a toast says how many                                                                                                                                               | —                                                                                                                     |
| 6. Save     | **Guardar cuestionario**, as always                                                                                                                                                                                                    | the composer's save                                                                                                   |

**Cerrar sin agregar** drops the review from the quiz. The request stays in llm-service and can be
picked up from **Tus pedidos** of the generator.

### The form starts from the challenge

`withChallengeContext` (`data-access/ai-quiz.rules.ts`) fills only the fields that are still empty,
so nothing the professor wrote is undone:

| Challenge                                  | Form                                         |
| ------------------------------------------ | -------------------------------------------- |
| Title                                      | Focus topic, cut to 200 characters           |
| Description, as plain text (`htmlToPlain`) | Instructions, cut to 1000 characters         |
| `BASIC`                                    | Every type asked for in **Fácil** (`EASY`)   |
| `ADVANCED`                                 | Every type asked for in **Difícil** (`HARD`) |
| `MEDIUM`                                   | The random mix stays                         |

Where the context comes from (`aiQuizContext` of the composer):

1. **Embedded:** the `hostChallenge` input, which `challenge-node-create-page` fills with
   `quizChallenge()`: the node name, the description and the difficulty the professor is writing.
2. **Standalone:** the challenge handed over in the router state (`readChallengeFromState`), or else
   the one in the professor's catalog. `getChallengeResource` returns a `ChallengeCatalog` with only
   the id, status, version and type, without the title.
3. Otherwise, the `title` of the authoring link.

A challenge that loads after the drawer opened still fills the empty fields. Its level is set again
only when it changes, so a split the professor chose stays.

### Saving with questions still to review

`save()` stops while `aiPendingCount()` is above 0 and opens a confirmation, **Quedan N preguntas de
IA por revisar**:

- **Guardar sin ellas** saves the quiz without the generated questions. They never reach the bank.
- **Volver a revisar** goes back to the questions step and focuses the review heading.

## Decisions

- **The review lives in the quiz, not in a full generator embedded in the challenge.** The draft
  review page has about 1500 lines. Inside a modal it was heavy for the professor, and the questions
  were reviewed away from where they land. The rows have the same format as the quiz rows, so the
  list reads as one.
- **The review state is kept by the composer** (`aiDraft`, a `model` of `app-ai-draft-review`). It
  survives moving between the composer steps.
- **The drawer, not a modal.** **Crear con IA** and **Agregar del banco** both add questions to the
  same quiz, so they open the same kind of panel. The form also gets the whole height.
- **Import at "Agregar", not at save.** The approved questions enter the bank when the professor adds
  them, the same path a bank question takes, so the composer's save is unchanged.
  - The cost: if the professor adds them and leaves the challenge without saving, they stay in the
    bank. They were approved by a person, though.
  - Moving the import to the save is possible, because llm-service keeps the approved draft, but it
    needs a third kind of selection in the save pipeline.
- **Discarded questions never reach the bank.** "Agregar" discards the pending ones first, since E8
  refuses a set with pending questions (`409 LLM_DRAFT_PENDING_QUESTIONS`).
- **The result is a toast** (`ToastService`, 6 s): a success, or a warning when the bank rejected an
  approved question. The questions themselves are visible in the list, so a notice that stayed over
  the quiz added nothing. Only the rejected ones are told: the ones the professor discarded are a
  choice, not a failure.
- **A regeneration cut by the gateway (504)** may still have finished, so the review reads the draft
  again. If that read fails too, the draft stays as it was and the 504 message stays on screen. That
  read is marked `error-toast-exempt` with this reason.
- **Same key on retry.** After a failure that could repeat (offline, 5xx), asking again sends the
  same idempotency key, so llm-service returns the same request instead of spending the course's
  daily quota. After a failure that would repeat as is, the key is renewed.
- **A question the bank returns twice** goes in the quiz once (`uniqueByVersion`).
- **`usedInContents` is 0** for the questions added this way: the bank answer to `POST /items` does
  not carry the count of the listing.

## Code

In `src/app/features/challenges/theoretical-challenges/`:

| Path                                             | What it does                                                                                          |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `ui/ai-quiz-dialog/`                             | The drawer: form, progress, failure. It emits `generated` with the draft (`AiQuizDraft`)              |
| `ui/ai-draft-review/`                            | The rows of the review inside the quiz list, the card on demand, **Agregar** / **Cerrar sin agregar** |
| `ui/quiz-composer/quiz-question-row.component.*` | The quiz row: the `aiReview` badge and an `[aiActions]` slot in place of edit and remove              |
| `data-access/ai-quiz.service.ts`                 | `generate` (E1 → E3 → E4) and `addApproved` (discard pending, E8, import)                             |
| `data-access/ai-quiz.rules.ts`                   | Stages, errors and messages, `withChallengeContext`                                                   |
| `pages/compose-quiz-page/`                       | `aiDraft`, `aiPendingCount`, the save guard, the toast, `aiQuizContext`, the `hostChallenge` input    |

## Testing

Run only through the Angular builder:

```bash
npx ng test --no-watch --include='src/app/features/challenges/theoretical-challenges/data-access/ai-quiz*.spec.ts'
npx ng test --no-watch --include='src/app/features/challenges/theoretical-challenges/ui/ai-quiz-dialog/*.spec.ts'
npx ng test --no-watch --include='src/app/features/challenges/theoretical-challenges/ui/ai-draft-review/*.spec.ts'
npx ng test --no-watch --include='src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/*.spec.ts'
npx ng test --no-watch --include='src/app/features/roadmap/pages/challenge-node-create-page/*.spec.ts'
```

- `ai-quiz.service.spec.ts` runs `generate` and `addApproved` against `HttpTestingController` with
  the real services and the real snake_case converter, so it fails if a path, a verb or a wire name
  changes.
- The whole `theoretical-challenges` folder (4099 tests in 201 files) passed on 2026-11-07, before
  PR #2391.

## Pending

- **Manual check in the browser** of the whole flow against the real services (generate, review,
  add, save) after the change to review in the quiz.
- **Import at save** instead of at "Agregar" (see Decisions).
- Ideas for later: **Completar con IA** (ask for the questions the quiz is missing), **+1 pregunta con
  IA**, and repeating a previous request.
