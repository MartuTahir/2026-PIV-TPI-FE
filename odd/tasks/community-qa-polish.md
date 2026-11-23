# Community QA polish: recent searches, scroll reset, composer dirty check

Objective: fix three defects found in the 2026-11-23 QA pass of the community screen (aulaquest): recent searches pile up partial terms, a route change keeps the previous scroll, and the composer asks to discard an empty draft.
Branch `fix/community-qa-polish` off `origin/develop`. Delivery: local work-unit commits (no push, no PR). Test runner: Vitest (`npx ng test --no-watch --include <spec>`), strict TDD (RED before GREEN).

## Specs

- S1 (recent searches). User report: "encontre este error tambien, se mandan como varias request y se guardan ahi, capaz con un debounceTime? investigalo, hay que corregirlo" (screenshot: typing "Para" leaves «Búsquedas recientes: Pa · Par · Para»). Finding: the debounce already exists (`community-feed.store.ts:123`, 300 ms); `rememberSearch` in `community-page.component.ts` stores every query that settles in the URL. Rule: when the new term and the most recent remembered term are prefixes of one another (case-insensitive, after trim), the new term replaces the most recent one instead of being added. Only the most recent entry is compared, so an older unrelated term (for example "javascript" when "java" is searched later) is never removed. De-duplication, min/max length and the cap stay as they are. The search request debounce is not changed.
- S2 (scroll reset). QA finding: opening a thread from a scrolled list lands mid-page, and Moderación opens with its header cut off, because the scroll lives in the shell scroller (`.shell-panel`, parent of `shellBody` in `main-layout.component.ts`) and nothing resets it. Rule: after an in-app navigation whose path changes, the shell scroller goes back to the top. A navigation that only changes the query or the fragment (search, filters, pagination written to the URL) keeps the scroll, same rule the existing focus handling uses (`lastPath`). The first navigation does nothing.
- S3 (composer dirty check). QA finding: opening «¿Qué querés compartir?», switching Pregunta → Resolución de desafío and closing shows «¿Salir sin publicar? Vas a perder el contenido de esta pregunta.» with nothing written. Rule: in create mode only what the person wrote counts as unsaved: title, content, tags (and attachments, already counted by the page). The selected type, challenge, forum and the content format do not make the draft dirty. Edit mode (`editDirty`) is unchanged.
- Out of scope: the audit "Quitar destacado" label (needs a backend `UNFEATURE_POST` code), "Más valoradas" ordering, side stats.

## Tasks

| ID  | Specs | Route                                          | Status | Evidence                                                                                                                                                                                                               |
| --- | ----- | ---------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | S1    | delegated (user asked for a Sonnet 5.5 writer) | done   | RED 4 specs (extend/shrink/case/keep older), GREEN 13/13; verifier blocker fixed (RED load test, GREEN 14/14); commits 72424eb73d, dc5fef9059; Chrome mock: "Pa"→"Par"→"Para"→"Pa" leaves `["Pa","java","javascript"]` |
| T2  | S2    | delegated (same writer)                        | done   | RED "scroller back to top" (stayed 500), GREEN main-layout 33/33; commit e128fb26c8; Chrome mock: thread and Moderación open at scrollTop 0, filter change keeps scroll                                                |
| T3  | S3    | delegated (same writer)                        | done   | RED type-switch emitted dirty true (+2 old specs contradicting S3 updated), GREEN post-editor 73/73, page 71/71; commit 72424eb73d; Chrome mock: type switch closes without prompt, typed title prompts                |

Risk: T2 is high-risk item 3 (shared layout: changes navigation scroll for every screen).

## Log

- L1 (2026-11-23, user): "[Image #1] encontre este error tambien, se mandan como varias request y se guardan ahi, capaz con un debounceTime? investigalo, hay que corregirlo. que tanto costaria y que tan grande seria el cambio si hacemos 1, 2, 3 y el cambio que te digo?"
- L2 (2026-11-23, user): "si, hace todo menos el 2 desde una rama off origin/develop actualizado con ODD y TDD estricto mandando un writer con sonnet 5.5, despues corre RDD y por ultimo levanta un mock en local en chrome y probalo con claude in chrome para ver que todos esos problemas se hayan solucionado"
- L3: QA evidence (deployed site, staff session): scroll `.shell-panel` scrollTop 787 after opening a thread from a scrolled list; composer prompt reproduced only after switching type; recent searches reproduced by the user. Item "2" of the QA list (audit label) excluded by the user.
- L4: independent verifier (item 3 escalation): S2 and S3 pass; S1 blocker: `loadRecentSearches` reused `pushRecentSearch`, so stored `["java","javascript"]` loaded as `["java"]`. One correction batch: shared private `addRecentSearch` (normalize, dedupe, cap) used by load; collapse only in push. Advisories: any future path-changing tab/wizard resets scroll; reset happens at NavigationEnd before lazy content.
- L5: RDD assess high (agent escalation item 3), review START relayed consent (risk_level medium, lenses risk + reliability); Chrome QA on local mock (`npm run mock:auth` + `ng serve --proxy-config proxy.conf.community-local.cjs`) passed S1-S3.
- L6: RDD consent granted by the user; lineage review-642a7a251a6c53f5 over 1abcf9080d..dc5fef9059 (committed-only, untracked excluded), lenses risk + reliability: approved with no findings, acknowledged (authority burned).
