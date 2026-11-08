# Japan environment validation

Validated on 2026-11-07 (America/Buenos_Aires), after merging `origin/develop` first at
`f06347936839` and again at `b628c2dbd065`. Both merges completed without conflicts;
no hooks were bypassed.

## Original implementation results

The final integrated **Core + Roadmap** run passed **6,646 tests in 427 spec files**
on the final merged base, using one worker.

| Check                                  | Result                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Complete Roadmap Angular suite         | **4,607 passed**, 283 spec files, one worker.                                                                                               |
| Focused navigation/scenery/ocean suite | **21 passed**, including three generated map fixtures and the larger four-node board. These are also included in the complete Roadmap run.  |
| Application TypeScript                 | `tsc --noEmit -p tsconfig.app.json` passed.                                                                                                 |
| Repository verification                | `npm run verify` passed: ESLint, Stylelint, Prettier, overlay focus, back links, tokens, UI-kit, i18n, error toasts and commit conventions. |
| Browser rendering                      | Desktop 1600 × 900 and mobile 390 × 844; no HTTP, page or shader errors.                                                                    |
| Boat navigation                        | 20 simulated minutes, 4,800 boat samples, minimum land-center distance **3.5308 units**, required tile/hull exclusion **3.1 units**.        |
| Scene budget                           | **11 draw calls**, **59,064 triangles**, including indexed geometry and every water instance in the browser fixture.                        |
| Motion and visibility                  | Ship/foam motion, reduced-motion freezing, FX OFF pause, FX ON restoration and market proximity all passed.                                 |
| UI review                              | `ui:review:pr` reported no new harness blockers or suggestions.                                                                             |
| TPI readiness                          | **0 errors, 1 pre-existing warning**, unchanged by this feature.                                                                            |

The complete Roadmap run initially exposed two existing assertions that required a capital
letter in the challenge-entry warning, while the current translation places that text inside
a sentence. A separate test-only commit makes all corresponding presence/absence assertions
case-insensitive. The UI copy and behavior are unchanged; the complete suite then passed.

The broader Core/Roadmap run also found eight Portuguese notification translations missing
from develop. Another isolated fix restores their keys and the existing Spanish placeholder
contracts; notification behavior and the other languages are unchanged.

JSDOM emits existing canvas-context warnings because it does not implement a native canvas.
Actual WebGL/shader rendering is checked separately in Chrome. ESLint also reports existing
warnings; it reports no errors. Neither warning class is hidden or suppressed by this change.

The local validation used Node 24, Angular 22.2.5 and Vitest 5.1.0. The local UI kit 0.16.0
was packaged from the installed clean UI-kit source checkout because the available registry
credential lacks `read:packages`. Dependency manifests and the lockfile were not changed.
CI uses Node 22 and the committed lockfile; its production build and checks remain the final
release gate. No standalone local production build was run.

## TPI integration readiness

The installed checker ran on an exact archive of tracked source, linked to the repository's
original Git refs. This avoids slow per-file reads on the Windows-mounted filesystem and
excludes generated dependencies. The initial integrated ref was `b2095eadedea`, containing
`origin/develop` at `f06347936839`. The final source audit checked `f749489c079f`, containing
`origin/develop` at `b628c2dbd065`; files were read from those exact archived working trees.

| Level | Area        | Finding and ownership                                                                                                                                                                                                    |
| ----- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| WARN  | front       | `src/app/features/marketplace/pages/market-header/market-header.component.ts` contains `/o/tup`. This is already present in develop and belongs to Marketplace; follow-up is to use the organization-aware route helper. |
| INFO  | permissions | No `@RequirePermission`/`requirePermission` literals; this is an Angular rendering change.                                                                                                                               |
| INFO  | starter     | No Spring `authz-starter`; not applicable to this frontend.                                                                                                                                                              |

This feature adds no calls, event contracts, endpoints, migrations, permission codes or
organization fallbacks. There is no new allow/deny, M2M or tenant-isolation boundary to test.
The local rendering fixture is not presented as authenticated gateway evidence.

## Scoped Impeccable audit

Verdict: **pass for the changed scene**. No new blocking findings were identified. The
user-approved Japanese world has coherent scenery, retained playable-hex visibility and
working water-only navigation. This is not a whole-application WCAG certification.

| Dimension                | Score     | Evidence and limits                                                                                                                                                              |
| ------------------------ | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accessibility            | 3/4       | New ambient animation freezes with reduced motion and FX OFF. No interactive controls or meaningful status colors were added. Existing roadmap alternatives were not redesigned. |
| Performance              | 3/4       | Geometry and draw-call budgets, instancing, one-time route planning and idempotent GPU disposal are covered. Low-end-device FPS is not benchmarked.                              |
| Theming                  | 4/4       | Palette is 3D domain material data; generic application components/tokens are untouched. FX OFF restores the existing room style.                                                |
| Responsive behavior      | 3/4       | Desktop/mobile rendering and camera aspect are checked. Existing page controls and text reflow are outside this scene-only change.                                               |
| Implementation integrity | 4/4       | Scene, navigation and ownership are isolated modules, with typed fixtures, complete circuits and reproducible browser checks.                                                    |
| **Total**                | **17/20** | **Good**, with the stated scope and device-benchmark limitation.                                                                                                                 |

The existing market-entry controls remain the route to the store. Decoration does not add
colliders, receive focus or change progression. No new UI-kit component is required.

## Reproduction and evidence

See [the environment guide](../japan-environment.md) for exact unit, Angular and browser
commands. The browser runner writes ignored artifacts under `test-results/japan/`; selected
desktop/mobile captures and [the machine-readable browser report](browser-verification.json)
are committed alongside this record.

## PR review follow-up

The review fixes retain the 3D apartment and connect it to explicit page shop entry/exit,
while proximity continues to leave the coast visible. Procedural construction now releases
partial resources and falls back to the tabletop on failure; toggling FX preserves that
fallback, and a later successful build restores the immersive scene. Failed geometry merging
is rejected before constructing a mesh. Duplicate navigation points are removed and boats
require a positive finite circuit length. Ocean colors use the island center before the
initial theme is built. Foam remains intentionally limited to the seven rocky islets.

Focused validation: 23 pure geometry/navigation/ocean tests, 12 Angular world-service tests
and 137 page tests passed. Chrome loaded the real apartment asset on entry and restored
the coast on exit; the 20-minute sailing simulation, mobile viewport, reduced motion and
FX checks passed with no browser errors. The machine-readable report includes both interior
transitions. The initial review regressions reproduced the missing entry transition,
zero-length boat creation and failed merge handling before their fixes.

The challenge-entry assertion and Portuguese translation repairs remain isolated in their
original commits so reviewers can distinguish those develop repairs from the Japan changes.

The follow-up integrates `origin/develop` at `9e492f79d47c` and then `08fbcaef8a29`
without conflicts. Final TPI readiness checked integrated source `de871d383e7b`: **0 errors and 1 pre-existing Marketplace warning** (`/o/tup`).
Geometry failure tests use incompatible real attributes instead of module export mocks,
so the same cases can run under both the Angular builder and direct Vitest.

Review validation completed on 2026-11-08 (America/Buenos_Aires):

- **6,662 tests in 428 files passed** for Core, Roadmap and the section editor on source
  `0e2eb73b4d`, including all new Japan regressions.
- After the final develop merge (`de871d383e7b`), **1,233 tests in 57 files passed** for
  Accounting, template authoring, bug-line marking and shared dictionaries. These are
  separate runs; dictionary tests overlap and their counts should not be added.
- Chrome was rerun after the sailing-circuit extraction: apartment entry/exit, FX, reduced
  motion, mobile sizing and 4,800 navigation samples passed without browser errors.

The final integrated application TypeScript check (`tsc --noEmit -p tsconfig.app.json`) and
`npm run verify` passed. ESLint reported 488 existing warnings and **0 errors** on this
new develop base; stylelint, formatting, overlay focus, back links, tokens, UI kit,
i18n, error-toast and commit checks all passed. Normal Git hooks remain enabled.

## Final node-creation integration

Develop advanced again to `71181f39fb7d` before publication. Integrated source
`e887c0b90e64` resolves the sole conflict by retaining develop's exact challenge-entry
assertions. That spec now has no diff against develop; the Portuguese dictionary repair
remains isolated in its original commit.

- **7,156 tests passed in 434 files** on this integrated source: all Core/Roadmap specs,
  course routes, cohort membership and general-page specs, challenge-rule cards and quiz
  composition. This supersedes the earlier Core/Roadmap result above.
- Application TypeScript and `npm run verify` passed again. ESLint reported **0 errors**
  and 491 existing warnings on the new base; normal hooks remain enabled.
- TPI readiness checked `e887c0b90e64` against `71181f39fb7d`: **0 errors**, with the same
  pre-existing Marketplace `/o/tup` warning.
- The earlier 1,233-test Accounting/authoring run and Chrome evidence remain separate
  checks; their source scopes were not replaced by this node-creation merge.
