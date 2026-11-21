# Execution and limits: test cards for every graded language, targets without delay

- Branch: `feature/execution-limits-test-cards` (from `origin/develop` @ `0d0956d6a`)
- Delivery strategy: `ask-on-risk`. Forecast: about 250 authored changed lines, one PR.
- Test policy: strict TDD (RED observed before every production change), Vitest (`npx vitest run <spec>`).

## Objective

On the practical challenge "Execution and limits" tab, teachers can configure the test suite cards
for JavaScript, TypeScript and C# (not only Java), and the execution targets show up as soon as the
tab opens.

## Problem and evidence

- `auto-grading-page.component.ts:134` gates the cards on `javaTestSelectors || hasComposition`, so
  any non-Java challenge without `.tpi/composition.json` gets the "edit the test files" text.
- The backend already supports these languages: `node22-vitest` is seeded by migration
  `V45__seed_node22_vitest_profile.sql`; `dotnet10-mstest` has no migration by design and is
  registered through the admin profile API from `images/dotnet10-mstest/profile.template.json`
  (which carries its `card_types`), see `docs/app_doc/csharp-runtime.md` in `tpi-sandbox`. Whether
  it is registered and active on the deployed Sandbox is not verified from this repository.
  `SelectorSyntax.DOTNET` validates C# names
  with the Java rules (`isValidBinaryClassName` + `isValidJavaIdentifier`), which the front already
  applies to C# (`selectorKindForLanguage` returns `'java'`).
- Targets: `<app-auto-grading-page>` mounts only after the grading file loads
  (`template-authoring-v2-page.component.ts:1277`), it provides its own `ExecutionTargetStore`
  (`auto-grading-page.component.ts:107`) and loads it from an effect (`:538`); the form hides the
  field while `targetOptions()` is empty (`execution-limits-form.component.html:11`), with no
  loading state.

## Scope

- In: the card gate and the texts that branch on it; loading the targets early and a loading state.
- Out: backend changes (registering and activating `dotnet10-mstest` on the deployed Sandbox
  through the admin API, if it is not active yet), the server
  target name (renamed to "Jenkins" directly on the server, 2026-11-07).

## Tasks

- [x] T1 Show test cards for every language with a grading profile (JS, TS, C#), keep SQL on the
      text. Review the profile note and other `javaTestSelectors` branches. Route: delegated
      (writer; reading the cards section, test tree and texts prepares the write).
- [x] T2 Load execution targets as soon as the repository is known, independent of the grading
      file, and show a loading state instead of hiding the field. Route: delegated (writer; 2+
      non-trivial files: authoring page, auto-grading page, limits form).

- [x] T3 Build the test tree for plain (non-composition) Vitest and C# challenges from
      `tests/hidden/`, so the class is a dropdown and the methods are checkboxes like Java. Vitest:
      class = path relative to `tests/` (`hidden/index.spec.js`), methods = test names. C#: class =
      `Namespace.Class` of each `[TestClass]` (file-scoped and block namespaces), methods = the
      `[TestMethod]` ones. Route: delegated (writer). Evidence: sandbox `TestsArchive.java:106-115`,
      `VitestNormalizer.java:150-151`, `TrxNormalizer.java:81-83`, `runner.sh:17`, docs
      `csharp-runtime.md:23-55`.
- [x] T4 Vitest test names include their `describe` blocks joined by `" > "`, as the backend
      matches them exactly (`GradingSelect.java:30-31`, `SuiteSelection.java:38-40`). Fixes
      composition cards too. Route: delegated (same writer).

## Acceptance criteria

- A JAVASCRIPT, TYPESCRIPT or CSHARP challenge without a composition shows `app-test-cards-section`.
- A SQL challenge keeps the `autoGrading.languageFileTests` text.
- The target request starts without waiting for the grading file, and the field area shows a
  loading state while `status() === 'loading'`; failures keep the existing error callout.

- A JS/TS challenge with `tests/hidden/sum.spec.js` offers `hidden/sum.spec.js` in the class
  dropdown and its tests (with `describe > it` names) as checkboxes.
- A C# challenge with `tests/hidden/AdditionTests.cs` offers `Exercise.Hidden.AdditionTests` and its
  `[TestMethod]` methods.

## Checks

- Focused specs per task (RED then GREEN) and lint of touched files. The full suite and
  `lint:all` run only in the pre-push verify (the machine runs out of RAM otherwise).

## Progress

- T1 done (delegated writer). Gate is `selectorLanguage().gradingProfile !== null || hasComposition()`;
  the profile note picks classes vs files from `selectorKindForLanguage` (C# says classes, Vitest
  says files). `javaTestSelectors` computed removed from the page (no other users).
  - Later dropped: the profile note was removed in `auto-grading-profile-minimums` (S5, 4874b4a8bf).
  - RED: `npx ng test --no-watch --include=<auto-grading-page.component.spec.ts>`: 4 failed | 94
    passed (JAVASCRIPT, TYPESCRIPT, CSHARP cards missing; CSHARP profile note said files).
    SQL text, JAVA/JAVASCRIPT note specs were guards and passed.
  - GREEN: same command, 98 passed (98).
  - Plain JS/TS/C# have no test tree (tree reads Java and component Vitest files only), so the
    cards run with free-typed selectors validated by the dialect (`treeStatus` 'manual').

- T1 commit: 96d979313
- T2 done (delegated writer). `ExecutionTargetStore` is now provided by the authoring page, which loads
  it from `testsScope` in its constructor (only host of `<app-auto-grading-page>`). The auto-grading
  page lost its own provider and keeps a guarded effect (reset on null scope, load only when the
  store is not already loading or loaded for that scope), so it still works standalone and in its
  own spec (which now provides the store). The limits form got `targetsLoading` and shows a
  `generic-spinner` (key `autoGrading.target.loading`, es/en/pt) instead of hiding the field.
  - RED (a): `npx ng test --no-watch --include=<template-authoring-v2-page spec> --filter="requests the execution targets"`:
    1 failed ("Expected one matching request ... found none").
  - RED (b)(c): `npx ng test --no-watch --include=<execution-limits-form spec>`: 2 failed, 38 passed
    (NG0303: `targetsLoading` is not an input yet).
  - GREEN: same specs plus auto-grading-page spec in one run: 3 files passed, 519 tests passed.

- T4 done (delegated writer, done before T3). `vitestTestNames` tracks brace depth and a stack of
  `describe` titles (any depth, `describe.skip/only/each` count), returning `a > b > it`; top-level
  tests stay bare. `it.each` titles keep their `%s`/`%i` placeholders as written (the backend
  report shows them expanded, so those cases need the manual editor). `isValidVitestTestName`
  already accepts " > " (guard spec added). Composition spec expectations updated.
  - RED: `npx ng test --no-watch --include=<vitest-names spec>`: 2 failed | 10 passed (nested
    names and describe-prefixed names; top-level unchanged test passed as a guard). Then
    composition spec in test-tree-from-files.spec.ts failed on the same names until updated.
  - GREEN: vitest-names + test-tree-from-files + class-methods-validation specs: 3 files, 38+ passed.

- T3 done (delegated writer). `testTreeFromFiles` scans `tests/hidden/`: Vitest files by path below
  `tests/` (`hidden/index.spec.js`), C# through the new `csharp-test-classes.ts` (brace-depth
  scanner; `[TestClass]` top-level non-generic classes, `<namespace>.<Class>`, `TestMethod` /
  `DataTestMethod` incl. combined and separate `DataRow` lists). No selectorKind/component set.
  - RED: `npx ng test --no-watch --include=<test-tree-from-files spec>`: 5 failed | 15 passed
    (all new hidden-tests specs received `[]`).
  - GREEN: same command, 20 passed (20).

- Review fixes (PR #2414, review comment of 2026-11-07), inline:
  - 2.1 Card nouns follow the selector dialect: `TestCardsSectionComponent` says class/method only
    for a tree of Java style selectors, file/test for Vitest. RED: 1 failed (expected 'clase' to be
    'archivo'); GREEN.
  - 2.2 No spinner flash: `testsScope` uses `equal: sameTestsScope`, so a challenge reload with the
    same repository does not request the targets again (RED: "Expected zero matching requests,
    found 1"); the form spinner shows only while nothing is loaded yet (`targetsFirstLoad`), which
    also covers the reload after a save (RED: expected true to be false). GREEN.
  - 2.3 The doc comment of `targetOptions` is back on its input.
  - 2.4 The backend note above now says how `dotnet10-mstest` is provisioned.
  - Scanner: regular expression literals are skipped and a `describe` without an inline body no
    longer names the next block. RED: 2 failed; GREEN.
  - The provisioning spec of the authoring page now provides `ExecutionTargetStore` (54 specs
    failed with NG0201 at the PR head).
  - `npx ng test --no-watch --include src/app/features/challenges/practical-challenges`:
    4791 passed, 1 expected fail.

## Next step

Pre-push verify, then a new review of the PR. The deployed `dotnet10-mstest` profile still has to be
confirmed with the Sandbox team.
