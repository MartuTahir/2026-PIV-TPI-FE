# Recovery node: rotating the challenge per student

Status: the frontend rotates the challenge itself; the backend part is described here and **not**
implemented. Last update: November 2, 2026.

## What a recovery node is

A roadmap node whose `livesPolicy` is `RECOVERY`. It is the only challenge a student without lives
can take, and passing it gives one life back (`unlock-rules.ts`: a recovery node opens only while
`currentLives === 0`).

Because it has to work every time the student runs out of lives, it cannot stay tied to a single
challenge: the Motor refuses a second attempt on a challenge the student already passed
(`attempts-exhausted` / not eligible), and the node would become dead for that student.

## What the frontend does today

- **The node is not terminal.** Once passed, the tower keeps offering "Recuperar vida"
  (`hexWorld.recoverLife`) instead of closing with "Repetir".
- **The challenge rotates per attempt.** `RecoveryChallengePicker`
  (`data-access/recovery/recovery-challenge.picker.ts`) builds the pool from the challenges the
  roadmap already links — same modality as the node, no extra request and no staff permission,
  because the Motor catalog (`challenge-pool`) answers 403 to a student. It skips the challenges
  the student already passed, starts each student at a different point of the pool, and moves one
  step on every attempt. When the whole pool is passed it repeats one at random.
- **The attempt opens with that challenge.** `ChallengeAttemptService` lets the command's
  `challengeId` win over the gate's for `RECOVERY` nodes. If the Motor refuses it with a 4xx, the
  attempt is retried once with the challenge the gate reports, so the student still gets in. A 5xx
  is never retried: the attempt may already exist.
- **Nothing else repeats.** A normal or exam node no longer offers "Repetir" after passing; only a
  recovery node does. Reading (theory) nodes keep "Releer", which is not an attempt.

Limitations of the frontend part:

- The rotation lives in memory: reloading the page starts the cycle again.
- It does not know which challenges the Motor archived or which ones the teacher removed.
- The pool is the roadmap's own links; a course with a single challenge always repeats it.

## What the backend has to provide

1. **Roadmap — eligibility picks the challenge.** `GET /roadmap/courses/{courseId}/nodes/{nodeId}/eligibility`
   already returns `challengeId`. For a node with `livesPolicy = RECOVERY` it should return a
   challenge of the course pool **for that student and that attempt**: skip the ones they passed,
   rotate on every attempt (pass or fail), and fall back to any of them when the pool is exhausted.
   With that in place the frontend drops the local picker and keeps the gate's answer.
2. **Motor — recovery attempts are not limited by the challenge's history.** An attempt with
   `attemptType = LIVES` must be accepted on a challenge the student already passed or whose retries
   are exhausted. This is what makes the "repeat when the pool is exhausted" case work.
3. **Progress stays on the node.** Passing the challenge from the recovery node completes the
   recovery node, never the node that originally links that challenge. Today this already holds
   because the attempt is created with the recovery node's `nodeId`; the backend must keep it.

## Test coverage in this repository

- `recovery-challenge.picker.spec.ts`: pool by modality, skipping passed challenges, rotation per
  attempt, different start per student, exhausted pool, no pool.
- `challenge-attempt.service.spec.ts`: the rotated challenge wins for recovery nodes, fallback on a
  4xx, no retry on a 5xx.
- `hex-world-page.component.spec.ts`: a passed recovery node offers "Recuperar vida", a passed
  normal node no longer offers "Repetir", and the attempt carries a challenge of the roadmap.
