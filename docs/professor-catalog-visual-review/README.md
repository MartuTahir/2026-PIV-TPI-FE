# Professor catalog visual review

## Compact summary follow-up

The professor statistics now form one content-sized description list below the
catalog title and description. Each indicator displays the existing UI Kit icon,
dynamic count and label; thin vertical lines separate the indicators. The publish
button appears once, beside this block with a 16 px gap and matching 50 px height.
On narrow screens the indicators stay in one row and the button wraps below.

`compact-summary-desktop.png` and `compact-summary-mobile.png` show this later
layout; the other screenshots below document the earlier card-parity review.
This follow-up was checked against the local mock services with an authenticated
professor session, without browser response interception. All 20 combinations of
320/390/768/1366/1920 px, light/dark themes and arcade/sober appearances fit without
horizontal overflow. The existing nine catalog-management tests, ESLint,
Stylelint and Prettier passed. Publishing navigation still opens the templates.

Only the professor page template and its layout stylesheet changed; catalog
resources, counters, permissions, filters and offer-card behavior are retained.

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

## Local review data

Demo users, courses, catalog fixtures and browser interception scripts are kept
outside the frontend repository. They are not included in this branch. The
screenshots and measurements are review evidence; application data continues to
come from the existing backend services. Unit-test fixtures remain confined to
spec files.
