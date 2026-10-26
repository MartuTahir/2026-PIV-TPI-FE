# issue-1522-split-thread-page

Branch: `refactor/1522-split-thread-page` (base `origin/develop` d59c94aa0). Issue: https://github.com/2026-P4-FE/2026-PIV-TPI-FE/issues/1522.

## Objective

Refactor `ThreadPageComponent` (currently 2,049 lines in `src/app/features/community/pages/thread-page/thread-page.component.ts`) by decomposing independent flows and states into dedicated coordinators/services scoped to the community feature, turning `ThreadPageComponent` into a thin container that orchestrates child interactions without holding flow logic:

1. **Attachments coordinator (`thread-attachments.ts` / `ThreadAttachmentsCoordinator`):** Download signed URLs, sequential uploads queue, retries, deletions and preview modals.
2. **Reactions coordinator (`thread-reactions.ts` / `ThreadReactionsCoordinator`):** Post and answer upvotes/downvotes, answer accepted toggling, and teacher verification.
3. **Agent coordinator (`thread-agent.ts` / `ThreadAgentCoordinator`):** Mention insertion, agent notes retrieval, polling loops and announcements.
4. **Moderation & Editing coordinator (`thread-moderation.ts` / `ThreadModerationCoordinator`):** Post and answer edition, deletions (post/answer/comment), duplicate modal search and moderation submissions.

## Scope (authorized)

- **IN**:
  - Extract the 4 domain flow coordinators into `src/app/features/community/data-access/`:
    - `thread-attachments.ts` (with unit tests in `thread-attachments.spec.ts`)
    - `thread-reactions.ts` (with unit tests in `thread-reactions.spec.ts`)
    - `thread-agent.ts` (with unit tests in `thread-agent.spec.ts`)
    - `thread-moderation.ts` (with unit tests in `thread-moderation.spec.ts`)
  - Keep `ThreadPageComponent` as the thin coordinator injecting these pieces.
  - Distribute specifications from `thread-page.component.spec.ts` into individual unit test suites per piece, maintaining 100% test coverage without loss.
  - Strictly adhere to `GEMINI.md`: no local `npm run verify`, only fast checks (`check:fast`, unit tests, `ui:review`), and no autonomous PR creation until validated by the validator machine.
- **OUT**:
  - Modifying backend contracts or APIs.
  - Strategy or Factory patterns without behavioral variation justifying them.
  - Moving community domain logic to `core/`.

## Tasks Plan (TDD)

- [x] **T1:** Attachments coordinator: Extract attachment upload queue, downloads, delete and preview logic into `ThreadAttachmentsCoordinator` with dedicated tests. Wire into `ThreadPageComponent`.
- [x] **T2:** Reactions coordinator: Extract post/answer voting, answer acceptance and teacher validation into `ThreadReactionsCoordinator` with tests. Wire into `ThreadPageComponent`.
- [x] **T3:** Agent coordinator: Extract `@agente` mention insertion, note queries and polling loop into `ThreadAgentCoordinator` with tests. Wire into `ThreadPageComponent`.
- [x] **T4:** Moderation & Editing coordinator: Extract post/answer edit states, deletion confirmations and moderation submission into `ThreadModerationCoordinator` with tests. Wire into `ThreadPageComponent`.
- [x] **T5:** Verification: Fast quality checks (`check:fast`, vitest suites, `ui:review`) passing cleanly, commit messages conforming to Conventional Commits with bypass trailer.
