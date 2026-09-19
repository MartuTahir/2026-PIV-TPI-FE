# CLAUDE.md — TPI 2026 Plataforma Gamificada

## Project
- Angular 22+ standalone application for the UTN TUP Gamified Learning Platform.
- Zoneless change detection. TypeScript strict mode. Vitest for testing.
- Consumes `@tpi/ui` from GitHub Packages for shared UI components.
- Communicates with backend via `/api/v1/*` routed through `proxy.conf.json` in local dev or API Gateway in production (no BFF).
- In local dev, each team can edit `proxy.conf.json` to point directly to their microservice port without the gateway.

## Commands
- `npm run dev` — Start dev server on port 4200 with proxy
- `npm run build` — Production build
- `npm run test` — Run Vitest
- `npm run lint` — ESLint flat config
- `npm run format` — Prettier
- `npm run format:check` — Prettier check mode

## Architecture
- `core/` — Singletons: auth, interceptors, error handling (loaded once in root)
- `features/{domain}/` — Vertical slices with pages/, ui/, data-access/
- `features/{domain}/pages/` — Smart/Container components (inject stores, coordinate)
- `features/{domain}/ui/` — Dumb/Presentational components (input/output only)
- `features/{domain}/data-access/` — NgRx SignalStore, HTTP services, models

## Key Conventions
- ALL code, comments, JSDoc, filenames, interfaces in ENGLISH
- API base: `environment.apiUrl` ('/api'). NEVER hardcode hosts/ports
- Auth session via Gateway / proxy. NO localStorage for sensitive tokens
- Dev proxy: configure `proxy.conf.json` per microservice (see PROXY.md)
- Container/Presentational pattern enforced per feature
- Every component: ChangeDetectionStrategy.OnPush (automatic with zoneless)
