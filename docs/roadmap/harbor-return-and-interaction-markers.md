# Harbor return navigation and world interaction markers

## Behavior

The student's account menu opens **My character** in the fullscreen harbor with `editor=true` and
the current router URL in `returnUrl`. The harbor's translated back label is always **Back**
(`common.actions.back`, **Volver** in Spanish). Its destination retains the original organization,
course, query parameters and fragment, including store filters.

The visible label stays generic, while the accessible name identifies recognized store, profile,
course and course-list destinations using existing translations. Unknown destinations retain
the generic label rather than announcing a raw URL. The retired harbor-specific course back
labels are removed from all three dictionaries.

Destination precedence is:

1. A relative, same-origin `returnUrl`, validated by `safeReturnUrl`.
2. The navigation preceding entry into the harbor, when available.
3. The existing course-detail or course-list fallback for a direct entry without an origin.

Harbor self-links are rejected to prevent a back button that opens the same screen. The entry is
captured once; opening and closing the editor cannot change it. An explicit URL also works after
a browser reload, when router navigation history has been lost. Route guards remain responsible
for access to the destination; carrying a URL does not grant permissions.

The world shows one interaction triangle above the selected destination. Its anchor is the top
center of the model's world-space bounding box, converted into target-local coordinates. This
avoids displaced GLB origins and follows subsequent target movement, rotation and scale.

The scene registers each floating tower, market or attachment symbol with its owning model.
On selection, the original symbol shrinks during the first half of a 240 ms transition; the
triangle then fades and scales in during the second half. On exit the order reverses. When the
target changes, the outgoing transition finishes before the triangle moves, so it never slides
across unrelated terrain. Repeated selection notifications do not restart the transition.

Reduced motion or disabled effects apply the final state immediately. Symbol visibility and scale
are restored exactly when selection changes or the marker is disposed. Symbol materials are not
modified because cached assets may share them with other buildings.

## Code ownership

- `core/layout/topbar/topbar.component.ts`: captures the URL in the character shortcut.
- `features/harbor/pages/harbor-page/harbor-page.component.ts`: validates and resolves the return.
- `features/roadmap/engine/interaction-marker.ts`: geometry anchor, transition and borrowed-symbol
  lifecycle.
- `features/roadmap/engine/world-3d.service.ts`: associates scene symbols with their models and
  supplies the world clock and motion preference.

Accessory ownership, pet availability, backend contracts and local preview/proxy configuration
are outside this change.

## Automated regression coverage

| Area               | Cases                                                                                                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account menu       | Student shortcut carries the exact current URL; staff and mobile visibility remain covered by the existing suite.                                                    |
| Harbor return      | Explicit origin overrides stale history; missing history after reload; query/fragment retention; course and course-list fallbacks; external and self-link rejection. |
| Marker position    | Offset child geometry, rotated target and subsequent target translation/rotation/scale.                                                                              |
| Marker transition  | Sequential symbol/triangle exchange, reversing exit, interrupted/repeated selection, target switching and reduced motion.                                            |
| Resource lifecycle | Exact symbol restoration, initially hidden symbols, shared material isolation and disposal.                                                                          |
| World integration  | Registered market symbol replacement and existing NPC/movement-marker behavior.                                                                                      |

Run the affected Angular suites with the test builder (`ng test`, not a local application build):

```sh
npm test -- --include=src/app/core/layout/topbar/topbar.component.spec.ts \
  --include=src/app/features/harbor/pages/harbor-page/harbor-page.component.spec.ts \
  --include=src/app/features/roadmap/engine/interaction-marker.spec.ts \
  --include=src/app/features/roadmap/engine/world-interaction.spec.ts \
  --include=src/app/features/roadmap/engine/click-destination-marker.spec.ts
npm run verify
npm run ui:review:pr
```

## Manual acceptance check

1. As a student on desktop, open a course store, apply a filter and open **My character** from the
   account menu. Close/reopen the editor and reload the harbor. **Back** must still return to the
   original store with its URL state intact.
2. Open the harbor directly without a `returnUrl`. Confirm that the course fallback is usable and
   the button still says **Back**.
3. In the world, approach a market or challenge building whose model has an offset origin. Confirm
   that the triangle sits above the visible building rather than an adjacent tile.
4. Enter and leave interaction range, then switch quickly between nearby destinations. Only one
   of the original symbol and the triangle should be visible at a time; outgoing symbols must
   return, with no permanently reduced scale.
5. Enable reduced motion and repeat selection/deselection. The state changes immediately, without
   the scale/fade transition or bobbing. Confirm that the existing HUD action and keyboard shortcut
   still address the selected destination.

## Visual evidence

These captures use this branch's actual `World3dService`, real space-biome models and synthetic
layout data in an isolated browser QA scene. They demonstrate the marker exchange; they are not
evidence of authenticated backend integration. The temporary QA controls are not application UI
and are not shipped in this change.

Original market symbol:

![Market with its original floating symbol](images/interaction-symbol.jpg)

Selected market, with the triangle over the visible building and the original symbol hidden:

![Selected market with the triangle replacing its symbol](images/interaction-selected.jpg)

Browser QA also confirmed that clearing selection restores the original symbol. Automated tests
cover intermediate transition states, interruption, disposal and the reduced-motion alternative.

## Validation record

On 2026-11-22, all **154 tests in 11 affected and related suites** passed against develop
`3bb1842092`, with dependencies installed from the committed lockfile and UI kit `0.22.0`.
Related regressions include URL sanitization, organization route construction, movement-click
markers, barriers, portals and world navigation. The production build remains a CI check, as
required by the repository's prohibition on local application builds.

The final native Windows verification passed ESLint (zero errors), Stylelint, Prettier,
overlay focus, back links, tokens, UI-kit and i18n checks. It is blocked by seven
check:error-toasts findings in the unchanged compose-quiz page inherited from develop.
The full verification and local-verify status must not be reported as passing.

The blocking findings are associated with the theoretical-challenge editor changes in
commit [`70e005d9e6`](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/commit/70e005d9e6f2b99bdbfcebfc6127abd70ce9e005),
authored by Leonardo Francisco Moscovich on 2026-11-22. That commit introduced the flagged
audience read and extracted the save-error helper; the latter may exceed the static checker's
ability to follow handlers, so these findings do not establish seven runtime defects.
The questionnaire file, checker and baseline are unchanged from the develop base of this PR.

Review follow-up on 2026-11-23: all 62 tests in the harbor-page, interaction-marker,
world-interaction and translation-dictionary suites passed. Nine new cases first reproduced
the missing accessible name, then passed with the destination-aware label. They cover store
aliases, organization-scoped URLs, preserved filters/fragments, profile, course, course list,
unknown sections and reactive direct-entry fallbacks. The marker's activation guard is now
centralized, with the existing transition and restoration regression tests unchanged.
UI review again found no new blockers or suggestions on changed lines.

On 2026-11-23, the user explicitly authorized `git push --no-verify` to publish this draft
without changing unrelated questionnaire code. The commit records a `Harness-Bypass` trailer.
Commit hooks remain enabled; only the push hook is omitted. Full verification remains blocked
and no passing `local-verify` status is published.
