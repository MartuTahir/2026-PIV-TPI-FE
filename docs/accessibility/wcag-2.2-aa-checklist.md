# WCAG 2.2 Level AA — Success Criteria Checklist

Task: Taiga #6122. Scope: the TPI 2026 gamified learning platform (Angular SPA: forms, lists/cards, tables, charts, modals/drawers, chat, a 3D roadmap, a code editor, countdown timers, gamification widgets).

- **Level**: A + AA (AAA is out of scope). WCAG 2.2 is a superset of 2.1; criteria new in 2.2 are marked ★. 4.1.1 Parsing was removed in 2.2.
- **Applies**: `Yes` = must be verified on every screen; `Partial` = only where the feature exists; `N/A` = the app has no such content (justification given).
- **How to verify**: `KB` keyboard pass · `SR` screen reader (NVDA/VoiceOver) · `axe` axe DevTools/Lighthouse · `Zoom` 200% / 320px · `Vis` DevTools vision-deficiency emulation + contrast check · `Code` template/CSS review (ESLint `templateAccessibility` helps).
- Project rules behind each item live in [`docs/skills/accessibility/SKILL.md`](../skills/accessibility/SKILL.md) (section in the last column).

Result columns (met / not met / N/A) are filled in task #6123, not here.

## 1. Perceivable

| ID     | Criterion                                                              | Lvl | Applies                          | How to verify                                                            | Project rule                  |
| ------ | ---------------------------------------------------------------------- | --- | -------------------------------- | ------------------------------------------------------------------------ | ----------------------------- |
| 1.1.1  | Non-text content has a text alternative                                | A   | Yes                              | axe, SR, Code                                                            | §1.3 (icons, charts, roadmap) |
| 1.2.1  | Audio-only / video-only (prerecorded)                                  | A   | N/A                              | No media content today. Re-evaluate if challenge/course videos are added | —                             |
| 1.2.2  | Captions (prerecorded)                                                 | A   | N/A                              | Same as 1.2.1                                                            | —                             |
| 1.2.3  | Audio description or media alternative (prerecorded)                   | A   | N/A                              | Same as 1.2.1                                                            | —                             |
| 1.2.4  | Captions (live)                                                        | AA  | N/A                              | No live audio/video                                                      | —                             |
| 1.2.5  | Audio description (prerecorded)                                        | AA  | N/A                              | Same as 1.2.1                                                            | —                             |
| 1.3.1  | Info and relationships (semantics, headings, labels, tables, lists)    | A   | Yes                              | axe, SR, Code                                                            | §1.1, §1.7, §2.1              |
| 1.3.2  | Meaningful sequence (DOM order = reading order)                        | A   | Yes                              | KB, SR                                                                   | §1.2                          |
| 1.3.3  | Sensory characteristics (no "the green button")                        | A   | Yes                              | Code (copy review)                                                       | §1.4                          |
| 1.3.4  | Orientation (no forced portrait/landscape)                             | AA  | Yes                              | Zoom (rotate viewport)                                                   | §1.5                          |
| 1.3.5  | Identify input purpose (`autocomplete`)                                | AA  | Partial (auth, profile forms)    | Code, axe                                                                | §1.7                          |
| 1.4.1  | Use of color (never color alone)                                       | A   | Yes                              | Vis                                                                      | §1.4, §2.3                    |
| 1.4.2  | Audio control                                                          | A   | N/A                              | No auto-playing audio. Re-evaluate with sound effects                    | —                             |
| 1.4.3  | Contrast (minimum) 4.5:1 / 3:1 large                                   | AA  | Yes                              | Vis, axe — light, dark, arcade and normal themes                         | §1.4                          |
| 1.4.4  | Resize text to 200%                                                    | AA  | Yes                              | Zoom                                                                     | §1.5                          |
| 1.4.5  | Images of text                                                         | AA  | Yes                              | Code                                                                     | §1.5                          |
| 1.4.10 | Reflow at 320px, no 2D scroll                                          | AA  | Yes (code editor, tables exempt) | Zoom                                                                     | §1.5                          |
| 1.4.11 | Non-text contrast 3:1 (borders, icons, focus, chart marks)             | AA  | Yes                              | Vis, axe                                                                 | §1.4                          |
| 1.4.12 | Text spacing overrides do not break layout                             | AA  | Yes                              | Zoom (text-spacing bookmarklet)                                          | §1.5                          |
| 1.4.13 | Content on hover or focus (tooltips, dismissible/hoverable/persistent) | AA  | Partial (tooltips, popovers)     | KB, Code                                                                 | §2.2                          |

## 2. Operable

| ID       | Criterion                                                      | Lvl | Applies                                                | How to verify          | Project rule |
| -------- | -------------------------------------------------------------- | --- | ------------------------------------------------------ | ---------------------- | ------------ |
| 2.1.1    | Keyboard — everything operable                                 | A   | Yes (roadmap, editor, drag-and-drop need alternatives) | KB                     | §1.2         |
| 2.1.2    | No keyboard trap (except intentional modal trap with `Esc`)    | A   | Yes                                                    | KB                     | §1.2, §2.2   |
| 2.1.4    | Character key shortcuts can be disabled/remapped               | A   | Partial (editor, chat if single-key shortcuts exist)   | KB, Code               | §1.2         |
| 2.2.1    | Timing adjustable (challenge/exam timers)                      | A   | Partial (`GenericCountdownTimer`, session expiry)      | KB, Code               | §1.3         |
| 2.2.2    | Pause, stop, hide (moving/auto-updating content > 5s)          | A   | Partial (animations, carousels, live feeds)            | Code                   | §1.6         |
| 2.3.1    | Three flashes or below threshold                               | A   | Yes (confetti, level-up effects)                       | Code, manual           | §1.6         |
| 2.4.1    | Bypass blocks (skip link, landmarks)                           | A   | Yes                                                    | KB, axe                | §1.2         |
| 2.4.2    | Page titled (per route)                                        | A   | Yes                                                    | Code, SR               | §1.1         |
| 2.4.3    | Focus order                                                    | A   | Yes                                                    | KB                     | §1.2         |
| 2.4.4    | Link purpose (in context)                                      | A   | Yes                                                    | SR, Code               | §1.3         |
| 2.4.5    | Multiple ways to find pages                                    | AA  | Partial (nav + search/breadcrumbs where available)     | Manual                 | —            |
| 2.4.6    | Headings and labels descriptive                                | AA  | Yes                                                    | SR, Code               | §1.1, §1.7   |
| 2.4.7    | Focus visible                                                  | AA  | Yes                                                    | KB, Vis                | §1.2         |
| 2.4.11 ★ | Focus not obscured (minimum) — sticky headers, drawers, toasts | AA  | Yes                                                    | KB                     | §1.2         |
| 2.5.1    | Pointer gestures have single-pointer alternative               | A   | Partial (roadmap 3D, drag-and-drop)                    | KB, manual             | §1.2         |
| 2.5.2    | Pointer cancellation (act on up-event)                         | A   | Yes                                                    | Code                   | §1.7         |
| 2.5.3    | Label in name (accessible name contains visible text)          | A   | Yes                                                    | axe, SR                | §1.3         |
| 2.5.4    | Motion actuation                                               | A   | N/A                                                    | No device-motion input | —            |
| 2.5.7 ★  | Dragging movements have a non-drag alternative                 | AA  | Partial (roadmap, reorder/drag-and-drop exercises)     | KB                     | §1.2         |
| 2.5.8 ★  | Target size (minimum) ≥ 24×24 CSS px                           | AA  | Yes                                                    | Zoom, Code             | §1.5         |

## 3. Understandable

| ID      | Criterion                                                                                    | Lvl | Applies                                                  | How to verify      | Project rule |
| ------- | -------------------------------------------------------------------------------------------- | --- | -------------------------------------------------------- | ------------------ | ------------ |
| 3.1.1   | Language of page (`<html lang>`)                                                             | A   | Yes                                                      | Code, axe          | §1.1, §1.8   |
| 3.1.2   | Language of parts (inline language changes)                                                  | AA  | Partial (code/English terms in Spanish UI)               | Code               | §1.8         |
| 3.2.1   | On focus — no unexpected context change                                                      | A   | Yes                                                      | KB                 | §1.7         |
| 3.2.2   | On input — no unexpected context change                                                      | A   | Yes                                                      | KB                 | §1.7         |
| 3.2.3   | Consistent navigation                                                                        | AA  | Yes                                                      | Manual             | —            |
| 3.2.4   | Consistent identification                                                                    | AA  | Yes                                                      | Manual             | —            |
| 3.2.6 ★ | Consistent help (help/contact placed consistently)                                           | A   | Partial (AI tutor, chat, help links)                     | Manual             | —            |
| 3.3.1   | Error identification in text                                                                 | A   | Yes                                                      | KB, SR             | §1.7         |
| 3.3.2   | Labels or instructions                                                                       | A   | Yes                                                      | axe, SR            | §1.7         |
| 3.3.3   | Error suggestion                                                                             | AA  | Yes                                                      | Code (copy review) | §1.7, §2.4   |
| 3.3.4   | Error prevention (legal, financial, data) — confirm/review/undo                              | AA  | Partial (accounting/marketplace purchases, delete flows) | Manual             | —            |
| 3.3.7 ★ | Redundant entry — don't ask twice for the same info                                          | A   | Partial (onboarding, multi-step forms)                   | Manual             | —            |
| 3.3.8 ★ | Accessible authentication (minimum) — no cognitive test; paste and password managers allowed | AA  | Yes (login, Google link flow)                            | KB, manual         | §1.7         |

## 4. Robust

| ID    | Criterion                                                          | Lvl | Applies | How to verify | Project rule                        |
| ----- | ------------------------------------------------------------------ | --- | ------- | ------------- | ----------------------------------- |
| 4.1.2 | Name, role, value for all UI components                            | A   | Yes     | axe, SR       | §1.3                                |
| 4.1.3 | Status messages announced without focus (toasts, results, loading) | AA  | Yes     | SR            | §1.3 (`LiveAnnouncer`, `aria-live`) |

## Summary

- 55 criteria in scope for 2.2 A+AA (excluding 4.1.1); 7 are N/A for the current product (1.2.1–1.2.5, 1.4.2, 2.5.4), and the other 48 apply fully or in part.
- Criteria new in 2.2: 2.4.11, 2.5.7, 2.5.8, 3.2.6, 3.3.7, 3.3.8 (6 total at A/AA).
- The N/A calls on media (1.2.x, 1.4.2) must be re-checked whenever video, audio or sound effects are introduced.

## Selecting the "main screens" for #6123

Proposed set, from `app.routes.ts`: login/onboarding, dashboard, roadmap, challenges (list + detail + history), courses, profile, ranking, chat, marketplace/accounting, notifications, AI tutor, one admin page. Confirm with the team before evaluating.
