# Bug fixing and refactoring in TypeScript and JavaScript - plan

Status (2026-11-08): **implemented for TypeScript, JavaScript prepared and off**. Sections 1 to 6 are the original plan and describe
the state before the work; sections 7 to 14 record what was decided and done, increment by increment. What remains is the real
Sandbox proof. Scope: the same pull requests as the Spring Boot typed
challenge work (FE `feature/spring-boot-typed-challenge-starter`, BE `feature/spring-boot-typed-challenge-layout`).

What is read from code is marked **[code]**. What is inferred and still needs a spike is marked **[spike]**.

## 1. Where things stand today

| Piece                       | TypeScript                                                                                                                                                                                                                                                                      | JavaScript                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Catalog entry               | available, 5 pairs (algorithms, code completion, bug hunting, peer review, sokoban); no BUG_FIXING, no REFACTORING [code, local catalog]                                                                                                                                        | `available: false`, "runtime resolver is unavailable" [code]                                          |
| Toolchain                   | enabled, base template `base-template-typescript` pinned, profile `node22-vitest` [code]                                                                                                                                                                                        | `app.toolchain.javascript.enabled=false`, no base template repository or sha [code]                   |
| Bug fixing gate             | refused: `ChallengeLanguagePolicy` allows BUG_FIXING only for Java [code]                                                                                                                                                                                                       | same                                                                                                  |
| Refactoring gate            | refused: allowed only if a refactoring analyzer supports the language [code]                                                                                                                                                                                                    | analyzer exists (`JavaScriptStaticAnalyzer`), so the gate would pass, but the toolchain is off [code] |
| Refactoring analyzer        | none registered for TypeScript (`RefactoringStaticAnalysis` holds the Java and JavaScript analyzers) [code]; whether the JS one can read `.ts` is unknown [spike]                                                                                                               | yes (naming, class size, complexity) [code]                                                           |
| Editor preview (bug fixing) | refused: `BugFixPreviewService` accepts Java only (`PRACTICAL_BUG_FIX_PREVIEW_LANGUAGE_UNSUPPORTED`) [code]                                                                                                                                                                     | same                                                                                                  |
| Draft layout rules          | Java only: `.java` suffix, `src/test/java`, `tests/src/test/java`, hidden path `src/test/java/ar/edu/utn/hidden/` hard-coded in `DraftSnapshot`, `DraftPathClassifier`, `PreviewFileValidation`, `ChallengeTemplateContent`, `WorkspaceService`, `GitHubProviderAdapter` [code] | same                                                                                                  |
| Template shape              | `src/index.ts`, `visible/index.test.ts`, `tests/hidden/*.test.ts`, `tests/reference/`, `tests/grading.yml` with `profile: node22-vitest`, suites select by file and by `describe > it` name [code, `docs/integration/typescript-template`]                                      | none                                                                                                  |
| Front                       | the selector already follows the catalog (`offeredOptions` and the pair rules), so it shows a language for a modality as soon as the backend publishes the pair; samples exist only for Java and Spring Boot [code]                                                             | same                                                                                                  |

Consequence: the front selector needs no change to show the new pairs. The real work is in the backend (a language-neutral
layout and the gates) and in new sample fixtures in the front.

## 2. The decision that shapes everything: TypeScript first, JavaScript second

- **TypeScript** has a toolchain, a pinned base template and a Sandbox profile name. Its blockers are code in this repository.
- **JavaScript** cannot create any challenge today: no base template repository, toolchain disabled, runtime resolver off. A
  JavaScript bug fixing or refactoring challenge needs, before any code of ours matters, (a) a `base-template-javascript`
  repository in `Plataforma-Unificada-TPI` with a pinned commit and (b) the toolchain enabled and a runner image. You decided
  not to modify the base templates, and creating one is a different action. So JavaScript is **blocked outside this PR**.

Recommendation: deliver TypeScript end to end in this PR, and leave JavaScript ready on the code side (the layout is neutral,
the policy lists it) but off until its base template and runner exist. Confirm this split before starting (question 1).

## 3. Increments

Each increment is small, has a done-condition, and keeps the Java behavior unchanged (the existing tests are the guard).

### J0 - Spikes, no product code

- **J0.1** Can the Sandbox profile `node22-vitest` run a bug fixing flow today? Read `docs/app_doc/typescript-activation.md`
  and ask the Sandbox owners whether the profile is deployed with a digest and whether `component_stacks` apply to it.
  Done when: a yes or no with the evidence. If no, everything after J2 can be built and tested with fakes but not proven.
- **J0.2** Does `JavaScriptStaticAnalyzer` parse TypeScript (type annotations, interfaces, generics)? Run it on the
  `docs/integration/typescript-template` sources and on a refactored version. Done when: report of what it reads and what it
  skips, and a decision: reuse, extend, or write a TypeScript analyzer.
- **J0.3** Fix the TypeScript layout convention for these two types. Proposal from the existing template: production code in
  `src/`, visible tests in `visible/`, private tests in `tests/hidden/`, reference in `tests/reference/`, config in
  `tests/grading.yml`. Done when: written down and agreed (question 2).

### J1 - Backend: a language-neutral test layout

- Introduce one small abstraction (per language: source suffixes, visible test roots, private test root, hidden-test
  predicate) and move the Java literals behind it. The Java instance holds exactly today's strings.
- Touch points: `DraftSnapshot`, `DraftPathClassifier`, `PreviewFileValidation`, `LocalBugFixPreviewRunner` (suffix), and
  the hidden-path checks in `ChallengeTemplateContent`, `WorkspaceService`, `GitHubProviderAdapter`.
- Done when: every existing Java test passes unchanged, and new tests prove the TypeScript instance (accepts
  `visible/x.test.ts` and `tests/hidden/x.test.ts`, refuses a test outside them, still refuses `..`).
- Risk: the `misplacedTests` hardening of this branch must hold for the new roots (add the `..` cases for them).

### J2 - Backend: gates and previews

- `ChallengeLanguagePolicy`: BUG_FIXING allowed for TypeScript (and JavaScript when its toolchain is on); REFACTORING allowed
  for a language with an analyzer.
- `BugFixPreviewService`: replace the Java-only check with "the language has a layout and a Sandbox profile".
- Baseline and preview send the profile of the language (`node22-vitest`) and `component_stacks` the way they do for Java.
- Catalog: the new pairs appear on their own because `challengeTypes()` calls the policy; add a test that TypeScript
  publishes BUG_FIXING and REFACTORING with `frontend_kind none` and no persistence.
- Done when: unit and wire tests for baseline, preview and policy pass for TypeScript, plus the Java suites.

### J3 - Backend: TypeScript refactoring analysis

- Depends on J0.2. Register the analyzer for TypeScript, with metrics and the policy defaults (naming, size,
  complexity). Keep the UPPER_CASE constant finding in mind: it hit Java refactorings (see the coverage round); check that
  the TypeScript naming rule does not penalize `SCREAMING_CASE` constants, or document it.
- Done when: an analyzer test on a real TypeScript starter and a behavior-preserving refactoring shows the improvement
  threshold is reachable, like `RefactoringAnalyzerComposedLayoutTest` does for Java.

### J4 - Frontend: samples

- New fixtures for TypeScript bug fixing and refactoring (a small, real exercise each, with visible and private tests, the
  `grading.yml` for `node22-vitest`, and a README), next to the Java ones, and the same "Cargar desafío de ejemplo" action
  and untouched-template warning, keyed by language and type instead of only by Spring stack.
- i18n: README copy and notices in es, en, pt (the alignment spec already guards the three languages).
- Done when: fixture specs and page specs pass; the ownership map keeps what must stay (`package.json`, `tsconfig.json`).

### J5 - Proof on real bytes

- Like the H2 proof: apply the fixtures to a copy of the real TypeScript base template and run `npm ci` and `vitest`.
  Bug fixing: some visible pass, the private suite fails, the one-line fix makes it pass. Refactoring: the regression tests
  pass before and after. Done when: numbers recorded in this document.

### J6 - Docs and review

- Update `docs/app_doc/bug-fixing.md` (the "Java-only rule" paragraphs), `composition-v2.md` if layouts are mentioned,
  `CHANGELOG.md`, and this plan with the results. Run the BE related set, `mvn verify` pieces that pass, FE related specs,
  lint, i18n.

## 4. Order and dependencies

J0 (all three) -> J1 -> J2 -> J3 (needs J0.2) -> J4 (needs J0.3, can start after J1 with fakes) -> J5 -> J6.
J1 and J4 can be done in parallel by two people.

## 5. Risks and what this plan does not cover

- **Sandbox**: nothing here proves a real correction until a Sandbox with `node22-vitest` runs it. Same limit as the Spring
  work: unit and wire tests and real-bytes proof, no end to end.
- **PR size**: this adds a cross-cutting refactor (J1) to a branch that is already large. If the review asks for it, J1 can
  go first as its own small PR with no behavior change.
- **JavaScript** stays off (section 2). The plan makes it a configuration step later, not a rewrite.
- **Frontend frameworks** (Angular next to a TypeScript backend) are out of scope: the catalog already refuses
  `frontend_kind` for these types.
- **Mesh test**: the catalog and the selector can be checked in the local hybrid mode; creating and loading the sample still
  needs a backend with its integrations (see the demo mode discussion).

## 6. Questions to settle before J0

1. TypeScript now and JavaScript prepared but off. Agreed?
2. TypeScript layout for these types: `src/` + `visible/` + `tests/hidden/`, as the existing template. Agreed?
3. Who can confirm the state of the `node22-vitest` profile in the Sandbox?
4. Refactoring in TypeScript: reuse the JavaScript analyzer if J0.2 shows it reads TypeScript, or write a dedicated one?

## 7. Decisions (2026-11-08) and J0 results

Decisions by the author: TypeScript now, JavaScript prepared and off; TypeScript folders stay as the existing template
(`src/`, `visible/`, `tests/hidden/`, `tests/reference/`, `tests/grading.yml`); reuse the JavaScript analyzer if it serves.

- **J0.3 closed:** layout as above.
- **J0.2 closed, measured:** the JavaScript analyzer does NOT serve TypeScript as it is. It only reads `.js`, `.mjs` and `.cjs`
  (`JsProject.EXTENSIONS`) with the tree-sitter JavaScript grammar. Same source, run with a throwaway test (deleted):
  - TypeScript file named `.ts`: ignored, report 100.00 complexity and 100.00 style with no findings (it saw no files).
    This is the dangerous case: a TypeScript refactoring would start at a perfect score and could never improve.
  - TypeScript with annotations or an interface, named `.js`: `parseFailure=true`, no scores.
  - The same logic without types, as JavaScript: complexity 52.00, style 95.00, cyclomatic 5, nesting 3, findings for the
    nesting and the repeated literal. So the metrics work once the grammar matches.
  - Decision for J3: reuse the metric logic and make `JsProject` grammar-aware, adding the grammar
    `io.github.bonede:tree-sitter-typescript:0.23.2` (exists on Maven Central; the JavaScript grammar here is 0.25.0 and
    C# is 0.23.1 on the same runtime 0.26.6, so mixing versions already works). Register a TypeScript analyzer next to the
    JavaScript one, with `.ts` and `.tsx`. A new test must pin that a `.ts` file is never silently scored as 100.
    Cost: one new dependency and a check that the TypeScript node names match what the metrics read (`function_declaration`,
    `if_statement`, `class_declaration`, ...).
- **J0.1 open:** the state of the `node22-vitest` profile in the Sandbox. The author can give access to the server so it can be
  read; nothing is assumed until then.

## 8. J1 scoping result (2026-11-08): the layout abstraction already exists

Reading the backend before touching it changed the size of J1 and J2.

- `engine/toolchain/ProjectLayout` is already a language-neutral record (project descriptor, main source, hidden tests root,
  visible tests directory, public tests root, test source extensions and name endings, required extra files, grading file),
  with instances for Java, JavaScript, TypeScript, C#, Angular and the frontends, served by `ToolchainRegistry.layoutOf`.
  `TypeScriptProjectLayout` already says: `package.json`, `src/index.ts`, hidden `tests/hidden`, visible `visible`, extensions
  `ts mts cts`, `tsconfig.json` required, grading file required. That is the folder structure the author chose, so no new
  abstraction is needed.
- **Refactoring is already layout-aware.** `RefactoringBaselineService` and `RefactoringPreviewService` resolve
  `layoutOf(language)` and build `RefactoringDraftSnapshot.of(layout, files)`. What stops a TypeScript refactoring is only
  the policy (an analyzer must support the language) and the missing TypeScript analyzer, which is J3, plus the toolchain.
- **Bug fixing is the one that is Java only in its own code.** `DraftSnapshot`, `DraftPathClassifier`, `PreviewFileValidation`,
  `LocalBugFixBaselineRunner` and `LocalBugFixPreviewRunner` repeat Java strings instead of reading a layout, and
  `BugFixPreviewService` refuses any language but Java. So J1 becomes: make the bug fixing draft classes take a
  `ProjectLayout`, mirroring `RefactoringDraftSnapshot.of(layout, files)`, with the Java layout giving exactly today's results.
- The hidden-path literals in `ChallengeTemplateContent`, `WorkspaceService` and `GitHubProviderAdapter`
  (`src/test/java/ar/edu/utn/hidden/`) belong to the legacy Java starter shape, which `ProjectLayout.legacyStarterLayout`
  already marks as a Java-only tolerance. They are NOT expected to need a change for TypeScript; verify with a test that a
  TypeScript template (tests wrapper) is not touched by them before closing J1.

Revised order: J1 (bug fixing draft classes on `ProjectLayout`) -> J2 (policy and preview gate for bug fixing) -> J3
(TypeScript analyzer, which also unlocks refactoring) -> J4 -> J5 -> J6. J1 is smaller than first written; J3 carries the
refactoring work.

## 9. J0.1 closed (2026-11-08): the Sandbox profile is live

Read on the server by the author (read-only query of three columns of `grading_profile`): `node22-vitest` is **active** and its
image is `ghcr.io/2026-p4-be/sandbox-node22-vitest@sha256:f9fbf46fdcf70f275df39a097390d3ddee85e4d1e7a676d4c2cb23afb3081889`,
the same repository as the image present on the server. The seed in the Sandbox repository (`data.sql`, V45) still names an
older image of another owner; the live row was updated, as `typescript-activation.md` describes.

Limits of this evidence, said plainly: the digest in the row was not compared with a digest of the local image (the server
shows none); and nothing was run through the profile. It proves the profile exists and is active, not that a bug fixing or
refactoring run completes. That stays to be proven by a real run once the code is in place.

## 10. J1 design (2026-11-08): what has to become layout-aware, and one point that is not just paths

Read, not yet changed. Bug fixing code that must read a `ProjectLayout` instead of Java literals:

1. `DraftSnapshot.of(files)` -> `of(layout, files)`: the split (production, visible, private), the production check
   (`.java` -> `layout.isSourceFile`, descriptor from `layout.projectDescriptor()`), the visible-tests rule (`/src/test/`),
   the private root (`tests/src/test/java/` -> `layout.hiddenTestsRoot()` under the tests wrapper) and `misplacedTests`.
   A one-argument `of(files)` stays and means the Java layout, so every existing caller and test keeps its behavior.
2. `DraftPathClassifier`: `isTestInput` (Maven tree `/src/test/`, name endings) and `isProductionJava`
   (`.java`) get layout-aware versions; the Java ones stay as wrappers.
3. `PreviewFileValidation.validate`: "Preview requires Java source files" and the `.java` check use the layout.
4. `LocalBugFixBaselineRunner` / `LocalBugFixPreviewRunner`: the code-source filter and the suffix.
5. `BugFixPreviewService` and `BugFixPreviewSnapshotStore`: resolve the layout from the challenge language
   (`toolchains.layoutOf(language.templateLanguage())`, as `RefactoringBaselineService.layoutOf` does) and pass it down.

**The point that is not only paths: how a private case is recognized.** `DraftSnapshot.isPrivateCase(caseId, privateClasses)`
reads a Java id `Class#method` and compares class names. Vitest cases are built by `VitestJunitReportMapper` as
`<suite>#<name>#<index>` where the suite is the test file, and the private tests are named in `tests/grading.yml` by file
(`hidden/index.test.ts`). `DraftPreviewVerdict` and `BugFixPreviewEntity` use this to tell a visible failure from a private
one, which decides the verdict ("the visible tests pass and the private ones fail" is what makes the bug real). So J1 also
needs a per-layout notion of "the private suite of a case": for TypeScript, the suite file path under `hidden/`.
It must be specified and tested with the real ids Vitest emits, not assumed; a first step is to capture one real
`junit.xml` from the `node22-vitest` runner for the TypeScript template (visible and hidden failing) and pin the ids in a test.

Not expected to change: the `src/test/java/ar/edu/utn/hidden/` literals of `ChallengeTemplateContent`, `WorkspaceService` and
`GitHubProviderAdapter` (legacy Java starter shape). A test must show a TypeScript tree passes through them untouched.

Order inside J1: (a) layout parameter with Java defaults and all Java tests green; (b) TypeScript instance tests for the
split, `misplacedTests` (including `..`), and the production/visible/private classification; (c) private-case recognition
for Vitest ids with a captured sample.

## 11. J1 (a) and (b) done, (c) proven (2026-11-08) - backend, not committed

- **Real Vitest output captured.** Vitest 3.2.7 on the base template, run the way the Sandbox lays it out (`visible/` and the
  hidden test moved to `hidden/`): the starter with the bug fails 3 of 3 (2 hidden, 1 visible); the same project with the
  one-character fix passes. The suite and `classname` are the file path (`hidden/index.test.ts`) and the case name is
  `describe > it`. Stored as `src/test/resources/engine/vitest/typescript-bug-starter.xml` and `typescript-bug-fixed.xml`.
- **(a) layout-aware draft classes, Java unchanged.** New `bugfix.domain.DraftLayout` reads a `ProjectLayout`: a mirrored layout
  (Maven) keeps the private tree under `tests/` repeating the public one; a separate layout (TypeScript) keeps `visible/` and
  `tests/hidden/`. `DraftSnapshot` carries it (`of(layout, files)`, `of(files)` still means Java), and `DraftPathClassifier`
  and `PreviewFileValidation` take it with Java wrappers. All Java messages are byte for byte the same. Result: the existing
  bug-fixing, validation and classifier tests pass without edits (198 before the new tests).
- **(b) TypeScript cases, 24 new:** `DraftSnapshotTypeScriptTest` (14: split by role, private suite by file, reference and
  grading not counted as private tests, what a draft lacks with the `TypeScript` label, tests outside `visible/` and
  `tests/hidden/` misplaced, `..` always misplaced, backslash read as slash, Java tests not read as TypeScript, path
  classification, both layouts' roots), `PreviewFileValidationTypeScriptTest` (6), `TypeScriptBugFixVerdictTest` (4).
- **(c) private-case recognition needed no new rule.** `DraftSnapshot.isPrivateCase` already matches the text before `#`
  exactly; by storing the private suite of a separate layout as the file path under the wrapper (`hidden/index.test.ts`) the
  real Vitest ids classify correctly: over the real starter report the 2 hidden failures are private and the visible one is
  not, the verdict is READY; over the fixed report it is INVALID with `NO_FAILING_TEST`; without private tests it is FAILED.
- **Mutation check:** making `privateSuiteName` return null for a separate layout fails 6 of the new tests; restored.
- **Static checks:** Checkstyle 0 violations; PMD reports nothing for the touched classes. Related set 750 passed (bug
  fixing, refactoring, Vitest mapper, language policy, technology catalog).
- **Not done in J1, deliberately:** the callers (`BugFixPreviewService`, `BugFixPreviewSnapshotStore`, the local runners) still
  pass Java. Resolving the layout from the challenge language and removing the Java-only gate belong to J2, together with the
  policy. Nothing user-visible changes yet.
- **Still to verify in J2:** whether `VitestJunitReportMapper` marks the visible suite of a `.ts` file as visible. It tells
  suites apart with the JavaScript layout name endings (`.test.js`); the parse here worked because the test passes the
  instructor suites explicitly, but the visibility of a `.ts` case was not asserted.

## 12. J2 (bug fixing) result - 2026-11-08

- `DraftLayout.forLanguage(language)` gives the layout of JAVA, TYPESCRIPT and JAVASCRIPT, and nothing for C# or SQL.
- `BugFixPreviewService` resolves the language first, then validates files and the draft with its layout. The Java-only
  gate is gone; a language without a layout still answers `PRACTICAL_BUG_FIX_PREVIEW_LANGUAGE_UNSUPPORTED`.
- `BugFixPreviewSnapshotStore`, `LocalBugFixBaselineRunner` and `LocalBugFixPreviewRunner` read the layout of the run
  language. The Sandbox runners already sent the toolchain profile of the language (`node22-vitest` for TypeScript).
- `ChallengeLanguagePolicy`: BUG_FIXING is creatable in JAVA and TYPESCRIPT. JAVASCRIPT stays off until
  `app.challenge.bug-fixing.javascript.enabled=true`, even with its toolchain on.
- Catalog: TypeScript publishes BUG_FIXING with `frontend_kind none` and no persistence; JavaScript does not.
- REFACTORING for TypeScript is still refused: it needs the analyzer (J3).
- Findings: `VitestJunitReportMapper` only affects the local Node runner, and `LocalRunnerRouter` has no TypeScript
  runner, so TypeScript bug fixing needs the Sandbox (kafka mode). Real suites are file paths, which `isPrivateCase`
  already handles. `TemplateInstructorTestFilesProvider` keeps `tests/...` paths as they are, so TypeScript hidden tests
  reach the Sandbox unchanged; its Java literals only touch the local path, which TypeScript never uses.
- Tests: preview service (3 new), policy (4 new), catalog (1 new); 14+22+... related classes green; Checkstyle 0, PMD clean.

## 13. Merge of develop and J3 (refactoring analysis) - 2026-11-08

- Both branches merged with `develop` (BE #521 included). BE conflict: CHANGELOG only, both sections kept. FE conflict:
  the modality-first selector of this branch wins over the "ticking moves the type" behavior of develop. The `typeMoved`
  signal and its notices stay, but the type never moves, so two develop tests were replaced by one that asserts it stays.
  Product note: if develop's behavior is wanted back, this is the place to decide it.
- develop already brought the TypeScript grammar and `JsProject.of(files, Dialect)`. J3 reused them:
  `JavaScriptStaticAnalyzer` takes a dialect (`JavaScriptStaticAnalyzer.typeScript()`), registered for refactoring in
  `EngineConfiguration`. No second analyzer was written.
- Two defects found by the TypeScript tests, fixed at the source and shared with JavaScript:
  1. `export const MAX_ITEMS` was not read as a module-level constant, so exported UPPER_CASE constants were penalized.
  2. A project with no file of the dialect scored 100 (no parse failure). It now reports a parse failure.
- REFACTORING is creatable in TypeScript only when its analyzer is wired, and the catalog publishes it with
  `frontend_kind none`. JavaScript stays off.
- Tests: 8 analyzer, 4 refactoring metrics, 1 catalog, 1 policy (new); 574 related tests green, Checkstyle 0, PMD clean.

## 14. J4 samples and J5 real-bytes proof - 2026-11-08

- New fixtures: `sample-typescript-bug-fixing.fixture.ts`, `sample-typescript-refactoring.fixture.ts` and the shared
  `sample-typescript-scaffold.ts`. The authoring page offers them for a TypeScript bug-fixing or refactoring challenge
  (not for other TypeScript types, not over `components/`), warns when the base template's `add_numbers` exercise is
  still there, and previews TypeScript bug-fixing drafts (`bugFixPreviewProblem` now takes the language).
- READMEs in es/en/pt; `unavailableNotJava` copy now says Java, plus TypeScript for these two types.
- Proof with the exact bytes of the builders (TypeScript 5.9.3, Vitest 3.2.7, files laid out as the Sandbox does):
  - Bug fixing: `tsc` passes; starter 10 tests, 2 failing, both in `hidden/boundary.test.ts`, visible tests green;
    changing `>` to `>=` gives 10 of 10.
  - Refactoring: `tsc` passes; starter 11 of 11 and a reference refactoring 11 of 11. The backend analyzer reads the
    starter as complexity 0 and style 92, the reference as complexity 74 and style 100: the policy (25% complexity,
    0% style regression) is met.
- The reference run exposed a third analyzer defect, fixed in the backend: string literal types and module paths were
  counted as duplicated literals, which made a correct refactoring look worse than the starter.
- Not run: the Sandbox itself (no kafka mode locally), a real create-and-publish flow, JavaScript samples (off by design).
- Tests: 11246 FE tests in `challenges` and the node-create page pass.

## 15. What remains: the proof with a real Sandbox

Everything above is verified with unit tests, the real Vitest reports and the backend analyzer. Nothing has run through the
Sandbox. With an environment that has it (kafka mode, `node22-vitest` active, the TypeScript base template pinned):

1. Create a TypeScript BUG_FIXING challenge, load the sample, save. Expect the baseline `READY` with 2 failing private cases
   (`hidden/boundary.test.ts`) and the visible ones green.
2. Run the draft preview with the unmodified sample: same result. Change `>` to `>=` in `src/shipping.ts`: the preview
   reports no failing test (`INVALID`, nothing to fix).
3. Create a TypeScript REFACTORING challenge, load the sample, save. Expect the starter run green (11 of 11) and the
   analyzer baseline: complexity 0, style 92.
4. As a student, solve each one and submit. A fixed bug passes; a refactoring that keeps the behavior and simplifies the code
   meets the policy, and one that changes a price fails a regression test.
5. Confirm the catalog hides the pairs when the TypeScript toolchain is off, and that JavaScript bug fixing is refused until
   `app.challenge.bug-fixing.javascript.enabled=true`.

If a step fails, record the exact response here before changing code.
