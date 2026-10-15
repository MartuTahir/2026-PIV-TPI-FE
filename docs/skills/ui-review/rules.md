# ui-review rules

Source of truth for the ui-review audit. Each rule says what it detects, what to use instead,
where the rule comes from and who checks it. Kit names are never written into the rules: the
script reads the installed `@2026-p4-fe/ui` (tokens, components, inputs, allowed values and
`@deprecated` marks) on every run, so a kit release needs no edit here. A rule whose kit
requirement is missing is reported as inactive.

- **Source**: `kit` (component docs and JSDoc of `@2026-p4-fe/ui`), `project` (this repo's docs,
  linked), `a11y` (`docs/skills/accessibility`).
- **Checker**: `harness` (blocking, `npm run lint:all`), `script` (this audit, advice), `human`.
- **Severity**: `suggestion` (change it) or `review` (a person decides).
- **Exceptions**: `ui-kit#N` or `ui-review: <reason>` on the same or the previous line.

## Owned by the harness (blocking, not repeated by the audit)

| Rule         | Detects                                                                                     | Use instead                                           | Source                              |
| ------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------- |
| check:tokens | color, `font-size`, `font-family` literals; unknown `var(--x)`                              | kit tokens                                            | project (`docs/design/SKILL.md` §2) |
| check:ui-kit | native `<button>`, `<table>`, `<select>`, `<input>`, `<textarea>`, `<dialog>`, `<progress>` | the `Generic*` component, or `<button genericButton>` | project (`AGENTS.md` FORBIDDEN #11) |

## Checked by the script

| Id     | Detects                                                    | Use instead                                         | Source                              | Kit requirement                              | Severity   |
| ------ | ---------------------------------------------------------- | --------------------------------------------------- | ----------------------------------- | -------------------------------------------- | ---------- |
| UI-001 | literal `border-radius`                                    | the kit radius tokens                               | project                             | radius token family                          | suggestion |
| UI-002 | literal `box-shadow`                                       | the kit shadow tokens                               | project                             | shadow token family                          | suggestion |
| UI-003 | literal padding / margin / gap                             | the closest kit spacing token                       | project                             | spacing token family                         | suggestion |
| UI-004 | `::ng-deep`                                                | style your own wrapper; ask the kit for a variant   | project (`docs/design/SKILL.md` §2) | —                                            | suggestion |
| UI-005 | `outline: none` without `:focus-visible`                   | a visible focus style                               | a11y 1.2                            | —                                            | suggestion |
| UI-006 | animation without `prefers-reduced-motion`                 | a reduced-motion override                           | a11y 1.6                            | —                                            | suggestion |
| UI-010 | `styles` in the component `.ts`                            | the component `.css`                                | project                             | —                                            | suggestion |
| UI-011 | `style="…"` attribute                                      | a class in the component `.css`                     | project                             | —                                            | suggestion |
| UI-020 | an input value the kit marks `@deprecated`                 | the replacement the kit names                       | kit                                 | readable `.d.ts` (components and directives) | suggestion |
| UI-021 | an input the kit marks `@deprecated`                       | remove it (kit note)                                | kit                                 | readable `.d.ts`                             | suggestion |
| UI-022 | an input value outside the component's allowed values      | one of the allowed values                           | kit                                 | readable `.d.ts`                             | suggestion |
| UI-030 | `[loading]` on the kit button when it has no such input    | `[disabled]` + label "Guardando…"                   | kit                                 | button without `loading`                     | suggestion |
| UI-031 | kit button used to navigate, or nested in `<a>`            | `<a genericButton>`                                 | kit                                 | `genericButton` directive                    | suggestion |
| UI-032 | icon-only button without a name                            | `ariaLabel`                                         | kit, a11y 1.3                       | —                                            | suggestion |
| UI-033 | hand-written `tpi-btn` class                               | `genericButton` directive                           | project (`CLAUDE.md`)               | —                                            | suggestion |
| UI-034 | `danger` on a non-destructive label                        | `secondary`                                         | project                             | button variant `danger`                      | review     |
| UI-035 | more than one primary button in a template                 | one primary per region                              | project (Nielsen #8)                | button variant `primary`                     | review     |
| UI-040 | form field without `label`                                 | `label` (or `aria-label`)                           | a11y 1.7                            | a kit component with `label` and a value     | suggestion |
| UI-041 | modal or drawer without `title`                            | `title`                                             | a11y 1.2                            | overlay has a `title` input                  | suggestion |
| UI-042 | table without caption                                      | `caption`                                           | a11y 1.3                            | table has a `caption` input                  | suggestion |
| UI-043 | `filterable: true` table columns                           | filters in the page bar                             | project                             | —                                            | suggestion |
| UI-044 | hand-made actions column                                   | the table's row actions menu                        | kit                                 | table has an `actions` input                 | suggestion |
| UI-045 | native `type="time"` / `datetime-local`                    | the kit time fields                                 | kit                                 | a kit time field                             | suggestion |
| UI-046 | modal `lg` / `xl` or with 4+ fields                        | `sm` / `md`; drawer or page for forms               | project (decision 1)                | —                                            | review     |
| UI-050 | hand-made pagination                                       | the kit pagination, centered                        | project (`list-views`)              | pagination component                         | suggestion |
| UI-051 | hand-made "← Volver"                                       | the kit back link or breadcrumb                     | project                             | back-link component                          | suggestion |
| UI-052 | `<details>`                                                | the kit disclosure                                  | project (`overlays-and-disclosure`) | disclosure component                         | suggestion |
| UI-053 | hand-made progress bar                                     | the kit progress                                    | project                             | progress component                           | suggestion |
| UI-054 | hand-made stepper                                          | the kit stepper                                     | project                             | stepper component                            | suggestion |
| UI-055 | initials built by hand                                     | the kit avatar                                      | project                             | avatar component                             | suggestion |
| UI-056 | inline `<svg>`                                             | the kit icon (ask the kit for a missing one)        | project                             | icon component                               | suggestion |
| UI-057 | a character used as an icon                                | the kit icon                                        | project, a11y 1.3                   | icon component                               | suggestion |
| UI-058 | `title` as help on a native element                        | the kit tooltip                                     | a11y 2.2                            | tooltip component                            | suggestion |
| UI-059 | `confirm()` / `alert()`                                    | inline confirmation with two buttons                | project (`AGENTS.md`)               | —                                            | suggestion |
| UI-060 | page-level spinner                                         | the kit skeleton, or a disabled button "Guardando…" | project (`list-views` §3)           | skeleton; spinner size `sm`                  | suggestion |
| UI-070 | list page without a view toggle                            | the kit view toggle                                 | project (`list-views` §1)           | view-toggle component                        | review     |
| UI-071 | list page without a centered block                         | `max-width: 75rem; margin-inline: auto`             | project                             | —                                            | review     |
| UI-072 | list page without loading / empty / error states           | kit skeleton + empty state                          | project (`list-views` §3)           | skeleton and empty-state                     | review     |
| UI-073 | items per page other than 10 / 12 / 20                     | `[10, 12, 20]` or a subset                          | kit (pagination docs), decision 3   | —                                            | suggestion |
| UI-080 | fixed text in a template                                   | the `t` pipe                                        | project (`AGENTS.md` #12)           | —                                            | suggestion |
| UI-081 | fixed `aria-label`, `alt`, `placeholder`, `title`, `label` | a bound translated value                            | a11y 1.8                            | —                                            | suggestion |

## Human review

| Id   | Check                                                                                                                                        |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| H-01 | Each modal is justified (confirm or decide); forms and details go in a drawer or a page                                                      |
| H-02 | One primary action per region                                                                                                                |
| H-03 | Errors: a field or screen-load error in a danger callout next to what failed; a one-off action failure in a danger toast                     |
| H-04 | Error copy says what happened and how to continue                                                                                            |
| H-05 | Color is never the only signal (status, grade, difficulty)                                                                                   |
| H-06 | Cards keep the same layout in arcade and sober; in arcade they are square with `tpi-card tpi-studs`; the course color only on the top border |
| H-07 | Hand-built listing cards that could be the kit's card component                                                                              |
| H-08 | Same data and actions in the cards and the list view                                                                                         |
| H-09 | Usable with a keyboard: visible focus, logical order, Esc closes overlays                                                                    |
| H-10 | Works on a phone (320 px, no horizontal scroll) and at 200 % zoom                                                                            |

## Decisions (where the kit and the repo docs disagreed, 2026-10-15)

1. **Modal size.** The kit offers `sm` to `xl`; the project uses modals only to confirm or for a
   blocking decision, at `sm` or `md`. `lg` / `xl` or 4+ fields is flagged for review (UI-046).
2. **Toast or callout for errors.** The kit allows both. A field or screen-load error goes in a
   `danger` callout next to what failed; a one-off action failure (403, network) is a `danger`
   toast (PR #506). `toast.error` alone is not flagged (H-03).
3. **Items per page.** Follow the kit: 10, 12 or 20 (UI-073).
4. **Primary button.** The kit is silent; the project keeps one primary per region, counted by the
   script and decided by a person (UI-035, H-02).

## Excluded from the audit

Game scenes that keep their own look on purpose: `ui/arcade-walkway/`, `ui/rosco-*`,
`ui/avatar-sprite/`, `roadmap/engine/`, `roadmap/domain/`, `pages/worlds-page/`. The harness still
covers them through its baselines.

## When the kit changes

Nothing to do for new tokens, components, allowed values or `@deprecated` marks: the script reads
them from the installed kit, on components and on directives such as `genericButton`.

Some rules are about one kit component (the button, the modal, the table, the spinner) and name
it, and a few rely on one of its values (`danger`, `primary`, `sm`). If a release renames that
component or drops that value, the rule reports itself inactive (with the reason) or finds nothing;
it never misfires. Kit components are recognised by the kit's `generic-` selector prefix.

Edit this file (and `scripts/rules.mjs`) only when the team adopts a new project rule or when a
rule above goes inactive after a kit release. If the kit renames something without a
`@deprecated` mark, report it to the kit (`npm run ui-kit:issue`). The kit does not mark
deprecated tokens (`--font-arcade`, `--color-*`) in its CSS, so the audit cannot flag them; once
the kit removes them, the harness `unknown-token` check does.
