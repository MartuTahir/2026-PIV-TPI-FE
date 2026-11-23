# Organization GitHub integration in the Backoffice

## Product behavior

`/o/:slug/admin/settings` manages one GitHub App installation for the organization of the trusted
session, inside the existing settings screen and at the place the former global GitHub fieldset
occupied. There is no dedicated `/admin/git-integration` route or menu entry. A person with the
organization Git grant sees only that fieldset; a person with the SYS write sees the full settings
screen, including the Git fieldset when they also hold the Git grant.

The screen never asks for or sends an institutional UUID. The organization comes from the session
cookie validated by the gateway (`X-Organization-Id`); the person only sees the GitHub login that
the backend resolved. A person with `backoffice.git.write` enters the settings screen without
`users.users.write`, `openBackoffice` or `manageSystemSettings`; every other `/admin` screen keeps
its own gate, and the SYS write still owns every non-Git section.

- Loading announces progress and disables linking.
- A 404 from the GET means no installation yet and enables linking.
- Other GET errors show a safe inline message with explicit retry and disable linking.
- A saved installation shows its canonical GitHub login in a disabled, labeled kit input.
  ACTIVE and enabled is connected; ACTIVE and disabled is disabled; other statuses need attention.
  Whenever the GET returns an installation with an organization, the fieldset keeps that canonical
  login and its state visible but offers no link or relaunch button, including a disabled or
  inactive installation.
- Linking starts a new installation and is offered only when the GET answered 404 (never
  configured). The POST always sends the relative `return_path` of this screen and no organization
  id. The slug is dynamic: it comes from `organizationContext.slug()` of the validated session,
  URL-encoded into `/o/<slug>/admin/settings`; when the slug is absent, linking stops with the
  generic start error instead of guessing `/o/tup`. Backoffice accepts only
  `^/o/[a-z0-9][a-z0-9-]{0,62}/admin/settings$` (no host, query, fragment, traversal or encoded
  segment), persists the path with the flow and redirects there under the configured frontend
  origin after the callback. A static `/o/tup` or the slug of another session is impossible.
- A 409 from the POST means a pending installation already exists for this organization. The
  API's known pending `detail` maps to the reactive
  `admin.settings.organizationGit.pendingInstallation` key, which exists in the Spanish, English
  and Portuguese dictionaries and follows the selected language without repeating the POST. Any
  other 409, including an unknown `detail`, falls back to the translated generic start error and
  never renders the raw backend detail; a 409 without a detail and a 403 keep their translated
  fallbacks too. The page and its spec cover this fallback, and the focused run below validates it.
- The browser opens the returned HTTPS authorization URL in the same tab, only for
  `github.com`/`www.github.com` without credentials. Unsafe schemes or hosts are rejected.
- The callback query is feedback only. It never writes canonical organization or status; every
  callback reloads the GET, maps unknown results to a failure, and removes only `result` with
  history replacement while preserving unrelated query parameters. A completed installation says
  «La organización de GitHub fue vinculada correctamente.» in Spanish, with the equivalent text in
  English and Portuguese, instead of a vague status update.
- The front does not redirect a valid callback arrival to login. A session cookie is host-scoped,
  so opening the flow on `localhost` and returning on `127.0.0.1` loses the session outside this
  screen; that is a deployment host configuration, not a frontend auth change. The shell keeps
  an anonymous callback deep link long enough for session hydration instead of discarding it.
- Changing the organization session drops the previous feedback at once and re-reads the
  installation. A response without `organization_id`, or whose UUID belongs to another tenant, is
  rejected (fail closed); an installation started in A is ignored if the session becomes B.
- The Users platform-wide git-link switch is not reachable in this frontend. The platform-only
  plumbing exists — the `managePlatformGitLinkSettings` capability
  (`users.platform-settings.write`) gates the `GitLinkSettingsService` read and write of
  `GET/PUT /api/users/admin/settings/git-link`, and the form keeps a branch for the switch — but no
  route mounts a platform surface for it. The only route that renders `SystemSettingsPageComponent`
  is the institutional `/o/:slug/admin/settings`, and the switch is nested under the non-platform
  `showSystemSettings()` gate, so both conditions cannot hold. Its availability is neither proven
  nor provided by this change; mounting it on a platform surface is separate owner work. An
  organization session still never calls `GET/PUT /api/users/admin/settings/git-link`, and Users
  keeps that setting and its backend policy untouched.

## Endpoint evidence

The contract was verified read-only in the Backoffice source, not inferred from a previous frontend
confirmation. The reference is [PR #299](https://github.com/2026-P4-BE/tpi-backoffice/pull/299),
rechecked through the GitHub API on 2026-10-30 at its current head
[`95c6435b`](https://github.com/2026-P4-BE/tpi-backoffice/commit/95c6435b749b8b04d735baa41c46bb770abfddf5)
(the feature commit `51cd8d` plus the develop merge and two follow-up fixes). The PR is OPEN with
`mergeable_state=dirty`: its `V155__organization_git_integration.sql` still collides with develop's
`V155__reporting_ingestion_failure.sql`, so it is not deployed or merged. The frontend declaration
is `API.adminOrganizationGitIntegration` in `src/app/core/config/api.config.ts`.

| Operation               | Contract                                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read installation       | `GET /api/backoffice/git-integrations/organization-repository`, person session, 404 if never configured or no organization context                               |
| Start installation      | `POST /api/backoffice/git-integrations/organization-repository/installations`, body `{ "return_path": "/o/<slug>/admin/settings" }`, 201                         |
| Start response          | `authorization_url`, `expires_at`                                                                                                                                |
| Administrative response | `provider`, `organization` (GitHub login), `organization_id` (institutional UUID), `api_base_url`, `installation_id`, `enabled`, `status`, `updated_at`          |
| M2M (not called)        | `GET .../organization-repository/resolved?organization_id=<uuid>`, audience `backoffice-service`, scope `backoffice.git.organization-repository.read`            |
| Public callback         | `GET /api/backoffice/public/git-integrations/github/callback` with `state`, optional `installation_id` and `setup_action`; the tenant comes from the stored flow |

Source references at `95c6435b`:

- [`GitIntegrationController.java`](https://github.com/2026-P4-BE/tpi-backoffice/blob/95c6435b749b8b04d735baa41c46bb770abfddf5/src/main/java/ar/edu/utn/frc/tup/p4/administration/controllers/GitIntegrationController.java#L38-L117)
  defines the private `organization-repository` path, `POST /installations`, `GET`, `PUT` and the
  M2M `GET /resolved` with mandatory `organization_id`.
- [`GitIntegrationCallbackController.java`](https://github.com/2026-P4-BE/tpi-backoffice/blob/95c6435b749b8b04d735baa41c46bb770abfddf5/src/main/java/ar/edu/utn/frc/tup/p4/administration/controllers/GitIntegrationCallbackController.java#L36-L82)
  keeps the public callback path already present in develop and resolves the tenant only from the
  persisted flow.
- [`GitIntegrationResponseDto.java`](https://github.com/2026-P4-BE/tpi-backoffice/blob/95c6435b749b8b04d735baa41c46bb770abfddf5/src/main/java/ar/edu/utn/frc/tup/p4/administration/dtos/gitintegration/GitIntegrationResponseDto.java#L19-L51)
  and [`ResolvedGitIntegrationDto.java`](https://github.com/2026-P4-BE/tpi-backoffice/blob/95c6435b749b8b04d735baa41c46bb770abfddf5/src/main/java/ar/edu/utn/frc/tup/p4/administration/dtos/gitintegration/ResolvedGitIntegrationDto.java#L19-L40)
  carry `organization_id`; `organization` is the GitHub login, not the institutional UUID.
- [`GitInstallationFlowService.java`](https://github.com/2026-P4-BE/tpi-backoffice/blob/95c6435b749b8b04d735baa41c46bb770abfddf5/src/main/java/ar/edu/utn/frc/tup/p4/administration/services/impl/GitInstallationFlowService.java#L37-L110)
  holds the pending `409` detail (`There is already a pending installation for this organization`)
  and the strict `/o/<slug>/admin/settings` allowlist.
- [`V155__organization_git_integration.sql`](https://github.com/2026-P4-BE/tpi-backoffice/blob/95c6435b749b8b04d735baa41c46bb770abfddf5/src/main/resources/db/migration/V155__organization_git_integration.sql#L14-L95)
  enforces `organization_id NOT NULL`, one row per organization, unique installation and one
  pending flow per tenant.
- [`BackofficePermissions.java`](https://github.com/2026-P4-BE/tpi-backoffice/blob/95c6435b749b8b04d735baa41c46bb770abfddf5/src/main/java/ar/edu/utn/frc/tup/p4/configs/security/BackofficePermissions.java#L71)
  and [`SecurityExpressions.java`](https://github.com/2026-P4-BE/tpi-backoffice/blob/95c6435b749b8b04d735baa41c46bb770abfddf5/src/main/java/ar/edu/utn/frc/tup/p4/configs/security/SecurityExpressions.java#L35-L36)
  define `backoffice.git.write` and the M2M `MS` + scope expression.
- The Backoffice operational guide
  [`guia-operativa-git-integration.md`](https://github.com/2026-P4-BE/tpi-backoffice/blob/95c6435b749b8b04d735baa41c46bb770abfddf5/docs/sprint03/guia-operativa-git-integration.md)
  documents the same paths, the unchanged Setup URL, the manual legacy-row transfer and the
  operational gates that remain pending.

The callback path is unchanged because develop already mounts
`/api/backoffice/public/git-integrations/github/callback`; only the private administrative path
changes from `global-repository` to `organization-repository`. Shared HTTP interceptors convert
snake_case responses to camelCase frontend models. Reads use `httpResource`; the POST uses an
event-driven Observable. Both suppress automatic global error toasts because the screen handles
their failures, including the expected empty-state 404.

The frontend never calls the M2M-only `/resolved` endpoint, verifier endpoints, the public callback
itself, or any course endpoint. It does not expose installation IDs, state tokens, provider API URLs
or backend wire statuses in the interface.

## Permissions

- Capability `manageOrganizationGit` maps to the organization permission `backoffice.git.write`.
  It is not in `PLATFORM_CAPABILITIES`: a platform session without an organization never receives
  it.
- The capability follows the permission snapshot only; there is no role fallback. The catalogue
  and Users work grants the code to the ADMIN and ORG_ADMIN packs; a platform account without an
  organization never receives it, and no platform bypass is added.
- `backofficeEntryGuard` opens `/admin` for `openBackoffice` or, on the exact settings route, for
  `openSystemSettings` (SYS write or organization Git grant). It never opens another Backoffice
  child or another permission.
- `openSystemSettings` enters the settings screen. `manageSystemSettings` decides whether the SYS
  sections are visible and writable; `manageOrganizationGit` decides whether the Git fieldset is
  visible. A Git-only session makes no SYS or trusted-device requests.
- The Users git-link switch uses the separate platform capability
  `managePlatformGitLinkSettings` (`users.platform-settings.write`). It is platform-only, has no
  role fallback, and gates both the read resource and the write. It is not reachable in this
  frontend: the only mounted screen is the institutional `/o/:slug/admin/settings`, whose
  `showSystemSettings` is a non-platform gate, and no platform route renders that page. The
  institutional screen therefore never queries it, and this change neither proves nor provides the
  switch's availability.

Two different authorities are involved and must not be conflated. The person permission
`backoffice.git.write` (organization scope, ADMIN/ORG_ADMIN packs) gates the administrative GET,
POST and PUT. The M2M service scope `backoffice.git.organization-repository.read` (role `MS` plus
audience `backoffice-service`) gates only the `/resolved` call Prácticos makes. The frontend never
holds or calls the M2M scope.

## Route guard

`backofficeEntryGuard` derives the settings exception only from the matched router `segments`
(`segments.length === 2 && segments[0].path === 'admin' && segments[1].path === 'settings'),
never by re-parsing `router.currentNavigation()?.finalUrl` (commit
[`0fdd4f3a3`](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/commit/0fdd4f3a33f444041f751d24ccfb50b2bc6fb0f6)).
The rule is unchanged: only `/o/:slug/admin/settings`is opened by the Git grant, never another`/admin` child. The real-router specs cover A/B slugs, deeper admin paths and a platform session
without organization, and pass in the focused run below.

## Operational prerequisite and rollout order

Backoffice must configure the frontend origin used by the callback, and the GitHub App, callback
and verification grant must be operational. The callback path is already
`/api/backoffice/public/git-integrations/github/callback` in develop, so the Setup URL does not
change for this contract; only the private administrative path changes. This task changes no
deployment configuration and performs no real installation or mutating calls to deployed services.

The coordinated rollout is a dependency chain, not a frontend-only change:

1. Users and Compose publish the organization scope
   `backoffice.git.organization-repository.read` and move `backoffice.git.write` to the
   ADMIN/ORG_ADMIN packs **in place**, without rotating client secrets or recreating service
   clients. The platform-only Users git-link policy is untouched.
2. Backoffice merges develop first and renumbers its `V155` migration (develop already has a
   different `V155`), then deploys the schema, the new administrative path and the resolver.
   Databases start empty on the new platform; the approved legacy installation is handled by the
   documented operator step below, not by Flyway.
3. The approved legacy row transfer is an explicit, guarded SQL operation after `V155`, limited to
   `organization='Plataforma-Unificada-TPI' AND installation_id=176609885 AND
scope='GLOBAL_REPOSITORY'` and TUP `00000000-0000-4000-8000-000000000001`. It was **not
   executed** in this work; unknown or extra legacy rows stay archived and must not be assigned to
   TUP. Legacy pending flows are not marked consumed and cannot fake success; they expire or are
   restarted.
4. Prácticos consumes the resolver with an explicit `organization_id` and rejects another tenant;
   it must not keep a global singleton fallback. Its deployment follows the Backoffice contract.
5. The frontend deploys after the Backoffice path exists, so an older backend is never paired with
   a consumer that calls `organization-repository` as a stable state.

No secret rotation, GitHub App replacement, Vault change, production database write or deployment
is part of this task. The Setup URL update is not needed; if a deployment later changes it, the App
owner does it explicitly in the rollout window, not a worker.

## Design and verification scope

The original global GitHub fieldset of `/admin/settings` is the visual authority: the same
`GenericInput`, `GenericBadge`, `GenericCallout`, `GenericButton` and `GenericSpinner` are reused
in its original place between the organization and repository-linking groups. No new kit
component, dependency, token, baseline or overlay is required; the text status is independent of
colour and every label exists in Spanish, English and Portuguese.

Source review covers fieldset naming, labeled canonical data, kit keyboard controls, live callouts,
loading busy state, wrapping layout and translated recovery guidance. Rendered contrast, a real
screen reader, 200 % zoom and an end-to-end installation are separate gates; jsdom tests do not
establish them. No `ng build` command is run.

## Verification results

This candidate (committed on top of `0fdd4f3a3`) ran the nine focused specs in one Vitest process
under `systemd-run --user --scope -p MemoryMax=8G -p MemorySwapMax=2G -p CPUQuota=200%`, with
`VITEST_MAX_WORKERS=1` and `NODE_OPTIONS=--max-old-space-size=3072`:

- **9 files, 553 tests passed, exit 0** (started 2026-10-30T11:14:47Z, finished 2026-10-30T11:17:56Z).
- Specs: dictionaries, permissions service, navigation, authenticated-shell routes, admin routes,
  system-settings help topics, organization Git service, trusted-devices service and system
  settings page.
- The first run of the same nine specs exited 1 with 3 failures, all from two test-helper fixtures,
  not production code: `navigation.spec.ts` treated `manageOrganizationGit` as Backoffice access,
  and `authenticated-shell.routes.spec.ts` turned an explicit `null` organization into `org-a`.
  Both helpers were corrected and the rerun passed; the failed run's stdout, stderr and exit code
  are kept under
  `/home/kron/orca/plans/organization-git-evidence/pr1829-review/final-validation/`.
- Earlier `tsc --noEmit` (app and spec) and `check:fast` runs exited 0 on the pre-guard candidate;
  they were not repeated here.

No `ng build` / `npm run build`, no full test suite, no real browser, no GitHub App installation
and no cross-repository E2E were run. Those remain independent gates; jsdom tests are not browser
or end-to-end evidence. The single final `npm run verify` on the committed source candidate
`27cced678` exited 0; the documentation correction committed afterwards changes no source file.

## Pending gates

None of the following is claimed as done, and a mock or jsdom response does not replace it:

- The single final `npm run verify` on the documentation-corrected HEAD, run after this change is
  committed and the tree is clean.
- A real browser A/B walk with two organizations: ADMIN A manages only A, ADMIN B only B,
  STUDENT/PROFESSOR/GESTOR are rejected, a platform session gets no institutional access, session
  changes clear A before B, and no institutional screen calls the Users git-link endpoint.
- The cross-repository circuit Backoffice + Users/Compose + Prácticos through the real gateway,
  including the resolver scope/audience, two tenants, provisioning/tokens/jobs and the callback
  host/session behavior.
- Rendered contrast, keyboard-only navigation, screen reader, 200 % zoom and reduced motion.
- A fresh independent audit after the final verify succeeds, on the exact HEAD.
- Backoffice PR #299 merge/renumber and deployment; this frontend depends on that contract but
  does not prove it.

## Settings restoration

The user-requested remediation removed the dedicated `/admin/git-integration` page, its route,
its catalog entry and its presentational panel. The organization GitHub fieldset now lives in
`/o/:slug/admin/settings` at its original position and appearance; the current
`admin.routes.ts` has no dedicated Git route, and the source keeps the fieldset between the
organization and repository-linking groups. The Users platform switch keeps its platform-only
`managePlatformGitLinkSettings` gate, but no platform route mounts the settings page and the switch
is nested under the non-platform SYS gate, so it is not reachable here; an institutional session
never requests the Users git-link endpoint. Its availability is not claimed. Focused
verification evidence lives under
`/home/kron/orca/plans/organization-git-evidence/restore-settings/frontend/`.
