# community-multi-tag-filter

Plan: docs/superpowers/plans/2026-11-01-community-multi-tag-filter.md
Goal: filter the community feed by up to 5 tags (AND). Picking a tag from cards/explorer/side blocks adds to the filter.
Backend counterpart: tpi-community branch feature/feed-multi-tag-filter (3 commits, 189 tests green, PMD/checkstyle clean).

- [ ] F1 mock-server accepts repeated tags
- [ ] F2 FeedQuery.tags model + URL parse/serialize
- [ ] F3 chips + store (addTag/toggleTag/removeTag/clearTags)
- [ ] F4 UI wiring (page, hero, feed, emitters)
