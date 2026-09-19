# AGENTS.md — AI Agents & Developer Guidelines (TPI 2026)

This document defines the architecture, design patterns, coding standards, and strict rules for the frontend repository of the **Trabajo Práctico Integrador (TPI 2026)** — Programación IV (UTN FRC).
Any AI agent (Claude, Gemini, Cursor, Copilot) or human developer must strictly comply with these guidelines.

---

## 🚫 FORBIDDEN (Critical Violations / Immediate PR Rejection)

1. **FORBIDDEN: Hardcoding API Endpoints or Base URLs**:
   - Never write `http://localhost:3000`, `http://localhost:8080`, IP addresses, or absolute domains in services or components.
   - **Mandatory**: All HTTP services must use `environment.apiUrl` (`/api`).
   - Routing to microservices is handled exclusively by `proxy.conf.json` in development and by Nginx in production.
2. **FORBIDDEN: Using `NgModule` or `@NgModule` Decorators**:
   - Every component, directive, and pipe is **Standalone by default** (do not add `standalone: true` in Angular 22+).
   - Never use `declarations` under any circumstance.
3. **FORBIDDEN: Legacy Template Syntax**:
   - Do not use `*ngIf`, `*ngFor`, or `*ngSwitch`.
   - **Mandatory**: Use native control flow blocks: `@if`, `@for (item of items(); track item.id)`, `@switch`, and `@defer`.
4. **FORBIDDEN: Legacy Class Decorators**:
   - Do NOT use `@Input()`, `@Output()`, or `@Input()/@Output()` tandem. Use `input()`, `input.required()`, `output()`, and `model()`.
   - Do NOT use `@ViewChild()`, `@ContentChild()`, `@ViewChildren()`. Use `viewChild()`, `contentChild()`, and `viewChildren()`.
5. **FORBIDDEN: Constructor Dependency Injection**:
   - Do NOT use constructor injection like `constructor(private myService: MyService)`.
   - **Mandatory**: Use the `inject()` function: `private readonly myService = inject(MyService);`.
6. **FORBIDDEN: Using `BehaviorSubject` for Local UI State**:
   - Component reactivity is governed exclusively by **Signals**: `signal()`, `computed()`, and `linkedSignal()`.
7. **FORBIDDEN: `zone.js`, Karma, or Jasmine**:
   - The application is **Zoneless** (`provideZonelessChangeDetection()`). Do not add `zone.js` to polyfills.
   - Unit tests are executed exclusively with **Vitest**.
8. **FORBIDDEN: `console.log` in Production Code**:
   - Use the centralized `LoggerService` (`src/app/core/logger/logger.service.ts`), which sanitizes secrets and configures log levels based on environment.
9. **FORBIDDEN: `localStorage` for Authentication Tokens or Roles**:
   - Sessions are managed with secure server-side cookies (`__Host-tpi-session`, `HttpOnly`, `SameSite=Strict`, `Secure`) or token headers injected by the API Gateway / Auth service.
10. **Decoupled Development with `proxy.conf.json`**:

- There is no BFF intermediate layer. For local development, each team configures their microservice port in `proxy.conf.json` to communicate directly without running the API Gateway (see `PROXY.md`).

11. **FORBIDDEN: Duplicating Base UI Components**:

- Do NOT create custom buttons, badges, spinners, confirmation modals, error states, or empty states inside features.
- **Mandatory**: Always consume institutional components from the shared library [`@2026-p4-fe/ui`](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT) importing from its secondary entry points.

---

## ✅ REQUIRED STANDARDS

### 1. Code & Documentation Language

- **All source code, filenames, interfaces, types, classes, methods, variables, and comments must be written in ENGLISH**.
- **All JSDoc documentation must be written in ENGLISH**.
- End-user facing UI strings (button labels, page titles, notifications) may be in Spanish per PRD product requirements.

### 2. Vertical Slice Architecture (Feature-First)

Each functional domain in `src/app/features/{domain}/` is organized following the **Container / Presentational** pattern:

- **`pages/` (Smart / Container Components)**:
  - Inject stores or services (`inject()`), coordinate domain logic, listen to outputs, and pass signals down to child components.
  - Bound to their own route in `*.routes.ts`.
- **`ui/` (Dumb / Presentational Components)**:
  - Pure visual components without business service injections.
  - Receive data via `input()` or `input.required()`.
  - Emit user interactions upward via `output()`.
  - Configured with `changeDetection: ChangeDetectionStrategy.OnPush`.
- **`data-access/`**:
  - Encapsulates domain state (`*.store.ts` using NgRx SignalStore), HTTP services (`*.service.ts`), and models/interfaces (`*.models.ts`).

### 3. Institutional Shared Library (`@2026-p4-fe/ui`)

The library `@2026-p4-fe/ui` is strictly a presentational UI component library (buttons, badges, spinners, modals, empty states, pipes, design tokens).

- **Zero Business Logic**: Contains NO backend contracts, NO API models, and NO HTTP services.
- **Setup & Authentication**:
  - Developers and students must run `npm run auth` once on their local machine. This script configures GitHub Packages authentication in global `~/.npmrc` and runs `npm install`.
  - In CI (GitHub Actions), authentication is handled transparently via `GITHUB_TOKEN` with `packages: read` permissions.
- **Mandatory Secondary Entry Points**:
  - Buttons: `import { TpiButtonComponent } from '@2026-p4-fe/ui/button';`
  - Badges: `import { TpiBadgeComponent } from '@2026-p4-fe/ui/badge';`
  - Spinners: `import { TpiSpinnerComponent } from '@2026-p4-fe/ui/spinner';`
  - Confirmation Modal: `import { TpiConfirmationModalComponent } from '@2026-p4-fe/ui/confirmation';`
  - Empty State: `import { TpiEmptyStateComponent } from '@2026-p4-fe/ui/empty-state';`
  - Error State: `import { TpiErrorStateComponent } from '@2026-p4-fe/ui/error-state';`
  - Utility Pipes: `import { TpiTruncatePipe } from '@2026-p4-fe/ui/pipes';`
  - Design Tokens: `@import '@2026-p4-fe/ui/theme/tokens.css';` in `src/styles.css`.

### 4. Backend Communication & HTTP Architecture (Angular 22)

All backend communication standards reside in `src/app/core/`:

- **Standard API Contracts (`src/app/core/models/`)**:
  - All single-item endpoints must type responses with `ApiResponse<T>`.
  - All collection endpoints must type responses with `PaginatedResponse<T>` and `PaginationMeta`.
  - Standard error handling uses `ApiErrorResponse`.
- **Generic HTTP Client (`src/app/core/http/http-generic.service.ts`)**:
  - Centralizes base URL resolution (`environment.apiUrl`), credential propagation, and interceptors.
- **The Golden Rule for Data Fetching vs Mutations**:
  - **Queries / Data Fetching**: Use Angular 22's native **`httpResource`** (or `HttpGenericService.resource()`) instead of manually subscribing to Observables.
    - Returns an `HttpResourceRef<T>` with signals: `resource.value()`, `resource.isLoading()`, `resource.error()`, `resource.status()`, and `resource.reload()`.
    - Automatically reactive: any signal read inside the request callback (e.g. `courseId()`, `page()`, `search()`) automatically triggers a re-fetch when modified.
    - Zero subscription leaks, zero `async` pipe overhead, fully Zoneless compliant.
  - **Mutations / Commands (POST, PUT, PATCH, DELETE)**:
    - Use `HttpGenericService.post()`, `put()`, `patch()`, or `delete()` which return Observables for event-driven user actions (e.g. form submissions, button clicks).

### 5. Import Ordering

Maintain strict import ordering separated by newlines between groups:

1. Angular core and official packages (`@angular/core`, `@angular/common/http`, `@angular/router`, etc.)
2. External third-party libraries (`rxjs`, `@ngrx/signals`, etc.)
3. Institutional library `@2026-p4-fe/ui/*`
4. Application core singletons (`src/app/core/...`)
5. Feature data-access or relative imports

### 6. TypeScript Best Practices

- **Strict Mode**: `strict: true`. Never use `any`. For dynamic structures, use `unknown` with Type Guards.
- Use optional chaining (`?.`) and nullish coalescing (`??`) for nullable or undefined properties.
- Descriptive, intention-revealing names: `isUserLoggedIn`, `hasExceededRetries`, `fetchChallengeDetails()`.
- Consistent kebab-case filenames: `challenge-list-page.component.ts`, `courses.service.ts`.

---

## 🧪 Testing Guidelines (Vitest)

- Place each spec file next to its implementation (`*.spec.ts`).
- For pure services, utility functions, and SignalStores, avoid `TestBed` when possible: test as pure TypeScript classes/functions for optimal performance.
- For components, use `ComponentFixture` from `@angular/core/testing` and set inputs via `fixture.componentRef.setInput(...)`.
- Ensure `npm test` passes cleanly before opening or updating a Pull Request.

---

## 🌿 Git & Pull Request Guidelines

### Conventional Commits

Commit messages must be written in English and follow the Conventional Commits specification:

```text
feat(ranking): add P90 promotion and P10 regular risk badges
fix(auth): prevent infinite redirect loop on expired session
refactor(challenges): migrate challenge service to signal inputs
test(bank): add unit tests for coin transaction ledger
docs(readme): update local setup instructions for Docker proxy
```

### Pull Request Process

1. Open the PR as a **Draft**.
2. Ensure your branch name adheres to the naming convention validated by CI:
   - Target `develop`: `feature/<name>` or `fix/<name>`.
   - Target `main`: `release/<version>` or `hotfix/<name>`.
3. Complete **all** items in the checklist at [.github/pull_request_template.md](./.github/pull_request_template.md).
4. Include screenshots or screen recordings if the changes introduce visual UI modifications.
5. Mark the PR as **Ready for review** only when CI checks (lint, build, unit tests, source map guard) pass.
