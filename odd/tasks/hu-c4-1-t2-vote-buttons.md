# HU-C4.1-T2 (frontend) — Vote Buttons with Optimistic Update and Rollback (#9633)

## Objective

Implement the vote control buttons for community questions and answers with instant optimistic updates
and automated rollback on HTTP error, adhering to the UI kit rule (D16) and UX specifications.

## Scope

- **IN**:
  - `VoteButtonsComponent` presentational UI component in `src/app/features/community/ui/vote-buttons/`
    - Horizontal pill layout matching Reddit-style action row (§6.1)
    - Buttons with `genericButton` directive over `<button>` with real `aria-pressed` support
    - `generic-icon` (`arrow-up`, `arrow-down`)
    - Score counter with UI kit typography and color tokens
    - Accessible tooltips / labels via i18n
    - Disabled state when content is own content, when post is `LOCKED`, or when community is read-only
  - `CommunityService` and `community.models.ts` in `src/app/features/community/data-access/`
    - `votePost(postId, value)` and `voteAnswer(answerId, value)` using `HttpGenericService`
    - Types `VoteValue` (1 | -1 | 0), `VoteRequest`, `VoteResponse`
  - Optimistic update and rollback logic:
    - Instant state transition on click (toggle, switch direction, unvote)
    - Reversion to previous state and error toast via `ToastService.error(...)` on backend failure
  - Error slug `self-vote` added to `problem-details.model.ts` and i18n dictionaries (`es.json`, `en.json`)
  - Unit tests with Vitest covering initial render, optimistic updates, rollback on failure, and disabled state
- **OUT**:
  - Full thread page or feed container integration (covered in their respective container tasks)

## UI Kit & D16 Compliance

- Imports exclusively from `'@2026-p4-fe/ui'`
- Direct use of `GenericButtonStyle` directive (`button[genericButton]`) for native button semantics with `aria-pressed` (marked with `ui-kit#N`)
- Tokens only for spacing (`--space-*`), typography (`--fs-*`, `--font-*`), borders (`--border-*`, `--radius-*`), and colors
- Works in all 4 modes: `light`/`dark` × `arcade`/`sober`

## TDD Tasks (RED → GREEN)

- [x] T1: Data models and HTTP service methods (`community.models.ts`, `community.service.ts`).
- [x] T2: Add `self-vote` error slug to `problem-details.model.ts` and translations to `es.json` & `en.json`.
- [x] T3: Write failing unit test `vote-buttons.component.spec.ts` (RED).
- [x] T4: Implement `vote-buttons.component.{ts,html,css}` (GREEN).
- [x] T5: Local verification DoD (`check:fast`, `check:tokens`, `check:ui-kit`, `lint:all`, `ui:review:pr`, `verify`).
