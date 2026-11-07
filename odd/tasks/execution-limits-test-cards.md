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
- The backend already supports these languages: `node22-vitest` and `dotnet10-mstest` profiles are
  active on the deployed server with their `card_types`; `SelectorSyntax.DOTNET` validates C# names
  with the Java rules (`isValidBinaryClassName` + `isValidJavaIdentifier`), which the front already
  applies to C# (`selectorKindForLanguage` returns `'java'`).
- Targets: `<app-auto-grading-page>` mounts only after the grading file loads
  (`template-authoring-v2-page.component.ts:1277`), it provides its own `ExecutionTargetStore`
  (`auto-grading-page.component.ts:107`) and loads it from an effect (`:538`); the form hides the
  field while `targetOptions()` is empty (`execution-limits-form.component.html:11`), with no
  loading state.

## Scope

- In: the card gate and the texts that branch on it; loading the targets early and a loading state.
- Out: backend changes (a migration seeding `dotnet10-mstest` is a separate follow-up), the server
  target name (renamed to "Jenkins" directly on the server, 2026-11-07).

## Tasks

- [x] T1 Show test cards for every language with a grading profile (JS, TS, C#), keep SQL on the
      text. Review the profile note and other `javaTestSelectors` branches. Route: delegated
      (writer; reading the cards section, test tree and texts prepares the write).
- [x] T2 Load execution targets as soon as the repository is known, independent of the grading
      file, and show a loading state instead of hiding the field. Route: delegated (writer; 2+
      non-trivial files: authoring page, auto-grading page, limits form).

## Acceptance criteria

- A JAVASCRIPT, TYPESCRIPT or CSHARP challenge without a composition shows `app-test-cards-section`.
- A SQL challenge keeps the `autoGrading.languageFileTests` text.
- The target request starts without waiting for the grading file, and the field area shows a
  loading state while `status() === 'loading'`; failures keep the existing error callout.

## Checks

- Focused specs per task (RED then GREEN), then `npm run test` and `npm run lint:all`.

## Progress

- T1 done (delegated writer). Gate is `selectorLanguage().gradingProfile !== null || hasComposition()`;
  the profile note picks classes vs files from `selectorKindForLanguage` (C# says classes, Vitest
  says files). `javaTestSelectors` computed removed from the page (no other users).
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

## Next step

Full `npm run test` and `npm run lint:all` in CI/the main checkout (not run here: memory limit).
