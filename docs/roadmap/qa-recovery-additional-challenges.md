# Manual QA: recovery and additional challenges (K-07)

Status: **not executed**. The local stack was not available on 2026-10-24: Docker Desktop was not
running (`docker ps` could not reach the daemon) and nothing listened on `localhost:8000`
(`Test-NetConnection` returned `False`). No result below is a claim about the product; they are the
steps to run and the evidence to keep.

This check covers creating a recovery challenge, creating an additional (optional) challenge, and
the effect of completing each one on XP, lives and the ranking. Automated specs cover the parts of
the flow they can reach; they do not replace this run.

## Before starting

1. Start the local stack (gateway + Courses + Roadmap + Users/Accounting as the flow asks). From
   the frontend repository:

   ```powershell
   # one terminal
   npm.cmd run start
   # or, against the local Docker gateway:
   npx ng serve --port 4200 --proxy-config proxy.conf.cjs
   ```

2. Open the app with a professor of a course that has at least 10 enrolled students (the ranking
   needs 10 for the P90/P10 zones) and a student of the same course.
3. Note the starting values before touching anything, for the student:
   - current lives and the course maximum (wallet → Vidas; Roadmap HUD);
   - XP total and level (ranking detail and course progress);
   - ranking position and state (ranking → cards or rows).
4. Keep a browser console and the Network tab open: any 4xx/5xx is part of the result.

## A. Create a recovery challenge (professor)

1. Open the course roadmap → the unit where the challenge goes → **Añadir desafío** (the wizard).
2. Create a practical challenge node. In **Política de vidas** choose **Recuperación de vida**.
3. Save and confirm the node appears in the unit and in the 3D world.
4. Reload the roadmap: the node keeps `RECOVERY`.
5. Expected on the student side: the node is available like any other; it does not require a life
   to start.

## B. Create an additional (optional) challenge (professor)

1. Add another practical challenge, keep it **not mandatory** (the "obligatorio" checkbox off) and
   leave the lives policy on **Común (exige vidas)**.
2. Save, reload, and confirm the node appears.
3. Expected: it is offered to the student as optional; it never blocks another node and cannot be
   used as a prerequisite.

## C. Recovery challenge, passed (student)

1. Note lives = `L` and `max` before the attempt.
2. Start the recovery challenge and pass it.
3. Expected:
   - lives become `min(L + 1, max)`; if `L = max`, they stay at `max`;
   - XP increases by the challenge XP;
   - the ranking shows the new XP and, if the position changed, the new place;
   - the wallet records a **Vida recuperada en un desafío** movement, not a deduction.
4. Reload the ranking and the wallet: the values match the ones seen right after the attempt.

## D. Recovery challenge, failed (student)

1. Note lives again.
2. Start the recovery challenge and fail it.
3. Expected: no life is lost, no life is gained, no XP is awarded, and the failure is recorded in
   the attempt history.
4. Reload and confirm.

## E. Additional challenge, passed and failed (student)

1. Pass the optional challenge. Expected: XP increases and the ranking reflects it; the life at
   stake comes back as with any standard challenge.
2. Fail it (a second student or a reset attempt). Expected: one life is lost unless a shield
   protects it; XP does not increase; the node may be retried according to its retry limit.
3. With lives at 0, try to start a standard challenge: the world must explain "No tenés vidas
   disponibles" and the next step must point at recovering lives.
4. Recover with the recovery challenge from step C and confirm the standard challenge is startable
   again.

## F. What to record

| Check                                                      | Result       | Evidence |
| ---------------------------------------------------------- | ------------ | -------- |
| Recovery node saved with `RECOVERY` and survives a reload  | Not executed | —        |
| Optional node saved as not mandatory and survives a reload | Not executed | —        |
| Recovery, passed: +1 life capped at the maximum            | Not executed | —        |
| Recovery, passed: XP and ranking update                    | Not executed | —        |
| Recovery, failed: no life lost, no XP earned               | Not executed | —        |
| Optional challenge: XP, life at stake, retry               | Not executed | —        |
| 0 lives: standard challenge blocked with its explanation   | Not executed | —        |
| Wallet movements match the attempts                        | Not executed | —        |

Keep the screenshots of the node configuration, the wallet before/after, and the ranking detail
before/after with the table.

## Known limits of this run

- Running the whole stack and the backend test suite at the same time can exhaust the pagefile; run
  them one after the other.
- The professor UI does not edit the Motor challenge itself; the node points at a published
  challenge. If the challenge pool is empty, the recovery test cannot start: record that as a
  blocker instead of creating a replacement challenge in the frontend.
