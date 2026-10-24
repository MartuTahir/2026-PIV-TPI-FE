# community-mock-alignment — frontend (2026-PIV-TPI-FE, community)

## Objective

Align the community screens with the design review of 2026-10-23 (the user's marks on the running app and
on `mock-comunidad.html`): forum select instead of forum tabs, wider pages, and the thread meta row above
the title.

## Problem and why

The user reviewed the feed, thread and editor against the mock and marked what is wrong. Some marks match
`INFORME-FRONTEND-HALLAZGOS-2026-10-23.md` (F-01), others are new. Two marks correct the mock instead of
the front (see "Decisions").

## Scope (authorized)

- Feed: forums as a labelled select («Foro»), in one toolbar with the search, above the status tabs, as in
  the mock. Same options as today (official forums), no «Todos los foros».
- Feed, thread and editor: remove the narrow page caps (`max-width: 72rem` / `48rem`) so the pages use the
  layout width, as in the mock.
- Thread: the meta row (avatar, author, time) and the status badges go above the title.
- Out of scope: «Todos los foros» (F-01 plan in the report), forum badge on cards, other report findings,
  UI kit, backend.

## Decisions

- The thread actions bar (votes, comments, answers, views in the footer) stays as it is: the front is right
  and the mock is wrong (user, 2026-10-23).
- In the thread, the meta row goes above the title, not below it as the mock shows (user, 2026-10-23).
- Feed card (#5, resolved 2026-10-23): it is the status badge, not the tags, that goes on the right and a bit
  bigger (`size="md"`, the only larger kit size). Tags keep their place.
- Round 2 (user, 2026-10-23): author avatar in the feed card; the whole card opens the thread (F-20); «Hacer una
  pregunta» opens in a right `generic-drawer` like «Nuevo foro». The `/new` route stays for deep links (F-10
  publishes resolutions from the challenge screen through it).

## Constraints

- Branch `fix/community-mock-alignment` from `origin/develop` `5c3df3791` (last fetch; no network when
  branching, rebase before pushing). Push and PR are the user's decision.
- Strict TDD: RED observed before each GREEN. CSS-only width change has no meaningful unit RED (jsdom does
  not lay out); it is checked structurally and visually.
- `AGENTS.md`, `docs/design/SKILL.md`, `docs/skills/ui-standardization/SKILL.md`,
  `docs/skills/accessibility/SKILL.md`. No `Co-Authored-By`.
- Delivery strategy: `ask-on-risk`. Forecast: ~250 authored changed lines, single PR.

## Tasks

- [x] T1 — Forum select in the feed toolbar (route: delegated writer; trigger: 3+ non-trivial files)
- [x] T2 — Thread meta row above the title (route: delegated writer, same run)
- [x] T3 — Wider feed, thread and editor pages (route: delegated writer for feed/thread; editor inline, mechanical CSS)
- [x] T4 — Feed card: status badge on the right, size md (route: delegated writer)
- [x] T5 — Feed card: author avatar (route: delegated writer)
- [x] T6 — Feed card: whole card opens the thread, F-20 (route: delegated writer)
- [x] T7 — Question editor in a right drawer from the feed (route: delegated writer; trigger: 3+ non-trivial files)
- [x] T8 — Feed card titles are not underlined (user, 2026-10-23; route: inline, one CSS rule)
- [x] T9 — Feed card shows the author photo (route: inline, mechanical; `avatarUrl` already sent by the backend)

## Acceptance criteria

- T1: the feed shows a select labelled «Foro» with every official forum, placed with the search in one row
  above the status tabs; changing it navigates with `?foro=` like the tabs did; forum actions stay usable;
  keyboard and screen reader can change forum.
- T2: in the thread header the author/time row and the status badges render before the `h1`.
- T3: the three page containers no longer cap their width below the layout width.
- T4: the status badge renders in a right column of the card with `size="md"`.
- T5: the card byline shows the author avatar left of the name.
- T6: a click anywhere on the card opens the thread; tags stay separately clickable; one link per card.
- T7: «Hacer una pregunta» opens the editor in a right drawer on the feed; publishing closes it and shows the new
  post; closing with unsaved changes asks for confirmation; `/new` still works.

## Checks

`npx ng test --no-watch` (focused specs, then full suite), `npm run check:fast`, `npm run lint:all` at closure.

## Progress

- 2026-10-23: branch created, document written.
- T1 done. The forum tabs are a `GenericSelect` labelled `community.forumSelector.label` («Foro» / «Forum»;
  it replaces the unused `community.forumSelector.ariaLabel`), options = every forum as before (archived ones
  marked with text), value = selected id, `(valueChange)` emits the same `forumSelected`, so `?foro=` keeps
  working. Layout choice: the search moved from `community-feed` to the page's `.forums-section` row
  (select · forum actions · search, `align-items: flex-end`, select `flex: 0 1 16rem`) instead of projecting
  the select into the feed, because the forum actions must stay visible when there are no forums (the feed is
  not rendered then). The row sits above the forum heading and the status tabs; the active tag and the view
  toggle stay in the feed toolbar where they were. The page `content-area` no longer claims `role="tabpanel"`
  (there are no forum tabs to label it).
  RED: `community-forum-selector.component.spec.ts` 5 failing (e.g. "renders a select labelled with the forum
  key…": `expected undefined to be 'Foro'`) and `community-page.component.spec.ts` "puts the forum select and
  the search in one row above the status tabs": `expected null to be truthy`. GREEN: selector, community-page
  (unit + integration), community-feed and `dictionaries.spec.ts`: 5 files, 84 tests passed. `check:fast` OK.
- T2 done. In `thread-page.component.html` the header renders one `.thread-meta-row` (author with avatar ·
  time, then the `.badges-row` with the status and featured badges) and then the `h1`. Author and time stay
  hidden while editing, as before; the badges stay visible, as before. The views/answers/votes footer is
  untouched. No CSS change was needed: the existing flex row and `gap` tokens already space it.
  RED: `thread-page.component.spec.ts` "puts the author, the time and the status badge in one row above the
  title": `expected null to be truthy` (no badge in the meta row). GREEN: 134/134 passed. `check:fast` OK.
- T3 partial. Removed `max-width: 72rem; margin: 0 auto` from `.community-page-container` and
  `.thread-page-container`; the thread's `max-width: 100%` (line ~104) stays. TDD exception: jsdom does not lay
  out, so there is no meaningful unit RED; checked with `check:fast` (stylelint, prettier, tokens OK) and a grep
  showing no `72rem` left in those two files. Editor not changed: its real cap is
  `src/app/features/community/ui/post-editor/post-editor.component.css` (`.editor-card { max-width: 48rem;
margin: auto }`), outside the authorized surface; removing only the page's `.editor-top-nav` 48rem cap would
  leave the back link at the far left and the form centered at 48rem, so both files must change together.

- T3 editor done inline: removed the 48rem cap from `ui/post-editor/post-editor.component.css` (`.editor-card`,
  margin now `var(--space-4, 1rem) 0`) and from the page's `.editor-top-nav`, so the back link and the form
  share the layout width. Same TDD exception (no layout in jsdom); checked with `check:fast`.

- T4 done. In `community-post-card` the title and the status marks share a `.head` flex row: `h3.title` first
  (`flex: 1 1 12rem`), then `.detail` (status badge, now `size="md"`, plus the featured star and the hidden
  mark) on the right. It wraps below the title when the card is too narrow, with no breakpoint needed. The
  `ui-standardization` status-badge size (`sm`) is overridden by the user's decision (#5). RED: "puts the status
  badge, a size bigger, in a column on the right of the title": `expected undefined to be true`. GREEN: card
  spec 23/23. Commit: `87f06db67`.

- T5 done. The card byline passes `[showAvatar]="true"` to `app-community-author`, so a decorative
  (`aria-hidden`) `generic-avatar` with initials sits left of the name. Unknown authors get the avatar of the
  fallback name, as the thread page already does; the card spec's fallback case now expects it. No photo yet:
  `FeedPost.author.avatarUrl` exists but `FeedCard` (`data-access/feed-view.ts`, outside this task's surface)
  does not carry it; passing it is a one-line follow-up there plus `[avatarUrl]` in the card. Specs that read
  the author text now read `.author-name`, since the initials are part of the host text. RED: "shows the author
  avatar, decorative, left of the author name": `expected undefined to be 'true'` (plus the 3 fallback cases:
  `expected null not to be null`). GREEN: card spec 24/24. Commit: `89b23607b`.

- T6 done. Stretched link in `community-post-card.component.css`: `.title-link::after` covers the card
  (`position: absolute; inset: 0`, the article was already `position: relative`), the tag items and the author
  tooltip get `position: relative; z-index: 1` so they stay clickable/hoverable, the link focus ring is drawn on
  the `::after` (`:focus-visible`), replacing the old `.post-card:focus-within` outline, and hovering the card
  thickens the title underline. One link per card, no nested controls. TDD exception: jsdom does not lay out or
  hit-test, so there is no meaningful RED for the click area; the new structural spec "opens the thread from one
  link only, with the tag filters outside it" passed before and after (guard, not RED). GREEN: card spec 25/25,
  `check:fast` OK. Commit: `004f3c37e`.

- T7 done. «Hacer una pregunta» (header, now a `<button>`, and the empty-feed button) opens a second
  `generic-drawer` (`side="right"`, `size="lg"`, 720px: fits the Write/Preview tabs) on the community page that
  renders the existing `app-post-editor-page` with `[embedded]="true"` only while open, so all its submit,
  attachments, tags and success handling is reused, not duplicated. Embedded mode: no back link, the
  `app-post-editor` heading is hidden (new `showHeader` input, so the page keeps one `h1`; the drawer has the
  `h2`), Cancel emits `closeRequested` instead of navigating, and a publish emits `published` (the page still
  toasts and opens the new question, or the forum for a resolution); the drawer closes and the feed reloads.
  Close (X, Escape, backdrop, Cancel) goes through the editor page's `canLeave()`, the same check its route guard
  uses: without changes it closes, with changes its `GenericConfirmModal` (destructive) asks. The kit drawer
  closes itself before emitting `closed`, so the page re-opens it at once through the drawer's `open` model
  while the person decides (kit gap: no cancellable close). `dismissable` is false while publishing or while the
  confirmation is up. The forum preselection comes from `?foro=` / the store, as on `/new`. The `new` and
  `posts/new` routes are unchanged. Focus in/trap/return come from the kit dialog focus and
  `OverlayFocusDirective` (already imported by the page; coverage script OK). New keys
  `community.questionDrawer.{title,subtitle,close}` in `es.json` and `en.json`.
  RED: 7 failing, e.g. "opens the editor in a drawer, on the current forum, without leaving the feed":
  `expected null not to be null`; "asks the host to close on cancel instead of navigating": `expected "vi.fn()"
to be called 1 times, but got 0 times`; "has no back link…": `expected <app-back-link …> to be null` (a
  compile-level RED came first, before the bare inputs/outputs existed). GREEN: community-page,
  post-editor-page and post-editor specs 103/103, then community suite + `dictionaries.spec.ts` 55 files,
  1018 tests. `check:fast` OK. Commit: `b60ae9066`.

- T8 done inline: `.title-link` uses `text-decoration: none` (the hover colour change stays as the link cue,
  and the whole card is the link since T6). CSS-only TDD exception; `check:fast` OK.

- T9 done inline: `FeedCard.avatarUrl` carries `post.author.avatarUrl` (`feed-view.ts`) and the card passes it to
  `app-community-author`; without a photo the avatar keeps the initials. RED: compile error (no `avatarUrl` on
  `FeedCard`), then `community-post-card.component.spec.ts` "shows the author photo when there is one…":
  `expected undefined to be 'https://cdn.test/u1.png'`. GREEN: community suite 54 files, 1018 tests passed.
- The drawer re-open workaround is tagged `TODO(ui-kit#218)` (UI kit issue opened 2026-10-24).

## Next step

Merge `origin/develop`, push the branch; a teammate runs `npm run verify:push` (this machine has not enough RAM
for `verify`). PR is the user's decision.
