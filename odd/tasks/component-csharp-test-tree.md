# Component C# test classes in the auto-grading test tree

## Objective

List the C# hidden test classes of a composition component (for example `tests/components/api/hidden/*.cs`) in the auto-grading test tree, so the professor can build cards for a C# backend next to a JS/TS frontend.

## Problem

Practical relocates the C# hidden tests of a stack challenge to `tests/components/api/hidden/`. `testTreeFromFiles` only parses `.cs` under the legacy `tests/hidden/` root, so component C# classes disappear from the selector.

## Scope

- `src/app/features/challenges/practical-challenges/auto-grading/data-access/test-tree/test-tree-from-files.ts`
- `src/app/features/challenges/practical-challenges/auto-grading/data-access/test-tree/test-tree-from-files.spec.ts`

Out of scope: per-component grading profile, writing `suite_to_component`, the card UI ambiguity when two components share a class name (cards store only `className`; known follow-up).

## Constraints

- Reuse `csharpTestClasses`; C# keeps `selectorKind: 'java'` (no new dialect).
- Key `component\0name`, like the Java and Vitest component classes.
- Strict TDD: observe RED first.

## Tasks

- [x] T1 — Verify in the Sandbox that a component C# suite matches `select.classes` by `<namespace>.<Class>` (same as legacy `tests/hidden/*.cs`). Route: delegated (writer, read prepares the write).
- [x] T2 — RED/GREEN: component `.cs` classes listed with `component` and `selectorKind: 'java'`; legacy regression; same class name in two components kept twice; doc comment updated. Route: delegated (writer, Sonnet, requested by the user).

## Acceptance criteria

- A composition with `tests/components/api/hidden/StudentsTests.cs` and `tests/components/web/greeting.test.ts` yields both classes, the api one with `component: 'api'`, `selectorKind: 'java'` and its methods.
- Legacy `tests/hidden/*.cs` output is unchanged.

## Checks

- Focused spec: `npx ng test --no-watch --include <spec>` (or `npm test`).
- `npm run lint:all`.

## Delivery

Strategy: `single-pr` (forecast < 100 authored lines). RDD: off (global), ordinary policy.

## Progress

- Branch `feature/component-csharp-test-tree` from `origin/develop` 654c3de46f, worktree `../2026-PIV-TPI-FE-csharp-tree` (main checkout has an untracked file that conflicts with develop).

## Evidence

- T1: Sandbox `api/src/main/java/ar/edu/utn/frc/tup/p4/grading/domain/config/SelectorSyntax.java:19-21` defines `DOTNET` as "a namespace-qualified MSTest type" for `select.classes`; the syntax depends on the profile runtime, not on the test path. `docs/app_doc/csharp-runtime.md:23-26` gives `Exercise.Hidden.AdditionTests` as the format. Ambiguity: the same doc says the first delivery excludes "composicion de proyectos", so component C# suites are not documented; continued with `<namespace>.<Class>` as in the legacy path.
- T2 RED: 2 new tests failed (20 passed) before the change. GREEN: 22/22 passed after. Legacy `tests/hidden/*.cs` is already covered exactly by the existing C# specs (`toEqual` without `component`/`selectorKind`), so no extra regression test.
- Runner: `ng test --include` fails in this worktree (symlinked `node_modules` predates develop deps, `driver.js` missing); focused spec run with `npx vitest run --environment node <spec>`.
