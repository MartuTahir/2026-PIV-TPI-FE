# community-post-editor-unification

## Objective

Issues tpi-community#229 (unify the post editors) and #207 (⋮ menu on the feed card to edit or delete my posts) in ONE PR
(explicit user choice). #209 is closed: the editor stays Markdown and gets a formatting toolbar + preview, built in-house like
`features/challenges/ui/challenge-rich-text-field` but inserting Markdown syntax. No HTML paste, no new dependency.

## Problem

- Two editors plus a third inline one: `app-post-editor` (routes `new`/`posts/new` + feed drawer) and the inline post edit in
  `thread-page` (comma-separated tags, plain textarea, no preview, edit reason).
- `post-editor` cannot load an existing post. Two duplicate creation routes. The feed card has no actions.

## Decisions (taken by the parent; user chose one PR and Markdown)

- Branch `feature/community-post-editor-unification`, STACKED on `feature/community-challenge-picker` (#204 already reshaped
  `post-editor`/`post-editor-page`). Draft PR later; it depends on the #204 PR (itself waiting for tpi-roadmap#364).
- Edit lives on a single route `posts/:postId/edit` used by the thread menu AND by the feed card (no drawer edit mode).
- Keep route `new`, delete `posts/new` (no caller in the front; the backend deep links are unverified).
- Edit mode: forum, type and challenge are read-only (the PATCH DTO has no such fields). Edit reason required when the editor is
  not the author (max 500). Body editable only by author or staff; others edit title and tags only. Existing rules in
  `thread-page` (`canEditPostBody`, `isPostReasonRequired`) move into the editor.
- Reuse `communityService.updatePost` (PATCH `{title?,tags?,contentMarkdown?,reason?}`), `deletePost`, the existing
  `canLeave`/`unsavedChangesGuard`, `community-tag-input` and the preview tabs.
- Menu = `GenericDropdown` + `GenericMenuItem` (kit has no `generic-menu`); Delete is `danger: true`, listed after Edit.
  Delete confirmation = destructive `GenericConfirmModal`. Feed updated locally with a new `removePost(id)` in
  `CommunityFeedStore` and `CommunityDiscoveryStore`.
- Markdown toolbar: pure helper `applyMarkdown(value, start, end, command)` + toolbar (`role="toolbar"`, arrows, shortcuts,
  focus kept); textarea found through `textareaId` like the editor already does.
- Size: ~1000-1250 authored lines (above the ~400 heuristic). Accepted: single PR was explicitly requested. Mention it in the PR.

## Constraints

- `AGENTS.md`: standalone/OnPush, `input()/output()`, `inject()`, `@if/@for`, signals, kit components only, tokens, i18n via `t`/`I18nPort`
  in es+en, `SKIP_ERROR_TOAST` for absorbed calls, code and comments in English. NO `Co-Authored-By`/AI attribution (CI rejects it).
  No push, no PR, never `ng build`, never `--no-verify`. Conventional commits, one per task, tests first (Vitest, strict TDD).
- Conflict: open PR #1721 splits `thread-page.component.ts` (rebase will be needed for the removal of the inline edit).

## Tasks

- [x] T1 Markdown helper `data-access/markdown-format.ts` (pure) + spec. Seam: pure function.
- [x] T2 Toolbar in the editor (`ui/markdown-toolbar` or inside `ui/post-editor`) wired to the textarea + editor spec. Seam: toolbar role, arrows, shortcuts, focus, resulting textarea value.
- [x] T3 Edit mode in `post-editor` and `post-editor-page` (preload, locked forum, reason, dirty vs loaded post, `updatePost`, 409/422/403 mapping, success navigation back to the thread). Seam: editor spec + page spec.
- [x] T4 Routes: remove `posts/new`, add `posts/:postId/edit` with the same guards; update `community.routes.spec.ts` and the access guard spec.
- [x] T5 Remove the inline post edit from `thread-page` (block, signals, methods, css, specs); the Edit menu item navigates to the edit route; untangle the answer-edit cross references. Seam: thread spec.
- [x] T6 Stores: `removePost(id)` in feed and discovery stores. Seam: store specs (items, total).
- [x] T7 Card ⋮ menu + delete flow: permission adapter for `FeedCard`, menu visible only when allowed, click does not navigate, Edit navigates to the edit route, Delete with destructive confirm and local removal, wiring in feed, discovery and community page, i18n. Seam: card spec + page spec.
- [x] T8 Verification: focused specs, `npm run check:fast`, community folder specs, i18n parity (es/en), `npm run verify` (known failures not ours: prettier on `admin.routes.spec.ts`, untracked docs plan; `dictionaries.spec` fails on develop because pt.json lacks ~502 keys).
- [ ] T9 Draft PR: NOT until the user says so.

## Route declaration

Mapping by one read-only explorer (done). Two sequential delegated writers to keep each bounded: writer 1 = T1-T4, writer 2 = T5-T7 (+T8).

## Open items

- Real check against roadmap is part of the #204 PR, not this one.
- Backend deep links to `posts/new` (notifications/emails) could not be checked from the front.
- Feed edit uses the route, so the feed loses its scroll/state on return (accepted tradeoff).
- RDD is off (global).

## Progress / evidence

- T1 (route: delegated writer 1; trigger: writer for T1-T4). RED: stub `applyMarkdown` returned its input; spec failed with
  `AssertionError: expected { value: 'say hello now', …(2) } to deeply equal { value: 'say **hello** now', …(2) }`
  (18 failed). GREEN: `Tests 18 passed (18)` for `markdown-format.spec.ts`.
- T2 (delegated writer 1). Toolbar is `ui/markdown-toolbar` (native `button genericButton` + `GenericTooltip`, letters as labels,
  `TODO(ui-kit#K6)`); roving tabindex, arrows/Home/End, Esc, Alt+F10, Ctrl/Cmd+B/I/K through `handleShortcut` bound on the
  body `generic-textarea`. RED toolbar spec (stub component): `AssertionError: expected [] to have a length of 1 but got +0` plus
  null `TypeError`s (9 failed). RED editor integration: `AssertionError: expected 'word' to be '**word**'` (3 failed).
  GREEN: toolbar spec `Tests 11 passed (11)`; editor + toolbar `Tests 49 passed (49)`. Undo history of the textarea is not
  preserved (value is replaced as a whole).
- T3 (delegated writer 1). Error mapping is the pure `data-access/post-edit-errors.ts` (`postEditErrorKey`, same semantics as
  `thread-page.resolveEditError`, reusing the existing `community.thread.*` keys; the thread page is untouched). The page loads
  with `communityService.getPostThread(postId, 0, 1)` through `rxResource`, enforces `canEditPost`, and calls `updatePost`.
  RED helper: stub returned `''`, `AssertionError: expected '' to be 'community.thread.edit.errors.validati…'` (11 failed);
  GREEN `Tests 11 passed (11)`. RED editor (stub inputs): `AssertionError: expected '' to be 'How does the loader work?'`
  (9 failed); GREEN `Tests 48 passed (48)`. RED page (stub `onUpdate`): `AssertionError: expected "vi.fn()" to be called with
arguments: [ 'post-1', +0, 1 ]` (19 failed); GREEN `Tests 56 passed (56)`.
  Decision: the reason field is shown only when required (non-author), as the old inline form; `GET /posts/:id` failures show
  the toast of the error interceptor too because `getPostThread` takes no `SKIP_ERROR_TOAST` context (service not in scope).
- T4 (delegated writer 1). `posts/new` removed; `posts/:postId/edit` added before `posts/:postId`, lazy-loading the same page,
  `canActivate: [communityAccessGuard]` (NOT `communityEditorAccessGuard`: that one also requires `canCreatePosts` and would turn
  away an editor who may edit titles/tags but not post; the page enforces `canEditPost`), `canDeactivate: [unsavedChangesGuard]`,
  title `community.thread.edit.title`. RED routes spec: `AssertionError: expected true to be false` / `expected undefined to be
defined` (2 failed, 2 passed). RED guard spec (routes file reverted): `NG04002: Cannot match any routes. URL Segment:
'courses/cohort-1/community/posts/post-1/edit'`. GREEN: routes + guard specs `Tests 10 passed (10)`.
- T5 (delegated writer 2). RED (new specs before touching the page): `AssertionError: expected "navigate" to be called with
arguments: [ [ '/courses', 'c-100', …(4) ] ]` and `AssertionError: expected <generic-input …(4)>…(1)</generic-input> to be null`
  (2 failed, 173 passed). GREEN: thread spec `Tests 168 passed (168)` after deleting the post-only inline-edit specs and the two
  post/answer cross-warning specs. The inline post form, its signals, `startEditPost`/`submitEditPost`/etc. are gone; `Edit` in
  the menu navigates to `['/courses', cohortId, 'community', 'posts', postId, 'edit']`. `restorePostFocus` stays (moderation
  cancel uses it) without the removed trigger fallback; `.inline-edit-form`, `.summary-list`, `.edit-actions-row` CSS stays
  because answer editing shares it (no post-only CSS existed). i18n: removed `community.thread.edit.{titleLabel,titleHint,
tagsLabel,tagsHint}` and `errors.{titleRequired,titleLength,tagsCount}` (es+en; `git grep` found no use outside the spec fake
  dictionary, cleaned too). Kept `contentLabel/contentRequired/contentLength/reasonLabel/reasonHint/save/saving/cancel/
summary.title/successPost`: answer edit or the editor still use them.
- T6 (delegated writer 2). RED (stub `removePost` doing nothing): feed `AssertionError: expected [ 'p1', 'p2' ] to deeply equal
[ 'p2' ]`; discovery `AssertionError: expected [ 'a', 'b' ] to deeply equal [ 'a' ]` (the unknown-id specs pass on the stub by
  design: no-op). GREEN: `Tests 30 passed (30)` for both store specs. `removePost` in the feed store filters `items` and
  decrements `total` only when the id is in the page; the discovery store filters both sections.
- T7 (delegated writer 2). RED helpers (stubs): `AssertionError: expected '' to be 'community.thread.errors.locked'` and
  `expected true to be false` (18 failed, 5 passed); GREEN `post-delete-errors` + `feed-card-permissions` specs, with
  thread-permissions and thread specs `Tests 219 passed (219)`. RED card/feed/discovery (inputs/outputs stubbed, no template):
  `AssertionError: expected [] to deeply equal [ 'edit', 'delete' ]`, `expected [ null, null ] to deeply equal [ { userId: 'u9', …(4) }, …(1) ]`
  (7 failed); GREEN `Tests 96 passed (96)`. RED community page: `AssertionError: expected null to deeply equal { userId: 'u-1', …(4) }`,
  `expected "navigate" to be called with arguments`, `expected undefined to be true` (10 failed, 97 passed); GREEN `Tests 113 passed (113)`.
  Design: `canEditPost`/`canDeletePost` widened with `Pick` (thread behaviour unchanged); `feed-card-permissions.ts` maps a
  `FeedCard` (`authorUserId`, `isLocked`) onto them; the card gets ONE input `viewer` (`ThreadViewerContext | null`) instead of
  boolean flags, because the rule depends on each card's author. The delete error mapping is `post-delete-errors.ts`
  (`postDeleteErrorKey`), now used by the thread page and the community page. No new i18n keys: the menu reuses
  `community.thread.actions.{postLabel,edit,delete}` and the modal `community.thread.deleteConfirm.{postTitle,postMessage,confirm,cancel,successPost}`.
- T8 (delegated writer 2). `npm run check:fast` OK. Community folder + dictionaries spec: `Test Files 1 failed | 79 passed (80)`,
  `Tests 1 failed | 1535 passed (1536)`; the only failure is `dictionaries.spec` (pt.json lacks 519 keys of es; es and en have
  identical keys; the 7 keys removed in T5 remain in pt.json, ignored). `npm run verify`: eslint 0 errors (231 warnings, none
  new), stylelint OK, prettier fails only on `admin.routes.spec.ts` and the untracked docs plan (known, not ours);
  `npm run check:commits` OK (16 commits).
