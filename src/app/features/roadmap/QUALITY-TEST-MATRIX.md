# Roadmap selection and local preference regressions

Scope: existing Roadmap helpers on develop `20f3a8d3a`. All additions are tests/documentation
inside `features/roadmap`; shared infrastructure and other groups' modules are unchanged.

| Helper                    | Added regression cases                                                                                                                | Ownership/limits                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `rankingRoadmapSelection` | Student retains an available selection; falls back to primary/first/none; staff retains an explicit selection or the course-wide view | Caller supplies authorized/visible choices; this helper is not an authorization check |
| `RoadmapSelection`        | Initial primary selection; selected roadmap belongs to its course; another course replaces it; selecting primary clears it            | Route-scoped state, independent of local browser storage                              |
| View preference           | Default list; switching cards/list; invalid saved value; failed read/write; absent storage                                            | Cosmetic preference only; no identity, permission, or credential persistence          |

There are 16 new regression cases across three spec files. Tests distinguish a missing local
spec from missing behavior coverage; these helpers were selected after reading their code
and searching existing specs, rather than by filename alone.

## Content replacement safety

`ContentRelinkService` must discover references in every listed roadmap, including nested
subsections, before returning a complete list. Its consumers can delete the previous Courses
content after relinking, so an error while listing roadmaps must propagate rather than silently
falling back to the primary roadmap. A successful empty list retains the existing course-route
fallback; this change does not invent an older-API alias or another source of truth.

The implementation uses the existing `activitiesOf` traversal and keeps PATCH operations serial.
Eight additional HTTP regressions cover failed listing (403/404/503/transport), nested references
in multiple roadmaps, failed individual reads, serial writes and an empty write list. The actual
case-converter interceptor verifies `content_id` on the wire. Courses consumers remain unchanged.

These eight cases plus the 16 helper cases make 24 new frontend cases. The user ran all 24
successfully in four suites on 2026-11-06, with check:fast and frontend verify also passing.
The validation run is `roadmap-quality-ce723f05687e46f39176df3d1f728570`, on base `20f3a8d3a`.

## Session view isolation

`RoadmapRoleService` is root-scoped. An explicit teacher preview previously took precedence
over the current session role, so demoting/clearing the session could leave the teacher view
selected. The computed view now requires the current session to remain eligible for the
existing staff view. Backend permission enforcement remains unchanged.

Eight additional cases cover existing teacher/admin/gestor mapping, student refusal, staff
preview switching, session demotion and clearing. They passed within the 32 tests in five suites
of run `roadmap-quality-13fbd17ca1294fb49a9440218e8dad5d`, with frontend controls also passing.

## Late layout conflict recovery

The layout store uses a generation to separate editors/maps. A save that receives a late 412
must check that generation before starting conflict recovery; otherwise it can request the
newly selected roadmap or start another request after editor destruction. The new guard
rejects that stale recovery before reading; current-editor merge/retry behavior is unchanged.

Two new cases exercise a late conflict after configure switches maps and after the editor is
destroyed. The expanded suite passed all 17 tests in run
`roadmap-quality-2c1938edf72040ffa205e13b2e89994a`, with frontend controls passing. Backend was
not rerun in that command; its 23 outbox/claim tests passed separately in
`roadmap-quality-6055a4b8d657452f919355289df06ce5`.

Request DTOs use camelCase inside the application. The existing shared case-converter
interceptor serializes HTTP bodies as snake_case and maps responses back. Internal field
names alone do not establish a wire-contract bug and must not be changed without checking
that interceptor. This block does not modify DTOs or shared interceptors.

Frontend `verify` currently runs lint/contract/commit controls; focused suites run separately.
The first five suites and the expanded layout suite passed in their recorded runs. Ranking
audio also passed within 68 tests in `roadmap-quality-8af5e7992ce849148574e93e2dfee19c`.
The frontend was subsequently fast-forwarded to develop `85c4c482b1`; earlier results do not
certify that integrated base. The publication script reruns the affected suites and controls. No local
production build is required or permitted.
The user runs the combined validation script with the agreed memory and worker limits.
