# Community tags: inline «Ver todos» and per-tag colors

Objective: popular tags expand in place (like the forum list) and every tag chip (sidebar, active filter) uses the same per-name color as in post cards.
Branch: `feature/community-tags-inline-colors` (off `origin/develop`). Delivery: single PR. Runner: Vitest (`npm run test`), strict TDD.

## Specs

- **S1** — «Ver todos» in popular tags expands downward in place instead of opening a side modal. User: "cuando oprimo ver todo en las etiquetas populares, que no me abra un modal a la derecha, sino que las abra hacia abajo, como ocurre con los foros". Acceptance: `community-tag-explorer` no longer uses `GenericDrawer`; the button toggles an expanded list with `aria-expanded`/`aria-controls`, the expanded list scrolls inside the card, and it collapses again — mirroring `community-forum-selector`.
- **S2** — The name filter field of the old drawer stays, inside the expanded list (user confirmed: "si" to "¿Arranco así, con el buscador dentro de la lista desplegada?"). Picking a tag emits it as today.
- **S3** — Popular tags use the same color and format as tags in posts. User: "me gustaría que estén del mismo color y con el mismo formato que como están en las publicaciones, así es un poco más visual y cuando yo veo una etiqueta tanto en la publicación como en la sección de etiquetas populares, puedo reconocerla tanto por su nombre como por su color". Acceptance: tone comes from `tagTone(name)` (currently exported from `community-post-card.component.ts`), rendered with the same kit chip as the post card; usage count stays visible.
- **S4** — Active filter tags shown above the feed use that color too. User: "Y que también cuando se pongan arriba, cuando estoy filtrando, que lo hagan con ese color, tanto en modo arcade como en modo sobrio." Acceptance: chips in `community-feed` active-tag row use `tagTone(tag)`; only kit tones/`--tpi-*` tokens so both themes work.

## Tasks

| ID  | Specs | Route                                     | Status | Evidence                                                              |
| --- | ----- | ----------------------------------------- | ------ | --------------------------------------------------------------------- |
| T1  | S1-S4 | delegated (writer, sonnet — user request) | done   | RED→GREEN per S#; parent re-run 4 spec files, 121 passed; uncommitted |

## Log

- **L1** (2026-11-15, user, verbatim): "Hay un par de cosas que quiero mejorar del front de community. Entre ellas, por ejemplo, que cuando oprimo ver todo en las etiquetas populares, que no me abra un modal a la derecha, sino que las abra hacia abajo, como ocurre con los foros, por ejemplo. Ya que no me gusta mucho el hecho de que si quiero poner una etiqueta que tal vez no está ahí, me tenga que abrir un modal y seleccionarla ahí, eso me parece bastante feo. También respecto a las etiquetas, me gustaría que estén del mismo color y con el mismo formato que como están en las publicaciones, así es un poco más visual y cuando yo veo una etiqueta tanto en la publicación como en la sección de etiquetas populares, puedo reconocerla tanto por su nombre como por su color. Y que también cuando se pongan arriba, cuando estoy filtrando, que lo hagan con ese color, tanto en modo arcade como en modo sobrio."
- **L2** (2026-11-15, user): "si, arranca de una rama off origin/develop actualizado, hacelo con ODD y TDD estricto mandando un writer con contexto acotado con el modelo sonnet 5.5"
- **L3** (2026-11-15, writer result): drawer removed, inline expand with search + empty state; `tagTone` moved to `ui/tag-tone/` (re-exported from post card); explorer and feed chips are `generic-badge` soft sm with `tagTone`. Community specs 1355 passed; `npm run test` 15 failures in 4 non-community files (base not checked); `lint:all` 0 errors. Expanded list uses literal `max-height: 20rem` (needs visual check). Local `node_modules` had ui 0.17.0 vs ^0.20.0; writer ran `npm install --no-save @2026-p4-fe/ui@0.20.0`.
