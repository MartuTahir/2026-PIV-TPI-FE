# AGENTS.md — AI Agents & Developer Guidelines (TPI 2026)

This document defines the architecture, design patterns, coding standards, and strict operational guidelines for the frontend repository of the **Trabajo Práctico Integrador (TPI 2026)** — Programación IV (UTN FRC).
Any AI agent (Claude, Gemini, Cursor, Copilot, Antigravity) or human developer must strictly comply with these guidelines.

---

## 🤖 AI Agent Operating Protocol

1. **Autonomous Execution**:
   - Operate autonomously on reading, writing, static analysis, linting, formatting, and file creation.
   - Do NOT ask for user confirmation for standard development steps, directory creation, or running lint/format commands.
2. **Safety Guardrails**:
   - NEVER run destructive commands (`rm -rf` indiscriminately, `git push --force` to `main` or `develop`, `git reset --hard` without verifying uncommitted work).
   - NEVER run `ng build` locally after changes — rely on static verification (`npm run verify` which runs `npm run lint:all` and `npm run test`).
3. **Commit Integrity**:
   - Conventional Commits ONLY (`feat(...)`, `fix(...)`, `refactor(...)`, `docs(...)`, `test(...)`, `chore(...)`).
   - NEVER add `Co-Authored-By` or AI attribution lines to Git commits.
4. **Design Skill for Any UI Work (MANDATORY)**:
   - Before creating or modifying any template, component stylesheet, or presentational component, read and follow [`docs/design/SKILL.md`](./docs/design/SKILL.md).
   - It requires the [Impeccable](https://github.com/pbakaus/impeccable) skill (`npx impeccable install`), enforces the accessibility rules (WCAG 2.2 AA: keyboard navigation, screen readers, ARIA, color blindness, contrast, reduced motion), and mandates consuming every generic component from `@2026-p4-fe/ui` — opening an issue in the UI kit repository when a component is missing.
   - A UI change that skips this skill is treated as a critical violation (see FORBIDDEN #11 and #13).

---

## 🎨 Design & UI Skills (`docs/design/`, `docs/skills/`)

The repository ships a local skill at [`docs/design/SKILL.md`](./docs/design/SKILL.md). It is the **entry point for how UI is designed and built** in this frontend, and every AI agent or developer must apply it to any visual change. It routes to companion skills under [`docs/skills/`](./docs/skills/) for the detailed rules. In short:

1. **Impeccable** drives the design process (`/impeccable shape`, `audit`, `polish`, ...), using `PRODUCT.md` as product context.
2. **Generic components come only from `@2026-p4-fe/ui`.** If the component (or a variant/input of it) does not exist, open an issue in [2026-P4-FE/2026-PIV-TPI-UI-KIT](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues) using the template in the skill instead of building a local copy.
3. **Accessibility is a release criterion**: every screen must be usable with only a keyboard, with a screen reader, without perceiving color, and at 200% zoom. The detailed rules and Definition of Done live in [`docs/skills/accessibility/SKILL.md`](./docs/skills/accessibility/SKILL.md) and must be satisfied before a UI PR is marked ready for review.

---

## 🌐 TPI Skills Marketplace & MCP Server

The cátedra provides an official AI Skills Marketplace and Model Context Protocol (MCP) server:

- **Marketplace URL**: [https://marketplace-utn.tech/](https://marketplace-utn.tech/)
- **MCP Server Configuration** (for Claude Desktop, Cline, Cursor, Antigravity, etc.):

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

### Agent Instruction for SkillHub

Whenever an AI agent works on this project (scaffolding features, generating documentation, reviewing code, creating diagrams, or building pedagogical exercises), the agent **must check and utilize the available cátedra skills from the TPI Skill Hub (`skillhub`)**. This ensures alignment with the institutional domain models, architecture guidelines, and evaluation rubrics.

---

## 🚫 FORBIDDEN (Critical Violations / Immediate PR Rejection)

1. **FORBIDDEN: Hardcoding API Endpoints or Base URLs**:
   - Never write `http://localhost:3000`, `http://localhost:8080`, IP addresses, or absolute domains in services or components.
   - **Mandatory**: All HTTP services must use `environment.apiUrl` (`/api`).
   - Routing to microservices is handled exclusively by `proxy.conf.json` in development and by Nginx in production (see `PROXY.md`).
2. **FORBIDDEN: Using `NgModule` or `@NgModule` Decorators**:
   - Every component, directive, and pipe is **Standalone by default** (Angular 22+ standard).
   - Never use `declarations` under any circumstance.
3. **FORBIDDEN: Legacy Template Syntax**:
   - Do NOT use `*ngIf`, `*ngFor`, or `*ngSwitch`.
   - **Mandatory**: Use native control flow blocks: `@if`, `@for (item of items(); track item.id)`, `@switch`, and `@defer`.
4. **FORBIDDEN: Legacy Class Decorators**:
   - Do NOT use `@Input()`, `@Output()`, or `@Input()/@Output()` tandem. Use `input()`, `input.required()`, `output()`, and `model()`.
   - Do NOT use `@ViewChild()`, `@ContentChild()`, `@ViewChildren()`. Use `viewChild()`, `contentChild()`, and `viewChildren()`.
5. **FORBIDDEN: Constructor Dependency Injection**:
   - Do NOT use constructor injection like `constructor(private myService: MyService)`.
   - **Mandatory**: Use the `inject()` function: `private readonly myService = inject(MyService);`.
6. **FORBIDDEN: Mutable Signal Property Declarations**:
   - Properties initialized with `signal()`, `computed()`, `input()`, or `output()` must always be declared as `readonly`:
     ```typescript
     readonly isLoading = signal(false);
     readonly courseId = input<string>();
     readonly saved = output<void>();
     ```
7. **FORBIDDEN: Using `BehaviorSubject` for Local UI State**:
   - Component reactivity is governed exclusively by **Signals**: `signal()`, `computed()`, and `linkedSignal()`.
8. **FORBIDDEN: `zone.js` and Karma**:
   - The application is **Zoneless** (`provideZonelessChangeDetection()`). Do NOT add `zone.js` to polyfills.
9. **FORBIDDEN: `console.log` in Production Code**:
   - Use the centralized `LoggerService` (`src/app/core/logger/logger.service.ts`), which sanitizes sensitive fields (`password`, `token`, `secret`) and configures log levels based on the environment.
10. **FORBIDDEN: `localStorage` for Authentication Tokens or Roles**:
    - Sessions are managed with secure server-side cookies (`HttpOnly`, `SameSite=Strict`) or gateway-injected session headers.
11. **FORBIDDEN: Duplicating Base UI Components**:
    - Do NOT create custom buttons, badges, spinners, modals, cards, or tables inside features.
    - **Mandatory**: Always consume institutional components from [`@2026-p4-fe/ui`](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT), importing the `Generic*` classes (`GenericButton`, `GenericBadge`, `GenericSpinner`, `GenericModal`, `GenericCard`, `GenericEmptyState`, ...) from its single package entry point — there are no secondary entry points.
    - There is no dedicated confirmation-modal or error-state component: build a confirmation flow with `GenericModal`/inline markup plus two `GenericButton`s, and reuse `GenericEmptyState` for error placeholders (see `user-delete-page` and `users-list-page` for the pattern).
    - **Missing component?** Open an issue in [2026-P4-FE/2026-PIV-TPI-UI-KIT](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues) so it is added to the library (template in [`docs/design/SKILL.md`](./docs/design/SKILL.md#when-the-component-you-need-does-not-exist--open-an-issue)). Never build a local replacement.
12. **FORBIDDEN: Importing the translation library directly**:
    - Never import `@jsverse/transloco` outside `src/app/core/i18n/` (enforced by ESLint `no-restricted-imports`).
    - In templates use the `t` pipe (`{{ 'navbar.items.dashboard' | t }}`); in code inject `I18nPort`. Both come from `core/i18n`. Swapping the library only touches the adapter and `provideI18n()`.
    - Dictionaries live in `src/assets/i18n/{es,en}.json` with English, nested, camelCase keys per domain (`navbar.items.aiTutor`). Every key must exist in both files (enforced by `dictionaries.spec.ts`).
    - Specs for components that use `I18nPort` or the `t` pipe provide `provideFakeI18n()` from `core/i18n/i18n-testing`.
13. **FORBIDDEN: Shipping Inaccessible UI**:
    - Never use `<div (click)>` instead of `<button>`/`<a>`, icon-only controls without a translated `aria-label`, `tabindex` > 0, `outline: none` without a visible `:focus-visible` replacement, or color as the only way to convey information.
    - **Mandatory**: Follow the accessibility rules (WCAG 2.2 AA) in [`docs/skills/accessibility/SKILL.md`](./docs/skills/accessibility/SKILL.md#1-rules-wcag-22-aa).

---

## ✅ REQUIRED STANDARDS

### 1. Code & Documentation Language

- **All source code, filenames, interfaces, types, classes, methods, variables, and comments must be written in ENGLISH**.
- **All JSDoc documentation must be written in ENGLISH**.
- End-user facing UI strings (labels, titles, messages) may be in Spanish per PRD requirements.
- Repository documentation: `README.md` and `PROXY.md` are in Spanish for student onboarding; all other docs (`AGENTS.md`, `CLAUDE.md`, templates, workflows) are in English.

### 2. Vertical Slice Architecture (Feature-First)

Each functional domain in `src/app/features/{domain}/` follows the **Container / Presentational** pattern:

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

The library `@2026-p4-fe/ui` is strictly a presentational UI component library (buttons, badges, spinners, modals, cards, tables, empty states, design tokens), published from a **single package entry point** — there are no per-component secondary entry points.

- **Zero Business Logic**: Contains NO backend contracts, NO API models, and NO HTTP services.
- **Setup & Authentication**:
  - Developers and students must run `npm run auth` once on their local machine. This script configures GitHub Packages authentication in global `~/.npmrc` and runs `npm install`.
  - In CI (GitHub Actions), authentication is handled transparently via `GITHUB_TOKEN` with `packages: read` permissions.
- **Component Import (flat, single entry point)**:
  - Every component is exported as a `Generic*` class directly from the package root: `import { GenericButton, GenericBadge, GenericSpinner, GenericModal, GenericCard, GenericEmptyState } from '@2026-p4-fe/ui';` (see `types/2026-p4-fe-ui.d.ts` in the installed package for the full list — over 50 components, e.g. `GenericTable`, `GenericTabs`, `GenericDrawer`, `GenericNavbar`).
  - Buttons use `variant` values `'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'ghost' | 'quiet' | 'link'` (since 0.5.0; the legacy `'cyan' | 'magenta' | 'green'` still map to `primary`/`secondary`/`success` but must not be used in new code), and `size` values `'sm' | 'md' | 'lg'`.
  - No dedicated confirmation-modal or error-state component exists yet: build a confirmation step with `GenericModal`/inline markup plus two `GenericButton`s, and reuse `GenericEmptyState` for both empty and error placeholders (see `user-delete-page` and `users-list-page` for the pattern).
  - Design Tokens: `@import '@2026-p4-fe/ui/theme.css';` and `@import '@2026-p4-fe/ui/theme/tokens.css';` in `src/styles.css`. Prefer the `--tpi-*` backward-compat aliases (`--tpi-bg`, `--tpi-surface`, `--tpi-text`, `--tpi-text-secondary`, `--tpi-primary`, `--tpi-danger`, `--tpi-success`, `--tpi-warning`, `--tpi-border`) for component-scoped CSS, as already used by `core/layout` and the `auth` feature.
- **No Tailwind, no global utility classes**: the project has no CSS utility framework. Component layout (flex/grid/spacing) is plain CSS in each component's own `.css` file, scoped by Angular's view encapsulation — never global utility classes, never inline Tailwind-style class names.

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
3. Institutional library `@2026-p4-fe/ui`
4. Application core singletons (`src/app/core/...`)
5. Feature data-access or relative imports

### 6. TypeScript Best Practices

- **Strict Mode**: `strict: true`. Never use `any`. For dynamic structures, use `unknown` with Type Guards.
- Use optional chaining (`?.`) and nullish coalescing (`??`) for nullable or undefined properties.
- Descriptive, intention-revealing names: `isUserLoggedIn`, `hasExceededRetries`, `fetchChallengeDetails()`.
- Consistent kebab-case filenames: `challenge-list-page.component.ts`, `courses.service.ts`.

### 7. Routing

The root router is a shared contract between all teams. Each module plugs into it; nobody reorganizes it from inside a feature.

- **One entry per module**: a module owns `features/{domain}/{domain}.routes.ts` (exporting `{DOMAIN}_ROUTES`) and adds **exactly one** entry to `app.routes.ts`, inside the authenticated shell: `path` + `loadChildren`, plus an optional module-wide `canMatch` when the whole module is role-restricted. Every other guard lives in the feature's routes file.
  ```typescript
  {
    path: 'courses',
    loadChildren: () => import('./features/courses/courses.routes').then(m => m.COURSES_ROUTES),
  },
  ```
  - **Exception — public screens**: the auth module is mounted **outside** the shell, still as a single entry (`{ path: '', loadChildren }` placed before the shell), and each screen declares its own guard inside `auth.routes.ts`.
- **Single source of truth**: never register a feature page directly in `app.routes.ts`, and never declare the same route in two files. A routes file that is not mounted fails silently — its pages are simply unreachable.
- **Paths**: English, kebab-case (`pending-requests`, `llm-providers`); route params in camelCase (`:courseId`).
- **Guards**:
  - `authGuard` is applied once by the shell — do not repeat it in feature routes.
  - Domain-specific guards live inside the feature's routes file.
  - **Global roles** (`ADMIN`, `GESTOR`, `PROFESSOR`, `STUDENT`): use the shared permission guard in `core/` (lands with the users module); never re-check them per feature.
  - **Contextual roles** (a role the backend resolves per resource, e.g. "professor of this cohort"): a feature guard is correct, e.g. `features/courses/data-access/cohort-professor.guard.ts`.
- **Navigation**: cross-feature links use absolute paths (`/courses/...`). If the feature needs a menu entry, add it to `core/layout/navbar/navbar.component.ts`.
- **External contracts**: paths referenced from outside the app (backend email links, OAuth callbacks) must not be renamed without coordinating with the backend. To migrate one, add the new path pointing to the **same component** (not a redirect — tokens are single-use) and remove the old one afterwards.

---

## 🧪 Testing Guidelines

- Place each spec file next to its implementation (`*.spec.ts`).
- Spec files use standard testing assertions (`describe`, `it`, `expect`). Do NOT import runner functions from uninstalled packages.
- `tsconfig.app.json` excludes `src/**/*.spec.ts` while `tsconfig.spec.json` includes them with Jasmine types.
- For pure services, utility functions, and SignalStores, test as pure TypeScript classes/functions without `TestBed` when possible for optimal performance.
- For components, use `ComponentFixture` from `@angular/core/testing` and set inputs via `fixture.componentRef.setInput(...)`.
- Validate all code quality gates with `npm run lint:all` before opening or updating a Pull Request.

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
5. Mark the PR as **Ready for review** only when CI checks (lint:all, build, unit tests) pass.
