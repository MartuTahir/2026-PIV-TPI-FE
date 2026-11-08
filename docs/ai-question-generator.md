# The AI question generator: in the bank and in the challenge

The professor can create theoretical questions with AI from two places. Both use the same
llm-service generator, the same request form and the same review rule: **no AI question reaches
the course bank or the students until a person approves it.** They differ in where the questions
land and how much of the flow the professor sees.

|                        | From the bank                                                                    | From the challenge                                                              |
| ---------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Entry                  | Course header **Banco de preguntas** → **Nueva pregunta ▾** → **Generar con IA** | **Crear con IA** in the quiz composer of a challenge                            |
| Where it opens         | Its own page, `/challenges/theoretical/generator`                                | A right side drawer (`xl`) over the quiz, the same one as **Agregar del banco** |
| Review                 | The draft review page, with every question card                                  | Inside the quiz: one row per question, at the end of the quiz list              |
| The approved questions | Go to the course bank, to be used in any quiz                                    | Go to the course bank **and** join the quiz being composed                      |
| Detail                 | [hu92-ai-question-generation.md](hu92-ai-question-generation.md)                 | [ai-quiz-creation.md](ai-quiz-creation.md)                                      |

## What both share

- **llm-service endpoints**, through the gateway, with the contract in `tpi-llm`
  (`docs/contracts/equipos/tema-04-desafios-teoricos.md`):
  - E1 creates the request (`Idempotency-Key` required) and E3 follows it.
  - E4 reads the draft, E5 edits a question, E6 reviews it (`APPROVED` / `DISCARDED` / `PENDING`)
    and E7 regenerates it (3 times at most).
  - E8 approves the set; llm-service refuses it while a question is still pending.
  - E10 lists the course material.
  - Then the G04 bank imports each approved question (`POST /items` with `origin`). HU84: 201 new,
    200 already there, so importing again never duplicates.
- **The request form**, `ui/generation-request-form`:
  - the material: 1 to 5 documents, with an optional page range;
  - the questions of each type, 30 in total at most;
  - how each type spreads among the difficulties: random, all easy, all hard, or custom;
  - an optional focus topic (200 characters) and instructions (1000 characters).
- **The custom split ("Personalizado")**, `ui/type-difficulty-custom`:
  - The sum of the difficulties _is_ the number of questions of that type. Asking for 2 + 2 + 2 on
    a type that had 5 makes the request ask for 6 when the professor presses **Listo**.
  - A multiple choice gets one row per question, with its options (2 to 6) and right answers (at
    least one right and one wrong). A row taken away and given back keeps its shape until **Listo**.
  - Each level goes up only while the request has room left: 30 questions, counting the other types.
    **Listo** with no question shows an error instead of dropping the type.
- **The draft question card**, `ui/draft-question-card`, to see, edit, approve, discard or
  regenerate a question. The challenge opens the same card under a row.
- **History**: every request, from either place, is listed under **Tus pedidos** of the generator of
  the course (`/challenges/theoretical/generator?course=<cohort>&tab=history`). The challenge drawer
  links there in a new tab, so the quiz being composed is not lost.

## From the bank

1. The course header has **Banco de preguntas** first among its buttons, and the button hides
   while the bank list is on screen. In the bank, **Nueva pregunta ▾** offers a question written by
   hand or **Generar con IA**, which opens the generator of that course.
2. The professor fills the form and sends it. The page follows the request (polling of E3) and says
   why it failed. It offers **Volver a pedir con los mismos datos** or **Ajustar el pedido**,
   depending on the failure code.
3. In the draft review, the professor edits, approves, discards or regenerates each question, and
   approves the set.
4. The import takes the approved questions to the course bank, with optional categories (HU110).

## From the challenge

1. In the composer of a challenge for a course with AI, **Crear con IA** opens the drawer. The form
   starts from the challenge (only the fields still empty are filled):
   - the title is the focus topic;
   - the description, as plain text, is the instructions;
   - the level sets every type asked for: basic → easy, advanced → hard, medium keeps the random mix.

   Creating a challenge node, the composer is embedded before the challenge exists, so this comes
   from what the professor is writing in the node form.

2. When the draft is ready the drawer closes and the questions appear at the end of the quiz list,
   numbered after its questions and marked **IA · sin revisar**. Each row offers **Ver** (the card,
   to edit or regenerate), **Aprobar** and **Descartar**.
3. **Agregar N al cuestionario**:
   - discards the questions still pending;
   - approves the set and imports the approved questions into the course bank;
   - adds them to the quiz with the points split evenly.

   A toast says how many were added, or warns when the bank rejected some.

4. Saving the quiz with AI questions still to review stops with **Quedan N preguntas de IA por
   revisar**, which offers **Guardar sin ellas** or **Volver a revisar**.

## Code map

All in `src/app/features/challenges/theoretical-challenges/`, unless noted:

| Piece                                     | Path                                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------- |
| Generator page and its tabs               | `pages/question-generator-page/`                                                       |
| Draft review page (bank)                  | `pages/draft-review-page/`                                                             |
| Request form and custom split             | `ui/generation-request-form/`, `ui/type-difficulty-custom/`                            |
| llm-service calls                         | `data-access/question-generator.service.ts`, `data-access/question-generator.rules.ts` |
| Import into the bank                      | `data-access/question-import.ts`                                                       |
| Challenge: drawer of the request          | `ui/ai-quiz-dialog/` (a drawer, despite the name)                                      |
| Challenge: review inside the quiz         | `ui/ai-draft-review/`, `ui/quiz-composer/quiz-question-row.component.*`                |
| Challenge: flow and prefill rules         | `data-access/ai-quiz.service.ts`, `data-access/ai-quiz.rules.ts`                       |
| Challenge: state, save guard, toast       | `pages/compose-quiz-page/`                                                             |
| Challenge node: what it hands to the quiz | `src/app/features/roadmap/pages/challenge-node-create-page/` (`quizChallenge`)         |
| Course header button                      | `src/app/features/courses/ui/cohort-professor-header/` and `pages/cohort-layout-page/` |

## Testing

Run only through the Angular builder:

```bash
npx ng test --no-watch --include='src/app/features/challenges/theoretical-challenges/**/*.spec.ts'
npx ng test --no-watch --include='src/app/features/roadmap/pages/challenge-node-create-page/*.spec.ts'
npx ng test --no-watch --include='src/app/features/courses/pages/cohort-layout-page/*.spec.ts'
```

`npm run verify` (the pre-push) runs the linters and the harness checks, not the tests. Run the
tests of what you touch before pushing.
