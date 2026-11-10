# Implementation Tasks: Global View Mode and Pagination Page Size Preference Adoption

## Review Workload Forecast

- **Estimated changed files**: ~40-50 files across feature domains.
- **Estimated changed lines**: ~1,200 lines across the platform.
- **400-line budget risk**: High (Approved strategy: `single-pr` with `size:exception` as requested by user).
- **Execution Mode**: Phased execution in sequence.

---

## Phase 1: Admin / Backoffice Module (`features/admin`)

- [x] 1.1 **Slice 06 (Ingestion Monitor)**:
  - Actualizar `ingestion-sources-table.component.ts`: adoptar `readPersistedViewMode` y `readPersistedPageSize`.
  - Actualizar specs y validar con vitest.
- [x] 1.2 **Slice 09 & 10 (LLM Providers & Models)**:
  - Adoptar `readPersistedViewMode` y `readPersistedPageSize` en `llm-providers-panel.component.ts` y `llm-functions-panel.component.ts`.
  - Asegurar `buildPageSizeOptions` en ambos paginadores.
  - Actualizar unit tests correspondientes.
- [x] 1.3 **Slice 14 & 17 (Alerts & AI Consumption)**:
  - Adoptar preferencias en `active-alerts-list`, `consumption-providers-page` y `domains-ranking-page`.
  - Actualizar unit tests y verificar cero regresiones.
- [x] 1.4 **Slice 22, Users List & Whitelist**:
  - Adoptar `readPersistedPageSize` y `buildPageSizeOptions` en `users-list-page.component.ts`, `whitelist-admin-page.component.ts` y `academic-summary-page.component.ts`.
  - Actualizar specs asociados.
- [x] 1.5 **Phase 1 Verification**:
  - Ejecutar `npm run check:fast` y suites de tests de `features/admin`.

---

## Phase 2: Courses & Calibration Hub (`features/courses`, `features/course-calibration`)

- [x] 2.1 **Course List & Subjects**:
  - Adoptar `readPersistedViewMode`, `readPersistedPageSize` y `buildPageSizeOptions` en `course-list-page.component.ts` y `subjects-page.component.ts`.
  - Actualizar specs unitarios.
- [x] 2.2 **Cohort Attempts & Grades**:
  - Adoptar en `cohort-attempts-page.component.ts` y `cohort-grades-toolbar.component.ts`.
  - Actualizar specs unitarios.
- [x] 2.3 **Course AI Models, Credit History & Calibration**:
  - Adoptar en `course-ai-models.component.ts`, `course-credit-history.component.ts` y `calibration-hub-page.component.ts`.
  - Actualizar specs unitarios.
- [x] 2.4 **Phase 2 Verification**:
  - Ejecutar `npm run check:fast` y tests de `courses` y `course-calibration`.

---

## Phase 3: Challenges Module (`features/challenges`)

- [x] 3.1 **Challenge Catalog & Marketplace**:
  - Adoptar en `challenge-library-page.component.ts`, `challenge-list-page.component.ts` y `challenge-marketplace-page.component.ts`.
  - Actualizar specs unitarios.
- [x] 3.2 **My Attempts & Theory Bank**:
  - Adoptar en `my-attempts-page.component.ts` y `theory-bank-page.component.ts`.
  - Actualizar specs unitarios.
- [x] 3.3 **Quiz Compose, Question Generator & Review**:
  - Adoptar en `compose-quiz-page.component.ts`, `question-generator-page.component.ts`, `draft-review-page.component.ts` e `integrity-review-page.component.ts`.
  - Actualizar specs unitarios.
- [x] 3.4 **Phase 3 Verification**:
  - Ejecutar `npm run check:fast` y tests de `challenges`.

---

## Phase 4: Marketplace & Accounting (`features/marketplace`, `features/accounting`)

- [x] 4.1 **Marketplace Catalogs & Auctions**:
  - Adoptar en `catalog-page.component.ts`, `catalog-manage-list-page.component.ts` y `auctions-manage-page.component.ts`.
  - Actualizar specs unitarios.
- [x] 4.2 **Chests & Course Goals**:
  - Adoptar en `chests-manage-page.component.ts`, `chest-step-prizes.component.ts` y `course-goals-manage-page.component.ts`.
  - Actualizar specs unitarios.
- [x] 4.3 **Accounting & Inventory**:
  - Adoptar `readPersistedPageSize` y `buildPageSizeOptions` en `staff-economy-page.component.ts`, `economy-inventory.component.ts` y `wallet-movements.component.ts`.
  - Actualizar specs unitarios.
- [x] 4.4 **Phase 4 Verification**:
  - Ejecutar `npm run check:fast` y tests de `marketplace` y `accounting`.

---

## Phase 5: Cross-Cutting & User Modules (`features/profile`, `features/ranking`, `features/notifications`, `features/organization`)

- [x] 5.1 **Profile & Git Activity**:
  - Adoptar en `access-history-panel.component.ts`, `git-credentials-page.component.ts`, `git-activity-list.component.ts` y `git-group-picker.component.ts`.
  - Actualizar specs unitarios.
- [x] 5.2 **Ranking, Notifications & Help Manuals**:
  - Adoptar en `ranking-page.component.ts`, `ranking-course-picker.component.ts`, `notifications-page.component.ts` y `help-manuals-page.component.ts`.
  - Actualizar specs unitarios.
- [x] 5.3 **Final Platform-Wide Verification**:
  - Correr `npm run check:fast` en todo el repositorio.
  - Correr `npm run verify` completo (linters, design tokens, UI kit, commits).
  - Validar estado del contenedor local en hot reload.
