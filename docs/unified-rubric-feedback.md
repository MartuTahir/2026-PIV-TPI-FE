# Unified practical result feedback

## Confirmed cause

The shared practical review page already owns the result table. Its criteria mapper rejected the entire criteria collection whenever any label was blank. Without technical dimensions there was then no table. Published grading feedback was also placed ahead of the common evaluation section and suppressed the technical narrative.

## Sources and precedence

- GET /engine-challenge/attempts/{attemptId}/review: academic result, result.criteria and the technical correction that established that result, identified by correction_id. Criteria numeric values remain authoritative, including explicit zeroes, effective weights, minimums and rectifications.
- GET /practical-challenge/attempts/{attemptId}/llm-grading-rubric/criteria: public metadata of the version pinned to this attempt. Joined by criterion_id; never replaced by the challenge's current rubric. The backend service reads versions.forAttempt(attemptId), after authorizing attempt access.
- GET /practical-challenge/assessment/attempts/{attemptId}/code-reviews/published: student-visible publication and teacher observations. The teacher endpoint is the same path without /published and can also return private drafts. Only published grading feedback supplies table rows or explanations; student presentation explicitly discards grading drafts.
- GET /practical-challenge/attempts/{attemptId}/ai-evaluation: evaluation of tutor usage, kept separate from AI grading of submitted code.

Precedence: result criteria, then existing technical dimensions, then published criterion explanations enriched with pinned metadata. The last fallback does not create rows merely because a rubric exists. Missing names retain their criterion identity; missing numeric values remain unavailable. Published narrative, comments, technical evidence and the teacher editor remain available alongside the table.

## Backend contract limitation and minimum proposal

Read-only verification used the local tpi-practical-challenge/tema-05-frontend-kind-contract checkout, specifically LlmGradingRubricService, LlmGradingCriteriaResponse, GradingFeedbackResponse and GradingScoreCalculator. This is source verification, not a claim about deployment.

GradingFeedbackResponse.Content.Criterion exposes only criterion_id and feedback. The pinned criteria expose label, description and weight, but no achieved score or contribution. Therefore, if Motor result.criteria is absent, the frontend cannot show an achieved score or contribution for an AI publication. The publication grade is a global grade and cannot be distributed among criteria. Feedback text is never parsed as a score.

Minimum proposed backend change: populate result.criteria in GET /engine-challenge/attempts/{attemptId}/review from the immutable, effective published evaluation, with criterion_id, score, weight and contribution (and effective_weight, minimum, minimum_met, not_applicable only when the evaluator actually defines them). Preserve the result/publication revision relationship and the same visibility and authorization rules. If Practical must expose these values to Motor, extend its published grading-feedback projection with the stored numeric criterion results, rather than rerunning the evaluator or deriving them from amended prose. GradingScoreCalculator already produces WeightedCriterion values, but persistence and publication-revision availability must be confirmed before implementing this proposal. No backend files were changed.

## Engine experience breakdown

The engine review response may also include `result.experience_breakdown`. Its `total_awarded` is the authoritative final XP and matches `result.experience`; `rows` report the XP credited to each evaluated rubric row before modifiers, using `criterion-<criterion_id>` identifiers for rubric criteria and `dimension-<DIMENSION>` identifiers when the result is based on technical dimensions. Use `base` only when the engine cannot associate XP with an evaluated row. `modifiers` report the signed deltas for AI adjustment, challenge cap, and an applied XP boost item. The review UI displays row XP alongside the score contribution and lists these adjustments in the experience summary. The experience breakdown may be absent or null for older attempts or when the result is not visible; the UI then keeps the existing fallback behavior. Streak modifiers can additionally report daily and challenge streak boosts and fixed daily goal, daily streak, and challenge streak bonuses, including their XP and coin deltas when applicable.

The table omits rows whose effective weight is zero or whose state is not applicable; a weighted row with zero score contribution stays visible. Weight is the percentage applied to the academic result, not the row's achieved score or XP. The XP bar links rows by their documented IDs only and leaves an unmatched XP row unlinked. Its visual scale includes raw row XP and positive item and streak boosts, because an earlier negative modifier can make those positive amounts exceed the configured maximum while the final award remains capped. The item boost is shown only when the engine reports its modifier; the compact fallback keeps one keyboard action for opening the review.

## Verification limits

Focused unit tests cover technical, AI and mixed rows, absent labels, pinned metadata, missing numeric values, publication ordering, comments, drafts, loading/errors/retry and absence. Existing practical-review tests cover SQL, JavaScript, rectification and tutor usage. Static checks do not replace a browser, keyboard, screen-reader or deployed integration check.

The expanded suite exposed existing Portuguese dictionary drift unrelated to this feature: 15 missing keys under admin.llm.functions.chat and 17 extra keys under admin.aiConsumption.summary.ceiling.edit. Comparing HEAD dictionaries to working dictionaries confirmed the exact same differences after adding the six new keys in all three languages. This unrelated drift remains outside scope. The static UI review reported zero harness blockers and 32 existing suggestions across the feature; the Impeccable detector found no primary findings on the changed templates. No rendered accessibility assessment was performed.
