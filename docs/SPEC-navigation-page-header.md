# SPEC — One page header and one tab bar for the whole app

> **Superseded in part.** `docs/design/navigation.md` is the current standard. This plan stays for its reasoning; where they differ, that file wins.
>
> - **No longer applies:** decision 1 (`<app-page>` on every screen) and decision 7 (the breadcrumb is now on its own line under the top bar) in §2; the screen-by-screen migration of §5, §6 and §10; the first line of §9. Do not migrate a screen only to adopt `<app-page>`.
> - **Done:** §3 and §4 (phase 0): `<app-page>`, `<app-route-tabs>` and `scripts/check-back-links.mjs` exist.
> - **Still applies:** decisions 2 to 6 in §2, and the allow-list of `check-back-links.mjs`, which may only shrink.

Plan for an agent (Antigravity or any other) to unify how every screen says where the user is and how
to get out of it. Self-contained: read this file, `AGENTS.md`, `docs/design/navigation.md` and
`docs/skills/ui-standardization/SKILL.md` before starting.

## 1. Problem

Users get lost. The breadcrumb in the top bar is the only reliable way up, and it is small text that
people do not read as "back". Back buttons were reduced to 10 cases (`ca54a3c3f`, 2026-10-20) and the
ones left sit inside the page content, so on long, large screens they scroll away. Measured on
`develop` (2026-10-24):

- 201 routed screens; 151 in scope (the roadmap and auth are out, see §7).
- 29 screens draw their own back link, each in its own place; in 4 it sits **below** the title
  (accounting, ingestion monitor, harbor, auction detail).
- 39 inner screens (details, editors, reviews, settings) have no back link at all: the breadcrumb is
  the only way out.
- No page header component exists. T-06 of the UI standardization plan defined `<app-page>` but it was
  never built, and kit gap K15 (`GenericPageHeader`) was never published.
- Five areas repeat the same `generic-nav-tabs` + link template by hand (admin backoffice, course
  attendance, theory nav, practical evidence, marketplace manage). The admin one leaves an empty
  header with a bottom margin on detail screens: an empty band above the page.

## 2. Decisions (agreed with the team, do not re-open)

1. **Every screen starts with `<app-page>`**: back link, `h1`, optional subtitle and actions in one
   header. Same place on every screen.
2. **The back link is automatic.** With no `backLink` input it goes to the previous breadcrumb crumb.
   It looks like `‹ Funcionalidades`: the kit `chevron` (mirrored) and the destination's name, in the
   `--text-muted`, brightening to `--text-primary` on the quiet button fill `--bg-surface-alt` on hover (never blue, no underline) and the font of the active
   appearance (`--font-ui`). Its accessible name is `Volver a {name}` (`common.actions.backTo`). No
   arrow, no button frame, no "Volver" in the visible text. Pass `backLink` (+ `backQueryParams`)
   only when the way back needs state the crumb drops: a tab, filters, the origin; the name still
   comes from the parent crumb, so `backLabel` (a destination name, never "Volver a …") is only for a
   destination that is not the parent. A section home (no parent crumb) shows no back link.
3. **The header stays in view** under the top bar while the page scrolls, only when the viewport is
   taller than 40rem (at 200% zoom or on short screens it scrolls away, WCAG 1.4.10).
4. **One tab bar component, `<app-route-tabs>`**, for tabs that change the URL. It renders nothing
   with fewer than two tabs. Each area still decides which tabs it shows (permissions, course,
   attempts); only the drawing and the link/active-state logic are shared.
5. **Detail screens have no tabs**: they have the back link (rule already in `navigation.md`).
6. **Leaving a flow is not a back link**: "Cancelar", "Salir", "Paso anterior" stay as action
   buttons, worded as the action (class F in `navigation.md`).
7. The breadcrumb in the top bar stays as is.

## 3. Current state of branch `feature/app-page-header` (uncommitted)

Already done, keep it:

| File                                                                         | Change                                                                                                                                                        |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/core/layout/page/page.component.ts` / `.css`                        | New `<app-page>` (inputs `title`, `subtitle`, `backLink`, `backLabel`, `backQueryParams`; slots `[actions]` and default). `TODO(ui-kit#K15)`.                 |
| `src/app/core/layout/breadcrumb/breadcrumb.service.ts` (+ spec)              | `parent()` computed: the crumb before the current page, null on a section home.                                                                               |
| `src/app/shared/ui/back-link/back-link.component.ts`                         | Restyled: plain `<a>` with the mirrored kit `chevron`, destination name, muted → primary on a quiet button fill on hover, `--font-ui`; new `ariaLabel` input. |
| `src/assets/i18n/{es,en}.json`                                               | `common.actions.backTo`: "Volver a {{ name }}" / "Back to {{ name }}".                                                                                        |
| `src/app/features/admin/slices/17-ai-consumption/pages/domain-detail-page/*` | **Pilot**: uses `<app-page>` with an explicit `backLink` (keeps period, filters and view). Spec selector updated to `app-back-link a`.                        |

Pilot to check by eye: `npm run mock:auth` + `npm run dev:ai-mock`, log in as `admin@utn.edu.ar` /
`admin123` (2FA `000000`), open `/admin/ai-consumption/domains/tutor`.

## 4. Phase 0 — finish the foundation (one agent, this branch, before any migration)

1. **`page.component.css`**: `.head` padding becomes `0 var(--shell-pad-inline) var(--space-2)`
   (no top padding: the shell already pads the content).
2. **`<app-route-tabs>`** in `src/app/core/layout/route-tabs/route-tabs.component.ts` (+ spec):
   - Inputs: `items: GenericNavTabItem[]` (with optional `count`), `navLabel: string`,
     `align` (forwarded to `generic-nav-tabs`), `activeId?: string` (when the active tab is not the
     URL match), `queryParams?: Params`.
   - Template: `<generic-nav-tabs>` with one `genericNavTabLink` template: `<a class="tpi-tab"
[routerLink]="item.href" [queryParams] routerLinkActive [attr.aria-current]>` plus the count.
     Copy the link template from `backoffice-shell.component.ts` (it is the most complete one).
   - Renders nothing when `items().length < 2`.
   - `TODO(ui-kit#N)`: open a kit issue so `GenericNavTabs` takes in-app routes directly (see §8).
3. **Backoffice**: `backoffice-shell.component.ts` uses `<app-route-tabs>` inside
   `@if (activeGroup() && !onDetail())`, and the `<header class="section-header">` is only rendered
   when there are tabs. Result: no empty band above detail screens (check it on the pilot).
4. **Docs**: rewrite `docs/design/navigation.md` "How to write the ones that stay" around
   `<app-page>` and `<app-route-tabs>`; update `docs/skills/ui-standardization/references/standards.md`
   §1 (T-06 is done) and its `Back` row in `SKILL.md` (`app-page` replaces `GenericBackLink [link]`).
5. **Lint**: extend `scripts/check-back-links.mjs` so `<app-back-link>` is only allowed inside
   `core/layout/page/`. Pages not migrated yet go into an allow-list in the script (baseline). The
   allow-list only shrinks.
6. `npm run check:fast`, the specs of `core/layout`, `shared/ui/back-link` and
   `features/admin/slices/08-resilience-error-api` + `17-ai-consumption`, then `npm run verify`.

Open the PR for phase 0 alone (draft), screenshots of the pilot before/after. Phase 1 starts from
`develop` once phase 0 is merged.

## 5. Phase 1 — migrate the screens (one agent per area, in parallel)

Each area is one branch `feature/app-page-<area>` from `develop` (after phase 0), one draft PR.

### Per screen

1. Wrap the screen in `<app-page [title]="..." [subtitle]="...">`. Remove its own root container
   (`article`, `section.page`, `.page-header`, `generic-title level 1`, subtitle paragraph) and the CSS
   that only styled them. Header actions (create, export...) go in `<div actions>`.
2. Its own back link:
   - goes to the parent crumb → delete it, the automatic one does the job;
   - keeps a tab, filters or the origin (class S) → move it to `backLink` / `backLabel` /
     `backQueryParams` of `<app-page>`;
   - is a flow exit (class F) → leave it where it is, it is an action.
3. No breadcrumb parent and no explicit `backLink` on an inner screen → give its route a `title` or a
   `breadcrumbPath` (see `navigation.md` "How to give a screen its breadcrumb"), never a hand-made link.
4. A layout screen (`LAYOUT` below: it has a `<router-outlet>`) owns the `h1`: it uses `<app-page>`,
   its children use `generic-title level 2` and no `<app-page>`.
5. Hand-written tabs that change the URL → `<app-route-tabs>`.
6. `FULLBLEED` screens (maps, IDE, 3D, fixed market viewport) do **not** get `<app-page>`: they keep
   their own exit. Only check their exit follows class F.
7. Update the spec selectors that pointed at the removed markup. Do not delete tests.
8. Remove the screen from the allow-list of `check-back-links.mjs`.

### Rules for every agent

- Only touch files of your area, plus your area's lines in the allow-list.
- No new i18n keys outside your feature namespace; reuse `common.actions.backTo`. Add every key to
  both `es.json` and `en.json`.
- Only `@2026-p4-fe/ui` components and `--tpi-*` / `--space-*` tokens. No hex, no literal font sizes.
- Never bypass hooks. `npm run check:fast` after each screen, the area's specs at the end,
  `npm run verify` before the PR.
- Do not commit with `Co-Authored-By` or any AI attribution.
- Screenshots of 3 representative screens (list, detail, form) in the PR.
- Tell the owning team in the PR description: these files belong to them.

### Areas

| Area                         | Branch                         | Screens | Notes                                                                                                                                                      |
| ---------------------------- | ------------------------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A — admin                    | `feature/app-page-admin`       | 34      | Backoffice tabs already done in phase 0. Ingestion monitor: back link is below the title today.                                                            |
| B — courses                  | `feature/app-page-courses`     | 31      | Attendance layout → `<app-route-tabs>`. `cohort-layout-page` is a LAYOUT (owns the `h1`).                                                                  |
| C — challenges               | `feature/app-page-challenges`  | 27      | Theory nav and evidence attempt tabs → `<app-route-tabs>`. Attempts/practical play are F (exit).                                                           |
| D — marketplace + accounting | `feature/app-page-marketplace` | 21      | Manage market header → `<app-route-tabs>`. Auction detail and accounting: back link below title today.                                                     |
| E — the rest                 | `feature/app-page-misc`        | 38      | course-calibration (7 S back links to a `?tab=`), community, profile, ranking, surveys, notifications, dashboard, onboarding, harbor, ia-governance, chat. |

The full list per area is in §10 (generated from the routes; flags: `back-link` has its own back link
today, `tabs` draws tabs, `FULLBLEED` edge-to-edge, `LAYOUT` has a router outlet, `crumbs` binds page
crumbs).

### Running it with parallel workers (Orca or similar)

The developer machine has 16 GB of RAM and `ng test` alone can take 2–4 GB. So:

- At most **2 workers at a time**, in two waves (A + B, then C + D, then E). Never 5 at once.
- Workers run `npm run check:fast` and only the specs of the files they touch
  (`npm run test -- --include '<path>/**/*.spec.ts'`). The full area suite runs once, in the
  coordinator's review, one area at a time.
- No worker starts its own dev server. Browser QA (§6) uses one dev server, run by the coordinator.
- Each worker commits locally on its own branch; nothing is pushed without the developer's approval.

## 6. Testing (phase 2, per area, before its PR leaves draft)

The repo has no end-to-end suite (no Playwright or Cypress). Testing is three layers, the same way
`docs/qa/` is done today.

### 6.1 Automated (blocks the PR)

- `npm run verify` passes.
- The area's specs pass. Specs whose selectors pointed at the removed markup are updated, never
  deleted.
- `scripts/check-back-links.mjs`: no `<app-back-link>` outside `core/layout/page/`, and the area's
  screens are gone from the allow-list.
- Phase 0 adds the behaviour specs: `page.component.spec.ts` (back to the parent crumb; explicit
  `backLink` keeps its query and takes the parent's name; no back link on a section home; accessible
  name "Volver a {name}"; exactly one `h1`) and `route-tabs.component.spec.ts` (nothing with fewer
  than two tabs; the active tab has `aria-current="page"`; counts render).

### 6.2 Browser QA (evidence in the PR)

Without a backend, use the local mocks (`npm run mock:auth` with `dev:ai-mock` or `dev:sql`, see
`mock-server/`) or intercepted API fixtures, as in `docs/qa/tema-12/2026-10-24/`. For each area pick
at least one list, one detail, one form and every screen that had its own back link, and check:

| Check                             | Expected                                                                               |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| Back link                         | `‹ {parent}` above the title; goes to the parent; S cases keep their tab/filters/view. |
| Section home                      | No back link.                                                                          |
| Scroll (window taller than 40rem) | The header stays under the top bar, with a line once stuck.                            |
| 200% zoom, and a 320px viewport   | The header wraps, does not stick, no horizontal scroll.                                |
| Keyboard                          | Tab reaches the back link first in the content; visible focus; Enter navigates.        |
| Appearance                        | Arcade and sober: the link uses the mode font; hover is a quiet fill, never blue.      |
| Theme                             | Light and dark: the header strip matches the page background.                          |
| Tabs (areas with them)            | Same look as the backoffice; none on detail screens; no empty band above.              |

Write it to `docs/qa/navigation/<date>/<area>.md` with desktop and 320px screenshots, in the format
of the existing QA notes (scenario table, what was not tested, Nielsen severities).

### 6.3 Manual walk-through (the developer, before merging)

One journey per role on the integrated environment: student (course → section → challenge →
attempt → back), teacher (course → settings → calibration tab → rubric editor → back to the same
tab), admin (AI consumption → domain → back keeps the period). Any "how do I get out of here?"
moment is a bug.

## 7. Out of scope

- `src/app/features/roadmap/**`: own visual language, excluded by the UI standardization skill.
- `src/app/features/auth/**`: no shell, no top bar; keeps its "back to login".
- The top bar overlap of the organization logo (`organizationLogoEnabled`, commit `ea622cf0d`): a
  separate `fix/` for its owner.
- The scale of the screens (content that looks too big): separate work, per screen.

## 8. Kit issues to open (`npm run ui-kit:issue`)

1. **K15 `GenericPageHeader`**: title, subtitle, level, back link (`link` + `queryParams`), `[actions]`
   and `[meta]` slots, optional sticky. Then `<app-page>` becomes a thin wrapper.
2. **`GenericBackLink` `queryParams`**: so `<app-back-link>` can be replaced.
3. **`GenericNavTabs` in-app routes**: `routerLink` + `queryParams` per item and the active state, so
   `<app-route-tabs>` becomes a thin wrapper.

Reference the issue numbers in the `TODO(ui-kit#N)` comments.

## 9. Acceptance

- Every in-scope, non-FULLBLEED screen starts with `<app-page>`; exactly one `h1` per screen.
- Every inner screen shows a back link in the same place, naming its destination; section homes show
  none.
- `check-back-links.mjs` allow-list is empty at the end of phase 1.
- No empty band above detail screens of the backoffice.
- Keyboard: the back link is the first focusable element of the content; visible focus.
- 200% zoom / 320px: the header wraps and does not stick; no horizontal scroll.
- `npm run verify` and the touched specs pass.

## 10. Screens per area

### A — admin (34)

- `admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts`
- `admin/pages/user-create-page/user-create-page.component.ts`
- `admin/pages/user-role-page/user-role-page.component.ts`
- `admin/pages/users-list-page/users-list-page.component.ts`
- `admin/pages/whitelist-admin-page/whitelist-admin-page.component.ts`
- `admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.ts`
- `admin/slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component.ts`
- `admin/slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component.ts` · back-link · crumbs
- `admin/slices/07-admin-dashboard-shell/admin-dashboard-home.component.ts`
- `admin/slices/08-resilience-error-api/backoffice-shell.component.ts` · tabs · LAYOUT · crumbs
- `admin/slices/09-llm-providers/pages/llm-providers-page/llm-providers-page.component.ts`
- `admin/slices/10-llm-models/pages/llm-models-page/llm-models-page.component.ts`
- `admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component.ts`
- `admin/slices/12-golden-set-cases/pages/golden-set-case-page/golden-set-case-page.component.ts` · back-link
- `admin/slices/12-golden-set-cases/pages/golden-set-cases-page/golden-set-cases-page.component.ts`
- `admin/slices/12-golden-set-cases/pages/golden-set-version-page/golden-set-version-page.component.ts` · back-link
- `admin/slices/12-golden-set-profile/pages/golden-set-profile-page/golden-set-profile-page.component.ts`
- `admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.ts`
- `admin/slices/14-alerts/pages/alerts-page/alerts-page.component.ts` · tabs
- `admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.ts` · tabs
- `admin/slices/15-report-builder/pages/report-builder-page/report-builder-page.component.ts` · tabs
- `admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.ts`
- `admin/slices/17-ai-consumption/pages/ai-consumption-summary/ai-consumption-summary.component.ts`
- `admin/slices/17-ai-consumption/pages/ai-consumption-systems-page/ai-consumption-systems-page.component.ts`
- `admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.ts`
- `admin/slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.ts` · tabs
- `admin/slices/17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component.ts`
- `admin/slices/17-ai-consumption/pages/domain-detail-page/domain-detail-page.component.ts` · back-link
- `admin/slices/17-ai-consumption/pages/domains-ranking-page/domains-ranking-page.component.ts`
- `admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.ts`
- `admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.ts`
- `admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.ts` · tabs
- `admin/slices/21-rubric-templates/pages/rubric-template-editor-page/rubric-template-editor-page.component.ts` · back-link
- `admin/slices/21-rubric-templates/pages/rubric-templates-page/rubric-templates-page.component.ts`

### B — courses (31)

- `courses/pages/access-denied-page/access-denied-page.component.ts`
- `courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts`
- `courses/pages/attendance/attendance-layout-page/attendance-layout-page.component.ts` · tabs · LAYOUT
- `courses/pages/attendance/attendance-manual-page/attendance-manual-page.component.ts`
- `courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts` · tabs
- `courses/pages/attendance/attendance-ranking-page/attendance-ranking-page.component.ts`
- `courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts`
- `courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts`
- `courses/pages/attendance/attendance-start-page/attendance-start-page.component.ts`
- `courses/pages/attendance/attendance-student-layout-page/attendance-student-layout-page.component.ts` · LAYOUT
- `courses/pages/attendance/attendance-student-page/attendance-student-page.component.ts`
- `courses/pages/cohort-ai-consumption-page/cohort-ai-consumption-page.component.ts`
- `courses/pages/cohort-ai-settings-page/cohort-ai-settings-page.component.ts` · tabs
- `courses/pages/cohort-attempts-page/cohort-attempts-page.component.ts`
- `courses/pages/cohort-general-page/cohort-general-page.component.ts`
- `courses/pages/cohort-grades-page/cohort-grades-page.component.ts`
- `courses/pages/cohort-groups-page/cohort-groups-page.component.ts`
- `courses/pages/cohort-invitations-page/cohort-invitations-page.component.ts`
- `courses/pages/cohort-layout-page/cohort-layout-page.component.ts` · LAYOUT · crumbs
- `courses/pages/cohort-parameters-page/cohort-parameters-page.component.ts`
- `courses/pages/cohort-participants-page/cohort-participants-page.component.ts` · tabs
- `courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts` · crumbs
- `courses/pages/cohort-settings-page/cohort-settings-page.component.ts`
- `courses/pages/content-preview-page/content-preview-page.component.ts` · back-link
- `courses/pages/course-html-page-view-page/course-html-page-view-page.component.ts` · back-link
- `courses/pages/course-list-page/course-list-page.component.ts` · tabs
- `courses/pages/section-html-page-editor-page/section-html-page-editor-page.component.ts` · back-link
- `courses/pages/section-settings-page/section-settings-page.component.ts` · crumbs
- `courses/pages/student-progress-page/student-progress-page.component.ts`
- `courses/pages/survey-list-page/survey-list-page.component.ts`
- `courses/pages/survey-respond-page/survey-respond-page.component.ts`

### C — challenges (27)

- `challenges/pages/challenge-create-page/challenge-create-page.component.ts`
- `challenges/pages/challenge-detail-page/challenge-detail-page.component.ts`
- `challenges/pages/challenge-library-page/challenge-library-page.component.ts`
- `challenges/pages/challenge-list-page/challenge-list-page.component.ts`
- `challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.ts`
- `challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.ts`
- `challenges/pages/my-attempts-page/my-attempts-page.component.ts`
- `challenges/pages/submission-tracking-page/submission-tracking-page.component.ts` · back-link
- `challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-panel-page.component.ts` · back-link · tabs
- `challenges/practical-challenges/pages/attempt-preparing-page/attempt-preparing-page.component.ts`
- `challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts`
- `challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts`
- `challenges/practical-challenges/pages/sokoban-play-page/sokoban-play-page.component.ts`
- `challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts` · tabs
- `challenges/practical-review/pages/practical-review-page/practical-review-page.component.ts` · back-link · tabs
- `challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts`
- `challenges/theoretical-challenges/pages/attempt-review-page/attempt-review-page.component.ts` · back-link
- `challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.ts`
- `challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts` · tabs
- `challenges/theoretical-challenges/pages/integrity-review-detail-page/integrity-review-detail-page.component.ts`
- `challenges/theoretical-challenges/pages/integrity-review-page/integrity-review-page.component.ts`
- `challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts`
- `challenges/theoretical-challenges/pages/my-quizzes-page/my-quizzes-page.component.ts`
- `challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.ts`
- `challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts` · tabs
- `challenges/theoretical-challenges/pages/quiz-preview-page/quiz-preview-page.component.ts`
- `challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts`

### D — marketplace + accounting (21)

- `accounting/pages/accounting-page/accounting-page.component.ts` · back-link · crumbs
- `marketplace/pages/auction-detail-manage-page/auction-detail-manage-page.component.ts` · back-link
- `marketplace/pages/auction-form-page/auction-form-page.component.ts`
- `marketplace/pages/auctions-manage-page/auctions-manage-page.component.ts`
- `marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts`
- `marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts`
- `marketplace/pages/catalog-page/catalog-page.component.ts` · FULLBLEED
- `marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts`
- `marketplace/pages/course-goals-student-page/course-goals-student-page.component.ts` · FULLBLEED
- `marketplace/pages/course-inventory-page/course-inventory-page.component.ts`
- `marketplace/pages/course-market-coming-soon-page/course-market-coming-soon-page.component.ts` · FULLBLEED
- `marketplace/pages/edit-goal-page/edit-goal-page.component.ts` · back-link
- `marketplace/pages/edit-offer-page/edit-offer-page.component.ts`
- `marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts` · back-link
- `marketplace/pages/goal-detail-student-page/goal-detail-student-page.component.ts` · FULLBLEED
- `marketplace/pages/market-dashboard-page/market-dashboard-page.component.ts` · FULLBLEED
- `marketplace/pages/offer-detail-page/offer-detail-page.component.ts`
- `marketplace/pages/publish-goal-page/publish-goal-page.component.ts` · back-link
- `marketplace/pages/publish-offer-page/publish-offer-page.component.ts`
- `marketplace/pages/sales-summary-page/sales-summary-page.component.ts`
- `marketplace/pages/student-orders-page/student-orders-page.component.ts` · FULLBLEED

### E — the rest (38)

- `community/pages/community-access-denied-page/community-access-denied-page.component.ts`
- `community/pages/community-page/community-page.component.ts`
- `community/pages/moderation-page/moderation-page.component.ts` · tabs
- `community/pages/moderators-page/moderators-page.component.ts`
- `community/pages/post-editor-page/post-editor-page.component.ts` · back-link
- `community/pages/thread-page/thread-page.component.ts` · crumbs
- `course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.ts`
- `course-calibration/pages/calibration-history-page/calibration-history-page.component.ts`
- `course-calibration/pages/calibration-run-page/calibration-run-page.component.ts` · back-link
- `course-calibration/pages/calibration-wizard-page/calibration-wizard-page.component.ts`
- `course-calibration/pages/challenge-rubric-overlay-editor-page/challenge-rubric-overlay-editor-page.component.ts` · back-link
- `course-calibration/pages/challenge-rubric-overlays-page/challenge-rubric-overlays-page.component.ts` · back-link
- `course-calibration/pages/course-calibration-page/course-calibration-page.component.ts` · tabs
- `course-calibration/pages/golden-set-case-page/golden-set-case-page.component.ts`
- `course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.ts` · back-link
- `course-calibration/pages/presets-page/presets-page.component.ts` · back-link
- `course-calibration/pages/rubric-editor-page/rubric-editor-page.component.ts` · back-link
- `course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.ts`
- `course-calibration/pages/rubric-packs-page/rubric-packs-page.component.ts` · back-link
- `course-calibration/pages/shadow-runs-page/shadow-runs-page.component.ts`
- `course-calibration/pages/skill-catalog-page/skill-catalog-page.component.ts`
- `dashboard/pages/dashboard-page/dashboard-page.component.ts`
- `harbor/pages/harbor-page/harbor-page.component.ts` · back-link
- `ia-governance/pages/course-calibration-page/course-calibration-page.component.ts`
- `ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts`
- `notifications/pages/notifications-page/notifications-page.component.ts` · tabs
- `onboarding/pages/avatar-selection-page/avatar-selection-page.component.ts`
- `onboarding/pages/git-link-callback-page/git-link-callback-page.component.ts`
- `onboarding/pages/github-link-page/github-link-page.component.ts`
- `onboarding/pages/guided-tour-page/guided-tour-page.component.ts`
- `profile/pages/active-sessions-page/active-sessions-page.component.ts` · back-link
- `profile/pages/ai-keys-page/ai-keys-page.component.ts`
- `profile/pages/profile-page/profile-page.component.ts` · tabs
- `profile/pages/public-profile-page/public-profile-page.component.ts` · crumbs
- `profile/pages/whitelist-request-page/whitelist-request-page.component.ts`
- `ranking/pages/ranking-page/ranking-page.component.ts` · crumbs
- `surveys/pages/survey-list-page/survey-list-page.component.ts`
- `surveys/pages/survey-respond-page/survey-respond-page.component.ts`
