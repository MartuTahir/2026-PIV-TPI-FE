# CLAUDE.md — TPI 2026 Plataforma Gamificada

> ⚠️ **MANDATORY INSTRUCTION FOR CLAUDE**:
> You **MUST read and strictly adhere to `AGENTS.md`** before analyzing code, planning features, or generating any modifications. `AGENTS.md` defines the non-negotiable architectural rules, forbidden patterns (Zoneless, Signals-only, no `NgModule`, no `@Input/@Output` decorators, no `localStorage` for tokens), and coding conventions for this repository.

## Project

- Angular 22+ standalone application for the UTN TUP Gamified Learning Platform.
- Zoneless change detection (`provideZonelessChangeDetection()`). TypeScript strict mode. Vitest for testing.
- Consumes `@2026-p4-fe/ui` from GitHub Packages for institutional shared UI components.
- Communicates with backend via `/api/*` (see `core/config/api.config.ts` for the real endpoint map; unfinished feature scaffolds use a placeholder `/v1/<feature>` path until their real contract is defined) routed through `proxy.conf.json` in local dev or API Gateway in production (no BFF).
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
- `npm run verify` — Complete verification suite (lint:all + check:commits, no tests) executed automatically before push via Husky
- `npm run test` — Run unit tests once (Vitest)
- `npm run test:watch` — Run unit tests in interactive watch mode
- `npm run lint` — ESLint flat config
- `npm run lint:all` — Full validation (ESLint + Stylelint + Prettier check)
- `npm run format` — Prettier code formatter
- `npm run format:check` — Prettier check mode

## Shared UI Library (`@2026-p4-fe/ui`)

Do NOT create custom duplicate buttons, spinners, badges, cards, or modals. The package ships from a **single entry point** — there are no secondary/subpath imports. Import the `Generic*` classes directly:

```ts
import {
  GenericButton,
  GenericBadge,
  GenericSpinner,
  GenericModal,
  GenericCard,
  GenericEmptyState,
} from '@2026-p4-fe/ui';
```

- Full component list (50+): see `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts`. Includes `GenericTable`, `GenericTabs`, `GenericDrawer`, `GenericNavbar`, `GenericInput`, `GenericSelect`, `GenericCheckbox`, `GenericTextarea`, and the gamification widgets (`GenericXpBar`, `GenericStreakFlame`, ...).
- `GenericButton` variants (0.5.0): `'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'ghost' | 'quiet' | 'link'`; the legacy `'cyan' | 'magenta' | 'green'` are only kept for backward compatibility. Sizes: `'sm' | 'md' | 'lg'`. No `loading` input — disable it and swap the label text instead (`[disabled]="loading()"`).
- Links that must look like a button (e.g. `routerLink` navigation) use the `GenericButtonStyle` directive on the native element: `<a genericButton variant="secondary" routerLink="/my-courses">`. Never nest a `<generic-button>` inside an `<a>`, and never hand-write `tpi-btn` classes.
- Since 0.7: `GenericInput` has `revealable` for password show/hide, `GenericOtpInput` covers one-time codes, and `GenericSidebar` / `GenericAccountMenu` cover the app shell.
- Since 0.10: `GenericConfirmModal` is the standard for confirmations (one question, a confirm and a cancel button). It is an `alertdialog` that manages its own initial focus; add `destructive` for irreversible or global actions so the confirm button turns red and the focus starts on cancel. Do not build confirmations with `GenericModal` plus two `GenericButton`s. Error regions with nothing else to show use `ErrorStateComponent` (`<app-error-state>` from `src/app/core/ui/error-state`), which standardizes `role="alert"`, retry, and exit actions; for inline section failures where other data stays visible, use `GenericCallout tone="danger"`.
- Theme CSS: `@import '@2026-p4-fe/ui/theme.css';` and `@import '@2026-p4-fe/ui/theme/tokens.css';` in `src/styles.css`. Prefer the `--tpi-*` aliases (`--tpi-bg`, `--tpi-surface`, `--tpi-text`, `--tpi-text-secondary`, `--tpi-primary`, `--tpi-danger`, `--tpi-success`, `--tpi-warning`, `--tpi-border`) in component CSS.
- **No Tailwind and no global utility classes exist in this project.** Component layout (flex/grid/spacing) is plain CSS in each component's own `.css` file — never inline Tailwind-style class names (`flex`, `gap-4`, `grid-cols-2`, ...).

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
  - `resource.reload()` does nothing while the resource is loading; after a write use `reloadAfterWrite(resource, injector)` from `core/http`, which reads again once the current load ends.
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
