# Lives held by open attempts, and the challenge pool of a professor

Status: the frontend part is implemented; `reserved_lives` and `free_lives` in `/progress` and the
pool rule come with the roadmap backend PR
[#406](https://github.com/2026-P4-BE/tpi-roadmap/pull/406) (open). §2 depends on the Motor restoring
the uncapped retry rule of issue
[#449](https://github.com/2026-P4-BE/tpi-engine-challenge/issues/449): this frontend change only
takes effect once that Motor PR is deployed. Last update: November 7, 2026.

## 1. "It says I have no lives and the counter shows one"

Accounting keeps two numbers:

| Field            | Meaning                                                             |
| ---------------- | ------------------------------------------------------------------- |
| `current_lives`  | Lives the student owns.                                             |
| `reserved_lives` | Lives held by attempts that are still open.                         |
| `free_lives`     | `current_lives − reserved_lives`: the ones that can be put in play. |

The gate (`GET /roadmap/courses/{courseId}/nodes/{nodeId}/eligibility`) refuses with `no_lives` when
there is nothing **free**, while `GET /roadmap/.../progress` and the hearts were showing
`current_lives`. A student with an abandoned practical attempt therefore reads "1 vida" and is told
there are none: both statements are true, and neither explains the other.

`/progress` now reports all three numbers (`current_lives`, `reserved_lives`, `free_lives`), so a
screen does not need a second read of Accounting to tell the story. `current_lives` keeps its
meaning: it is the ledger balance, and several consumers (student health, profile, lives lost in the
ranking, the badges about not losing lives) read it as what the student owns. Subtracting the
reservation there would make the projection stop matching Accounting; `free_lives` is the number the
gate decides with.

### What the frontend does now

- `ReservedLivesService` takes the counts from the progress read and, when something is reserved,
  reads the open attempts (`/engine-challenge/attempts/me`, statuses that are not
  `COMPLETED`/`FAILED`) to name the challenge that holds each life. Only the names cost a request.
- The block reasons the front computes on its own (`unlock-rules.ts`, the in-memory adapter) use
  `freeLivesOf(progress)`: the same rule as the gate, so a mock never marks a node as playable while
  the gate refuses it.
- The tower panel of the world shows a compact warning instead of the generic block: "Tenés 1 vida
  reservada en «Prueba facil». Terminá ese intento para poder usarla", with a way to the attempts.
- The inventory dock keeps counting `current_lives` in the hearts (a student with one life must not
  see zero) and adds a line naming where the reserved ones are.

### Automatic corrections expire after 15 minutes (implemented in the Motor)

A theoretical challenge is corrected automatically, in seconds. When the correction hangs, the
attempt stays `SUBMITTED` and the life it holds stays reserved forever. `AutoEvaluationTimeoutSweep`
(`tpi-engine-challenge`) closes those attempts:

- it looks at `SUBMITTED` theoretical attempts whose `submittedAt` is older than
  `app.correction.auto-evaluation.timeout-minutes` (15 by default), every
  `app.correction.auto-evaluation.sweep-ms` (60 s), behind
  `app.correction.auto-evaluation.enabled` (on by default);
- before closing, it gives the correction one last chance (`TheoreticalCorrectionReconciler`), so a
  result whose callback was lost is finalized instead of dropped;
- the attempt closes as `EXPIRED` with the same `CORRECTION_DEADLINE` cause any correction deadline
  uses, which is what makes Accounting **release** the life hold instead of settling it;
- it is marked `countsTowardBudget = false`, so an attempt that never produced a verdict does not
  spend one of the student's attempts.

An attempt the student never submitted is out of scope: that is the challenge's `time_limit_minutes`.

### Still open on the backend

1. **Say which attempt holds the life** from Accounting (the lives movements carry a
   `source_reference_id`, but not on a reservation entry), so the front does not need a second read
   of the attempt list to name it.
2. **Align the two counts**: either `progress.current_lives` also excludes the reserved ones, or the
   hearts show `free_lives`. Showing `current_lives` next to a gate that says `no_lives` is what
   confuses the student.
3. **Abandoning an attempt** has no student action either side: a practical attempt left open still
   holds its life until its own deadline.

## 2. `allowed_retries` counts the attempts that do not consume a life

`retries` is the number of attempts that do **not** put a life at stake. From the attempt
`retries + 1` on, every `NORMAL` attempt stakes a life and loses it only when it fails. The Motor
does not cap the series there: the real limit is the free lives the gate reports
(`current_lives - reserved_lives`). This is the Motor rule pending on issue
[#449](https://github.com/2026-P4-BE/tpi-engine-challenge/issues/449); until it ships, the Motor
still answers `attempts-exhausted` after the budget.

| retries | attempts without a life | attempts that stake a life               |
| ------- | ----------------------- | ---------------------------------------- |
| 0       | 0                       | every one, until there are no free lives |
| 1       | 1                       | from the 2nd, until no free lives        |
| 2       | 2                       | from the 3rd, until no free lives        |

An `EXAM` node keeps the hard `1 + retries` limit and never stakes a life (`attempts-exhausted` is
reserved for it). A `RECOVERY` or `LLM` node is not numbered and never exhausts.

The budget still comes from the node override, the version and the cohort ceiling, frozen by the
first attempt of the series. An attempt the professor annuls stops counting: the student gets that
attempt back. The introduction never blocks a normal challenge for having spent its free attempts:
it warns that the next one risks a life and lets the gate decide, which blocks only at `no_lives`.

Two exceptions keep the warning honest:

- Repeating a challenge the student already approved earns nothing and costs no life
  ([Motor #509](https://github.com/2026-P4-BE/tpi-engine-challenge/pull/509), already merged), so
  the introduction does not warn about a life there.
- While a delivery waits for its correction (`SUBMITTED`, `EVALUATING` or `PENDING_MANUAL`) the
  introduction does not offer a new attempt: it says the delivery is pending correction.

The front always applies this rule: the Motor deployment with issue #449 admits an attempt past
the retry budget and charges a life on failure, so the introduction keeps offering it and the gate
(`no_lives`) is the only block. A Motor without #449 refuses that attempt with
`attempts-exhausted`; the fix must be deployed (and carried by the Motor `develop` branch this
front is released with) before relying on this rule.

## 3. Challenge pool: only your own challenges

`GET /roadmap/courses/{courseId}/challenge-pool` used to return the published challenges of the
authenticated professor **and of the other professors of the cohort** ("the course manager builds the
roadmap with the challenges of their co-teachers"). It now returns only the authenticated
professor's; `ADMIN` and `GESTOR` keep seeing every author.

Consequences:

- A professor no longer sees, and cannot pick, a co-teacher's challenge in the node drawer.
- Editing the questions of a theoretical challenge stays author-only (or `ADMIN`), which is why the
  drawer now **explains** why the action is missing instead of hiding it: a challenge that is not in
  the pool (a draft, still unpublished) cannot be attributed, so the reason is shown in place of the
  action.
- `GraphValidator.usableBy` keeps the same rule as the pool: a professor assigns only their own
  challenges (ADMIN/GESTOR, any author). Saving a node that keeps a co-teacher's challenge answers
  403 `ROADMAP_NODE_CHALLENGE_NOT_OWNER`, which the front translates ("Ese desafío lo creó otro
  docente: solo podés asignar los tuyos").
- A `GESTOR` sees every author's challenges in the pool (the backend treats them as platform staff)
  but the front only exempts `ADMIN` from the authorship rule, so a `GESTOR` can assign a foreign
  challenge and still cannot edit its questions.

## Test coverage in this repository

- `reserved-lives.service.spec.ts`: names the open attempt of the course, skips counted attempts, does
  not read attempts when nothing is reserved, survives Accounting or Motor failures.
- `hex-world-page.component.spec.ts`: the tower panel names the challenge holding the reserved life.
- `entity-editor-dialog.component.spec.ts`: a theoretical challenge authored by someone else shows the
  reason instead of hiding the action.
- `ChallengePoolControllerTest` (tpi-roadmap): a professor does not get a co-teacher's challenges;
  `ADMIN` and `GESTOR` still get every author's.
