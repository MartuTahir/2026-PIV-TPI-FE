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

When the permission snapshot is ready, professors and managers need the effective `item.read` permission even
if the theoretical backend is running in its legacy role mode. Grant configuration belongs to Users;
this frontend change does not modify another group's service or permission catalogue.

Tests cover role fallback, granted and denied snapshots, independence from practical authoring,
the route's retained membership guards, the header capability binding and button visibility.

## Dependencies and PR handoff

| Dependency                                                                     | Owner                                                                                           | Condition                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Effective `theoretical-challenge.item.read` grant for `PROFESSOR` and `GESTOR` | Users / Identity                                                                                | Users PR #279 is merged: PROFESSOR retains the grant and GESTOR receives it through its factory pack and V235. Roll out the Users change and confirm both effective snapshots in the target environment; that runtime confirmation remains pending.          |
| API authorization                                                              | [Theoretical backend PR #207](https://github.com/2026-P4-BE/tpi-theoristcal-challenge/pull/207) | Merged into backend `develop` on 2026-11-08 as `1c2d6b86d00bca4d4b355c34c0f3cbe694e9ee8f`, before frontend PR #2456. The release must include that backend change to allow assigned managers while enforcing membership and operation-specific write checks. |
| Current teaching membership                                                    | Courses                                                                                         | The existing membership guards remain required; no Courses API or data-model changes are included.                                                                                                                                                           |

The permission-pack implementation is available in Users through
[PR #279](https://github.com/2026-P4-BE/tpi-users/pull/279), merged into `develop` on 2026-11-09
as `0667aa219d996c40a8b465d33b4666a3b54f57fc`. `PROFESSOR` retains its bank permissions;
`GESTOR` gains `theoretical-challenge.item.read`, `item.write`, `item.export`, `marketplace.read`
and `marketplace.write` (all with the `theoretical-challenge` prefix). V235 updates eligible existing
global system-pack items and the affected accounts' access versions. Explicit removals from the global
pack, organization overrides and direct denials remain effective.

The canonical catalogue follow-up is tracked in
[Compose issue #367](https://github.com/2026-P4-BE/tpi-system-compose/issues/367). Users already grants
the codes through its factory definition and migration; the issue aligns the registry defaults.

Permission configuration remains assigned to Users. Do not widen the frontend fallback to override
a ready snapshot that lacks the grant. A merged permission-pack implementation does not confirm that
the target environment has deployed it or that a particular account's effective snapshot grants access.
Confirm both roles' snapshots after rollout, then test the bank through the real gateway with assigned
course staff. Cross-service integration in the target environment remains unverified.

Validation results and execution logs belong in the pull request, rather than this access policy.
