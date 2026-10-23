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

## Next step

Human review; the backend endpoints listed under Gaps.
