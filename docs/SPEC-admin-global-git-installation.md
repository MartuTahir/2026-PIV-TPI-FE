# Global GitHub organization in system settings

## Product behavior

`/admin/settings` places **Connect GitHub** immediately after **Organization**, before the
student onboarding Git-link requirement. These are separate settings: the global installation
provides challenge templates; the onboarding switch controls whether students must connect a
provider. Neither is a course/cohort installation.

The new fieldset uses the course integration's callout/button interaction and the existing
settings layout. The page coordinates HTTP and navigation; the form only receives state and
emits actions. Every new label and announcement exists in both Spanish and English.

- Loading announces progress and disables installation.
- A 404 from the administrative GET means no installation yet and enables linking.
- Other GET errors show a safe inline message with explicit retry and disable linking.
- A saved installation shows its canonical organization in a disabled, labeled kit input.
  ACTIVE and enabled is connected; ACTIVE and disabled is disabled; other statuses need
  attention. Reconnecting is available without changing `enabled` in the frontend.
- Linking/relinking starts a new installation without asking for an organization. The server
  determines it through verification. The browser opens the returned HTTPS authorization URL
  in the same tab. Credentials and unsafe URL schemes are rejected.
- Installation has its own persistence; the settings Save action does not save it.
- Existing unsaved settings, in-flight saves, and an unadded domain draft block linking with an
  explanation. The page checks them again when the POST returns, preserving edits made during
  the request. There is no draft serialization or automatic discard.
- The callback query provides feedback only. It never writes canonical organization or status.
  Every callback refreshes the administrative GET, maps unknown results to a generic failure,
  and removes only `result` with history replacement while preserving unrelated query parameters.
- Cancellation/failure does not overwrite a previously linked organization. Failed reads and
  POSTs remain recoverable without losing settings edits. Raw backend error details never render.

## Endpoint evidence

Inspected read-only on 2026-10-24 in
`/home/kron/orca/workspaces/backoffice-git-global-verification`, whose HEAD is
`58936030d8a5654dfe9d75488eb5b46911dbfecf` with local backend implementation changes.
The contracts below come from the controller/DTO files in that working tree, not the backend
plan. The frontend task did not modify any backend files.

| Operation                 | Contract                                                                                                                                                                        | Source under backend `src/main/java/ar/edu/utn/frc/tup/p4/administration/` |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Read installation         | `GET /api/backoffice/git-integrations/global-repository`, ADMIN, 404 if never configured                                                                                        | `controllers/GitIntegrationController.java`, `find()`                      |
| Start installation        | `POST /api/backoffice/git-integrations/global-repository/installations`, ADMIN, 201, no body required                                                                           | Same controller, `startInstallation()`                                     |
| Start response            | `authorization_url`, `expires_at`                                                                                                                                               | `dtos/gitintegration/StartInstallationResponseDto.java`                    |
| Administrative response   | `provider`, `organization`, `api_base_url`, `installation_id`, `enabled`, `status`, `updated_at`                                                                                | `dtos/gitintegration/GitIntegrationResponseDto.java`                       |
| Public callback transport | `GET /api/backoffice/public/git-integrations/github/callback` receives `state`, optional `installation_id` and `setup_action`; browser navigation is owned by GitHub/Backoffice | `controllers/GitIntegrationCallbackController.java`                        |
| Frontend callback         | Configured return URL plus `result=installation_completed`, `installation_cancelled`, `invalid_or_expired_state`, or `installation_failed`                                      | Same callback controller, constants and `callback()`                       |

Shared HTTP interceptors convert snake_case responses to camelCase frontend models. Requests
use `HttpGenericService` and the centralized relative API endpoint. Reads use `httpResource`;
POST uses an event-driven Observable. Both calls suppress automatic global error toasts because
the fieldset handles their failures, including the expected empty-state 404.

The frontend never calls the M2M-only `/resolved` endpoint, verifier endpoints, the public
callback itself, or any course endpoint. It does not expose installation IDs, state tokens,
provider API URLs, or backend wire statuses in the interface.

## Operational prerequisite

Platform configuration must set Backoffice `GIT_FRONTEND_RETURN_URL` to the frontend's
`/admin/settings` URL. Its default is empty; without it, the backend returns a response to
GitHub's callback instead of navigating back. The GitHub App/callback configuration and the
Backoffice verification grant must also be operational. This task changes no deployment
configuration and performs no real installation or mutating calls to deployed services.

## Design and verification scope

The incumbent settings and course integration are the visual authority for this narrow change;
there is no PRODUCT.md or DESIGN.md in this worktree. Impeccable 4.7.0 was installed globally
without project hooks, its context/craft-floor/audit instructions were read, and its source
detector was run. The detector's existing-logo `broken-image` warning is a false positive for
Angular `[src]="draft().organizationLogo"`, guarded by the existing nonempty-logo branch.
No new kit components, dependencies, tokens, baselines, or overlays are required.

SkillHub availability was checked through the exposed tool catalog and MCP resource listing:
no SkillHub tools/resources are available in this session. Repository design, accessibility,
Nielsen, standardization, and overlay guidance was applied directly.

Source review checks fieldset naming, labeled canonical data, kit keyboard controls, live
callouts, loading busy state, text status independent of color, wrapping layout, and translated
recovery guidance. Nielsen severity scores for the added flow are 0 for heuristics 1–6 and 8–10;
7 is not applicable to this single-installation flow. Rendered visual contrast, real screen
reader behavior, 200% zoom, and end-to-end installation remain manual checks; source review and
jsdom tests cannot establish those results. No `ng build` command is run; the authorized Angular test command compiles its test bundle.

## Verification results

- `npx tsc --noEmit -p tsconfig.app.json`: passed.
- `npx tsc --noEmit -p tsconfig.spec.json`: passed.
- `npx ngc --noEmit -p tsconfig.app.json`: passed; existing Angular warnings in unrelated
  auth, courses, community, marketplace, challenges, and AI-consumption screens remain.
- `VITEST_MAX_WORKERS=2 npm test -- --include='src/app/features/admin/slices/18-system-settings/**/*.spec.ts' --include='src/app/core/i18n/dictionaries.spec.ts'`:
  **8 files, 194 tests passed**. The initial compile found a new test-mock typing error;
  it was corrected before this successful run.
- Added HTTP tests prove the exact Backoffice GET/POST paths, empty POST body, snake_case
  response conversion, and suppression of duplicate global toasts. Component tests cover
  placement, canonical disabled state, link/relink, busy/error/retry, duplicate clicks,
  edits during POST, pending domain input, safe POST failures, unsafe authorization URLs,
  callback allowlisting, authoritative reload, and query cleanup. Existing settings and
  dictionary tests run in the same focused suite.
- Impeccable source detector: one false positive on the unchanged Angular-bound logo image;
  no verified new finding. The module UI review and PR review report no harness regressions;
  their Angular `@let` text-detection suggestions are false positives, with the new declaration
  explained inline. The final PR UI review has zero findings and zero regressions. No rendered
  audit score is claimed.
- `npm run verify`: passed (exit 0): lint, Stylelint, Prettier, overlay-focus coverage,
  back-link policy, design tokens, UI-kit usage, and commit-message checks. Lint reports
  0 errors and 151 existing warnings; none are in the added flow. Stylelint prints the
  existing `csstree-match` iteration diagnostic without failing. UI-kit checks report existing
  migration headroom below baseline; no baseline was changed. Commit check reports 0 commits
  versus `origin/develop`, as this task creates no commits.
- `git diff --check`: passed.

Raw local logs are `/tmp/global-git-tests.log`, `/tmp/global-git-verify.log`,
`/tmp/global-git-spec-types.log`, `/tmp/global-git-impeccable-audit.json`,
`/tmp/global-git-ui-review.json`, and `/tmp/global-git-ui-review-pr.json`.
