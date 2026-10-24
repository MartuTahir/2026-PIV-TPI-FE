# community-redesign — frontend (2026-PIV-TPI-FE, community)

## Objective

Make the community feel like a lively social space for the cohort: a Reddit-like three-column page (forums on the
left, feed in the centre, «Acerca de» and «Crear publicación» on the right) and a thread that reads as a
conversation, keeping the platform's arcade look and using only `@2026-p4-fe/ui` and the repo conventions.

## Problem and why

A teacher found the community «muy cuadrado» and asked for something more fun and social. The team chose the
Reddit-like composition of `community-reddit-mockup./reddit.html` (Desktop) as the layout reference. The mockup is
static markup with non-kit controls: it is a reference for arrangement only, never copied.

## Scope (authorized, user 2026-10-24)

- Page: three columns; breadcrumb from the shell replaces «Volver a la cohorte».
- Left: list of the forums of THIS course community (no cross-course communities, no `c/` prefix) and the existing
  forum actions for teachers. Replaces the forum select delivered in `fix/community-mock-alignment`.
- Centre: composer box «¿Qué querés compartir?» that opens the existing question drawer; sort tabs; search; feed
  cards with a vertical vote column, author with avatar, title, badges, tags, optional excerpt and an actions row
  (answers, «Destacar» for teachers, share link).
- Right: «Acerca de» card and an always-visible «Crear publicación» button (same drawer).
- Thread: post with vertical votes; answers as conversation with their comments nested below.
- Empty states, mobile layout and accessibility pass for everything above.
- Out of scope: «Comunidad» entry in the course tabs (#133, to agree with the Cursos team), saved posts, community
  rules, «Debate» post type, post-type filter, backend.

## Decisions

- User (2026-10-24): forum list instead of select; no `c/`; star = «Destacar» (FEATURE), not «Guardar»; no saved
  posts; no rules; «Crear publicación» stays in the right column besides the composer; one single PR with one commit
  per task; strict TDD.
- Earlier user decisions that stay: thread actions bar style and meta row above the title, status badge `md` on the
  card (overrides the standards' `sm`), whole card opens the thread, no underlined titles, author photo.
- Calls made by the agent (the user may override):
  - «Destacar» on the card opens the existing `post-moderation-panel` in a modal, because the backend requires a
    reason for FEATURE (`post-moderation-panel` marks it required). No one-click star.
  - Sort tabs move to `GenericNavTabs` because they write `?tab=` to the URL (standards: URL changes → NavTabs).
  - Forum list uses `GenericListItem` in `role="list"` with our own selected style and `aria-current`; the kit has
    no active state → UI-kit issue and a `ui-kit#N` tag on the workaround.
  - Feed cards are `GenericCard` compositions (standards: no hand-made cards); the vote column is ours.
  - Three columns use container queries like `attempt-launch-page` (no 3-column page exists in the repo); the page
    keeps the single `width <= 40rem` page breakpoint for the stacked layout.
  - Thread route gets a `title`/page crumb so the breadcrumb ends in the post; its back link goes (standards: back
    link or breadcrumb, never both).
  - Backend fields not yet available (#139 `my_vote`, #140 `excerpt`, #141 counts) are read when present: `myVote`
    defaults to `0`, the excerpt and the counts are hidden when absent.

## Constraints

- Branch `feature/community-redesign` from `origin/fix/community-mock-alignment` (2b538e5ca) + `origin/develop`
  merged (739e71ff7). Single PR to `develop` later (user's decision); push and PR are the user's call.
- `AGENTS.md`, `docs/design/SKILL.md`, `docs/skills/ui-standardization/SKILL.md` (+ `references/standards.md`),
  `docs/skills/accessibility/SKILL.md`. No `Co-Authored-By`. Never `--no-verify` except with the user's explicit
  request (`Harness-Bypass` trailer).
- Tests on this machine: `NG_BUILD_PARALLEL_TS=0 NODE_OPTIONS=--max-old-space-size=6144 npx ng test --no-watch
--include=…`. `check:fast` before each commit. No `ng serve`/`ng build` while tests run.
- Delivery strategy: `single-pr` (user). Forecast ~2,000 authored changed lines.

## Tasks

- [x] T1 — Three-column page shell, breadcrumb instead of the back link, right column with «Acerca de» and «Crear
      publicación» (route: delegated writer, run A; trigger: 3+ non-trivial files)
- [x] T2 — Left forum list with selection and forum actions, replacing the select (route: delegated writer, run A)
- [x] T3 — Centre toolbar: composer box, sort tabs as `GenericNavTabs`, search (route: delegated writer, run A)
- [x] T4 — `vote-buttons` vertical orientation, no native `title` (route: delegated writer, run B)
- [x] T5 — Feed voting: `myVote` in the feed model and an optimistic vote in the feed store, shared with the thread
      (route: delegated writer, run B)
- [x] T6 — Feed card redesign: vote column, meta, badges, tags, excerpt, actions row with «Destacar» and share
      (route: delegated writer, run B)
- [x] T7 — Thread as conversation: post vertical votes, answers and nested comments, composer, route title instead
      of the back link (route: delegated writer, run C)
- [x] T8 — Empty states, mobile layout and accessibility pass (route: delegated writer, run C)
- [x] T9 — Left «Explorar» views (Todas, Destacadas, Sin respuesta, Resoluciones) replacing the sort tabs, and a
      Recientes/Populares sort in the centre for «Todas» (route: delegated writer, run D)
- [x] T10 — Hero above the feed: «Comunidad» label, forum title and description, forum actions for teachers
      (route: delegated writer, run D)
- [x] T11 — Right column blocks: popular tags (filter), «Ayudá a un compañero» (3 unanswered), Destacadas (3 featured)
      (route: delegated writer, run D)
- [x] T12 — Left «Gestión» links for teachers: Moderación and Moderadores (route: delegated writer, run D)

## Acceptance criteria

- T1: at ≥ 64rem the page shows three columns; at 40–64rem the right column moves below or the left collapses
  (documented); at ≤ 40rem one column. No «Volver a la cohorte»; the shell breadcrumb reads Inicio > Cursos >
  Comunidad. «Crear publicación» opens the question drawer and is hidden when the user cannot create posts.
- T2: every forum is listed with its title only; the selected one is visually marked and has `aria-current`;
  selecting navigates with `?foro=`; archived forums are marked; teachers keep create/edit/archive/restore.
- T3: the composer box opens the drawer (hidden without `canCreatePosts`); sort tabs change `?tab=` and keep the
  current feed behaviour; search keeps its debounce and URL sync.
- T4: `app-vote-buttons` accepts a vertical orientation; votes, toggles and disabled/own-content states unchanged;
  no native `title`.
- T5: voting from the feed updates the score and the pressed state optimistically and rolls back on error; uses the
  same rules as the thread (no self-vote, locked/read-only disabled).
- T6: the card shows vote column, avatar + author + time, title (not underlined), status badge, «Destacada» gold
  badge when featured, tags, excerpt when present, answers count, «Destacar» for teachers (modal with reason) and
  share (copies the thread link, announces it); the whole card still opens the thread without breaking the inner
  controls.
- T7: the thread post has a vertical vote column; answers read as conversation (avatar, author, role badge when
  teacher if available, time, body, votes, actions) with comments nested below; accept, moderation, agent notes,
  attachments and editing keep working; breadcrumb ends in the post title; no back link.
- T8: every list has its empty state per the standards; the layout has no horizontal scroll at 320–1600px; keyboard
  and screen-reader pass on the new controls.

- Round 2 (user, 2026-10-24, after the first browser review): views go to the left column as a list, not tabs; a
  hero with «Comunidad» and the forum name and description; fuller side columns using existing endpoints only
  (tags, unanswered, featured, moderation links). No members/ranking block (no endpoint).
- T9: «Explorar» lists Todas/Destacadas/Sin respuesta/Resoluciones with the current one marked (`aria-current`);
  «Todas» maps to `tab=recent` or `tab=popular` through a `GenericSegmented` Recientes/Populares shown only for
  «Todas»; the other views keep their backend order; URL and back navigation keep working.
- T10: the hero shows «Comunidad», the selected forum title and its description (when present); teachers get the
  forum's edit/archive/restore actions there; the old forum heading above the feed is gone.
- T11: popular tags come from `GET /cohorts/{id}/tags` and filter the feed on click; «Ayudá a un compañero» and
  «Destacadas» show up to 3 community-wide posts each (feed `tab=unanswered|featured&size=3`, no `forum_id`) linking
  to the thread, each block hidden when empty and resilient to errors (block hides, page keeps working).
- T12: teachers with the matching permissions see links to Moderación and Moderadores; students do not.

## Checks

Focused specs RED → GREEN per task; community folder + `dictionaries.spec.ts` at the end of each run;
`npm run check:fast`; ESLint, Stylelint, Prettier, `check:tokens`, `check:ui-kit`, overlay focus check on the branch
diff. `npm run verify` by a teammate before merge (this machine lacks RAM).

## Progress

- 2026-10-24: branch created from `fix/community-mock-alignment`, `develop` merged (739e71ff7), code and kit mapped,
  document written.

- 2026-10-24 T1 (run A): page root is `section.page` (grid, `--page-gap`, no padding) with
  `container-type: inline-size`. Breakpoints (container width): below 48rem one column (forums, feed, aside);
  48–64rem two columns `minmax(0,1fr) 17rem`, forums above the feed, aside sticky on the right; from 64rem three
  columns `11rem minmax(0,1fr) 17rem`. The page media breakpoint is not needed (container queries cover it). Back
  link and `community.backToCohort` removed. Aside: `GenericSectionCard` «Acerca de la comunidad» (name only, no
  invented counts) + block primary «Crear publicación» (`canCreatePosts`), replacing the header button. The page
  had no moderation/moderators entry points to keep. RED: 9 failing (layout order, back link, aside card and CTA,
  drawer tests opened from the aside); GREEN: page specs 55/55. CSS layout is a TDD exception (jsdom has no
  layout).
- 2026-10-24 T2 (run A): `community-forum-selector` (same selector) is now a `<nav>` named by its «Foros» `h2`,
  with a `role="list"` of clickable `GenericListItem` (title only; archived forums carry «Archivado» as the meta
  line). The selected row gets our `is-selected` style (inset bar + tinted row) and its own button gets
  `aria-current="page"` through an `afterRenderEffect`, tagged `ui-kit#221`. Forum actions are projected next to
  the heading (`[actions]`). Removed the unused `community.forumSelector.*`, `community.forums.selector.*` and
  `community.forums.sectionLabel`; two forum-form texts now say «lista de foros» instead of «selector». Commit T1:
  2f0ecd659. RED: 7 failing (6 selector + 1 page); GREEN: selector + page specs 63/63.
- 2026-10-24 T3 (run A): composer `GenericCard` at the top of the feed column with the person's avatar (from
  `AuthService.currentUser`, decorative; `user` icon while unknown) and a block secondary «¿Qué querés compartir?»
  that opens the question drawer (`canCreatePosts`, so hidden without permission and in read only). Sort tabs are
  `GenericNavTabs` with a `genericNavTabLink` template: `routerLink` + the same query params as
  `CommunityFeedStore.setTab` (`toFeedQueryParams`, first page, default tab omitted), `aria-current="page"` on the
  active link; the feed's `tabChange` output is gone (the link navigates; `setTab` stays for the store API). The
  page projects the search into the feed (`feedSearch`) right above the tabs, keeping its debounce/URL sync.
  Commit T2: a3824c780. RED: 6 failing (3 feed tabs, composer drawer/avatar, search above the nav tabs); GREEN:
  feed + page specs 92/92; community folder + `dictionaries.spec.ts`: 55 files, 1032 tests passed. Commit T3:
  0b62f4ebf.
- 2026-10-24 T4 (run B): `app-vote-buttons` gains `orientation` (`'horizontal'` default, `'vertical'` adds
  `is-vertical` to the pill, a flex column ▲ score ▼). The native `title` is gone: the pill sits in a
  `GenericTooltip` enabled only for own content (hover), plus a `tpi-sr-only` explanation inside the pill
  (disabled buttons take no focus, so a focus tooltip would never show). RED: 2 failing (own-content explanation
  without `title`, vertical order); GREEN: vote-buttons + thread-page specs 144/144 (the thread spec now reads the
  hidden explanation instead of `title`).
- 2026-10-24 T5 (run B): `FeedPost` reads the optional `myVote` (#139) and `excerpt` (#140) (the case converter
  maps `my_vote`); `toFeedCard` defaults them to `0` and `null` (a blank excerpt is `null`) and adds
  `authorUserId`, `postType` and `isLocked` for the card actions. `data-access/post-votes.ts` holds the pure
  `applyVote` (toggle off, switch ±2) and `voteErrorKey` (the thread's mapping, unchanged); thread-page
  `onVotePost`/`onVoteAnswer` use both. `CommunityFeedStore.vote(postId, value)` patches the post in the
  `httpResource` value (`feed.update`), calls `votePost`, keeps the backend score/vote, rolls back and toasts the
  `community.votes.errors.*` text on error; it exposes `canVote` (permission and not read only),
  `currentUserId` and `votingIds`, and ignores own, locked and in-flight posts. Commit T4: 6e120e1b1. RED:
  compile failures (no `vote`/`votingIds`, no `myVote`/`excerpt`/`isLocked`, no `post-votes`); GREEN: post-votes
  - feed-view + store specs 66/66; community data-access + thread + feed + card + page specs: 26 files, 612
    tests passed.
- 2026-10-24 T6 (run B): `community-post-card` is an `<article>` (positioned, stretched title link) holding a
  `GenericCard padding="none"`: a left vote rail (`app-vote-buttons orientation="vertical"`, disabled without
  `canVote`, on locked posts and while voting, `ownContent` when `authorUserId === currentUserId`) and the
  content (meta row avatar · author · time above the title, status badge `md`, «Destacada» as a `gold`
  `GenericBadge` instead of the star icon, tags, the excerpt clamped to two lines only when present, actions row
  with the answers count as plain text, «Destacar»/«Quitar destacado» (`canFeature` and `QUESTION`) and
  «Compartir»). Share copies `Location.prepareExternalUrl` of the thread URL against the origin and toasts
  success/failure through `core/services/toast.service.ts` (no `AnnouncerService` exists yet; toasts are the
  kit live region). The cohort color is a 4px top strip over the kit card. The local `.visually-hidden` became
  `tpi-sr-only`; the unused `community.feed.card.votes/answers` keys gave way to `answersCount(One)`, `feature`,
  `unfeature`, `share`, `shareCopied`, `shareFailed`. Deviation from the brief: the card only emits
  `featureRequested`; the page hosts one `GenericModal` (with `OverlayFocusDirective`, already imported) around
  the existing moderation panel, calls `moderate('POST', id, {action: 'FEATURE', reason, reportId: null})`,
  toasts `community.postModeration.toast.FEATURE|UNFEATURE` and reloads the feed; errors stay in the panel
  (one modal per page instead of one per card, and the card stays presentational). The page's error mapping is a
  `ponytail:` subset of the thread's private `resolveModerationErrorKey` (moving both to
  `data-access/post-moderation.ts` was outside the allowed surface). Feed forwards `canVote`, `currentUserId`,
  `votingIds`, `canFeature` and re-emits `vote` with the post id and `featureRequested` with the card. Commit T5:
  4b3dd5612. RED: compile failures (no card/feed `vote`, `featureRequested`, `canVote`, `canFeature`,
  `currentUserId`, `voting`); GREEN: card + feed + page specs 4 files, 133 tests; community folder +
  `dictionaries.spec.ts`: 56 files, 1069 tests passed. Stretched-link and layout CSS stay a TDD exception (jsdom
  has no layout). Commit T6: 576f58398.
- 2026-10-24 R0 (run C, refactor before T7): the thread's private `resolveModerationErrorKey` moved to
  `data-access/post-moderation.ts` as `moderationErrorKey(error, base)`; thread-page and community-page use it and
  the page's `ponytail:` subset is gone. Only visible change: a 400/422 on «Destacar» from the feed now shows
  `community.postModeration.errors.invalid` (as the thread already did) instead of `generic`. RED: compile failure
  (`moderationErrorKey` not exported); GREEN: post-moderation + thread + page specs 3 files, 201 tests. Commit
  R0: 9fe62cbd6.
- 2026-10-24 T7 (run C): the thread's back link is gone and `community.thread.back` with it; the page binds its
  crumbs with `BreadcrumbService.bindPageCrumbs` (the title is loaded data, so no route title): «Comunidad»
  (`/courses/:cohortId/community`) and then the post title, so the trail reads Cursos > Comunidad > title. Call on
  the post vote (agent, user may override): the vote stays in the approved actions bar only, no second vertical
  column, because the user fixed that bar's look and place and a vote control in two places would be the same
  action twice. Answers keep avatar · author · time and the badges above the body; report and ⋮ moved from the
  answer header into the actions row (comment on the left; accept, report, ⋮ on the right). No «Docente» badge:
  `PostAuthor` carries no role, so nothing to read. The accepted answer lost its hand-made success border and
  shadow (the success badge marks it); the teacher-validated badge is now `gold` (it was `primary`; the brief asked
  for gold). `app-comment-thread` wraps the list and its composer in one `.comment-nest` (indent + a neutral
  `--border-subtle` left rule, only when there is something to show) and comments lost their tinted surface
  (compact: author, time, text). The answer composer moved above the answers under the heading «Sumate a la
  conversación» / «Join the conversation» (`community.thread.joinConversation`); its field label, validation and
  actions are unchanged. RED: 5 failing (back link + crumbs, answer comments nest, composer heading and order,
  report/⋮ in the actions row, comment-thread nest); the «author and time before the body» spec was green from the
  start (the structure already existed). GREEN: thread + comment-thread specs 173/173. Layout CSS is a TDD
  exception. Commit T7: 02068ab2b.
- 2026-10-24 T8 (run C): gaps fixed against the standards. Page load error: `app-error-state` (ghost sm retry)
  instead of a `GenericEmptyState` in a card with a primary md button. No forums: teachers get a primary sm
  «Nuevo foro» (`community.forums.actions.create`) in the empty state that opens the forum drawer; students keep
  the short text, no action. Feed: the empty-state actions are `primary sm` and «Limpiar filtros» is `ghost sm`
  (the error and pageUnavailable branches already followed the standards). Thread: no answers is a
  `GenericEmptyState` (`community.thread.emptyAnswers.title|description`, replacing `noAnswers` and its hand-made
  card). Composer and «Crear publicación» use `canCompose` (permission and at least one active forum): with no
  active forum the embedded editor shows `questionEditor.forbidden` («no tenés permiso»), which is not the reason,
  so both stay hidden. Mobile call (agent): below 48rem of container the forum list folds into a
  `GenericDisclosure` «Foros» with the count, closed, above the feed; reordering with CSS was rejected because the
  DOM order (left → centre → right) is the focus order on desktop. The page watches its own width with a
  `ResizeObserver` (same 48rem as the container query; no observer, e.g. jsdom, keeps the wide layout) and
  renders the selector once through an `ng-template`. 320px: no fixed widths found in the community CSS (texts
  ellipsize with `min-width: 0`); the thread actions bar's left group now wraps. Landmarks: forums `nav` (named by
  its h2), feed `section` named by the forum h2 (the shell owns `<main>`), `aside` named «Acerca de la comunidad»;
  one level-1 heading (`GenericTitle`) and an h2 per column. RED: 6 failing (feed action sizes, disclosure on a
  narrow container, aside name, app-error-state, teacher «Nuevo foro», composer without active forums, thread
  empty answers) — the student-text and headings specs were green from the start. GREEN: page + feed + thread
  specs 239/239; community folder + `dictionaries.spec.ts`: 56 files, 1086 tests passed.

- Commits: R0 9fe62cbd6, T7 02068ab2b, T8 242881f44. Community suite + dictionaries: 56 files, 1086 tests passed.

- 2026-10-24 T9 (run D): new `ui/community-views-nav` («Explorar» `nav` named by its h2, a `role="list"` of
  clickable `GenericListItem`: Todas, Destacadas, Sin respuesta, Resoluciones) above the forum list. The
  current view gets the selector's `is-selected` style and `aria-current="page"` through the same
  `afterRenderEffect` (`ui-kit#221`). `data-access/feed-view.ts` maps both ways: `viewOfTab` (recent and
  popular → `all`) and `tabOfView` (`all` → `recent`). Picking another view emits its tab and the page calls
  `CommunityFeedStore.setTab` (merge: `?foro=` stays, `page` resets); picking the current view emits nothing,
  so «Todas» keeps the chosen sort. The feed lost its `GenericNavTabs` (and `RouterLink`); in «Todas» it
  shows a `GenericSegmented size="sm"` «Ordenar» Recientes/Populares in the toolbar and emits `sortChange`
  (page → `setTab`); the other views have no sort control. Keys: `community.explore.title`,
  `community.feed.tabs.all`, `community.feed.tabs.sort` (replaces the unused `navLabel`). Mobile call
  (agent): below 48rem the views fold into their own closed `GenericDisclosure` «Explorar» above «Foros (N)»
  — two short rows keep the feed high, and a view is not a forum, so they do not share the «Foros» title.
  Open: at 48–64rem the left blocks still stack above the feed (T1 layout); with «Explorar» they push it
  further down. RED: compile failures (no `community-views-nav`, no `sortChange`, no `viewOfTab`/
  `tabOfView`); GREEN: feed-view + feed + views-nav + page (+ integration) specs 5 files, 161 tests.

- 2026-10-24 T10 (run D): the centre column opens with a hero (`.forum-hero` wrapping a `GenericCard padding="md"`,
  not a `GenericSectionCard`, because its heading is the forum title itself, not a section name): a small
  «Comunidad» label (`community.hero.label`, muted, uppercase), the selected forum title as the only
  `h2#selected-forum-title` (the page h1 stays the community name; the feed `section` is still labelled by
  it), the archived badge, and the description only when present. The cohort color paints the same 4px top
  strip as the feed cards (`visionColor`, `--cohort-color`); no new colors. `community-forum-actions` gains
  `part` (`all` default, `create`, `forum`): the forum list heading keeps only «Nuevo foro», the hero gets
  only the ⋮ menu (edit/archive/restore; disabled with its hint in read only). The old `forum-header` above
  the feed and its CSS are gone. Commit T9: 696cc1248. RED: 9 failing (3 forum-actions `part`, 6 page
  hero); GREEN: forum-actions + page (+ integration) specs 3 files, 104 tests.

- 2026-10-24 T11 (run D): `CommunityService.popularTags(cohortId)` (`GET /cohorts/{id}/tags` without `q`: the
  most used, at most 20) and `postsPreview({cohortId, tab, size})` (`GET /cohorts/{id}/posts?tab&size`, no
  `forum_id`), both `HttpGenericService.resource` with `SKIP_ERROR_TOAST` (the block hides, no toast). The
  posts preview types the feed `FeedPage` (it carries `forumId`; `community.models` has an older
  `FeedPage` without it). New `data-access/community-side.store.ts`, provided by the page and keyed by
  `CommunityStore.currentCohortId`: `tags` (10 names), `unanswered` and `featured` (3 each) as
  `SidePost {id, title, meta}` where `meta` is «forum · hace X» (forum left out when unknown). A failed or
  idle resource reads as empty. Not reloaded after publish/vote/feature (documented in the store; not
  required). New `ui/community-side-blocks`: three `GenericSectionCard`s (h2) under «Acerca de», each left
  out when empty — tags as `role="list"` of `quiet sm` buttons wrapping the card's `tagTone` badge (same
  accessible name as a card tag) that the page sends to `CommunityFeedStore.setTag`; posts as
  `role="list"` of `GenericListItem [link]` to `/courses/:cohortId/community/posts/:id` (title = link
  name, meta = second line). No skeletons (blocks appear when ready; the feed never waits). Keys:
  `community.side.tags|unanswered|featured.title`. Commit T10: 9295ab5bb. RED: compile failures (no
  `popularTags`/`postsPreview`, no side store, no side blocks); GREEN: service + side store + side blocks
  - page (+ integration) specs 5 files, 122 tests (three older page specs now scope their selectors to
    the «Acerca de» body and the hero, since the aside holds more buttons and badges).

- 2026-10-24 T12 (run D): the routes `moderation` and `moderators` have no permission guard (only
  `communityAccessGuard`); their pages check `canManageReports` and `canAssignModerators`, so the links
  mirror those flags. Below the forum list, a `nav.management-nav` named by its «Gestión» h2
  (`community.management.title|moderation|moderators`) holds a `role="list"` of `GenericListItem [link]`
  to `/courses/:cohortId/community/moderation|moderators` (absolute, like `moderation-link`), each only
  with its flag, the block absent with neither (students). It lives in the forum list template, so below
  48rem it folds into «Foros (N)» with the forums. Commit T11: 033262175. RED: 3 failing (heading and
  position, both links, one link per flag; the student case was green from the start); GREEN: page
  (+ integration) specs 2 files, 88 tests.

- Commits run D: T9 696cc1248, T10 9295ab5bb, T11 033262175, T12 0dfe8b9e9. Community suite +
  `dictionaries.spec.ts`: 59 files, 1138 tests passed. Branch diff vs `origin/develop`: ESLint, Stylelint,
  Prettier, `check:tokens`, `check:ui-kit` and the overlay focus check pass (tokens and UI kit report counts
  below their baselines; lowering them is left to the PR).

## Next step

Browser review of run D (Explorar, sort, hero, side blocks, Gestión) by the user; then push and the single PR
to `develop` (user's call). Open: at 48–64rem the left blocks stack above the feed.
