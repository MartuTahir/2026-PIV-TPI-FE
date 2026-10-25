# Dynamic parameter browser check

Run `npm run test:e2e:parameters` after `npm install`. The Playwright runner starts
the Angular development server and the repository's authentication mock when
they are not already running. It uses the bundled Chromium by default; set
`E2E_BROWSER_CHANNEL` (for example `msedge` or `chrome`) to use an installed browser,
and `E2E_BASE_URL` / `E2E_AUTH_MOCK_URL` to point at servers on other hosts or ports.

The test logs in as the mock ADMIN, opens `/admin/parameters`, confirms that
the Courses `develop` catalog is received but empty, then selects a Roadmap
capability and creates it with a changed initial value. Browser requests to
Backoffice are intercepted with contract fixtures derived from the `develop`
branches of `2026-P4-BE/tpi-course` and `2026-P4-BE/tpi-roadmap`; the test checks
the exact POST metadata and the refreshed catalog row.

This is an end-to-end **frontend browser flow with a simulated Backoffice
boundary**, not a Kafka/Backoffice/Courses integration test. To validate the
real integration, run current Backoffice and Roadmap services with Kafka,
enable Backoffice's catalog consumer, wait for a catalog snapshot, and repeat
the creation against those services. Courses cannot offer a catalog-backed
parameter until T02 declares and consumes one in production code.
