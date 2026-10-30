# Roadmap origin outage recovery (B7)

## Behavior

An explicit `origin_unavailable` gate refusal means eligibility could not be
verified against Courses or Accounting. It is not a lack of enrollment, lives
or prerequisites. Roadmap displays its translated message, never server detail.

For a practical node the existing preparation screen stays open in its failed
state and offers its existing Retry action. No Motor attempt is created while
the gate explicitly refuses. Retry checks the gate again. Repeated refusals
remain recoverable; a successful precheck creates one attempt with the original
course/node context and the gate's challenge ID and attempt type.

After a Motor creation has been requested, retry repeats that same Motor request
instead of repeating the courtesy precheck. Motor remains responsible for its
own authoritative gate evaluation. While a request is pending, double clicks
and repeated retry actions do not create a second request. This does not claim
idempotency for an ambiguous failed Motor creation; its existing retry policy is
unchanged.

Theoretical nodes retain their translated refusal and stay on their original
screen. The student can open the node again after the origin recovers. Other
practical gate refusals still leave the preparation screen with their reason.

A failed/slow HTTP precheck is still nonbinding: after the existing timeout or
transport error, Motor decides. An explicit business refusal and an unreachable
courtesy endpoint are different cases; B7 preserves this existing contract.

## Session and navigation boundaries

Retry belongs to the student who opened the screen. Missing or changed sessions
cannot reuse that retry to send the previous student's command. A precheck
response from a previous session cannot start a new Motor request. The shared
launch handoff also retains its own session binding; Roadmap does not modify it.

Leaving preparation does not resurrect that screen when a late origin refusal
arrives. Already-created late attempts keep the existing recoverable notice;
the change does not cancel an attempt that may have consumed a life.

## Existing inventory recovery

The inventory already offers explicit read retry for 503/unknown failures and
keeps permission failures distinct. Equipment writes must not be automatically
repeated: refresh/reconcile first to avoid overwriting equipment changed in a
different screen. B7 retains these behaviors and includes their existing tests.

## Manual check

Use a student enrolled in a test course and a practical challenge node.

1. In a controlled environment make Courses or Accounting unavailable with no
   valid cached response. Open the node. Expect the translated origin message
   on preparation and no attempt creation after an explicit gate refusal.
2. Press Retry twice while the gate is pending. Expect one gate request, a
   visible loading state, and no Motor request while refusal persists.
3. Restore the origin and retry. Expect one Motor creation and navigation to its
   attempt; returning retains the original course/section context.
4. Leave preparation during the precheck. A late refusal must not navigate back.
5. Try a theoretical node and the student inventory with the same outage;
   verify their translated read recovery and absence of server diagnostics.

No shared service outage should be induced during a demo. These steps need a
controlled test environment; passing unit tests is not shared-demo evidence.

## Automated coverage

`challenge-attempt.service.spec.ts` covers explicit refusal/repeated outage,
recovery, deduplication, context, Motor-only retry, detached navigation and
session changes, alongside existing timeout and late-attempt regressions.
`my-inventory-page.component.spec.ts` covers existing inventory retry policy.
New session text belongs to `attemptGate` in es/en/pt. No other team's source or
UI templates are changed.
