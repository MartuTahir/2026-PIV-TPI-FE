# LLM grading rubric and automatic feedback (Tema 05)

Frontend side of the Practical LLM evaluator. Everything is off by default: the screens only appear
when the course has AI enabled and the challenge explicitly selects the `LLM` evaluator.

## Rubric tab (challenge authoring)

Entry point: `/challenges/practical/edit/:challengeId`, tab `Rúbrica`
(`RubricAuthoringTabComponent`).

| Course AI | Evaluator  | What the tab shows                                                  |
| --------- | ---------- | ------------------------------------------------------------------- |
| disabled  | any        | The institutional rubric editor, unchanged. No LLM request is sent. |
| enabled   | `INTERNAL` | The same editor plus the evaluator switch.                          |
| enabled   | `LLM`      | The LLM rubric editor (`LlmGradingRubricTabComponent`).             |

- The evaluator is read with `GET /practical-challenge/challenges/{id}/llm-grading-evaluator` only
  while the rubric tab is open and the course has AI enabled. Neither editor is shown until it
  answers, so no edit is lost when the tab swaps editors.
- Selecting `LLM` opens a confirmation with the cost notice. After confirming:
  - With a stored LLM rubric, the selection is saved with `PUT .../llm-grading-evaluator`.
  - Without one, nothing is written: the LLM editor opens on the template so the teacher reviews
    it, and only the teacher's own save of the rubric writes the evaluator. Choosing `INTERNAL`
    before that save leaves everything as it was.
- A rejected selection (`400`, `403`, ...) is explained next to the control and the control goes
  back to the evaluator in force; a rubric the teacher already saved stays stored.
- The template is never stored on the teacher's behalf.

### LLM rubric editor

- `GET /practical-challenge/llm-grading-rubric-template` supplies the editable starting content.
  It is requested only when the LLM editor mounts.
- `GET .../challenges/{id}/llm-grading-rubric` returns `204` when the challenge has no rubric. That
  is a valid state: the editor starts from the template and shows "not configured", never an error.
- `PUT .../challenges/{id}/llm-grading-rubric` stores an immutable version. Earlier attempts keep
  their pinned criteria.
- Criteria are public (label, description, weight). Weights must add up to exactly `100` (two
  decimals accepted) and each one to be between `0.01` and `100`; otherwise the save is blocked with
  the total on screen.
- Instruction sections are private (title + content). They are only in the creator's read and are
  never rendered to a student.
- A criterion or section the teacher adds is identified after its label or title (lowercase
  snake_case, made unique with `_2`, `_3`, ...). One that comes from the stored rubric or the
  template keeps its identifier when it is renamed, so published feedback keeps pointing at it.

## Automatic feedback

Same endpoint as the code review; the answer adds `grading_feedback`.

- Teacher (`GET .../assessment/attempts/{id}/code-reviews`): effective publication plus the caller's
  private draft.
- Student (`GET .../assessment/attempts/{id}/code-reviews/published`): the latest effective
  publication only; the backend never queries or serializes a draft.
- Teacher writes, all under `.../grading-feedback`:
  - `POST /draft` opens the private copy of the publication.
  - `PATCH /draft` saves only textual edits. The body is sent already in snake_case with the case
    converter skipped, because the keys of `criterion_feedback` are criterion ids that must not be
    camel-cased.
  - `POST /draft/comments` adds an observation (the backend validates path and line range against
    the frozen submission).
  - `POST /draft/publish` publishes; the backend refuses a draft without observations (`409`).
  - `DELETE /draft` discards only the caller's private changes.

### UI decisions

- The panel lives in the review tab of the attempt (`app-grading-feedback`), next to the technical
  feedback, so the teacher reviews the automatic devolución without opening the code. The review
  read starts when the review tab or the delivery opens. It only appears when the attempt has an
  automatic feedback publication (or the teacher's draft of one): an attempt graded by the internal
  engine shows nothing, and never offers a draft there is nothing to copy from.
- The student sees grade, summary, criteria and comments with file and line, read only. No draft,
  no revision, no internal ids and no private instruction sections.
- `teacher_modified` is shown as "Revisada por la cátedra". A draft that differs from the
  publication shows "Borrador sin publicar" and states that the student still sees the last
  publication; no grade is invented while it is unpublished.
- Criterion labels come from the pinned public criteria
  (`GET .../attempts/{id}/llm-grading-rubric/criteria`); when absent, the criterion id is shown.

## Contract tolerance

- `grading_feedback`, `published` and `draft` are optional: a backend that does not send them yet is
  read as "no automatic feedback", not as an error.
- `grade` accepts a number or a numeric string; `criterion_id` on a comment is optional.
- When the correction comes from an LLM publication, `quality`, `profile_version` and `verdict` are
  null and the screen keeps showing "not graded" instead of inventing values.
