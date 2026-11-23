# Assessment evidence — event detail contract (US #6437, #6579)

The teacher view uses a versioned bilingual catalog and a contextual Apache ECharts
dashboard backed by the authorized telemetry API. Group/type selections filter cached
timeline metadata; chart predicates requiring stream/origin use the authorized API.
Payloads remain lazy. This is a **local,
unpublished integration**, not a production acceptance claim. Earlier Grafana and native
single-series verification records below are historical.

The teacher evidence panel lets a professor open the detail of one timeline fact on demand
(`GET /events/{eventId}/payload`). This document freezes the **presentation contract**: what
each event type renders, what the erasure notice shows, and which states the detail view can
take. It is derived from the backend read model and the shared event catalog; the frontend
never invents payload shapes that the backend does not write.

## Explorar proceso: the process explorer (2026-11-22)

The sub-tab no longer lists raw events. `app-evidence-process-explorer` (in `ui/evidence-process-explorer/`) reads
the attempt as **moments**, built only from what the screen already has: the full timeline snapshot (`TimelineItem[]`
with `preview`), the summary (`sessions`, `gaps`, `flags`) and the AI usage read. No new endpoint is called and no
payload is read to draw a row; payloads stay lazy and are shown by the existing `app-evidence-event-detail`.

- **A moment** is one thing that happened, as a teacher would tell it: an AI turn with what it did, an agent edit with
  its resolution, a command with its output, a time away from the app, a push, a stretch without signals (gap). It is
  built from one or more recorded events and nothing is removed from the evidence (`data-access/evidence-moments.ts`,
  types in `evidence-moments.models.ts`). Capture bookkeeping (heartbeats, starter files, snapshots, bare focus events,
  reads of one agent turn) is **technical**: hidden until "Eventos técnicos" is on, a search is typed, or one is selected.
- **Phases** (`tramos`) group the list: the start, before the AI, one per AI turn, after the AI, the work, the delivery.
- **Signals vs technical notes.** `evidenceSignalSections(flags)` splits the flags: `review` and `integrity` are shown
  as signals (the signal board pages them two at a time, each with "Ver en el recorrido"); `technical` ones sit in a
  collapsed "Notas técnicas" disclosure. A row carries a signal badge only for review flags; `CLOCK_SKEW` and the like
  never badge a row. Signals orient the review, they do not prove misconduct.
- **Lanes.** The swimlanes draw every moment by category (AI, files, terminal, focus, session) over time, with zoom,
  presets (whole attempt, work with the AI, delivery), drag to pan and keyboard steps. They dim what the filters hide.
- **Filters** are one fixed-height row under the app header: search (subject, paths, commands, questions: never
  translated text), category chips with counts, "Solo señales" and "Eventos técnicos". Toggling never reflows.
- **Fixed work area.** The list and the inspector have a height tied to the viewport and each scrolls inside, so
  selecting a moment never changes the page height. Below 1100px (container query) they stack with automatic heights.
- **Keyboard.** `j` / `k` next and previous visible moment, `/` search, `c` cite the selected moment, `0`-`5` all /
  AI / files / terminal / focus / session. Ignored in a text field or with ctrl, meta or alt.
- **References.** A flag in the header, a signal, a link of another tab (`onTelemetryReference`) asks the explorer to
  reveal an event (`revealEventId`); it selects the moment, scrolls the work area into view and focuses the inspector.
  When the snapshot is complete and holds no such event the explorer answers `revealHandled(false)` and the page falls
  back to the legacy chronology.
- **Marks from the screen.** The teacher cites moments (a gap cannot be cited), a tray counts them and a
  `GenericDrawer` holds the form (motive, severity, rationale 20-2000 characters, the cited list). Severity above
  `OBSERVATION` needs two or more cited events, at most 100 events. The page saves it with
  `ReviewMarksService.create(attemptId, mark, true)` and `confirm: false` (`saveMark`), reloads "Mis marcas" and bumps
  `markSavedTick`, which empties the tray and the form. The quick mark of the legacy chronology (`saveQuickMark`) uses
  the same write.
- **Legacy fallback.** While `chartSelection` is set (an exact reference with no moment, or a chart bar) the page shows
  the previous trail instead: header, the "filters applied / clear" bar, `app-evidence-timeline` with its remote paging
  and the quick mark modal. Clearing the selection returns to the explorer. The legacy timeline is unchanged; the notice,
  the three stat cards and the "flagged only" view left this tab (the strip and the signal board replace them).

## Explorar proceso and Origen y proceso (2026-11-20)

The two tabs no longer repeat each other (design: `docs/superpowers/specs/2026-11-19-evidence-process-tabs-design.md`).

- **Explorar proceso** (as of 2026-11-22 the section above; the rest of this list describes the legacy chronology) was the attempt step by step: the signal notice, the stat band and the trail. The band
  keeps its captured activity; the AI spend lives in Origen y proceso only. The evidence summary chart left
  this tab: the trail and Origen y proceso tell the same.
- **One row per AI turn.** A turn is the row of the request that opened it, named by the student's question
  (`questionPreview` of the AI usage read) and qualified by its steps, tools and edits. There is no expand
  button: the other events of the turn only show as rows when a flag or a mark reveals one of them, or when a
  subfilter or a search lists the events one by one. A request without a turn (web tutor) folds the answers
  that follow it until the next request.
- **Subfilters name their category.** `generic-filter-chips` only carries its `label` as `aria-label`, so a
  visible caption ("Dentro de Tutor IA") sits above the chips, with a hint on how the tutor rows group.
- **The detail of a turn is its conversation.** The request that opened a turn shows `app-evidence-ai-turn`
  directly (spend line first: steps, time, input and output tokens, model), with the request facts folded in a
  `generic-disclosure` ("Datos del pedido"). "Ver la salida" of a command (a button) opens its output in the inspector, which then offers **Volver** to
  the turn it came from (`detailTrail` of the timeline; a click on a row starts over). It opens the first
  output chunk after the command among the loaded rows; otherwise the page reads it
  (`EvidencePanelService.readEvent` / `readCommandOutput`, the timeline read with `event_id` or `from_ts`) and
  opens it beside the list, so the filter and the open turn stay as they were. "Ver el comando" of an output
  is a button too and goes back the same way.
- **Subfilters offered.** The tutor offers its requests, answers, turns and blocks; its tools and agent edits
  read inside the conversation, and the AI settings changes are not offered. The `other` category leaves out
  the session bookkeeping (`ENV_REPORTED`, `SESSION_STARTED`, `SESSION_STATE_CHANGED`,
  `SESSION_CONSENT_RECORDED`): those events stay in the list, without a filter of their own.
- **Origen y proceso** is the whole attempt in figures: two panels side by side, stretched to the same height
  (`app-evidence-origin-overview`), and the build-up of the code below them at full width. The overview reads
  the AI usage, the usage profile (only with AI activity) and the provenance once each and hands them down.
  - **Uso de IA** (first panel): the policy, the spend as framed stats (messages, turns of the limit with a
    bar, steps, tokens with input and output; the budget's steps shown once), what the student asked, the
    feedback and the policy denials. The note that the profile never grades sits behind the "i".
  - **Origen del código** (second panel): the key metrics, how the text appeared (characters) and how the lines
    of the final code appeared (lines), each as one compact bar with its legend, and what became of the agent's
    changes. The provenance table is gone; what each way of appearing means is behind the "i", and the notice
    from 50 % not typed stays.
  - Gone: the conversation indicators, the profile's collapsed detail, the patterns of use, the turn list
    (each turn is a row of the process) and the app exits table (each exit is in the process).
  - **Build-up of the code** keeps the chart, the one-line total away and the pastes table; the chart legend is
    behind the "i" and the chart no longer shades the absences.
  - The review of an attempt is wider: `main-layout` caps `app-practical-review-page` (and the standalone
    `app-evidence-panel-page`) at `max(1600px, 92%)` instead of the 1600px reading width, from the first
    tab on. The tabs of the panel name themselves, so
    their titles are for screen readers only and their description is one quiet line.
  - **Chart workaround.** `@2026-p4-fe/ui` 0.21.0 declares only its CSS as `sideEffects`, so the bundler drops
    the `use([...])` of its time-chart engine and ECharts has no renderer (`Renderer 'undefined' is not
imported`). `evidence-chart-engine.ts` registers the series, components and SVG renderer the chart uses
    on the same `echarts/core`; drop it once the kit keeps its engine's side effects.
- **Data limits.** The timeline preview carries no tokens and no question text, and there are no tokens per
  profile: per-turn tokens appear in the turn detail (`ai-turns/{turnId}`), totals in the band and in the AI
  usage card. The AI usage read follows `EVIDENCE_TELEMETRY_CONFIG.enabled`, like the other analytical reads.

## Task-based review tabs (2026-10-25)

Both roles start on Summary by default. The practical review accepts `?tab=` for an
available panel; unknown or unavailable tabs fall back to Summary. Each tab explains
its purpose before presenting data.
`GenericTabs` controls associated `tabpanel` sections; inactive panels are hidden,
not destroyed, so changing tabs preserves filters, selections and form drafts.
Selecting another attempt resets tab state and on-demand reads.

| Role      | Tab               | Content                                                                                                                        |
| --------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Professor | Summary           | Attempt context, sessions, signal count, right-aligned review shortcuts and directly visible activity charts                   |
| Professor | Challenge info    | Current instructions with a brief version caveat, submission metadata, technical score cards and access to the delivery review |
| Professor | Review marks      | Automatic signals, complete capture timeline and table, lazy event content, citations and teacher-authored marks               |
| Student   | Summary           | Selected attempt result, remaining attempts and visible-mark notice; no duplicate counted grade or in-page attempt navigator   |
| Student   | Submission review | Technical feedback, grading dimensions/rubric, separately identified AI assessment and learner-safe teacher rationale          |
| Student   | Your submission   | Frozen submitted code, delivery metadata and available test/execution resources                                                |

Primary activity, review, submission and mark-form content is visible without an outer
disclosure. Tabs provide the task boundary while preserving state. Other attempts are
selected from the attempts page, not from inside the student's review.

The professor summary is an overview dashboard: the chart occupies the main column;
classified captures, sessions, signal-linked events, unexplained gaps, warnings and
review shortcuts occupy a compact side column. The event legend retains named groups
and exact type links in compact, full-height color-coded group disclosures, without
an inner scrollbar. Primary sections are not collapsible. Presets sit above the chart; choosing a
custom period reveals the native date/time fields directly. The default overview fits
the reference desktop viewport without clipping; narrow screens and zoom may scroll.

The evidence panel's context, submission metadata and correction reads are route-scoped
and start on the first visit to Challenge info. That tab does not read or render submitted
code files. Its endpoints independently authorize the professor's course membership.
The attempt context currently returns the **current statement**; it is not presented as
historical attempt instructions. Correction details in Challenge info retain dimension
score cards but omit rubric metadata, dimension weights, findings and execution telemetry.

When saved files are available, standalone Challenge info links to
`/challenges/practical/attempts/:attemptId/review?tab=technical`, preserving any cohort,
student and challenge query parameters. `PracticalReviewPage` owns the Delivery tab
(`Entrega` in Spanish), which reads the saved submission diff and loads full file content
only when requested. It provides line comments, suggestions and grade adjustment controls.
When the evidence panel is embedded in that review, Challenge info points to the existing
Delivery tab instead of opening another review. Submitted files retain their saved
semantics; no editable workspace is read.

The grade breakdown opens the teacher review with View submission and keeps View telemetry
as a separate action. The review returns to the same student's breakdown when its cohort,
student and challenge context is available; otherwise it returns to challenge tracking or
the challenge catalog. Teachers can inspect a saved delivery before its grade is complete
or visible. Student technical reads remain subject to result visibility.

A student's lone passing-test finding is a compact explained result, not a nested
dimension/severity hierarchy. Other findings retain their grouping. Signal groups
without individual event links do not create empty disclosures; interval signals
remain counted and available in the chronology. The distribution count sits inside
the doughnut hole rather than overlapping its bottom edge.

Exact event links open Review marks before moving focus to the capture heading after
render. They retain the full authorized timeline lookup, including events outside the
selected chart period. The timeline and table are not reduced to flagged events.
Student technical reads remain gated by result visibility. File content and AI
assessment are requested on their respective tabs and retained across tab changes; professor evidence,
author identities and citations are never added to the learner projection.

## Current local filter integration (2026-10-15)

Group selections add their recorded types to one union; explicit type selections narrow
that union. They do not require an event to belong to multiple groups. The route hydrates
the attempt's metadata once, in pages of at most 500, after its summary is authorized.
Group/type and UTC range changes filter that cache without restarting the HTTP cursor.
The list reveals cached results in 100-row slices; filtering applies before slicing.
Type options come from the range-wide projection, not the currently loaded event page.

The cache is route-scoped, not persisted or shared across users. It deduplicates event IDs,
retains loaded rows if a later page fails, and retries only the failed cursor on explicit
request. Repeated cursors stop hydration with a retryable error rather than claiming
complete history. Changing attempts or destroying the page cancels its resource; explicit
page recovery discards metadata and obtains the summary again. Metadata has no payloads.

The preserved local fixture contains **113 envelopes: 13 original and 100 synthetic**.
The synthetic additions are visual fixtures, not verified signed receipts or proof of
integrity. The browser inspection after cache integration observed:

| Selection                                 | Returned events |
| ----------------------------------------- | --------------: |
| Complete history, restored from the cache |             113 |
| Connection group                          |              12 |
| Connection and workspace groups           |             100 |
| Explicit heartbeat and file-change types  |              52 |
| AI request and response types             |               4 |
| Heartbeat selected from the pie legend    |              11 |

Initial loading made one timeline metadata request (`limit=500`), plus the summary and
authorized telemetry reads. Those reads did not repeat during group/type and pie selection
changes, including clearing filters. Payload requests were zero until opening one detail,
then exactly one. Desktop (1915px) and mobile (390px) had no page errors or outer overflow.
This inspection did not write evidence or rerun quality gates.

Earlier live backend filter checks and 94 passing affected backend tests predate the current
fixture and cache integration. They are historical, not a current full-verification result.
New/updated frontend hydration, pagination and detail specs have **not been executed**;
tests, lint, builds and full verification remain paused by request.

The non-sticky doughnut is vertically centered beside the expandable group legend. Visual
inspection covered desktop light/dark and the single-column mobile layout without overflow.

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
come from i18n; an unknown code receives a human, translated fallback. Stored signed
payloads remain original data, not translated labels.

### File changes

- `FILE_CHANGED` — `path`, `op` (`CREATE`|`MODIFY`|`DELETE`|`RENAME`), `linesAdded`,
  `linesRemoved`, `diff?` (unified, bounded; producers always send it, the shared fixture
  omits it). Renders the path, the localized op, the `+added/-removed` counts, and the diff
  in a code block when present.
- `FILE_SNAPSHOT` — `path`, `contentHash`, `content?` (bounded). Renders the path and
  the bounded content in a code block when present.

### Terminal

- `PTY_COMMAND` — `command`, `cwd`, `startedAt`. Renders `cwd` and `startedAt`, and the command
  together with its output in one code block (`$ <command>` + the chunks). The output is the
  `PTY_OUTPUT` items of the loaded timeline after the command and before the next `PTY_COMMAND` (at
  most 20), whose lazily-read payload has `commandEventId` equal to the command `eventId`; the others
  are discarded. With none, only the command shows, plus "The output is not on this page of the
  record". The "truncated" note appears when any of its chunks is truncated.
- `PTY_OUTPUT` — `commandEventId`, `chunk`, `truncated`. Renders the chunk in a code block and an
  explicit "truncated" note when `truncated` is true, and a "View the command" link when the command
  is in the loaded timeline.

### AI tutor

- `AI_REQUEST` — `clientRequestId`, `interactionKey`, `aiPolicy`, `message`, `contextDigest?`.
  Renders the message text and policy when present, without identifiers or digests.
- `AI_RESPONSE` — `interactionKey`, `state` (`completed`|`blocked`|`unavailable`), `message`,
  `conversationId`, `latencyMs`, `llmInteractionId?`, `model?`, `tokens?`, `guardAction?`.
  Renders the message text, the localized state, latency/model and token/guard information when
  present.
- `AI_REJECTED` — `reasonCode` (`LIMIT`|`SESSION_NOT_ACTIVE`|`POLICY_UNKNOWN`|`UPSTREAM_ERROR`):
  readable reason (see the table below).

### Executions

- `RUN_STARTED` — `runId`, `kind` (`BUILD`|`RUN`|`TEST`), `toolchainAlias`, `imageDigest`,
  `command`. Renders the localized kind and command, without run identifiers or image hashes.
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

### Everything else (every other catalog type)

Every type of `EVIDENCE_EVENT_CATALOG` has its own view; `toEventDetail` returns `kind: 'fields'`
only for a type the front does not know yet (the unavailable message). A spec (`every catalog
type has a dedicated view`) walks the whole catalog and fails when a new type has none. The
views below list **only the facts the payload carries**: a missing field has no row, never an
empty one. Hashes, digests and key ids go to a collapsed "technical details" section
(`generic-disclosure` + `generic-data-list`), never to the rows. Labels live under
`evidencePanel.detail.families.facts.*` in the three dictionaries.

Field names are the ones the writers produce, not candidates: the table of type → keys → emitter
(`file:line`) is in the "Seguimiento" appendix of `report-front.md`. A field a writer does not write
has no row.

| `kind`              | Event types                                                                                                                       | What it shows                                                                                                                                                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ai-tool-call`      | `AI_TOOL_CALL`                                                                                                                    | tool, kind (`READ`/`LIST`/`EDIT`/`COMMAND`/`OTHER`), file or command, lines ±, allowed; turn link                                                                                                                                                                                                     |
| `ai-turn-finished`  | `AI_TURN_FINISHED`                                                                                                                | steps, tools, duration, tokens (only when > 0), reason; turn link                                                                                                                                                                                                                                     |
| `agent-edit`        | `AGENT_EDIT_PROPOSED`, `AGENT_EDIT_RESOLVED`, `AGENT_EDIT_APPLIED`, `AGENT_EDIT_REVERTED`                                         | file, lines ±, lines kept, resolution, hunks; reverted: lines removed and `via` (`undo`/`manual`); turn link; patch digest and line fingerprint collapsed                                                                                                                                             |
| `ai-settings`       | `IDE_AI_SETTINGS_CHANGED`                                                                                                         | setting, scope, "changed" (the value hashes stay collapsed)                                                                                                                                                                                                                                           |
| `tutor-interaction` | `TUTOR_INTERACTION`                                                                                                               | modality, outcome, `risk_level` (the tutor read, not a signed event)                                                                                                                                                                                                                                  |
| `ai-rejected`       | `AI_REJECTED`                                                                                                                     | readable reason (`UPSTREAM_ERROR` → "the AI service did not answer")                                                                                                                                                                                                                                  |
| `session`           | `SESSION_STARTED`, `SESSION_ENDED`, `SESSION_REVOKED`, `SESSION_SUPERSEDED`, `SESSION_STATE_CHANGED`, `CLIENT_LOGOUT`, `APP_QUIT` | OS, app version, short device id, `reason` (as words), `actorId`, `from`/`to` (online/offline), `deviceChanged`; `APP_QUIT`: `quitAt`, `during`                                                                                                                                                       |
| `heartbeat`         | `HEARTBEAT`                                                                                                                       | interval and queued events, with the note "sign of life, not student activity" (technical event)                                                                                                                                                                                                      |
| `attempt-frozen`    | `ATTEMPT_FROZEN`                                                                                                                  | `mode` (`MANUAL`/`AUTO_DEADLINE`), `submittedSha` (short), `frozenAt` (manual only)                                                                                                                                                                                                                   |
| `git-fetch`         | `GIT_FETCH`                                                                                                                       | nothing: the payload is empty; a note says only the fetch is recorded                                                                                                                                                                                                                                 |
| `push-accepted`     | `PUSH_ACCEPTED` (reuses the push view)                                                                                            | as `GIT_PUSH_ACCEPTED`                                                                                                                                                                                                                                                                                |
| `run-started`       | `RUN_OBSERVED` (reuses the run view)                                                                                              | as `RUN_STARTED`                                                                                                                                                                                                                                                                                      |
| `consent`           | `SESSION_CONSENT_RECORDED`                                                                                                        | consent version, acceptance time; text hash collapsed                                                                                                                                                                                                                                                 |
| `capture-health`    | `CAPTURE_INTERRUPTED`, `CAPTURE_RESUMED`, `BUFFER_RESUMED`, `REDACTION_APPLIED`                                                   | `component`, `reason`; `BUFFER_RESUMED`: `bufferedCount`, `outageStart`/`outageEnd`, `cause`; `REDACTION_APPLIED`: `count`, `patternIds`                                                                                                                                                              |
| `integrity-verdict` | `ANCHOR_PUBLISHED`, `CHAIN_VERDICT`, `GAP_VERDICT`, `BATCH_REJECTED`, `INGESTION_REJECTED`, `PAYLOAD_ERASED`                      | `GAP_VERDICT`: `kind`, `from`–`to`, `status`; `BATCH_REJECTED`: `reasonCode`, `firstSeq`–`lastSeq`; `PAYLOAD_ERASED`: `reason`, `actorId`, `erasedAt`, count; `ANCHOR_PUBLISHED`, `CHAIN_VERDICT`, `INGESTION_REJECTED` have no emitter yet: `day`, verdict/reason and numeric counts under their key |
| `focus`             | `APP_FOCUS_LOST`, `APP_FOCUS_GAINED`                                                                                              | when the app lost the focus, when it came back, time away                                                                                                                                                                                                                                             |
| `environment`       | `ENV_REPORTED`                                                                                                                    | OS, Docker, app version; stack hash and image digests collapsed                                                                                                                                                                                                                                       |
| `editor-insertion`  | `EDITOR_INSERTION`                                                                                                                | file, lines, characters                                                                                                                                                                                                                                                                               |

Agent events that carry a `turnId` (`AI_REQUEST`, `AI_RESPONSE`, `AI_TOOL_CALL`,
`AI_TURN_FINISHED`, `AGENT_EDIT_*`, and a `PTY_COMMAND` run by the agent) show a **"View the turn
conversation"** button that opens the turn (`GET .../evidence/ai-turns/{turnId}`) under the
detail. The turn reads as a `generic-chat` in order: the student's question (with a "Context:
file, line" chip), what the agent said in each step with its tools underneath ("Read", "Listed",
"Edited +12 −3 · Accepted", "Ran `cmd`" with a link to the output), the final answer and a footer
with steps, duration, tokens and model. A turn recorded before the new wire (no `question`,
`answer` or step `text`) still renders its tool rows. The AI usage turn list names each turn by
`question_preview` when the read carries it.

`PTY_COMMAND` also shows who ran it (`launchedBy`: Student or Agent badge). `BROWSER_CONSOLE_LOG`
shows the preview console as terminal text (`consoleText`, one line per message:
`[error] main.js:42  message (×3)`) in the same `generic-code-block` as the IDE terminal, with the
table behind "View as a table". `DEVTOOLS_CONSOLE_COMMAND` (consent version 7) shows what the student
typed in the DevTools console of the preview as terminal lines (`devtoolsCommandText`: `> expression`,
then `< result`, `✖ error`, or "No result recorded"), with a note when the expression was cut
(`truncated`) or when the per-minute limit skipped some before it (`droppedBefore`); the timeline
row takes the expression from the `subject` the backend sends. Erasure audit shows the reason and localized time, not the
actor's identifier. These presentation rules do not change stored evidence.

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
(`CREDENTIAL_EXPOSURE`|`PERSONAL_DATA_EXPOSURE`|`SENSITIVE_DATA_EXPOSURE`) and localized `erasedAt`,
without `actorId`. The removed content is never requested again and never rendered; if the audit read
fails, the notice stands alone — no invented audit data.

## Accessibility and i18n

- The event detail is a resizable, nonmodal panel below the app header, beside the list on
  desktop and stacked on narrow screens. It does not trap focus or block the page.
  Escape closes it and returns focus to its trigger; pointer and keyboard resizing are
  available. Row/summary activation opens readable payloads just like the detail action.
  The heading names the event and time. The panel adds source, server/client timestamps,
  the event explanation and confidence limitations to the existing lazy structured payload.
- Event content is text, never an image of text; the truncated/erased facts are stated in
  words, not only colour.
- Every string lives in `es.json` and `en.json` under `evidencePanel.*`; labels never fall
  back to raw wire codes or missing translation keys.

## Teacher presentation catalog (version 1)

`evidence-catalog.ts` maps **39 current and supported historical types** (the original
35 plus final T1's `RUN_OBSERVED`, `PUSH_ACCEPTED`, `TUTOR_INTERACTION` and
`INGESTION_REJECTED`)
to English camelCase translation keys and exactly five groups: Connection, Workspace
activity, Executions and submission, AI assistance, Evidence quality. The Spanish default
is inherited from `core/i18n`, not a new translation engine. Both dictionaries contain
names and bounded explanations for every catalog member. Focus loss does not identify
another application; silence, paste and technical flags are never misconduct verdicts.
Group assignment matches final T1's `TelemetrySeriesProjection.group`: notably environment
reports are Workspace, buffer resumption is Quality, and unmatched historical codes use
Quality, not a sixth group. Unknown future types retain human fallback names/help.

Timeline filters, row/marker accessible names and detail headings use this catalog.
Structured envelope fields (source, capture component/state/reason, chain, anchor,
session, gap status and severity) use closed mappings with safe fallbacks. The old free-form
English `summary` and `confidenceExplanation` strings are not parsed, translated by text
replacement, or used as teacher labels. The timeline title identifies the translated
event name, with its group and timestamp as metadata; event-specific content stays in the existing authorized, lazy detail. No eager
payload requests were added. Unknown payloads do not render arbitrary raw fields.

Every event row has contextual information help using the installed `GenericPopover`.
Its information icon is outside the row-selection button. Click/touch and keyboard
activation open the event explanation and confidence limitation; Escape closes it and
returns focus. The panel is centered on its trigger with a 24px viewport margin and a
10px gap. It does not rely on hover or `title`, or render arbitrary payloads as help.
The standalone catalog disclosures are no longer mounted on the page.

## Compact review layout (2026-10-15 design feedback)

- The header retains session/integrity context without confidence-count or capture-health
  cards. Aggregate charts render natively with the installed UI kit and authorized telemetry API.
- The additive five-group selector filters the hydrated metadata cache; selecting types
  narrows the union of selected groups. Type controls appear after choosing a group and
  list recorded types only. Loading/retry remains visible until hydration finishes, even
  when no loaded row matches. Changing filters does not restart hydration. There is no
  confidence selector: confidence remains available with each fact. Flag navigation clears
  group/type selections and reveals its target in the cache without eager payload reads.
- The chronology uses semantic group icons, session bands and
  a padded time domain. Nearby events share a neutral cluster marker, not a misleading
  common confidence; all events remain individually selectable in the list. One instant
  has one centered timestamp; sparse session bands retain readable width.
  Its legend uses the same group-to-icon mapping as the markers, explains `×N` clusters,
  and retains gap swatches. Background dragging pans; buttons, keyboard and Ctrl-wheel
  offer anchored zoom from 0.5–32×, with reset to 1×. Zoom never changes query bounds.
- The list has more reading space, up to 55vh/34rem, and contracts to its actual rows for
  short results. Narrow rows move actions below the content. The final "no more events"
  footer is removed; loading, retry and load-more controls remain when applicable.
- Event help and detail actions share one centered action group at every breakpoint.
  The selected row overrides only the outline badge's inherited muted-text token to
  preserve contrast on the tinted background; the UI Kit itself is unchanged.
- The native chart section presents persisted review-signal counts by type and distinct linked
  event counts, a local-time period summary and a collapsed period editor before the chart.
  Signal counts cover the entire attempt, explicitly not the chart range. Events shared by
  multiple signals count once in the total; signals without event references remain visible.
  No ordinary activity becomes suspicious by inference, and signals never prove misconduct.
  The period editor uses `GenericInput type="time"` (the native clock picker) for each
  local time and sends UTC instants. Its 12/24-hour presentation follows the browser locale.
  A `GenericCallout` highlights signal volume: informational for 0–1, warning for 2–5,
  danger for 6 or more. This prioritizes review; it is not a misconduct severity.
  The redundant sessions/sources/interpretation disclosure is not mounted. The charts'
  accessible text alternative retains their measurement context.

### Authorized student identity

The authorized evidence summary returns `student_id` and `course_cohort_id` from the
persisted attempt. The page resolves the exact `userId` through the authorized Courses
participants endpoint, reading subsequent pages until it finds the owner or exhausts the
roster. Navigation query parameters and the viewing professor never supply that identity.
Missing names, denied roster access and failed reads retain the unavailable placeholder;
attempt navigation cancels the old lookup. No UUID or email is used as a display-name fallback.
The session write model **does store `os` and `appVersion`**; its evidence read projection
does not select/expose them. Fixing that projection is distinct from inventing a device
name from an installation UUID or downloading signed environment payloads eagerly.

Review-mark citation selection uses a searchable `GenericDrawer` with a bounded-height
checkbox list over loaded, filtered event metadata. Choices show event names, captured
subjects when available and local timestamps, never source provenance as their label.
Opening it defaults to the inspected event type. Search, type filters and closing the drawer
preserve citations; a selected-only filter also exposes citations hidden by timeline filters.
The form displays only the selection count, not an expanding list. Additional remote pages
and failed hydration are loaded/retried explicitly. Tutor-store interactions are not signed
event citations. Citation and confirmation actions align to the right. Timeline summaries
and labels both use `--font-ui`; captured payload content retains its reading/code typography.

The review-marks heading has contextual help beside, not inside, its `<h2>`. Its Spanish
and English definition was explicitly approved by the requesting user on 2026-10-20;
test-only provenance stays in `help-sources.ts` and does not enter the runtime bundle.
The Motive, Severity and Rationale labels have separate `GenericPopover` information
buttons with approved bilingual explanations and no step navigation. Native labels remain
associated with the UI-kit controls through their exposed control IDs; info buttons are
siblings of labels, not nested interactive content.

Signal groups show their exact linked events by default, using readable event names,
local receipt timestamps and captured subjects when available. Each group can be folded;
its event list has bounded height. Chain-link mismatches are explicitly described as
sequence-integrity problems, never as conclusions about the event content or student.
Links and mark citations resolve against the entire authorized metadata snapshot, not
the filtered timeline. Unavailable metadata is labelled without exposing raw IDs.
“View in timeline” selects the exact event even outside the current chart range and
moves focus to the timeline heading without fetching its payload.

Saved marks use a motive heading, separate labelled severity/status badges, student
visibility text, a readable multiline rationale and collapsible citations. Transition
actions remain right-aligned, and no saved rationale or form draft is rewritten by
these presentation changes.

The teacher page no longer mounts Grafana, opens dashboard links or accepts
`grafana_preview` configuration. The synthetic Grafana demo remains separate local
operator tooling, not a teacher data source. Earlier iframe/browser verification is
historical and does not validate the native replacement.

The event rows no longer repeat a clock warning for every associated event. The
summary retains its single flag and the lazy event detail remains available. Temporal
episode boundaries, unique-batch counts and signed skew values must come from T1's
bounded backend projection, **not grouping the currently loaded timeline page**.

## Native charts: rendering and authorization

`EvidenceTelemetryComponent` uses the ordinary evidence API, not a Grafana session.
`EVIDENCE_TELEMETRY_CONFIG` enables it by default; a deployment can explicitly disable
the section without extra reads. ECharts is a new dependency, and the UI Kit is consumed
as a locally compiled package. No proxy, global auth, cookie or CSP policy is changed.

The section obtains a fresh authorized summary before requesting telemetry. Attempt,
actor, auth-claim, applied-range, language and refresh changes synchronously invalidate
the displayed projection. Context-owned HTTP resources are destroyed on replacement
and component destruction. Errors and denials remove previous charts. Active attempts
reauthorize every 15 seconds; closed attempts retain manual refresh for late events.
Backend policy still authorizes every telemetry read.

`EvidenceTelemetryChartsComponent` composes related panels using the institutional
`GenericTimeChart` (Apache ECharts, SVG renderer), not a feature-local generic renderer.
Distribution switches between a plain doughnut and a static descending horizontal bar
ranking. Individual event types keep their true proportions; none are merged into an
"Other" bucket or inflated with a minimum angle. Labels stay hidden on the doughnut;
tooltips give name, count and percentage. Its desktop diameter is about 380px and mobile
about 265px. Five expandable groups use a colored leading border and expose equivalent
keyboard selection actions. Counts represent recorded envelopes, not work duration,
productivity, unique actions or misconduct. State/source detail remains supporting context.

Client/server sources and execution starts/results/observations remain separate. Tutor
ledger interactions are preferred over signed request/reply counts when available;
the two sources are never added together. The UI Kit resolves existing CSS tokens on
theme changes, disposes charts/observers on destruction and emits original selection
metadata. Animation is disabled. Every panel has equivalent keyboard selection controls
and an accessible exact-values table; these emit the same query as pointer selection.

Only omitted count buckets in a returned series mean zero. Missing diagnostics remain
missing; clock diagnostics stay in supporting detail, not activity counters. All labels
use `I18nPort` and the shared event catalog; no history is reconstructed from timeline pages.

### Exact chart-to-table drilldown

- Distribution selections filter type and half-open UTC bounds over all cached metadata,
  not just the rendered slice. Source-event selections also use cached event/session IDs;
  carry-in source events remain visible even before the page-wide range.
- A source selection requiring `stream`, `origin` or `outcome` sends the exact predicates
  and inclusive `from_ts` / exclusive `to_ts` to the timeline API. SQL applies them
  **before** keyset pagination, across all stored evidence, never only the loaded page.
  The frontend requests `include_registrations=true`, keeping run-observer registration
  envelopes in the general table without counting them as additional executions. The
  backend's legacy default remains unchanged for other callers.
- A state with a source event selects `event_id` and `session_id`, including carry-in
  records before the visible chart range. Unknown states without provenance select the
  displayed session/interval; they do not fabricate a source event.
- Selections reset the cursor/local group state, close stale details, expose visible
  filters and move focus/scroll to the table heading. Clearing the selection restores
  the cached history without another timeline read. Changing the attempt discards the
  selection and cache. Filter status uses readable chosen names, not a UTC inequality.
- Tutor-store selections use `GET .../evidence/tutor-interactions` with
  `metadata_only=true`, UTC bounds and optional `outcome`. They are not signed timeline
  events and receive no invented confidence label. Opening their row explicitly reads
  `GET .../evidence/tutor-interactions/{interactionId}` through the same teacher policy.
  Literal questions/responses are never fetched by chart loading or metadata paging.

### Local package and verification boundary

The UI Kit source lives in the separate local `ui-echarts` checkout. The consumer uses
its compiled npm tarball, not edits inside `node_modules` or raw decorated TypeScript.
The user explicitly authorized `ng build tpi-ui` as a packaging-only exception to the
UI Kit's no-standalone-build rule; **no frontend application build** is authorized or run.
Lint/tests remain required. The local package path must be replaced by a published kit
version before any frontend PR; no publication is authorized in this task.

## Telemetry API hand-off

The new read is `GET .../evidence/telemetry?from_ts=...&to_ts=...&bucket_seconds=...`.
Query parameter names stay explicitly snake_case, independently of the case-conversion
interceptor. T1 owns the authoritative requested/applied range, numeric series, spans,
gap contexts and clock-skew episode DTOs and `docs/app_doc/attempt-telemetry.md`.
Do not infer temporal episodes, gap causes, human work duration or capture coverage
from the timeline page. Summary and telemetry can be reads from different instants.

The section reads one bounded projection after fresh summary authorization and waits
for projection/group version `1` before rendering. Resolution is selected from 60, 120,
300 or 600 seconds to stay within the API's 500-bucket limit, including partial edges.
No cross-user cache, Grafana datasource fan-out or overlapping telemetry read is retained.

Local-time range controls apply explicitly, validate format/order/calendar dates and the 24-hour
limit locally, then obtain fresh summary authorization. Invalid draft edits do not issue
requests or replace the last applied range. Calendar values round-trip in the user's local
time zone; HTTP bounds remain unambiguous UTC instants. Nonexistent local times are rejected.
The initial range covers at most two hours,
anchored at the latest session closure for history, or now for active sessions. It is a
session-derived starting view, **not** an authoritative attempt/flush-grace boundary;
the applied range comes from T1. Use the controls to include a later evidence interval
when needed. Missing or malformed session dates fail closed without crashing the page.

The text alternative displays freshness (not a final watermark), requested/applied ranges,
actual bucket seconds, clock episodes with signed/absolute units and unique-batch counts,
gap precision/recovery and surrounding references, and UNKNOWN capture/liveness context.
It never reconstructs episodes or temporal bounds locally. Boundary batch identifiers
are labeled as batches, not passed to event payload URLs. Only `EVENTS` UUID references
emit timeline selection; filters clear for that search and payload remains a separate
explicit authorized action. A timeline reference grants no extra access.

Final T1 additive fields are retained after snake_case conversion: references display
`storedConfidence` explicitly as **original persisted confidence, not projected
corroboration**. Only persisted `ATTESTED`/`CLIENT_REPORTED` are named; other or absent
labels remain undetermined. `reportedPendingCount` displays only finite integers in
`[0,999999999]`, including zero, with a client-report disclaimer; it never becomes a
recovered-event total. Clock episodes expose nullable `firstEvent`/`lastEvent` references
to the first CLIENT event of each boundary batch. They reuse the same EVENTS/UUID action
guard as gap references; missing boundaries render no action and no fabricated URL.
Batch identifiers remain separately labeled and are never passed as event IDs.

The metadata cache is not an atomic database snapshot: new SERVER records or late-fill may
arrive while its pages hydrate. Explicit page recovery/new route loading fetches a fresh
cache; local filter changes do not. Telemetry refresh is separate and does not claim to
refresh timeline metadata. A page represents data at its read, not a guarantee that no
further evidence can arrive. Sequence gaps
without time anchors are not assigned invented exact timestamps. Empty `anchors=[]`
does not imply externally anchored integrity.

## Verification and release gates

The detailed T1 results below are **historical, before the rebase and compact-layout
feedback**. They are not proof that the current worktree passes full verification.
The UI kit currently comes from an unpublished local ECharts tarball, not a portable
registry version. New focused results must identify the actual source/package revision,
not the historical SHA in the archived reproduction command below. Current BE/FE
verification and UI-kit publication remain separate delivery gates.

### Historical single-series native-chart checks (superseded implementation)

The native replacement passes **261 tests in 24 evidence spec files**. These cover
authorization/context cancellation, errors and empty data, sparse counts, signed and
missing diagnostics, UTC-grid alignment, partial buckets, pagination and state intervals.
The browser exercise uses explicitly synthetic intercepted responses, **not a live
backend**: light/dark at 320, 390, 768 and 1280px have no outer-page overflow, page errors
or axe WCAG A/AA violations in the native section. It verifies pagination focus, diagnostic
tables, empty/error/denied states and absence of Grafana or eager payload requests.
Screenshots and the report remain in local operator storage, outside this repository.
Live telemetry integration and native 200% browser zoom remain unverified by this exercise.

A subsequent local integration exercise uses the packaged Practical backend and preserved
PostgreSQL seed without browser response interception. Login, summary, timeline and telemetry
return successfully: 13 series, 111 one-minute buckets, two state spans and three markers.
Range application, manual refresh, pagination focus, exact values and explicit payload detail
also pass. Anonymous telemetry access is rejected at the fixture gateway (401); this is not
proof of production identity/course integration because Users, Gateway and course membership
remain mocked. Eight light/dark responsive views have no native-section axe violations or
outer-page overflow. Before/after fingerprints of all 13 events and the one session match.
Notifications is intentionally absent from this reduced stack: its 503 responses can produce
a global unavailable-service toast without a failure in the evidence reads. Grafana remains
stopped; no migration, reseed or database mutation was performed. Native 200% browser zoom
remains unverified.

`check:fast`, TypeScript and `git diff --check` pass. Full `npm run verify` reaches the
repository-wide token gate and stops on literal font sizes already present at HEAD
in `challenge-create-page.component.css`, `challenge-detail-page.component.css` (page removed on 2026-11-22) and
`ui/field-help/field-help.component.css` outside the evidence slice. Those files have
no working-tree changes. This is not a successful full-repository verification; its
remaining stages, including the complete repository test suite, have not run.

### Historical compact-layout focused checks

Before the native replacement, against `67cbad4a`, the focused run passed **250 tests in 23 files**.
Feature line coverage is **96.77% (1,651 / 1,706)**. The coordinator gate passes every
one of the **16** changed/new production TS files at both 90% thresholds: changed lines
**651 / 663 (98.19%)**, minimum whole-file **93.92%**, minimum changed-file **93.75%**.
TypeScript (`tsconfig.spec.json`), `check:fast` and `git diff --check` also pass.

The disposable browser exercise uses the real local Practical backend with synthetic
events and mocked identity/membership dependencies, without API interception. It verifies
group filtering, contextual-help margins, click/Escape/focus return, row-summary activation
of the wide drawer, one/two-event chronology and absence of the finished pager. Eight
light/dark views at **320, 390, 768 and 1255px** have no page overflow, row/action overlap,
page errors or axe WCAG-tagged violations. The desktop main is approximately **1109px**
high after restoring list reading space, versus the original annotated 2644px.

The current design's native 200% zoom and screen-reader passes are **not established**
by these checks. Earlier native-zoom results below are historical, not new acceptance.
The synthetic Grafana demo and these fixture results do not establish production
identity, Courses-roster integration, Grafana authorization or full release readiness.

### Contrast remediation inside the evidence slice

Owned summary/timeline text now uses the installed readable `--text-secondary` token;
`--tpi-text-secondary` aliases `--text-muted`, which fails on some light surfaces.
The same readable token is used by the modified flags, help, detail and telemetry copy.
No root token, global theme, library internals, dependency or `::ng-deep` was changed.

The UI-kit owner is `2026-P4-FE/2026-PIV-TPI-UI-KIT` (installed `0.7.1`). Its default
sober/light contrast remains below AA, but legal public composition avoids these
defects in this feature without losing meaning:

| Library selector                        | Original colors / ratio                                                | Public API workaround applied                                                                                                                                                                  |
| --------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `generic-callout .tpi-alert-body`       | `#64748b` on effective info background `rgb(231,241,240)`: **4.133:1** | Project `GenericText [muted]="false"` into the callout. Existing tone, icon, title, live region and text remain; changing tone alone does not change the muted body token.                     |
| `generic-disclosure summary .tpi-count` | `#64748b` on `#e8ecf1`: **4.011:1**                                    | Keep the count in the localized public `title`; omit optional `count`. The count stays visible while closed, with native disclosure behavior unchanged. No readable count-pill variant exists. |

These ratios are calculated from installed CSS/computed light-theme colors, not
remaining violations in the composed evidence view. No issue was published. The
library defaults still warrant an owner-side correction, but are not an unavoidable
feature contrast blocker after these workarounds.

Final T1/contrast/per-file follow-up:

| Check                                | Result                                                                                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Focused evidence suite               | 23 files, 241 tests passed.                                                                                                                                        |
| Evidence-feature line coverage       | **96.96% (1,628 / 1,679 executable lines)**.                                                                                                                       |
| New/changed executable-line coverage | **99.57% (458 / 460)** across every changed/new production TS file.                                                                                                |
| Coordinator per-file gate            | All **15** files pass both 90% thresholds; minimum executable whole-file coverage **94.23%**, minimum changed-line coverage **95.83%**.                            |
| Final full `npm run verify`          | **Exit 0**, completed 2026-10-15 03:38:36 UTC: 689 files; **8,762 passed**, one expected failure, three TODOs (8,766 total). 46 existing lint warnings, no errors. |

The final focused coverage command used the ignored local runner configuration
`.angular/evidence-vitest.config.mjs` (two workers, no file parallelism) with
`--include="**/evidence/**/*.spec.ts" --coverage`
and `--coverage-include="src/app/features/challenges/practical-challenges/evidence/**/*.ts"`,
with `--coverage-reporters=lcov --coverage-reporters=json-summary --coverage-reporters=text-summary`.
Reports and the changed-line calculation are local artifacts in `.angular/`; no root
package, lockfile or test configuration changes were needed. The final source/spec tree
is frozen before the focused/per-file/static checks and the subsequent full verification;
the final run supersedes the earlier verification that preceded the last regressions.
The first follow-up verification stopped at two owned spec lint errors (untyped mock
argument access and arbitrary-value interpolation). Both were fixed with proper types,
without suppressions or rule changes, before rerunning the complete sequence: focused
coverage → coordinator gate → app/spec TypeScript → catalog parity → full `npm run verify`.
Every step exited 0. All 32 changed source/spec/dictionary files matched the frozen
pre-verification SHA-256 snapshot afterward; only this documentation result was updated.

The following rows are relative to
`src/app/features/challenges/practical-challenges/evidence/`. Type-only files are included
in the gate, not excluded: their LCOV records have zero executable lines (the coordinator
script defines an empty denominator as 100%; no runtime coverage is claimed for types).

| Production file                                                         |    Whole-file lines |       Changed lines |
| ----------------------------------------------------------------------- | ------------------: | ------------------: |
| `data-access/evidence-default-range.ts`                                 |                100% |                100% |
| `data-access/evidence-grafana-url.ts`                                   |                100% |                100% |
| `data-access/evidence-telemetry-query.ts`                               |                100% |                100% |
| `data-access/evidence-telemetry.models.ts`                              | No executable lines | No executable lines |
| `evidence-catalog.ts`                                                   |                100% |                100% |
| `evidence-panel.models.ts`                                              | No executable lines | No executable lines |
| `pages/evidence-panel-page/evidence-grafana.component.ts`               |              99.37% |              99.37% |
| `pages/evidence-panel-page/evidence-panel-page.component.ts`            |              96.89% |              95.83% |
| `ui/evidence-catalog/evidence-catalog.component.ts`                     |                100% |                100% |
| `ui/evidence-event-detail/evidence-event-detail.component.ts`           |              96.07% |                100% |
| `ui/evidence-event-help/evidence-event-help.component.ts`               |                100% |                100% |
| `ui/evidence-flags-panel/evidence-flags-panel.component.ts`             |                100% |                100% |
| `ui/evidence-summary-header/evidence-summary-header.component.ts`       |              94.23% |                100% |
| `ui/evidence-telemetry-context/evidence-telemetry-context.component.ts` |                100% |                100% |
| `ui/evidence-timeline/evidence-timeline.component.ts`                   |              94.52% |                100% |

### Reproduce coverage and verification from a checkout

Prerequisites: authenticated project dependencies, Python, and the BE checkout containing
`scripts/quality/changed_coverage.py`. Run the following in the FE repository root.
The runner configuration and gate wrapper under `.angular/` are ignored local artifacts;
the snippets below recreate the runner and invoke the coordinator gate directly, so no
uncommitted helper script is required.

Recreate the local runner (not a protected/root configuration change):

```powershell
New-Item -ItemType Directory -Force .angular | Out-Null
"export default { test: { maxWorkers: 2, fileParallelism: false, coverage: { reportsDirectory: '.angular/evidence-coverage' } } };" | Set-Content -Encoding utf8 .angular/evidence-vitest.config.mjs
```

The optional V8 coverage provider was **not** added to application dependencies. The
verified installation is `@vitest/coverage-v8@4.1.11`, matching `vitest@4.1.11`, on
Node `v24.15.0`. It resides under `.angular/coverage-tools/node_modules/`, exposed by an
ignored `node_modules/@vitest/coverage-v8` directory junction. No protected manifest or
root lockfile changed. If the provider is absent, the same isolated setup is:

```powershell
$version = node -p "require('vitest/package.json').version"
if ($version -ne '4.1.11') { throw 'This verification record used Vitest 4.1.11; do not silently mix provider versions.' }
if (-not (Test-Path node_modules/@vitest/coverage-v8/package.json)) {
  npm install --prefix .angular/coverage-tools --no-save --package-lock=false --ignore-scripts --registry=https://registry.npmjs.org "@vitest/coverage-v8@$version"
  if ($LASTEXITCODE -ne 0) { throw 'Isolated coverage provider installation failed.' }
  New-Item -ItemType Directory -Force node_modules/@vitest | Out-Null
  $target = (Resolve-Path .angular/coverage-tools/node_modules/@vitest/coverage-v8).Path
  New-Item -ItemType Junction -Path node_modules/@vitest/coverage-v8 -Target $target | Out-Null
}
node -e "if(require('@vitest/coverage-v8/package.json').version !== require('vitest/package.json').version) process.exit(1)"
if ($LASTEXITCODE -ne 0) { throw 'Coverage provider and Vitest versions differ.' }
```

Provider provenance was verified against the public npm registry tarball
`https://registry.npmjs.org/@vitest/coverage-v8/-/coverage-v8-4.1.11.tgz`:
SHA-512 integrity matched registry metadata, and **all 11 package files matched the
tarball byte-for-byte**. The exact integrity value, resolved path, versions and timestamp
are recorded in `.angular/evidence-coverage-provenance.json`; this is the upstream V8
provider, not a custom instrumenter or edited coverage implementation.
The verified tarball integrity is
`sha512-8MVGEFnJIcdGjcbfKmeq8z0pZHH0JlVtoVZH9Q/qwUp6wyFnEJUBMrw9DCaj+ra3vShGmhavjalMIhPNxZAUcw==`.

Run focused coverage, then the direct coordinator gate. Adjust only `$gate` to the
read-only BE checkout location on another machine. The baseline intentionally remains
the recorded development SHA; the file list includes committed/staged/unstaged changes
against it plus new untracked production TS, excludes specs, and does not exempt models:

```powershell
npm exec -- ng test --no-watch --include="**/evidence/**/*.spec.ts" --coverage --coverage-include="src/app/features/challenges/practical-challenges/evidence/**/*.ts" --coverage-reporters=lcov --coverage-reporters=json-summary --coverage-reporters=text-summary --runner-config=.angular/evidence-vitest.config.mjs
if ($LASTEXITCODE -ne 0) { throw 'Focused coverage failed.' }
$gate = 'D:/Temp/opencode/be-observability/scripts/quality/changed_coverage.py'
$base = 'edb05802b075832c28f1426bd19e1f0b59776ca9'
$scope = 'src/app/features/challenges/practical-challenges/evidence'
$files = @(
  git diff --name-only $base -- $scope
  git ls-files --others --exclude-standard -- $scope
) | Where-Object { $_ -like '*.ts' -and $_ -notlike '*.spec.ts' } | Sort-Object -Unique
if (-not $files) { throw 'No changed production files selected.' }
$gateArgs = @($gate, '--repo', (Get-Location).Path, '--base', $base,
  '--format', 'lcov', '--report', '.angular/evidence-coverage/lcov.info',
  '--minimum', '90', '--output', '.angular/evidence-changed-coverage.json')
foreach ($file in $files) { $gateArgs += @('--include', $file) }
python @gateArgs
if ($LASTEXITCODE -ne 0) { throw 'Per-file or changed-line coverage gate failed.' }
npm exec -- tsc --noEmit -p tsconfig.app.json
if ($LASTEXITCODE -ne 0) { throw 'Application type check failed.' }
npm exec -- tsc --noEmit -p tsconfig.spec.json
if ($LASTEXITCODE -ne 0) { throw 'Spec type check failed.' }
npm run verify
if ($LASTEXITCODE -ne 0) { throw 'Full verification failed.' }
git diff --check
```

The coordinator gate wrapper invokes **the BE-owned script read-only** with the explicit
15 production file paths as repeated `--include` arguments, `--minimum 90`, and baseline
`edb05802b075832c28f1426bd19e1f0b59776ca9` (both HEAD and `origin/develop` for this work).
The expanded, actually executed Python command is in
`.angular/evidence-coverage-command.txt`; no production file is exempted or hidden.
Additional local read-only diagnostics used `node .angular/evidence-catalog-parity.mjs`
and `node .angular/evidence-browser-check.mjs` with an owned dev server/Chrome fixture.
Those inspection scripts and their outputs are local evidence artifacts, not required
checkout tooling or substitutes for real platform acceptance.

Primary local artifacts:

- `.angular/evidence-coverage/lcov.info` and `coverage-summary.json`: raw focused coverage.
- `.angular/evidence-changed-coverage.json`: coordinator whole-file/changed-line verdicts.
- `.angular/evidence-focused.log`, `.angular/evidence-verify-final.log`: actual test output.
- `.angular/evidence-final-checks.json`: ordered check timestamps and exit codes.
- `.angular/evidence-final-source-snapshot.json` and `evidence-final-source-unchanged.json`:
  unchanged final source/spec/dictionary hashes across verification.
- `.angular/evidence-coverage-provenance.json`: upstream provider integrity and file match.
- `.angular/evidence-catalog-parity.json`: all 18 accepted CLIENT types and 32 explicit T1
  grouping cases covered, 39 presentation members, no missing names/help or group mismatch.
- `.angular/evidence-browser/report.json` and PNGs: requests, four theme/width audits,
  native-zoom metrics/audit, keyboard focus and vision-deficiency captures.

The upstream Impeccable 4.5.2 skill, Operate/new-work/craft-floor/audit references and
repository design/accessibility/Nielsen/overlay skills were read. The local installation
has no launcher (stub only); `PRODUCT.md` and `DESIGN.md` are absent. The incumbent UI
kit identity is preserved. UI-kit catalogue v3's secondary-entry example conflicts with
the installed package; the verified flat `Generic*` exports and repository AGENTS win.
A correction was proposed against the freshly fetched SkillHub convention (pending v4);
it is unreviewed and the published v3 is unchanged.

Nielsen severity scores for the shipped disabled path (0 = no finding, 4 = critical):
status 0, domain language 0, control 0, consistency 0 (public contrast workarounds),
prevention 0, recognition 0, efficiency 1 (enabled integration unverified), minimalism 1
(existing dense summary), recovery 0, help 0. These are not enabled-dashboard scores.

- Unit checks cover catalog parity/fallback, help interaction, URL tampering and wrapper
  attempt/actor/logout/error isolation. These are not a real platform session test.
- Final fixture-only Chromium inspection covered the shipped disabled path at **320px
  and 1440px in both light and dark themes**, with reduced motion. Fresh axe 4.10.3
  instances after settled theme changes reported **zero violations** in all four
  evidence-slice audits. It verified no horizontal page overflow, missing keys, backend
  prose, iframe, eager payload or disabled telemetry requests. Native disclosure keyboard
  activation retained visible focus. Screenshots and the request/axe report are local
  artifacts under `.angular/evidence-browser/`; remote font requests were blocked because
  they stalled initial rendering, so these captures use fallback fonts.
- The inspection found and fixed a longer clock-warning sentence clipped by inherited
  button nowrap, and dark-theme text inheriting the browser's default color. Axe 4.10.3
  originally found serious light-theme muted-text/callout/count contrast defects. The
  owned text and public API workarounds described above remove them from the feature.
  Shared component internals/tokens were not overridden to conceal findings.
- **Actual 200% browser zoom** was exercised through Chrome's privileged settings page
  using `chrome.settingsPrivate.setDefaultZoom(2)`, with device-metrics emulation removed:
  `outerWidth=1440`, `innerWidth=712`, `devicePixelRatio=2`, `visualViewport.scale=1`.
  The evidence audit had no axe violations or page overflow (`scrollWidth=707`). This is
  native browser zoom, not a 2x device-scale reflow approximation. Four vision-deficiency
  captures (protanopia, deuteranopia, tritanopia, achromatopsia) preserve text/shape cues.
- Pending browser acceptance: loaded production fonts, screen reader and enabled/native
  Grafana panel accessibility. Do not claim complete WCAG or release readiness; fixture
  results are not actual platform auth acceptance.
- Pending platform acceptance: two concurrent teachers, copied URL/query denials,
  operator isolation, expired/revoked/superseded session, failing course service,
  erasure, iframe stale-frame clearing, per-user localization, load and request fan-out.
- No `ng build`, deployment, stage, commit, push, PR or issue is part of this work.

## Sources

- Backend: `EvidenceReadController`, `AssessmentEventPayloadService`, `TimelineSummaryDerivation`,
  `EvidenceErasureRepository`, `docs/app_doc/assessment-evidence-read.md`,
  `docs/app_doc/assessment-erasure.md`, `docs/app_doc/assessment-event-contract.md`, and the
  shared contracts of `openspec/changes/assessment-environment/specs/shared-contracts`.
- Frontend: `evidence-panel.service.ts`, `evidence-panel.state.ts`, `evidence-event-detail.state.ts`,
  `evidence-event-detail.component.ts`.
