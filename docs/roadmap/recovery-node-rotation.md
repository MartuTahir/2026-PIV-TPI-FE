# Recovery node: the challenge it opens

Status: the roadmap resolves the challenge for the recovery node, rotates it after every closed
`LIVES` attempt, and the Motor accepts it; the frontend uses the gate's answer. Last update:
November 8, 2026.

## What a recovery node is

A roadmap node whose `livesPolicy` is `RECOVERY`. It is the only challenge a student without lives
can take, and passing it gives one life back (`unlock-rules.ts`: a recovery node opens only while
`freeLives === 0`).

Because it has to work every time the student runs out of lives, it cannot stay tied to a single
challenge: a student may have already passed the one the node links.

## How it works now

- **Roadmap picks the challenge.** `RecoveryChallengeResolver` (`services/RecoveryChallengeResolver.java`)
  builds the pool from the challenges the recovery node's **section** links on nodes of the same
  modality, including the ones the student already completed, and picks one for the student. The
  first pick is stable per (student, node) and prefers a challenge other than the node's own when
  the pool has more than one. `GateService` returns it as `challenge_id` of the eligibility answer.
- **Every closed attempt rotates it.** `RecoveryChallengeRotationService` records the challenge of
  each closed `LIVES` attempt (`CHALLENGE_COMPLETED`, approved or disapproved, and
  `CHALLENGE_ABORTED`) in `recovery_challenge_use`, idempotent by event and attempt. The next gate
  answer picks the next challenge of the pool, with wrap-around.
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

## Automatic recovery provisioning (#469 / #2673)

The backend now provisions the recovery node from the recovery flow instead of the teacher creating
it by hand:

- When a `STANDARD` theoretical or practical challenge becomes startable in a section without a
  recovery node, `RecoveryProvisioningService` creates a job (AI on) or reuses the section challenge
  (AI off). The job lives in `recovery_generation_job`.
- With AI, the front generates and reviews the challenge; publishing it creates the node with the
  title «Recuperación de vida», or only adds a published candidate when the node already exists.
- Published generated challenges live in `recovery_challenge_candidate` and join the pool of the
  section; the node's anchor `challenge_id` is never replaced by activating another one.
- The teacher's section list shows the node with a red border and a «Revisión pendiente» badge; its
  drawer lists the active challenge, the rotation and the drafts.
- The review screen keeps the proposal out of the section until it is published: «Guardar como
  borrador» saves it and opens a fresh proposal; «Regenerar» and «Cambiar» offer saving or
  discarding the current one first.
- After publishing, the list and the 3D world refresh through SSE; the world is rebuilt from the
  structural signature while keeping the avatar and camera mode.
- An import that leaves several sections with pending recovery opens their reviews one after the
  other with a `recoveryQueue`.

## Limitations

- The rotation is event-driven: if the student opens the next attempt before the closure event of
  the previous one is consumed, that attempt may repeat the previous challenge. The following one
  always rotates. Passing it is not a blocker, because `LIVES` attempts are not capped.
- The pool is the section's roadmap links plus the published recovery candidates; a section with a
  single challenge always opens that one.
- Challenges the Motor archived or the teacher removed are skipped by the pool query
  (`available = true`, `challengeUnavailable = false`).
- `origin = RECOVERY` at challenge level and the generic library filter are pending cross-service
  agreement with Motor / theoretical-challenge / practical-challenge.

## Test coverage in this repository

- `RecoveryChallengeResolverTest` (tpi-roadmap): non-recovery nodes keep their challenge, the pool
  stays in the node's section, the pick prefers another challenge and is stable, a closed attempt
  advances to the next one with wrap-around, and a single challenge or an empty pool keeps the
  node's own.
- `RecoveryChallengeRotationServiceTest` and `ChallengeClosureEventListenerTest` (tpi-roadmap):
  `LIVES` closures are recorded (approved, disapproved or aborted), `NORMAL`/`LLM` and duplicate
  events are ignored.
- `ChallengeWindowServiceTest` (tpi-roadmap): a recovery node accepts a challenge linked to another
  node of the cohort; a normal node still rejects it.
- `challenge-attempt.service.spec.ts`: the gate's challenge wins for a recovery node, the fallback
  on a 4xx uses the node's challenge, no retry on a 5xx.
- `hex-world-page.component.spec.ts`: a passed recovery node offers "Recuperar vida" only without
  free lives, and the attempt carries the node's challenge for the gate to replace.
