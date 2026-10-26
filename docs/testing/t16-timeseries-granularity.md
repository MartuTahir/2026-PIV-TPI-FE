# T16 - Always send granularity for timeseries

Reviewed against `origin/develop` at `554f8c0e6` while integrating it into `fix/t17-budget-validation-feedback`.

## Evidence and current behavior

The QA plan in `correcciones-llm.pdf` (pages 18, 27 and 30) records a direct course request to `/courses/{id}/ai-consumption/timeseries` without `granularity`, returning 422. Adding `granularity=day` returned 200. The backend parameter is required; this evidence does not itself establish that a current frontend caller omits it.

The current active frontend timeseries caller is `AiConsumptionService.timeseriesResource`, targeting `/api/llm/admin/consumption/timeseries`. It explicitly sends the required `TimeseriesQuery.granularity`. The timeseries page always builds that query with a valid `day`, `week` or `month`; an absent or invalid URL value uses the existing `week` default. The comparison request explicitly uses `month`.

The course-teacher consumption screen has no evolution chart or timeseries call: its existing course service requests only the summary, domain totals and budgets. Do not reintroduce a removed chart or send `granularity` to unrelated summary endpoints to close this task.

No production-code correction is necessary for T16 in this develop snapshot. Keep the existing mandatory query type and HTTP parameter construction rather than inventing a new default in the backend or adding unused frontend endpoints.

## Focused regression checks

Existing HTTP service specs check the explicit `week`/`day` parameter and optional domain. Page specs check initial `week`, changing to `month`, comparison `month`, and recovery from an invalid URL value. The users-page specs are included only because that file had merge conflicts during this integration.

```sh
npm test -- --include="src/app/features/admin/slices/17-ai-consumption/data-access/ai-consumption.service.spec.ts" --include="src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.spec.ts" --include="src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.spec.ts"
```

These tests use simulated HTTP and do not query or modify production. Confirm the test-run result separately; this source review alone is not a live-deployment verification.

## Local verification result

On 2026-10-24, the three focused spec files passed: 127 tests, no failures. The scoped check:fast for the merged service spec passed. No production requests were made. The integration was committed as `8f7b4768e` and published on `fix/t17-budget-validation-feedback`; its normal pre-push verification passed.
