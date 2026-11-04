# Community: the post editor gets stuck after "Salir sin publicar" (T-06 / C-06)

Objective: leaving the edit page of a post with unsaved changes works, and the confirmation says what is really happening in edit mode.
Branch: `fix/community-editor-leave-stuck` (from `origin/develop`). Delivery: single PR, no push without the user. Test runner: `npx ng test --no-watch --include='<glob>'` (Vitest through the Angular builder; plain `npx vitest run` does not work on component specs).

## Specs

- S1. Pasos (informe C-06): "Abrí un post propio y elegí "⋮ > Editar" (la URL pasa a `.../posts/<id>/edit`). Modificá el título (el formulario queda modificado) y hacé clic en **"Cancelar"**. Aparece el modal "¿Salir sin publicar?" (correcto). Hacé clic en **"Salir sin publicar"**."
- S2. Esperado: "la app vuelve al hilo y se descarta la edición."
- S3. Actual: "el modal se cierra y la URL sigue en `/edit` con los cambios intactos. A partir de ahí **no funciona ninguna navegación**: "Cancelar", el link de volver y las pestañas del curso no hacen nada, no aparece ningún modal y no hay error en consola. Solo recargar la página lo recupera."
- S4. "Seguir escribiendo" keeps the draft and closes the modal (already works; must keep working).
- S5. The embedded create panel ("¿Qué querés compartir?") already works: "Salir sin publicar" closes the panel and discards the draft, the host decides through `closeRequested`. It must not change.
- S6. Hypothesis, NOT confirmed: `generic-confirm-modal` (kit `@2026-p4-fe/ui` 0.14.0, `closeOnConfirm`) emits `cancelled` when it closes, before or in addition to `confirmed`, so `resolveLeave(false)` runs first and the navigation promise resolves to `false`. Code: `pages/post-editor-page/post-editor-page.component.ts` (`canLeave` and `resolveLeave`, around lines 547-560), the modal at the end of the `.html` (`(confirmed)="resolveLeave(true)"`, `(cancelled)="resolveLeave(false)"`), and `core/guards/unsaved-changes.guard.ts`. The cause must be reproduced with a failing test before any fix.
- S7. Detalle de texto (informe): "en modo edición el modal sigue diciendo "¿Salir sin publicar?" aunque no se está publicando, solo editando." In edit mode the modal gets its own title, message and confirm label; the create flow keeps the current texts. New i18n keys go in `es.json`, `en.json` and `pt.json`.
- S8. Not tested yet in the QA: the browser Back button. The fix must also resolve the leave decision correctly when the navigation starts from Back (the guard supports `byHistory`).

## Tasks

- [~] T1 — S7 done; S1-S3 and S8 OPEN (bug reproduced in production, cause not found, no fix) — route: delegated (bounded writer, named by the user) — commit: the commit that adds this file

## Log

- L1 (2026-11-04, user): "Sí, creá el documento y arrancá con T-05. La forma en la que quiero que trabajes es la siguiente. Quiero que hagas una tarea, en este caso, por ejemplo, T-05, crees el documento ODD, crees su espejo en Engram y empieces a implementarla con un writer con el contexto acotado. Una vez que termines dicha tarea, empezá con la siguiente, en este caso, T-06. ¿Se entiende? Y en cada una quiero que generes el documento ODD y lo comités junto con todo."
- L2 (2026-11-04): source is `docs/qa/plan-de-tareas.md` T-06 and `docs/qa/informe.md` C-06. Verified against `origin/develop` (`9fdaddafe`): `canLeave` and `resolveLeave` at `post-editor-page.component.ts:547` and `:556`; kit confirm modal exposes `open` (model), `confirmed` and `cancelled`.
- L4 (2026-11-04) writer result: S6 DISPROVEN. `GenericConfirmModal` `confirm()` closes the model and emits only `confirmed`; `cancel()` emits only `cancelled`. A test with the real modal, a real Router and `unsavedChangesGuard` passes on the first run: after "Salir sin publicar" it ends on the thread URL and a later navigation works. Not reproducible in a unit test. Back button (S8) not verifiable with `RouterTestingHarness`.
- L5 (2026-11-04) parent check: `develop` asks for the kit `^0.15.0` while `node_modules` has 0.14.0; the 0.15.0 package was downloaded to a scratch folder and `GenericConfirmModal` has the same logic (only `generic-button` metadata changed), so the kit version is not the cause. `pendingSurveyGuard` only acts on STUDENT accounts, so it does not explain the QA report either.
- L6 (2026-11-04) REPRODUCED in production (`aulaquest.marketplace-utn.tech`, account `Alumno2 Tpi`, own post, nothing saved): edit title, Cancelar, modal "¿Salir sin publicar?", click "Salir sin publicar". Result: modal closes, URL stays on `.../edit`, title keeps the typed text, only a `data:` request fires (no API call). Then a second "Cancelar" shows NO modal (0 `alertdialog`) and the "Comunidad" course tab does not navigate (3 background API calls fire: capabilities, chat unread, chat requests sent; no thread request). Console: no messages captured. Pressing Escape (the kit listens to `document:keydown.escape`) did not unstick it, so the "stale `leaveDecision`" idea has no evidence either. Reading the component instance from the console is not possible in this build (`__ngContext__` is a number). Cause still unknown; next step is to debug with the app running locally or add temporary logging in `canLeave`/`resolveLeave` and the guard.
- L7 (2026-11-04) S7 done by the writer: edit mode uses `community.questionEditor.leaveEditTitle`, `leaveEditMessage` and `leaveEditConfirm` (es, en, pt); create mode keeps the old keys. RED was an assertion failure. Parent re-run: `ng test` on the post-editor specs, 66 passed; eslint clean (cache cleared). Writer ran the community folder: 1942 tests passed. Pre-existing and unrelated: `check:i18n-keys` fails on `calibrationFlow.newCases.updateTemplate`.
  - Risk: none
- L3 (2026-11-04, lesson from T-05): the harness eslint cache can keep stale typed-lint errors after a RED test; delete `node_modules/.cache/eslint/.eslintcache` and retry, never bypass hooks.
