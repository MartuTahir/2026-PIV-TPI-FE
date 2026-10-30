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
  configured). The POST always sends the relative `return_path` of this screen
  (`/o/<slug>/admin/settings`) and no organization id. Backoffice validates it against the
  configured frontend origin, persists it with the flow and redirects there after the callback; a
  static `/o/tup` or the slug of another session is impossible.
- A 409 from the POST means a pending installation already exists for this organization. The
  API's known pending `detail` maps to the translated, reactive
  `admin.settings.organizationGit.pendingInstallation` message, which follows the selected
  language without repeating the POST; any other 409 `detail` stays as escaped text. A 409
  without a detail falls back to the generic start error, and a 403 keeps the permission message.
  No other backend text is shown.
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
- The Users platform-wide git-link switch is not part of this screen. It remains gated for an
  authorized platform session whose validated snapshot holds `users.platform-settings.write`; an
  organization session never calls `GET/PUT /api/users/admin/settings/git-link`. Users keeps that
  setting and its policy untouched.

## Endpoint evidence

The frozen contract comes from the Backoffice plan and the W1 confirmation recorded for this task.

| Operation               | Contract                                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read installation       | `GET /api/backoffice/git-integrations/organization-repository`, person session, 404 if never configured                                                          |
| Start installation      | `POST /api/backoffice/git-integrations/organization-repository/installations`, body `{ "return_path": "/o/<slug>/admin/settings" }`, 201                         |
| Start response          | `authorization_url`, `expires_at`                                                                                                                                |
| Administrative response | `provider`, `organization` (GitHub login), `organization_id` (institutional UUID), `api_base_url`, `installation_id`, `enabled`, `status`, `updated_at`          |
| M2M (not called)        | `GET .../organization-repository/resolved?organization_id=<uuid>`, audience `backoffice-service`, scope `backoffice.git.organization-repository.read`            |
| Public callback         | `GET /api/backoffice/public/git-integrations/github/callback` with `state`, optional `installation_id` and `setup_action`; the tenant comes from the stored flow |

Shared HTTP interceptors convert snake_case responses to camelCase frontend models. Reads use
`httpResource`; the POST uses an event-driven Observable. Both suppress automatic global error
toasts because the screen handles their failures, including the expected empty-state 404.

The frontend never calls the M2M-only `/resolved` endpoint, verifier endpoints, the public callback
itself, or any course endpoint. It does not expose installation IDs, state tokens, provider API URLs
or backend wire statuses in the interface.

## Permissions

- Capability `manageOrganizationGit` maps to the organization permission `backoffice.git.write`.
  It is not in `PLATFORM_CAPABILITIES`: a platform session without an organization never receives
  it.
- The capability follows the permission snapshot only; there is no role fallback. W2 grants the
  code to the ADMIN/ORG_ADMIN packs.
- `backofficeEntryGuard` opens `/admin` for `openBackoffice` or, on the exact settings route, for
  `openSystemSettings` (SYS write or organization Git grant). It never opens another Backoffice
  child or another permission.
- `openSystemSettings` enters the settings screen. `manageSystemSettings` decides whether the SYS
  sections are visible and writable; `manageOrganizationGit` decides whether the Git fieldset is
  visible. A Git-only session makes no SYS or trusted-device requests.
- The Users git-link switch uses the separate platform capability
  `managePlatformGitLinkSettings` (`users.platform-settings.write`). It is platform-only, has no
  role fallback, and gates both the read resource and the write; the institutional screen never
  queries it.

## Operational prerequisite

Backoffice must configure the frontend origin used by the callback and the GitHub App/callback and
verification grant must be operational. The callback path does not contain `global-repository`, so
the Setup URL does not change for this contract. This task changes no deployment configuration and
performs no real installation or mutating calls to deployed services.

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

Run under `systemd-run --user --scope -p MemoryMax=8G -p MemorySwapMax=2G -p CPUQuota=200%`, one
frontend run at a time, with stdout/stderr and exit code kept under
`/home/kron/orca/plans/organization-git-evidence/W4/implementation/`.

- `npx tsc -p tsconfig.app.json --noEmit`: exit 0.
- `npx tsc -p tsconfig.spec.json --noEmit`: exit 0.
- Focused `npx ng test --no-watch --include=...` over the nine touched specs (permissions,
  navigation, authenticated-shell routes, admin routes, help topics, organization Git service,
  trusted-devices service, settings page, dictionaries): **9 files, 535 tests passed**, exit 0.
- `dictionaries.spec.ts` passes with full `es`/`en`/`pt` parity. Every
  `admin.settings.organizationGit.*` key exists in the three dictionaries and the dedicated
  `admin.organizationGit.*` / `sections.gitIntegration` keys are gone.
- `npm run check:fast`: exit 0 (ESLint, Stylelint, Prettier, UI-kit usage and design tokens).
- `git diff --check`: exit 0.

No `ng build` / `npm run build`, no full `npm run test`, no final `npm run verify`, no real browser
or GitHub App installation. Those are later independent gates.

## Settings restoration

The user-requested remediation removed the dedicated `/admin/git-integration` page, its route,
its catalog entry and its presentational panel. The organization GitHub fieldset now lives in
`/o/:slug/admin/settings` at its original position and appearance. The Users platform switch keeps
its platform-only `managePlatformGitLinkSettings` gate and is never requested by an institutional
session. Focused verification evidence lives under
`/home/kron/orca/plans/organization-git-evidence/restore-settings/frontend/`.
