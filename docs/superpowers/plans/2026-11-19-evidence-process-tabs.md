# Evidence process tabs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Explorar proceso" shows the attempt step by step with the AI spend, one row per AI turn whose detail is the conversation; "Origen y proceso" keeps the attempt-wide analysis without the duplicated turn list.

**Architecture:** Front only. The panel page fetches the AI usage read once and feeds the spend stat and the turn questions to the timeline. Grouping stays in `evidence-timeline-grouping.ts` (pure, unit tested). The event detail renders `app-evidence-ai-turn` directly for the request that opened a turn.

**Tech Stack:** Angular 22 zoneless, signals, `@2026-p4-fe/ui` 0.21, Vitest, Transloco through `core/i18n`.

**Spec:** `docs/superpowers/specs/2026-11-19-evidence-process-tabs-design.md`

## Global Constraints

- Only `@2026-p4-fe/ui` components; no native `<button>/<table>/<input>` outside existing baselines; tokens only (no literal colors or font sizes).
- Every new i18n key in `src/assets/i18n/es.json`, `en.json` and `pt.json`.
- `input()`/`output()`/`computed()`, OnPush, `inject()`; code and comments in English.
- Conventional Commits, no `Co-Authored-By` (rejected by the hook).
- Data limits (verified in `develop`): the timeline preview carries no tokens and no question text; per-turn tokens come only from `GET .../evidence/ai-turns/{turnId}`; per-profile tokens do not exist. So rows show the question and steps, tokens appear in the turn detail and in the totals. No back change.
- Verification per user preference: `npx prettier --write` + `npm run check:fast` on touched files; specs are written with the code but run by the user (no `ng test`, no `ng build`).

## Review Focus

- A flag or mark that jumps to an event folded inside a turn must still find a visible row and open it (`reveal`).
- A request without `turnId` (web tutor) must not be swallowed by a turn; it pairs only with its own following response.
- The AI usage read failing or empty must not break the stat band (spend stat hidden, rest shown).
- With the chart gone, subfilter options must still appear (recorded types from the loaded items).
- The page outside the review (`embedded = false`, seguimiento) keeps working with the same tabs.

---

### Task 1: One row per AI turn, ungrouped under an AI subfilter

**Files:**

- Modify: `src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline-grouping.ts`
- Modify: `src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts` (rows computed, turn toggle button, `entrySubject`, new input)
- Test: `.../evidence-timeline/evidence-timeline-grouping.spec.ts`, `.../evidence-timeline/evidence-timeline.component.spec.ts`

**Interfaces:**

- Produces: `EvidenceTimelineComponent.turnQuestions = input<ReadonlyMap<string, string>>(new Map())` (turnId → question preview).
- Produces: `groupTimeline(items, reveal)` — the `expandedTurns` parameter is removed; a turn is open only when it holds `reveal`.

- [ ] **Step 1: Failing grouping specs**
  - `keeps every turn collapsed into its request row` — items: request, response, tool call, finish of turn `t1` → one row, `turn.members === 3`, `turn.expanded === false`.
  - `opens only the turn that holds the revealed event` — reveal = the tool call → header plus member rows, `turn.expanded === true`.
  - `folds a request without turn into one row with its own answer` — `AI_REQUEST`(no turnId), `AI_RESPONSE`(no turnId), `AI_REQUEST`(no turnId) → 2 rows; first row `folded` holds the response.
  - `never folds an answer across another request` — request A, request B, response → the response folds into B.
- [ ] **Step 2: Run** `npx vitest run src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline-grouping.spec.ts` only if the user asks; otherwise skip. Expected now: FAIL.
- [ ] **Step 3: Implement in `evidence-timeline-grouping.ts`**: drop `expandedTurns`; in `withTurns` `expanded = revealedTurn === entry.turnId`; before building entries, fold each `AI_RESPONSE` without `turnId` into the closest previous `AI_REQUEST` without `turnId` when no other `AI_REQUEST` lies between them (never fold `reveal`).
- [ ] **Step 4: Component**: remove the `timeline__turn-toggle` button, `toggleTurn`, `turnToggleLabel` and the `expandedTurns` signal; rows use `groupActions() && !aiSubfilterActive()` where `aiSubfilterActive = computed(() => category() === 'ai' && subfilter().length > 0)`; `entrySubject(row)` returns `turnQuestions().get(turnId)` (quoted with `“…”`) for a turn header when present, else today's subject; the qualifier keeps today's turn summary (steps · tools · edits).
- [ ] **Step 5: Component specs**: `shows the question of the turn as the subject of its row`; `lists each request on its own row when a Tutor IA subfilter is chosen`; `has no button to expand a turn`.
- [ ] **Step 6: Commit** `feat(evidence): show each AI turn as one row and ungroup it under an AI subfilter`

### Task 2: Visible name of the subfilter group

**Files:**

- Modify: `.../evidence-timeline/evidence-timeline.component.ts` (filters block, CSS)
- Modify: `src/assets/i18n/{es,en,pt}.json` (`evidencePanel.timeline.subfilters`)
- Test: `.../evidence-timeline/evidence-timeline.component.spec.ts`

- [ ] **Step 1: Failing spec** `names the category above its subfilters`: choose category `ai` → text contains `Dentro de Tutor IA` and the chips group has `aria-label` `Dentro de Tutor IA`.
- [ ] **Step 2: Implement**: wrap the subfilter `generic-filter-chips` in a `div.timeline__subfilters` with a `generic-text` caption `{{ 'evidencePanel.timeline.subfilters.within' | t: { category: categoryLabel() } }}` and, for `ai`, a muted `generic-text` hint (`aiGrouped` when no subfilter, `aiUngrouped` when one is chosen); the chips `label` uses the same `within` text. Keys: es `within: "Dentro de {{ category }}"`, `aiGrouped: "Sin filtro, cada turno es una sola fila con toda la conversación."`, `aiUngrouped: "Cada evento por separado, sin agrupar por turno."`; en/pt translated. Remove the now unused `subfilters.label` key only if nothing else reads it (grep).
- [ ] **Step 3: Commit** `feat(evidence): name the category that the subfilters narrow`

### Task 3: The turn detail is the conversation

**Files:**

- Modify: `src/app/features/challenges/practical-challenges/evidence/ui/evidence-event-detail/evidence-event-detail.component.ts` (turn block ~L1008-1025, `turnOpen`)
- Modify: `src/app/features/challenges/practical-challenges/evidence/ui/evidence-ai-turn/evidence-ai-turn.component.ts` (spend line on top)
- Modify: `src/assets/i18n/{es,en,pt}.json` (`evidencePanel.detail.families.facts.viewTurn/hideTurn` removed, `evidencePanel.detail.technical` added, `evidencePanel.aiTurn.spend`)
- Test: `.../evidence-event-detail/evidence-event-detail.component.spec.ts`, `.../evidence-ai-turn/evidence-ai-turn.component.spec.ts`

- [ ] **Step 1: Failing specs** (replace the `Ver conversación del turno` specs at ~L490-530): `shows the conversation of the turn without a button`; `keeps the facts of the request inside a closed disclosure`; `shows no conversation for a continuation or a non-request event` (same cases as today). ai-turn: `shows the tokens and steps of the turn above the conversation` → text contains `2.310` and `830` for `promptTokens: 2310, completionTokens: 830`.
- [ ] **Step 2: Implement**: when `turnId()` is set and state is ready, render `<app-evidence-ai-turn>` first and the existing facts block inside `<generic-disclosure [title]="'evidencePanel.detail.technical' | t">`; delete `turnOpen` and the toggle button. In ai-turn, render the existing totals (`footer()`) as the first line instead of the last, keyed `evidencePanel.aiTurn.spend` = `"Entrada {{ prompt }} · Salida {{ completion }} tokens · {{ steps }} pasos · {{ seconds }} s"` (omit parts that are null).
- [ ] **Step 3: Commit** `feat(evidence): open the conversation of a turn directly in its detail`

### Task 4: Explorar proceso — spend stat, no summary chart

**Files:**

- Modify: `src/app/features/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-panel-page.component.ts` (summary tab template L226-291, stats computeds ~L621-680, `recordedTypes` L879)
- Create: `src/app/features/challenges/practical-challenges/evidence/data-access/evidence-ai-spend.ts` (pure)
- Modify: `src/assets/i18n/{es,en,pt}.json` (`evidencePanel.process.stats.aiSpend`)
- Test: `.../data-access/evidence-ai-spend.spec.ts`, `.../evidence-panel-page/evidence-panel-page.component.spec.ts`

**Interfaces:**

- Produces: `aiSpend(usage: AiUsage | null | undefined): AiSpend | null` with `interface AiSpend { tokens: number; promptTokens: number; completionTokens: number; steps: number; turnsUsed: number | null; turnsMax: number | null; turnsPercent: number | undefined }`; `null` when `hasAiActivity(usage)` is false.
- Produces: `turnQuestions(usage): ReadonlyMap<string, string>` from `usage.turns[].questionPreview`.
- Consumes: Task 1 `turnQuestions` input.

- [ ] **Step 1: Failing specs** for `aiSpend`: totals `{promptTokens: 3710, completionTokens: 1460, steps: 8, aiBudget: {turnsUsed: 4, turnsMax: 8, stepsUsed: 8}}` → `tokens 5170`, `turnsPercent 50`; `turnsMax null` → `turnsPercent undefined`; no activity → `null`. `turnQuestions` skips blank previews.
- [ ] **Step 2: Implement** both in `evidence-ai-spend.ts`.
- [ ] **Step 3: Page**: add `aiUsage` resource (`HttpGenericService.resource` on `evidenceAiUsageEndpoint`, `SKIP_ERROR_TOAST`, same pattern as `EvidenceAiUsageComponent`); replace the captures `generic-stat` with a spend stat (`label` "Gasto de IA", `value` tokens formatted with the locale, `hint` `aiSpend.hint` = `"{{ steps }} pasos · {{ used }} de {{ max }} turnos"` or `"{{ steps }} pasos · {{ used }} turnos"`, `bar` = `turnsPercent`), hidden when `aiSpend()` is null; remove `<app-evidence-telemetry>` from the summary tab and set `recordedTypes` from the loaded items (`computed` over `items()` types) instead of `onRecordedTypesChanged`; pass `[turnQuestions]` to `app-evidence-timeline`. Drop computeds/handlers left unused (`captureCount`, `onRecordedTypesChanged`, chart selection only if nothing else uses it — `onTelemetryReference` still does, keep it).
- [ ] **Step 4: Page specs**: `shows the AI spend of the attempt in the summary band`; `has no evidence summary chart in Explorar proceso`; `offers subfilters from the loaded events`. Update existing specs that assert the chart or the captures stat.
- [ ] **Step 5: Commit** `feat(evidence): show the AI spend in the process band and drop the summary chart`

### Task 5: Origen y proceso — no turn list, two-column layout

**Files:**

- Modify: `.../ui/evidence-ai-usage/evidence-ai-usage.component.ts` (drop the turns section and `EvidenceAiTurnComponent` import)
- Modify: `.../pages/evidence-panel-page/evidence-panel-page.component.ts` (origin tab L411-430 + CSS)
- Test: `.../evidence-ai-usage/evidence-ai-usage.component.spec.ts`

- [ ] **Step 1: Failing spec** `does not list the turns: they live in the timeline` (no `app-evidence-ai-turn`, no `turns.title`). Update specs that expanded a turn there.
- [ ] **Step 2: Implement**: remove the turns block; in the origin tab wrap provenance + ai-usage in `div.origin-grid` (`display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 26rem), 1fr)); gap: var(--space-4)`) and work-profile after it full width; add a `tab-intro` with `evidencePanel.tabs.origin.title/description` ("Origen y proceso" / "El intento completo en números: de dónde salió el código, cómo usó la IA y cuánto gastó. Cada paso está en Explorar proceso.").
- [ ] **Step 3: Commit** `refactor(evidence): keep the attempt-wide analysis in Origen y proceso`

### Task 6: Docs and gates

- [ ] Update `docs/assessment-evidence-detail.md` (one section: tabs roles, turn rows, subfilter caption, data limits).
- [ ] `npx prettier --write` on touched files, `npm run check:fast`, `npm run check:i18n`, `npm run check:ui-kit`; fix until clean.
- [ ] Commit `docs(evidence): describe the process and origin tabs`
- [ ] Bring up the mesh (front-local containers → `ng serve` of this worktree) and show the user.
