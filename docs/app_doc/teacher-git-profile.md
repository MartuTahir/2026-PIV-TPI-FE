# Teacher Git credentials in the profile

Status: frontend implementation against contract v1 (`2026-11-01_teacher-git-profile-contract-v1.md`).
The backend routes are new and may not be deployed yet; the frontend never falls back to mocks.
Expiration is immutable after issuance: only the credential `expiresAt` is nullable, while the
bootstrap expiry stays required and finite.

## Product surface

- Screen: `/o/:slug/profile/git-credentials`, organization-scoped, reached from the account menu
  item **Mis credenciales de Git** immediately after **Mis keys de IA**.
- Creation stays in the existing **Clonar** drawer of
  `/o/:slug/challenges/practical/edit/:challenge_id`: name (`device_label`), permissions,
  optional group, and the one-time expiration selection. The profile never creates a credential
  and never reveals, copies or regenerates a secret.
- In the clone drawer, the searchable group selector queries the server as the teacher types.
  When there is no exact match, choose **Crear grupo «name»** with Enter or a click; creation
  selects the returned group ID without issuing a credential. A failed creation keeps the name,
  offers retry and blocks command generation until retry or an explicit group choice. When results
  span multiple pages, narrow the search to check all matches before creating a group.
- Profile tabs: **Credenciales**, **Grupos** and **Historial**. Credentials use a table with eight
  rows per page; groups and history are paged too.

## Permissions

| Layer    | Capability                         | Catalogue code                                | Legacy role |
| -------- | ---------------------------------- | --------------------------------------------- | ----------- |
| Read     | `viewPersonalGitCredentials`       | `practical-challenge.git-authorization.read`  | PROFESSOR   |
| Mutation | `manageChallengeGitAuthorizations` | `practical-challenge.git-authorization.write` | PROFESSOR   |

The read capability gates the route, the menu entry and every metadata/history read. Mutations
reuse the existing write capability. A platform account (no organization) gets neither. The
backend remains the authority: hiding a control is UX, not authorization.

## Wire mapping

`caseConverterInterceptor` converts JSON bodies to snake_case and responses/errors to camelCase.
Query parameters are **not** converted, so the service writes them in snake_case explicitly.

| Method | Path (under `/api/practical-challenge/git-local`) | Service call          |
| ------ | ------------------------------------------------- | --------------------- |
| GET    | `/authorizations`                                 | `credentialsResource` |
| GET    | `/authorizations/summary`                         | `summaryResource`     |
| GET    | `/authorizations/{id}`                            | `credentialResource`  |
| PATCH  | `/authorizations/{id}`                            | `updateCredential`    |
| PATCH  | `/authorizations/{id}/access-mode`                | `reduceAccess`        |
| DELETE | `/authorizations/{id}` (204)                      | `revokeCredential`    |
| POST   | `/authorizations/revocations`                     | `revokeCredentials`   |
| GET    | `/credential-groups`                              | `groupsResource`      |
| POST   | `/credential-groups` (201)                        | `createGroup`         |
| PATCH  | `/credential-groups/{id}`                         | `renameGroup`         |
| DELETE | `/credential-groups/{id}` (200 result)            | `deleteGroup`         |
| GET    | `/activity`                                       | `activityResource`    |

Models live in `src/app/features/profile/data-access/git-credentials.models.ts`; fixtures of the
exact v1 wire shape live in `git-credentials.contract.fixtures.ts`.

## Expiration

`TeacherGitExpirationSelection` is a strict union in
`teacher-git-authorization.models.ts`:

- `{ mode: 'DAYS', days: 7 | 15 | 30 | 90 | 180 }`: elapsed duration from the successful exchange.
- `{ mode: 'DATE', expiresOn: 'YYYY-MM-DD', timeZone: 'America/Argentina/Buenos_Aires' }`:
  date-only value from the UI-kit datepicker, usable through the end of that local day. The date
  is never shifted with `new Date('YYYY-MM-DD')` or a hard-coded offset.
- `{ mode: 'NEVER' }`: no sibling fields.

Expiration is chosen once. There is no PATCH, renewal or reactivation: metadata and access
reduction preserve the stored expiry. Only the credential `expiresAt` is nullable; the bootstrap
`expiresAt` stays required and finite. `expiresAt: null` renders as **Sin expiración**, never as
an invalid or expired date.

## Status and errors

Status precedence is `REVOKED` (revoked_at set) → `EXPIRED` (finite expires_at in the past) →
`ACTIVE`; a null expiry is always active unless revoked. Group deletion revokes its credentials
and cancels pending bootstraps while keeping history; revoking a group's keys keeps the group.

Errors are translated by stable `code` in `errors.byCode` of both dictionaries. The profile adds
`GIT_CREDENTIAL_GROUP_NAME_CONFLICT`, `GIT_CREDENTIAL_ACCESS_UPGRADE_FORBIDDEN` and
`GIT_CREDENTIAL_INACTIVE`. Backend `detail`/`title` is never rendered.

## Verification

Focused specs:

- `git-credentials.service.spec.ts`: exact verbs, paths, snake_case query/body, real case
  converter, 204 vs 200 semantics, no owner/organization in requests.
- `git-credentials.models.spec.ts`: localized fallback for unknown activity enums.
- `teacher-git-authorization.service.spec.ts`: creation body with group/mode/expiration, DATE
  round-trip, NEVER without siblings, nullable list expiry.
- `profile.routes.spec.ts`: read capability gates the deep link and keeps the organization.
- `permissions.service.spec.ts`: read/write codes, STUDENT denied, platform session denied.
- `topbar.component.spec.ts`: menu item only with the read capability, placed after the AI keys.
- `git-local-clone.component.spec.ts` and `template-authoring-v2-page.component.spec.ts`: searchable
  group selection, explicit creation, pending/error handling and authorization request binding.
- `e2e/git-credentials-profile.spec.ts`: fixture-driven editor-to-clone navigation and group creation;
  these fixtures do not prove the backend exchange or gateway behavior.

## Evidence limits

These focused specs use `HttpTestingController` and the exact contract-v1 fixtures through the real
case converter; they prove the client contract, not a deployed backend. The separate B-owned
browser E2E covers the profile screen and the clone drawer against network fixtures only. No
integrated gateway run or production acceptance is claimed in this document; those depend on the
backend deployment and the coordinator's gates. The inherited `pt.json` key gap in
`dictionaries.spec.ts` observed on the merged base is outside this feature and is not fixed here.
