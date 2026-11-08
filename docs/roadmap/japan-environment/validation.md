# Japan environment validation

Validated on 2026-11-07 (America/Buenos_Aires), after merging `origin/develop` first at
`f06347936839` and again at `b628c2dbd065`. Both merges completed without conflicts;
no hooks were bypassed.

## Results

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
