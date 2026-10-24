# Professor market redesign

Locator: `odd/tasks/professor-market-redesign.md` · Engram mirror: `odd/professor-market-redesign/tasks`
Branch: `feature/professor-market-redesign` (from `develop` 23303c3c2). No push, no PR.

## Objective

Rebuild the professor's course market (`/marketplace/manage/:courseId/...`) to match the
"Mercado del profesor" prototype: one market header with four section tabs (Tienda, Metas
colaborativas, Subastas, Análisis), the storefront frame (side filters + toolbar card + results)
for the three list sections, the sales analysis with periods, and the new professor auction
screens (list, detail, create/edit) built against the tpi-market auction contract.

## Problem / why

The professor market today is a set of loose pages (catalog with buttons to goals and sales, an
"Próximamente" for auctions). The prototype unifies it with the student market layout and adds
auctions, which the backend (tpi-market) already exposes partially.

## Scope

- In: `catalog-manage-page`, `publish-offer-page`, `edit-offer-page`, `course-goals-manage-page`,
  `publish-goal-page`, `goal-detail-manage-page`, `edit-goal-page`, `sales-summary-page`, new
  auction pages under `manage/:courseId/auctions`, the professor section header, their `ui/`
  components, auction data-access, marketplace keys of `es.json`/`en.json`, the auction
  endpoints of `api.config.ts`, the manage part of `marketplace.routes.ts`.
- Out: student screens (including the student auction route), roadmap, `vitrina-card`, the course
  picker page, other features, harness baselines.

## Constraints

AGENTS.md FORBIDDEN list, kit-only UI (`@2026-p4-fe/ui`, `--tpi-*`/`--fs-*`/`--space-*` tokens),
container/presentational split, i18n in both dictionaries, WCAG 2.2 AA, Conventional Commits
without AI attribution, `npm run check:fast` OK before each commit, never `npm run verify` or
`ng build`. Missing kit pieces are tagged `TODO(ui-kit#pending)`; missing backend endpoints
`TODO(backend)`.

## Tasks

Route for every task: inline, single writer (dispatched Orca worker; the brief asks for one
worker and the tasks share the same new header/frame components, so a split writer would race on
the same files). Trigger evidence: 2+ non-trivial files per task, recorded here as the deviation.

- [x] **PM-1 Section nav** — professor market header (`ui/manage-market-header` + container
      `pages/manage-market-header`): eyebrow, course switcher, sr-only h1 `Sección · Curso`,
      `GenericNavTabs` with Tienda / Metas colaborativas / Subastas / Análisis; course switch keeps
      the section. Shared frame (`ui/manage-market-frame`) with filters aside, toolbar card and
      results slot.
- [x] **PM-2 Tienda** — `catalog-manage-page` on the frame: Tipo/Estado radio filters with counts,
      clear filters, search, live count, sort select (Recientes, Más vendidas, Menor precio, Mayor
      precio, Nombre), view toggle, "Publicar ítem"; stats move to Análisis. Offer editor heads
      get the "Volver a Tienda" back link.
- [x] **PM-3 Metas colaborativas** — `course-goals-manage-page` on the frame: Estado/Beneficio
      radio filters with counts, search, count, view toggle, "Nueva meta"; detail and form back
      links to the section.
- [x] **PM-4 Análisis** — `sales-summary-page` under the header: "Análisis de ventas", period
      presets (7 días, 30 días, toda la cursada, personalizado with Desde/Hasta), Catálogo stats,
      period stats, sales by offer with search and pager, failures by reason with footnote, units
      by item type.
- [x] **PM-5 Subastas data-access** — `auction-manage.models.ts` mirroring the swagger DTOs,
      endpoints in `api.config.ts`, `AuctionManageService` (resources + mutations) with
      `HttpTestingController` specs; gaps tagged `TODO(backend)`.
- [x] **PM-6 Subastas screens** — list (frame, Estado groups, Modalidad, search, sort, cards and
      table, row actions with confirmations, schedule modal), detail (summary card, stats, timeline,
      result callout, cancel), create/edit form (4-step stepper + preview), routes replacing the
      professor "Próximamente".

## Acceptance criteria

- Every prototype view has a screen under `marketplace/manage/:courseId/...` with loading, empty
  and error states.
- Auction models/service/endpoints match the tpi-market swagger; each gap is a `TODO(backend)`.
- Marketplace specs pass with
  `NODE_OPTIONS=--max-old-space-size=6144 npx ng test --no-watch --include 'src/app/features/marketplace/**/*.spec.ts'`.
- `npm run check:fast` prints `[check:fast] OK` on every commit.

## Test-first policy

Behavior that a jsdom spec can observe (filters and counts, sort, section links, course switch,
service URLs/bodies, confirmation flows, form payloads) goes RED then GREEN. Pure layout (grid
columns, spacing, sticky aside) has no runnable RED in jsdom and is checked structurally.

## Progress

| Task | Status | Commit    | Evidence                                                                        |
| ---- | ------ | --------- | ------------------------------------------------------------------------------- |
| PM-1 | done   | 5dc0323cc | header spec 3/3; RED not observed (component written while the first build ran) |
| PM-2 | done   | 428a97978 | Tienda spec rewritten first (radio filters, counts, sort, links); then GREEN    |
| PM-3 | done   | 040435660 | Metas spec: benefit, search and status filters added first; then GREEN          |
| PM-4 | done   | 9afa610bd | Análisis spec: presets, catalog stats, units by type added first; then GREEN    |
| PM-5 | done   | 1a47614a4 | service spec RED (module missing), then GREEN                                   |
| PM-6 | done   | see log   | helpers, card, form, list, detail and form page specs; GREEN                    |

Final check: `ng test --include 'src/app/features/marketplace/**/*.spec.ts'` gave 110 files and
1860 tests passed; `npm run check:fast` printed `[check:fast] OK`. Layout (grid columns, sticky
preview, 40rem breakpoint) has no runnable RED in jsdom and was checked structurally. Not done:
`/impeccable audit`, manual keyboard, screen reader and 320px passes, and an unsaved-changes guard
on the auction form.

## Follow-up tasks (second worker, 2026-10-23)

Route: inline, single writer (dispatched Orca worker). The a11y mapping (more than 5 lookups over
11 screens) went to one read-only explorer; its findings were spot-checked before fixing. Writes
stayed inline because each item touches files the previous items already loaded.

- [x] **PM-7 Unsaved-changes guard on the auction form** — reuses the marketplace `FormLeave`
      helper (same as goals and offers) and the core `unsavedChangesGuard` on the `new` and
      `:auctionId/edit` routes; `GenericConfirmModal` destructive with the `marketplace.unsavedLeave`
      keys; a save leaves without asking; `AuctionFormComponent.isDirty` compares with the values
      it started with (defaults or the saved auction).
- [x] **PM-8 Accessibility pass** — header/nav, Tienda, Metas, Análisis, Subastas list/detail/form.
- [x] **PM-9 Honest tests for PM-1 and the view helpers** — strengthened and mutation-checked.
- [x] **PM-10 `/impeccable audit`** — not available: the Impeccable skill is not installed in this
      environment (no skill under `~/.claude` or the repo, no `impeccable` binary), so the audit was
      not run.

| Task  | Status  | Commit    | Evidence                                                                                                                                                                                                                                                                                                    |
| ----- | ------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PM-7  | done    | b4f6ad629 | RED: page spec failed to compile (no `canLeave`/`leave`); GREEN 19/19. Mutation: `isDirty` forced false failed 3 specs; removing the `new` route guard failed the route spec (an `expect(undefined).toContain(...)` passed silently in vitest, so the spec now asserts on `canDeactivate ?? []`).           |
| PM-8  | done    | bb547dfb6 | Specs first, 7 RED then GREEN: step focus, single top heading while loading (kit `GenericTitle` is `role="heading"`), preview card `h3`, auctions view toggle name, sales offer count status, no duplicate Metas range region, Tienda list `h2`. Heading spec re-checked by removing `[level]="2"` (fails). |
| PM-9  | done    | 10eff9fff | 13 new assertions (card view actions/bids/labels/base, date and duration formats, header fallbacks, switcher while loading, course switch keeping each section). All 13 failed with the covered code broken, then restored. The link test found the course id encoded twice in the header tabs (fixed).     |
| PM-10 | not run | —         | Impeccable not installed.                                                                                                                                                                                                                                                                                   |

PM-8 findings fixed: auction form focus lost when the step changes (now the opened step or its
first invalid field); two top headings on the form page while templates load (`GenericPageLoading`
defaults to level 1); Tienda list card `h3` under the `h1` (now `h2`); auction preview name `h2`
beside its own section heading (now `h3`) and truncated names get a `title`; `GenericSearchField`
clear button kept the kit's Spanish default (now `marketplace.manage.clearSearch`); auctions view
toggle named "Subastas" (now `marketplace.professor.auctions.viewLabel`); Metas range announced
twice (pager directive + local region; the local region is gone); sales offer search had no count
announcement (`salesSummary.offers.countOne/countMany` in a `role="status"` line).

Checked and left as is: one sr-only `h1` per section with `aria-current` tabs; translated pager,
table, select and radio labels; `aria-busy` lists with hidden skeletons; status always carries text;
no clickable `div`s or `tabindex > 0`; the schedule modal imports `OverlayFocusDirective`; the only
transition (auction card) is disabled under `prefers-reduced-motion`; 320px reflow (frame column
collapses at 40rem, grids use `min(100%, …)`).

Not done, with reason: the auction duration days/hours inputs are not marked invalid and the
template error line is not linked to `GenericOptionCards` — both are the kit gaps already tagged
`TODO(ui-kit#pending)` below (no ui-kit issues in this run). Tienda card view keeps the kit's fixed
`h3` in `GenericOfferCard` (new `TODO(ui-kit#pending)`). Manual keyboard, screen reader and 320px
passes in a real browser were not run (jsdom only).

Final check: marketplace specs 111 files, 1885 tests passed; `npm run check:fast` on the branch diff
printed `[check:fast] OK`.

## Impeccable audit and remaining fixes (third worker, 2026-10-23)

Route: inline, single writer (dispatched Orca worker). The template sweep (21 inline templates,
about 8k lines) went to one read-only auditor; its P2 findings were spot-checked in code before
fixing. The CSS sweep (theming, motion, reflow) was done inline.

- [x] **PM-11 Run `/impeccable audit`** — `npx impeccable install --user --providers=claude-code
  --no-hooks -y` installed Impeccable 4.7.0 (engine 0.1.16) into `~/.claude` (user level, so the
      repo stays untouched). `impeccable context` reported `NO_PRODUCT_MD`: there is no `PRODUCT.md`
      at the repo root (the accessibility skill already calls it "pending, not yet versioned"), so the
      audit ran as a scoped refinement on the incumbent code. `impeccable detect --json` over the
      changed `pages/` and `ui/` folders returned `[]`, but in regex-only mode: the templates are
      inline in `.ts`, and the element rules (contrast, tiny text) need a rendered page, which the
      brief does not allow. So 0 detector findings is an undercount, not a clean bill.
- [x] **PM-12 Fix the audit findings** within the kit and tokens.
- [x] **PM-13 Static a11y checks** (headings, names, `tabindex`, color-only status, 320px).

Audit health score (code level, no rendered page): Accessibility 3, Performance 3, Theming 4,
Responsive 3, Implementation integrity 4. Total 17/20 (Good). 0 P1, 5 P2, 7 P3, plus 1 reflow
finding from the CSS sweep.

| #   | Sev | Finding                                                                                                  | Outcome                                                                                      |
| --- | --- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1   | P2  | Goal detail: "Beneficio" is an `h3` right under the `h1` (skipped level)                                 | fixed: `h2`                                                                                  |
| 2   | P2  | No `h1` on the forbidden state (all 13 manage pages) or on the auction detail 404/error branches         | fixed: sr-only `h1` (`marketplace.errors.forbidden.heading`; auction `detail.titleFallback`) |
| 3   | P2  | Goal detail load error titled "No pudimos cargar el catálogo del curso."                                 | fixed: `marketplace.goals.manage.detail.loadFailedTitle`                                     |
| 4   | P2  | Auction detail: a draft shows "Cancelar subasta" and the refund confirmation                             | fixed: "Descartar borrador" with the `modals.discard*` copy, as in the list                  |
| 5   | P2  | Auction form: required fields marked only by the kit asterisk                                            | fixed: `form.requiredNote` on the info, rules and scheduled-launch panes                     |
| 6   | P3  | Análisis: invalid period announced twice (field error + live callout); "Período" named twice             | fixed: callout `[live]="false"`; the wrapping group lost its duplicate name                  |
| 7   | P3  | "Editar" navigates from a `<generic-button>`                                                             | goal detail fixed (`a[genericButton]`); Tienda row deferred (below)                          |
| 8   | P3  | Subastas table: every row button is named only "Ver detalle"                                             | deferred: kit gap, `TODO(ui-kit#pending)` in `auctions-manage-page`                          |
| 9   | P3  | Offer editor head and auction detail use a raw `<h1>`, the goal pages `GenericTitle`                     | deferred: their `h1` carries local retro type styles; a swap needs a rendered check          |
| 10  | P3  | Metas and sales pagers use feature keys instead of `common.pagination.*`                                 | fixed (same text; unused `salesSummary.offers.pager.*` keys removed, `pageSizeLabel` bound)  |
| 11  | P3  | Auction card name truncated behind a native `title` (mouse-only)                                         | fixed: the name wraps, no `title`                                                            |
| 12  | P3  | Goal detail contributors skeleton has no status text                                                     | fixed: `role="status"` line                                                                  |
| 13  | —   | Tienda manage list row: the two buttons do not wrap and the row clips them at 320px (`overflow: hidden`) | fixed (scoped to the manage row; the student shop row is untouched)                          |

Deferred with reason: the Tienda row "Editar" stays a button because `CatalogOfferComponent` is
shared with the student shop and the link needs a new input on it (P3, kept out of this pass); the
schedule modal's single required date field relies on its own label and error line (no note).

Static checks (PM-13), clean after the fixes: one `h1` per page and no skipped levels (kit
`GenericTitle` is `role="heading"`, `GenericPageLoading` only renders its title while loading,
`GenericEmptyState`/`ErrorStateComponent`/`GenericCallout` titles are not headings, modal titles are
`h2` inside the dialog); every radio group, search field, select, view toggle, pagination, table and
dropdown is named; no `tabindex` > 0 (only `-1` on focus targets); no color-only status; tokens only,
`prefers-reduced-motion` honoured; grids use `minmax(0, 1fr)`/`min(100%, …)` and the frame collapses
at 40rem.

| Task  | Status | Commit    | Evidence                                                                                                                                                                                                                                                                                                                                                                                 |
| ----- | ------ | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PM-11 | done   | —         | install log above; `detect --json` returned `[]` (regex-only)                                                                                                                                                                                                                                                                                                                            |
| PM-12 | done   | b13ccf686 | Specs first, 11 RED then GREEN: forbidden `h1`, draft discard, auction 404/500 `h1`, Beneficio `h2`, Editar link, goal load title, contributors status, sales callout not live, period named once, required note. The contributors status RED was a timeout, so it was mutation-checked (removing the line fails it). The card `title` assertion was written with the fix, not seen RED. |
| PM-13 | done   | 5f75d1eac | Layout only (no runnable RED in jsdom); checked structurally                                                                                                                                                                                                                                                                                                                             |

Final check: marketplace specs 111 files, 1895 tests passed; `npm run check:fast` on the branch
diff printed `[check:fast] OK`. Not done: rendered detector run, contrast check, manual keyboard,
screen reader and 320px passes in a browser (the brief allows no dev server or browser).

## Gaps (reported)

### TODO(backend)

- `GET /api/market/courses/{courseId}/auctions/history` (ended and cancelled auctions, paged like
  `/drafts`): not in the tpi-market swagger. The list shows an info callout while it fails.
- `POST /api/market/courses/{courseId}/auctions/{auctionId}/open` body `{ version }` (open a draft
  now): not in the swagger. Used by "Abrir ahora" and by the form when a saved draft opens now.
- `AuctionResponseDto` has no `created_at`/`updated_at`: "Última edición"/"Más antiguas" only
  reorder the drafts (server `sort` of `/drafts`); open and ended keep the schedule order.
- `PATCH /auctions/{id}`: swagger points the body at `AuctionLaunchDto`, but the controller needs
  `version` (and takes `scheduled_start_at`); modelled as `AuctionPatchRequest`.
- `GET /api/market/courses/{courseId}/goals`: no per-status counts and no `benefit_type`/`q` query
  params, so the Metas status options carry no counts and benefit/search filter the page in view.

### TODO(ui-kit#pending)

- `GenericOptionCards` has no disabled option: the life template is left out of the auction type
  step instead of shown as "No disponible".
- `GenericOptionCards` has no `error` input: the "Elegí una plantilla base." line is a local alert.
- No kit duration field (days + hours with one error): two `GenericInput` in a fieldset with a
  local error line.
- `GenericOfferCard` names the offer with a fixed `<h3>` and has no heading level input, so the
  Tienda card view skips `h2` under the page `h1`.
- `GenericTable` in `actionsMode="buttons"` names each row button only with the action label; it
  needs the row name, as `actionsLabelKey` does in the menu mode.

## Next step

Human review; the backend endpoints listed under Gaps; a rendered `impeccable detect` run plus
manual keyboard, screen reader, contrast and 320px passes once a browser session is allowed; a
`PRODUCT.md` (`/impeccable init`) so later audits load the product context.
