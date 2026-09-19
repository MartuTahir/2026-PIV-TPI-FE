# CLAUDE.md — TPI 2026 Plataforma Gamificada

> ⚠️ **MANDATORY INSTRUCTION FOR CLAUDE**:
> You **MUST read and strictly adhere to `AGENTS.md`** before analyzing code, planning features, or generating any modifications. `AGENTS.md` defines the non-negotiable architectural rules, forbidden patterns (Zoneless, Signals-only, no `NgModule`, no `@Input/@Output` decorators, no `localStorage` for tokens), and coding conventions for this repository.

## Project

- Angular 22+ standalone application for the UTN TUP Gamified Learning Platform.
- Zoneless change detection (`provideZonelessChangeDetection()`). TypeScript strict mode. Vitest for testing.
- Consumes `@2026-p4-fe/ui` from GitHub Packages for institutional shared UI components.
- Communicates with backend via `/api/v1/*` routed through `proxy.conf.json` in local dev or API Gateway in production (no BFF).
- In local dev, each team can edit `proxy.conf.json` to point directly to their microservice port without the gateway.

## Essential Setup

- `npm run auth` — **Mandatory first step**. Automatically configures GitHub Packages authentication in global npm config (via GitHub CLI or Personal Access Token with `read:packages` scope) and runs `npm install`.

## TPI Skills Marketplace & MCP Server

The cátedra provides an official AI Skills Marketplace and Model Context Protocol (MCP) server:

- **Marketplace**: [https://marketplace-utn.tech/](https://marketplace-utn.tech/)
- **MCP Server Config** (for Claude Desktop, Cline, Cursor, Antigravity, etc.):

```json
{
  "mcpServers": {
    "skillhub": {
      "url": "https://marketplace-utn.tech/api/mcp",
      "headers": {
        "Authorization": "Bearer TU_KEY"
      }
    }
  }
}
```

_Note for Claude/Agents_: Always use skills from `skillhub` for cátedra-specific workflows (diagrams, rubrics, slides, content, exercises).

## Commands

- `npm run auth` — Configure GitHub Packages auth & install dependencies
- `npm run dev` — Start dev server on port 4200 with proxy
- `npm run verify` — Complete verification suite (lint:all + test) executed automatically before push via Husky
- `npm run test` — Run unit tests once (Vitest)
- `npm run test:watch` — Run unit tests in interactive watch mode
- `npm run lint` — ESLint flat config
- `npm run lint:all` — Full validation (ESLint + Stylelint + Prettier check)
- `npm run format` — Prettier code formatter
- `npm run format:check` — Prettier check mode

## Shared UI Library (`@2026-p4-fe/ui`)

Do NOT create custom duplicate buttons, spinners, badges, or modals. Always import from `@2026-p4-fe/ui` secondary entry points:

- `@2026-p4-fe/ui/button` (`TpiButtonComponent`)
- `@2026-p4-fe/ui/badge` (`TpiBadgeComponent`)
- `@2026-p4-fe/ui/spinner` (`TpiSpinnerComponent`)
- `@2026-p4-fe/ui/confirmation` (`TpiConfirmationModalComponent`)
- `@2026-p4-fe/ui/empty-state` (`TpiEmptyStateComponent`)
- `@2026-p4-fe/ui/error-state` (`TpiErrorStateComponent`)
- `@2026-p4-fe/ui/pipes` (`TpiTruncatePipe`)
- `@2026-p4-fe/ui/theme` (Tokens & design system CSS)

## Architecture

- `core/` — Singletons loaded once in root:
  - `core/auth/` — AuthService, AuthGuard
  - `core/http/` — HttpGenericService with `httpResource` query helper and mutation methods
  - `core/models/` — ApiResponse<T>, PaginatedResponse<T>, ApiErrorResponse
  - `core/interceptors/` — auth, case-converter, logging functional interceptors
  - `core/logger/` — Sanitized environment-aware LoggerService
- `features/{domain}/` — Vertical slices with pages/, ui/, data-access/
- `features/{domain}/pages/` — Smart/Container components (inject stores, coordinate)
- `features/{domain}/ui/` — Dumb/Presentational components (input/output only)
- `features/{domain}/data-access/` — NgRx SignalStore, HTTP services, models

## HTTP & Data Fetching Conventions (Angular 22)

- **Data Fetching (Queries)**: Use `httpResource` from `@angular/common/http` or `HttpGenericService.resource()`.
  - Signal-native: `resource.value()`, `resource.isLoading()`, `resource.error()`, `resource.reload()`.
  - Automatically tracks signals inside request functions and re-fetches when dependencies change.
  - Do NOT manually subscribe to GET requests in components.
- **Mutations (Commands)**: Use `HttpGenericService.post()`, `.put()`, `.patch()`, `.delete()`.
  - Use Observables for imperative user-triggered actions (form submissions, button clicks).
- **Envelopes**: Wrap backend payloads in `ApiResponse<T>` or `PaginatedResponse<T>`.

## Key Conventions

- ALL code, comments, JSDoc, filenames, interfaces in ENGLISH
- API base: `environment.apiUrl` ('/api'). NEVER hardcode hosts/ports
- Auth session via Gateway / proxy. NO localStorage for sensitive tokens
- Dev proxy: configure `proxy.conf.json` per microservice (see PROXY.md)
- Container/Presentational pattern enforced per feature
- Every component: ChangeDetectionStrategy.OnPush (automatic with zoneless)
