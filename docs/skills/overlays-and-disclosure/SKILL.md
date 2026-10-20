---
name: overlays-and-disclosure
description: Rules for avoiding modals and for collapsing dense information. Use before adding any `GenericModal`, `GenericFileModal`, `GenericCourseModal`, drawer, confirmation step, or a screen/section with a lot of content (long forms, detail views, settings, reports).
---

# Overlays & Disclosure — TPI 2026 Frontend

Complements [`docs/design/SKILL.md`](../../design/SKILL.md) and [`accessibility`](../accessibility/SKILL.md). Everything here is built from `@2026-p4-fe/ui`; never rebuild these patterns.

## 1. Avoid modals (default: no modal)

A modal blocks the whole app, hides context, is hard on small screens and is the most common source of focus and screen-reader bugs. Nielsen: _user control and freedom_, _recognition rather than recall_ (the user cannot see the page they came from).

### Decision order — stop at the first one that fits

| #   | Need                                                                               | Use                                                                                                                                  |
| --- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Create / edit / see detail of an entity                                            | **A routed page** (`/things/new`, `/things/:id/edit`) with `GenericBackLink` / `GenericBreadcrumb`. URL is shareable and Back works. |
| 2   | Quick edit or detail while keeping the list in sight                               | **`GenericDrawer`** (`side="right"`), non-blocking feel, still focus-managed.                                                        |
| 3   | Optional secondary info or a small form inside a page                              | **Inline**: `GenericDisclosure` (see §2) or an inline panel/`GenericCard`.                                                           |
| 4   | Result or status feedback                                                          | `GenericToast` (non-critical) or `GenericCallout` (persistent, in context). Never a modal "OK".                                      |
| 5   | Help / explanation                                                                 | `GenericTooltip` for a short hint, `GenericDisclosure` or `GenericCallout` for more.                                                 |
| 6   | Destructive confirmation or blocking decision → **only allowed exceptions** (§1.1) | `GenericConfirmModal` for a confirmation, `GenericModal` for anything longer; see §1.2.                                              |

### 1.1 Allowed exceptions (modal is permitted)

1. **Irreversible or destructive confirmation** (delete account, delete challenge, revoke access) where the cost of a mistake is high.
2. **Blocking decisions that cannot wait** (session about to expire, unsaved-changes guard on navigation).
3. Anything else needs a written justification in the PR **and** a note on why a page/drawer/inline option does not work.

Everything else — forms, "create X", "edit X", history, detail, file pickers wrapping long flows — must NOT be a modal. Existing modals (admin accounts, challenge create/history, profile cards, alert thresholds, report config…) are **migration debt**: when you touch one for any reason, move it to a page or drawer; do not add new ones.

### 1.2 If you must use `GenericConfirmModal` or `GenericModal`

- **Confirmations use `GenericConfirmModal`** (since kit 0.10): an `alertdialog` with `title`, `message`, `confirmLabel`, `cancelLabel` and `(confirmed)`/`(cancelled)`. It moves the focus in by itself (no `OverlayFocusDirective`). Add `destructive` for an irreversible or global action: the confirm button turns red and the focus starts on cancel. It has no disabled state, so do not open it while the action is already running.

- Short: one question, one primary action, one cancel. If it scrolls, it is not a modal.
- Title says the action (“Delete challenge ‘X’?”), not “Warning”. Body states the consequence in plain language and whether it can be undone (Nielsen: _error prevention_, _match with the real world_).
- `GenericModal` (longer content): two `GenericButton`s, the safe action is the visual default (`variant="secondary"`/`ghost`), the destructive one is `variant="danger"` with a verb label (“Delete”, not “Yes”). Never a lone “OK”.
- Never open on page load or on a timer. Never stack modals.
- Keep `dismissable` true unless the decision is truly blocking; `Esc`, backdrop and the close button must all work.
- Accessibility (mandatory, see `accessibility` [§1.2](../accessibility/SKILL.md#12-keyboard-navigation-tabbing) and [§2.2](../accessibility/SKILL.md#22-overlays-and-disclosures-see-overlays-and-disclosure)): focus moves in, is trapped, `Esc` closes, focus returns to the trigger, title is the accessible name, background is inert.
- Focus handling comes from **`OverlayFocusDirective`** (`core/a11y/overlay-focus.directive.ts`): import it in the component and it is applied automatically to every `<generic-modal>` and `<generic-drawer>` in its template (initial focus, focus trap, focus returned to the trigger on close). Mark the safe default with `cdkFocusInitial` (e.g. the cancel button of a destructive confirmation). `npm run lint:all` checks that every component hosting an overlay imports it.
- Loading state: disable the confirm button and swap the label (`GenericButton` has no `loading` input); announce the result with a live region/toast.

## 2. Use disclosures when there is a lot of information

Show the summary, let the user open the detail (Nielsen: _aesthetic and minimalist design_, _flexibility and efficiency of use_). Use **`GenericDisclosure`** (`title`, `summary`, `count`, two-way `open`).

### When to use it

- A page or form with **more than ~5 fields or ~3 logical groups** → one disclosure per group; the first/most important one starts open.
- Secondary or advanced settings (“Advanced options”), long descriptions, rubrics, histories, FAQs, per-item details inside a list row/card.
- Anything a first-time user does not need to complete the main task.

### When NOT to use it

- The main task’s required fields or the primary call to action — never hide them.
- Error messages or validation failures: if a closed section contains an invalid field, **open it and move focus to the field** on submit.
- A single short paragraph.

### Rules

- Always give a meaningful `title`; use `summary` (shown while closed) so the closed state still tells the user what is inside, and `count` for item totals (“Attempts · 3”).
- Don’t nest disclosures more than one level. For parallel sections of equal weight use `GenericTabs`; for sequential flows use `GenericStepper`.
- Don’t use a disclosure to hide content that must be read before acting (legal terms, warnings) — use `GenericCallout`.
- State must be exposed to assistive tech (`aria-expanded` + `aria-controls`; the component does this — do not wrap it with a click handler on a `div`). Keyboard: `Enter`/`Space` toggles; one tab stop per header.
- Respect `prefers-reduced-motion` for the open/close animation (provided by the library; don’t add your own).
- Don’t persist open/closed state unless the user would be annoyed to reopen it every visit (then store it as a UI preference, never a token).

## 3. Checklist

- [ ] No new `generic-modal` / `generic-file-modal` / `generic-course-modal` unless it fits §1.1 (and PR explains why).
- [ ] Create/edit/detail flows are routed pages or `GenericDrawer`.
- [ ] Confirmations name the action and consequence, with safe default and a `danger` verb button.
- [ ] Dense screens are split into `GenericDisclosure` groups with `title` + `summary`; main task never hidden.
- [ ] Closed groups auto-open when they contain a validation error.
- [ ] Focus management verified by keyboard and screen reader (see `accessibility`).
