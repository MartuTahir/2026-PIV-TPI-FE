---
name: design
description: Mandatory rules for any UI work in the TPI 2026 frontend — new screens, restyles, components, forms, modals, dashboards. Requires the Impeccable skill, enforces accessibility (WCAG 2.2 AA — color blindness, screen readers, keyboard navigation, ARIA) and mandates consuming every generic component from `@2026-p4-fe/ui`, opening a GitHub issue on the UI kit when one is missing.
---

# Design & Accessibility Skill — TPI 2026 Frontend

Use this skill **before touching any template (`.html`), component stylesheet (`.css`) or presentational component (`ui/`)**. It complements `AGENTS.md`; when both apply, the stricter rule wins.

The three pillars, in order:

1. **Impeccable** drives the design process.
2. **`@2026-p4-fe/ui`** provides every generic component — never rebuild one.
3. **Accessibility (WCAG 2.2 AA)** is a release criterion, not a nice-to-have.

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

Components available in `v0.5.0` (full API in `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts`):

| Area                   | Components                                                                                                                                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actions                | `GenericButton`, `GenericIconButton`, `GenericImportButton`, `GenericDropdown`, `GenericSegmented`, `GenericViewToggle`, `GenericBackLink`                                                                                                |
| Forms                  | `GenericInput`, `GenericTextarea`, `GenericSelect`, `GenericCombobox`, `GenericSearchField`, `GenericCheckbox`, `GenericRadioGroup`, `GenericSwitch`, `GenericOptionCards`, `GenericMultipleChoice`, `GenericSurvey`, `GenericStarRating` |
| Layout & nav           | `GenericNavbar`, `GenericFooter`, `GenericBreadcrumb`, `GenericTabs`, `GenericStepper`, `GenericPagination`, `GenericDrawer`, `GenericDisclosure`, `GenericDashboard`, `GenericCard`, `GenericTypeCard`                                   |
| Overlays & feedback    | `GenericModal`, `GenericCourseModal`, `GenericFileModal`, `GenericToast`, `GenericTooltip`, `GenericCallout`, `GenericStatusIcon`, `GenericSpinner`, `GenericSkeleton`, `GenericProgress`, `GenericEmptyState`                            |
| Typography & media     | `GenericTitle`, `GenericSubtitle`, `GenericText`, `GenericIcon`, `GenericAvatar`, `GenericCodeBlock`, `GenericMathBlock`, `GenericChart`, `GenericChat`, `GenericStat`                                                                    |
| Tables                 | `GenericTable`, `GenericTableCell`, `GenericCellName`                                                                                                                                                                                     |
| Badges                 | `GenericBadge`, `GenericLevelBadge`, `GenericGradeBadge`, `GenericCourseStatusBadge`, `GenericCourseMetaBadges`, `GenericActivityKindBadge`, `GenericActivityStatusBadge`, `GenericBadgeShowcase`, `GenericInsigniaIcon`                  |
| Gamification & economy | `GenericXpBar`, `GenericCoinCounter`, `GenericCoinDelta`, `GenericWallet`, `GenericStreakFlame`, `GenericCountdownTimer`, `GenericOfferCard`, `GenericItemIcon`, `GenericItemSlot`, `GenericItemTile`                                     |
| Learning               | `GenericCourseOutline`, `GenericLessonHeader`, `GenericRubricPanel`                                                                                                                                                                       |

The theme also ships the shell classes of the mock in `kit.css` (`tpi-rail-item`, `tpi-topbar`, `tpi-icon-btn`, `tpi-initials`, `tpi-btn`...). Use them only where no `Generic*` component covers the need (e.g. a router link styled as a button), and open an issue for the missing component.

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
5. **Accessibility requirements** — role, accessible name, keyboard interaction, focus management, ARIA attributes (see §3).
6. **Why existing components don't cover it.**

While the issue is open, compose the closest existing `Generic*` components in the feature's `ui/` folder and leave a reference to the issue (`// TODO(ui-kit#123): replace with GenericXxx`). Do not build a polished one-off copy that will drift from the library.

---

## 3. Accessibility rules (WCAG 2.2 AA)

The platform is used by students with diverse abilities. Every screen must be fully usable **with only a keyboard, with a screen reader, without perceiving color, and at 200% zoom**. `angular.configs.templateAccessibility` is already enabled in `eslint.config.mjs`; lint passing is the floor, not the goal.

### 3.1 Semantics and structure

- Native elements first: `<button>` for actions, `<a href>`/`routerLink` for navigation, `<label>`/`<input>` for forms, `<table>` for tabular data. Never `<div (click)>`.
- Landmarks on every page: `<header>`, `<nav>`, `<main>` (exactly one), `<footer>`; `<aside>`/`<section aria-labelledby>` where appropriate.
- Exactly one `<h1>` per page and a logical heading order (no skipped levels). Headings describe content, not styling — use `GenericTitle`/`GenericSubtitle` with the correct level.
- Lists of things are `<ul>`/`<ol>`; groups of related controls use `<fieldset>` + `<legend>`.
- `<html lang>` must reflect the active language (`es-AR` / `en`) when the language switcher changes it.
- Each route sets a descriptive `title` (`Route.title` / `TitleStrategy`), translated through `core/i18n`.

### 3.2 Keyboard navigation (tabbing)

- **Everything interactive is reachable and operable with the keyboard**: `Tab` / `Shift+Tab` to move, `Enter` / `Space` to activate, `Esc` to close.
- Tab order follows visual reading order. **Never use `tabindex` > 0.** Use `tabindex="0"` only on custom widgets with a proper role, and `tabindex="-1"` only for programmatic focus targets.
- **Visible focus always**: style `:focus-visible` with a high-contrast outline (≥ 3:1 against the background, ≥ 2px). Never `outline: none` without a replacement.
- Provide a **"Skip to main content"** link as the first focusable element of the shell.
- **Modals and drawers**: move focus inside on open, trap focus while open (`cdkTrapFocus` from `@angular/cdk/a11y`), close with `Esc`, and **return focus to the trigger** on close.
- Composite widgets (tabs, menus, radio groups, listboxes, steppers) follow the [WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/) keyboard pattern — one tab stop, arrow keys inside (`ListKeyManager` / `FocusKeyManager` from the CDK).
- On route change, move focus to the page `<h1>` or `<main>` so keyboard and screen reader users start at the new content.
- No keyboard traps, and no functionality only available on hover or drag (provide a keyboard alternative, e.g. for drag-and-drop in the roadmap or code editor).

### 3.3 Screen readers and ARIA

- **First rule of ARIA**: don't use ARIA if a native element does the job. Bad ARIA is worse than none.
- **Every interactive element has an accessible name.** Icon-only buttons (close, edit, delete, menu) need `aria-label` — always translated: `[attr.aria-label]="'common.actions.close' | t"`.
- Decorative icons and images: `aria-hidden="true"` / `alt=""`. Informative images: meaningful `alt`. Charts (`GenericChart`) and the 3D roadmap need a text alternative (summary or data table).
- Expose state, not just visuals: `aria-expanded` + `aria-controls` (dropdowns, accordions, drawers), `aria-selected` (tabs), `aria-current="page"` (active nav item), `aria-pressed` (toggles), `aria-disabled` when a control must stay focusable.
- **Dynamic content is announced**: toasts, form submission results, loading completion and errors use a live region (`aria-live="polite"`, `role="alert"` only for urgent errors) or `LiveAnnouncer` from the CDK. Loading containers set `aria-busy="true"`; `GenericSpinner` must have a text label.
- `GenericCountdownTimer`: don't announce every second — announce meaningful thresholds (e.g. 5 min, 1 min left) and warn before time runs out.
- Tables have `<th scope>` headers and a caption or `aria-label`.

### 3.4 Color blindness and visual perception

- **Never convey information by color alone.** Status, grades, correct/incorrect answers, risk badges (P90/P10), difficulty, activity status and chart series must also carry **text, an icon, a shape or a pattern**.
- Avoid relying on red/green (or blue/purple) pairs to distinguish meaning; if the palette requires them, add a secondary cue.
- **Contrast** (in both light and dark themes): body text ≥ **4.5:1**, large text (≥ 24px or ≥ 18.66px bold) ≥ **3:1**, UI components, borders of inputs and focus indicators ≥ **3:1**. Placeholder and disabled-but-meaningful text also count.
- Links inside text are distinguishable without color (underline).
- Test with Chrome DevTools → _Rendering_ → **Emulate vision deficiencies** (protanopia, deuteranopia, tritanopia, achromatopsia) on every new screen.

### 3.5 Zoom, reflow and sizing

- Usable at **200% zoom** and reflows to a **320px-wide** viewport without horizontal scrolling (except code blocks, tables and the editor).
- Use `rem`/`em` for font sizes and spacing; never fixed heights that clip text. Respect user text-spacing overrides.
- **Target size ≥ 24×24 CSS px** (WCAG 2.2); aim for 44×44 on touch-first controls.

### 3.6 Motion and animation

- Respect `prefers-reduced-motion: reduce`: disable or reduce non-essential animations (XP bar fills, streak flame, confetti, 3D camera moves in the roadmap, parallax, auto-scrolling).
- Nothing flashes more than 3 times per second. Auto-playing motion longer than 5s needs a pause control.

### 3.7 Forms

- Every field has a visible `<label>` (placeholder is never the label). Required fields are indicated in text, not only with `*` or color.
- Errors: shown in text next to the field, linked with `aria-describedby`, field marked `aria-invalid="true"`, and focus moves to the first invalid field on submit. Error messages say how to fix the problem.
- Use the correct `type` and `autocomplete` (`email`, `current-password`, `new-password`, `given-name`...).
- Don't clear the user's input on error; don't submit or navigate on focus/change alone.

### 3.8 Internationalization

- All visible text **and** all accessible names (`aria-label`, `alt`, `title`, live announcements) go through `core/i18n` (`t` pipe / `I18nPort`), with keys in both `es.json` and `en.json`.

---

## 4. Definition of Done for UI changes

Before opening (or marking ready) a PR that changes UI, verify and mention in the PR description:

- [ ] Only `@2026-p4-fe/ui` components and tokens used; any gap has a UI-kit issue linked in the PR.
- [ ] `/impeccable audit` run on the changed screens; findings fixed or justified.
- [ ] **Keyboard-only pass**: every action reachable with `Tab`, visible focus, logical order, modals trap and restore focus, `Esc` closes overlays.
- [ ] **Screen reader pass** (NVDA on Windows, VoiceOver on macOS): names, roles, states and announcements make sense.
- [ ] **Vision deficiency emulation** checked; no information by color alone; contrast meets AA in light and dark themes.
- [ ] **200% zoom / 320px** reflow checked.
- [ ] `prefers-reduced-motion` respected.
- [ ] Lighthouse or axe DevTools accessibility check with no serious/critical issues.
- [ ] `npm run lint:all` passes (includes template accessibility rules).
