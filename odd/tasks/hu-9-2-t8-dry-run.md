# HU-9.2-T8 (frontend) — "Try with the model solution" button, polling and per-suite result

> **Historical:** this task describes the dry-run of «Ejecución y límites». #1436 removed the «Probar y publicar» section from the screen and #1512 (issue #1454) deleted its code (`auto-grading/data-access/dry-run/`) and the `autoGrading.dryRun.*` keys; the `errors.byCode.SANDBOX_DRY_RUN_*` texts were removed afterwards. Nothing below describes the current front; the implementation remains in Git history.

Objective: the teacher presses "Probar con la solución modelo" on the auto-grading tab, sees the
progress (queued, running) and, at the end, the score and the result per suite, without reloading.
Branch `feature/hu-9-2-t8-dry-run` (from `develop`). Runner: Vitest (`npm run test`). Taiga: task
ref 9959 (id 9404803), user story HU-9.2 (ref 9905). The Taiga description is the spec, with the
adjustments below (checked against this repo and `tpi-sandbox@ea76a445`).

## Contract (Sandbox, `develop`)

- `POST /api/sandbox/executions/dry-run` (teacher) → `202 { dry_run_id, status, config_sha256 }`.
  Body `{ grading_config, source: { repo, sha }, tests: { repo, sha, path } }`; `sha` is
  `^[0-9a-f]{40}$`; `grading_config` up to 256 KiB.
- `GET /api/sandbox/executions/dry-run/{dry_run_id}` (teacher or admin) →
  `{ dry_run_id, status, config_sha256, created_at, completed_at?, score?, compilation?, suites?, tests? }`.
  `status` ∈ `QUEUED | RUNNING | COMPLETED | TIMEOUT | MEMORY_LIMIT | INTERNAL_ERROR` (a job closed by
  a watchdog arrives as `INTERNAL_ERROR`). `score { earned, max }` only when the job completed;
  `compilation`, `suites` and `tests` only when `status = COMPLETED`.
- `suites[]`: `{ id, status, score?, passed_tests?, total_tests? }`. `tests[]` is **flat**, each with
  `{ suite, class_name, method_name, tags, status }`.
- Errors: Problem Details. `429` with `SANDBOX_DRY_RUN_RATE_LIMITED` (10 per hour per challenge) or
  `SANDBOX_DRY_RUN_IN_PROGRESS` (1 in flight), with `Retry-After` in seconds.

## Adjustments to the Taiga description

- A1 — Results: `tests[]` is not nested in each suite; the pure join groups the flat list by `suite`.
- A2 — `snake_case`: the case-converter interceptor maps keys both ways, so the models are camelCase
  and the service does not use `skipCaseConversion()`. YAML text is a value, so it is not touched.
- A3 — TestBed: pure functions (join, phase mapping, hash) are tested without TestBed (AGENTS.md
  "Testing"); the store slice is tested the way `cards.store-slice.spec.ts` already does.
- A4 — SHA-256: no helper exists (HU-9.3-T4 is not done). T8 adds `sha256Hex(text)` with
  `crypto.subtle` (async, UTF-8, lowercase hex, the same bytes the Sandbox hashes); HU-9.3-T4 reuses it.
- A5 — "Form valid": HU-8.3-T9 (Sandbox validation) is in progress. Until it lands, the button is
  enabled when a profile is selected, the YAML is not invalid (`yamlInvalid`), there is at least one
  card and `validateCards` reports no error. T9 adds its errors to the same `computed`.
- A6 — `source` and `tests`: still to agree with G05 (out of scope of the task). They come from an
  injection token `DRY_RUN_TARGET` (function `challengeId → { source, tests } | null`). Its default
  provider returns `null`, so the button stays disabled with the reason "Falta la solución modelo del
  desafío"; local dev and specs provide fixture values. When G05 defines the data, only the provider
  changes.
- A7 — `sessionStorage` resume after reload (optional in Taiga): left out.

## Specs

- S1 — Service `dry-run.service.ts` (`HttpGenericService`): `start(request)` POSTs
  `${SANDBOX_API_PATH}/executions/dry-run`; `status(id)` GETs `.../dry-run/{id}` (id URL-encoded).
- S2 — Slice `withDryRun` composed into `AutoGradingStore` with `withFeature`, like `withTestCards`.
  State `dryRun: { phase: 'idle' | 'submitting' | 'polling' | 'done' | 'failed' | 'timedOut', dryRunId,
sentConfigHash, result, error, startedAt }`; methods `start()`, `resume()`, `reset()`. The store
  `reset()` also resets the slice, so leaving the page (`ngOnDestroy`) cancels the polling.
- S3 — `start()`: does nothing when the form is not valid (A5), there is no target (A6) or a run is in
  flight. Otherwise compiles the YAML with `compileGradingYaml`, stores `sentConfigHash`, POSTs, and on
  `202` keeps `dryRunId` and moves to `polling`.
- S4 — Polling with `rxMethod` + `timer(2000, 3000)` + `switchMap` + `takeWhile` (decision D1): stops
  on any terminal status and moves to `done`. Three network errors in a row → `failed`
  ("No pudimos consultar el estado", "Reintentar" = `resume()`). Five minutes since `startedAt` →
  `timedOut` ("La prueba sigue en curso", "Seguir esperando" = `resume()` with the same `dryRunId`).
- S5 — POST errors: `400`/`422` as text (under the field when the problem names one); `401`/`403`
  "No tenés permiso para probar la corrección"; `429` a generic message with the `Retry-After` when
  present (the real copy is HU-9.4-T3); `5xx` and network "Probá de nuevo".
- S6 — Pure join `joinSuites(result, cards)`: per suite, name looked up by card `id` (falls back to
  the suite id when the card no longer exists), status, earned/max points, passed/total tests and its
  tests (`className#methodName`, status) from the flat list.
- S7 — Section component "3. Probar y publicar" under the tests section of `auto-grading-page`
  (container in `pages/`, presentation in `ui/`): the button with the disabled reason in text; text and
  kit icon per state (`QUEUED` "En cola", `RUNNING` "Corriendo", `COMPLETED` "X de 100", `TIMEOUT`,
  `MEMORY_LIMIT`, `INTERNAL_ERROR`, `compilation.status = FAILED` "La solución modelo no compila");
  per-suite result with each suite's tests in a `GenericDisclosure`; a hint "sobre una configuración
  anterior" when the current YAML hash differs from `sentConfigHash`.
- S8 — Accessibility: one `aria-live="polite"` region announces only phase changes; status never by
  color alone; kit components only (`GenericButton`, `GenericStatusIcon`, `GenericCallout`,
  `GenericDisclosure`, `GenericDataList` or the closest kit list; checked in the `.d.ts` once
  `node_modules` is installed, UI-kit issue if something is missing).
- S9 — i18n: keys under `autoGrading.dryRun.*` in `es.json` and `en.json`, used only through `t`.
- S10 — Mock in `mock-server/sandbox-dry-run-api.mjs` (pattern of `practical-launch-api.mjs`):
  `QUEUED → RUNNING → COMPLETED` by number of GETs, two results (70/100 and 100/100) and an
  `INTERNAL_ERROR` variant, JSON shaped as the contract above.
- S11 — Tests:
  - `dry-run.service.spec`: URL and method of the POST and the GET; body keys camelCase in, no
    `skipCaseConversion` context.
  - `dry-run.store-slice.spec` (fake timers): `startDoesNotSendWhenTheFormIsInvalid`,
    `startDoesNotSendWithoutATarget`, `startKeepsTheDryRunIdAndTheSentHash`,
    `pollsEveryThreeSecondsAndStopsOnCompleted`, `stopsOnTimeoutMemoryLimitAndInternalError`,
    `threeConsecutiveNetworkErrorsMoveToFailed`, `afterFiveMinutesMovesToTimedOutAndResumeContinues`,
    `resetCancelsThePolling`, `a400WithAFieldIsProjectedOnThatField`, `a429KeepsTheRetryAfter`.
  - `join-suites.spec`: `mapsPointsAndTestsPerSuite`, `keepsSuitesMissingFromTheForm`.
  - `sha256-hex.spec`: known vector (`""` and an ASCII + accented string).
  - Component spec: visible text per phase and per terminal status, disabled reason.

## Decisions to approve

- D1 — Polling with `rxMethod` (from `@ngrx/signals/rxjs-interop`, already a dependency) inside the
  slice, as Taiga proposes. The repo has no `rxMethod` yet; the only polling precedent is
  `enrollment-wait.service.ts` (`concat(of(…), timer(…))` in a service). `rxMethod` keeps the state and
  its cancellation in the store, where `reset()` already lives.
- D2 — A6 (token with a `null` default) instead of hardcoding demo repos in the page.

## Tasks

- [x] T1 — S1, S6, A4: models, `dry-run.service.ts`, `join-suites.ts`, `sha256-hex.ts` and specs. Route: inline.
- [x] T2 — S2-S5, A5, A6: `withDryRun` slice, `DRY_RUN_TARGET` token, store wiring and spec. Route: inline.
- [x] T3 — S7-S9: section component (container + `ui/`), i18n keys, component spec. Design skill,
      accessibility and Impeccable before touching templates. Route: inline.
- [x] T4 — S10: mock-server handler and registration. Route: inline.
- [ ] T5 — Gate: `npm run verify`, `npm run ui:review:pr`, `/impeccable audit`; PR draft to `develop`.

## Log

- L1 (19/10/2026, Martín): PR #799 approved; "Tu HU-9.2-T8 la podés arrancar hoy mismo". Taiga task
  unblocked by Martín the same day (HU-8.3 T5 to T8 in `develop`, `fd1887aa2`).
- L2 (20/10/2026, user): "si dale arrancá con el plan". Contract and repo checked; adjustments A1-A7.
- L3: Open dependencies, none blocking: HU-8.3-T9 (validation) and HU-8.3-T13 (cards ↔ `grading.yml`),
  both in progress by Atampiz and touching `auto-grading.store.ts`, the page and the dictionaries.
- L4 (20/10/2026, T1-T4 done; T5 pending). Evidence:
  - RED then GREEN per unit. T1: the service, join and sha256 specs failed with TS2307 (modules did
    not exist), then 9 tests green. T2: the slice spec failed the same way, then 18 green; the two
    store wiring tests failed with TS2339 (no `setChallengeId`, `dryRun`, `start`), then green; the
    auto-grading data-access folder ended at 172 green. T3: the panel and section specs failed with
    TS2307, then 27 + 6 green, plus the page spec at 24 (one new test). T4: the mock spec failed
    with module not found, then 8 `node --test` tests green.
  - Lint: ESLint 0 errors, 90 pre-existing warnings, none in the new files. Prettier flagged this
    plan file; it is formatted in this commit.
  - Deviations: (1) the slice reset method is `resetDryRun()` (the store `reset()` calls it) to
    avoid a name clash. (2) The slice state has an extra `sentYaml`, so the stale hint compares text
    synchronously; `sentConfigHash` is still the client SHA-256. (3) The store got `_challengeId`
    and `setChallengeId()`, called by the page after `reset()`, because the target is resolved per
    challenge. (4) The service passes `SKIP_ERROR_TOAST` (never `skipCaseConversion`), so errors show
    inline only. (5) Panel outputs are `run` and `keepWaiting`: `start` and `resume` are native DOM
    event names (lint `no-output-native`). (6) `DRY_RUN_TARGET` is injected as optional with a null
    fallback so `Injector.create` specs work; two existing specs now provide `DryRunService`.
    (7) `toDryRunError` is covered through the slice spec only. (8) Contract checked against
    `tpi-sandbox`: suite `score` is `{ earned, max }`, `compilation.status` is `OK|FAILED`, the 429
    problem has `retry_after_seconds` and `errors[].field`. (9) Local node is 24.14.1, below the CLI
    minimum: runs used a preload that fakes `process.version`, and `ng lint` needed
    `--max-old-space-size=8192`.
  - Open: no dev provider for `DRY_RUN_TARGET`, so the button stays disabled locally; the dev proxy
    sends `/api/v1/sandbox` while the store uses `/api/sandbox` (pre-existing).
- L5 (20/10/2026, review of T1-T4). Correction to L4 (8): the 429 body carries the wait in
  `params.retryAfterSeconds` (`DryRunChallengeLimitIntegrationTest`, `$.params.retryAfterSeconds`),
  not `retry_after_seconds` at the root. Four fixes, each RED then GREEN:
  - The auth interceptor rethrows an `ApiError` without headers, so `Retry-After` never reached the
    screen; the spec built the problem with the wait at the root. RED: `{ kind: 'rateLimited' }`
    without the wait. Fix: read `params.retryAfterSeconds`.
  - A rejected `sha256Hex` left the phase in `submitting` (button disabled as in flight, no way
    out). RED: phase stayed `submitting` plus an unhandled rejection. Fix: reject handler → `failed`
    with `unavailable`.
  - The button was `primary`; the task makes "Publicar" the only primary action. RED:
    `expected 'primary' to be 'secondary'`.
  - Timeout, memory and internal error texts restored to the task copy ("La solución modelo
    superó…", "…por un problema de la plataforma, no de tu configuración"). RED on the three texts.
  - GREEN: slice 19/19, panel 28/28; the whole `auto-grading` folder plus `dictionaries.spec` in one
    run, 25 files, 297 tests passed. `check:fast` OK.
  - Node updated to 24.20.0 (winget `OpenJS.NodeJS.LTS`), so the `process.version` preload of L4 (9)
    is no longer needed.
  - `npm run verify`: 2 pre-existing failures on `develop` (`2c519febc`), reproduced there in the
    same environment: `cohort-settings-page` 40/40 (`ctx.rulesResource.error is not a function`) and
    `student-course-card` 1/14. The other 5 files of L4 failed only in the full run, which had
    overlapped with a second run; alone on this branch they pass (10 files, 452 tests).
- L6 (20/10/2026, Impeccable audit of the panel, code only: nothing rendered). Three P2 fixed, each
  RED then GREEN:
  - Focus was lost on start: the clicked button becomes `disabled` and drops the focus to `<body>`
    (WCAG 2.4.3). Fix: the live region takes `tabindex="-1"` and the focus on start.
  - The disabled reason was visible but not tied to the button. `generic-button` does not forward
    `aria-describedby`, so the button is now a native `<button genericButton>` with
    `aria-describedby` pointing to the reason.
  - A `400`/`422` showed the wire field and the English detail ("grading_config: Invalid request").
    Fix: own text by the part the field names (`grading.yml`, the model solution, or generic); the
    Sandbox field and detail are no longer shown.
  - P3 in passing: "noTarget" ends with a period like the other reasons.
  - GREEN: panel 32/32; `auto-grading` plus `dictionaries.spec`, 25 files, 301 tests. `check:fast` OK.
- L7 (20/10/2026, local preview in Chrome: `ng serve -c preview` + `AUTO_GRADING_PREVIEW_MOCK=1`).
  End to end OK: disabled reason, focus to the status on start, "En cola", "70 de 100 puntos", suite
  disclosure. One bug found, RED then GREEN:
  - The button was enabled while a card had no class ("Indicá la clase de prueba"): the slice only
    reads `cardErrors` (`validateCards`), and the class and methods are validated against the test
    tree (`validateClassMethods`), which the store does not hold. Fix in `dry-run-section`: it gets
    the template files, builds the tree and turns those errors into `cardErrors` (before `noTarget`);
    the store and A5 stay as they were. RED: 5 tests (button enabled, page did not pass the files).
  - "Pruebas: 0" in the preview is not a mock bug: `applyGradingYaml` reads only the profile and the
    limits; suites → cards is HU-8.3-T13. The preview doc now says to add a card by hand.
  - GREEN: `auto-grading` plus `dictionaries.spec`, 26 files, 312 tests. `check:fast` OK.
- L-keep-local (21/10/2026, user decision): the local preview setup (`preview` configuration in `angular.json`, `environment.preview.ts`, the `dryRunFixture` flag, the fictional dry-run target and the mocks under `mock-server/`) is NOT part of develop. The L7 steps above describe a setup that lives only in the local working copy. `DRY_RUN_TARGET` now defaults to the resolver that knows no challenge, so the button stays disabled with its reason until G05 defines the data.
