# Community: modal forms reset every time they open (T-07 / C-11 + C-13)

Objective: the report modal and the moderation decision modal always open empty, whatever way the previous one was closed.
Branch: `fix/community-modal-form-reset` (from `origin/develop`). Delivery: single PR, no push without the user. Test runner: `npx ng test --no-watch --include='<glob>'`.

## Specs

- S1. C-11 (informe): "reportar un post con motivo "Otro" y una descripción de 64 caracteres (201, "Gracias, lo revisaremos"); volver a abrir "Reportar" en el mismo hilo." Actual: "el contador del modal nuevo muestra `64/500`: la descripción anterior sigue cargada. Abrirlo en otro post o recargar la página lo muestra vacío (`0/500`)." Esperado: "el formulario se reinicia después de un envío exitoso."
- S2. C-13 (informe): "en un reporte elegir "Rechazar" y escribir la razón `QA test: reject post report` (27 caracteres), confirmar. Sin recargar, abrir "Ocultar" sobre otro reporte." Actual: "el diálogo "Ocultar contenido" abre con la razón anterior ya escrita (`textarea.value` = `QA test: reject post report`, contador `27/500`)." Also: "Pasa también entre dos acciones iguales, no solo entre acciones distintas."
- S3. Esperado (C-13): "cada diálogo de decisión abre vacío." Why it matters: each dialog says the reason "queda registrada en el historial y la ve el autor", so a stale reason can reach the author.
- S4. Decision of the team: one shared fix for the report modal and the moderation decision dialogs ("una sola corrección compartida").
- S5. Suspected cause (to prove with a failing test, not assumed): both components call `reset()` only from `(closed)` of `generic-modal`, and that kit output is emitted only when the modal closes itself (close button, Escape, backdrop). The "Cancelar" button does `open.set(false)` directly and the host closes through the `open` model after a successful submit or a confirmed decision, so `closed` never fires and `reset()` never runs. Files: `ui/report-modal/report-modal.component.ts` (`(closed)="reset()"`, `reset()` near the end) and `ui/moderation-decision-modal/moderation-decision-modal.component.ts` (same pattern).
- S6. Close paths that must all leave the next opening empty: the X button, Escape, the backdrop, the "Cancelar" button, and the close that follows a successful submit or a confirmed decision.
- S7. Do not break the in-flight state: while the report is being sent (`submitting`) the form must not be cleared under the user. Errors and the duplicate notice also reset on a new opening, as they do today with `reset()`.

## Tasks

- [x] T1 — S1-S7 — route: delegated (bounded writer, named by the user) — commit: the commit that adds this file (see `git log -- odd/tasks/community-modal-form-reset.md`)

## Log

- L1 (2026-11-04, user): "Sí, creá el documento y arrancá con T-05. La forma en la que quiero que trabajes es la siguiente. Quiero que hagas una tarea, en este caso, por ejemplo, T-05, crees el documento ODD, crees su espejo en Engram y empieces a implementarla con un writer con el contexto acotado. Una vez que termines dicha tarea, empezá con la siguiente, en este caso, T-06. ¿Se entiende? Y en cada una quiero que generes el documento ODD y lo comités junto con todo."
- L2 (2026-11-04): source is `docs/qa/plan-de-tareas.md` T-07 and `docs/qa/informe.md` C-11 and C-13 (also reproduced in round 5 of the QA: hide an answer and then a post, back to back, the second dialog opened with the previous reason). Verified on `origin/develop`: both modals wire `(closed)="reset()"` and the kit `GenericModal` emits `closed` only from its own `close()`.
- L4 (2026-11-04) result: S5 CONFIRMED by tests. New helper `ui/modal-form-reset/modal-form-reset.ts` (`resetFormOnOpenChange(open, reset, busy)`: an `effect` on `open()` that calls `reset()` untracked; on close it skips the reset while `busy()` is true, a new opening always resets). Both modals call it from a constructor, passing `this.submitting` (both diffs show the same line). `(closed)="reset()"` stays.
  - RED (writer): `ng test` on the two modal specs, 7 failed and 29 passed, by assertion (`expected 'descripcion anterior' to be ''`, `expected 'QA test: reject post report' to be ''`, leftover errors); the X-button tests already passed and stay as characterization.
  - GREEN, re-run by the parent with the eslint cache cleared: `ng test` on the two modal folders plus the helper spec: 3 files, 39 tests passed; `npx eslint` on the three folders: no output. Writer ran the community folder: 97 files, 1952 tests passed.
  - Not covered: reopening while `submitting` is still true. Other components with a similar pattern, not edited and not checked: `moderator-revoke-confirm`, `pdf-viewer-modal`, `hidden-content-notice`, `report-button`, the moderation page dialogs.
  - Risk: none
- L3 (2026-11-04, lessons): component specs run with `npx ng test`, not `vitest run`; the harness eslint cache can keep stale typed errors after a RED test (delete `node_modules/.cache/eslint/.eslintcache`, never bypass hooks).
