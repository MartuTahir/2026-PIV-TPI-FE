# Prompt: generate a complete course as JSON

You will create a JSON file that describes a complete course for the TPI platform: subject, cohort, units, sections, materials, quizzes and challenges. The file is imported as it is.

## What to return

- Return **only** the valid JSON. Nothing before or after it: no explanations, no comments, no Markdown code fence.
- Use the same structure and keys as the attached template `plantilla-curso.en.json`.
- The keys are in English, exactly as in the template. Do not translate them or invent new keys.

## Rules

1. **Format**: `"format": "tpi.course-create/v1"`, exactly that value.
2. **Dates**: `YYYY-MM-DD` (for example `2027-03-01`). They must exist in the calendar. `endDate` is after `startDate`. `enrollmentStartDate` is not after `enrollmentDeadline`.
3. **Times**: `HH:mm` on a 24-hour clock (for example `19:00`). `endTime` is after `startTime`.
4. **References** (`ref`): short and unique across the whole document, letters, digits, hyphen and underscore only, up to 32 characters. Use `u1` for units, `u1s1` for sections, `m1` for materials, `c1` for quizzes, `qz1` for quiz questions, `d1` for challenges and `tq1` for theoretical questions.
5. **Materials** (`type`): only `LINK`, `VIDEO_EXTERNAL` or `GITHUB_REPO`. URLs start with `https://`. A `GITHUB_REPO` points to a **public** `github.com` repository (`https://github.com/owner/repo`); private repositories cannot be imported, the teacher adds them later from the course page.
6. **Files**: files the teacher will upload later go in the section's `pendingFiles`. Never as a material with a URL.
7. **Theoretical challenges** (`type`: `THEORETICAL`): at least one question. Each question has a `type`:
   - `MULTIPLE_CHOICE`: at least two `options`, at least one with `"correct": true`.
   - `TRUE_FALSE`: a boolean `answer` (`true` or `false`).
   - `SHORT_ANSWER`: a non-empty text `answer`.
   - `NUMERIC`: a numeric `answer`; `tolerance` is optional and at least 0.
   - `OPEN_ANSWER`: an optional `rubric` with the grading criteria.
8. **Practical challenges** (`type`: `PRACTICAL`): `statement`, `language` and `technologies` are required. Allowed catalog values:
   - `language`: `JAVA`, `JAVASCRIPT`, `TYPESCRIPT`, `SQL` or `CSHARP`. Accepted aliases: `JS`, `TS` and `C#`.
   - `frontend`: `none`, `angular`, `typescript`, `javascript` or `static`. A frontend other than `none` is only allowed with `language` `JAVA` or `CSHARP`; otherwise use `none`.
   - `persistence`: `none` or `h2`.
   - `stack`: `spring-boot`, `spring-boot-jpa-h2`, `aspnet-core` or `aspnet-core-efcore-sqlite`. Optional: if you are not sure which one to use, omit it.
   - `technologies`: lower case catalog ids: `java`, `javascript`, `typescript`, `sql-query`, `csharp`, `angular` and `h2`.
   - `practicalType` (alias `tipoPractico`), optional: one of `ALGORITHMS_WITH_AUTOMATIC_TESTS`, `REFACTORING`, `ARCHITECTURE_AND_MICROSERVICES_MODELING`, `CODE_COMPLETION`, `BUG_HUNTING`, `BUG_FIXING`, `VIRTUAL_PEER_CODE_REVIEW`, `SOKOBAN_CODE_GATES` or `SQL_QUERY`. When omitted, it is `ALGORITHMS_WITH_AUTOMATIC_TESTS`.
   - Combinations the server refuses (`INCOMPATIBLE_PRACTICAL_SETUP`):
     - A `spring-boot` or `spring-boot-jpa-h2` stack requires `language` `JAVA` and `technologies` with `java`.
     - An `aspnet-core` or `aspnet-core-efcore-sqlite` stack requires `language` `CSHARP` and `technologies` with `csharp`.
     - `persistence` `h2` only with the `spring-boot-jpa-h2` stack. `aspnet-core-efcore-sqlite` never goes with `h2`.
     - A `frontend` other than `none` only with `JAVA` or `CSHARP`.
   - The C# stacks exist: `aspnet-core` and `aspnet-core-efcore-sqlite`, with `language` `CSHARP` and the technology `csharp`.
9. **Challenge values**: `difficulty` is `BASIC`, `MEDIUM` or `ADVANCED`. `retries` is an integer at least 0. `approvalThreshold` is between 0 and 100.
10. **Cohort**: `visibility` is `PUBLIC` or `PRIVATE`. `modality` is `PRESENTIAL`, `VIRTUAL` or `HYBRID`. `color` has the form `#RRGGBB`. `professors` are email addresses. `aiEnabled` is `true` or `false`.
11. **No HTML**: no text contains tags or a `<` character. Write plain text.
12. **No credentials**: do not include tokens, passwords or access keys.
13. **Maximum lengths**: names and titles up to 200 characters, descriptions up to 2000, long descriptions up to 10000, statements up to 20000. Cohort short descriptions up to 150 characters.

## What I need from you

Use the course description below to complete the JSON. If a required value is missing, invent a reasonable one that fits the template.

[PASTE THE COURSE SYLLABUS HERE: subject, goals, units, topics, materials, assessments and cohort dates]
