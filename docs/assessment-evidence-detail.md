# Assessment evidence — event detail contract (US #6437, #6579)

The teacher evidence panel lets a professor open the detail of one timeline fact on demand
(`GET /events/{eventId}/payload`). This document freezes the **presentation contract**: what
each event type renders, what the erasure notice shows, and which states the detail view can
take. It is derived from the backend read model and the shared event catalog; the frontend
never invents payload shapes that the backend does not write.

## Read contract (backend, verbatim)

- Route: `GET ${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/{attemptId}/evidence/events/{eventId}/payload`
  (`/api/practical-challenge/...` through the gateway). Read-only; `ROLE_PROFESSOR` plus the
  evidence access policy.
- `200` returns the **stored payload verbatim** as a free-form JSON object. Member names are
  camelCase (they are the JCS-signed event data); the shared case-converter interceptor's
  `snakeToCamel` is a no-op on them, so the frontend reads the payload as stored.
- `200` with the **CON-008 erasure marker** when the payload was erased:
  `{"erased": true, "erasureEventId": "<uuid>"}`. The same response carries
  `Link: <.../events/<erasureEventId>/payload>; rel="related"`. Following the audit route
  through the same payload read returns the audit payload
  `{ targetEventIds[], targets[{eventId, payloadHash}], actorId, reason, erasedAt }` and
  never the removed content. The frontend builds the audit route from `erasureEventId`
  (the Link confirms it; the frontend cannot read response headers through `httpResource`).
- Problems (CON-600): `403 access-denied`, `404 event-not-found` (or `attempt-not-found`),
  `503 assessment-disabled`.

## Lazy read guarantees (#6438, #6440)

- **No payload read on page load or timeline paging.** The read fires only when the professor
  asks for the detail of one event; a 20.000-event attempt never fires 20.000 reads.
- **One selection, one read.** Selecting an event issues exactly one payload read; selecting
  another replaces the previous request. Closing the drawer discards the selection and does
  not touch the timeline (items, cursor, filters and highlight survive).
- **Retry is scoped.** The retry action re-issues only the failed read.
- Erased events are openable: the read returns the marker and the drawer shows the erasure
  notice, never the removed content.

## Per-type presentation (#6579)

Families below render structured, readable views. Every field is read defensively: a missing
or wrongly-typed field is simply not shown, and no raw HTML is ever injected. Value labels
come from i18n; an unknown code renders verbatim (same rule as flag codes, CON-501).

### File changes

- `FILE_CHANGED` — `path`, `op` (`CREATE`|`MODIFY`|`DELETE`|`RENAME`), `linesAdded`,
  `linesRemoved`, `diff?` (unified, bounded; producers always send it, the shared fixture
  omits it). Renders the path, the localized op, the `+added/-removed` counts, and the diff
  in a code block when present.
- `FILE_SNAPSHOT` — `path`, `contentHash`, `content?` (bounded). Renders the path, hash, and
  the bounded content in a code block when present.

### Terminal

- `PTY_COMMAND` — `command`, `cwd`, `startedAt`. Renders the command in a code block plus
  `cwd` and `startedAt`.
- `PTY_OUTPUT` — `chunk`, `truncated`. Renders the chunk in a code block and an explicit
  "truncated" note when `truncated` is true.

### AI tutor

- `AI_REQUEST` — `clientRequestId`, `interactionKey`, `aiPolicy`, `message`, `contextDigest?`.
  Renders the message text, the interaction key, and the policy/digest when present.
- `AI_RESPONSE` — `interactionKey`, `state` (`completed`|`blocked`|`unavailable`), `message`,
  `conversationId`, `latencyMs`, `llmInteractionId?`, `model?`, `tokens?`, `guardAction?`.
  Renders the message text, the localized state, latency/model and the remaining ids when
  present.
- `AI_REJECTED` — `reasonCode` (`LIMIT`|`SESSION_NOT_ACTIVE`|`POLICY_UNKNOWN`|`UPSTREAM_ERROR`):
  generic view (no structured renderer yet).

### Executions

- `RUN_STARTED` — `runId`, `kind` (`BUILD`|`RUN`|`TEST`), `toolchainAlias`, `imageDigest`,
  `command`. Renders the localized kind, the command in a code block, and the run metadata.
- `RUN_FINISHED` — adds `exitCode`, `durationMs`, `terminatedBy`
  (`EXIT`|`TIMEOUT`|`OOM`|`CANCELLED`|`DAEMON_ERROR`), `testSummary?`
  (`passed`|`failed`|`skipped`). Renders the exit code, the duration, the localized
  termination and the test summary counts.

### Pushes

- `GIT_PUSH_ACCEPTED` — `ref`, `oldSha`, `newSha`, `commitCount`, `packBytes`,
  `changedFiles[]`, `addedLines`, `removedLines`, `clientTrigger?`
  (`STUDENT`|`AUTO_PERIODIC`|`SUBMIT`). Renders the ref, the commit count, the
  `+added/-removed` lines, the changed files and the localized trigger when present.
- `GIT_PUSH_REJECTED` — `ref`, `reasonCode`
  (`FORBIDDEN_REF`|`FORCE_PUSH`|`DELETION`|`ATTEMPT_NOT_ACTIVE`|`SESSION_NOT_ACTIVE`|`PACK_TOO_LARGE`),
  `claimedOldSha?`, `claimedNewSha?`. Renders the ref and the localized reason code.

### Everything else

Any other type (`SESSION_*`, `HEARTBEAT`, `ENV_REPORTED`, `EGRESS_BLOCKED`,
`PAYLOAD_ERASED`, `ATTEMPT_FROZEN`, `AI_REJECTED`, verdicts, unknown future types —
CON-900) renders the **generic field list**: every top-level primitive field as
`label: value`, nested arrays/objects as compact JSON in a code block. An unknown type must
never break the drawer.

## States

| State      | Trigger                                      | Presentation                             |
| ---------- | -------------------------------------------- | ---------------------------------------- |
| `loading`  | read in flight                               | spinner                                  |
| `ready`    | value + no marker                            | per-type view above                      |
| `erased`   | value is the CON-008 marker                  | erasure notice + permitted audit (below) |
| `denied`   | 403 / `access-denied`                        | access callout, no retry                 |
| `notFound` | 404 / `event-not-found`, `attempt-not-found` | not-found state, no retry                |
| `disabled` | 503 / `assessment-disabled`                  | disabled callout + retry                 |
| `error`    | any other failure                            | error callout + retry                    |

### Erasure notice (#6439)

When the payload read returns the CON-008 marker, the drawer states that the content was
retired and that the academic history (identity, times, hashes, chain) is preserved. When the
marker carries an `erasureEventId`, the detail also reads the audit event payload through the
same authorized route and shows the permitted audit: localized `reason`
(`CREDENTIAL_EXPOSURE`|`PERSONAL_DATA_EXPOSURE`|`SENSITIVE_DATA_EXPOSURE`), `erasedAt` and
`actorId`. The removed content is never requested again and never rendered; if the audit read
fails, the notice stands alone — no invented audit data.

## Accessibility and i18n

- The drawer is the accessible container (`generic-drawer` + `OverlayFocusDirective`); its
  title names the fact (`type` + timestamp) and the close control is labelled.
- Event content is text, never an image of text; the truncated/erased facts are stated in
  words, not only colour.
- Every string lives in `es.json` and `en.json` under `evidencePanel.detail.*`; the raw code
  is the fallback for unknown enum values (never a blank cell).

## Sources

- Backend: `EvidenceReadController`, `AssessmentEventPayloadService`, `TimelineSummaryDerivation`,
  `EvidenceErasureRepository`, `docs/app_doc/assessment-evidence-read.md`,
  `docs/app_doc/assessment-erasure.md`, `docs/app_doc/assessment-event-contract.md`, and the
  shared contracts of `openspec/changes/assessment-environment/specs/shared-contracts`.
- Frontend: `evidence-panel.service.ts`, `evidence-panel.state.ts`, `evidence-event-detail.state.ts`,
  `evidence-event-detail.component.ts`.
