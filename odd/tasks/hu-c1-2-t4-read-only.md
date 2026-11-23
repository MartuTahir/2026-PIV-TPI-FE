# HU-C1.2-T4 (frontend) — Aviso de solo lectura y acciones deshabilitadas (Grupo 8)

Objective: Implement the archived / read-only state notification (`GenericCallout`) and suppression of write actions
across the cohort community base view, gracefully reacting to cohort status and HTTP 409 `community-read-only` Problem Details on mutations.
Branch: `feature/g08-hu-c1-2-t4-read-only` (branched from `origin/develop` commit `7074a8200`, integrating on top of HU-C1.1-T5 PR #894).
Taiga references: Task ID #9403928, ref #9584 (User Story: HU-C1.2 Cohorte de comunidad en modo solo lectura / archivado).

---

## 1. Context & Business Rules

When a cohort ends or is archived by professors, the community switches to an archived / read-only state:

1. Students and teaching staff should still be able to browse past questions, answers, and discussions for pedagogical reference (`status: 'READ_ONLY'`).
2. An accessible, prominent notice banner alerts the user that the community is in read-only mode (`community.readOnlyTitle` and `community.readOnlyBody`).
3. Primary creation / mutation actions (such as "Preguntar") are removed from the UI to avoid misleading users into attempting mutations.
4. If a race condition occurs while a user has a write view open and the community is archived concurrently, mutation attempts return HTTP 409 with RFC 7807 Problem Details (`community-read-only`). The frontend intercepts this error, switches `CommunityStore` into read-only mode via `markReadOnly()`, and displays the notice banner while suppressing mutation actions.

---

## 2. Specifications

### S1 — Reactive Read-Only State in SignalStore

- The `CommunityStore` exposes an `isReadOnly = computed(...)` signal.
- The state evaluates to `true` when any of the following conditions is met:
  1. `community().status === 'READ_ONLY'` (community-level archival flag).
  2. `me().isReadOnly === true` (cohort membership read-only constraint).
  3. `readOnlyOverride() === true` (client-side override activated upon receiving a 409 conflict during mutations).
- The store provides an idempotent method `markReadOnly(): void` which sets `readOnlyOverride` to `true`.
- The store method `reset(): void` and `applyCohortData()` clear `readOnlyOverride` back to `false` when fresh cohort data arrives from the server.

### S2 — Permission Derivation & Action Suppression

- Derived signals `canCreatePosts` and `canCreateForums` in `CommunityStore` respect `isReadOnly()`:
  - `canCreatePosts = computed(() => !isReadOnly() && (me()?.permissions.canCreatePosts ?? false))`
  - `canCreateForums = computed(() => !isReadOnly() && (me()?.permissions.canCreateForums ?? false))`
- When `isReadOnly()` is `true`, both permissions immediately evaluate to `false`, guaranteeing that no write trigger remains active.

### S3 — Problem Details 409 & Helper Functions

- Helper functions in `src/app/features/community/data-access/community.errors.ts`:
  - `isCommunityReadOnlyError(error: unknown): boolean`: evaluates `communityFailureCause(error) === 'readOnly'`.
  - `isForbiddenError(error: unknown): boolean`: evaluates `communityFailureCause(error) === 'forbidden'` (403 status).
  - `handleCommunityMutationError(error: unknown, store: { markReadOnly: () => void }): void`: calls `store.markReadOnly()` only when the failure is a `community-read-only` problem; any other 409 (for example `conflict`) leaves the store untouched. The `store` argument is required.
  - `describeCommunityFailure(error, action)` is pure: it only maps a failure to an i18n key and never touches a store.
- The problem slug is read by `wireSlug`: `ApiError.slug`, or, for an `HttpErrorResponse`, the string `slug` member of the body, else the last segment of its string `type` member (`problemTypeSlug`). Non-string `type` or `slug` values are ignored without throwing `TypeError`.

### S4 — Route Guard Validation (`communityAccessGuard`)

- In `src/app/features/community/data-access/community-access.guard.ts`:
  - When activating `/courses/:cohortId/community`, the guard invokes `CommunityService.loadCohortData(cohortId)`.
  - On 403 Forbidden (`isForbiddenError(error)`), redirects to `/courses/:cohortId/community/access-denied`.
  - On network/server errors, logs error and sets store error state (`communityStore.setError`).

### S5 — Accessible Notice Banner (`GenericCallout`)

- Rendered in `community-page.component.html` using `<generic-callout tone="warning" [title]="'community.readOnlyTitle' | t">`:
  - `tone="warning"`: institutional warning tone directly from `@2026-p4-fe/ui` without custom color overrides.
  - Title and body translated via the `t` pipe from `src/assets/i18n/{es,en}.json`.

### S6 — Primary Action CTA Conditioning

- The "Preguntar" primary CTA button (`<a genericButton variant="primary" size="md">`) in the header is wrapped in:
  ```html
  @if (canCreatePosts()) {
  <div class="primary-action">
    <a
      genericButton
      variant="primary"
      size="md"
      [routerLink]="['new']"
      [queryParams]="editorReturnParams()"
    >
      <generic-icon name="plus" [size]="16" />
      <span>{{ 'community.postEditor.titleQuestion' | t }}</span>
    </a>
  </div>
  }
  ```
- Complete removal from the DOM prevents keyboard tab-sequence traps and eliminates accessibility ambiguity for screen readers.

### S7 — Contextual Help & Information Architecture

- The contextual help trigger `<app-help-hint [topic]="helpTopic" />` remains visible next to `<generic-title [level]="1">` regardless of read-only mode, so students can inspect community guidelines and policies even after archiving.

### S8 — Design Tokens & UI Kit Exclusivity

- 100% `@2026-p4-fe/ui` components (`GenericCallout`, `GenericButtonStyle`, `GenericIcon`, `GenericTitle`, `GenericTabs`, `GenericSkeleton`, `GenericEmptyState`).
- Zero custom HTML elements (`<button>`, `<table>`, `<input>`).
- Zero hardcoded colors (hex/rgb) or fonts: all styling strictly consumes `--tpi-*` tokens.

### S9 — Internationalization Contract (i18n)

- Symmetric translation keys in `src/assets/i18n/es.json` and `src/assets/i18n/en.json`:
  - `community.readOnlyTitle`: "Comunidad archivada" / "Archived community"
  - `community.readOnlyBody`: "Podés consultar preguntas y debates anteriores, pero no se permiten nuevas publicaciones ni respuestas." / "You can browse past questions and discussions, but new posts and replies are not allowed."
  - `community.postEditor.titleQuestion`: "Preguntar" / "Ask a question"

---

## 3. Architecture Decision Records (ADRs)

### ADR-1: Reactive Signal Override vs Re-fetching Cohort Data on 409

- **Problem**: When a mutation fails with 409 `community-read-only`, should the frontend re-fetch `/cohorts/:id` and `/cohorts/:id/me`, or immediately toggle the local state?
- **Decision**: Provide `readOnlyOverride = signal(false)` in `CommunityStore` and a synchronous `markReadOnly()` method. Cleared when fresh data is loaded via `applyCohortData()`.
- **Trade-offs**: Immediate UI response without introducing cascading HTTP requests during an error scenario.

### ADR-2: Complete Removal from DOM vs Disabling Action Anchors

- **Problem**: Should the "Preguntar" button be styled as `disabled` or removed with `@if`?
- **Decision**: Remove from DOM using `@if (canCreatePosts())`.
- **Trade-offs**: HTML `<a>` tags do not support the native `disabled` attribute. Keeping an inactive link with `aria-disabled="true"` in the tab flow introduces unnecessary cognitive load for screen reader and keyboard-only users (WCAG 2.2 AA).

### ADR-3: One read-only trigger for every write failure

- **Problem**: A `community-read-only` 409 can answer any mutation, but only the post editor switched the store to read-only, and it did so as a hidden side effect of `describeCommunityFailure`.
- **Decision**: `handleCommunityMutationError(error, store)` is the single trigger. Each mutation error handler calls it before computing the user-facing message, and `describeCommunityFailure` stays pure. Call sites:
  - `post-editor-page`: publish and attachment upload.
  - `community-page`: forum create or edit, and archive or restore.
  - `cohort-moderators.store`: assign and revoke.
  - `moderation-page`: hide, restore and dismiss decisions.
  - `report-button`: report.
  - `thread-page`: edit, delete, moderate, comment, answer, accept, vote and attachment upload or delete.
- **Excluded on purpose**: GET and `'load'` failures. The backend `CommunityReadOnlyInterceptor` only answers 409 on POST, PUT, PATCH and DELETE, so a read never carries that problem.
- **Trade-offs**: Every new mutation must remember the call; the required `store` argument and one spec per site keep that visible, instead of a hidden side effect inside the message helper.

---

## 4. Traceability Matrix

| Specification                           | Source File                                                                                                      | Test Suite / Spec                              | Status   |
| :-------------------------------------- | :--------------------------------------------------------------------------------------------------------------- | :--------------------------------------------- | :------- |
| **S1** (Store read-only computation)    | [community.store.ts](src/app/features/community/data-access/community.store.ts)                                  | `community.store.spec.ts`                      | Complete |
| **S2** (Permission suppression)         | [community.store.ts](src/app/features/community/data-access/community.store.ts)                                  | `community.store.spec.ts`                      | Complete |
| **S3** (Error helpers & 409 detection)  | [community.errors.ts](src/app/features/community/data-access/community.errors.ts)                                | `community.errors.spec.ts`                     | Complete |
| **ADR-3** (Post editor publish)         | [post-editor-page.component.ts](src/app/features/community/pages/post-editor-page/post-editor-page.component.ts) | `post-editor-page.component.spec.ts`           | Complete |
| **ADR-3** (Forum create, edit, archive) | [community-page.component.ts](src/app/features/community/pages/community-page/community-page.component.ts)       | `community-page.component.spec.ts`             | Complete |
| **ADR-3** (Moderator assign, revoke)    | [cohort-moderators.store.ts](src/app/features/community/data-access/cohort-moderators.store.ts)                  | `cohort-moderators.store.spec.ts`              | Complete |
| **ADR-3** (Moderation decisions)        | [moderation-page.component.ts](src/app/features/community/pages/moderation-page/moderation-page.component.ts)    | `moderation-page.component.spec.ts`            | Complete |
| **ADR-3** (Report)                      | [report-button.component.ts](src/app/features/community/ui/report-button/report-button.component.ts)             | `report-button.component.spec.ts`              | Complete |
| **ADR-3** (Thread mutations)            | [thread-page.component.ts](src/app/features/community/pages/thread-page/thread-page.component.ts)                | `thread-page.component.spec.ts`                | Complete |
| **S4** (Guard access verification)      | [community-access.guard.ts](src/app/features/community/data-access/community-access.guard.ts)                    | `community-access.guard.spec.ts`               | Complete |
| **S5** (Accessible notice banner)       | [community-page.component.html](src/app/features/community/pages/community-page/community-page.component.html)   | `community-page.component.spec.ts`             | Complete |
| **S6** (Primary CTA conditioning)       | [community-page.component.html](src/app/features/community/pages/community-page/community-page.component.html)   | `community-page.component.spec.ts`             | Complete |
| **S7** (Contextual help coexistence)    | [community-page.component.html](src/app/features/community/pages/community-page/community-page.component.html)   | `community-page.component.spec.ts`             | Complete |
| **S8** (UI Kit & Tokens compliance)     | [community-page.component.css](src/app/features/community/pages/community-page/community-page.component.css)     | `npm run check:ui-kit`, `npm run check:tokens` | Complete |
| **S9** (i18n translation keys)          | `src/assets/i18n/{es,en}.json`                                                                                   | `dictionaries.spec.ts`                         | Complete |
