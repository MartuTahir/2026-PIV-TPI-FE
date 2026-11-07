# Agreed contract: professor gradebook server-side pagination

Single source of truth for the frontend work. Supersedes the "Suggested plan" of
`professor-gradebook-pagination-followup.md`. If the work needs to deviate from this document, stop
and tell the human; do not diverge silently.

## Status

- Backend request: [tpi-course#311](https://github.com/2026-P4-BE/tpi-course/issues/311), open.
- **Blocker:** do not merge the frontend until #311 is on Courses `develop`. Without its filters the
  pages and totals are wrong. The work can start against `mock-server`.
- #311 has open questions. Before coding, read the issue and its comments: **if they changed a name
  or a rule, the issue wins**, and this document must be updated in the same PR.
- Motor needs no changes.

## Decision

Courses owns the roster, so it filters, sorts and pages it. Motor only grades the students of that
page, through the existing `student_ids` scope. There is no new endpoint and no BFF.

Why not a paged endpoint in Motor: it does not know names, groups or the roster, so it would need
the same Courses changes plus a new dependency on Courses.

One path for every course: there is no "load everything" mode for small courses.

## Scope

Only `CohortGradesPageComponent`, the "Calificaciones" tab.

Out of scope:

- `loadGradebook()` and `gradebook()` stay as they are. They feed the dashboard summary and heatmap,
  `cohort-submissions-page`, `cohort-review-queue-page` and `integrity-review.service`.
- `breakdown()` and `studentBreakdown()` stay as they are.
- Sorting or filtering by grade or academic status. Motor computes those, so this design cannot
  serve them. The screen has no such filter today; do not add one.

## Reads

### 1. Roster page (Courses)

`GET /course/course-cohorts/{cohortId}/participants`

Query params are **not** converted by the case interceptor: send exactly these names.

| Param           | Value                                                        |
| --------------- | ------------------------------------------------------------ |
| `page`          | Zero-based. Ignored by Courses when `focus_user_id` is sent. |
| `size`          | `10` for the screen, `100` for the CSV (Courses' maximum).   |
| `role`          | `STUDENT`                                                    |
| `status`        | `VALIDATED`                                                  |
| `search`        | Trimmed, omitted when blank.                                 |
| `group_id`      | Omitted when no group is selected.                           |
| `focus_user_id` | Only while resolving a deep link.                            |

Response, camelCase after the interceptor:

```json
{
  "content": [],
  "page": 3,
  "size": 10,
  "totalElements": 34,
  "totalPages": 4,
  "focus": { "found": true, "page": 3, "index": 2 }
}
```

- Each item of `content` gains `studentNumber`, `null` when the enrollment has none.
- Order is fixed by Courses: `lastName`, `firstName`, `id`. **Do not re-sort in the frontend.**
- `totalElements` and `totalPages` describe the filtered set.
- `search` matches name and surname together, the file number and the email, ignoring accents.
- `focus` is present only when `focus_user_id` was sent. `index` is the zero-based position in the
  page. With `found: false`, its `page` and `index` are `null` and the answer is the requested `page`.
- A `page` past the last one answers 200, with empty `content` and the true totals.

### 2. Grades of the page (Motor)

`POST /engine-challenge/courses/{cohortId}/grades/matrix`, the existing read, with `studentIds` added
to the body. The body **is** converted to snake_case.

```json
{ "studentIds": [], "challengeIds": [], "mandatoryChallengeIds": [] }
```

Rules that must hold:

- **Never call it with an empty `studentIds`:** Motor then answers for every student with attempts.
  An empty roster page skips this call.
- **Always send every challenge of the course**, also while the challenge filter is active. The
  final score is computed from the scope, so narrowing it changes the grade.
- Each id list accepts at most 200 items.
- A student without attempts gets a row with cells, but keep `gradebookRows` tolerant of missing rows.

### 3. Columns (Roadmap)

`GET /roadmap/courses/{cohortId}`, the existing read. Read it once per cohort, not once per page.

## Frontend behaviour

### Data flow

Add a paged read next to `gradebook()` in `CohortGradesService`, for example `gradebookPage(query)`,
with a page query of `cohortId`, `page`, `size`, `search`, `groupId` and optional `focusUserId`.

- Roster page, then matrix for those students. Build rows with `gradebookRows`.
- `gradebookStudents()` filters and sorts. Extract the participant-to-student mapping and use it
  without the sort; `gradebook()` keeps its current behaviour.
- `columns`, `policy` and `approvalThreshold` come from the last matrix answer. Keep them while a new
  page loads, or when an empty page skips Motor. The toolbar must not lose its challenge options.
- Remove `filterGradebookRows`, `visibleRows` and the slices from this page's data path. Delete
  `filterGradebookRows` only if nothing else uses it.

### Filters

- `search` is debounced about 300 ms. Changing `search` or `groupId` resets to page 0.
- The challenge filter **only narrows the columns**, so it stays local and is not part of the roster
  query. It keeps today's behaviour of going back to page 0 and closing the drawer.
- `filtered` means zero results with `search` or `groupId` set. `noStudents` means zero results with
  neither. The challenge filter never produces an empty result.

### Loading and failures

- `view()` must only be `loading` on the first load. Today it unmounts the toolbar and the drawer, so
  a page change would drop the search field's focus. After the first load, keep the current rows
  visible with `aria-busy` on the results.
- Follow `cohort-attempts-page.component.ts`: `debouncedSearch`, the `lastResponse` linked signal, the
  drawer pending step, the deep link and the vanished page.
- First load failed: `<app-error-state>`, as today. A later page failed: keep the rows and show
  `GenericCallout tone="danger"` with a retry.
- Reads stay quiet (`skipErrorToast`) because the screen tells the failure (FORBIDDEN #14).
- A page past the last one, with `totalPages > 0`, jumps to the last valid page.
- `focusResults()` runs when the new rows have arrived, not when the page was requested.
- `liveStatus` and the pager total use `totalElements`.

### Prefetch

Measured page changes would cost 1.2 to 2 s against an instant change today, so prefetch the next
page after the current one arrives.

- Keep a small cache per query, and clear it on any filter change and after annulling an attempt.
- A failed prefetch is silent and leaves no error state. Mark it with `error-toast-exempt: <reason>`.

### Drawer

- Counter: `page * pageSize + indexInPage + 1` of `totalElements`.
- `hasPreviousStudent` and `hasNextStudent` use that global position, not the loaded rows.
- Crossing a page: request the page, keep the drawer open and the current student visible, then
  select the first or last row when the page arrives. Block further moves until then.
- `selectedStudentId` resets on any page change today; rework it so a drawer step survives.
- Arrow keys keep their current guards.

### Deep link

`?studentId=` comes from the back links of the evidence panel and the practical review, with
`challengeId`. Both params must keep working.

- Send `focus_user_id` on the first read with no filters. On `found: true`, go to `focus.page` and
  open the drawer. Drop `focus_user_id` from later reads.
- On `found: false`, show the first page without the drawer.

### Annulling an attempt

Reload the current page and the breakdown, and clear the prefetch cache. If the page vanished, the
out-of-range rule applies.

### CSV export

It must keep exporting **every page of the current filters**, in the current order.

- On click, walk the roster with `size=100` and the same filters, one batch at a time, each followed
  by its matrix read. Build the rows and reuse `gradebookCsv`.
- With the challenge filter, narrow the cells after reading, as `shownRows` does.
- Disable the button and swap its label while exporting; `GenericButton` has no `loading` input. A
  second click must not start another export.
- A failure in any batch cancels the whole export and is told once. Never save a partial file.
- `canExport` uses `totalElements > 0`.

## Files

- `src/app/features/courses/data-access/cohort-grades.service.ts` and its spec
- `src/app/features/courses/data-access/cohort-grades.models.ts`
- `src/app/features/courses/data-access/cohort-grades.view.ts` and its spec
- `src/app/features/courses/data-access/cohort-participant.models.ts`
- `src/app/features/courses/pages/cohort-grades-page/` (component, template, CSS, spec)
- `src/app/features/courses/ui/cohort-grades-toolbar/` if the export state needs an input
- `src/assets/i18n/es.json` and `en.json`, for new texts, in both
- `mock-server/server.mjs`: the participants route needs `status`, `group_id`, `search` and
  `focus_user_id`. Check whether it serves `grades/matrix` with `student_ids`; add it if not.

## Tests

- The roster query sends the agreed names, omits empty values and never sends `pageSize`.
- Motor is not called on an empty roster page.
- The matrix body always has every challenge, also with the challenge filter on.
- Rows keep Courses' order.
- Filters reset the page; the debounce works; the toolbar stays mounted while loading.
- `noStudents` and `filtered` are told apart.
- Later-page failure keeps the rows; first-load failure shows the error state.
- Out-of-range page jumps to the last valid page.
- Drawer counter and previous/next across a page boundary, in both directions and with the keys.
- Deep link with `found: true` and `found: false`.
- Annulling reloads the page and clears the cache.
- CSV: several batches, order, challenge filter, a failed batch saves nothing, double click.
- Consumers of `gradebook()` keep their behaviour.

## Done when

- No read in this screen downloads the full roster or the full matrix, except the CSV on click.
- `npm run check:fast`, `npm run test` and `npm run verify` pass. Never run `ng build`.
- Checked by hand with more than 10 students: pages, search, group, challenge, drawer across pages,
  deep link from the evidence panel, annulling and CSV.

## Working rules

- Read `AGENTS.md`, `docs/design/SKILL.md`, `docs/skills/accessibility/SKILL.md` and
  `docs/skills/ui-standardization/SKILL.md` first.
- Branch: `feature/gradebook-server-pagination`, from `origin/develop`.
- Conventional Commits, with no `Co-Authored-By` or AI attribution lines.
- Open the PR as a draft, and reference tpi-course#311.

## Evidence

Measured on 2026-11-06 in one small development course, through the local mesh, so latency is
inflated. The student and challenge counts are inferred from sizes, about 15 and 30.

| Load   | Roadmap | Participants | Matrix  | Total  |
| ------ | ------- | ------------ | ------- | ------ |
| First  | 916 ms  | 1078 ms      | 1125 ms | ~2.2 s |
| Second | 404 ms  | 323 ms       | 934 ms  | ~1.3 s |

The matrix weighed 110 KB and was not compressed on that path. Courses of more than 120 students are
expected, and the cap is 350. Scaling linearly, that is about 880 KB and 2.6 MB. Those are
projections: Motor's time at that size has not been measured. Check it on the first large course.

Known follow-ups, not part of this work:

- "Resumen" still downloads the whole course.
- Check whether production compresses `/api` responses.
