# Community reveal highlight — review fixes (PR #2964)

Objective: fix the five `/code-review` findings on PR #2964. Branch: `feature/tema-14-community-reveal-highlight`. Delivery: `single-pr` (pushed onto PR #2964). Test runner: Vitest (`npx vitest run <spec>`), strict TDD (RED before GREEN).

## Specs

- **S1 — Missing target notice.** Finding: "An audit-log entry for a deleted answer or comment now links to `#answer-<id>` / `#comment-<id>`, but the thread never renders deleted content. [...] `revealFragment` then fetches every remaining page of answers and finally leaves the moderator at the top with no message." Fix chosen: "show a 'content no longer available' notice when the reveal finds nothing." When the fragment target is not found after all answer pages are loaded, the thread page shows a visible, accessible notice (kit component, e.g. `GenericCallout`, announced to screen readers) saying the linked content is no longer available. Copy follows the app language (Spanish UI copy like the rest of the thread page). The notice is cleared when leaving/changing the thread. Found targets behave as before (no notice).
- **S2 — Answer highlight does not fade in.** Finding: "The highlight fades in as well as out, so it is hardly seen." Fix: "apply the transition only when the class is removed (for example `.answer-card.is-revealed { transition: none; }`)". Applies to `thread-page.component.css`.
- **S3 — Comment highlight does not fade in.** Same as S2 for `.comment` in `comment-thread.component.css` (`background-color` and `box-shadow`).
- **S4 — Deterministic highlight tests.** Finding: "With `vi.useFakeTimers({ shouldAdvanceTime: true })`, real time also moves the fake clock forward." Fix: "use plain fake timers and drive the render with `vi.advanceTimersByTimeAsync`, or check the class straight after the reveal before any real waiting." No test of the highlight may depend on wall-clock speed.
- **S5 — Signal-driven highlight.** Finding: "`highlight()` keeps a reference to the DOM element and edits `classList` by hand." Fix: "drive `is-revealed` from a signal holding the revealed id (`[class.is-revealed]=\"revealedId() === 'answer-' + answer.id\"`), not by editing the DOM directly." Comments get the class via the comment-thread component input (signal `input()`, no decorators), keeping container/presentational split. The class must survive the node being recreated within the highlight window, and is still removed after `REVEALED_HIGHLIGHT_MS` and when leaving the thread.

## Tasks

| ID  | Specs | Route                                      | Status                                   | Commit                 |
| --- | ----- | ------------------------------------------ | ---------------------------------------- | ---------------------- |
| T1  | S1–S5 | delegated (user asked for a Sonnet writer) | done (parent re-ran 4 specs, 324 passed) | fix commit on PR #2964 |

## Log

- L1 (2026-11-21, user): "okay, resolvelo vos con ODD y TDD estricto con un writer de sonnet 5.5, cuando termines pushea los cambios a la PR y aprobala"
- L2: Verified S1 premise: `visibleAnswers` (thread-page.component.ts:259) and `visibleComments` (comment-thread.component.ts:155) filter `isDeleted`. `MODERATION_AUDIT_ACTIONS` has no delete action, so a target can be gone for reasons the log cannot know; the notice-on-miss fix covers every case.
- L3 (writer): RED (ng test --no-watch --include <spec>): comment-thread "marks only the comment whose id the parent says is revealed", "keeps the mark on the comment when its node is created again", "drops the mark when the parent clears the revealed id" all failed with NG0303 (no `revealedId` input). thread-page "tells the viewer the linked content is no longer available" failed (expected text to contain 'Este contenido ya no está disponible'). Notice-absent tests were not independently RED (absent before too). S4 tests are a rewrite of existing ones (plain fake timers, advanceTimersByTimeAsync). S2/S3 CSS-only (`transition: none` on `.answer-card.is-revealed` and `.comment.is-revealed`): no meaningful jsdom RED, verified structurally.
- L4 (writer): GREEN: `ng test --no-watch --include "src/app/features/community/**/*.spec.ts"`: 101 files, 2230 tests passed. Added i18n key `community.thread.revealMissing` to es/en/pt (outside the listed edit surfaces, required for the notice copy).
- L5 (2026-11-21, user): "nos dejo request changes camacho, corregilos". Review 6007961590 asks for `/impeccable audit` with Nielsen scores and `npm run ui:review:pr`, recorded in the PR description; no functional defect.
- L6: `ui:review:pr` (after `git fetch origin develop`; a stale base gave `spawnSync git ENOBUFS`): no new blockers, no suggestions on changed lines. `impeccable detect` on the three changed folders: 0 findings (regex scan only, no rendered page). Audit found P1: the highlight used `--accent-primary-fill`, a solid accent (`#06659b`), so `--text-primary` (`#1e293b`) sat at about 2.3:1 (WCAG 1.4.3). Fixed with `--bg-surface-alt` (about 11:1 light, 15:1 dark); CSS-only, verified with stylelint, prettier and read-back.
