# PR #1442: professor IA review resolution

## Product decision

Same branch and PR; scope remains the professor IA area per course. Consumption opens first and is consultation-only in USD. Credits owns balances, student search and administration drafts. This intentionally removes existing USD writes. Real credit submission is disabled until the backend contract is published, merged and deployed; there is temporarily no production write path in this area. No frontend monetary conversion is introduced.

## Round 3 changes

| Review item          | Resolution                                                                                                                                                                                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1                   | Explicit capability withdrawal documented here, in both testing documents and in the PR description.                                                                                                                                                     |
| B2                   | Integrated origin/develop at 42046f791; final pushed commit requires a fresh full verify and local-verify status. The earlier c204e92 did have a successful local-verify status, confirmed via GitHub API.                                               |
| I1                   | Removed unused USD mutation APIs, budget models, top-up run store and obsolete specs.                                                                                                                                                                    |
| I2                   | Removed unrendered estimated-consumption/available-allocation help topics, sources and translations. Existing rendered credit help remains.                                                                                                              |
| I3                   | Removed the feature status-only helper; request errors use core userErrorMessage and central code/type/status texts.                                                                                                                                     |
| I4                   | Separate client and server field errors for credits, reason and recipients. Generic 422 is not attributed to amount. Canonical multiple-of-ten format comes from the provisional handoff; bounded 18-digit UI guard is not claimed as a backend maximum. |
| I5                   | Poll only course summary/student detail. Explicit refresh handles roster, student window and visible history.                                                                                                                                            |
| Minor cleanup        | Shared name normalization/page effects; removed constant section state, unused history identity inputs, unused state helper and unreachable focus CSS.                                                                                                   |
| History              | First request deferred until a history view is selected; hidden history query paused.                                                                                                                                                                    |
| Dates                | Both-or-neither UI range; consistent medium UTC observation timestamps.                                                                                                                                                                                  |
| Cursors/cancellation | Reject repeated student cursors; preserve atomic refresh and canonical abort semantics.                                                                                                                                                                  |
| Evidence/docs        | Removed repository screenshot binary and replaced contradictory historical logs with current documentation.                                                                                                                                              |

## Preserved behavior

Pending roster invitations do not invalidate an otherwise valid page. Cursor refresh stays atomic, transient failures retain observed rows, authorization failures hide them, context changes reject stale results, and 422 continuation retries restart from page one. Idempotency keys survive uncertain retries; successful commands trigger GET refreshes. Financial values remain exact server strings, and missing evidence never becomes zero.

## Validation and limits

The PR description records the final SHA-specific checks and publication result. No custom admin repair, hook bypass, force push or local production build is used. Focused tests do not certify the complete repository suite or deployed write endpoints. Prior manual checks exercised the real gateway, student navigation and narrow IA layout; full screen-reader, 200% zoom and both-theme review remain unperformed.

[UI-kit #265](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/265) remains the disclosure dependency. GenericSectionCard and sibling financial tabs avoid the broken chevron interaction; no package internals are changed.
