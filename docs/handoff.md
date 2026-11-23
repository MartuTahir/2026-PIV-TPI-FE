# Challenge library review follow-up

## Scope and location

- Branch: `feature/redesign-challenge-library`.
- Existing PR: #271, targeting `feature/redesign-core`.
- Review corrections are versioned on this branch and update the existing PR through its branch;
  no merge or direct remote PR edits were performed.

## Changes and decisions

- Restrict breadcrumb navigation to the catalog item; test current/unknown items.
- Omit unsupported metadata columns; retain one notice instead of repeated unavailable cells.
- Remove row-level disabled clone actions; explain unavailable cloning in the preview only.
- Use the returned row count for GenericTable page size to avoid secondary pagination or
  truncation. GenericPagination remains the sole server pagination control.
- Remove the duplicate document Escape listener; preserve CDK focus trapping/restoration.
- Remove the duplicate search text label; keep the input accessible name and clarify that the
  title filter is page-local and clears when changing pages, in Spanish and English.
- Remove host token remapping and use the secondary text token directly.
- No changes to services, contracts, dependencies, shell, navbar, sidebar or UI kit.

## Files

- Challenge library component TypeScript, template, CSS and spec.
- Challenge library README.
- `src/assets/i18n/es.json` and `en.json` (challengeLibrary keys only).
- This handoff.

## Validation and remaining work

- Browser QA used Playwright-intercepted synthetic responses outside the repository, not
  application fallbacks. Scripts, screenshots and results are under the system temporary folder.
- Confirmed eight visible rows, one pager, server page change with cleared filter, current
  breadcrumb staying put, preview Escape dismissal with focus restoration, error/retry and empty.
- No page overflow at 320, 720 or 1440 CSS pixels in sober light/dark themes.
- A 200% CSS-zoom emulation at a 1440px viewport also has no page overflow; this is not a
  manual browser-toolbar zoom test. The confirmation pass used reduced-motion preference.
- Typography/radius tokens resolve to 32px, 14px, 12px and IBM Plex Sans in sober appearance.
- The theoretical badge passes axe contrast checks in both themes.
- Removing shared-token overrides exposes existing UI 0.5.0 light-theme contrast failures:
  breadcrumb 4.34:1, table headers 3.86:1. Dark-theme scoped axe checks pass. A separate UI-kit
  change is needed; no global overrides or dependency changes were made. Do not claim axe clean
  in light theme or full WCAG compliance. UI-kit issue creation requires coordination.
- Manual NVDA and real-backend authenticated integration remain pending.
- The configured local challenge backend on port 8096 had no listener; a read-only connectivity
  probe returned HTTP 000. Browser fixtures do not establish backend compatibility.
- Production build is not run: repository instructions prohibit local `ng build`.
- Final `npm run verify` passed: 299 test files, 3060 passing tests and one expected failure.
  This includes all 20 library tests. ESLint reports 28 warnings in unrelated files, no errors;
  Stylelint and Prettier pass. The runner also reports two jsdom canvas-not-implemented warnings.
  Earlier runs exposed a duplicate CSS selector and an overbroad disabled-button test assertion;
  both were fixed before this successful full run.
- Development compilation through `ng serve` passed. The local server is on port 4271; normal
  browsing still requires real authentication/backend services. QA interception existed only
  inside the external Playwright browser context.
- Impeccable's mechanical detector returned no findings. Its accessibility audit informed the
  explicit UI-kit contrast dependency above; automated checks do not replace NVDA.

## UI-kit follow-up draft (not published)

UI 0.5.0 sober light appearance uses muted text for the breadcrumb catalog link and GenericTable
headers. Axe reports 4.34:1 against the page background and 3.86:1 against the header surface,
respectively (required 4.5:1). Reproduce on `/challenges/library`, sober/light, at desktop or
320px. Fix the relevant shared foreground tokens/styles in the UI repository and retest both
themes; do not restore this page's removed host-level overrides.

The user requested ongoing handoff updates. Adding this rule to AGENTS.md still requires their
confirmation; AGENTS.md has not been changed.

## Core synchronization

- Merged `origin/feature/redesign-core` into `feature/redesign-challenge-library` with a merge
  commit, without rebase or force push.
- Resolved `challenges.routes.ts` by retaining both the Library route and core's Version History
  route before the generic `:challengeId` matcher.
- Resolved `en.json` and `es.json` additively, retaining both `challengeLibrary` and
  `challengeHistory` dictionaries plus all other core translations.
- No service, API contract or Challenge Library behavior was changed during conflict resolution.
- Focused validation after resolution passed 3 test files and 31 tests (Library, Version History
  and dictionary parity).
- Full `npm run verify` passed after the merge: 313 test files, 3231 passing tests and one
  expected failure. ESLint reports 29 warnings in pre-existing files and no errors; Stylelint and
  Prettier pass. The test runner reports the two known jsdom canvas warnings.

## Pagination focus follow-up

- Addressed the post-review finding where loading a server page destroyed the table and pager.
- The component now retains the last successful snapshot during pagination and renders a compact
  spinner in reserved toolbar space. Initial loading and error states keep their existing behavior.
- Page changes are ignored while a request is already in flight.
- The Library regression test verifies that the table, sole server pager and focused Next button
  remain mounted during loading and after the response.
- External Playwright QA with a 900 ms delayed page response confirmed 8 rows, one pager, retained
  focus and identical 883.578125 px container height before, during and after loading. The script
  and evidence remain outside the repository.

## Roadmap global theme rebase

- Rebasing `fix/roadmap-global-theme` onto `origin/develop` at `bba99` completed without manual
  conflicts. Git dropped the former global-write removal commit because `develop` already contained
  that exact change.
- Preserved the roadmap-local `environment()` (`tabletop`/`arcade`), effects, `.rm-scope`,
  `.rm-dark`, biomes, maps and 3D engine. The UI kit theme service and `SkinService` were untouched.
- Removed only the unconsumed legacy `_theme`, `toggle()`, `read()`, `arcade-dark`/`arcade-light`
  state and persistence. The guarded `mock-theme` cleanup remains temporarily with a removal TODO.
- Files changed by the functional work are
  `src/app/features/roadmap/data-access/theme/theme.service.ts` and its new spec; this handoff records
  the synchronization work.
- A repository-wide search found no live consumers or orphaned `[data-theme="arcade-*"]` selectors.
  Historical screenshot names under `docs/pr-146` and unrelated services with methods named
  `toggle()`/`read()` were intentionally left unchanged.
- Clean `origin/develop` baseline: 335 test files, 3460 passing tests, one expected failure. Branch:
  336 test files, 3464 passing tests, one expected failure. `npm run verify` passed with Node 22.22.3;
  lint has 32 pre-existing warnings and no errors. No `ng build` was run.
- The rebased history was published using `--force-with-lease`. PR #301 remains a draft against
  `develop`, is mergeable, and awaits its GitHub `lint-test-build` check. Visual QA remains deferred
  until roadmap content is complete.
