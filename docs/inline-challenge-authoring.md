# Inline challenge authoring

Bug hunting (`BUG_HUNTING`) and code completion (`CODE_COMPLETION`) are the inline practical
types: the student solves them in the browser and they are graded against the teacher's answer key,
never compiled or run. Because grading does not depend on the language, both types can be created
in every language offered for practical challenges (Java, JavaScript, TypeScript, C# and SQL).
Backend counterpart: 2026-P4-BE/tpi-practical-challenge#346.

## Types offered per language

`creatablePracticalTypes(language)` (`practical-challenges.models.ts`) returns the types of
`creatableTypesFor(language)` followed by the two inline ones:

| Language  | Types offered, in order                                                                  |
| --------- | ---------------------------------------------------------------------------------------- |
| Java      | Algorithms, bug fixing, refactoring, architecture modeling, bug hunting, code completion |
| SQL       | SQL query, bug hunting, code completion                                                  |
| Any other | Algorithms, bug hunting, code completion                                                 |

Bug fixing, refactoring and architecture modeling stay Java-only; SQL keeps the SQL query first.
The same list feeds the creation page selector and the hand-off selector of the setup page. When
the language changes and no longer offers the chosen type, the form falls back to the first type
it offers.

The challenge definition card always asks for the modality, SQL included: an SQL challenge can be
a query or one of the inline types, so the field is no longer hidden for SQL.

## Source file and answer key

Every key-authored type (inline types and the SQL query, see `isKeyAuthoredType`) opens
`/challenges/practical/setup/:challengeId`. For an inline challenge the setup page renders
`InlineAuthoringWorkbenchComponent` (see [Workbench](#workbench)) on the main source of the
challenge language, taken from the language registry (`language-registry.ts`):

| Language   | Source file shown to the student     | Monaco language |
| ---------- | ------------------------------------ | --------------- |
| Java       | `src/main/java/ar/edu/utn/Main.java` | `java`          |
| JavaScript | `src/index.js`                       | `javascript`    |
| SQL        | `starter.sql`                        | `sql`           |
| Others     | the catalog's `default_file`         | `plaintext`     |

Languages that are not in the registry (TypeScript, C#, ...) use the catalog's default file, for
example `src/Exercise/Solution.cs`. If neither gives a path, the page falls back to
`INLINE_SOURCE_PATH` (the Java `Main.java`).

The editor receives that Monaco id through its `language` input (default `java`). The answer key
is saved in `tests/answer-key.yml` (private, on the hidden branch) and its `source` field records
the same path, passed as the second argument of `toAnswerKeyFile(key, source)`. Existing Java
inline challenges keep `src/main/java/ar/edu/utn/Main.java` as their source.

## Workbench

Both sides of an inline challenge share one layout: the code in an editor frame
(`CodeWorkbenchComponent`), a side column with tabs for the statement and the answer, a stepper on
top and a sticky actions bar. The pure rules live in `data-access/inline-workbench.ts`, the code
coloring in `data-access/code-highlight.ts` (keywords, types, function names, strings, numbers and
comments, each in an accent of the theme mixed with its text color, see `ui/code-surface`).

- **Professor** (`InlineAuthoringWorkbenchComponent`, hosted by the setup page): two steps.
  _Código_ edits the source in Monaco (Alt+M turns a selection into a blank). _Respuesta_ marks the
  reference lines (`BugLineMarkerComponent`, see "Marking lines" below) or turns selected fragments
  into blanks and configures each one in `InlineBlankModalComponent` (correct answer plus wrong
  options or accepted answers, one per line; removing a blank asks first, in the same dialog).
  The save works from either step: there is no review step and no student preview. The statement
  is edited in `InlineStatementModalComponent` and saved right away with its own PATCH; the code
  and the key are committed together by the save, which then leaves the page for where the setup
  was opened from (`returnToOrigin`): the course on the roadmap unit that waits for the challenge,
  the unit of the roadmap wizard «Agregar desafío» (the challenge goes back with `contentSaved`
  and the wizard saves its node by itself, see `docs/roadmap/e02-challenge-source.md`) or,
  standalone, the course list. The button names that place (`saveLabel`, from
  `contentPage.saveAndReturnTo*`) and a toast confirms the save; a failed save stays on the page.
  What keeps the challenge from being saved is listed under «Pendientes», each item taking the
  professor to the problem.
- **Marks are blocks of lines.** Both sides keep the marked lines as a set and send them as blocks
  of consecutive lines (`blocksOfLines`), so the backend's exact range comparison means "the same
  lines". Two adjacent bugs are one block.
- **Marking lines** (`BugLineMarkerComponent`, the same for the professor and the student). A
  click anywhere on a line opens a block and a click on another line marks every line between
  both; a double click marks only its line (two slower clicks on the same line do too). A block
  whose lines were all marked is unmarked the same way (`toggleLineSpan`). While a block is open
  the code shows its first line and the lines up to the pointer, and Escape or «Cancelar» drops
  it. With the keyboard, Space or Enter on a line number acts as a click. A double click undoes
  its first click before marking, so it never leaves a block behind. Both views explain the
  gestures in the instruction above the code and in the side tip.
- **Student** (`InlineAttemptWorkbenchComponent`, hosted by the attempt page): read, answer and
  submit. The answer autosaves; «Revisar y entregar» first asks for a marked line or every blank,
  then shows the answer in a dialog. Once graded the attempt shows its grade in place (and, for each
  blank, whether it was right) with a way back to the unit.

## Mocks

The authoring mock (`mock-server/practical-authoring-api.md`) only ships Java inline demos
(`demo-bug-hunting`, `demo-code-completion`). Other languages are checked against the real
practical challenge and engine services running locally.
