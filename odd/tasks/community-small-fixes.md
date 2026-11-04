# Community: four small fixes (T-13 / C-09, C-15, C-03, C-21)

Objective: four independent small defects of the community found by the QA: a confusing "access denied" text for a student on the moderation tray, a wrong tab title, a useless "Reintentar" on a missing thread, and two formats of the same file size.
Branch: `fix/community-small-fixes` (from `origin/develop`). Delivery: single PR (four independent units), no push without the user. Test runner: `npx ng test --no-watch --include='<glob>'`.

## Specs

### C-09. Confusing "access denied" message for an enrolled student

- S1. Dónde (informe C-09): "`/community/moderation` con la cuenta de alumno (redirige a `/community/access-denied`)."
- S2. Actual: "el mensaje dice "No tenés acceso a esta comunidad. Solo los alumnos inscriptos y docentes asignados a esta cohorte pueden participar de la comunidad." Pero el alumno sí es parte de la cohorte y sí tiene acceso a la comunidad; solo le falta el permiso de moderación."
- S3. Sugerencia: "un texto específico para moderación ("Esta sección es solo para el equipo de moderación") y un botón que vuelva a la comunidad, no a "Cursos"."
- S4. Bien resuelto (must not change): "el backend responde 403 a `reports` y `moderation-audit` para el alumno, y el enlace "Moderación" no aparece en su feed." The generic access-denied (a user who is not a member of the cohort) keeps its current text and button.
- S5. Where: `pages/community-access-denied-page/community-access-denied-page.component.*` (one page for every denial) and the moderation guard (`data-access/community-moderation-access.guard.ts` and the shared `resolveCommunityAccess` in `community-access.guard.ts`) that redirects to `/courses/<cohort>/community/access-denied`. Distinguish the moderation case by a query parameter on the redirect (for example `?reason=moderation`) or equivalent, read by the page.

### C-15. The tab title becomes "Mis cursos" when the status filter changes

- S6. Dónde (informe C-15): "`/community/moderation`." Pasos: "abrir la bandeja (título "Moderación · Comunidad"); cambiar el filtro "Estado" a "Resueltos" o "Rechazados" sin recargar."
- S7. Actual: "`document.title` pasa a **"Mis cursos"** (URL `?status=DISMISSED`). Con carga directa de la misma URL el título es correcto, así que la causa es la navegación interna al cambiar un parámetro de query." Reproducido también con la cuenta de moderador al elegir "Resueltos".
- S8. Nota (informe): "`community.routes.ts` declara la ruta `moderation` sin `title` a propósito (el comentario dice que la página arma sus propias migas), y el título parece fijarse en otro lugar que no se reaplica al cambiar el parámetro." Code facts verified on `origin/develop`: `moderation-page.component.ts` sets the title only in an `effect` that reads the language (`this.pageTitle.setTitle(...)` ~line 488), and the app uses `LocalizedTitleStrategy` (`core/i18n/localized-title.strategy.ts`), which rewrites the title after each navigation from the route titles (falling back to the parent route, "Mis cursos"). Do NOT add a `title` to the route (the comment explains that it would add a misplaced crumb). Reproduce first with a test, then re-apply the page title after each navigation that keeps the page (query param change).

### C-03. "Reintentar" on a missing thread

- S9. Dónde (informe C-03): "`/community/posts/00000000-0000-0000-0000-000000000000`."
- S10. Actual: ""No encontramos este hilo" (404 del backend) ofrece **Reintentar**, que no puede tener éxito." Expected: no retry button when the thread does not exist (404); keep it for errors that can succeed on retry (network, 5xx, 503). The code is the callout in `pages/thread-page/thread-page.component.html` (~lines 23-40, `loadErrorKey()`), the retry calls `loadThread()`. Keep an exit action only if one already exists nearby; do not add new texts unless unavoidable.

### C-21. Two formats for the same file size

- S11. Dónde (informe C-21): "modal "Adjuntar archivos". Un archivo de 8 bytes aparece como `f01.txt 0.0 MB`; en el hilo el mismo archivo aparece como `8 B` (`formatFileSize`). Dos formatos distintos para el mismo dato."
- S12. The list with `0.0 MB` is drawn by the kit component `generic-file-modal` (`@2026-p4-fe/ui`), used in `ui/post-attachment-upload/post-attachment-upload.component.html` (~line 100). Check whether the kit offers an input, slot or formatter to control the size text. If it does NOT, this item is NOT fixable in the app: do not hack the DOM and do not touch the kit; report it as a kit issue for the codeowners (the user decided: "no subas nada del kit, eso lo hacen los codeowners"). Do not run `npm run ui-kit:issue` either: the user opens it.

## Tasks

- [x] T1 — S1-S10 done (C-09, C-15, C-03); S11-S12 (C-21) NOT done: kit issue — route: delegated (bounded writer, named by the user) — commit: the commit that adds this edit of the file (see `git log -- odd/tasks/community-small-fixes.md`)

## Log

- L1 (2026-11-04, user): "Sí, creá el documento y arrancá con T-05. La forma en la que quiero que trabajes es la siguiente. Quiero que hagas una tarea, en este caso, por ejemplo, T-05, crees el documento ODD, crees su espejo en Engram y empieces a implementarla con un writer con el contexto acotado. Una vez que termines dicha tarea, empezá con la siguiente, en este caso, T-06. ¿Se entiende? Y en cada una quiero que generes el documento ODD y lo comités junto con todo."
- L2 (2026-11-04, user): "si, segui con T-08 y las tareas que le siguen"
- L3 (2026-11-04, user): "no no subas nada del kit, eso lo hacen los codeowners"
- L4 (2026-11-04): source is `docs/qa/plan-de-tareas.md` T-13 and `docs/qa/informe.md` C-09, C-15, C-03, C-21. Verified on `origin/develop`: the access-denied page is generic (no reason), the thread error callout always renders the retry button, `generic-file-modal` is the kit modal.
- L6 (2026-11-04) result, unit by unit:
  - C-09 DONE. `communityModerationAccessGuard` marks the redirect with `?reason=moderation` (exported constant `MODERATION_DENIED_REASON`) by rebuilding the `UrlTree` that `canModerateGuard` returns (`can-moderate.guard.ts` was not touched; the generic 403 path `resolveCommunityAccess` is unchanged and carries no marker). The access-denied page reads `reason` from the snapshot: with the marker it shows `community.accessDenied.moderationTitle|moderationDescription` and a `backToCommunity` button to `/courses/<cohort>/community`; without it the generic text and the `/courses` button are unchanged; container focus and aria-label kept. Three new keys in es, en, pt. The texts are the writer's own wording (es with `vos`): to be reviewed by the user. Observation: `canModerateGuard` can also return `/courses` (no cohort id) and the marker would then be appended there too; harmless and not reachable under `:cohortId`. RED: the guard spec failed by assertion (expected `...access-denied?reason=moderation`, received `...access-denied`); the page spec failed by assertion (generic keys instead of the moderation ones); the generic-case tests passed before and after.
  - C-15 DONE. Test with `RouterTestingHarness`, the real `LocalizedTitleStrategy`, a parent route titled "Mis cursos" and a moderation child with no title, navigating with `navigate([], { queryParams })`; RED by assertion ("Mis cursos" instead of "Moderación · Comunidad"). Cause: Angular emits `NavigationEnd` first and calls `titleStrategy.updateTitle` right after, so a plain `NavigationEnd` subscription is overwritten (the first attempt stayed RED). Fix in `moderation-page.component.ts`: `applyPageTitle()` is called from the language effect as before and on `NavigationEnd` (`takeUntilDestroyed`) deferred with `queueMicrotask`. The route gets no title. FRAGILITY: it relies on `updateTitle` running synchronously right after `NavigationEnd`, which is how the installed Angular behaves; not checked in a real browser.
  - C-03 DONE. New computed `canRetryLoad` (`loadFailureCause() !== 'notFound'`) wraps the retry block in `thread-page.component.html`. 404: callout without the button (RED: the button was still there); 500, 503, 403 and a network error keep it and it still calls `getPostThread` again. No new texts.
  - C-21 NOT DONE, KIT ISSUE FOR THE CODEOWNERS. `GenericFileModal` has no input, slot or formatter for the size text (inputs: `open`, `title`, `subtitle`, `tone`, `accept`, `multiple`, `maxSizeMb`, `dropzoneLabel`, `dropzoneHint`, `maxSizeHint`, `rejectionMessage`, `files`). Its template hardcodes `{{ (file.size / 1024 / 1024).toFixed(1) }} MB`; the parent re-checked it in the installed 0.14.0 AND in the downloaded 0.15.0 and 0.16.0 packages: the same string in all three, so it is still there in the latest published kit. Nothing was changed in the app and no kit issue was opened (the user does it).
  - GREEN, re-run by the parent (eslint cache cleared): whole community folder 96 files, 1947 tests passed; `npx eslint` on the four folders: 0 errors and 1 pre-existing warning in `can-moderate.guard.spec.ts` (a file this task did not change); prettier ok on the edited files and the three JSON files; `npm run check:i18n`: OK. 13 files changed, 265 insertions, 43 deletions. `check:i18n-keys` not run (known unrelated failure); stylelint not run (no CSS changed).
  - Risk: none.
- L5 (2026-11-04, lessons): component specs run with `npx ng test`; the harness eslint cache can keep stale typed errors after a RED test (delete `node_modules/.cache/eslint/.eslintcache`, never bypass hooks); the post-edit hook runs prettier, use `prettier --write` on edited files; the guards navigate to legacy `/courses/...` URLs that `organizationSessionGuard` redirects to `/o/<slug>/...`.
