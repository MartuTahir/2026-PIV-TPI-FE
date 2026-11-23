# community-multi-tag-filter

Plan: docs/superpowers/plans/2026-11-01-community-multi-tag-filter.md
Goal: filter the community feed by up to 5 tags (AND). Picking a tag from cards/explorer/side blocks adds to the filter.
Backend counterpart: tpi-community branch feature/feed-multi-tag-filter (3 commits, 189 tests green, PMD/checkstyle clean).

- [x] F1 mock-server accepts repeated tags
- [x] F2 FeedQuery.tags model + URL parse/serialize
- [x] F3 chips + store (addTag/toggleTag/removeTag/clearTags)
- [x] F4 UI wiring (page, hero, feed, emitters)

Final review fixes: hero chips track key (kind:value); comma-safe tag binding in the backend (4b06120d).
Deferred minors: raw-count 5-tag limit, tag[0] error path, feedContextParams keeps 6 tags, no feedback at the limit from cards, .active-tag layout/focus.
