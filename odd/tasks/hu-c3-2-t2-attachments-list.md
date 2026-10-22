# HU-C3.2-T2 (frontend) — Attachment List with Download and Delete (#9627)

Rama `feature/hu-c3-2-t2-post-attachments`, base `origin/develop` + PR #9610 thread view. Tarea Taiga: ref 9627 (US 9621, EPC3 9619).

## Objective

Implement the attachment list presentational component (`PostAttachmentsComponent`) and container integration inside `ThreadPageComponent`, allowing users to view, preview image thumbnails, download attachments with pre-signed URLs, and author-only deletion with confirmation via `GenericConfirmModal`, in strict adherence to D16 (UI kit rule), WCAG 2.2 AA accessibility, and UX prototype specifications (§6.1).

## Scope

- **IN**:
  - `PostAttachment` & `AttachmentDownloadUrl` models in `src/app/features/community/data-access/community.models.ts` matching backend `tpi-community` contracts (`PostAttachmentResponse`, `DownloadUrlResponseDto`).
  - `CommunityService` methods in `src/app/features/community/data-access/community.service.ts`:
    - `getAttachmentDownloadUrl(attachmentId: string): Observable<AttachmentDownloadUrl>` (`GET /api/community/attachments/{attachmentId}/download-url`)
    - `deleteAttachment(attachmentId: string): Observable<void>` (`DELETE /api/community/attachments/{attachmentId}`)
  - Presentational component `PostAttachmentsComponent` in `src/app/features/community/ui/post-attachments/`:
    - Selector `app-post-attachments`
    - Standalone, `ChangeDetectionStrategy.OnPush`, signal inputs (`input()`, `output()`)
    - Layout: Reddit-style (§6.1), positioned below the question body text and above the footer actions row
    - List of attachment rows with subtle surface tokens (`--bg-surface-elevated` or `--bg-subtle`, `--border-subtle`), without colored left border or tinted backgrounds
    - File icon by type (`generic-icon` for pdf, scroll/folder for code/text/archives)
    - Image thumbnails for `.png` and `.jpg` with `--radius-card`
    - Download action via button with `genericButton variant="link" size="sm"`
    - Author-only delete action via icon button with `genericButton variant="ghost" size="sm"` wrapped in `generic-tooltip`
    - Delete confirmation using `GenericConfirmModal` (destructive, blocking alertdialog)
  - Container integration in `ThreadPageComponent`:
    - Integration of `<app-post-attachments>` passing post attachments, current user id, read-only status, and locked status
    - Orchestration of download: request pre-signed URL and trigger browser download
    - Orchestration of deletion: call delete endpoint, optimistically/reactively remove attachment from state, announce feedback via toast
  - i18n dictionary keys for both `es.json` and `en.json` (verified via `dictionaries.spec.ts`)
  - Unit tests with Vitest covering component rendering, image thumbnail, author permissions, download emit, delete modal confirmation, service HTTP calls, and thread integration.
- **OUT**:
  - Attachment upload modal and Garage direct S3 upload flow (HU-C3.1).
  - Attachments on answers/comments (backend schema links attachments only to posts).

## Acceptance Criteria

- **CA1 (Presentation & Layout):** The attachment list renders inside the question article, below the markdown content and before the footer actions row. Each item displays file name, formatted size (Bytes, KB, MB), and appropriate file type icon or image thumbnail.
- **CA2 (Image Thumbnails):** Image attachments (`.png`, `.jpg`, `.jpeg`, MIME `image/*`) fetch a signed URL to display an inline preview thumbnail styled with `--radius-card` (or token equivalent) with fallback to icon on load failure.
- **CA3 (Download Action):** Clicking "Descargar" requests the signed download URL from `GET /api/community/attachments/{id}/download-url` and triggers the file download. If the request fails, a danger toast notifies the user.
- **CA4 (Author-Only Deletion):** The delete button is rendered ONLY if the current authenticated user matches the attachment's `uploadedByUserId`, and neither the community is `isReadOnly` nor the post is `LOCKED`.
- **CA5 (Deletion Confirmation):** Clicking the delete button opens a `GenericConfirmModal` with `destructive` mode, explicit title, and message. Confirming executes `DELETE /api/community/attachments/{id}`; canceling closes the modal without changes.
- **CA6 (State & Feedback on Delete):** Successful deletion removes the attachment from the displayed post attachments list and emits/shows a success toast (`community.thread.attachments.deleteSuccess`).
- **CA7 (UI Kit & Design Tokens Compliance):** Strictly consumes `@2026-p4-fe/ui` components (`GenericButton`, `GenericButtonStyle`, `GenericIcon`, `GenericTooltip`, `GenericConfirmModal`). No hardcoded colors, literal font sizes, or inline native controls without directives.
- **CA8 (Accessibility WCAG 2.2 AA):** All interactive elements are keyboard focusable with visible focus rings. Tooltip announces action on focus/hover. Confirm modal handles initial focus on cancel and traps focus.
- **CA9 (i18n):** All labels, tooltips, dialog texts, and toasts use the `t` pipe or `I18nPort` with keys in `src/assets/i18n/es.json` and `en.json` passing `dictionaries.spec.ts`.

## TDD Plan (RED → GREEN)

- [x] **T1:** Models & Service (RED → GREEN): Add `PostAttachment` and `AttachmentDownloadUrl` in `community.models.ts`. Add `getAttachmentDownloadUrl` and `deleteAttachment` in `community.service.ts` with comprehensive unit tests in `community.service.spec.ts`.
- [x] **T2:** i18n Dictionaries (RED → GREEN): Add all attachment-related keys under `community.thread.attachments.*` in `es.json` and `en.json`. Validate with `dictionaries.spec.ts`.
- [x] **T3:** Presentational Component `PostAttachmentsComponent` (RED → GREEN): Create component with template, CSS, and specs covering:
  - Rendering attachment list with name, size, type icon
  - Rendering thumbnail for image attachments
  - Author-only visibility of delete button
  - Download output trigger
  - Delete confirm modal trigger and output emission
- [x] **T4:** Integration in `ThreadPageComponent` (RED → GREEN): Connect `app-post-attachments` into `thread-page.component.html`. Implement `onDownloadAttachment` and `onDeleteAttachment` with state updating and toast feedback. Add integration tests in `thread-page.component.spec.ts`.
- [x] **T5:** Verification & Quality Gates: Run `check:fast`, `check:tokens`, `check:ui-kit`, `ng test`, and verify UI review rules.
