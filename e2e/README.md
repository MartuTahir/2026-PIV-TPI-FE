# Dynamic parameter browser check

Run `npm run test:e2e:parameters` after `npm install`. The Playwright runner starts
the Angular development servers when they are not already running (a second one,
`npm run dev:grading-plan` on port 4201, serves only the grading-plan spec). It uses the bundled Chromium by default; set
`E2E_BROWSER_CHANNEL` (for example `msedge` or `chrome`) to use an installed browser,
and `E2E_BASE_URL` / `E2E_GRADING_PLAN_URL` to point at servers on other hosts or ports.

The test signs in as an ADMIN (the identity fake in `fixtures/session.ts`), opens `/admin/parameters`, confirms that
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

# Teacher learning map and prerequisites browser checks

```bash
npx playwright test e2e/learning-map-editor.spec.ts e2e/learning-map-relate.spec.ts e2e/prerequisites-screen.spec.ts --reporter=line
```

Same runner as above: it reuses a dev server already listening on port 4200 (or
starts one). The specs sign in as a PROFESSOR through the identity fake in
`fixtures/session.ts`, which answers `/api/users/**` in the browser.

| Spec                           | Screen and flows                                                                                                                                                                         |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `learning-map-editor.spec.ts`  | `/roadmap/teacher/course/:id/graph`: regions and cards, node selection, inspector head and «Conexiones», «Desbloqueo» (Automático / Con requisitos, «+ Agregar»), «Guardar», «Descartar» |
| `learning-map-relate.spec.ts`  | «Relacionar»: a real mouse drag from a card's handle to another card, the quick type picker, cancelled and refused drops; the relation view («Eliminar relación», «Deshacer»)            |
| `prerequisites-screen.spec.ts` | `/roadmap/teacher/course/:id/requirements?owner=section…`: checking units, Todas / Cualquiera, «+ XP mínimo», «Guardar y volver», the chevron and «Combinar condiciones»                 |
| `roadmap-teacher.fixtures.ts`  | Shared fixture: login, the stateful fake backend and map helpers (not a spec)                                                                                                            |

No backend is called. `roadmap-teacher.fixtures.ts` intercepts every `/api/**`
request except `/api/users/**` with `page.route`: the roadmap
(`/api/roadmap/**`, snake_case bodies as in `backend-roadmap.dto.ts`), the
Courses cohort reads and the app shell (system settings, notifications, chat).
The roadmap fake keeps state, so a rule `PATCH` changes the next read, and it
records every rule write with its exact wire body for the assertions. Any
request it does not know is answered 404 and fails the test, so a new backend
call shows up here first.

The drag runs with real `page.mouse` events after the cards stop moving
(`settledBox`), and reads the target box again once the button is down. The
default viewport of these specs is 1600 × 1000, so no card sits in the 48 px
auto-pan band of the map edges.
