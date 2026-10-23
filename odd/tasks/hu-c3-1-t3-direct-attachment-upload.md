# HU-C3.1-T3 — Direct upload of community post attachments

## Status and repository baseline

- Base: `origin/develop` at `69ef23eb1` (updated before creating this task branch).
- Work branch: `feature/hu-c3-1-t3-attachment-upload`.
- Backend contract: tpi-community PR #92, `POST /community/posts/{postId}/attachments/upload-url`, raw Garage `PUT`, then `POST /community/posts/{postId}/attachments` confirmation.
- Existing frontend capabilities: post creation, thread detail, attachment listing/download/delete, UI kit generic components and shared token styles.
- UI/design guidance reviewed: repository `AGENTS.md`, `docs/design/SKILL.md`, accessibility, Nielsen, UI standardization, UI review, UI kit README/AGENTS, and `docs-community/FRONTEND.md` sections 4 and 6 from the backend documentation checkout.
- SkillHub MCP discovery returned no available SkillHub tool in this environment.

## Product behavior

1. The post editor accepts files with click or keyboard operation through the institutional file picker, and places the attachment area inside the centered question form.
2. The thread lets the post author add files below the post text and before the action row, subject to the same post/community permissions as existing author attachment actions.
3. Accepted files are limited to the backend extensions and 5 MiB (`5 * 1024 * 1024`) per file. Invalid selections produce translated, per-file text errors and never call the upload-url endpoint. Correcting/removing a file recomputes its state so resolved errors disappear.
4. The post is created before uploading editor selections. If attachment upload/confirmation fails after post creation, keep the created post id and remaining file states so retrying attachments does not create a duplicate post.
5. For each valid file, request an upload URL through `CommunityService`/`HttpGenericService`, transfer the raw `File` to the signed URL without application credentials or interceptor, and confirm through `CommunityService`. The PUT `Content-Type` must exactly match the signed response. A transfer failure is shown against that file; a confirmation failure remains retryable without pretending the attachment exists.
6. Show one institutional `GenericProgress` for each active file and translated status/error text. Success refreshes the post attachment list. The page closes only its own transient toast on navigation, except a success toast explicitly announcing the navigation destination.
7. Use only `@2026-p4-fe/ui` components and project tokens for the UI. Do not add native controls, hand-built kit components, literal colors, typography, or spacing.

## Backend contract mapping

- Upload URL request: `{ filename, contentType, size }` (case-converter serializes the request to snake_case).
- Upload URL response: `{ uploadId, uploadUrl, contentType, expiresAt }`.
- Raw transfer: signed URL, `PUT`, body is the original `File`, `Content-Type` is the signed `contentType`, and credentials are omitted.
- Confirmation request: `{ uploadId, filename }`.
- Limits from backend contract: `.java`, `.sql`, `.txt`, `.pdf`, `.json`, `.zip`, `.png`, `.jpg`; 5 MiB each; up to 10 attachments per post.
- The feature must never send cookies or Authorization to Garage. Signed URL retrieval and confirmation remain authenticated feature API calls.

## TDD implementation sequence (RED → GREEN)

- [x] **S1 — Models and client validation:** add typed upload-url/confirm models, accepted extensions/size constants, and a pure validation/state reducer. Tests cover valid `.java`/`.png`, 5 MiB boundary, 6 MiB rejection, unsupported type, resolved errors, retryable failure and max attachment count.
- [x] **S2 — Service boundary:** add upload-url and confirmation endpoint methods and request/security/progress tests. Use a raw `XMLHttpRequest` transfer adapter to expose real upload progress; it sets `withCredentials = false`, rejects same-origin upload targets, omits Authorization/cookies, sends only the file body and exact signed content type, and bypasses `HttpGenericService` for Garage.
- [x] **S3 — Reusable attachment picker/presenter:** implement UI-kit file selection, per-file progress, translated error text, and tooltip-wrapped remove action. Tests cover kit modal configuration, confirmation, progress/error rendering and retry visibility. **Known kit gap:** `GenericFileModal` exposes neither localized size rejection nor rejected-file output; issue [ui-kit#206](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/206) tracks that API improvement, while the required 5 MiB kit guard remains enabled.
- [x] **S4 — Editor integration:** publish the post first, preserve its id if upload fails, then upload/confirm files; tests cover upload after creation, success, failure, 6 MiB rejected before backend calls and retry without duplicate post creation.
- [x] **S5 — Thread integration:** render the picker only for the authorized author below the post body and before actions, upload against the existing post, refresh attachment state on confirmation, and cover permission/error/success/retry cases.
- [ ] **S6 — Localization and verification:** matching `community.*` keys were added to `es.json` and `en.json`; focused specs, `check:fast`, tokens, UI kit checks, module review, PR-diff review, UI-kit showcase and `npm run verify` passed. The visual browser matrix and axe/screen-reader checks could not run because this environment has no available browser surface. The backend e2e additionally depends on PR #92 and bucket setup.

## Verification matrix

- Unit: extension and size validation (normal, boundary 5 MiB, 6 MiB, unsupported extension), state transitions (invalid → corrected, failed → retry, removed), upload adapter privacy/headers/progress, service request contracts.
- Integration: editor creates before upload and does not duplicate on retry; thread author upload refreshes attachment list; non-author/read-only/locked cases cannot upload; no Garage request is made for invalid input.
- Regression/smoke: existing attachment download/delete and post editor/thread behavior remain intact; `.java` and `.png` can be attached; oversized file never reaches backend.
- Visual/accessibility: UI kit showcase and prototype alignment; light/dark × arcade/sober; 320 px, keyboard-only, screen reader status, focus, zoom, axe; Impeccable accessibility audit and Nielsen scores documented for the PR.
- Gates: `npm run check:fast`, `npm run check:tokens`, `npm run check:ui-kit`, feature UI review report dated `2026-10-22`, `npm run ui:review:pr`, `npm run verify` with `NODE_OPTIONS=--max-old-space-size=8192`. Never run `ng build` locally.

## Quality-gate and visual audit record

- `check:fast`, `check:tokens` and `check:ui-kit`: passed after the implementation and issue reference were added.
- `ui:review` report: `docs/skills/ui-review/reports/community-2026-10-22.md`; no findings on changed files. One legacy UI-070 suggestion remains in the untouched moderation page.
- `ui:review:pr`: no blockers or suggestions on changed lines.
- UI-kit showcase: compiled and served successfully; automated warnings were unrelated to this feature. No GUI/browser surface is available in this environment, so visual checks across arcade/sober and light/dark, 320 px/200%, keyboard interaction and axe were not performed and are not claimed as passed.
- Nielsen heuristic desk review (0 = not met, 4 = fully met from source inspection; visual confirmation remains pending): visibility of system status 3/4 (per-file progress and textual completion/error states); match to real world 4/4 (translated, actionable upload errors); user control/freedom 3/4 (remove and retry); consistency/standards 4/4 (UI-kit components and established post/thread patterns); error prevention 3/4 (client type/size/count checks before requesting signed URL); recognition rather than recall 4/4 (each file carries its own status); flexibility/efficiency 3/4 (multi-file picker and retry); aesthetic/minimal design 3/4 (reuses existing layouts, needs visual matrix); help users recognize/recover 3/4 (clear translated per-file messages); help/documentation 2/4 (no extra help copy; file constraints are conveyed inline). These are preliminary source-based scores, not a substitute for the required Impeccable/browser audit.
- `npm run verify` with `NODE_OPTIONS=--max-old-space-size=8192`: passed (1,226 test files; 18,155 passed, 1 expected failure, 3 todo; exit code 0). Lint reported 108 warnings in existing files and no errors; Angular emitted unrelated existing template diagnostics and the DOM test environment logged unsupported canvas/navigation APIs.

## Resolved transport decision

The requester chose direct XHR for the signed transfer so `GenericProgress` can report real per-file bytes transferred. This explicitly supersedes the initial `fetch` transport wording while preserving the security contract: XHR is created by the feature upload adapter, credentials remain disabled, no Authorization header is set, and the signed URL never traverses the authenticated HTTP client/interceptors.

## Code review findings and resolutions (PR #1073)

1. **Editor attachment retry blockage (Fixed)**: `PostEditorComponent.onSubmit` now filters only `item.status === 'invalid'` instead of checking `item.errorKey !== null`. Failed items remain retryable when clicking "Reintentar archivos adjuntos" without getting blocked by the form guard.
2. **Granular error classification (Fixed)**: Implemented `classifyAttachmentUploadError` mapping HTTP 403, 409, 413, and 415 to specific non-retryable error keys and disabling retry for those files.
3. **Editable post form post-creation (Fixed)**: Form fields (`title`, `content`, `tags`, `forumId`, `challengeId`, and type switcher) are disabled via `isFormDisabled` when `postAlreadyCreated` is true. Notice copy updated in `es.json` and `en.json`.
4. **Lifecycle management with takeUntilDestroyed (Fixed)**: Added `takeUntilDestroyed(this.destroyRef)` to `createPost` and `uploadAttachment` in `PostEditorPageComponent`.
5. **Thread HIDDEN post status (Fixed)**: Added `HIDDEN` to `PostStatus` and excluded it from `canUploadAttachments` and `canReply` in `ThreadPageComponent`.
6. **Required headers support (Fixed)**: `AttachmentUploadUrl.requiredHeaders` is mapped and forwarded to `CommunityService.uploadAttachmentBytes` to properly sign transfers.
7. **Constants consistency (Fixed)**: Replaced hardcoded limits with `COMMUNITY_ATTACHMENT_MAX_COUNT` and `COMMUNITY_ATTACHMENT_MAX_BYTES`.
