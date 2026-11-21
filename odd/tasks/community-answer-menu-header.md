# Community: the answer menu goes to the top right of the answer (T-08 / M-01, answer part)

Objective: in the thread, each answer has its actions menu (⋮) at the top right of its header, and only the action buttons stay at the bottom.
Branch: `fix/community-answer-menu-header` (from `origin/develop`). Delivery: single PR, no push without the user. Test runner: `npx ng test --no-watch --include='<glob>'`.

## Specs

- S1. Pedido del equipo (informe M-01): "el menú ⋮ de cada elemento va arriba a la derecha, y los botones de acción (por ejemplo "Aceptar respuesta" y "Validar") se quedan abajo."
- S2. Qué hacer (informe M-01, respuesta): "pasar el dropdown al encabezado (autor · fecha · ⋮ a la derecha) y dejar en el pie solo "Aceptar respuesta" y "Validar"."
- S3. Hoy: the question card of the feed and the question of the thread already comply (`thread-header-actions`, which groups the report button and the ⋮ at the top right). The answer does not: its `<generic-dropdown>` (id `answer-actions-dropdown-<id>`, items `getAnswerMenuItems(answer)`, `(itemSelect)="onAnswerMenuSelect(answer, $event)"`) lives in the footer `answer-actions-bar` > `actions-right`, next to "Aceptar respuesta", "Validar" and the report button (`thread-page.component.html` around lines 630-720 on `origin/develop`).
- S4. Assumption (mirrors the question header, to confirm in review): the report button of the answer moves to the header too, grouped with the ⋮ at the top right like `thread-header-actions` does for the question, so the footer keeps only the comment button on the left and "Aceptar respuesta" / "Validar" on the right.
- S5. Cómo probar (informe): "en cada tipo de elemento el ⋮ queda arriba a la derecha, abre con Enter o Espacio, cierra con Esc y devuelve el foco al botón; en una respuesta aceptada el pie solo tiene los botones de acción; en móvil el botón mantiene un área táctil de al menos 24 px."
- S6. Out of scope: the comment ⋮ (it belongs to T-01, back + front), other pages, i18n keys (no new texts).
- S7. Existing behavior that must not change: the visibility rules of every button (author, staff, locked post, read-only, hidden answer), the menu items and their actions, the ids used to restore focus, and an answer hidden from the viewer (no header, only the notice).

## Tasks

- [x] T1 — S1-S7 — route: delegated (bounded writer, named by the user) — commit: the commit that adds this edit of the file (see `git log -- odd/tasks/community-answer-menu-header.md`)

## Log

- L1 (2026-11-04, user): "Sí, creá el documento y arrancá con T-05. La forma en la que quiero que trabajes es la siguiente. Quiero que hagas una tarea, en este caso, por ejemplo, T-05, crees el documento ODD, crees su espejo en Engram y empieces a implementarla con un writer con el contexto acotado. Una vez que termines dicha tarea, empezá con la siguiente, en este caso, T-06. ¿Se entiende? Y en cada una quiero que generes el documento ODD y lo comités junto con todo."
- L2 (2026-11-04, user): "si, segui con T-08 y las tareas que le siguen"
- L3 (2026-11-04): source is `docs/qa/plan-de-tareas.md` T-08 and `docs/qa/informe.md` M-01. Verified on `origin/develop`: the answer header (`answer-header` > `answer-header-main`) holds author, date and badges; the footer holds the comment button, "Aceptar", "Validar", the report button and the dropdown.
- L5 (2026-11-04) result: new `.answer-header-actions` group inside the answer header (`thread-page.component.html`) holds the report button and the ⋮ dropdown (same conditions as before, plus `!answer.isDeleted && editingAnswerId() !== answer.id` around the group, which is the footer condition); CSS `.answer-header-actions` (`margin-inline-start: auto`, modelled on `.thread-header-actions`), and `margin-left: auto` removed from `.answer-badges`. The dropdown id and inputs are unchanged, `.ts` not edited. The footer keeps the comment button and Aceptar/Validar.
  - RED (writer): 6 of 8 new tests failed by assertion on the old location (dropdown and report button in `.answer-actions-bar`, 2 buttons instead of 1 in `.actions-right`); the hidden-from-viewer and question-header characterization tests pass before and after. One existing test asserted the old location and was updated.
  - GREEN, re-run by the parent (eslint cache cleared): `ng test` on the thread-page specs: 2 files, 211 tests passed; `npx eslint` on the thread-page folder and `npx stylelint` on its css: no output. Writer ran the community folder: 96 files, 1946 tests passed.
  - Not verified: the layout on a narrow screen and the 24 px touch target (CSS has no meaningful unit test; the target is the kit icon-only dropdown, untouched). `.actions-right` can render empty for a viewer without accept/validate rights (adds only a flex gap).
  - Risk: none
- L4 (2026-11-04, lessons): component specs run with `npx ng test`; the harness eslint cache can keep stale typed errors after a RED test (delete `node_modules/.cache/eslint/.eslintcache`, never bypass hooks); `thread-page` is a very large component and spec, add tests in one new `describe` and reuse the helpers.
