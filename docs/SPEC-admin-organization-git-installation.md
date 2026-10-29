# Organization GitHub integration in the Backoffice

## Product behavior

`/o/:slug/admin/git-integration` manages one GitHub App installation for the organization of the
trusted session. It is a focal Backoffice section, not a fieldset of the platform system settings.
`/admin/settings` keeps only the SYS settings and the trusted-devices maximum.

The screen never asks for or sends an institutional UUID. The organization comes from the session
cookie validated by the gateway (`X-Organization-Id`); the person only sees the GitHub login that
the backend resolved. A person with `backoffice.git.write` enters this screen without
`users.users.write`, `openBackoffice` or `manageSystemSettings`; every other `/admin` screen keeps
its own gate.

- Loading announces progress and disables linking.
- A 404 from the GET means no installation yet and enables linking.
- Other GET errors show a safe inline message with explicit retry and disable linking.
- A saved installation shows its canonical GitHub login in a disabled, labeled kit input.
  ACTIVE and enabled is connected; ACTIVE and disabled is disabled; other statuses need attention.
  Reconnecting is available without changing `enabled` in the frontend.
- Linking/relinking starts a new installation. The POST always sends the relative
  `return_path` of this screen (`/o/<slug>/admin/git-integration`) and no organization id. Backoffice
  validates it against the configured frontend origin, persists it with the flow and redirects
  there after the callback; a static `/o/tup` or the slug of another session is impossible.
- The browser opens the returned HTTPS authorization URL in the same tab, only for
  `github.com`/`www.github.com` without credentials. Unsafe schemes or hosts are rejected.
- The callback query is feedback only. It never writes canonical organization or status; every
  callback reloads the GET, maps unknown results to a failure, and removes only `result` with
  history replacement while preserving unrelated query parameters.
- Changing the organization session drops the previous feedback at once and re-reads the
  installation. A response without `organization_id`, or whose UUID belongs to another tenant, is
  rejected (fail closed); an installation started in A is ignored if the session becomes B.
- The Users platform-wide git-link switch is not part of this screen. It remains in the system
  settings only for an authorized platform session whose validated snapshot holds
  `users.platform-settings.write`; an organization session never calls
  `GET/PUT /api/users/admin/settings/git-link`. Users keeps that setting and its policy untouched.

## Endpoint evidence

The frozen contract comes from the Backoffice plan and the W1 confirmation recorded for this task.

| Operation               | Contract                                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read installation       | `GET /api/backoffice/git-integrations/organization-repository`, person session, 404 if never configured                                                          |
| Start installation      | `POST /api/backoffice/git-integrations/organization-repository/installations`, body `{ "return_path": "/o/<slug>/admin/git-integration" }`, 201                  |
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
- `backofficeEntryGuard` opens `/admin` for `openBackoffice` or, on this exact route, for
  `manageOrganizationGit`. It never opens another Backoffice child or another permission.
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

The existing settings fieldset is the visual authority for this narrow move: the same
`GenericInput`, `GenericBadge`, `GenericCallout`, `GenericButton` and `GenericSpinner` are reused in
an extracted presentational panel. No new kit component, dependency, token, baseline or overlay is
required; the text status is independent of colour and every new label exists in Spanish, English
and Portuguese.

Source review covers fieldset naming, labeled canonical data, kit keyboard controls, live callouts,
loading busy state, wrapping layout and translated recovery guidance. Rendered contrast, a real
screen reader, 200 % zoom and an end-to-end installation are separate gates; jsdom tests do not
establish them. No `ng build` command is run.

## Verification results

Run under `systemd-run --user --scope -p MemoryMax=8G -p MemorySwapMax=2G -p CPUQuota=200%`, one
frontend run at a time, with stdout/stderr and exit code kept under
`/home/kron/orca/plans/organization-git-evidence/W4/implementation/`.

- `npx tsc --noEmit -p tsconfig.app.json`: exit 0.
- `npx tsc --noEmit -p tsconfig.spec.json`: exit 0.
- Focused `npx ng test --no-watch --include=...` over the ten touched specs (api config,
  permissions, navigation, authenticated-shell routes, admin routes, help topics, service, page,
  panel, settings page): **10 files, 517 tests passed**, exit 0.
- `dictionaries.spec.ts`: 5 tests pass and the key-parity test fails on a **pre-existing** `pt`
  gap (HEAD has 506 keys missing from `pt` and 27 `pt`-only keys; the counts are unchanged by this
  task). Every `admin.organizationGit.*` and `sections.gitIntegration` key exists in `es`, `en` and
  `pt`.
- `npm run check:fast`: exit 0 (ESLint, Stylelint, Prettier, UI-kit usage and design tokens).
- `git diff --check`: exit 0.

No `ng build` / `npm run build`, no full `npm run test`, no final `npm run verify`, no real browser
or GitHub App installation. Those are later independent gates.

## W4R remediation

The bounded remediation restored the distinct Users platform onboarding switch in the system
settings, gated by the new platform-only `managePlatformGitLinkSettings` capability
(`users.platform-settings.write`). It did not restore the deleted Backoffice global singleton. The
institutional `/o/:slug/admin/git-integration` screen keeps its organization endpoint and never
calls the Users switch.

Focused W4R evidence is under
`/home/kron/orca/plans/organization-git-evidence/W4R/implementation/`: `tsc` app and spec passed,
nine touched specs passed (**9 files, 509 tests**), `npm run check:fast` exited 0, and
`git diff --check` exited 0. The full `npm run verify`, dictionaries parity gate and browser/App
installation remain later independent gates; the pre-existing Portuguese gap is unchanged.
