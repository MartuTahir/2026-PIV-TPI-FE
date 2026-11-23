# HU-C2.4-T3 (frontend) — Thread View (Question + Answers + Solution) (#9610)

## Objective

Implement the complete thread view page (`ThreadPageComponent`) displaying a community question post, its ordered list of answers with accepted solution styling and teacher-validated badges, action rows with votes and answer acceptance, and an answer submission form, adhering to D16 (UI kit rule) and UX prototype specifications (§6.1).

## Scope

- **IN**:
  - `ThreadPageComponent` container page in `src/app/features/community/pages/thread-page/`
    - Route `posts/:postId` within community routes (guarded by `communityAccessGuard`)
    - Back button using `<a genericButton variant="ghost" size="sm" [routerLink]="...">` (preventing full page reload)
    - Question card:
      - Native `h1` with `--font-display` and token scales (`--fs-2xl`) (no pixel font)
      - Author display name, avatar fallback, relative timestamp
      - Status badges (`generic-badge`): Open, Answered, Solved, Locked, Featured
      - Tags list (`generic-badge` subtle)
      - Question body (with placeholder pre-wrap text pending HU-C2.2-T4 markdown pipe/component)
      - Reddit-style action row (§6.1): votes in horizontal pill (`<app-vote-buttons>`), comment count, report action
    - Answers section:
      - Native `h2` title "Respuestas (N)" with `--font-display` (~24px)
      - Distinct divider and spacing separating question from answers
      - Ordered answers list matching backend sort (accepted answer pinned to top)
      - Accepted answer styling: success border contour + `generic-badge` "Respuesta aceptada" (`success` tone)
      - Teacher validated badge: `generic-badge` "Validada por el docente" (`primary` tone)
      - Answer action row: vote pill (`<app-vote-buttons>`), "Aceptar respuesta" toggle button (visible to post author when post is OPEN/ANSWERED/SOLVED)
    - Answer submission section ("Tu respuesta"):
      - Card with `generic-textarea` (bounded to 30,000 chars, `showCount`)
      - `generic-button` ("Publicar respuesta") with loading state
      - Validation banner on empty/invalid submit
      - Hidden or disabled when post is `LOCKED` or community is read-only
  - `CommunityService` and `community.models.ts`:
    - `getPostThread(postId, page, size)`
    - `createAnswer(postId, contentMarkdown)`
    - `acceptAnswer(answerId, page, size)`
    - Models: `PostDetail`, `ThreadAnswer`, `PostAuthor`, `PostTag`, `PostAttachment`, `PostComment`, `CreateAnswerRequest`
  - i18n keys for thread in `src/assets/i18n/es.json` and `en.json`
  - Unit tests with Vitest covering rendering, answer submission, answer accept toggle, and locked states.
- **OUT**:
  - Full WYSIWYG question creation modal (HU-C2.2-T3)
  - Nested comments tree (HU-C2.5)

## UI Kit & D16 Compliance

- Imports exclusively from `'@2026-p4-fe/ui'`
- Back button via `a[genericButton]` with `routerLink` (avoids page reload)
- Design tokens only (`--text-*`, `--bg-*`, `--space-*`, `--fs-*`, `--border-*`, `--radius-*`)
- Verified in all 4 modes: `light`/`dark` × `arcade`/`sober`
- Native `h1`/`h2` titles to prevent arcade pixel font forcing

## TDD Tasks (RED → GREEN)

- [x] T1: Add thread data models in `community.models.ts` and API methods in `community.service.ts` with specs.
- [x] T2: Add i18n dictionary keys for thread in `es.json` and `en.json` (verified via `dictionaries.spec.ts`).
- [x] T3: Add thread route `posts/:postId` to `community.routes.ts`.
- [x] T4: Implement `ThreadPageComponent` layout, question card, answers list, and answer submission form with Vitest specs.
- [x] T5: Local verification DoD (`check:fast`, `check:tokens`, `check:ui-kit`, `ui:review:pr`, `test`).
