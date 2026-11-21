# Community: tooltips on the icon-only buttons of the feed card (T-09 / M-02)

Objective: the star and the link buttons of the post card show a tooltip, and the link button is named "Copiar enlace".
Branch: `fix/community-card-icon-tooltips` (from `origin/develop`). Delivery: single PR, no push without the user. Test runner: `npx ng test --no-watch --include='<glob>'`.

## Specs

- S1. Pedido del equipo (informe M-02): "al pasar el mouse sobre la estrella y sobre el botón de enlace de la tarjeta debe aparecer un tooltip: "Destacar" y "Copiar"."
- S2. Hoy: "los dos son `button genericButton iconOnly` con solo `aria-label` y sin tooltip (`community-post-card.component.html:58-89`). Los textos actuales son `community.feed.card.feature` = "Destacar", `unfeature` = "Quitar destacado" y `share` = "Compartir"." The pattern already exists in the same component (`<generic-tooltip [text] position="top">` on the tags, ~line 190) and in the comment trash button (`ui/comment-thread/comment-thread.component.html:23`).
- S3. Qué hacer (informe): "envolver los dos botones en `generic-tooltip` con el mismo texto que su nombre accesible: estrella = "Destacar" o "Quitar destacado" según el estado; enlace = "Copiar"."
- S4. DECISION of the user (2026-11-04): "Copiar enlace mejor". The link button is called **"Copiar enlace"** in the tooltip and in the `aria-label` (the action copies the URL: `shareCopied` = "Copiamos el enlace de la publicación."). The accessible name must match what is seen (WCAG 2.5.3 Label in Name). Update the text of the existing key for es, en and pt (en "Copy link", pt "Copiar link") instead of adding a new key, unless the key is used by another screen that must keep "Compartir" (then add a new key for the card).
- S5. Cómo probar (informe): "el tooltip aparece con el mouse y con el foco del teclado, se puede cerrar con Esc sin mover el foco y no tapa el botón vecino (WCAG 1.4.13)." Those behaviors come from the kit's `GenericTooltip`; do not reimplement them.
- S6. The star keeps showing only when `showFeature()` is true, keeps `aria-pressed` and its click behavior; the link button keeps its click (`share()`).
- S7. Scope: only these two buttons. The informe suggests the same criterion for the other icon-only buttons (⋮, votes, view/download/delete attachment) after checking which ones already have a tooltip: do NOT edit them in this task; report which ones in the community feature lack a tooltip.

## Tasks

- [x] T1 — S1-S7 — route: delegated (bounded writer, named by the user) — commit: the commit that adds this edit of the file (see `git log -- odd/tasks/community-card-icon-tooltips.md`)

## Log

- L1 (2026-11-04, user): "Sí, creá el documento y arrancá con T-05. La forma en la que quiero que trabajes es la siguiente. Quiero que hagas una tarea, en este caso, por ejemplo, T-05, crees el documento ODD, crees su espejo en Engram y empieces a implementarla con un writer con el contexto acotado. Una vez que termines dicha tarea, empezá con la siguiente, en este caso, T-06. ¿Se entiende? Y en cada una quiero que generes el documento ODD y lo comités junto con todo."
- L2 (2026-11-04, user): "si, segui con T-08 y las tareas que le siguen"
- L3 (2026-11-04, user, earlier, on M-02): "2- Copiar enlace mejor"
- L4 (2026-11-04): source is `docs/qa/plan-de-tareas.md` T-09 and `docs/qa/informe.md` M-02. Verified on `origin/develop`: the star (shown with `@if (showFeature())`) and the link button are `genericButton iconOnly` with `[attr.aria-label]` and no tooltip (`community-post-card.component.html` ~lines 57-89); `GenericTooltip` is already imported by the component.
- L6 (2026-11-04) result: the star and the link button of the card are wrapped in `<generic-tooltip [text] position="top">` (`community-post-card.component.html`); the tooltip text and the `aria-label` read the same key (new `featureKey` computed in the `.ts` for the star; `community.feed.card.share` for the link). The key `community.feed.card.share` was used only by this card (grep on `src`), so its value changed in place: es "Copiar enlace", en "Copy link", pt "Copiar link" (one line per file; `shareCopied` untouched). Classes, `aria-pressed`, click handlers and `@if (showFeature())` unchanged.
  - RED (writer): `ng test` on the card spec, 2 failed / 59 passed (`tooltipOf(key)?.text()` was `undefined` for the star and for the link); the third test (`aria-pressed`, star hidden without `canFeature`) is a characterization test and passed before.
  - GREEN, re-run by the parent (eslint cache cleared): card spec 61 passed; `npx eslint` on the card folder: no output; `npm run check:i18n`: OK (prints "2 line(s) migrated below baseline", not updated). Writer ran the community folder: 96 files, 1941 tests passed; prettier clean on ts, html and the three JSON files.
  - Test note: the spec mocks the translation pipe to return the key, so the real texts are checked only through the JSON values.
  - Risk: none; visible effect: the text of the link button changes on every card, in the three languages.
  - FOLLOW-UP list (S7, not edited), icon-only buttons in `src/app/features/community` that the writer found without tooltip: `ui/vote-buttons/vote-buttons.component.html:7,34`; `ui/community-forum-actions/community-forum-actions.component.html:28,38`; `ui/community-forum-form/community-forum-form.component.html:88,99`; `ui/image-lightbox/image-lightbox.component.html:18,74`; `ui/moderators-history-table/moderators-history-table.component.html:113`; gallery prev/next in `community-post-card.component.html:138,159`; the ⋮ dropdowns (`community-post-card.component.html:91`, `thread-page.component.html:146,711`). Not checked line by line: `ui/post-attachment-upload/post-attachment-upload.component.html:77` and the other `iconOnly` lines of `post-attachments`.
- L5 (2026-11-04, lessons): component specs run with `npx ng test`; the harness eslint cache can keep stale typed errors after a RED test (delete `node_modules/.cache/eslint/.eslintcache`, never bypass hooks).
