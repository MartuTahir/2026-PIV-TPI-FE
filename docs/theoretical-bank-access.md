# Course question bank access — theoretical backend issue #204

The course bank at `/courses/:cohortId/question-bank` uses `readTheoreticalBank`.
The route and the header button share that capability. Practical authoring continues to use
`authorChallenges` and does not grant access to the theoretical bank.

- With a ready permission snapshot, the bank requires `theoretical-challenge.item.read`.
- While the snapshot is loading or unavailable, the existing capability policy falls back to
  `PROFESSOR` and `GESTOR`. `permissionGuard` waits for an in-flight snapshot before deciding.
- A ready snapshot without the bank permission denies access, including for a manager or professor.
  The frontend does not replace an explicit denial with the role fallback.
- Organization capabilities are unavailable to platform accounts without an organization.
- The course membership guard still protects the parent route. `cohortProfessorGuard` remains on
  the bank route, so its list, creation, editing and import screens require teaching membership.
- The header does not offer the bank without its capability, to students, or while the bank list
  is already open.

The theoretical backend remains responsible for checking the requested course, membership,
read/write access and operation-specific permissions on every request. Showing a route or a button
does not authorize an API call. A read-only teacher can enter the bank; the backend controls mutations.

When the permission snapshot is ready, a manager needs the effective `item.read` permission even
if the theoretical backend is running in its legacy role mode. Grant configuration belongs to Users;
this frontend change does not modify another group's service or permission catalogue.

Tests cover role fallback, granted and denied snapshots, independence from practical authoring,
the route's retained membership guards, the header capability binding and button visibility.

## Validation status

On 2026-11-08, the complete official `npm run verify:push` passed and GitHub confirmed
`local-verify: success` on commit `09149ba6`. It includes ESLint, Stylelint, Prettier,
overlay focus coverage, back links, tokens, UI kit usage, i18n, error-toast checks and commit validation.

The full ESLint run exceeded Node's heap with both 3 GB and 4 GB limits. To fit this machine,
the same ESLint configuration and type-aware rules were run in 37 sequential batches of at most
150 files, with a 3 GB heap limit per process. An audit confirmed all 5,546 TypeScript and HTML
files were checked exactly once: zero errors and 493 nonblocking warnings. The official command
then reused those genuine cached results and completed its remaining checks. No rules, source
configuration or cache results were manually altered.

The focused Angular/Vitest run passed all 379 tests across the permission service, course routes,
course layout, professor header and teaching-membership guard specs. It used one worker,
`--no-webstorage` and a 1.5 GB heap limit. Compiler warnings remain in unchanged files;
the entire frontend test suite was not run.

Earlier UI kit export and icon compilation failures came from local 0.13.0 dependencies while
the lockfile required 0.16.0. Package access was restored with the package-read scope and
`npm ci` successfully installed the exact lockfile dependencies, including UI kit 0.16.0.
The manifest and lockfile were not changed. Earlier 401/403 and heap failures are retained as
failed attempts, not passing validation runs.

`git diff --check` passed, and the mechanical UI source audit returned no findings for the changed
header and layout. Browser integration, CI and runtime accessibility checks have not been performed.

## Dependencies and PR handoff

| Dependency                                        | Owner                                           | Condition                                                                                                                                                                        |
| ------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Effective `theoretical-challenge.item.read` grant | Users / Identity                                | A ready snapshot must include it for the manager. This applies independently of the theoretical backend's authorization mode.                                                    |
| API authorization                                 | Companion theoretical backend PR for issue #204 | The backend must allow course managers and assigned professors while enforcing membership and operation-specific write checks. Its separate final validation passed 5,149 tests. |
| Current teaching membership                       | Courses                                         | The existing membership guards remain required; no Courses API or data-model changes are included.                                                                               |
| Required private UI package                       | Local environment / registry access             | Resolved locally: lockfile dependencies and UI kit 0.16.0 installed with valid package-read access. No package manifest or lockfile change.                                      |

The focused tests and local verification passed. CI and browser checks remain pending.
The passing backend suite is evidence for the backend PR only and does not validate this frontend change.
No real cross-service end-to-end run has been performed. Keep the dependency/configuration work assigned
to its owners instead of widening access, changing another group's code or marking blocked checks as passed.
