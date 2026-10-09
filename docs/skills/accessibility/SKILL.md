---
name: accessibility
description: WCAG 2.2 AA rules for the TPI 2026 frontend — semantics, keyboard, screen readers/ARIA, color blindness and contrast, zoom/reflow, motion, forms, i18n, plus list/overlay/disclosure specifics. Use before and after touching any template, component stylesheet or presentational component.
---

# Accessibility Skill — TPI 2026 Frontend

Source of truth for accessibility. [`docs/design/SKILL.md`](../../design/SKILL.md) links here; when rules overlap with `AGENTS.md`, the stricter wins. Library components (`@2026-p4-fe/ui`) must be used so their built-in a11y comes for free; a missing a11y feature in a `Generic*` component is a **UI-kit issue**, not a local patch.

## 1. Rules (WCAG 2.2 AA)

The platform is used by students with diverse abilities. Every screen must be fully usable **with only a keyboard, with a screen reader, without perceiving color, and at 200% zoom**. `angular.configs.templateAccessibility` is already enabled in `eslint.config.mjs`; lint passing is the floor, not the goal.

### 1.1 Semantics and structure

- Native elements first: `<button>` for actions, `<a href>`/`routerLink` for navigation, `<label>`/`<input>` for forms, `<table>` for tabular data. Never `<div (click)>`.
- Landmarks on every page: `<header>`, `<nav>`, `<main>` (exactly one), `<footer>`; `<aside>`/`<section aria-labelledby>` where appropriate.
- Exactly one `<h1>` per page and a logical heading order (no skipped levels). Headings describe content, not styling — use `GenericTitle`/`GenericSubtitle` with the correct level.
- Lists of things are `<ul>`/`<ol>`; groups of related controls use `<fieldset>` + `<legend>`.
- `<html lang>` must reflect the active language (`es-AR` / `en`) when the language switcher changes it.
- Each route sets a descriptive `title` (`Route.title` / `TitleStrategy`), translated through `core/i18n`.

### 1.2 Keyboard navigation (tabbing)

- **Everything interactive is reachable and operable with the keyboard**: `Tab` / `Shift+Tab` to move, `Enter` / `Space` to activate, `Esc` to close.
- Tab order follows visual reading order. **Never use `tabindex` > 0.** Use `tabindex="0"` only on custom widgets with a proper role, and `tabindex="-1"` only for programmatic focus targets.
- **Visible focus always**: style `:focus-visible` with a high-contrast outline (≥ 3:1 against the background, ≥ 2px). Never `outline: none` without a replacement.
- Provide a **"Skip to main content"** link as the first focusable element of the shell.
- **Modals and drawers**: move focus inside on open, trap focus while open (`cdkTrapFocus` from `@angular/cdk/a11y`), close with `Esc`, and **return focus to the trigger** on close.
- Composite widgets (tabs, menus, radio groups, listboxes, steppers) follow the [WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/) keyboard pattern — one tab stop, arrow keys inside (`ListKeyManager` / `FocusKeyManager` from the CDK).
- On route change, move focus to the page `<h1>` or `<main>` so keyboard and screen reader users start at the new content.
- No keyboard traps, and no functionality only available on hover or drag (provide a keyboard alternative, e.g. for drag-and-drop in the roadmap or code editor).

### 1.3 Screen readers and ARIA

- **First rule of ARIA**: don't use ARIA if a native element does the job. Bad ARIA is worse than none.
- **Every interactive element has an accessible name.** Icon-only buttons (close, edit, delete, menu) need `aria-label` — always translated: `[attr.aria-label]="'common.actions.close' | t"`.
- Decorative icons and images: `aria-hidden="true"` / `alt=""`. Informative images: meaningful `alt`. Charts (`GenericChart`) and the 3D roadmap need a text alternative (summary or data table).
- Expose state, not just visuals: `aria-expanded` + `aria-controls` (dropdowns, accordions, drawers), `aria-selected` (tabs), `aria-current="page"` (active nav item), `aria-pressed` (toggles), `aria-disabled` when a control must stay focusable.
- **Dynamic content is announced**: toasts, form submission results, loading completion and errors use a live region (`aria-live="polite"`, `role="alert"` only for urgent errors) or `LiveAnnouncer` from the CDK. Loading containers set `aria-busy="true"`; `GenericSpinner` must have a text label.
- `GenericCountdownTimer`: don't announce every second — announce meaningful thresholds (e.g. 5 min, 1 min left) and warn before time runs out.
- Tables have `<th scope>` headers and a caption or `aria-label`.

### 1.4 Color blindness and visual perception

- **Never convey information by color alone.** Status, grades, correct/incorrect answers, risk badges (P90/P10), difficulty, activity status and chart series must also carry **text, an icon, a shape or a pattern**.
- Avoid relying on red/green (or blue/purple) pairs to distinguish meaning; if the palette requires them, add a secondary cue.
- **Contrast** (in both light and dark themes): body text ≥ **4.5:1**, large text (≥ 24px or ≥ 18.66px bold) ≥ **3:1**, UI components, borders of inputs and focus indicators ≥ **3:1**. Placeholder and disabled-but-meaningful text also count.
- Links inside text are distinguishable without color (underline).
- Test with Chrome DevTools → _Rendering_ → **Emulate vision deficiencies** (protanopia, deuteranopia, tritanopia, achromatopsia) on every new screen.

### 1.5 Zoom, reflow and sizing

- Usable at **200% zoom** and reflows to a **320px-wide** viewport without horizontal scrolling (except code blocks, tables and the editor).
- Use `rem`/`em` for font sizes and spacing; never fixed heights that clip text. Respect user text-spacing overrides.
- **Target size ≥ 24×24 CSS px** (WCAG 2.2); aim for 44×44 on touch-first controls.

### 1.6 Motion and animation

- Respect `prefers-reduced-motion: reduce`: disable or reduce non-essential animations (XP bar fills, streak flame, confetti, 3D camera moves in the roadmap, parallax, auto-scrolling).
- Nothing flashes more than 3 times per second. Auto-playing motion longer than 5s needs a pause control.

### 1.7 Forms

- Every field has a visible `<label>` (placeholder is never the label). Required fields are indicated in text, not only with `*` or color.
- Errors: shown in text next to the field, linked with `aria-describedby`, field marked `aria-invalid="true"`, and focus moves to the first invalid field on submit. Error messages say how to fix the problem.
- Use the correct `type` and `autocomplete` (`email`, `current-password`, `new-password`, `given-name`...).
- Don't clear the user's input on error; don't submit or navigate on focus/change alone.

### 1.8 Internationalization

- All visible text **and** all accessible names (`aria-label`, `alt`, `title`, live announcements) go through `core/i18n` (`t` pipe / `I18nPort`), with keys in both `es.json` and `en.json`.

---

## 2. Patterns specific to this project

### 2.1 Lists, cards and pagination (see [`list-views`](../list-views/SKILL.md))

- The cards grid is a `<ul>`/`role="list"`; each card has a heading (correct level) and one primary link/button — no card-wide `div (click)`.
- `GenericViewToggle` is a labelled group with `aria-pressed`/selected state; toggling must not move focus or lose scroll position.
- `GenericPagination` lives in a `<nav>` with a translated `navLabel`; the current page is `aria-current="page"`. After a page change, move focus to the list heading/container (`tabindex="-1"`) and announce “Showing 13–24 of 87 challenges” via `LiveAnnouncer`.
- Tables: `<caption>` or `aria-label`, `<th scope="col|row">`, sortable headers expose `aria-sort`.
- Loading lists set `aria-busy="true"`; skeletons are `aria-hidden` with a single hidden status text.

### 2.2 Overlays and disclosures (see [`overlays-and-disclosure`](../overlays-and-disclosure/SKILL.md))

- Prefer pages/drawers/inline over modals. When a modal/drawer is used: focus in → trap → `Esc` closes → focus back to the trigger → rest of the page inert. Focus in/trap/return come from `OverlayFocusDirective` (`core/a11y`, pending — not in `develop` yet, see [`overlays-and-disclosure`](../overlays-and-disclosure/SKILL.md#12-if-you-must-use-genericmodal)), imported by the component that hosts the `<generic-modal>` / `<generic-drawer>`; until it lands, hand-roll `cdkTrapFocus` per the rules above.
- `GenericDisclosure`: header is a real button with `aria-expanded` + `aria-controls`; a closed section holding an invalid field opens automatically and focus goes to that field.
- Tooltips never hold essential info; they appear on focus as well as hover and are dismissible with `Esc`.

### 2.3 Gamification

- XP, coins, streaks, levels and rankings carry text values (“Level 4”, “+30 XP”), not only icons/colors/animation.
- Rank changes, rewards and countdown thresholds are announced politely; celebratory animation honors `prefers-reduced-motion`.
- Arcade mode and normal mode must meet the **same** contrast and focus requirements in light and dark (`PRODUCT.md` § Accessibility & Inclusion — pending, not yet versioned in the repo).

### 2.4 Language

- UI copy is Rioplatense Spanish (voseo) via `core/i18n`; error messages explain what happened and how to continue.

---

## 3. Definition of Done — accessibility

- [ ] **Keyboard-only pass**: every action reachable with `Tab`, visible focus, logical order, overlays trap and restore focus, `Esc` closes them.
- [ ] **Screen reader pass** (NVDA on Windows, VoiceOver on macOS): names, roles, states and announcements make sense.
- [ ] **Vision deficiency emulation** checked; no information by color alone; contrast meets AA in light and dark themes (and arcade/normal).
- [ ] **200% zoom / 320px** reflow checked, in cards and list views.
- [ ] `prefers-reduced-motion` respected.
- [ ] Lighthouse or axe DevTools: no serious/critical issues.
- [ ] `npm run lint:all` passes (includes template accessibility rules).
