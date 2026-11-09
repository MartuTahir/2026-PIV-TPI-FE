# Cemetery regression and review evidence

## Scope and base

The cemetery branch includes `origin/develop` at `67dc3b96e84d`, merged without conflicts in `154f1f6f78`. This change adds scene decoration and atmosphere only: it introduces no endpoints, event consumers/producers, migrations, organization context or permission codes. The cross-team event/call inventory is therefore **not applicable**.

## Automated regression

Run with one Angular/Vitest worker to avoid competing compiler processes:

```powershell
$env:VITEST_MAX_WORKERS='1'
npx ng test --no-watch --include='src/app/features/roadmap/engine/world-3d*.spec.ts' --include='src/app/features/roadmap/engine/*scenery.spec.ts' --include='src/app/features/roadmap/engine/cemetery-haunting.spec.ts' --include='src/app/features/roadmap/domain/world-gen/*.spec.ts'
```

Result after the merge: **352 tests passed in 30 files**. This is the related rendering/world-generation regression, not the entire application suite.

| Risk                                            | Regression evidence                                                                                        |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Decoration covers a walkable branch or islet    | World-space footprint clearance, branched paths at scales 1, 2 and 3.5, unchanged input coordinates        |
| An empty world produces invalid geometry        | Empty terrain fallback and zero-anchor haunting tests                                                      |
| Animated instances disappear at the camera edge | Every ghost/bat vertex stays inside its culling sphere over 30 simulated seconds                           |
| Hidden effects keep moving or jump on resume    | Hidden/reduced-motion pose and fog-time checks; local time is paused                                       |
| Closing/reopening worlds leaks resources        | Parent detachment; each owned geometry, material and instance buffer disposed once; safe repeated disposal |
| Cemetery FX changes other biomes                | World3d effects suites cover desert, lava, snow, meadow, Japan, pirate, space and cyberpunk                |
| Node traversal or generated map changes         | World3d navigation/barriers/avatar tests and all direct world-generation specs                             |

The new culling test failed against the initial-pose spheres before the fix (ghost overflow 0.18 and bat overflow 0.41 tile units). The implementation now reserves the full motion envelope once, retaining frustum culling without recomputing bounds every frame.

## Browser verification

```powershell
node scripts/3d/check-cemetery.mjs
```

Chrome with repository assets and the production world service passed FX on/off, room-theme changes, delayed room-background protection, reduced-motion spirit/fog/particle checks, mobile canvas/aspect sizing and teardown, with **no page, resource or shader errors**.

The four-node fixture adds 11 scenery meshes and 63,958 triangles, counting all instances. Minimum decoration-to-tile clearance after footprint radius is 2.7378 world units (required >2.5). These are geometry budgets, not a whole-scene FPS measurement. The preview substitutes a simple avatar provider and does not authenticate or exercise backend APIs. Physical mobile hardware and touch gestures remain untested.

## Scoped design/accessibility audit

The repository UI-review PR script reports no new harness blockers and no suggestions on changed lines. `roadmap/engine` intentionally owns the game art palette and is excluded from generic UI-kit suggestions under `docs/skills/ui-review/rules.md`. This PR adds no application controls, templates, translated copy or navigation links.

The scoped manual review confirmed that encounter tiles remain clear, the original node markers remain recognizable, the scene fits desktop/mobile canvases, and motion can be stopped through FX and reduced-motion settings. Existing HUD keyboard/screen-reader behavior is unchanged; this is not a claim of a full-page WCAG certification. Nielsen review: visibility of state and control/reversibility are retained through the existing FX switch; consistency is retained through the existing low-poly assets and node indicators. Background detail is lower contrast than the playable route.

## Review screenshots

### Player view, FX on

![Cemetery player view](images/cemetery/desktop-player-view.png)

### Original tabletop, FX off

![Cemetery tabletop](images/cemetery/desktop-fx-off.png)

### Mobile viewport, FX on

![Cemetery mobile view](images/cemetery/mobile-fx-on.png)

The original concept's river/bridge and a new playable entrance are outside this implementation. Local compiler overrides are ignored machine-specific files and are not required by the feature.

## Publication formatting cleanup

The latest develop base contains two Ranking adapter files that fail the repository Prettier gate. This branch applies only the formatter's line wrapping/indentation to `http-ranking.adapter.ts` and `http-ranking.adapter.spec.ts`; queries, role handling and responses are unchanged. This small inherited cleanup is included so the normal push gate can run without bypasses.

The existing Ranking adapter suite also passed: **30 tests in one file**.
