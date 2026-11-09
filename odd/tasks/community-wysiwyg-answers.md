# community-wysiwyg-answers

Objective: issue #2294, the thread answer editors (new answer and inline edit) use the same WYSIWYG editor as questions (#2293) and still store `contentMarkdown`.
Branch: `feature/community-wysiwyg-editor` (same branch as #2293, after its T3 commit f5e15be989). Kit: `@2026-p4-fe/ui` 0.17.0 (already on `develop`). Test runner: `npm run test` (Vitest via `ng test`).

## Specs

- **S1**: "Reemplazar los dos `generic-textarea` por el componente WYSIWYG creado en https://github.com/2026-P4-FE/2026-PIV-TPI-FE/issues/2293, con la misma toolbar del kit y el mismo pegado de HTML convertido a markdown (Milkdown headless, ver la issue del editor)." Acceptance: "Responder y editar una respuesta se hace con el mismo editor que las preguntas."
- **S2**: "Se sigue guardando `contentMarkdown`." Acceptance: "Lo enviado al backend es markdown."
- **S3**: "El campo "motivo de la edición" (línea 547) sigue siendo texto plano."
- **S4**: "Mantener el aviso de cambios sin guardar al salir del hilo."
- **S5**: Acceptance: "Las respuestas existentes cargan con formato al editarlas."

Note: since #2293 moved the editor into the kit (L6 of `odd/tasks/community-wysiwyg-editor.md`), "el componente WYSIWYG creado en #2293" is `<generic-markdown-editor variant="wysiwyg">` from `@2026-p4-fe/ui`, with the shared `community.richEditor.*` i18n keys added by #2293 T3.

## Map (2026-11-09, `develop` at 933153f530; issue line numbers are outdated)

### Where the answer editors live

All in `src/app/features/community/pages/thread-page/` (container page, no presentational answer-editor component exists):

| What                                                                                                     | Location                                                                                                            |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| New answer box ("Tu respuesta"): `generic-textarea`, no toolbar, no `maxLength`/`showCount`              | `thread-page.component.html:356-361`                                                                                |
| Its state                                                                                                | `answerText` signal, `thread-page.component.ts:295`                                                                 |
| Its attachments (`app-post-attachment-upload`, upload deferred to submit)                                | `thread-page.component.html:363-371`                                                                                |
| Submit validation (empty only, no length check) and its message                                          | `thread-page.component.ts:1302-1308`; `thread-page.component.html:374-376`                                          |
| Inline edit of an answer: `generic-textarea` with `required`, `showCount`, `maxLength` 30000 (literal)   | `thread-page.component.html:525-539`                                                                                |
| Edit reason (stays plain text, S3)                                                                       | `thread-page.component.html:541-556`                                                                                |
| Edit state                                                                                               | `editAnswerContent = this.moderation.editAnswerContent`, `thread-page.component.ts:453`                             |
| Edit validation (required, 30000 literal)                                                                | `thread-page.component.ts:477-485`                                                                                  |
| Focus on edit start, by querying the inner `textarea`                                                    | `thread-page.component.ts:664-685`                                                                                  |
| Dirty check for the edit (exact string compare with the original markdown)                               | `data-access/thread-moderation.ts:162-167`                                                                          |
| Leave guard (S4): `canLeave()` + `unsavedChangesGuard`, dirty when the edit is dirty or `answerText` set | `thread-page.component.ts:615`, `:631`; `community.routes.ts:41`; `beforeunload` at `thread-page.component.ts:1131` |
| Rendering of saved answers                                                                               | `app-community-markdown`, `thread-page.component.html:594`                                                          |

### What it shares with the question editor

- The same kit component: `<generic-markdown-editor variant="wysiwyg">` with the same toolbar, shortcuts, paste conversion and `focus()`.
- The same i18n keys: `community.richEditor.toolbar.*` and `community.richEditor.counter.*`.
- `app-post-attachment-upload`, same as `ui/post-editor`.
- `app-community-markdown` renders both questions and answers, so the S5 "loads with format" check is the same.

### What changes with the kit editor

1. New answer box (`html:356-361`): `generic-textarea` → `<generic-markdown-editor variant="wysiwyg" [label] [placeholder] [value]="answerText()" (valueChange)="answerText.set($event)" [disabled]="isSubmitting()">`, plus the `community.richEditor` labels.
2. Inline edit (`html:525-539`): same swap, keeping `required`, `showCount`, `[maxLength]="30000"`, `[error]`, `[disabled]`.
3. Focus on edit start (`ts:664-685`): replace the `textarea` query with a `viewChild` of the edit editor and its `focus()` (the kit queues it until the engine mounts).
4. Clearing after submit (`answerText.set('')`) keeps working: the kit applies outside value changes without emitting.
5. Dirty check (`thread-moderation.ts:162-167`): stays correct on load (the kit does not emit on outside values). After a real edit, the kit emits Milkdown-serialized markdown, which may differ from the original syntax (for example `*a*` → `_a_`); that already counts as dirty, which is the expected behavior.
6. Specs: `thread-page.component.spec.ts:801` looks for the answer `generic-textarea`; it must use the editor. Add one test per editor that the submitted value is markdown (S2) and one that an existing answer loads into the editor (S5).

### What does not depend on the kit

- **Length limit, open question for the user:** the new answer box has no `maxLength` or counter and no length validation, while editing an answer caps it at 30000. Not asked in #2294, so it stays as is.
- **Refactor (optional):** the 30000 literal appears twice (`html:530`, `ts:482`); `QUESTION_CONTENT_MAX_LENGTH` would be the place to share it. Small, no behavior change, not done.

## Tasks

| ID  | Specs              | Route  | Status | Evidence                                                                          |
| --- | ------------------ | ------ | ------ | --------------------------------------------------------------------------------- |
| T1  | S1, S2, S3, S4, S5 | inline | done   | commit 1bc3cb407a; RED 6 failed, GREEN thread-page 218/218, community 2064 passed |

## Log

- **L1** (2026-11-06, user request verbatim): "Dale, arranca con la 1 y después seguí la 2. Definí un goal que aplique para esas 2 tareas." Goal for task 2: "Preparación de #2294 (respuestas): un documento en odd/tasks/community-wysiwyg-answers.md con: dónde vive el editor de respuestas, con rutas archivo:línea; qué comparte con el de preguntas; qué hay que cambiar cuando salga el kit; qué partes no dependen del kit. Sin cambios de código."
- **L2**: Map written from `thread-page.component.{html,ts}`, `data-access/thread-moderation.ts` and `community.routes.ts`.
- **L3** (2026-11-09, user goal verbatim): "2. Actualizar odd/tasks/community-wysiwyg-answers.md (#2294) para que no nombre la mención a @agente, que develop sacó en 4b3f60814b. Sin cambios de código. 3. cubrir la implemetnación de 2294, con los mismos criterios de aceptación mencionados anteriormente (lint, tests y sin fallas nuevas, las que están en develop fuera de community no cuentan)." Map refreshed against `develop` 933153f530: the `@agente` mention button, its hint and the S8 layout question are gone (removed by 4b3f60814b); the read-only agent notes under answers are unrelated and stay.
- **L4** (2026-11-09): T1 committed as 1bc3cb407a. Coverage per spec: S1 both boxes are `variant="wysiwyg"` with the `community.richEditor` labels; S2 tests send the editor's Markdown for a new answer and for an edit; S3 the edit reason is still a `generic-textarea`; S4 a draft typed in the editor makes `canLeave()` ask; S5 an existing answer loads into the editor with its 30000 limit and counter. Focus on edit start uses the editor's `focus()`. New answers still have no length limit (open question above, not asked).
- **L17** (2026-11-09): full `npm run test` ran in folder chunks (the single run was stopped twice: esbuild "The service was stopped", then low memory). 2323 spec files: community 96/96, challenges 583/583, courses 1 failed (`cohort-general-page` "three-dot menu"), admin 1 failed (`teacher-panel-page` "search by name"), roadmap 1 failed in isolation (`content-node-create-page` hook timeout; 3 under load), marketplace 2 failed (`auctions-manage-page`, `chest-step-prizes`), core/shared 2 failed (`route-auth-coverage`, timeouts), rest 2 failed (`profile-page.accent`). Each one fails the same way on `origin/develop` 933153f530 (checked in a temporary worktree, now removed), and none is in community, so no new failures. `lint:all` exit 0.
- **L18** (2026-11-09): single `npm run test` on the branch: 11 files / 15 tests failed of 2323 / 39525. Same single run on `origin/develop` 933153f530 (temporary worktree, removed): 13 files / 18 tests failed. Only on the branch: `coin-grants-audit-drawer` ("Anular") and `thread-page` "single comments counter" (20 s timeout); only on develop: 5 others (arcade-walkway, prompt-dialog x2, roadmap-section-nodes, prerequisite-jump). The two branch-only ones, plus `scroll-to-top` and `hex-world-page`, pass in isolation on both branch and develop (4 files, 368 / 363 tests), so they are load flakes of the full run, not new failures. `roadmap` chunk re-run: 2 failed in `content-node-create-page`, identical on develop.
- **L19** (2026-11-09): the branch-only `thread-page` timeout was caused by this change: the first test that renders the kit editor paid the cold Milkdown load inside its 20 s timeout (7302 ms alone). Fixed in c55ec6f070 (`src/app/testing/wysiwyg-engine.testing.ts`, loaded in a `beforeAll` with its own 60 s timeout in the post-editor and thread-page specs): that test now takes 644 ms. Single full `npm run test` after it: 8 files / 11 tests failed of 2323 / 39525, all already failing on `develop` (route-auth-coverage x2, teacher-panel-page, cohort-general-page, auctions-manage-page, chest-step-prizes, profile-page.accent x2, content-node-create-page x2) except `community-page` "shows a chip for each active filter" (filter chips, shared search storage between tests; passes in isolation 150/150 and in the community chunk 2064/2064). The earlier branch-only `thread-page` and `coin-grants-audit-drawer` failures no longer appear. `lint:all` exit 0.
- **L20** (2026-11-09): second single full `npm run test` on the same code (c55ec6f070, clean tree): 10 files / 15 tests failed of 2323 / 39525, none in community; `community-page` "shows a chip for each active filter" passes. Failures: the ones already failing on develop (route-auth-coverage x2, teacher-panel-page, cohort-general-page, auctions-manage-page, chest-step-prizes, profile-page.accent x2, content-node-create-page x2), `prompt-dialog` x2 (failed in the develop full run too), `hex-world-page` (passes in isolation on branch and develop) and `agent-sources` x2 (scroll assertions; `shared/ui`, untouched; passes in isolation together with community-page, 166/166). The failing set rotates between full runs on this machine for develop and the branch alike; no failure reproduces only with this change.
- **L21** (2026-11-09): second full `npm run test` on `origin/develop` 933153f530 (temporary worktree, removed): 13 files / 77 tests failed, including `agent-sources` x2, `scroll-to-top` x2 and 120 runs of `cohort-dashboard-page` that passed in the first develop run. So `agent-sources` and `prompt-dialog` (first develop run) also fail on develop, and `hex-world-page` was already in the develop failures of L11. The only branch failure never seen on develop is `community-page` "shows a chip for each active filter": 1 of 3 full branch runs, passes in the other two and in isolation, and its test never opens the drawer that renders the editor (`@if (isQuestionDrawerOpen())`, `community-page.component.html:385`).
