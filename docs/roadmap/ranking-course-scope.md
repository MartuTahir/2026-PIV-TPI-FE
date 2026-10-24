# Ranking: which courses the picker may offer (K-03)

Status: **pending backend confirmation**. The frontend applies a defensive filter and documents the
contract it expects here; it does not add endpoints or invent fields.

## What the screen reads

`RankingPageComponent` builds its course picker from a single call:

```text
GET /course/course-cohorts/me?page=0&size=100
```

The response is typed as `CourseCohortPageResponse` (`content: CourseCohortItem[]`). The screen then:

- a student sees only cohorts with `status === 'ACTIVE'`;
- staff see every cohort the endpoint returns;
- the list is deduplicated by `id`;
- a cohort the ranking endpoint answers with `403` is removed from the picker for the rest of the
  session (the ranking of that course is not attempted again from the picker).

The ranking itself comes from `tpi-roadmap`:

```text
GET /roadmap/courses/{courseCohortId}/ranking[?group_id={groupId}]
```

The server decides who may read it. A `403` becomes `ranking.page.error.forbidden` and the page
offers “Elegir otro curso”.

## Contract expected from Courses

`GET /course/course-cohorts/me` must return **only cohorts where the authenticated user has an active
membership**:

- for a professor or manager: a row of the cohort teaching staff (`GESTOR`, `PROFESSOR` or
  `PROFESSOR_READ_ONLY`), with `professorRole` present;
- for a student: an active enrolment, with the student-shaped payload (`professorRole` absent);
- no cohort the user was removed from;
- no soft-deleted cohort;
- archived cohorts only when the caller explicitly asks for them with `?status=ARCHIVED`.

If the current implementation also includes cohorts assigned to the course base (instead of the
cohort) or soft-deleted rows, the fix belongs in `tpi-course`, not in the ranking screen: the
frontend has no field that distinguishes those rows. The pending contract is:

| Field / behavior          | Expected                                                                      |
| ------------------------- | ----------------------------------------------------------------------------- |
| `content[].id`            | Cohort id the ranking endpoint accepts.                                       |
| `content[].professorRole` | Present for staff memberships; `PROFESSOR_READ_ONLY` still reads the ranking. |
| `content[].status`        | `ACTIVE`, `DRAFT` or `ARCHIVED`; archived rows are opt-in.                    |
| Deleted cohorts           | Excluded from the default listing.                                            |
| Membership scope          | The authenticated user's own memberships only.                                |

## Frontend behavior until that is confirmed

- A refused cohort (403) disappears from the picker; direct links still show the explained error.
- Duplicate ids are collapsed, so a paging bug cannot repeat a course.
- No new endpoint, query parameter or DTO field is assumed.
