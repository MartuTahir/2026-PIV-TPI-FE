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
`InlineKeyEditorComponent` on the main source of the challenge language, taken from the language
registry (`language-registry.ts`):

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

## Mocks

The authoring mock (`mock-server/practical-authoring-api.md`) only ships Java inline demos
(`demo-bug-hunting`, `demo-code-completion`). Other languages are checked against the real
practical challenge and engine services running locally.
