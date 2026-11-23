# Inline challenge workspace evidence

User-provided captures from the local mocked UI, reviewed on 2026-10-27.
They cover **Bug Hunting** (`BUG_HUNTING`) and **Code Completion** (`CODE_COMPLETION`),
which use inline answer keys. These are distinct from the repository-backed
**Fix the Bug** (`BUG_FIXING`) workflow that executes tests in Sandbox.

## Scope

- Teacher authoring: saved/editable statements, marked bugs, completion blanks,
  answer/scoring settings, validation warnings, and save readiness.
- Student resolution: selected bug ranges, completion options, and answer actions.
- Desktop: two columns with bounded statement and answer areas.
- Browser zoom at 200%: stacked panels and page scrolling, with readable content
  and no overlap between the editor and configuration feedback.

The statement uses at most half of the sidebar's available desktop height. Short
statements leave the remaining space to bugs or blanks. On compact/short viewports,
the panels stack and long statements and answer lists have bounded scrolling.
The statement textarea keeps its automatic sizing and manual vertical resize.

## Captures

| State                                          | Capture                                               |
| ---------------------------------------------- | ----------------------------------------------------- |
| Teacher: Bug Hunting with saved statement      | [Screenshot](teacher-bug-hunting.png)                 |
| Teacher: editing the statement                 | [Screenshot](teacher-statement-editing.png)           |
| Teacher: Code Completion with multiple blanks  | [Screenshot](teacher-code-completion.png)             |
| Student: Bug Hunting with a selected range     | [Screenshot](student-bug-hunting.png)                 |
| Student: Code Completion with option choices   | [Screenshot](student-code-completion.png)             |
| Teacher: no bugs and saving disabled           | [Screenshot](teacher-bug-validation.png)              |
| Teacher: no blanks and saving disabled         | [Screenshot](teacher-completion-validation.png)       |
| Student: Bug Hunting at 200% zoom              | [Screenshot](student-bug-hunting-200-percent.png)     |
| Student: Code Completion at 200% zoom          | [Screenshot](student-code-completion-200-percent.png) |
| Teacher: Bug Hunting validation at 200% zoom   | [Screenshot](teacher-bug-validation-200-percent.png)  |
| Teacher: Code Completion settings at 200% zoom | [Screenshot](teacher-code-completion-200-percent.png) |

## Reproduction

Use the existing mock-server setup with `PRACTICAL_AUTHORING_MOCK=1` and the
frontend development proxy. Open the following routes with a mock session:

- `/challenges/practical/setup/demo-bug-hunting`
- `/challenges/practical/setup/demo-code-completion`
- `/challenges/practical/attempts/demo-bug-hunting-student`
- `/challenges/practical/attempts/demo-code-completion-student`

Select the professor role for setup and the student role for attempts. Add a long
statement, edit/save it, mark/remove bugs or blanks, and repeat at 200% browser zoom.
Check that all fields and actions remain reachable with page and panel scrolling.

## Evidence limits

The screenshots document mocked UI states, not a live Git/Sandbox integration.
Mock saves and grading are deterministic in-memory fixtures. They do not establish
successful production persistence, Java compilation, or Sandbox execution.

The separately observed repository-backed Fix the Bug preview failed to start
in the deployed backend and caused a subsequent save conflict. This frontend PR
does not resolve or claim to validate that integration.
