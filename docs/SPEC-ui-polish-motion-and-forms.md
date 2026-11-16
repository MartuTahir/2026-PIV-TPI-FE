# SPEC: motion, skeletons and form/navigation accessibility polish

> **Status: draft, pending UI/UX sign-off.** Tracking issue: #2680. This document holds the SDD (proposal, spec, design and tasks) for the change `ui-polish-motion-and-forms`. No code is implemented yet.

## Problem

The platform is gamified but its feedback is mostly static:

- XP and coins change instantly, lists appear all at once.
- Some views still show spinners while most already use `GenericSkeleton`.
- When a form submit fails, keyboard and screen-reader users are left where they were instead of at the first invalid field.
- Editing the profile and navigating away loses the changes without a prompt.

## Scope

### In scope

1. **`ui-motion` (new)**: a shared reduced-motion signal, a `countUp` helper for XP/coin values, and a staggered-entrance CSS pattern.
2. **Staggered entrance** in the ranking, challenges and marketplace lists.
3. **Spinner to `GenericSkeleton`** in the ranking page and the profile pages (profile-page, access-history-panel, totp-card, trusted-devices-card, linked-providers-list).
4. **`form-accessibility` (new)**: `focusFirstInvalid(form, host)` helper, adopted gradually in the forms that have their own `markAllAsTouched` logic (auth and profile first).
5. **`unsavedChangesGuard` coverage**: `profile.routes.ts` has no `canDeactivate` today; audit admin and courses and fix the editable forms.
6. **Streak flame** (`GenericStreakFlame`) on the dashboard and profile, reusing the roadmap streak data source.
7. **ui-kit issues** for what the kit lacks (see below).

### Out of scope

| Item                                                        | Why                                                                             |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Route / page transitions                                    | Removed on purpose in #2523                                                     |
| Password strength meter                                     | Already exists in `features/auth/ui/password-strength`                          |
| Async username/email availability validators                | Blocked: no backend endpoint in `api.config.ts`                                 |
| Global `ShortcutService` + `?` help (Ctrl+K already exists) | Own change; needs a conflict audit with page-level key handlers and UX sign-off |
| Level-up / achievement celebration                          | Needs a backend payload with level/XP deltas; own change                        |
| Onboarding coachmark tour                                   | Large, no kit engine; own change                                                |
| Mascot empty states, toast with undo                        | Wait for the ui-kit issues below                                                |
| Roadmap spinner-to-skeleton sweep                           | Too large; own change                                                           |

## Spec (summary)

**ui-motion**

- One reduced-motion signal from `matchMedia('(prefers-reduced-motion: reduce)')`, updated on change. Without `matchMedia` it reports `reduced = true` and never throws.
- `countUp` tweens a numeric signal with `requestAnimationFrame`, cancels on destroy and on target change, and shows the final value immediately under reduced motion.
- Stagger uses `--i` with `calc(min(var(--i), 10) * 40ms)` and only inside `prefers-reduced-motion: no-preference`. Content is never hidden permanently.
- Screen readers must not hear intermediate counter values.

**loading-states**

- Skeletons expose `aria-busy` while loading; error and empty states replace the skeleton without a layout flash. The spinner assertion in `ranking-page.component.spec.ts` is updated.

**form-accessibility**

- `focusFirstInvalid` marks all controls touched, focuses the first invalid enabled and visible control in DOM order, returns a boolean and never throws. The kit's per-field `aria-describedby` is untouched. An invalid submit never calls the API.

**navigation-guards**

- Reuse `core/guards/unsaved-changes.guard.ts` (`LeaveConfirmable`) with `GenericConfirmModal` (`destructive`). The form is pristine after a successful save; cancelling keeps the state.

**gamification-widgets**

- Streak flame handles zero, null, loading and error without breaking the page. No new endpoint.

## Design (summary)

- New code lives under `src/app/core/motion/` and `src/app/core/forms/`.
- `countUp(target: Signal<number>, { durationMs = 600 }): Signal<number>`: a function plus signal, not a directive, because a directive cannot write into another component's `input()` and a wrapper component would duplicate the kit.
- Stagger is **per-component CSS** (no global utility classes in this project), with `TODO(ui-kit#N)` markers so each fallback can be deleted once the kit ships native support.
- CSS over `@angular/animations`; reduced-motion default is `true` when it cannot be read.
- Tests (Vitest, zoneless): stub `matchMedia` with a firable `change` listener; fake only `requestAnimationFrame`, `cancelAnimationFrame` and `performance`; assert `document.activeElement` for the focus helper; extend the guard spec.

## Delivery: stacked draft PRs (each at most 400 changed lines)

| PR  | Slice                                                                                                                                                  | Estimate     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| 0   | Open the ui-kit issues (no code)                                                                                                                       | 0            |
| 1   | `motion-foundation`: reduced-motion, `countUp`, tests                                                                                                  | 250-350      |
| 2   | `motion-adoption`: stagger on 3 lists, `countUp` on XP/coin hosts (2b: streak flame, only if the streak source has to be lifted to shared data-access) | 250-350      |
| 3   | `skeleton-swap`: ranking and profile pages                                                                                                             | 200-300      |
| 4   | `form-focus-helper` + auth/profile adoption                                                                                                            | 250-380      |
| 4b  | Remaining forms, split per feature                                                                                                                     | 150-350 each |
| 5   | `unsaved-guard-coverage`: profile routes, admin/courses audit                                                                                          | 150-300      |

## Task checklist

- [x] 0.1 Open the 5 ui-kit issues and record their numbers (#479, #480, #481, #482 and the existing #451)
- [ ] 1.1 `core/motion/reduced-motion.ts` + spec
- [ ] 1.2 `core/motion/count-up.ts` + spec
- [ ] 1.3 `core/motion/index.ts` + usage notes (screen-reader rule, stagger pattern)
- [ ] 2.0 Pre-check: do `GenericXpBar` / `GenericCoinCounter` take numeric signal inputs, jsdom vs happy-dom, where the roadmap streak source lives
- [ ] 2a.1-2a.3 Stagger in ranking, challenges, marketplace + specs
- [ ] 2a.4 `countUp` on the XP and coin hosts + specs
- [ ] 2b.1-2b.2 (conditional) Lift the streak source and add the flame to dashboard/profile
- [ ] 3.1-3.6 Skeleton swap (ranking, profile-page, access-history-panel, totp-card, trusted-devices-card, linked-providers-list) + specs
- [ ] 4.1 `core/forms/focus-first-invalid.ts` + spec (first check where `aria-invalid` sits in kit controls)
- [ ] 4.2 (optional) submit directive
- [ ] 4.3-4.4 Adopt in auth and profile forms
- [ ] 4b.1-n Inventory and adopt in the remaining forms, per feature
- [ ] 5.1 Audit editable routes in profile, admin and courses
- [ ] 5.2-5.3 Add the guard and `LeaveConfirmable`, fix the gaps
- [ ] V Every PR: `npm run lint:all`, `npm run test`, reduced-motion emulation, screen-reader check on counters, keyboard-only pass on forms

## ui-kit issues (2026-P4-FE/2026-PIV-TPI-UI-KIT)

All five are assigned to us.

1. `GenericXpBar`: animated fill with easing and a reduced-motion bypass: 2026-P4-FE/2026-PIV-TPI-UI-KIT#479
2. `GenericCoinCounter` (and XP values): optional count-up input: 2026-P4-FE/2026-PIV-TPI-UI-KIT#480
3. `GenericEmptyState`: illustration / mascot slot: 2026-P4-FE/2026-PIV-TPI-UI-KIT#481
4. `GenericStreakFlame`: localizable day unit (currently hardcoded Spanish, T-73.3): 2026-P4-FE/2026-PIV-TPI-UI-KIT#482
5. `GenericToast` action (undo): already existed as 2026-P4-FE/2026-PIV-TPI-UI-KIT#451 ("add title, action and dedupe key to GenericToast"), so no duplicate was opened.

Until each one ships, the FE keeps a local fallback marked `TODO(ui-kit#N)` that is deleted when the kit adds native support.

## Exploration findings (verified by grep/read)

The evidence below comes from reading the code on `develop`; each "touch" column still has to be re-checked when its slice starts.

| #   | Item                                    | Status  | Evidence                                                                                                                                                                                 |
| --- | --------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Animated XP/coin counter, XP bar easing | Missing | `GenericXpBar` and `GenericCoinCounter` expose no animation inputs; no count-up helper exists. Used in admin `student-detail` / `student-comparator` and courses `student-progress-view` |
| 2   | Level-up / achievement celebration      | Partial | `ConfettiComponent` only used in `ranking-page`; badge celebration in `roadmap/ui/badge-celebration` (storage-gated); no level-up service or XP-delta detector                           |
| 3   | Streak flame                            | Partial | Only `roadmap/ui/streak/streak.component.ts` uses `generic-streak-flame`; day unit hardcoded in Spanish (T-73.3)                                                                         |
| 4   | Staggered list entrance                 | Missing | No list entrance animation in ranking, challenges or marketplace                                                                                                                         |
| 5   | Skeletons                               | Partial | Already in dashboard, ranking and ~88 courses files. Spinners left: `ranking-page.component.html:253` (spec at `ranking-page.component.spec.ts:1442`), profile pages, roadmap            |
| 6   | Async username/email validators         | Blocked | No availability endpoint in `core/config/api.config.ts`                                                                                                                                  |
| 7   | Password strength meter                 | Exists  | `features/auth/ui/password-strength`, used in 4 places                                                                                                                                   |
| 8   | Accessible form errors                  | Partial | The kit wires per-field `aria-describedby`; there is no shared focus-first-invalid helper and about 20 forms have their own `markAllAsTouched` logic                                     |
| 9   | Global shortcuts                        | Partial | Ctrl/Cmd+K exists in `core/layout/quick-search`; no `?` help and no central service; ad hoc handlers in `hex-world-page`, `worlds-page` and `topbar` could conflict                      |
| 10  | Mascot empty states                     | Partial | `GenericEmptyState` is widely used; the mascot appears only in `not-found-page`                                                                                                          |
| 11  | Toast with undo                         | Missing | `ToastService.show` has no action (kit issue #451)                                                                                                                                       |
| 12  | Onboarding coachmark tour               | Partial | `guided-tour-page` is a static card; no tour engine in the kit                                                                                                                           |
| 13  | `unsavedChangesGuard` coverage          | Partial | Guard in `core/guards/unsaved-changes.guard.ts:40`, used widely; `profile.routes.ts` has no `canDeactivate`; admin/courses gaps not enumerated                                           |

## Open questions

1. Does a backend payload expose level and XP deltas? It blocks the level-up follow-up.
2. Does the dirty-state contract (`LeaveConfirmable`) exist on every admin/courses form?
3. Does the profile "dirty" definition conflict with forms that prefill asynchronously?
4. jsdom or happy-dom in Vitest? It affects the `matchMedia`, focus and `requestAnimationFrame` stubs.

## Implementation status (2026-11-16)

The plan above was written against an older `develop`. Re-checked against the current one, this is what changed and what this pull request carries. UI/UX has not signed off yet, so the pull request stays a draft.

| Slice                          | Status              | Notes                                                                                                                                                                                                                                            |
| ------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. `core/motion` + `countUp`   | Dropped             | The kit added a native `animated` input to `GenericXpBar` and `GenericCoinCounter` (ui-kit#479, ui-kit#480). A local helper would duplicate it.                                                                                                  |
| 2. `animated` on XP/coin hosts | Blocked             | The input is merged in the kit but ships in 0.21, which is not published; 0.20.0 does not have it. Turn it on in the five hosts once the kit is released.                                                                                        |
| 2. Staggered entrance          | Done in two lists   | Challenges (cards view of `teacher-catalog-table`) and the marketplace catalog. Ranking is skipped: its lists are `generic-table` rows, which cannot be styled from the host without `::ng-deep`; it needs a kit input.                          |
| 2b. Streak flame               | Not started         | Waits for UI/UX to say where it goes.                                                                                                                                                                                                            |
| 3. Spinner to skeleton         | Done                | Ranking page and the profile cards (linked providers, trusted devices, TOTP, upcoming terms). `access-history-panel` still has a spinner, hidden behind `accessHistoryVisible = false`.                                                          |
| 4. `focusFirstInvalid`         | Adopted in 10 forms | The helper already existed in `core/forms`. Not adopted: `login-page` (already moves the focus on its own), `user-delete-dialog` and the OTP step of `staff-invitation` (their controls get no `[error]`, so the kit never sets `aria-invalid`). |
| 5. Unsaved-changes guard       | Done for profile    | The profile index route asks before leaving a changed bio or details editor. Not covered: the drawers of the profile page, `assistant-key` and `git-credentials`, which still lose typed input. Admin and courses were not audited.              |

Answers to the open questions: (3) opening an editor resets the form from the stored values, so the prefill leaves it pristine; (4) the specs run on jsdom.
