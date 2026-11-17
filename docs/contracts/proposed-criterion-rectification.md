# Proposed contract: teacher criterion rectification

Status: **proposal for cross-team review**, not an implemented or agreed contract. This document describes additive changes and rollout gates; it does not authorize a production deployment. Evidence below comes from local checkouts, whose branch and deployment status must be checked before implementation.

## Observed contracts and boundaries

- Practical `CodeReviewController` exposes teacher-only `POST /assessment/attempts/{attemptId}/code-reviews/grading-feedback/draft`, `PATCH .../draft`, `POST .../draft/comments`, `POST .../draft/publish`, and `DELETE .../draft`. The PATCH changes text only. Publication and private draft use different views; the student receives only the publication.
- Practical `GradeRectifiedPayload` publishes `CHALLENGE_GRADE_RECTIFIED` v1 with `attempt_id`, `grade_revision`, `previous_quality`, `quality`, `audit_id`, `reason`, `performed_by_user_id`, `rectified_at`, and optional `minimums_waived`. Motor `GradeRectificationFact` reads a global quality, not criterion results. Practical `CorrectedCriterion` already has `criterion_id`, `label`, `weight`, `score`, `source`, `description`, `feedback` and `scoring_guidance` for an original correction; its availability in every revision has not been established.
- Motor's review exposes result criteria and `experience_breakdown`; a rectification summary can coexist with original rows. Motor academic revisions start at 1. Accounting uses result revision 0 for initial settlement, then matches Motor's rectification revision (2 onward): see `AccountingRevisionCorrelation`. Do not use a blanket offset.
- Accounting's `docs/contracts/accounting-service.asyncapi.yaml` (local `item-consumption-contract` checkout) consumes Motor's `CHALLENGE_RESULT_RECTIFIED` on `challenges.events`, replies with `LIQUIDATION_ADJUSTED` or `LIQUIDATION_ADJUSTMENT_REJECTED` on `accounting.events`, and ignores XP. Its documented behavior adjusts coins/lives only on a verdict change; with the same verdict it records the revision without moving them. Its adjustment replies are marked handler-only, not verified through a broker. The local AsyncAPI includes newer changes than Skill Hub's v2.17.0 reference; owners must establish the deployed version.

## Ownership and numerical contract

Practical owns the teacher draft, the immutable published criterion revision, its source audit and the authoritative **source quality**. Motor owns applying an academic result, the final score/verdict and XP calculation under the frozen attempt policy. Accounting owns its coin/life/item ledgers and never computes XP. The front sends user input and renders confirmed outputs; it is not an authority for XP or the final grade.

The requested input is **weighted contribution**, not a new weight. Propose storing accepted criterion `score` on the existing 0–100 scale and transmitting decimal `contribution` as an explicit teacher input and audit value. Effective weight, applicability, minimum and scoring policy come from the attempt's frozen snapshot and cannot be edited here. For a positive effective weight `w`, `score = contribution * 100 / w`; require `0 <= contribution <= w`. A zero-weight, missing or non-applicable row is not editable. A single rounding rule and decimal scale must be agreed by Practical and Motor and tested at boundaries; do not use binary floating point. Reject values that cannot be represented faithfully under the agreed rule rather than silently changing the professor's input. XP is calculated by Motor from its own frozen policies, not by scaling previously awarded XP.

## Proposed Practical HTTP additions

Keep the current routes and payloads working. Add an optional `criteria_edits` array to `PATCH .../grading-feedback/draft`; omitted means keep the current draft. Existing `criterion_feedback` remains supported for old clients. New clients must not send both ways of editing the same criterion in one request; reject ambiguous input. Exact schema and validation errors are proposed, not already deployed:

```json
{
  "base_revision": 3,
  "criteria_edits": [
    { "criterion_id": "correctness", "feedback": "Revised explanation.", "contribution": 12.5 }
  ]
}
```

`base_revision` is the effective publication revision the draft derives from; use a separate draft version or ETag for concurrent edits to the same draft. Each entry is a partial update: omitted fields retain the draft's current value; reject null, blank feedback, unknown/duplicate IDs, invalid decimal, out-of-range contribution and non-editable criteria. Clarify existing clients' behavior before making revision guards mandatory: for the new numeric-edit capability require an explicit concurrency token; do not break legacy text PATCH. Return the updated draft with accepted values and the immutable base revision. Never expose another teacher's private draft to a student.

`POST .../draft/publish` must permit text and/or criterion-score changes without a line comment. In one transaction validate revision, criteria and policy, create an immutable full criterion snapshot, record actor/reason/time and queue the existing rectification flow through an outbox. Require an explicit reason for a numeric revision, with an additive request body or new versioned route after confirming old clients' empty-body behavior. A repeat with the same idempotency key and identical request returns the same publication; a different body with that key conflicts. No-op text edits need not create an academic revision. A text-only publication must not emit a spurious score adjustment.

Use stable `problem+json` codes, not backend prose, for stale publication/draft, unknown criterion, non-editable criterion, invalid contribution, and unavailable frozen snapshot. Include field paths and non-sensitive bounds in `errors[]` / `params`. Keep existing error types and permissions. Exact codes require agreement with the error catalogue.

## Proposed Practical → Motor contract

Extend the existing `CHALLENGE_GRADE_RECTIFIED` v1 payload **additively** with an optional complete `criteria_snapshot` for a criterion revision, linked to the same `grade_revision` and `audit_id`. Each element carries the existing `CorrectedCriterion` fields, plus effective weight, contribution, applicability and minimum outcome only where defined by the frozen source. Example, payload fragment only:

```json
{
  "attempt_id": "<uuid>",
  "grade_revision": 2,
  "previous_quality": 100.0,
  "quality": 87.5,
  "audit_id": "<uuid>",
  "reason": "Teacher correction",
  "performed_by_user_id": "<user-id>",
  "rectified_at": "2026-11-17T15:00:00Z",
  "criteria_snapshot": [
    {
      "criterion_id": "correctness",
      "weight": 25.0,
      "score": 50.0,
      "contribution": 12.5,
      "feedback": "Revised explanation."
    }
  ]
}
```

The fragment is illustrative: the real snapshot contains **all** applicable criteria, not only the changed one; preserve all existing required fields and envelope. Specify the relation between `weight` and effective weight rather than silently changing the existing meaning. Practical and Motor must agree on minimum re-evaluation, rounding, passing threshold, applicability and any manual override before activation. A grade-only v1 event with no snapshot keeps the existing behavior; missing snapshot is never interpreted as an empty rubric or zeroes.

**Compatibility gate:** first deploy Motor support that validates and persists the full snapshot atomically with the applied revision, exposes its processing status, and passes old-payload tests. Only then enable Practical's numeric publication. An old Motor silently ignoring an unknown field would apply the grade but retain original rows, so additive JSON alone is not sufficient for a safe rollout. If tolerant-reader behavior cannot be guaranteed, negotiate a versioned event and capability gate. Use the existing transactional outbox, event key and envelope conventions; do not introduce a second independently applied grade event. Deduplicate event and audit identities per tenant, detect same identity with different content, and handle retries, stale revisions, gaps and out-of-order events explicitly.

## Proposed Motor → front projection

Extend the existing review response without removing existing fields. For the current `result_revision`, return the effective criterion snapshot, score and contribution using existing field names and add an optional source audit/publication revision link. Keep the original snapshot separately accessible for audit, never silently label it current. The response must not combine a score from revision N with rows from N−1. For old attempts or a grade-only rectification, retain the existing original breakdown and explicitly identify it as original/unavailable; do not allocate the global adjustment among rows.

Expose independent academic and economic processing states, for example `PENDING`, `APPLIED`, `REJECTED` or `UNAVAILABLE`, with revision identifiers. These names are proposed and must be reconciled with existing state contracts. Publication may succeed while Motor or Accounting is pending: do not present the result or rewards as settled until the relevant confirmation has arrived. A text-only edit can be published without implying XP changed.

## Motor → Accounting and XP

Reuse `CHALLENGE_RESULT_RECTIFIED` and its existing correlation and reply flow when Accounting-owned values must be revisited. Confirm the deployed AsyncAPI and exact `status` / `target_coins` semantics with Accounting before enabling. The current contract does **not** recalculate coins on a same-verdict score change. If product policy requires that behavior, Accounting must explicitly extend and version/feature-gate its semantics, document how target amounts and rounding are derived, and return idempotent compensating movements; otherwise state that same-verdict coins remain unchanged. Do not re-consume items as a new attempt. Preserve existing shield, life, reversal and pending-hold policy. Motor computes XP and owns its adjustment; do not send XP to Accounting as though it settles XP.

Correlate with tenant, attempt, source `audit_id`, source `grade_revision`, Motor `result_revision`, published event ID, Accounting `correlation_id` and its returned revision/outcome version. Accounting's initial revision is 0, Motor's initial revision is 1; subsequent rectification numbers match. A rejected or delayed liquidation must not roll back or disguise the already published source review: expose pending/rejected state, retry only according to the established contract, and provide an operator reconciliation path.

## Release and verification

1. Agree owner-by-owner on schemas, decimal/rounding policy, minimums, finality, XP and same-verdict rewards. Update each service's OpenAPI/AsyncAPI, event examples, and Skill Hub contract; do not label this draft as accepted.
2. Ship backward-compatible Motor readers, persistence and projections before enabling Practical writes. Confirm that the effective revision and all criterion values survive a restart and an old event without a snapshot.
3. Ship Accounting changes only if policy requires them; verify current deployed capability. Exercise real-broker adjustment and rejection flows, since the local contract marks these replies handler-only.
4. Enable new Practical publication behind a capability/feature gate; keep legacy clients and grade-only flows working. Replace the local frontend preview only after the service reports readiness.
5. Test an edited criterion with the same and changed verdict; weights/rounding and failed minimums; multi-criterion edits; zero, missing and not-applicable weights; stale draft and concurrent teachers; duplicate and conflicting events; ordering gaps, delayed/outage recovery and tenant isolation; old historical attempts; partial reward settlement; repeat publication and reversal after rectification. Assert original vs effective history, visibility, totals, XP and ledger movements across all three services.
