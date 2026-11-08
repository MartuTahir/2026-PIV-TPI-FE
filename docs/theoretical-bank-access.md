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

The focused test run could not reach test execution. Angular compilation reported missing UI kit
exports such as `GenericReorderList` and unsupported `GenericIconName` values such as `trending-up`
in files outside this change. The installed UI kit was 0.13.0; the repository requires 0.16.0.
Synchronizing dependencies failed with registry authentication errors (`401`, then `403` for an
existing GitHub session without package-read scope). No dependency manifest or lockfile was changed.

The added tests remain unverified, and `npm run verify` has not passed. Further dependency installation
and authorization attempts were stopped at the user's request. `git diff --check` passed, and the
mechanical UI source audit returned no findings for the changed header and layout. Browser integration,
CI and runtime accessibility checks have not been performed for this change.

## Dependencies and PR handoff

| Dependency                                        | Owner                                           | Condition                                                                                                                                                                                          |
| ------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Effective `theoretical-challenge.item.read` grant | Users / Identity                                | A ready snapshot must include it for the manager. This applies independently of the theoretical backend's authorization mode.                                                                      |
| API authorization                                 | Companion theoretical backend PR for issue #204 | The backend must allow course managers and assigned professors while enforcing membership and operation-specific write checks. Its separate final validation passed 5,138 tests.                   |
| Current teaching membership                       | Courses                                         | The existing membership guards remain required; no Courses API or data-model changes are included.                                                                                                 |
| Required private UI package                       | Local environment / registry access             | Restore the lockfile's 0.16.0 package and valid package-read access before rerunning frontend validation. The observed compile errors are in unchanged files and do not establish a UI kit defect. |

The frontend PR must keep its tests, `npm run verify`, CI and browser checks marked as pending.
The passing backend suite is evidence for the backend PR only and does not validate this frontend change.
No real cross-service end-to-end run has been performed. Keep the dependency/configuration work assigned
to its owners instead of widening access, changing another group's code or marking blocked checks as passed.
