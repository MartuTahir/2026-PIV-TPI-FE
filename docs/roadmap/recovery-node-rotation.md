# Recovery node: the challenge it opens

Status: the roadmap resolves the challenge for the recovery node and the Motor accepts it; the
frontend uses the gate's answer. Last update: November 4, 2026.

## What a recovery node is

A roadmap node whose `livesPolicy` is `RECOVERY`. It is the only challenge a student without lives
can take, and passing it gives one life back (`unlock-rules.ts`: a recovery node opens only while
`freeLives === 0`).

Because it has to work every time the student runs out of lives, it cannot stay tied to a single
challenge: a student may have already passed the one the node links.

## How it works now

- **Roadmap picks the challenge.** `RecoveryChallengeResolver` (`services/RecoveryChallengeResolver.java`)
  builds the pool from the challenges the cohort links on nodes of the same modality, including the
  ones the student already completed, and picks one for the student. The pick is stable per
  (student, node) and prefers a challenge other than the node's own when the pool has more than
  one. `GateService` returns it as `challenge_id` of the eligibility answer.
- **Roadmap accepts the rotated challenge in the window.** `ChallengeWindowService` resolves the
  window with the node the attempt is opened from, so a `RECOVERY` node accepts any challenge the
  cohort links; every other node still requires its own challenge.
- **Motor accepts it.** An attempt with `attemptType = LIVES` is not numbered and is not capped by
  the retry budget, so a challenge the student already passed can be opened again. The attempt keeps
  the recovery node's `nodeId`, so it never completes or spends the attempts of the node that
  originally links that challenge.
- **Frontend follows the gate.** `ChallengeAttemptService` sends the `challenge_id` the gate
  reports (the node's own is only the fallback when the gate cannot be consulted or the Motor
  refuses it). The course list asks the gate before opening the introduction, so the statement shown
  matches the attempt. `hex-world-page` passes the node's challenge and lets the gate replace it.

## Limitations

- The pick is stable per (student, node): the same student receives the same challenge until the
  roadmap adds a per-attempt rotation. Passing it is not a blocker, because `LIVES` attempts are not
  capped.
- The pool is the cohort's roadmap links; a course with a single challenge always opens that one.
- Challenges the Motor archived or the teacher removed are skipped by the pool query
  (`available = true`, `challengeUnavailable = false`).

## Test coverage in this repository

- `RecoveryChallengeResolverTest` (tpi-roadmap): non-recovery nodes keep their challenge, the pool
  pick prefers another challenge and is stable, a single challenge or an empty pool keeps the
  node's own.
- `ChallengeWindowServiceTest` (tpi-roadmap): a recovery node accepts a challenge linked to another
  node of the cohort; a normal node still rejects it.
- `challenge-attempt.service.spec.ts`: the gate's challenge wins for a recovery node, the fallback
  on a 4xx uses the node's challenge, no retry on a 5xx.
- `hex-world-page.component.spec.ts`: a passed recovery node offers "Recuperar vida" only without
  free lives, and the attempt carries the node's challenge for the gate to replace.
