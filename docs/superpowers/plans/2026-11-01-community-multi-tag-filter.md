# Community Multi-Tag Feed Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a person filter the community feed by up to 5 tags at once, with AND semantics (a post must carry every selected tag), e.g. `parcial` + `java` inside the programming forum.

**Architecture:** The feed endpoint accepts a repeated `tag` query param (`?tag=java&tag=parcial`) and the repository emits one `EXISTS` per tag, combined with AND. The frontend keeps the URL as the source of truth and turns `tag: string` into `tags: string[]`. Picking a tag from a card, the tag explorer or the side blocks **adds** it to the current filter; the hero chips toggle; each active-filter chip removes only its own tag. A single `?tag=x` stays valid, so the backend ships first and is backward compatible.

**Tech Stack:** Spring Boot + JdbcTemplate (`tpi-community`, MockMvc ITs on `AbstractIntegrationTest`); Angular 22 zoneless + signals + Vitest (`2026-PIV-TPI-FE`).

**Spec:** the request in the conversation of 2026-11-01 (no separate spec document). Decided there: AND semantics, max 5 tags, picking a tag adds to the filter instead of replacing it.

## Global Constraints

- Max tags per request: **5**. Max length per tag: **50** (existing `FeedRequest.MAX_TAG_LENGTH`).
- Semantics: **AND** across tags.
- Tag normalization is the existing `TagNormalizer.normalize` (so `SPRÍNG` filters by `spring`). Two tags that normalize equal count once.
- A request with a single `?tag=x` or no `tag` behaves exactly as today.
- Backend repo `~/Escritorio/tpi-community`, base `src/main/java/ar/edu/utn/frc/tup/p4/community/posts` (`$B`). Frontend base `src/app/features/community` (`$F`).
- Frontend: English identifiers and comments, standalone + OnPush, signals, no new hex/rgb or literal font sizes, shared kit components only (`AGENTS.md`).
- Commits: Conventional Commits, no AI attribution, one PR per repo; backend PR merges first.
- Test runner commands below are the project's usual ones; if a command fails because the runner differs, use the repo's own filter option for a single spec.

## Review Focus

- `?tag=Java&tag=java` (same tag twice, different case): counts once, does not trip the limit.
- 6 distinct tags: backend answers 422 `validation-failed`; a hand-edited URL with 6 tags on the frontend is truncated to 5 instead of breaking the page.
- One accent-only element (`"́"`) among valid tags: 422, same as today's single-tag rule. A blank element is ignored.
- Old bookmarks `?tag=java` keep working in both layers.
- `?tag=a,b`: Spring splits a comma-separated value into two elements. Verify `TagNormalizer` rejects or allows commas and that the result is consistent either way.
- Pagination and total count use the same tag conditions, and changing the tags resets the page to 0.
- A post with only some of the selected tags is excluded (the AND rule).

---

## File Structure

Backend: `$B/dtos/FeedRequest.java`, `$B/domain/FeedFilter.java`, `$B/services/FeedService.java`, `$B/repositories/FeedRepository.java`, tests `FeedEndpointIT`, `FeedRepositoryIT`, `FeedAuthorScopeRepositoryIT`.
Frontend: `mock-server/community-api.mjs`, `$F/data-access/{feed-view,feed-filters,community-feed.store}.ts`, `$F/pages/community-page/*`, `$F/ui/{community-hero-search,community-feed,community-post-card,community-tag-explorer,community-side-blocks,community-discovery}/*` and their specs.

---

## PR 1: Backend (`tpi-community`, branch `feature/feed-multi-tag-filter`)

### Task B1: Repeated `tag` param with AND filtering

**Files:**

- Modify: `$B/dtos/FeedRequest.java`, `$B/domain/FeedFilter.java`, `$B/services/FeedService.java:86-89,165-176`, `$B/repositories/FeedRepository.java:52-55,205,230-232`, `$B/controllers/FeedController.java` (OpenAPI)
- Test: `src/test/java/.../posts/FeedEndpointIT.java`; fix the `new FeedFilter(...)` callers in `FeedRepositoryIT.java:114-117,138-139` and `FeedAuthorScopeRepositoryIT.java:88,108` (pass `List.of()` instead of `null`)

**Interfaces:**

- Produces: `FeedRequest(UUID forumId, String tab, List<String> tag, String q, Integer page, Integer size, String authorScope)`, with `MAX_TAGS = 5`. `FeedFilter(UUID cohortId, UUID forumId, FeedTab tab, List<String> tags, String query, int page, int size, FeedAuthorScope authorScope)`. `FeedService.canonicalTags(List<String>) -> List<String>` (private static): drops null/blank, normalizes, deduplicates keeping order, and throws `CommunityException.validationFailed` on an element that normalizes to empty.

- [ ] **Step 1: Write failing tests in `FeedEndpointIT`** (seed with the existing `tag(postId, name)` helper: one post with `java`+`parcial`, one with only `java`, one with only `parcial`)
  - `multipleTagsMatchPostsWithAllOfThem`: `GET ...?tag=java&tag=parcial` returns only the post that has both.
  - `repeatedTagsDifferingOnlyInCaseCountOnce`: `?tag=Java&tag=java` equals `?tag=java` and is not rejected.
  - `moreThanFiveTagsAreRejected`: 6 distinct tags -> 422 with type `.../validation-failed`.
  - `fiveTagsAreAccepted`: 5 distinct tags -> 200.
  - `accentOnlyTagAmongValidOnesIsRejected`: `?tag=java&tag=%CC%81` -> 422.
  - `singleTagParamKeepsWorking`: reuse the assertions of `tagFilterUsesTheCanonicalTagName` unchanged (must still pass).
  - `multiTagFilterPaginatesAndCountsConsistently`: two matching posts, `size=1`, total count is 2 and page 1 returns the second.
  - Extend `titles(...)` or call `.param("tag", "java", "parcial")` directly for repeated params.
- [ ] **Step 2: Run to confirm failures** — `./mvnw -Dtest=FeedEndpointIT test`; expected: compile error / FAIL on the new tests (the param is still a `String`).
- [ ] **Step 3: Change `FeedRequest.tag` to `@Size(max = FeedRequest.MAX_TAGS, message = "at most 5 tags are allowed") List<@NoNulCharacters @Size(max = FeedRequest.MAX_TAG_LENGTH, message = "tag must contain at most 50 characters") String> tag`.** Add `MAX_TAGS = 5`; update the `@param tag` Javadoc.
- [ ] **Step 4: Rename `FeedFilter.tag` to `List<String> tags`; replace `canonicalTag` in `FeedService` with `canonicalTags`** (signature above; reuse the existing `BLANK` pattern and the existing error message). Pass its result at line 88. The 5-element cap applies to the raw list (validation), not after deduplication.
- [ ] **Step 5: In `FeedRepository` make the tag condition per index.** Turn `TAG_FILTER` into a method `tagFilter(int i)` that produces the same `EXISTS` with `:tag{i}`; in `parameters(...)` bind `tag0..tagN-1`; in `where(...)` add one condition per tag. No condition when the list is empty. The count query must go through the same `where(...)` (verify it does).
- [ ] **Step 6: Document the param.** Add `@Parameter(name = "tag", description = "Repeatable, up to 5; a post must have all of them")` in `FeedController` (same style as `forum_id`) and update the summary Javadoc.
- [ ] **Step 7: Run the full feed tests** — `./mvnw -Dtest='Feed*IT' test`; expected: all PASS, including the untouched existing tag tests (`tagFilterUsesTheCanonicalTagName`, `overlongTextAndTagAndAccentOnlyTagAreRejected`, `boundaryValuesAreAccepted`).
- [ ] **Step 8: Commit** — `git commit -m "feat(feed): filter the cohort feed by up to 5 tags with AND semantics"`

---

## PR 2: Frontend (`2026-PIV-TPI-FE`, branch from `develop`, after PR 1 is merged or at least reviewed)

### Task F1: Mock server accepts repeated tags

**Files:** Modify `mock-server/community-api.mjs:703-709`.

**Interfaces:** Produces: the mock honors `?tag=a&tag=b` with AND, so the UI can be driven locally.

- [ ] **Step 1:** Replace `String(req.query.tag)...` with `[].concat(req.query.tag ?? [])`, normalized the same way, and keep posts where **every** wanted tag matches `t.name.toLowerCase()` or `t.normalized_name`.
- [ ] **Step 2: Verify** — `npm run dev` with the mock proxy, then `curl 'localhost:4200/api/community/cohorts/<id>/posts?tag=java&tag=parcial'`; expected: only posts carrying both. Single `?tag=java` still works.
- [ ] **Step 3: Commit** — `git commit -m "test(community): let the mock feed filter by several tags"`

### Task F2: `FeedQuery.tags` model, URL parse and serialize

**Files:**

- Modify: `$F/data-access/feed-view.ts` (`FeedQuery` at 23-29, `ParamReader` at 92-94, `parseFeedQuery` at 111-118, `toFeedQueryParams` at 128-134)
- Test: `$F/data-access/feed-view.spec.ts` (`DEFAULTS` at 21, tests at 45, 74, 82-86)

**Interfaces:**

- Produces: `export const MAX_FEED_TAGS = 5`; `FeedQuery.tags: string[]` (replaces `tag: string`); `ParamReader` gains `getAll(name: string): string[]`; `toFeedQueryParams` returns `Record<string, string | number | string[] | null>` with `tags: []` serialized as `null` under the key `tag`.
- Consumes: nothing.

- [ ] **Step 1: Write failing tests** in `feed-view.spec.ts`:
  - `parses repeated tag params into a list`: `?tag=java&tag=parcial` -> `tags: ['java','parcial']`.
  - `trims, drops empty and deduplicates case-insensitively`: `?tag= Java &tag=&tag=java` -> `['Java']`.
  - `truncates to MAX_FEED_TAGS`: 6 distinct -> first 5.
  - `a legacy single tag still parses`: `?tag=java` -> `['java']`.
  - `serializes tags under the tag key, empty list as null`.
- [ ] **Step 2: Run** — `npm run test -- --include='src/app/features/community/data-access/feed-view.spec.ts'`; expected: FAIL.
- [ ] **Step 3: Implement** `parseFeedQuery`/`toFeedQueryParams` per the Interfaces; update `DEFAULTS` and existing assertions from `tag: ''` to `tags: []`. Do the case-insensitive dedup in one small helper in this file (`normalizeTagList(values: string[]): string[]`), reused by Task F4.
- [ ] **Step 4: Run again**; expected: PASS. (Other specs and the store will not compile until F3/F4; run only this spec.)
- [ ] **Step 5: Commit** — `git commit -m "feat(community): model several feed tags in the URL query"`

### Task F3: Active-filter chips and store

**Files:**

- Modify: `$F/data-access/feed-filters.ts` (8, 29, 36-38, 47-55, 67), `$F/data-access/community-feed.store.ts` (74-82, 140-151, 170)
- Test: `$F/data-access/feed-filters.spec.ts`, `$F/data-access/community-feed.store.spec.ts` (150-159, 212-219, 239-255)

**Interfaces:**

- Consumes: `FeedQuery.tags`, `MAX_FEED_TAGS`, `normalizeTagList` (F2).
- Produces on the store: `addTag(tag: string): void` (no-op if already present or at `MAX_FEED_TAGS`; resets page to 0), `toggleTag(tag: string): void` (remove if present, else `addTag`), `removeTag(tag: string): void`, `clearTags(): void` (replaces `clearTag`), plus `isTagLimitReached` as a `computed<boolean>` (`tags.length >= MAX_FEED_TAGS`). `setTag` and `clearTag` are removed. `ActiveFilter` for tags is one chip per tag: `{ kind: 'tag', value: <tag> }`.

- [ ] **Step 1: Write failing tests.**
  - `feed-filters.spec.ts`: `emits one chip per tag in order`; `discovery state is off with at least one tag`.
  - `community-feed.store.spec.ts`: `addTag appends and resets page`; `addTag ignores a duplicate (case-insensitive)`; `addTag ignores the sixth tag`; `toggleTag removes a present tag`; `removeTag leaves the other tags`; `clearTags empties them`; `request params send tag as a list` (use the existing `nextRequest('tag', ...)` and `urlParams()` helpers); `clearFilters resets tags`.
- [ ] **Step 2: Run both specs**; expected: FAIL.
- [ ] **Step 3: Implement.** In the store, send `params['tag'] = query.tags` when non-empty (array value, so `HttpParams` repeats the key) and make every mutation go through the existing `update(...)`. In `feed-filters.ts` push one chip per tag. Check line 67 (`FEED_CONTEXT_PARAMS` copy): if it reads values with `get`, switch to `getAll` so a carried context keeps every tag.
- [ ] **Step 4: Run both specs**; expected: PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(community): add, toggle and remove individual feed tags in the store"`

### Task F4: UI wiring (page, hero chips, feed header, emitters)

**Files:**

- Modify: `pages/community-page/community-page.component.{ts,html}` (ts:301, html:74,79,118,261,290-291,320), `ui/community-hero-search/community-hero-search.component.{ts,html}` (ts:60,69; html:50-51), `ui/community-feed/community-feed.component.{ts,html}` (ts:143; html:6-18,156), and the emitters `community-post-card` (`.html:198`), `community-tag-explorer` (`pick`, ts:69), `community-side-blocks` (ts:47), `community-discovery` (ts:82)
- Test: `community-page.component.spec.ts` (532, 1674, 1697, 1708), `community-page.integration.spec.ts`, `community-feed.component.spec.ts`, `community-post-card`, `community-tag-explorer`, `community-side-blocks`, `community-discovery` specs, and a new `community-hero-search.component.spec.ts` if none covers the chips

**Interfaces:**

- Consumes: store API from F3.
- Produces: `community-hero-search`: `tags = input<string[]>([])` (replaces `tag`), `limitReached = input(false)`; the existing `tagSelected` output keeps its `string` payload and now means **toggle**; chips are `disabled` when `limitReached()` and not pressed. `community-feed`: shows the list of active tags with a remove action per tag (`tagRemoved = output<string>()`, replaces `tagCleared`). Card, explorer, side-block and discovery emitters are unchanged (`output<string>()`); the page maps them to `feed.addTag($event)`.

- [ ] **Step 1: Write failing tests.**
  - Page: `picking a tag from a card adds it to the current filter` (feed already filtered by `java`, pick `parcial` -> URL has both); `picking an already active tag does nothing`; `removing a tag chip keeps the others`; `the sixth tag is not added`.
  - Hero: `chip is aria-pressed when its tag is in tags`; `clicking a pressed chip emits it so the page toggles it off`; `chips of unselected tags are disabled when limitReached`.
  - Feed: `isFiltered is true with tags and false with none`; `each active tag renders its own remove button with an accessible name containing the tag`.
- [ ] **Step 2: Run those specs**; expected: FAIL.
- [ ] **Step 3: Implement.** Page: `(tagSelected)` from the hero -> `feed.toggleTag($event)`; the "all" convention (`$event ? setTag : clearTag`, html:79) becomes `$event ? feed.toggleTag($event) : feed.clearTags()`; every other `setTag` binding -> `feed.addTag`; `removeFilter` for kind `tag` -> `feed.removeTag(filter.value)`; `[tag]` binding -> `[tags]="feed.query().tags"` and `[limitReached]="feed.isTagLimitReached()"`. Feed component: `isFiltered` uses `tags.length`; render one removable tag per entry using the same kit component and i18n key pattern as the current single display (`community.feed.clearTagLabel`, add a tag parameter if the key has none). When the limit is reached, show the existing hint style used elsewhere for disabled actions; keep it text-only, no new kit component.
- [ ] **Step 4: Run the whole community folder** — `npm run test -- --include='src/app/features/community/**/*.spec.ts'`; expected: PASS. Then `npm run lint:all`; expected: clean.
- [ ] **Step 5: Manual check** with the mock server: open the programming forum, pick `parcial`, then `java` from a card; URL shows `?tag=parcial&tag=java`, feed shows only posts with both, removing one chip keeps the other, a legacy `?tag=java` link still works. Stop and report if you cannot run the app.
- [ ] **Step 6: Commit** — `git commit -m "feat(community): filter the feed by up to five tags"`

---

## Self-Review

- **Coverage:** up to 5 tags (B1 validation, F2 truncation, F3 `addTag` cap, F4 disabled chips); AND semantics (B1 repo + IT, F1 mock); add-instead-of-replace (F3/F4); backward compatibility (B1 `singleTagParamKeepsWorking`, F2 legacy test).
- **Consistency:** `MAX_TAGS` (back) and `MAX_FEED_TAGS` (front) are both 5; `tags`/`addTag`/`toggleTag`/`removeTag`/`clearTags` are used with the same names in F3 and F4; `clearTag` and `setTag` are removed everywhere, including `community-page.component.html` lines 79, 118, 261, 290-291, 320.
- **Open assumption to confirm during F4:** the exact i18n key for the per-tag remove label and whether `community-feed.component.html:6-18` can render a list without a new kit component.
- **Out of scope:** OR mode, tag autocomplete in the filter, `thread-page` tag links (they keep replacing the filter by design, since they open the feed from another page).
