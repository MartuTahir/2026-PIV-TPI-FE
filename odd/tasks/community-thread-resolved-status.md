# Community: thread shows "Resuelta" when an answer is accepted (T-05 / C-01)

Objective: the thread header badge matches the feed card when a post has an accepted answer.
Branch: `fix/community-thread-resolved-status` (from `origin/develop`). Delivery: single PR, no push without the user. Test runner: Vitest (`npm run test`).

## Specs

- S1. Esperado (informe C-01): "un post con respuesta aceptada muestra el mismo estado en todas las vistas."
- S2. Actual (informe C-01): "la tarjeta del feed dice **"Resuelta"**; el encabezado del hilo dice **"Abierta"**, mientras la respuesta muestra "Respuesta aceptada"."
- S3. The backend never sets `SOLVED` or `ANSWERED` on a post (`PostEntity.status` starts at `"OPEN"` and only moderation changes it). Accepting an answer only sets `isAccepted` on the answer. So the fix is in the front: the thread derives "Resuelta" from an accepted answer, like the feed does (`data-access/feed-view.ts:259`, `statusOf`).
- S4. Moderation states keep priority: `CLOSED`, `LOCKED`, `DUPLICATE` and `HIDDEN` still show their own badge. Only an `OPEN` (or `ANSWERED`) post with an accepted answer shows `SOLVED`. The label `community.thread.status.SOLVED` ("Resuelta") already exists in es/en/pt; do not add keys.
- S5. Unaccepting the answer puts the badge back to the post's own status, without reloading the page.
- S6. Assumption: no backend change and no new i18n key.

## Tasks

- [x] T1 — S1-S5 — route: delegated (bounded writer, named by the user) — commit: the commit that adds this file (see `git log -- odd/tasks/community-thread-resolved-status.md`)

## Log

- L1 (2026-11-04, user): "Sí, creá el documento y arrancá con T-05. La forma en la que quiero que trabajes es la siguiente. Quiero que hagas una tarea, en este caso, por ejemplo, T-05, crees el documento ODD, crees su espejo en Engram y empieces a implementarla con un writer con el contexto acotado. Una vez que termines dicha tarea, empezá con la siguiente, en este caso, T-06. ¿Se entiende? Y en cada una quiero que generes el documento ODD y lo comités junto con todo."
- L3 (2026-11-04) result: `displayStatus` computed in `thread-page.component.ts` (OPEN/ANSWERED plus an accepted answer gives SOLVED; CLOSED, LOCKED, DUPLICATE and HIDDEN untouched); the template uses it for the label and the tone. 7 new tests in `thread-page.component.spec.ts`.
  - RED: `ng test` on the thread-page specs failed to compile with `TS2339: Property 'displayStatus' does not exist` (writer report).
  - GREEN, re-run by the parent: `npx ng test --no-watch --include='src/app/features/community/pages/thread-page/**/*.spec.ts'` gave 2 files, 210 tests passed. `npx eslint src/app/features/community/pages/thread-page`: no output.
  - Note: `npx vitest run` does not work on component specs here; use `ng test`.
  - Known gap: only `CLOSED` is checked through `displayStatus()` in a test; no rendered-badge test for the other moderation states.
  - Risk: none
- L2 (2026-11-04): source is `docs/qa/plan-de-tareas.md` T-05 and `docs/qa/informe.md` C-01. Verified against `origin/develop` (`9fdaddafe`): `thread-page.component.html:111` uses `statusBadgeTone(p.status)` and the label `{{ 'community.thread.status.' + p.status | t }}`.
