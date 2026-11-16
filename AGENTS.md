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
   - NEVER run `ng build` locally after changes — rely on static verification (`npm run verify` which runs `npm run lint:all`, without tests).
3. **Commit Integrity**:
   - Conventional Commits ONLY (`feat(...)`, `fix(...)`, `refactor(...)`, `docs(...)`, `test(...)`, `chore(...)`).
   - NEVER add `Co-Authored-By` or AI attribution lines to Git commits. `Co-Authored-By` is rejected for any co-author, human or AI; credit people in the PR description instead.
   - `npm run verify` and CI check **every** non-merge commit of the branch, not only the new ones. A branch that already has a `Co-Authored-By` or `Generated with Claude` line fails until its history is cleaned: reword those commits (`git rebase -i origin/develop`, mark them `reword`, delete the line) and push with `--force-with-lease`, after the human agrees.
4. **Design Skill for Any UI Work (MANDATORY)**:
   - Before creating or modifying any template, component stylesheet, or presentational component, read and follow [`docs/design/SKILL.md`](./docs/design/SKILL.md).
   - It requires the [Impeccable](https://github.com/pbakaus/impeccable) skill (`npx impeccable install`), enforces the accessibility rules (WCAG 2.2 AA: keyboard navigation, screen readers, ARIA, color blindness, contrast, reduced motion), and mandates consuming every generic component from `@2026-p4-fe/ui` — opening an issue in the UI kit repository when a component is missing.
   - A UI change that skips this skill is treated as a critical violation (see FORBIDDEN #11 and #13).
5. **Never Bypass the Quality Gates**:
   - Do NOT use `--no-verify`, `-n`, `HUSKY=0`, force pushes or any other way of skipping hooks, lint, or tests. Fix the cause instead.
   - Bypass only when the human **explicitly** asks for it in that conversation. Then declare it in the commit message with a `Harness-Bypass: <reason>` trailer (CI reports it on the PR).
   - If the UI kit lacks a component, variant, color, or token, do not hardcode it silently: open a UI-kit issue (see "Harness" below).

---

## 🛡️ Harness: How These Rules Are Enforced

Rules that are only prose get ignored, so every rule below is checked by a command. Checks run **local first** (seconds), then at commit, push, and finally CI. CI never finds something new; it only confirms what local already guaranteed.

| Stage                         | What runs                                                                                      | Blocks when                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Claude Code, after each edit  | `.claude/hooks/post-edit.mjs` → `check:fast` on the edited file                                | The file fails ESLint, Stylelint, Prettier, tokens or UI kit  |
| Claude Code, before finishing | `.claude/hooks/stop.mjs` → `check:fast` on all changed files                                   | Any changed file fails                                        |
| Claude Code, before a command | `.claude/hooks/guard.mjs`                                                                      | A bypass or protected-file edit (asks the human to confirm)   |
| `git commit`                  | `.husky/pre-commit` → `npm run check:staged`; `.husky/commit-msg`                              | Staged files fail, or the message is not Conventional Commits |
| `git push`                    | `.husky/pre-push` → branch name + `npm run verify`                                             | Branch name invalid, lint, tokens, UI kit, or commits fail    |
| After the push                | `.husky/pre-push` posts the `local-verify` commit status (`scripts/harness/report-status.mjs`) | No status → the PR cannot be merged (required status)         |

Run on demand: `npm run check:fast` (changed files only), `npm run verify` (everything, including commit messages), `npm run verify:push` (verify and publish `local-verify` for the current commit, e.g. after a rebase).

The status is only posted when tracked files are clean, so it always describes the pushed code. A push made with `--no-verify` posts nothing and stays unmergeable. Check `.harness/status.log` if the status does not show up on the PR.

**Remote CI failing in 1–2 s with no steps:** the `verify` and `check-branch-name` jobs can fail before any step runs, with no runner assigned (for example PR 930 and PRs 948–952 on 2026-10-21). The branch name matches the regex, so the name is not the cause. This points to GitHub Actions infrastructure or quota, not to the code. Job logs are not reachable through the API. Check the repository's Actions settings and billing with a repository admin before changing code, and rely on `local-verify` until CI runs again.

### Rule → check map

| Rule                                                                    | Enforced by                                                                               |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| #1 No hardcoded hosts/ports                                             | ESLint `no-restricted-syntax` (`eslint.config.mjs`)                                       |
| #2 No `NgModule`                                                        | ESLint `no-restricted-syntax`, `@angular-eslint/prefer-standalone`                        |
| #3 No `*ngIf/*ngFor/*ngSwitch`                                          | ESLint `@angular-eslint/template/prefer-control-flow`                                     |
| #4 No `@Input/@Output/@ViewChild/...`                                   | ESLint `no-restricted-syntax`                                                             |
| #5 No constructor DI                                                    | ESLint `@angular-eslint/prefer-inject`                                                    |
| #6 `readonly` on signals/inputs/outputs                                 | ESLint `no-restricted-syntax`                                                             |
| #8 No `zone.js`                                                         | ESLint `no-restricted-syntax`                                                             |
| #9 No `console.log`                                                     | ESLint `no-console`                                                                       |
| #10 No tokens/roles in `localStorage`                                   | ESLint `no-restricted-syntax` (keys matching token/role/jwt/session/secret)               |
| #11 No native `<button>/<table>/<input>/...`                            | `scripts/harness/check-ui-kit-usage.mjs` (`npm run check:ui-kit`)                         |
| Design tokens (no hex/rgb, literal font sizes/families)                 | `scripts/harness/check-tokens.mjs` (`npm run check:tokens`)                               |
| #12 No direct Transloco import, i18n keys in both dictionaries          | ESLint `no-restricted-imports`, `dictionaries.spec.ts`, `check:i18n`, `check:i18n-scopes` |
| #13 Accessibility                                                       | ESLint `templateAccessibility`, `scripts/check-overlay-focus-coverage.mjs`                |
| #14 A request failure is told just once: by its screen, or by the toast | `scripts/harness/check-error-toasts.mjs` (`npm run check:error-toasts`)                   |
| Conventional Commits, no AI attribution                                 | `.husky/commit-msg` (re-run in CI for every commit)                                       |
| OnPush change detection                                                 | ESLint `prefer-on-push-component-change-detection`                                        |

Rules without a check (architecture, naming, import order) are reviewed in the PR. If you find yourself breaking one repeatedly, propose a check instead of relying on memory.

### Existing debt (baselines)

Legacy violations of design tokens, native controls and hand-written Spanish copy are frozen in `.harness/*-baseline.json`. A file may keep its current count but never exceed it; new files start at zero. When you migrate a file, lower the baseline with `npm run check:tokens:update` / `npm run check:ui-kit:update` / `npm run check:i18n:update` and commit it. `check:i18n` only sees copy with Spanish letters (á, ñ, ¿...): passing it does not prove a file has no hard-coded text.

### When the UI kit is missing something

A missing component, variant, color, token, or font size is **never** a reason to hardcode it silently:

1. Open the issue: `npm run ui-kit:issue -- --type component|variant|token --name <name> --feature <feature> --use-case "<why>"` (add `--dry-run` to preview). It files it in [2026-P4-FE/2026-PIV-TPI-UI-KIT](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues).
2. Use the closest existing `Generic*` component/token meanwhile, and tag the temporary workaround with the issue number: `<!-- ui-kit#123 -->`, `// TODO(ui-kit#123): replace with GenericXxx`, or `/* ui-kit#123 */`.
3. The gates accept a violation only when it carries a `ui-kit#N` reference; without it, they fail.

---

## 🎨 Design & UI Skills (`docs/design/`, `docs/skills/`)

The repository ships a local skill at [`docs/design/SKILL.md`](./docs/design/SKILL.md). It is the **entry point for how UI is designed and built** in this frontend, and every AI agent or developer must apply it to any visual change. It routes to companion skills under [`docs/skills/`](./docs/skills/) for the detailed rules. To audit a feature or a pull request against the UI kit and these rules, use [`docs/skills/ui-review/SKILL.md`](./docs/skills/ui-review/SKILL.md) (`npm run ui:review -- <feature>`, `npm run ui:review:pr`). In short:

1. **Impeccable** drives the design process (`/impeccable shape`, `audit`, `polish`, ...), using `PRODUCT.md` as product context.
2. **Generic components come only from `@2026-p4-fe/ui`.** If the component (or a variant/input of it) does not exist, open an issue in [2026-P4-FE/2026-PIV-TPI-UI-KIT](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues) using the template in the skill instead of building a local copy.
3. **Accessibility is a release criterion**: every screen must be usable with only a keyboard, with a screen reader, without perceiving color, and at 200% zoom. The detailed rules and Definition of Done live in [`docs/skills/accessibility/SKILL.md`](./docs/skills/accessibility/SKILL.md) and must be satisfied before a UI PR is marked ready for review.
4. **One way per problem.** Before changing an existing screen, or for any task of the UI standardization plans (A, B1, B2, B3), follow [`docs/skills/ui-standardization/SKILL.md`](./docs/skills/ui-standardization/SKILL.md): it fixes which kit component solves each problem and with which variants, tones, sizes and states. It does not apply to the roadmap (`src/app/features/roadmap/**`), which has its own visual language.
5. **Contextual help is defined by the person.** To add the (i) help button next to a concept, follow [`docs/skills/help-hint/SKILL.md`](./docs/skills/help-hint/SKILL.md): the skill suggests texts with their sources and the person writes and approves every definition.
6. **Backoffice lists (LLM providers is the reference)**: teachers dislike scrolling, so paginate (cards ≈ 6, list ≈ 8 per page), make the cards view a real multi-column grid, and fold secondary detail (e.g. "Usado por") into `GenericDisclosure` instead of stacking chips. Put the identity/usage on one side and status data (key mask, state, actions) on the opposite side. Add-flows in a `GenericDrawer` must fit without scroll: group short fields in a grid and use hints instead of long callouts. Offer each known provider/option as its own visible `GenericOptionCards` entry. Row details (calibration runs is the reference) open in a `GenericDrawer`, never as a card stacked under the table: show label–value pairs with `GenericDataList`, hide raw ids and unknown wire fields, explain every state in plain language (a `GenericDisclosure` for the legend) and never label a technical failure as if the user's choice had failed.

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
   - Use the centralized `LoggerService` (`src/app/core/logger/logger.service.ts`), which sanitizes sensitive fields (`password`, `token`, `secret`) and configures log levels based on the environment. It never serializes a failed HTTP request: any `ApiError`/`HttpErrorResponse` it receives is reduced by `describeHttpError` (`core/logger/`) to `METHOD /path status CODE` in development and to `code`/`request_id` in production, and `sessionId` is omitted in production. Log an expected 4xx with `warn`, not `error`, because production only emits errors.
10. **FORBIDDEN: `localStorage` for Authentication Tokens or Roles**:
    - Sessions are managed with secure server-side cookies (`HttpOnly`, `SameSite=Strict`) or gateway-injected session headers.
    - Single reviewed exception: `fu-session-hint` in `TokenStoreService`, a data-less flag (`1` signed in, `0` the server said no session, absent unknown) that lets the app boot skip the `/me` + refresh restore once the server has said there is no session. It carries no token, role or claim. The exception is an `eslint-disable-next-line` in `TokenStoreService.writeSessionHint()` that states the reason; the rule checks both literal and constant keys, so any other auth-looking key fails lint. Temporary: replace it with a gateway presence cookie when available.
11. **FORBIDDEN: Duplicating Base UI Components**:
    - Do NOT create custom buttons, badges, spinners, modals, cards, or tables inside features.
    - **Mandatory**: Always consume institutional components from [`@2026-p4-fe/ui`](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT), importing the `Generic*` classes (`GenericButton`, `GenericBadge`, `GenericSpinner`, `GenericModal`, `GenericCard`, `GenericEmptyState`, ...) from its single package entry point — there are no secondary entry points.
    - Confirmations use `GenericConfirmModal` (since kit 0.10): one question, a confirm and a cancel button, focus handled by the kit. Add `destructive` for irreversible or global actions (red confirm, focus starts on cancel). Do not rebuild a confirmation with `GenericModal` plus two `GenericButton`s. Error states without data to show use the shared `ErrorStateComponent` (`<app-error-state>` from `src/app/core/ui/error-state`), which wraps `GenericEmptyState` with `role="alert"`, retry, and an action link; when data stays visible, use `GenericCallout tone="danger"`.
    - **Missing component?** Open an issue in [2026-P4-FE/2026-PIV-TPI-UI-KIT](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues) so it is added to the library (template in [`docs/design/SKILL.md`](./docs/design/SKILL.md#when-the-component-you-need-does-not-exist--open-an-issue)). Never build a local replacement.
12. **FORBIDDEN: Importing the translation library directly**:
    - Never import `@jsverse/transloco` outside `src/app/core/i18n/` (enforced by ESLint `no-restricted-imports`).
    - In templates use the `t` pipe (`{{ 'navbar.items.dashboard' | t }}`); in code inject `I18nPort`. Both come from `core/i18n`. Swapping the library only touches the adapter and `provideI18n()`.
    - Dictionaries live in `src/assets/i18n/<lang>.json` (core, loaded before the first render) and `src/assets/i18n/<scope>/<lang>.json` (one per feature group, loaded by the lazy routes that declare it with `withI18n`), with English, nested, camelCase keys per domain (`navbar.items.aiTutor`). Every key must exist in es, en and pt (enforced by `dictionaries.spec.ts` and `check:i18n-scopes`). A new top-level group goes to the scope of its feature, never to the core unless the login or the shell read it. See [`docs/i18n-scopes.md`](./docs/i18n-scopes.md).
    - Specs for components that use `I18nPort` or the `t` pipe provide `provideFakeI18n()` from `core/i18n/i18n-testing`.
    - **Backend error texts**: the user never sees a backend `detail` or `title`, with or without a `code`, and no exception: not for field validation (its `detail` names DTO fields in English) and not while the dictionary is loading (`ApiError` then uses the agreed Spanish text of the type, or `GENERIC_ERROR_MESSAGE`). `resolveErrorMessage()` (`core/models/problem-details.model.ts`, used by the auth interceptor and by `mapBlobProblem` for downloads) looks the text up in `errors.byCode.<CODE>` (the code exactly as the service sends it, e.g. `NOTIFICATIONS_CHAT_NOT_A_MEMBER`), then, for field validation, `errors.validation.byCode.<CODE>` of each item of `errors[]` (one sentence per distinct code, plus `errors.validation.retry`), then `errors.byType.<slug>`, then `errors.byStatus.<status>` (`5xx` for 500+), then `errors.unexpected`. Every `ErrorTypeSlug` but `validation` must have an agreed text in `ERROR_MESSAGES` (`satisfies` a `Record` over the slugs, so a slug without one does not compile) and in `errors.byType` of both dictionaries. To add or change a message, follow [`docs/skills/add-backend-error-messages/SKILL.md`](./docs/skills/add-backend-error-messages/SKILL.md): edit that entry in **both** `es.json` and `en.json`; no TypeScript changes. Write it as _what happened + why (if known) + what to do next_, never as a generic "an error occurred". Interpolate the contract `params` with `{{ name }}` (e.g. `{{ retryAfterSeconds }}`); both languages must use the same params (`problem-details.model.spec.ts`). Forms mark their fields from `ApiError.errors` (the `field` of each item), never from the message. A body without a `code` and without an agreed type (field validation of an unmigrated service included) gets the text of its status (`ApiError.hidesServerDetail` is `true`: use your own screen text if you have a better one).
    - Which channel tells a request failure (the screen or the global toast) is FORBIDDEN #14.
13. **FORBIDDEN: Shipping Inaccessible UI**:
    - Never use `<div (click)>` instead of `<button>`/`<a>`, icon-only controls without a translated `aria-label`, `tabindex` > 0, `outline: none` without a visible `:focus-visible` replacement, or color as the only way to convey information.
    - **Mandatory**: Follow the accessibility rules (WCAG 2.2 AA) in [`docs/skills/accessibility/SKILL.md`](./docs/skills/accessibility/SKILL.md#1-rules-wcag-22-aa).
14. **FORBIDDEN: Telling a request failure twice, or not at all**:
    - The interceptor toasts every failure (`validation`, `access-denied` and `too-many-attempts` included) unless the request carries `skipErrorToast()` (`SKIP_ERROR_TOAST`). So a call whose failure the screen shows itself (an error signal, a callout, its own toast, a resource's `error()` in the template) must be quiet, or the person reads it twice. The same goes for a call the screen makes on its own and whose failure it absorbs (`catchError(() => of(null))`), or the interceptor toasts an error the person never asked for.
    - The other way round, a quiet call must be told by its caller: a handler that only resets state, or no error handler at all, leaves the failure with nobody to tell it. A method that makes its request quiet for every caller has each of its callers checked, the ones added later included.
    - `npm run check:error-toasts` finds both. When the toast is the only notice on purpose, or a background read fails without a word on purpose, write `error-toast-exempt: <reason>` on the line of the call or the one before. Existing cases live in `.harness/error-toasts-baseline.json`, which only goes down (`--update`).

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
  - A link that must look like a button uses the `GenericButtonStyle` directive on the native element (`<a genericButton variant="secondary" routerLink="...">`, also `<button genericButton>`); never nest a `<generic-button>` inside an `<a>` and never hand-write `tpi-btn` classes.
  - Confirmations use `GenericConfirmModal` (since 0.10): `title`, `message`, `confirmLabel`, `cancelLabel`, two-way `open`, `(confirmed)`/`(cancelled)`, and `destructive` for irreversible or global actions (red confirm, initial focus on cancel). Error regions with nothing else to show use `ErrorStateComponent` (`<app-error-state>` from `src/app/core/ui/error-state`), which standardizes `role="alert"`, retry, and action buttons; for inline section failures where other data stays visible, use `GenericCallout tone="danger"`.
  - Design Tokens: `@import '@2026-p4-fe/ui/theme.css';` and `@import '@2026-p4-fe/ui/theme/tokens.css';` in `src/styles.css`. Prefer the `--tpi-*` backward-compat aliases (`--tpi-bg`, `--tpi-surface`, `--tpi-text`, `--tpi-text-secondary`, `--tpi-primary`, `--tpi-danger`, `--tpi-success`, `--tpi-warning`, `--tpi-border`) for component-scoped CSS, as already used by `core/layout` and the `auth` feature. Font sizes come from `--fs-*` and font families from `--font-*`. Never write hex/rgb/hsl colors, literal `font-size` values, or literal `font-family` names in a feature (enforced by `npm run check:tokens`).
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
- Validate all code quality gates with `npm run verify` before opening or updating a Pull Request (`npm run check:fast` is enough while iterating).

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
