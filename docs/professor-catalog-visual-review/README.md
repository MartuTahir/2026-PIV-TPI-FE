# Professor catalog visual review

## Implementation

The management dashboard now consumes the existing student `OfferCardComponent`.
Its `variant` input defaults to `student`; the dashboard explicitly selects
`professor`. The host exposes `data-role` for future styles that should affect
only one variant. Shared changes to the artwork, typography or animation still
apply to both variants.

The professor variant replaces purchase controls with edit outputs on both faces.
It retains the active status, remaining/total stock, sales and optional item
validity. The page remains responsible for permissions, HTTP resources, search,
status filters and navigation. A presentation adapter preserves internal IDs and
copies the existing API values without altering stored names or descriptions.

The original flip implementation preserves both faces in the same grid cell,
uses `inert` and `aria-hidden` for the hidden face, transfers focus to the visible
action, and honors reduced motion. No detail modal is introduced.

Both catalogs use the same desktop width, grid gap and four-column layout, with
two columns on tablet and one on mobile. The family filter adjustment targets
only `app-catalog-manage-page .tabs-wrapper`: the installed UI Kit currently has
no wrapping input. Its buttons, tab selection, keyboard behavior and ARIA remain
the original library implementation. Other screens retain scrollable tabs.

## Browser evidence

Screenshots use Chromium with browser-intercepted test responses, not production
data. Application services and API contracts remain unchanged. The four test
offers cover every family and include an inactive offer.

The review matrix covers 1366 × 768, 1920 × 1080, 768 × 1024 and 390 × 844, in
light/dark themes and arcade/sober appearances. Each combination captures the
front and an in-place reverse. `results.json` records grid columns, card widths,
page overflow and tab overflow.

Interaction checks cover the full detail/back cycle, focus transfer, keyboard
family selection, status selection, case-insensitive search, no-result recovery,
editing by internal ID, and availability of editing for inactive offers. Student
card widths are compared at the same viewport. A separate long-description check
uses reduced motion and verifies that the reverse has no clipped content.

These browser fixtures validate presentation and navigation, not real backend
mutations. Existing permission and HTTP tests remain part of the unit suite.
Screenshots show the final implementation; baseline screenshots were not taken.

## Validation results

- Angular lint, Stylelint and Prettier passed. Angular lint reports 12 existing
  warnings in the authentication and core guard tests, with no errors.
- The complete unit suite passed: 228 files and 2235 tests, including the new
  management-card and adapter checks. The successful run uses
  `VITEST_MAX_WORKERS=2`; the default parallel run was interrupted after resource
  pressure and a timeout in an unrelated course-builder test.
- The production build passed. It reports CSS budget warnings across the
  application, including a 34-byte overage above the 2 kB warning budget in the
  student catalog stylesheet. No error budget was exceeded.
- All 16 browser combinations passed. Professor and student card widths match
  exactly: 317.5 px at 1366, 360 px at 1920, 352 px at 768, and 358 px at 390.
- The separate long-description/reduced-motion browser check passed.

## Repeat the browser review

`scripts/review-professor-catalog.cjs` runs the matrix against a local development
server. It requires Playwright and an installed Chromium browser. It intercepts
API responses inside its own browser context; do not use it to validate backend
behavior or real offer publication.

Set `CATALOG_REVIEW_URL` to the frontend origin and run:

```powershell
node scripts/review-professor-catalog.cjs
```

If Playwright is installed outside this repository, set `PLAYWRIGHT_MODULE` to
its package directory. If its default Chromium installation is unavailable, set
`CHROMIUM_EXECUTABLE` to an existing Chromium executable. The script closes its
browser even when an assertion fails and replaces the final screenshots and
measurements in this directory.
