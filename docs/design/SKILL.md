---
name: design
description: Entry point for any UI work in the TPI 2026 frontend — requires Impeccable, mandates consuming every generic component from `@2026-p4-fe/ui` (opening a UI-kit issue when one is missing) and routes to the companion skills in `docs/skills` (accessibility/WCAG 2.2 AA/keyboard focus/screen readers, Nielsen heuristics, overlays & disclosure, list views).
---

# Design Skill — TPI 2026 Frontend

Use this skill **before touching any template (`.html`), component stylesheet (`.css`) or presentational component (`ui/`)**. It complements `AGENTS.md`. Priority order when rules conflict, here and across the companion skills: see §3.

The pillars, in order:

1. **Impeccable** drives the design process.
2. **`@2026-p4-fe/ui`** provides every generic component — never rebuild one.
3. **Accessibility (WCAG 2.2 AA)** and **Nielsen’s heuristics** are release criteria, not nice-to-haves — see the companion skills in §3.

---

## 1. Impeccable (required)

[Impeccable](https://github.com/pbakaus/impeccable) ([docs](https://impeccable.style/docs/)) is the design skill every agent must use for UI work in this repo.

### Install / update

```bash
npx impeccable install   # detects your harness (Claude Code, Cursor, Codex, Copilot...) and installs the skill
npx impeccable update    # run it when the skill reports UPDATE_AVAILABLE
```

Manual install for Claude Code (from a clone of the Impeccable repo): `cp -r dist/claude-code/.claude your-project/` (project) or `cp -r dist/claude-code/.claude/* ~/.claude/` (global).

### How to use it here

- Product context lives in [`PRODUCT.md`](../../PRODUCT.md) at the repo root; Impeccable loads it automatically. Keep it up to date when the product brief changes.
- Pick the command that matches the task: `shape` (new screen), `audit` / `critique` (review), `polish` (final pass), `harden` (edge, error and empty states), `adapt` (responsive), `clarify` (UX copy).
- **Every UI PR runs `/impeccable audit` on the changed screens** and fixes its accessibility findings before review.
- Impeccable proposes the visual direction, but the **tokens and components of `@2026-p4-fe/ui` are the source of truth**: when Impeccable suggests a new color, radius, shadow or component, map it to an existing token/`Generic*` component or open a UI-kit issue (see §2). Never hardcode a new visual value inside a feature.

---

## 2. Generic components come from `@2026-p4-fe/ui`

All generic, reusable UI (buttons, inputs, badges, cards, modals, tables, tabs, toasts, spinners, empty states, etc.) **must** be imported from the institutional library — single entry point, `Generic*` classes:

```typescript
import { GenericButton, GenericCard, GenericModal } from '@2026-p4-fe/ui';
```

Components available in `v0.7.1` (full API in `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts`):

| Area                   | Components                                                                                                                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Actions                | `GenericButton`, `GenericIconButton`, `GenericImportButton`, `GenericDropdown`, `GenericSegmented`, `GenericViewToggle`, `GenericBackLink`, `GenericButtonStyle` (directive)                                                                                 |
| Forms                  | `GenericInput`, `GenericTextarea`, `GenericSelect`, `GenericCombobox`, `GenericSearchField`, `GenericCheckbox`, `GenericRadioGroup`, `GenericSwitch`, `GenericOptionCards`, `GenericMultipleChoice`, `GenericSurvey`, `GenericStarRating`, `GenericOtpInput` |
| Layout & nav           | `GenericNavbar`, `GenericSidebar`, `GenericAccountMenu`, `GenericFooter`, `GenericBreadcrumb`, `GenericTabs`, `GenericStepper`, `GenericPagination`, `GenericDrawer`, `GenericDisclosure`, `GenericDashboard`, `GenericCard`, `GenericTypeCard`              |
| Overlays & feedback    | `GenericModal`, `GenericConfirmModal`, `GenericCourseModal`, `GenericFileModal`, `GenericToast`, `GenericTooltip`, `GenericCallout`, `GenericStatusIcon`, `GenericSpinner`, `GenericSkeleton`, `GenericProgress`, `GenericEmptyState`                        |
| Typography & media     | `GenericTitle`, `GenericSubtitle`, `GenericText`, `GenericIcon`, `GenericAvatar`, `GenericCodeBlock`, `GenericMathBlock`, `GenericChart`, `GenericChat`, `GenericStat`                                                                                       |
| Tables                 | `GenericTable`, `GenericTableCell`, `GenericCellName`                                                                                                                                                                                                        |
| Badges                 | `GenericBadge`, `GenericLevelBadge`, `GenericGradeBadge`, `GenericCourseStatusBadge`, `GenericCourseMetaBadges`, `GenericActivityKindBadge`, `GenericActivityStatusBadge`, `GenericBadgeShowcase`, `GenericInsigniaIcon`                                     |
| Gamification & economy | `GenericXpBar`, `GenericCoinCounter`, `GenericCoinDelta`, `GenericWallet`, `GenericStreakFlame`, `GenericCountdownTimer`, `GenericOfferCard`, `GenericItemIcon`, `GenericItemSlot`, `GenericItemTile`                                                        |
| Learning               | `GenericCourseOutline`, `GenericLessonHeader`, `GenericRubricPanel`                                                                                                                                                                                          |

Notes on the less obvious entries:

- **`GenericButtonStyle`** is a directive (`button[genericButton]`, `a[genericButton]`) that gives a native element the look of a `GenericButton` with the same `variant`, `size`, `iconOnly`, `block` and `destructive` inputs. Use it for navigation: `<a genericButton variant="secondary" routerLink="/my-courses">`. Never nest a `<generic-button>` inside an `<a>` (a link may not contain interactive content). It only styles: a disabled `<button>` uses the native `disabled`; a disabled `<a>` drops its `href`/`routerLink` and sets `aria-disabled="true"`.
- **`GenericInput`** shows/hides passwords with `revealable` (plus `revealLabel`/`hideLabel` for the toggle's accessible name). Do not build a local eye toggle.
- **`GenericOtpInput`** is the one-time code control (one box per digit, paste, arrow keys); do not compose several `GenericInput`s for it.
- **`GenericSidebar`** (navigation rail that becomes a bottom bar on narrow screens) and **`GenericAccountMenu`** (account disclosure with Escape/outside-click dismissal and focus return) cover the app shell.

The theme also ships the shell classes of the mock in `kit.css` (`tpi-rail-item`, `tpi-topbar`, `tpi-icon-btn`, `tpi-initials`, `tpi-btn`...). Use them only where no `Generic*` component covers the need, and open an issue for the missing component. Prefer `GenericSidebar`/`GenericAccountMenu` over `tpi-rail-item` in new shell work, and `genericButton` over hand-written `tpi-btn` classes.

Rules:

- **Always check the library first** (the `.d.ts` above and the [UI kit repo](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT)) before writing any markup that looks generic.
- **Never** create a custom button, badge, spinner, modal, card, table, input, toast, tooltip, tabs, etc. inside `features/`. Feature `ui/` components may only **compose** `Generic*` components with domain data.
- **Styles come from tokens** (`--tpi-*` aliases and `@2026-p4-fe/ui/theme/tokens.css`). No hex/rgb literals, no copied library CSS, no overriding a `Generic*` component's internals with `::ng-deep`.
- If a `Generic*` component is missing a variant, input, or accessibility feature you need, that is also a library gap → open an issue.

### When the component you need does not exist → open an issue

Open an issue on **[2026-P4-FE/2026-PIV-TPI-UI-KIT](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues)** so it can be added to the library. Agents must draft the issue for the developer (or create it with `gh` when they have access and the developer agrees):

```bash
gh issue create --repo 2026-P4-FE/2026-PIV-TPI-UI-KIT \
  --title "feat(ui): add GenericXxx component" \
  --label enhancement \
  --body-file issue.md
```

The issue body must include:

1. **Component / change** — proposed name (`GenericXxx`) or the missing variant/input on an existing one.
2. **Use case** — which feature and screen needs it (link the mock or screenshot).
3. **Proposed API** — `input()`s, `output()`s, content projection slots, variants and sizes aligned with the existing ones (`'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'ghost' | 'quiet' | 'link'`, `'sm' | 'md' | 'lg'`).
4. **States** — default, hover, focus, active, disabled, loading, error, empty.
5. **Accessibility requirements** — role, accessible name, keyboard interaction, focus management, ARIA attributes (see the `accessibility` skill).
6. **Why existing components don't cover it.**

While the issue is open, compose the closest existing `Generic*` components in the feature's `ui/` folder and leave a reference to the issue (`// TODO(ui-kit#123): replace with GenericXxx`). Do not build a polished one-off copy that will drift from the library.

---

## 3. Companion skills (required reading by task)

Detailed rules live in `docs/skills/`. Load the ones that apply **before** touching a template or stylesheet:

| Skill                                                                   | Use it when                                                                                                                                                                                                              |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`accessibility`](../skills/accessibility/SKILL.md)                     | **Always** for UI work — WCAG 2.2 AA: semantics, keyboard, ARIA, color blindness, zoom, motion, forms, i18n.                                                                                                             |
| [`nielsen-heuristics`](../skills/nielsen-heuristics/SKILL.md)           | **Always** for UI work — the 10 heuristics with project rules and a PR checklist.                                                                                                                                        |
| [`overlays-and-disclosure`](../skills/overlays-and-disclosure/SKILL.md) | Before adding a modal/drawer/confirmation, or a dense screen: avoid modals (page → drawer → inline), use `GenericDisclosure`.                                                                                            |
| [`list-views`](../skills/list-views/SKILL.md)                           | Any collection screen: `GenericViewToggle` (cards ↔ list), centered `GenericPagination`, loading/empty/error states.                                                                                                     |
| [`ui-standardization`](../skills/ui-standardization/SKILL.md)           | Any change to an existing screen, and every task of the UI standardization plans (A, B1, B2, B3): one kit component per problem, with fixed variants, tones, sizes and states. Not for the roadmap (`features/roadmap`). |
| [`help-hint`](../skills/help-hint/SKILL.md)                             | Adding the (i) help that defines a concept on a screen: the skill suggests with sources, the person writes each definition.                                                                                              |
| [`ui-review`](../skills/ui-review/SKILL.md)                             | Audit a module or a pull request: kit components, tokens and design rules, one finding per line with what to use instead.                                                                                                |

Priority when rules conflict: `AGENTS.md` > accessibility > these skills > Impeccable suggestions.

---

## 4. Definition of Done for UI changes

Before opening (or marking ready) a PR that changes UI, verify and mention in the PR description:

- [ ] Only `@2026-p4-fe/ui` components and tokens used; any gap has a UI-kit issue linked in the PR.
- [ ] `/impeccable audit` run on the changed screens; findings fixed or justified; Nielsen scores recorded.
- [ ] Accessibility Definition of Done from [`accessibility`](../skills/accessibility/SKILL.md) §3 completed.
- [ ] No new modal unless it fits the exceptions in [`overlays-and-disclosure`](../skills/overlays-and-disclosure/SKILL.md); dense content collapsed with `GenericDisclosure`.
- [ ] List screens have the cards/list toggle and a centered `GenericPagination` ([`list-views`](../skills/list-views/SKILL.md)).
- [ ] `npm run ui:review:pr` run; its suggestions fixed or justified with `ui-review: <reason>`.
- [ ] `npm run lint:all` passes.
