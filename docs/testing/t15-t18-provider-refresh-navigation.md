# T15 and T18 - Provider discovery and navigation

The current task IDs come from the updated task sheet. In `correcciones-llm.pdf`, these are T16 (connection-test bursts) and T19 (Providers navigation), pages 5-6; page 38 records the card-to-row navigation symptom.

## T15 - Reuse recent provider discovery

`ProviderModelDiscoveryService` shares advisory model discovery across model-panel instances and data reloads. Its in-memory cache lives for five minutes. Failed discovery falls back to registered models and is reused for thirty seconds, preventing a screen retry from issuing another burst immediately. Concurrent subscribers share one HTTP request.

Entries are separate for global, personal and each course scope, and are discarded when the signed-in user changes. Changing the provider protocol, credential mask, rotation timestamp or configuration invalidates that credential only. Renaming a provider, registering a model or updating usage does not invalidate its discovery. Expired entries are pruned when discovery is requested.

The cache contains model metadata only in memory; it stores no secrets, cookies or tokens and does not use browser storage. A full browser reload starts a fresh application and a fresh cache. A new or expired credential may therefore be discovered again, as intended. The explicit provider/model connection-test action bypasses the cache so a deliberate test always reaches the provider.

The panel ignores late responses from an earlier scope or superseded discovery request. Disabled credentials remain excluded. No connection-test endpoint or backend contract changes.

## T18 - Dispose route-local provider overlays

The providers panel closes its UI-kit actions menus, add/edit/rotate/detail/remove overlay and key-funds drawer when navigation starts, when its course scope changes, or when switching between cards and rows. Transient drawer validation is cleared, and tests from a previous course are discarded. Router subscriptions are disposed with the panel.

Each provider card also closes its own UI-kit menu when its layout changes, releasing the CDK backdrop that could intercept navigation clicks. The existing UI-kit drawers/modals retain ownership of focus and scroll cleanup. No global DOM removal, pointer-event override, page reload or custom overlay is introduced. The stored view preference still accepts only `cards` or `list`; inaccessible storage remains a supported fallback.

## Four-task review

| Current task | Result against integrated develop                                                                                                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T15          | Recent discovery is reused across panel recreation and retry, with bounded freshness and credential/user/scope invalidation.                                                                                                                    |
| T16          | Active timeseries callers already send explicit granularity; see `t16-timeseries-granularity.md`.                                                                                                                                               |
| T17          | The original administrator course-budget editor was intentionally removed by develop. Preserve that removal and its HTTP contract regression tests; see `t17-budget-validation-feedback.md`. This is not a new monthly-ceiling validation rule. |
| T18          | Route and view changes explicitly close provider overlays, including key funds.                                                                                                                                                                 |

## Focused validation

Run the discovery service, functions panel, providers panel and providers-page specs, together with the existing AI consumption service, timeseries-page and users-page specs. Include the provider-card spec for the final menu cleanup. These eight distinct files cover the modified behavior and the earlier consumption checks without running the full repository suite.

Run `check:fast` against the modified files and `git diff --check`. The normal commit hooks remain enabled. Test results must be recorded after the run; the plan itself is not proof of success.

Validation uses simulated dependencies and UI-kit components. It does not query production, consume paid tokens, modify real budgets, or certify live deployment, browser reflow or screen-reader behavior.

## Recorded results (2026-10-24)

- Initial focused run: seven spec files, 233 tests passed, no failures.
- Final menu/navigation verification: three affected spec files, 84 tests passed, no failures. This rechecks the providers panel and page and adds the provider-card spec; the runs overlap and their counts must not be added as unique tests.
- Scoped `check:fast` passed for the first six files and for the four files affected by the final menu adjustment.
- `git diff --check` passed. No full repository test suite or production service was run for these changes.
- The earlier integration commit `8f7b4768e` passed its normal pre-push `verify` and was published before T15/T18 implementation. That earlier result is not a full-verify result for this new commit.

The change adds no templates, styles, translated copy or custom UI elements. The UI review is limited to existing kit controls, focus/overlay ownership and the tested menu-backdrop cleanup. A live browser, screen-reader and responsive-layout pass was not performed for this logic-only correction.
