# HU-C1.2-T4 (frontend) — Aviso de solo lectura y acciones deshabilitadas (Grupo 8)

Objective: Implement the archived / read-only state notification (`GenericCallout`) and suppression of write actions
across the cohort community base view, gracefully intercepting HTTP 409 `community-read-only` Problem Details.
Branch: `feature/g08-hu-c1-2-t4-read-only` (branched from `origin/develop` commit `7074a8200`, integrating on top of HU-C1.1-T5 PR #894).
Taiga references: Task ID #9403928, ref #9584 (User Story: HU-C1.2 Cohorte de comunidad en modo solo lectura / archivado).

---

## 1. Context & Business Rules

When a cohort ends or is archived by professors, the community switches to an archived / read-only state:

1. Students and teaching staff should still be able to browse past questions, answers, and discussions for pedagogical reference.
2. An accessible, prominent notice banner must alert the user that the community is in read-only mode (`community.readOnlyTitle` and `community.readOnlyBody`).
3. Primary and secondary creation / mutation actions (such as "Preguntar") must be removed from the UI to avoid misleading users into attempting mutations.
4. If a race condition occurs or a user directly enters a writing route while the community transitions to archived, the backend returns HTTP 409 with `type` ending in `community-read-only` (RFC 7807 Problem Details). The frontend intercepts this error, triggers the read-only state in the store, and displays the notice banner rather than failing or crashing.

---

## 2. Specifications

### S1 — Reactive Read-Only State in SignalStore

- The `CommunityStore` exposes an `isReadOnly = computed(...)` signal.
- The state evaluates to `true` when any of the following conditions is met:
  1. `community().status === 'READ_ONLY'` (community-level archival flag).
  2. `me().isReadOnly === true` (cohort membership read-only constraint).
  3. `readOnlyOverride() === true` (client-side override activated upon receiving a 409 conflict).
- The store provides an idempotent method `markReadOnly(): void` which sets `readOnlyOverride` to `true`.
- The store method `reset(): void` clears `readOnlyOverride` back to `false` alongside community and forum state.

### S2 — Permission Derivation & Action Suppression

- Derived signals `canCreatePosts` and `canCreateForums` in `CommunityStore` must respect `isReadOnly()`:
  - `canCreatePosts = computed(() => !isReadOnly() && (me()?.permissions.canCreatePosts ?? false))`
  - `canCreateForums = computed(() => !isReadOnly() && (me()?.permissions.canCreateForums ?? false))`
- When `isReadOnly()` is `true`, both permissions immediately evaluate to `false`, guaranteeing that no write trigger remains active.

### S3 — RFC 7807 Problem Details & 409 Detection Helper

- Pure function `isCommunityReadOnlyError(error: unknown): boolean` in `src/app/features/community/data-access/community.models.ts`.
- Robust detection supporting:
  - `ApiError` instances where `error.slug === 'community-read-only'`.
  - Angular `HttpErrorResponse` instances with `status === 409` and `error.type` or `error.slug` matching `community-read-only`.
  - Generic error objects with `status === 409` and matching `slug` or `type`.
  - Rejection of non-409 errors (400, 403, 404, 500) and unrelated 409 conflicts (e.g. `already-exists`, `edit-conflict`).

### S4 — Route Guard Interception (`CommunityAccessGuard`)

- In `src/app/features/community/data-access/community-access.guard.ts`:
  - When activating `/courses/:cohortId/community`, the guard invokes `CommunityService.loadCohortData(cohortId)`.
  - If the request fails with `isCommunityReadOnlyError(err)`:
    - The guard logs information via `LoggerService.info`.
    - Activates `communityStore.markReadOnly()`.
    - Returns `true` (allows navigation) instead of blocking, ensuring users retain read-only access to archived content.
  - 403 Forbidden redirects to `/access-denied`; 404 or other network errors set store error state (`setError`).

### S5 — Page Container Error Recovery (`CommunityPageComponent`)

- In `src/app/features/community/pages/community-page/community-page.component.ts`:
  - Exposes `canCreatePosts = this.communityStore.canCreatePosts`.
  - When the user manually triggers `retry()` after a network glitch, if the error is `isCommunityReadOnlyError(err)`, it calls `communityStore.markReadOnly()` and dismisses the error view.

### S6 — Accessible Notice Banner (`GenericCallout`)

- Rendered in `community-page.component.html` using `<generic-callout tone="warning" [live]="true" [title]="'community.readOnlyTitle' | t">`:
  - `tone="warning"`: institutional warning tone directly from `@2026-p4-fe/ui` without local color overrides.
  - `[live]="true"`: attaches `aria-live="polite"` so screen readers dynamically announce the notice upon activation without interrupting user focus.
  - Title and body translated via the `t` pipe from `src/assets/i18n/{es,en}.json`.

### S7 — Primary Action CTA Conditioning

- The "Preguntar" primary CTA button (`<a genericButton variant="primary" size="md">`) in the header is wrapped in:
  ```html
  @if (!isReadOnly() && canCreatePosts()) {
  <div class="primary-action">
    <a
      genericButton
      variant="primary"
      size="md"
      [routerLink]="['/courses', cohortId(), 'community', 'questions', 'new']"
    >
      <generic-icon name="plus" [size]="16" />
      <span>{{ 'community.askQuestion' | t }}</span>
    </a>
  </div>
  }
  ```
- Complete removal from the DOM prevents keyboard tab-sequence traps and eliminates accessibility ambiguity for screen readers.

### S8 — Contextual Help & Information Architecture

- The contextual help trigger `<app-help-hint [topic]="helpTopic" />` remains visible next to `<generic-title [level]="1">` regardless of read-only mode, so students can inspect community guidelines and policies even after archiving.

### S9 — Design Tokens & UI Kit Exclusivity

- 100% `@2026-p4-fe/ui` components (`GenericCallout`, `GenericButtonStyle`, `GenericIcon`, `GenericTitle`, `GenericTabs`, `GenericSkeleton`, `GenericEmptyState`).
- Zero custom HTML elements (`<button>`, `<table>`, `<input>`).
- Zero hardcoded colors (hex/rgb) or fonts: all styling strictly consumes `--tpi-*` tokens.

### S10 — Internationalization Contract (i18n)

- Symmetric translation keys in `src/assets/i18n/es.json` and `src/assets/i18n/en.json`:
  - `community.readOnlyTitle`: "Comunidad archivada" / "Archived community"
  - `community.readOnlyBody`: "Podés consultar preguntas y debates anteriores, pero no se permiten nuevas publicaciones ni respuestas." / "You can browse past questions and discussions, but new posts and replies are not allowed."
  - `community.askQuestion`: "Preguntar" / "Ask question"

---

## 3. Architecture Decision Records (ADRs)

### ADR-1: Reactive Signal Override vs Re-fetching Cohort Data on 409

- **Problem**: When a mutation fails with 409 `community-read-only`, should the frontend re-fetch `/cohorts/:id` and `/cohorts/:id/me`, or immediately toggle the local state?
- **Decision**: Provide `readOnlyOverride = signal(false)` in `CommunityStore` and a synchronous `markReadOnly()` method.
- **Trade-offs**: Immediate UI response without introducing cascading HTTP requests during an error scenario. If the user navigates away or reloads, the guard re-evaluates the fresh server state.

### ADR-2: Complete Removal from DOM vs Disabling Action Anchors

- **Problem**: Should the "Preguntar" button be styled as `disabled` or removed with `@if`?
- **Decision**: Remove from DOM using `@if (!isReadOnly() && canCreatePosts())`.
- **Trade-offs**: HTML `<a>` tags do not support the native `disabled` attribute. Keeping an inactive link with `aria-disabled="true"` in the tab flow introduces unnecessary cognitive load for screen reader and keyboard-only users (WCAG 2.2 AA).

### ADR-3: Guard Navigation Allowance on 409 Conflict

- **Problem**: Route guards typically redirect to `/access-denied` on HTTP error.
- **Decision**: When `isCommunityReadOnlyError(error)` is detected during `loadCohortData()`, the guard catches it, calls `store.markReadOnly()`, and resolves to `true`.
- **Trade-offs**: Prevents locking students out of archived courses where they still need to review past academic Q&A before exams.

### ADR-4: Local Express Mock Server with Scenario Routing

- **Problem**: How to verify active vs archived vs 409 conflict states locally without depending on an external Java microservice (`tpi-community`)?
- **Decision**: Mount `registerCommunityMock` in `mock-server/community-api.mjs` with deterministic route patterns (`c-active`, `c-archived`, `c-409`, and `?readonly=true`).
- **Trade-offs**: Zero external backend dependency, runs in `mock-server/server.mjs`.

---

## 4. Traceability Matrix

| Specification                          | Source File                                                                    | Test Suite / Spec                              | Status   |
| :------------------------------------- | :----------------------------------------------------------------------------- | :--------------------------------------------- | :------- |
| **S1** (Store read-only computation)   | [community.store.ts](src/app/features/community/data-access/community.store.ts)   | `community.store.spec.ts`                      | Complete |
| **S2** (Permission suppression)        | [community.store.ts](src/app/features/community/data-access/community.store.ts)   | `community.store.spec.ts`                      | Complete |
| **S3** (409 detection helper)          | [community.models.ts](src/app/features/community/data-access/community.models.ts) | `community.models.spec.ts`                     | Complete |
| **S4** (Guard 409 interception)        | [community-access.guard.ts](src/app/features/community/data-access/community-access.guard.ts) | `community-access.guard.spec.ts`          | Complete |
| **S5** (Page container retry recovery) | [community-page.component.ts](src/app/features/community/pages/community-page/community-page.component.ts) | `community-page.component.spec.ts` | Complete |
| **S6** (Accessible notice banner)      | [community-page.component.html](src/app/features/community/pages/community-page/community-page.component.html) | `community-page.component.spec.ts` | Complete |
| **S7** (Primary CTA conditioning)      | [community-page.component.html](src/app/features/community/pages/community-page/community-page.component.html) | `community-page.component.spec.ts` | Complete |
| **S8** (Contextual help coexistence)   | [community-page.component.html](src/app/features/community/pages/community-page/community-page.component.html) | `community-page.component.spec.ts` | Complete |
| **S9** (UI Kit & Tokens compliance)    | [community-page.component.css](src/app/features/community/pages/community-page/community-page.component.css) | `npm run check:ui-kit`, `npm run check:tokens` | Complete |
| **S10** (i18n translation keys)        | `src/assets/i18n/{es,en}.json`                                                 | `dictionaries.spec.ts`                         | Complete |

---

## 5. Execution Log

- **L1 (Analysis & Setup)**: Inspected Task HU-C1.2-T4 and reviewed community base architecture from PR #894. Created branch `feature/g08-hu-c1-2-t4-read-only` from `origin/develop`.
- **L2 (Store & Models)**: Added `readOnlyOverride` signal and `markReadOnly()` method to `CommunityStore`. Created `isCommunityReadOnlyError` helper in `community.models.ts`. Added unit tests for store reactive signals.
- **L3 (Guard Interception)**: Updated `communityAccessGuard` to catch 409 conflict responses, mark store as read-only, and allow entry with `true`.
- **L4 (UI Notice & CTA)**: Added `<generic-callout [live]="true" tone="warning">` and conditioned `askQuestion` CTA button with `@if (!isReadOnly() && canCreatePosts())`.
- **L5 (Mock Server & Proxy)**: Created `mock-server/community-api.mjs`.
- **L6 (Dedicated Model Testing)**: Created `src/app/features/community/data-access/community.models.spec.ts` with comprehensive test cases covering `null`, `undefined`, primitives, `ApiError`, `HttpErrorResponse` with multiple 409 payloads, and negative status codes.
- **L7 (Verification & Quality Gates)**: Ran `check:fast`, `npm run check:ui-kit` (0 native controls), `npm run check:tokens` (0 invalid colors/fonts).
