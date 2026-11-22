# Import tests from file: overlap with whole-class tests, template, copy and robustness

Objective: the "Importar desde archivo…" flow of "Ejecución y límites" (menu next to "Agregar prueba") must not let a method be graded twice, must offer a template that can be imported, and must read well in es/en/pt. Branch `fix/import-tests-overlap-and-copy` off `origin/develop` (f7357f68a3).
Delivery: one PR, `ask-on-risk`; the push is decided by the user. Test runner: Vitest (`npx ng test --no-watch --include <spec>`), strict TDD (RED before GREEN, one test per behavior, cases checked against the existing specs first). Front only: there is no import endpoint, the file is parsed in the client.

## Specs

- S1 (A1, overlap with whole-class tests). An imported row of methods must be refused when an existing test selects the whole class (`methods` empty). That card claims every known method of its class. Updating that card by `ref` releases them.
- S2 (M1). The replace warning says "you can undo it" once, in es/en/pt.
- S3 (M2, template). The downloadable JSON/CSV template uses classes and methods that no test uses yet. If none are free, the modal says so (the template stays a format example).
- S4 (M3). The "Importar desde archivo…" item is disabled, with its reason in the label, when `treeStatus() !== 'tree'`, like "by class". The empty-state import button follows the same rule.
- S5 (B1). A `JSON.parse` failure shows an i18n text with line and column, never the browser's English message.
- S6 (B2). pt copy: "classe" instead of "aula"; the import summary does not disagree in number.
- S7 (B3). Dropping a file that is not `.json`/`.csv`, or several files, shows a message instead of reading the first one.
- S8 (B4). A read that finishes after a newer one (or after the modal reopens) is discarded.
- S9 (B6). PROXY.md documents how to reach "Ejecución y límites" in the mock.

- S10 (es agreement). The es import summary does not disagree in number ("1 nuevas"). English already reads well ("1 new").
- S11 (B5). The import dialog is a modal: `import-drawer` becomes `import-modal` (component, folder, selector, i18n key `importModal`), in a rename-only commit.

## Tasks

| ID  | Specs | Route  | Status | Evidence                                                                                                                          |
| --- | ----- | ------ | ------ | --------------------------------------------------------------------------------------------------------------------------------- |
| T1  | S1    | inline | done   | RED: `refuses methods of a class that an existing whole-class test already selects` got `[]` errors; GREEN: import specs 21 tests |
| T2  | S2    | inline | todo   |                                                                                                                                   |
| T3  | S3    | inline | todo   |                                                                                                                                   |
| T4  | S4    | inline | todo   |                                                                                                                                   |
| T5  | S5    | inline | todo   |                                                                                                                                   |
| T6  | S6    | inline | todo   |                                                                                                                                   |
| T7  | S7,S8 | inline | todo   |                                                                                                                                   |
| T8  | S9    | inline | todo   |                                                                                                                                   |
| T9  | S10   | inline | done   | RED: 3 specs asserting the new es wording failed; GREEN: auto-grading 916 tests                                                   |
| T10 | S11   | inline | done   | `git mv` plus reference update, no behavior change; GREEN: auto-grading 916 tests, dictionaries spec                              |

## Log

- L1 (user, via coordinator): fix the findings of the verification report `informe-importar-archivos.md` (A1, M1, M2, M3, B1, B2, B3, B4, B6), approved by Martín. No push, no PR.
