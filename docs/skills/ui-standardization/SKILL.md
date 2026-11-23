---
name: ui-standardization
description: Execute a UI standardization task from the plans A, B1, B2 and B3 (task IDs like T-06, CO-11, CC-01, MK-02, AU-01, CH-05, AD-06, PR-04, CL-02, NO-01, CHT-01, IG-01, AC-01, AS-01) or bring any screen in line with the "one way per problem" UI standard of the audit in `docs/audits/ui-standardization/`. Fixes the exact parameters every swap must use: `@2026-p4-fe/ui` component per problem, variants, sizes and tones, page size 10/12, pagination labels, loading/empty/error states, confirmations, status-tone map, tabs and back links. Use it whenever someone says "estandarizar", "estandarización", "plan A/B", a task ID from those plans, "pasar a GenericX", legacy tones (`cyan`, `magenta`, `green`, `red`, `solid`), `GenericBackLink [href]`, hand-made confirmations or "align this screen with the kit", even if they do not name the skill. Never applies to the roadmap feature (`src/app/features/roadmap/**`, route `/roadmap`, tasks RM-01 and RM-03 to RM-08): skip it.
---

# UI standardization (plans A, B1, B2, B3)

Complements [`docs/design/SKILL.md`](../../design/SKILL.md), [`accessibility`](../accessibility/SKILL.md),
[`list-views`](../list-views/SKILL.md) and [`overlays-and-disclosure`](../overlays-and-disclosure/SKILL.md).

## Precedence

One order, the same as `docs/design/SKILL.md`: `AGENTS.md` > accessibility > this skill > the other
companion skills (`list-views`, `overlays-and-disclosure`, `ui-review/rules.md`) > Impeccable.

- This skill wins over the other companion skills: it carries the decisions of the audit's section
  0.3 (items per page, drawers, confirmation modal, view toggle), which those files have not absorbed
  yet (task T-01).
- This skill never overrides `AGENTS.md`. Where they still disagree, follow `AGENTS.md` and say in the
  PR that the standard is pending T-01. Today that is one case: **Backoffice lists** (`AGENTS.md`,
  "Design & UI Skills", the item that names LLM providers as the reference) keep about 6 cards / 8
  rows per page and a `GenericDrawer` for add-flows and row details. Everywhere else, 10/12 per page
  and no new drawers apply.

The goal is **one way per problem**: when two kit components could solve something, use the one named
in [`references/standards.md`](references/standards.md), with the inputs and defaults it fixes. Most screens
already use the right component; the work is usually fixing inputs, variants and tones, not rewriting.

## Excluded: the roadmap

The roadmap (`src/app/features/roadmap/**`, route `/roadmap`) is out of this skill entirely. It is a
3D world and map editor with its own visual language, and none of these standards apply to it.

- Do not edit, audit or report anything under `src/app/features/roadmap/`, even when a rule here
  would match it.
- Plan tasks RM-01 and RM-03 to RM-08 belong to the roadmap: if asked for one, say it is excluded
  from this skill and work only from the person's own instructions. RM-02 and RM-09 (ranking) and
  RM-10 (harbor) share the prefix but are other features and stay in scope.
- Cross-cutting tasks (T-13, T-14, T-18, a harness rule, a search-and-replace of legacy tones) skip
  every file under `src/app/features/roadmap/`. Leave roadmap components embedded in other screens as
  they are.

## Scope: visual and component only

A standardization task changes markup and styles: swap hand-made markup for a `Generic*` component,
fix variants, tones, sizes and accessible names, fix layout and spacing, and add the inputs each swap
needs. Many plan tasks also list logic parts. Leave these out unless the person asks for them
explicitly, and say which parts you skipped:

- server-side search or pagination, page/filter state in the URL, debounce
- error and toast routing (`SKIP_ERROR_TOAST`, removing a toast, "one error channel")
- form logic (Signal Forms migration, validation timing, unsaved-changes guards)
- moving a form or wizard out of a modal into a routed page
- deleting dead components with no host
- i18n-only text migrations

The reason: the team split the plans so that visual PRs stay small and reviewable, and logic changes
need their own tests and backend contract. Mixing them blocks the review.

## Workflow for a task

1. **Find the task.** Plans live on the Desktop of the team members as
   `plan-estandarizacion-ui-persona-{A,B1,B2,B3}.md`; the same tasks are in section 3 of
   `docs/audits/ui-standardization/README.md`. Read the task line, its size, priority, themes and
   blockers. If the task or the file is in the roadmap, stop here (see "Excluded: the roadmap"). Plan conventions (IDs, sizes, phases, owners) are in
   [`references/plan-conventions.md`](references/plan-conventions.md).
2. **Check the blocker.** "espera T-xx de la persona X" means a shared piece from another person;
   check whether it is already in the code (see the table of shared pieces in plan-conventions).
   "espera kit: Kn" means a missing kit feature: do the parts that do not need it and leave a
   `TODO(ui-kit#N)` only for the part that does ([`references/kit-gaps.md`](references/kit-gaps.md)).
3. **Read the evidence.** The theme numbers point to the audit reports
   (`docs/audits/ui-standardization/NN-*.md`, `NN` = theme). They are large (100 to 280 KB): grep them
   for the file name of the screen instead of reading them whole.
4. **Apply the standard** from [`references/standards.md`](references/standards.md). Verify every
   input you use in `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts`; do not guess inputs.
5. **Self-check** with the detectors in [`references/checks.md`](references/checks.md), then run
   `npm run check:fast` and the tests of the touched feature. Never update a harness baseline upward.
6. **Report and PR.** Branch and PR title carry the task ID (`CO-04`, `AD-02`). List the parts done,
   the parts skipped as out of scope, and the `ui-kit#N` for anything waiting on the kit. Before
   touching shared files (`src/assets/i18n/es.json`, `en.json`, `AGENTS.md`, `docs/design/SKILL.md`,
   harness baselines) say so, because three other people edit them too.

## The parameters that come up in almost every task

The full set with snippets is in [`references/standards.md`](references/standards.md). The ones to have in
mind on every screen:

| Problem         | Standard                                                                                                                                                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page root       | `section.page` (or `app-page` once it exists), no padding, no `max-width`, no `<main>`, `gap: var(--page-gap)`                                                                                                                                                                                                      |
| Title           | `GenericTitle` level 1 (level 2 only under a layout that owns the `h1`)                                                                                                                                                                                                                                             |
| Back            | `<app-page>` (automatic back to parent crumb; `[backLink]` for state/filters), replaces `GenericBackLink [link]`                                                                                                                                                                                                    |
| Navigate        | `<a genericButton routerLink>`, never a `generic-button` that calls `navigate`                                                                                                                                                                                                                                      |
| Items per page  | `PAGE_SIZE` + `[pageSizeOptions]="PAGE_SIZE_OPTIONS.<list\|dense\|cards>"` (10/20/50, 20/50/100, 12/24/48); typed size up to `MAX_PAGE_SIZE` with `allowCustomPageSize` (kit 0.18); `[]` only in drawers/modals/pickers; size change → page 0; pager shown while `total > options[0]`; `common.pagination.*` labels |
| First load      | `GenericPageLoading` (detail/form) or `GenericSkeleton` x page size (list)                                                                                                                                                                                                                                          |
| Button busy     | `[disabled]="saving()"` + label change; no spinner inside                                                                                                                                                                                                                                                           |
| Empty           | `GenericEmptyState`; filtered empty has its own branch with "Limpiar filtros" `ghost sm`                                                                                                                                                                                                                            |
| Load error      | region empty: `app-error-state` (T-11; until then `GenericEmptyState` in `role="alert"`); partial: `GenericCallout tone="danger"`                                                                                                                                                                                   |
| Confirm         | `GenericConfirmModal` (`destructive` when it deletes, revokes, discards)                                                                                                                                                                                                                                            |
| Cancel          | `ghost`, on the left; primary or `danger` on the right                                                                                                                                                                                                                                                              |
| Tones           | only `info`, `success`, `warning`, `danger` (`neutral` in toasts); never `cyan`, `magenta`, `green`, `red`, `solid`                                                                                                                                                                                                 |
| Status badge    | family map: done `success`, running `primary`, attention `gold`, failed `danger` (all `soft`), idle `neutral outline`; `size="sm"`                                                                                                                                                                                  |
| Tabs            | changes the URL: `GenericNavTabs`; switches panels: `GenericTabs`; filters: `GenericSegmented`/`GenericSelect`                                                                                                                                                                                                      |
| Help            | `GenericTooltip` or `app-help-hint`; never the native `title`                                                                                                                                                                                                                                                       |
| Icon button     | `iconOnly` + `ariaLabel` + `<generic-icon>`; never a character (✕ ‹ ›)                                                                                                                                                                                                                                              |
| Accessible name | `label` or `ariaLabel` input; never `aria-label`/`[attr.aria-label]` on a `generic-*` host                                                                                                                                                                                                                          |
| Text            | always through `t`; shared texts under `common.*`                                                                                                                                                                                                                                                                   |
