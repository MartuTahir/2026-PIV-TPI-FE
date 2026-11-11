# Community: page size selector on every paginated list

Objective: every paginated list of community shows the kit page size select at the right end of the pager, like the question bank.
Branch: `feature/community-page-size-selector` (from `origin/develop`). Delivery: single PR (forecast ~250 authored lines), no push without the user. Test runner: `npx ng test --no-watch --include='<glob>'`; strict TDD (RED observed before each GREEN).

## Specs

- S1. User request: "cuando se pagina algo donde tenemos mostrando de 1 a 10, por ejemplo, de 20 publicaciones, y aparecen el 1, el 2, el 3, etcétera, para poder paginar, a la derecha del todo debería aparecer un selector en el cual nosotros podamos poner por cuántas publicaciones queremos paginar, es decir, cuántas queremos que se muestren en cada página." Reference: the question bank screen (`Mostrando 1–12 de 28 preguntas` … `12 ⌄`).
- S2. Scope: "aplicaclo en todos los listados paginados de community". The four `generic-pagination` of `src/app/features/community`: the cohort feed (`ui/community-feed`), the reports tray (`pages/moderation-page`, `ModerationQueueStore`), the moderation audit (`ui/moderation-audit-table`, `ModerationAuditStore`) and the moderators history (`ui/moderators-history-table`, `CohortModeratorsStore`).
- S3. The select is the kit one: `GenericPagination` `[pageSizeOptions]` + `(pageSizeChange)`; no custom control, styles come from the kit.
- S4. Options (assumption, kit standard in `docs/skills/list-views/SKILL.md` §2 "Items per page follow the kit: 10, 12 or 20"): `[10, 12, 20]` on all four lists. Each list keeps its current default size (feed 12, the other three 10). Backend (`tpi-community` origin/develop) accepts `size` 1..50 on the four endpoints (`FeedRequest`, `ReportListRequest`, `ModerationAuditListRequest`, `ModeratorListRequest`).
- S5. Choosing a size requests the list again with that `size` and goes back to the first page (list-views §2: "Changing filters, search or page size resets `page` to 0"). Choosing the size already active changes nothing.
- S6. Unchanged: page navigation, filters, search, sort and the pager visibility of each list.

## Tasks

- [x] T1 — S1-S6 feed: show the select (the store and the URL already handle `size`) — route: delegated — commit: the commit that adds this edit of the file
- [x] T2 — S1-S6 reports tray: `ModerationQueueStore.setPageSize` + pager wiring — route: delegated — commit: same
- [x] T3 — S1-S6 audit: `ModerationAuditStore.setPageSize` + table output + wiring — route: delegated — commit: same
- [x] T4 — S1-S6 moderators history: `CohortModeratorsStore.setPageSize` + table output + wiring — route: delegated — commit: same

Route evidence: one bounded writer for T1-T4, named by the user (L4).

## Log

- L1 (2026-11-10, user): "Mira, tenemos que hacer algo en el front de community. Por pedido de la cátedra, cuando se pagina algo donde tenemos mostrando de 1 a 10, por ejemplo, de 20 publicaciones, y aparecen el 1, el 2, el 3, etcétera, para poder paginar, a la derecha del todo debería aparecer un selector en el cual nosotros podamos poner por cuántas publicaciones queremos paginar, es decir, cuántas queremos que se muestren en cada página. Por ejemplo, en una pantalla de banco de preguntas, que es la que está en el link que te voy a mandar ahora, está eso. También te mando una foto para que veas cómo se tiene que hacer exactamente respecto a los estilos de la plataforma. Decime si entendiste." + "se supone que en el backend esto esta contemplado, verificalo por las dudas en el origin/develop de tpi-community"
- L2 (2026-11-10, user): "aplicaclo en todos los listados paginados de community, hacelo de una rama nueva off origin/develop actualizado y con ODD y TDD estricto"
- L3 (2026-11-10): backend verified (S4). Front: the feed already passes `[pageSizeOptions]="[]"` on purpose (`feed.models.ts`: "12 cards per page without page size selector"), with `setPageSize` and the URL `size` already in place; the moderators history also passes `[]`; the tray and the audit pass nothing (kit default `[]`). The three moderation stores have no way to change the size.
- L4 (2026-11-10, user): "para, no hagas la implementacion vos, manda un writer coin contexto acotado a hacerlo"
- L5 (2026-11-10): kit fact (`GenericPagination.setPageSize`): picking a size sets `page` to 0 first, then `pageSize`, so the pager emits `pageChange(0)` and then `pageSizeChange(n)`.
- L6 (2026-11-10) result (writer): new `COMMUNITY_TABLE_PAGE_SIZES = [10, 12, 20]` in `community.models.ts` for the three moderation tables, the feed uses `FEED_PAGE_SIZES` (stale JSDoc fixed); `setPageSize` (no-op on the active size, else size + page 0) in `ModerationQueueStore`, `ModerationAuditStore` and `CohortModeratorsStore` (via `requery`); new `pageSizeChange` output on the audit and moderators history tables; wiring in the moderation page and the moderators panel. 21 files, +320/-13.
  - RED (writer): feed `expected [] to deeply equal [ 10, 12, 20 ]` and `Cannot set properties of null (setting 'value')` (no select); tray page `expected [] to deeply equal [ '10', '12', '20' ]`; audit page `expected 2 to be +0`; the store and table tests first failed to compile (`TS2551: Property 'setPageSize' does not exist`, missing `pageSizeChange`). Regression guards added: audit table/page page navigation, moderators store page navigation.
  - GREEN (writer): `ng test` community folder 100 files / 2201 tests passed; eslint 0 errors (3 pre-existing warnings in untouched lines); prettier ok on the 21 files. Parent spot check: moderators store + feed component + queue store specs, 3 files / 107 passed.
  - Known behavior (from reading the code, not a test): in the moderators history, picking a size past page 0 sends one extra request with the old size (`selectPage(0)` first), discarded by `loadSequence`; the screen ends correct. The tray and the audit update signals, so no duplicate.
  - Risk: none (new methods and outputs only; shared stores keep `selectPage` behavior, pinned by tests).
