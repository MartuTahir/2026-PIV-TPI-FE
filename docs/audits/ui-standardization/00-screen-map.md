# 00. Mapa de pantallas

Mapa base para las auditorías de estandarización de UI (`docs/audits/ui-standardization/`). Recorre `src/app/app.routes.ts` y cada `loadChildren`/`loadComponent` hasta el componente de página, más los componentes de `src/app/core/layout/**`.

- Base analizada: worktree `wt-ui-audit`, `develop` en el commit `aa5f9614f`. `@2026-p4-fe/ui` declarado como `^0.10.0` (`package.json:38`).
- Análisis estático (lectura y grep). No se ejecutó la app ni los tests.
- Todas las rutas de archivo son relativas a la raíz del repo.

## 1. Resumen

- **161 entradas de ruta con componente** (144 archivos de componente distintos), en 17 de las 18 carpetas de `features/` (`chat` no tiene pantalla ruteada) más el shell de `core/layout`. 5 de esas entradas son layouts que solo envuelven a sus hijas: `courses/:cohortId`, `courses/:cohortId/attendance`, `roadmap`, `roadmap/teacher/course/:id` y `admin`.
- **Tipos de pantalla**: listado 57, formulario 37, otro 33, detalle 16, dashboard 11, wizard 7.
- **Elementos detectados** (en la página o en un componente hijo): tabla en 47 rutas, filtros en 44, paginación en 39, formulario en 88.
- **23 reglas de redirección declaradas en rutas**, **17 redirecciones por guard** y **4 rutas sin componente real** (3 con `children: []` que solo redirigen y 1 placeholder). Detalle en la sección 4.
- **Cinco mecanismos de control por rol** conviven: `permissionGuard` (capability, `canMatch`), `localRoleGuard` (rol de sesión, `canActivate`, solo en desafíos teóricos), `cohortMembershipGuard`/`cohortProfessorGuard` (rol dentro de la comisión), `backofficeHomeGuard` (dashboard) y `RoadmapRoleService` (roles legacy `teacher`/`student`). Todos los rechazos por rol global terminan en `/dashboard` sin mensaje.
- **Hallazgo clave para las demás auditorías**: el mismo problema se resuelve de varias formas. Paginación: `GenericPagination` en 36 rutas, botones propios en 2 y "cargar más" en 1. Tablas: `GenericTable` en 39 rutas y `<table>` nativa en 8. Menú lateral: `<nav>` propio en `core/layout/sidebar` y `core/layout/bottom-nav`, aunque el kit tiene `GenericSidebar` (`2026-p4-fe-ui.d.ts:2355`).

### Leyenda de columnas

- **Rol**: `público` sin sesión (con `(guest)` si `guestGuard` echa a quien tiene sesión, `src/app/core/auth/auth.guard.ts:12-16`); `todos` = cualquier sesión que pasó `gatesGuard` (`src/app/core/guards/gates.guard.ts:12-37`); `student`, `professor`, `gestor`, `admin` según `RULES` en `src/app/core/services/permissions.service.ts:18-73`; `miembro/docente de la comisión` según `cohortMembershipGuard` / `cohortProfessorGuard`. `sin guard de rol` marca rutas que el menú ofrece a un solo rol pero que cualquier sesión abre escribiendo la URL.
- **Tabla / Filtros / Paginación / Formulario**: `sí` = en la plantilla de la página; `sí (hijo)` = en un componente `app-*` que la página usa (hasta 4 niveles, incluye modales y drawers); `no` = no detectado. La evidencia (archivo:línea del primer hallazgo) está en la sección 6.
- **Desvío del estándar**: solo lo visible en este mapa (tabla nativa, paginación propia, placeholder). Cada auditoría temática lo profundiza.
- **Archivo:línea**: dónde se declara la ruta.

## 2. Matriz por funcionalidad

### 2.1 Acceso público y autenticación (`auth`, `courses/attendance-scan`)

Las pantallas de login comparten el layout `AuthStage` (`src/app/features/auth/ui/auth-stage/auth-stage.ts`, montado en `src/app/features/auth/auth.routes.ts:20`), fuera del shell con navbar.

| Ruta | Rol | Componente de página | Tipo | Tabla | Filtros | Paginación | Formulario | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/login` | público (guest) | `src/app/features/auth/pages/login-page/login-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/auth/auth.routes.ts:24` |
| `/verify-code` | público (guest) | `src/app/features/auth/pages/verify-2fa-page/verify-2fa-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/auth/auth.routes.ts:32` |
| `/staff-invitation` | público | `src/app/features/auth/pages/staff-invitation-page/staff-invitation.component.ts` | formulario | no | no | no | sí | - | `src/app/features/auth/auth.routes.ts:42` |
| `/register` | público (guest) | `src/app/features/auth/pages/register-page/register-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/auth/auth.routes.ts:51` |
| `/register/confirmation` | público (guest) | `src/app/features/auth/pages/register-confirmation-page/register-confirmation-page.component.ts` | otro (confirmación) | no | no | no | no | - | `src/app/features/auth/auth.routes.ts:57` |
| `/resend-activation` | público (guest) | `src/app/features/auth/pages/resend-activation-page/resend-activation-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/auth/auth.routes.ts:65` |
| `/forgot-password` | público (guest) | `src/app/features/auth/pages/forgot-password-page/forgot-password-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/auth/auth.routes.ts:73` |
| `/activate` | público | `src/app/features/auth/pages/activate-page/activate-page.component.ts` | otro (validación de token) | no | no | no | no | - | `src/app/features/auth/auth.routes.ts:93` |
| `/reset` | público | `src/app/features/auth/pages/reset-password-page/reset-password-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/auth/auth.routes.ts:98` |
| `/invitation` | público | `src/app/features/auth/pages/invitation-page/invitation-page.component.ts` | wizard (paso 1, lectura del token) | no | no | no | no | - | `src/app/features/auth/auth.routes.ts:111` |
| `/invitation/register` | público | `src/app/features/auth/pages/invitation-register-page/invitation-register-page.component.ts` | wizard (formulario) | no | no | no | sí | - | `src/app/features/auth/auth.routes.ts:121` |
| `/invitation/verify` | público | `src/app/features/auth/pages/invitation-verify-page/invitation-verify-page.component.ts` | wizard (formulario) | no | no | no | sí | - | `src/app/features/auth/auth.routes.ts:128` |
| `/invitation/redeem` | público | `src/app/features/auth/pages/invitation-redeem-page/invitation-redeem-page.component.ts` | wizard (formulario) | no | no | no | sí | - | `src/app/features/auth/auth.routes.ts:135` |
| `/secondary-email` | público | `src/app/features/auth/pages/secondary-email-page/secondary-email-page.component.ts` | otro (validación de token) | no | no | no | no | - | `src/app/features/auth/auth.routes.ts:142` |
| `/account-pending` | todos (sesión, sin gates) | `src/app/features/auth/pages/account-pending-page/account-pending-page.component.ts` | otro (estado) | no | no | no | no | - | `src/app/features/auth/auth.routes.ts:150` |
| `/change-password` | todos (sesión, sin gates) | `src/app/features/auth/pages/change-password-page/change-password-page.component.ts` | formulario | no | no | no | sí (hijo) | - | `src/app/features/auth/auth.routes.ts:158` |
| `/accept-terms` | todos (sesión, sin gates) | `src/app/features/auth/pages/accept-terms-page/accept-terms-page.component.ts` | otro (aceptación de términos) | no | no | no | no | - | `src/app/features/auth/auth.routes.ts:166` |
| `/attendance/scan` | público | `src/app/features/courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts` | otro (resultado de escaneo QR) | no | no | no | no | - | `src/app/features/courses/attendance-scan.routes.ts:10` |

### 2.2 Onboarding (`onboarding`)

`onboardingGuard` devuelve a `/dashboard` a quien ya terminó el onboarding (`src/app/features/onboarding/onboarding.guard.ts:20-21`). Estas rutas quedan fuera de `gatesGuard` (`src/app/app.routes.ts:56-71`).

| Ruta | Rol | Componente de página | Tipo | Tabla | Filtros | Paginación | Formulario | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/onboarding/github` | todos (onboarding pendiente) | `src/app/features/onboarding/pages/github-link-page/github-link-page.component.ts` | wizard | no | no | no | no | - | `src/app/features/onboarding/onboarding.routes.ts:13` |
| `/onboarding/github/callback` | todos | `src/app/features/onboarding/pages/git-link-callback-page/git-link-callback-page.component.ts` | otro (callback OAuth) | no | no | no | no | - | `src/app/features/onboarding/onboarding.routes.ts:22` |
| `/vinculacion/callback` | todos | `src/app/features/onboarding/pages/git-link-callback-page/git-link-callback-page.component.ts` | otro (callback OAuth) | no | no | no | no | - | `src/app/app.routes.ts:66` |
| `/onboarding/avatar` | todos (onboarding pendiente) | `src/app/features/onboarding/pages/avatar-selection-page/avatar-selection-page.component.ts` | wizard | no | no | no | no | - | `src/app/features/onboarding/onboarding.routes.ts:29` |
| `/onboarding/tour` | todos (onboarding pendiente) | `src/app/features/onboarding/pages/guided-tour-page/guided-tour-page.component.ts` | wizard | no | no | no | no | - | `src/app/features/onboarding/onboarding.routes.ts:36` |

### 2.3 Inicio (`dashboard`)

| Ruta | Rol | Componente de página | Tipo | Tabla | Filtros | Paginación | Formulario | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/dashboard` | student, professor | `src/app/features/dashboard/pages/dashboard-page/dashboard-page.component.ts` | dashboard | no | sí (hijo) | no | no | - | `src/app/features/dashboard/dashboard.routes.ts:23` |

### 2.4 Cursos y comisiones (`courses`, `course-calibration`)

Todo lo que cuelga de `/courses/:cohortId` pasa por `cohortMembershipGuard` (`src/app/features/courses/courses.routes.ts:40`) y se dibuja dentro de `CohortLayoutPageComponent`. Las rutas marcadas "docente de la comisión" usan `cohortProfessorGuard`; un alumno es redirigido a `/courses/:cohortId/general` (`src/app/features/courses/data-access/cohort-professor.guard.ts:39` y `:48`).

| Ruta | Rol | Componente de página | Tipo | Tabla | Filtros | Paginación | Formulario | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/courses` | todos | `src/app/features/courses/pages/course-list-page/course-list-page.component.ts` | listado | no | sí | sí | sí (hijo) | - | `src/app/features/courses/courses.routes.ts:16` |
| `/courses/access-denied` | todos | `src/app/features/courses/pages/access-denied-page/access-denied-page.component.ts` | otro (error) | no | no | no | no | - | `src/app/features/courses/courses.routes.ts:18` |
| `/courses/:cohortId (layout)` | miembro de la comisión | `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts` | otro (layout con tabs) | sí (hijo) | no | no | sí (hijo) | - | `src/app/features/courses/courses.routes.ts:38` |
| `/courses/:cohortId/general` | miembro de la comisión | `src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts` | detalle | no | sí (hijo) | no | sí (hijo) | - | `src/app/features/courses/courses.routes.ts:52` |
| `/courses/:cohortId/general/sections/:sectionId/settings` | docente de la comisión | `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts` | formulario | no | no | no | sí (hijo) | - | `src/app/features/courses/courses.routes.ts:44` |
| `/courses/:cohortId/sections/:sectionId` | miembro de la comisión | `src/app/features/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts` | detalle | no | sí (hijo) | no | sí (hijo) | - | `src/app/features/courses/courses.routes.ts:55` |
| `/courses/:cohortId/participants` | docente de la comisión | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.ts` | listado | sí (hijo) | sí | sí (hijo) | sí | tabla nativa `<table>` en el hijo | `src/app/features/courses/courses.routes.ts:64` |
| `/courses/:cohortId/invitations` | docente de la comisión | `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.ts` | listado | sí | no | sí | sí | tabla nativa `<table>` | `src/app/features/courses/courses.routes.ts:86` |
| `/courses/:cohortId/attendance (layout)` | docente de la comisión | `src/app/features/courses/pages/attendance/attendance-layout-page/attendance-layout-page.component.ts` | otro (layout con tabs) | no | no | no | no | - | `src/app/features/courses/courses.routes.ts:103` |
| `/courses/:cohortId/attendance` | docente de la comisión | `src/app/features/courses/pages/attendance/attendance-start-page/attendance-start-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/courses/courses.routes.ts:115` |
| `/courses/:cohortId/attendance/manual` | docente de la comisión | `src/app/features/courses/pages/attendance/attendance-manual-page/attendance-manual-page.component.ts` | listado | sí (hijo) | no | no | no | - | `src/app/features/courses/courses.routes.ts:123` |
| `/courses/:cohortId/attendance/qr/:classId` | docente de la comisión | `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts` | otro (proyección QR) | sí (hijo) | sí | no | no | - | `src/app/features/courses/courses.routes.ts:130` |
| `/courses/:cohortId/attendance/history` | docente de la comisión | `src/app/features/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts` | listado | sí | sí | no | sí | - | `src/app/features/courses/courses.routes.ts:137` |
| `/courses/:cohortId/attendance/settings` | docente de la comisión | `src/app/features/courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts` | formulario | sí (hijo) | no | no | sí | - | `src/app/features/courses/courses.routes.ts:144` |
| `/courses/:cohortId/grades` | docente de la comisión | `src/app/features/courses/pages/cohort-submodule-page/cohort-submodule-page.component.ts` | otro (placeholder) | no | no | no | no | placeholder (solo `GenericEmptyState`) | `src/app/features/courses/courses.routes.ts:153` |
| `/courses/:cohortId/groups` | docente de la comisión | `src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts` | listado | no | sí (hijo) | sí (hijo) | sí (hijo) | - | `src/app/features/courses/courses.routes.ts:165` |
| `/courses/:cohortId/settings/ai` | docente de la comisión | `src/app/features/courses/pages/cohort-ai-settings-page/cohort-ai-settings-page.component.ts` | formulario | no | no | sí (hijo) | sí (hijo) | reutiliza paneles de admin (`app-llm-providers-panel`, `app-llm-functions-panel`) | `src/app/features/courses/courses.routes.ts:322` |
| `/courses/:cohortId/settings` | docente de la comisión | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts` | formulario | sí (hijo) | no | no | sí (hijo) | - | `src/app/features/courses/courses.routes.ts:334` |
| `/courses/:cohortId/settings/calibration` | docente de la comisión | `src/app/features/course-calibration/pages/course-calibration-page/course-calibration-page.component.ts` | otro (hub con tabs) | sí (hijo) | no | no | sí (hijo) | - | `src/app/features/courses/courses.routes.ts:177` |
| `/courses/:cohortId/settings/calibration/history` | docente de la comisión | `src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.ts` | listado | sí | no | sí | no | - | `src/app/features/courses/courses.routes.ts:189` |
| `/courses/:cohortId/settings/calibration/assignments` | docente de la comisión | `src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.ts` | listado | sí | no | no | no | - | `src/app/features/courses/courses.routes.ts:201` |
| `/courses/:cohortId/settings/calibration/skills` | docente de la comisión | `src/app/features/course-calibration/pages/skill-catalog-page/skill-catalog-page.component.ts` | listado | no | sí | no | no | - | `src/app/features/courses/courses.routes.ts:213` |
| `/courses/:cohortId/settings/calibration/presets` | docente de la comisión | `src/app/features/course-calibration/pages/presets-page/presets-page.component.ts` | listado | no | sí | sí | no | - | `src/app/features/courses/courses.routes.ts:225` |
| `/courses/:cohortId/settings/calibration/rubric-packs` | docente de la comisión | `src/app/features/course-calibration/pages/rubric-packs-page/rubric-packs-page.component.ts` | listado | no | no | no | sí | - | `src/app/features/courses/courses.routes.ts:237` |
| `/courses/:cohortId/settings/calibration/rubric-packs/:versionId` | docente de la comisión | `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/courses/courses.routes.ts:249` |
| `/courses/:cohortId/settings/calibration/shadow-runs` | docente de la comisión | `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.ts` | listado | no | no | no | sí | - | `src/app/features/courses/courses.routes.ts:261` |
| `/courses/:cohortId/settings/calibration/runs/:runId` | docente de la comisión | `src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.ts` | detalle | sí | no | no | sí (hijo) | - | `src/app/features/courses/courses.routes.ts:273` |
| `/courses/:cohortId/settings/calibration/rubrics/:versionId` | docente de la comisión | `src/app/features/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/courses/courses.routes.ts:286` |
| `/courses/:cohortId/settings/calibration/golden-sets/:versionId` | docente de la comisión | `src/app/features/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.ts` | formulario | sí (hijo) | no | no | sí (hijo) | - | `src/app/features/courses/courses.routes.ts:298` |
| `/courses/:cohortId/settings/calibration/golden-sets/:versionId/cases/:caseId` | docente de la comisión | `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/courses/courses.routes.ts:310` |
| `/courses/:courseId/trades/:tradeItemId` | todos (sin guard de rol) | `src/app/features/marketplace/pages/offer-detail-page/offer-detail-page.component.ts` | detalle | no | no | no | sí (hijo) | - | `src/app/features/courses/courses.routes.ts:26` |

### 2.5 Desafíos e intentos (`challenges`)

`/challenges` es el catálogo de autoría y solo lo abre `professor` (`authorChallenges`, `src/app/features/challenges/challenges.routes.ts:20`). El alumno ve "Desafíos" en el menú, pero apunta a `/attempts` (`src/app/core/layout/navigation/navigation.ts:139`). Si escribe `/challenges`, termina en `/dashboard` (`src/app/core/guards/permission.guard.ts:33`).

| Ruta | Rol | Componente de página | Tipo | Tabla | Filtros | Paginación | Formulario | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/challenges` | professor | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.ts` | listado | sí (hijo) | sí | sí | sí (hijo) | - | `src/app/features/challenges/challenges.routes.ts:18` |
| `/challenges/new` | professor | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/challenges/challenges.routes.ts:25` |
| `/challenges/library` | professor | `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.ts` | listado | sí | sí | sí | no | - | `src/app/features/challenges/challenges.routes.ts:35` |
| `/challenges/marketplace` | professor | `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.ts` | listado | sí | sí | sí | no | - | `src/app/features/challenges/challenges.routes.ts:44` |
| `/challenges/:challengeId/edit` | professor | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/challenges/challenges.routes.ts:53` |
| `/challenges/:challengeId/view` | professor | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.ts` | detalle (formulario en solo lectura) | no | no | no | sí | - | `src/app/features/challenges/challenges.routes.ts:64` |
| `/challenges/:challengeId/tracking` | professor | `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.ts` | listado | sí | no | no | sí | - | `src/app/features/challenges/challenges.routes.ts:88` |
| `/challenges/:challengeId/attempts` | professor, admin | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.ts` | listado | sí | sí | sí | no | - | `src/app/features/challenges/challenges.routes.ts:97` |
| `/challenges/:challengeId/courses/:courseId/attempts` | professor, admin | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.ts` | listado | sí | sí | sí | no | - | `src/app/features/challenges/challenges.routes.ts:106` |
| `/challenges/courses/:courseId/challenges/:challengeId/attempts` | professor, admin | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.ts` | listado | sí | sí | sí | no | - | `src/app/features/challenges/challenges.routes.ts:115` |
| `/challenges/:challengeId` | professor | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/challenges/challenges.routes.ts:124` |
| `/challenges/practical/attempts/:attemptId` | todos (sin guard de rol) | `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts` | otro (resolución de intento) | no | no | no | sí | - | `src/app/features/challenges/practical-challenges/practical-challenges.routes.ts:26` |
| `/challenges/practical/attempts/:intentoId/evidence` | professor | `src/app/features/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-panel-page.component.ts` | detalle | no | no | sí | sí (hijo) | paginación por "cargar más" (`loadMore`), no `GenericPagination` | `src/app/features/challenges/practical-challenges/practical-challenges.routes.ts:28` |
| `/challenges/practical/sokoban/:challengeId` | todos (sin guard de rol) | `src/app/features/challenges/practical-challenges/pages/sokoban-play-page/sokoban-play-page.component.ts` | otro (juego) | no | no | no | no | - | `src/app/features/challenges/practical-challenges/practical-challenges.routes.ts:36` |
| `/challenges/practical/edit/:challengeId` | professor | `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts` | formulario (con tabs) | no | no | no | sí | - | `src/app/features/challenges/practical-challenges/practical-challenges.routes.ts:49` |
| `/challenges/practical/setup/:challengeId` | professor | `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/challenges/practical-challenges/practical-challenges.routes.ts:58` |
| `/challenges/theoretical/bank` | professor | `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts` | listado | sí | sí | no | sí | - | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:28` |
| `/challenges/theoretical/generator` | professor | `src/app/features/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts` | formulario | no | no | no | sí (hijo) | - | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:38` |
| `/challenges/theoretical/generator/:cohortId/requests/:requestId` | professor | `src/app/features/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts` | listado (revisión de borradores) | no | no | no | sí (hijo) | - | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:48` |
| `/challenges/theoretical/questions/new` | professor | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:57` |
| `/challenges/theoretical/questions/:itemId/edit` | professor | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:66` |
| `/challenges/theoretical/quizzes` | professor | `src/app/features/challenges/theoretical-challenges/pages/my-quizzes-page/my-quizzes-page.component.ts` | listado | sí | no | sí | no | - | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:76` |
| `/challenges/theoretical/authoring/:challengeId` | professor | `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.ts` | formulario | no | sí (hijo) | sí (hijo) | sí | - | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:93` |
| `/challenges/theoretical/attempts/:attemptId` | student | `src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts` | otro (resolución de intento) | no | no | no | sí (hijo) | - | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:104` |
| `/challenges/theoretical/attempts/:attemptId/review` | student | `src/app/features/challenges/theoretical-challenges/pages/attempt-review-page/attempt-review-page.component.ts` | detalle | no | no | no | no | - | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:112` |
| `/challenges/theoretical/corrections` | professor | `src/app/features/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts` | listado (cola de corrección) | no | no | no | sí | - | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:122` |
| `/challenges/theoretical/quizzes/:contentId/preview` | professor | `src/app/features/challenges/theoretical-challenges/pages/quiz-preview-page/quiz-preview-page.component.ts` | detalle | no | no | no | sí (hijo) | - | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:131` |
| `/attempts` | student | `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.ts` | listado | sí | sí | sí | no | - | `src/app/features/challenges/attempts.routes.ts:17` |
| `/attempts/:attemptId/review` | student | `src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.ts` | detalle | no | no | no | no | - | `src/app/features/challenges/attempts.routes.ts:28` |

### 2.6 Economía y marketplace (`accounting`, `marketplace`)

`/accounting` y `/marketplace` (modo entrar) comparten `app-economy-nav` y `app-economy-breadcrumb` de `core/layout` (ver 2.11). `/marketplace` resuelve dos rutas con el mismo path: `professor` entra a la de gestión (`canPickCatalogCohort`, `src/app/features/marketplace/marketplace.routes.ts:35-42`) y el resto a la de "entrar".

| Ruta | Rol | Componente de página | Tipo | Tabla | Filtros | Paginación | Formulario | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/accounting` | todos (sin guard de rol) | `src/app/features/accounting/pages/accounting-page/accounting-page.component.ts` | dashboard | no | sí (hijo) | sí (hijo) | sí (hijo) | paginación propia (botones), ver nota en economy-inventory.component.html:245 | `src/app/features/accounting/accounting.routes.ts:7` |
| `/accounting/inventory` | todos (sin guard de rol) | `src/app/features/accounting/pages/accounting-page/accounting-page.component.ts` | listado | no | sí (hijo) | sí (hijo) | sí (hijo) | paginación propia (botones), ver nota en economy-inventory.component.html:245 | `src/app/features/accounting/accounting.routes.ts:8` |
| `/marketplace (modo gestión)` | professor | `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts` | listado (selector de curso) | no | no | sí | no | - | `src/app/features/marketplace/marketplace.routes.ts:39` |
| `/marketplace (modo entrar)` | student, gestor, admin | `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts` | listado (selector de curso) | no | no | sí | no | - | `src/app/features/marketplace/marketplace.routes.ts:50` |
| `/marketplace/course/:courseId` | todos (sin guard de rol) | `src/app/features/marketplace/pages/market-dashboard-page/market-dashboard-page.component.ts` | dashboard | no | sí (hijo) | sí (hijo) | sí (hijo) | - | `src/app/features/marketplace/marketplace.routes.ts:60` |
| `/marketplace/course/:courseId/catalog` | todos (sin guard de rol) | `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts` | listado | no | sí | sí | sí | - | `src/app/features/marketplace/marketplace.routes.ts:61` |
| `/marketplace/course/:courseId/offers/:offerId` | todos (sin guard de rol) | `src/app/features/marketplace/pages/offer-detail-page/offer-detail-page.component.ts` | detalle | no | no | no | sí (hijo) | - | `src/app/features/marketplace/marketplace.routes.ts:62` |
| `/marketplace/course/:courseId/orders` | todos (sin guard de rol) | `src/app/features/marketplace/pages/student-orders-page/student-orders-page.component.ts` | listado | no | sí | sí | sí | - | `src/app/features/marketplace/marketplace.routes.ts:63` |
| `/marketplace/course/:courseId/inventory` | todos (sin guard de rol) | `src/app/features/marketplace/pages/course-inventory-page/course-inventory-page.component.ts` | listado | no | no | no | no | - | `src/app/features/marketplace/marketplace.routes.ts:64` |
| `/marketplace/course/:courseId/auctions` | todos (sin guard de rol) | `src/app/features/marketplace/pages/course-market-coming-soon-page/course-market-coming-soon-page.component.ts` | otro (próximamente) | no | no | no | no | pantalla "próximamente" | `src/app/features/marketplace/marketplace.routes.ts:66` |
| `/marketplace/course/:courseId/goals` | todos (sin guard de rol) | `src/app/features/marketplace/pages/course-market-coming-soon-page/course-market-coming-soon-page.component.ts` | otro (próximamente) | no | no | no | no | pantalla "próximamente" | `src/app/features/marketplace/marketplace.routes.ts:75` |
| `/marketplace/course/:courseId/chests` | todos (sin guard de rol) | `src/app/features/marketplace/pages/course-market-coming-soon-page/course-market-coming-soon-page.component.ts` | otro (próximamente) | no | no | no | no | pantalla "próximamente" | `src/app/features/marketplace/marketplace.routes.ts:84` |
| `/marketplace/manage` | professor | `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts` | listado (selector de curso) | no | no | sí | no | - | `src/app/features/marketplace/marketplace.routes.ts:100` |
| `/marketplace/manage/:courseId` | todos (sin guard de rol) | `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts` | listado | no | sí | sí | no | - | `src/app/features/marketplace/marketplace.routes.ts:106` |
| `/marketplace/manage/:courseId/publish` | todos (sin guard de rol) | `src/app/features/marketplace/pages/publish-offer-page/publish-offer-page.component.ts` | formulario | no | no | no | sí (hijo) | - | `src/app/features/marketplace/marketplace.routes.ts:107` |
| `/marketplace/manage/:courseId/edit/:offerId` | todos (sin guard de rol) | `src/app/features/marketplace/pages/edit-offer-page/edit-offer-page.component.ts` | formulario | no | no | no | sí (hijo) | - | `src/app/features/marketplace/marketplace.routes.ts:108` |
| `/marketplace/manage/:courseId/sales` | todos (sin guard de rol) | `src/app/features/marketplace/pages/sales-summary-page/sales-summary-page.component.ts` | dashboard | sí (hijo) | sí (hijo) | sí (hijo) | sí | - | `src/app/features/marketplace/marketplace.routes.ts:109` |
| `/marketplace/manage/:courseId/goals` | todos (sin guard de rol) | `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts` | listado | sí | no | sí | no | - | `src/app/features/marketplace/marketplace.routes.ts:110` |
| `/marketplace/manage/:courseId/goals/publish` | todos (sin guard de rol) | `src/app/features/marketplace/pages/publish-goal-page/publish-goal-page.component.ts` | formulario | no | no | no | sí (hijo) | - | `src/app/features/marketplace/marketplace.routes.ts:111` |
| `/marketplace/manage/:courseId/goals/:goalId` | todos (sin guard de rol) | `src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts` | detalle | sí (hijo) | no | no | no | - | `src/app/features/marketplace/marketplace.routes.ts:112` |
| `/marketplace/manage/:courseId/goals/:goalId/edit` | todos (sin guard de rol) | `src/app/features/marketplace/pages/edit-goal-page/edit-goal-page.component.ts` | formulario | no | no | no | sí (hijo) | - | `src/app/features/marketplace/marketplace.routes.ts:113` |

### 2.7 Roadmap, mundos y gamificación (`roadmap`, `harbor`, `ranking`)

El rol del roadmap no sale de `TokenStoreService`: `RoadmapRoleService` traduce los roles legacy (`teacher`, `admin`, `gestor` pasan a `TEACHER`, `src/app/features/roadmap/data-access/session/roadmap-role.service.ts:21-23`) y solo decide a qué home redirigir. Ninguna hija de `/roadmap` tiene guard de rol. `/harbor` está fuera del shell (pantalla completa 3D, `src/app/app.routes.ts:37-47`).

| Ruta | Rol | Componente de página | Tipo | Tabla | Filtros | Paginación | Formulario | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/roadmap (layout)` | todos | `src/app/features/roadmap/pages/roadmap-shell/roadmap-shell.component.ts` | otro (layout) | no | no | no | no | - | `src/app/features/roadmap/roadmap.routes.ts:20` |
| `/roadmap/teacher` | todos (sin guard de rol) | `src/app/features/roadmap/pages/teacher-home-page/teacher-home-page.component.ts` | listado | no | no | no | no | - | `src/app/features/roadmap/roadmap.routes.ts:27` |
| `/roadmap/teacher/course/:id (layout)` | todos (sin guard de rol) | `src/app/features/roadmap/pages/course-editor-page/course-editor-page.component.ts` | otro (layout editor) | no | no | no | sí (hijo) | - | `src/app/features/roadmap/roadmap.routes.ts:35` |
| `/roadmap/teacher/course/:id/map` | todos (sin guard de rol) | `src/app/features/roadmap/pages/course-map-page/course-map-page.component.ts` | otro (editor de mapa) | no | sí (hijo) | no | sí (hijo) | - | `src/app/features/roadmap/roadmap.routes.ts:44` |
| `/roadmap/teacher/progress/:id` | todos (sin guard de rol) | `src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts` | listado | sí | no | no | no | - | `src/app/features/roadmap/roadmap.routes.ts:54` |
| `/roadmap/student/avatar` | todos (sin guard de rol) | `src/app/features/roadmap/pages/avatar-editor-page/avatar-editor-page.component.ts` | otro (editor de avatar) | no | no | no | no | - | `src/app/features/roadmap/roadmap.routes.ts:69` |
| `/roadmap/play/:id` | todos (sin guard de rol) | `src/app/features/roadmap/pages/worlds-page/worlds-page.component.ts` | otro (mundo) | no | no | no | no | - | `src/app/features/roadmap/roadmap.routes.ts:77` |
| `/roadmap/play/:id/:sectionId` | todos (sin guard de rol) | `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.ts` | otro (mundo 3D) | no | no | no | no | - | `src/app/features/roadmap/roadmap.routes.ts:83` |
| `/roadmap/student/play/:sectionId` | todos (sin guard de rol) | `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.ts` | otro (mundo 3D) | no | no | no | no | - | `src/app/features/roadmap/roadmap.routes.ts:90` |
| `/roadmap/badges/:id` | todos | `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.ts` | listado | no | no | no | sí | - | `src/app/features/roadmap/roadmap.routes.ts:97` |
| `/roadmap/student/inventory` | todos (sin guard de rol) | `src/app/features/roadmap/pages/my-inventory-page/my-inventory-page.component.ts` | listado | no | no | no | no | - | `src/app/features/roadmap/roadmap.routes.ts:105` |
| `/harbor` | todos | `src/app/features/harbor/pages/harbor-page/harbor-page.component.ts` | otro (mundo 3D) | no | no | no | no | - | `src/app/features/harbor/harbor.routes.ts:7` |
| `/harbor/:cohortId` | todos | `src/app/features/harbor/pages/harbor-page/harbor-page.component.ts` | otro (mundo 3D) | no | no | no | no | - | `src/app/features/harbor/harbor.routes.ts:8` |
| `/ranking` | todos | `src/app/features/ranking/pages/ranking-page/ranking-page.component.ts` | listado | sí | no | sí | no | tabla nativa `<table>` | `src/app/features/ranking/ranking.routes.ts:13` |
| `/ranking/:courseId` | todos | `src/app/features/ranking/pages/ranking-page/ranking-page.component.ts` | listado | sí | no | sí | no | tabla nativa `<table>` | `src/app/features/ranking/ranking.routes.ts:14` |

### 2.8 Social, tutor IA y encuestas (`notifications`, `chat`, `ai-tutor`, `surveys`)

El chat no tiene pantalla ruteada. Se abre como panel desde la barra superior (`app-chat-panel-page` en `src/app/core/layout/topbar/topbar.component.html:26`). `/chat` y `/courses/:cohortId/chat` solo redirigen (sección 4).

| Ruta | Rol | Componente de página | Tipo | Tabla | Filtros | Paginación | Formulario | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/notifications` | todos | `src/app/features/notifications/pages/notifications-page/notifications-page.component.ts` | listado | no | sí | sí | sí (hijo) | - | `src/app/features/notifications/notifications.routes.ts:4` |
| `/ai-tutor` | todos (sin guard de rol) | `src/app/features/ai-tutor/pages/ai-chat-page/ai-chat-page.component.ts` | otro (chat) | no | no | no | no | - | `src/app/features/ai-tutor/ai-tutor.routes.ts:5` |
| `/ai-tutor/:challengeId/chat` | todos (sin guard de rol) | `src/app/features/ai-tutor/pages/ai-chat-page/ai-chat-page.component.ts` | otro (chat) | no | no | no | no | - | `src/app/features/ai-tutor/ai-tutor.routes.ts:6` |
| `/surveys` | todos | `src/app/features/surveys/pages/survey-list-page/survey-list-page.component.ts` | listado | no | no | no | no | - | `src/app/features/surveys/surveys.routes.ts:6` |
| `/surveys/:surveyId` | todos | `src/app/features/surveys/pages/survey-respond-page/survey-respond-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/surveys/surveys.routes.ts:7` |

### 2.9 Perfil (`profile`)

`/profile` cambia de contenido según el rol: el panel de cursos solo se muestra a `STUDENT` y el de alumnos solo a `PROFESSOR` (`src/app/features/profile/pages/profile-page/profile-page.component.html:57` y `:65`). La tabla, los filtros y la paginación detectados vienen de esos paneles.

| Ruta | Rol | Componente de página | Tipo | Tabla | Filtros | Paginación | Formulario | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/profile` | todos | `src/app/features/profile/pages/profile-page/profile-page.component.ts` | detalle | sí (hijo) | sí (hijo) | sí (hijo) | sí (hijo) | - | `src/app/features/profile/profile.routes.ts:11` |
| `/profile/sessions` | todos | `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.ts` | listado | sí | no | no | no | - | `src/app/features/profile/profile.routes.ts:16` |
| `/profile/public/:id` | todos | `src/app/features/profile/pages/public-profile-page/public-profile-page.component.ts` | detalle | no | no | no | no | - | `src/app/features/profile/profile.routes.ts:24` |
| `/profile/whitelist-request` | todos (sin guard de rol) | `src/app/features/profile/pages/whitelist-request-page/whitelist-request-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/profile/profile.routes.ts:31` |

### 2.10 Backoffice y gobierno de IA (`admin`, `ia-governance`)

`/admin` exige `manageUsers` (`admin`, `gestor`; `src/app/app.routes.ts:179`). La mayoría de las hijas exige además `editGlobalConfig` (solo `admin`). Un `gestor` que las pide cae en `/dashboard`, y `backofficeHomeGuard` lo manda a `/admin` (`src/app/features/dashboard/dashboard.routes.ts:14-20`). `/admin/ia-governance` se resuelve antes que `/admin` y la ven `professor` y `admin` (`src/app/app.routes.ts:168-170`).

| Ruta | Rol | Componente de página | Tipo | Tabla | Filtros | Paginación | Formulario | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/admin/ia-governance/alerts` | professor, admin | `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts` | listado | no | sí | no | no | - | `src/app/features/ia-governance/ia-governance.routes.ts:14` |
| `/admin/ia-governance/calibration/:courseId` | professor, admin | `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts` | detalle | no | no | no | no | - | `src/app/features/ia-governance/ia-governance.routes.ts:21` |
| `/admin/notification-triggers` | admin, gestor | `src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts` | listado | sí | no | no | sí (hijo) | tabla nativa `<table>` | `src/app/features/admin/admin.routes.ts:17` |
| `/admin (layout)` | admin, gestor | `src/app/features/admin/slices/08-resilience-error-api/backoffice-shell.component.ts` | otro (layout Backoffice) | no | no | no | no | - | `src/app/features/admin/admin.routes.ts:25` |
| `/admin` | admin, gestor | `src/app/features/admin/slices/07-admin-dashboard-shell/admin-dashboard-home.component.ts` | dashboard | no | no | no | no | - | `src/app/features/admin/admin.routes.ts:33` |
| `/admin/parameters/:key/history` | admin | `src/app/features/admin/slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component.ts` | listado | no | no | no | no | - | `src/app/features/admin/admin.routes.ts:41` |
| `/admin/parameters` | admin | `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.ts` | listado | sí | sí | no | sí (hijo) | - | `src/app/features/admin/admin.routes.ts:50` |
| `/admin/settings` | admin | `src/app/features/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.ts` | formulario | no | no | no | sí (hijo) | - | `src/app/features/admin/admin.routes.ts:59` |
| `/admin/audit` | admin | `src/app/features/admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component.ts` | listado | sí | sí | sí | no | tabla nativa `<table>` | `src/app/features/admin/admin.routes.ts:69` |
| `/admin/llm/providers` | admin | `src/app/features/admin/slices/09-llm-providers/pages/llm-providers-page/llm-providers-page.component.ts` | listado | no | no | sí (hijo) | sí (hijo) | - | `src/app/features/admin/admin.routes.ts:78` |
| `/admin/llm/models` | admin | `src/app/features/admin/slices/10-llm-models/pages/llm-models-page/llm-models-page.component.ts` | listado | no | no | no | sí (hijo) | - | `src/app/features/admin/admin.routes.ts:87` |
| `/admin/llm/golden-set/cases` | admin | `src/app/features/admin/slices/08-resilience-error-api/ui/admin-route-placeholder.component.ts` | otro (placeholder) | no | no | no | no | placeholder genérico, sin pantalla real | `src/app/features/admin/admin.routes.ts:96` |
| `/admin/llm/golden-set/profile` | admin | `src/app/features/admin/slices/12-golden-set-profile/pages/golden-set-profile-page/golden-set-profile-page.component.ts` | detalle | no | no | no | no | - | `src/app/features/admin/admin.routes.ts:103` |
| `/admin/llm/golden-set/runs` | admin | `src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.ts` | listado | sí | no | no | no | - | `src/app/features/admin/admin.routes.ts:113` |
| `/admin/llm/golden-set/governance` | admin | `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.ts` | listado | sí | sí | sí | sí | - | `src/app/features/admin/admin.routes.ts:123` |
| `/admin/ai-consumption` | admin | `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-summary/ai-consumption-summary.component.ts` | dashboard | no | sí | no | no | - | `src/app/features/admin/admin.routes.ts:134` |
| `/admin/ai-consumption/providers` | admin | `src/app/features/admin/slices/17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component.ts` | listado | sí | sí | no | sí (hijo) | - | `src/app/features/admin/admin.routes.ts:143` |
| `/admin/ai-consumption/domains/:domain` | admin | `src/app/features/admin/slices/17-ai-consumption/pages/domain-detail-page/domain-detail-page.component.ts` | detalle | sí (hijo) | no | no | no | - | `src/app/features/admin/admin.routes.ts:152` |
| `/admin/ai-consumption/domains` | admin | `src/app/features/admin/slices/17-ai-consumption/pages/domains-ranking-page/domains-ranking-page.component.ts` | listado | sí (hijo) | sí | no | no | - | `src/app/features/admin/admin.routes.ts:161` |
| `/admin/ai-consumption/timeseries` | admin | `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.ts` | dashboard | no | sí | sí | sí (hijo) | - | `src/app/features/admin/admin.routes.ts:170` |
| `/admin/ai-consumption/users` | admin | `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.ts` | listado | sí (hijo) | sí | sí | sí (hijo) | - | `src/app/features/admin/admin.routes.ts:179` |
| `/admin/ingestion` | admin | `src/app/features/admin/slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component.ts` | dashboard | sí (hijo) | no | no | no | - | `src/app/features/admin/admin.routes.ts:189` |
| `/admin/reports/teacher` | admin | `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.ts` | dashboard | sí | sí | no | sí | - | `src/app/features/admin/admin.routes.ts:200` |
| `/admin/reports/teacher/:courseId` | admin | `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.ts` | dashboard | sí | sí | no | sí | - | `src/app/features/admin/admin.routes.ts:208` |
| `/admin/reports/kpis` | admin | `src/app/features/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.ts` | dashboard | no | sí | no | sí | - | `src/app/features/admin/admin.routes.ts:217` |
| `/admin/reports/builder` | admin | `src/app/features/admin/slices/15-report-builder/pages/report-builder-page/report-builder-page.component.ts` | formulario | sí (hijo) | no | no | sí (hijo) | - | `src/app/features/admin/admin.routes.ts:227` |
| `/admin/alerts` | admin | `src/app/features/admin/slices/14-alerts/pages/alerts-page/alerts-page.component.ts` | listado | sí (hijo) | sí (hijo) | no | sí (hijo) | - | `src/app/features/admin/admin.routes.ts:236` |
| `/admin/legal/terms` | admin | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/admin/admin.routes.ts:247` |
| `/admin/users` | admin, gestor | `src/app/features/admin/pages/users-list-page/users-list-page.component.ts` | listado | sí | sí | sí | sí (hijo) | tabla nativa `<table>` | `src/app/features/admin/admin.routes.ts:257` |
| `/admin/users/new` | admin | `src/app/features/admin/pages/user-create-page/user-create-page.component.ts` | formulario | no | no | no | sí | - | `src/app/features/admin/admin.routes.ts:264` |
| `/admin/users/:id/role` | admin, gestor | `src/app/features/admin/pages/user-role-page/user-role-page.component.ts` | formulario | no | no | no | no | radiogroup propio (`role="radiogroup"`) en user-role-page.component.html:32 | `src/app/features/admin/admin.routes.ts:272` |
| `/admin/whitelist` | admin, gestor | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.ts` | listado | sí | sí | sí | sí | tabla nativa `<table>` | `src/app/features/admin/admin.routes.ts:279` |

### 2.11 Shell de la aplicación (`core/layout`)

`MainLayoutComponent` envuelve todas las rutas protegidas excepto `/harbor` y las de auth (`src/app/app.routes.ts:51-53`). El menú depende del rol primario (`ADMIN > GESTOR > PROFESSOR > STUDENT`, `src/app/core/layout/navigation/navigation.ts:160-165`).

| Componente | Dónde se usa | Qué resuelve | Uso del kit | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- |
| `MainLayoutComponent` | shell de las rutas protegidas | sidebar, topbar, banner de términos, bottom-nav | no usa `generic-*` en su plantilla | - | `src/app/core/layout/main-layout/main-layout.component.ts:54-100` |
| `SidebarComponent` | `main-layout` | menú lateral de escritorio | ninguno | `<nav>` propio; el kit tiene `GenericSidebar` | `src/app/core/layout/sidebar/sidebar.component.ts:24` |
| `BottomNavComponent` | `main-layout` | menú inferior móvil y panel "más" | ninguno | `<nav>` propio | `src/app/core/layout/bottom-nav/bottom-nav.component.ts:17`, `:46` |
| `TopbarComponent` | `main-layout` | campana, chat, menú de cuenta | `GenericPopover`, `GenericIcon`, `GenericBadge` | menú de cuenta propio; el kit tiene `GenericAccountMenu` (`2026-p4-fe-ui.d.ts:2386`) | `src/app/core/layout/topbar/topbar.component.html:6`, `:26`, `:132` |
| `AccountPreferencesComponent` | `topbar` | tema, movimiento, idioma | `GenericSegmented`, `GenericSwitch` | - | `src/app/core/layout/account-preferences/account-preferences.component.html:6`, `:14`, `:19` |
| `LanguageSwitcherComponent` | `account-preferences`, `accept-terms-page`, `profile-page` | idioma | (componente propio) | - | `src/app/core/layout/account-preferences/account-preferences.component.html:27` |
| `EconomyNavComponent` | `accounting-page`, `catalog-manage-list-page` | tabs Billetera/Inventario/Mercado | ninguno | tabs con clases `tpi-tabs`/`tpi-tab` escritas a mano; el kit tiene `GenericTabs` (`2026-p4-fe-ui.d.ts:1910`) | `src/app/core/layout/economy-nav/economy-nav.component.ts:18-20` |
| `EconomyBreadcrumbComponent` | `accounting-page`, `catalog-manage-list-page` | migas de Economía | `GenericBreadcrumb` | - | `src/app/core/layout/economy-breadcrumb/economy-breadcrumb.component.ts:17` |
| `NavIconSpriteComponent` | `main-layout` | sprite SVG de iconos del menú | ninguno | iconos propios en lugar de `GenericIcon` | `src/app/core/layout/main-layout/main-layout.component.ts:54` |

## 3. Desvíos ordenados por impacto

Ordenados por cantidad de pantallas afectadas y por si el usuario lo nota.

| # | Desvío | Pantallas afectadas | Lo ve el usuario | Evidencia |
| --- | --- | --- | --- | --- |
| 1 | Rutas pensadas para un rol sin guard de rol: cualquier sesión las abre por URL. El menú no las ofrece, pero el backend es la única barrera. | 19: `/marketplace/manage/:courseId/**` (8, de gestión docente, mientras que `/marketplace/manage` sí tiene guard); `/roadmap/teacher/**` (4) y `/roadmap/student/**` + `/roadmap/play/**` (5); `/accounting` (2, el menú y la capability `viewOwnInventory` son de `STUDENT`) | Sí, al pegar una URL: ve la pantalla y luego errores 403 | `src/app/features/marketplace/marketplace.routes.ts:102` frente a `:106-113`; `src/app/features/roadmap/roadmap.routes.ts:26-110`; `src/app/core/services/permissions.service.ts:34` |
| 2 | Rechazo por rol sin aviso: `permissionGuard`, `localRoleGuard` y `redirectChatGuard` mandan a `/dashboard` sin mensaje. Caso típico: el alumno pide `/challenges`. | Las rutas con `permissionGuard` (43 usos en archivos de rutas), las 11 con `localRoleGuard` y las 3 de chat | Sí: la navegación "rebota" al inicio | `src/app/core/guards/permission.guard.ts:33`; `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:15-19`; `src/app/features/chat/data-access/redirect-chat.guard.ts:8` |
| 3 | Cinco mecanismos distintos de control por rol, incluido uno con roles legacy (`teacher`/`student`). | Desafíos teóricos, roadmap, cursos, backoffice, dashboard | No directamente; causa el desvío 1 | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:11-19`; `src/app/features/roadmap/data-access/session/roadmap-role.service.ts:21-23` |
| 4 | Placeholders y "próximamente" ruteados como pantallas reales. | 5: `/admin/llm/golden-set/cases`, `/courses/:cohortId/grades`, `/marketplace/course/:courseId/{auctions,goals,chests}` | Sí | `src/app/features/admin/admin.routes.ts:96-99`; `src/app/features/courses/courses.routes.ts:153-163`; `src/app/features/marketplace/marketplace.routes.ts:66-91` |
| 5 | Shell con navegación propia en lugar de `GenericSidebar`/`GenericTabs`/`GenericAccountMenu`. | Todas las pantallas protegidas (sidebar, bottom-nav, topbar); 3 de Economía (economy-nav) | Sí (diferencias de foco, estilo y comportamiento con el kit) | sección 2.11 |
| 6 | `<table>` nativa en listados. | 8 rutas: participantes, invitaciones, ranking (2), disparadores, auditoría, usuarios, whitelist | Sí | sección 6 (filas con `<table>`) |
| 7 | Tres formas de paginar: `GenericPagination`, botones propios y "cargar más". | 36 / 2 / 1 rutas | Sí | `src/app/features/accounting/ui/economy-inventory/economy-inventory.component.html:245`; `src/app/features/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-panel-page.component.ts:170` |
| 8 | Componentes de página sin ruta ni host (código muerto). | 11 componentes (sección 5) | No | sección 5 |
| 9 | Mismo componente montado en varias rutas, a veces fuera de su feature. | `OfferDetailPageComponent` en `courses` y `marketplace`; `ChallengeStudentAttemptsPageComponent` en 3 rutas; `ChallengeCreatePageComponent` en 3 (crear/editar/ver); `CourseMarketComingSoonPageComponent` en 3 | No (salvo URLs distintas para la misma pantalla) | `src/app/features/courses/courses.routes.ts:26-30`; `src/app/features/challenges/challenges.routes.ts:97-121` |

## 4. Redirecciones y rutas sin componente

### 4.1 Rutas que solo redirigen

| Ruta pedida | Para quién | Termina en | Archivo:línea |
| --- | --- | --- | --- |
| `/` | todos | `/login` (y de ahí a `/dashboard` si hay sesión) | `src/app/app.routes.ts:19-22` |
| `/**` (desconocida) | todos | `/login` | `src/app/app.routes.ts:196-197` |
| `/onboarding` | todos | `/onboarding/github` | `src/app/features/onboarding/onboarding.routes.ts:8-10` |
| `/courses/import` | todos | `/courses` | `src/app/features/courses/courses.routes.ts:24` |
| `/courses/:cohortId` | miembro | `/courses/:cohortId/general` | `src/app/features/courses/courses.routes.ts:42` |
| `/courses/:cohortId/sections` | miembro | `/courses/:cohortId/general` | `src/app/features/courses/courses.routes.ts:53` |
| `/courses/:cohortId/roster`, `/import`, `/pending-requests` | miembro | `/courses/:cohortId/participants` | `src/app/features/courses/courses.routes.ts:76`, `:81`, `:98` |
| `/challenges/attempts` | todos | `/attempts` | `src/app/features/challenges/challenges.routes.ts:16` |
| `/challenges/practical/authoring/:challengeId` | todos | `/challenges/practical/edit/:challengeId` | `src/app/features/challenges/practical-challenges/practical-challenges.routes.ts:44-47` |
| `/challenges/theoretical` | todos | `/challenges/theoretical/quizzes` | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:26` |
| `/challenges/theoretical/quizzes/new` | todos | `/challenges/theoretical/authoring/00000000-0000-0000-0000-000000000001` | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:87-89` |
| `/marketplace/auctions`, `/marketplace/offers/:offerId`, `/marketplace/inventory` | todos | `/marketplace` | `src/app/features/marketplace/marketplace.routes.ts:94`, `:97`, `:98` |
| `/roadmap` | todos | `/roadmap/teacher` o `/roadmap/student` según `RoadmapRoleService` | `src/app/features/roadmap/roadmap.routes.ts:25` |
| `/roadmap/student` | todos | `/courses` (el alumno que entra a `/roadmap` pasa por dos redirecciones hasta llegar a `/courses`) | `src/app/features/roadmap/roadmap.routes.ts:66` |
| `/roadmap/teacher/course/:id`, `/list` | todos | `/roadmap/teacher/course/:id/map` | `src/app/features/roadmap/roadmap.routes.ts:41-42` |
| `/roadmap/teacher/{build,section,map}/:id` | todos | `/roadmap/teacher/course/:id/map` | `src/app/features/roadmap/roadmap.routes.ts:62-64` |
| `/roadmap/**` | todos | home del rol del roadmap | `src/app/features/roadmap/roadmap.routes.ts:111` |
| `/admin/ia-governance` | professor, admin | `/admin/ia-governance/alerts` | `src/app/features/ia-governance/ia-governance.routes.ts:27` |
| `/admin/llm-providers` | admin, gestor | `/admin/llm/providers` | `src/app/features/admin/admin.routes.ts:286` |
| `/admin/calibration` | admin, gestor | `/admin/llm/golden-set/runs` | `src/app/features/admin/admin.routes.ts:287` |
| `/admin/admins` | admin, gestor | `/admin/users` | `src/app/features/admin/admin.routes.ts:289` |
| `/admin/users/:id/delete` | admin, gestor | `/admin/users` (el borrado es un modal) | `src/app/features/admin/admin.routes.ts:291` |
| `/admin/**` | admin, gestor | `/admin` | `src/app/features/admin/admin.routes.ts:293` |

### 4.2 Redirecciones por guard (la ruta tiene componente, pero no para ese rol o estado)

| Ruta | Quién es redirigido | Termina en | Archivo:línea |
| --- | --- | --- | --- |
| cualquier ruta protegida | sin sesión | `/login?returnUrl=...` | `src/app/core/auth/auth.guard.ts:9` |
| rutas de auth con `guestGuard` | con sesión | `/dashboard` | `src/app/core/auth/auth.guard.ts:16` |
| cualquier ruta bajo `gatesGuard` | cuenta no activa / contraseña por cambiar / términos pendientes / onboarding pendiente | `/account-pending`, `/change-password`, `/accept-terms`, `/onboarding` | `src/app/core/guards/gates.guard.ts:19-35` |
| `/onboarding/**` (salvo el callback) | onboarding ya completo | `/dashboard` | `src/app/features/onboarding/onboarding.guard.ts:19-21` |
| `/dashboard` | admin, gestor | `/admin` | `src/app/features/dashboard/dashboard.routes.ts:14-20`, `:23` |
| `/challenges` y toda ruta con `authorChallenges` | student, gestor, admin | `/dashboard` (en el caso de admin y gestor, después a `/admin`) | `src/app/features/challenges/challenges.routes.ts:20`; `src/app/core/guards/permission.guard.ts:33` |
| `/challenges/**/attempts` (`viewCourseAttempts`) | student, gestor | `/dashboard` | `src/app/features/challenges/challenges.routes.ts:98`, `:107`, `:116` |
| `/challenges/practical/attempts/:id/evidence` | quien no es professor | `/dashboard` | `src/app/features/challenges/practical-challenges/practical-challenges.routes.ts:29` |
| `/challenges/theoretical/**` (profesor) | quien no tiene rol `PROFESSOR` | `/dashboard` | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:15-19` |
| `/challenges/theoretical/attempts/**` | quien no tiene rol `STUDENT` | `/dashboard` | `src/app/features/challenges/theoretical-challenges/theoretical-challenges.routes.ts:105`, `:113` |
| `/attempts`, `/attempts/:id/review` | quien no es student | `/dashboard` | `src/app/features/challenges/attempts.routes.ts:18`, `:29` |
| `/marketplace/manage` | quien no es professor | `/dashboard` | `src/app/features/marketplace/marketplace.routes.ts:102` |
| `/admin/**` | student, professor | `/dashboard` | `src/app/app.routes.ts:179` |
| `/admin/**` con `editGlobalConfig`, `viewTeacherPanel`, `manageTerms`, `createUsers` | gestor | `/dashboard` y de ahí `/admin` | `src/app/features/admin/admin.routes.ts:42-253`, `:265` |
| `/admin/ia-governance/**` | student, gestor | `/dashboard` | `src/app/app.routes.ts:169` |
| `/courses/:cohortId/**` | quien no es miembro, o si falla la consulta | `/courses/access-denied` | `src/app/features/courses/data-access/cohort-membership.guard.ts:31`, `:44` |
| `/courses/:cohortId/<sección docente>` | miembro sin rol docente | `/courses/:cohortId/general` | `src/app/features/courses/data-access/cohort-professor.guard.ts:39`, `:48` |

### 4.3 Rutas sin componente

| Ruta | Qué hace | Archivo:línea |
| --- | --- | --- |
| `/chat` | `children: []` + `redirectChatGuard`: vuelve a `/dashboard`; el chat solo se abre desde la barra superior | `src/app/features/chat/chat.routes.ts:9-14` |
| `/chat/**` | igual que `/chat` | `src/app/features/chat/chat.routes.ts:15-19` |
| `/courses/:cohortId/chat` | igual que `/chat` | `src/app/features/courses/courses.routes.ts:32-36` |
| `/admin/llm/golden-set/cases` | tiene componente, pero es el placeholder genérico `AdminRoutePlaceholderComponent` (solo `GenericEmptyState`) | `src/app/features/admin/admin.routes.ts:96-99`; `src/app/features/admin/slices/08-resilience-error-api/ui/admin-route-placeholder.component.ts:17-23` |

## 5. Componentes de `pages/` sin ruta propia

Detectados buscando el selector de cada componente de `features/**/pages/**` que no aparece en la matriz.

**Sin ruta ni host (código muerto según grep del selector):**

- `src/app/features/challenges/practical-challenges/pages/attempt-workspace-page/attempt-workspace-page.component.ts` (marcado como deprecado en `src/app/features/challenges/practical-challenges/practical-challenges.routes.ts:19-20`)
- `src/app/features/chat/pages/admin-support-page/admin-support-page.component.ts`
- `src/app/features/chat/pages/channel-list-page/channel-list-page.component.ts`
- `src/app/features/chat/pages/chat-desk/chat-desk.component.ts`
- `src/app/features/chat/pages/teacher-direct-page/teacher-direct-page.component.ts`
- `src/app/features/courses/pages/cohort-roster-page/cohort-roster-page.component.ts` (su ruta ahora redirige a `participants`)
- `src/app/features/courses/pages/cohort-sections-page/cohort-sections-page.component.ts` (su ruta ahora redirige a `general`)
- `src/app/features/courses/pages/csv-import-page/csv-import-page.component.ts` (su ruta ahora redirige a `participants`)
- `src/app/features/courses/pages/pending-requests-page/pending-requests-page.component.ts` (su ruta ahora redirige a `participants`)
- `src/app/features/admin/slices/19-course-parameters/pages/course-parameters-editor/course-parameters-editor.component.ts` (el selector solo aparece en su propio archivo)

**Pantallas visibles que no son rutas** (paneles, tabs o secciones incrustadas):

- Panel de chat: `src/app/features/chat/pages/chat-panel-page/chat-panel-page.component.ts`, montado en `src/app/core/layout/topbar/topbar.component.html:26`. Incluye `course-channel-page`, `direct-conversation-page` y `professor-appeals-inbox`.
- Tabs de calibración (`rubric-versions-tab`, `golden-set-versions-tab`, `calibration-runs-tab`) dentro de `src/app/features/course-calibration/pages/course-calibration-page/course-calibration-page.component.html`.
- Paneles de LLM (`llm-providers-panel`, `llm-functions-panel`) usados en `/admin/llm/*` y en `/courses/:cohortId/settings/ai`.
- `auto-grading-page`, `rubric-authoring-tab` y `challenge-calibration-panel` dentro de `template-authoring-v2-page`. `attempt-launch-page` dentro de `practical-attempt-page`.
- `user-delete-dialog` (modal de `/admin/users`), `report-export-section` (en `/admin/reports/builder`), `profile-students-panel` y `access-history-panel` (en `/profile`), `dev-god-mode-panel`, `market-header` y `shop-course-item` (marketplace), `attendance-qr-projector` (asistencia QR), `general-section-card` (comisión general).

## 6. Evidencia por pantalla (primer hallazgo)

Archivo:línea del primer elemento detectado de cada tipo. `(hijo)` indica que está en un componente que la página usa. Criterios del grep:

- **Tabla**: `<generic-table`, `<table` o `role="table|grid"`.
- **Filtros**: `<generic-search-field`, contenedores con clase `filter(s)`, o `generic-select/segmented/combobox` asociados a un filtro.
- **Paginación**: `<generic-pagination`, o patrones `loadMore`/`nextPage`/`prevPage`.
- **Formulario**: `<form`, `[formGroup]`, `[formField]`, `[field]=` o `generic-input/textarea/otp-input/radio-group/option-cards/star-rating`.

Limitaciones: un `generic-select` suelto (sin la palabra filtro) no cuenta como filtro, y un formulario hecho solo con `generic-select`/`generic-checkbox` no cuenta como formulario (por ejemplo `/admin/users/:id/role` usa un radiogroup propio, `src/app/features/admin/pages/user-role-page/user-role-page.component.html:32`; en la matriz figura igual como "formulario").

- `/login`: formulario: `src/app/features/auth/pages/login-page/login-page.component.html:9`
- `/verify-code`: formulario: `src/app/features/auth/pages/verify-2fa-page/verify-2fa-page.component.html:21`
- `/staff-invitation`: formulario: `src/app/features/auth/pages/staff-invitation-page/staff-invitation.component.html:23`
- `/register`: formulario: `src/app/features/auth/pages/register-page/register-page.component.html:17`
- `/resend-activation`: formulario: `src/app/features/auth/pages/resend-activation-page/resend-activation-page.component.html:9`
- `/forgot-password`: formulario: `src/app/features/auth/pages/forgot-password-page/forgot-password-page.component.html:20`
- `/reset`: formulario: `src/app/features/auth/pages/reset-password-page/reset-password-page.component.html:20`
- `/invitation/register`: formulario: `src/app/features/auth/pages/invitation-register-page/invitation-register-page.component.html:2`
- `/invitation/verify`: formulario: `src/app/features/auth/pages/invitation-verify-page/invitation-verify-page.component.ts:39`
- `/invitation/redeem`: formulario: `src/app/features/auth/pages/invitation-redeem-page/invitation-redeem-page.component.ts:38`
- `/change-password`: formulario: `src/app/features/auth/ui/change-password-form/change-password-form.component.html:6` (hijo)
- `/profile`: tabla: `src/app/features/profile/ui/profile-courses-panel/profile-courses-panel.component.ts:50` (hijo); filtros: `src/app/features/profile/pages/profile-students-panel/profile-students-panel.component.ts:73` (hijo); paginación: `src/app/features/profile/pages/profile-students-panel/profile-students-panel.component.ts:150` (hijo); formulario: `src/app/features/profile/ui/profile-bio/profile-bio.component.ts:36` (hijo)
- `/profile/sessions`: tabla: `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.html:79`
- `/profile/whitelist-request`: formulario: `src/app/features/profile/pages/whitelist-request-page/whitelist-request-page.component.html:6`
- `/courses`: filtros: `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:186`; paginación: `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:275`; formulario: `src/app/features/courses/ui/course-base-form-modal/course-base-form-modal.component.ts:48` (hijo)
- `/courses/:courseId/trades/:tradeItemId`: formulario: `src/app/features/marketplace/pages/dev-god-mode-panel/dev-god-mode-panel.component.ts:84` (hijo)
- `/courses/:cohortId (layout)`: tabla: `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:76` (hijo); formulario: `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:69` (hijo)
- `/courses/:cohortId/general`: filtros: `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:174` (hijo); formulario: `src/app/features/courses/ui/section-form-modal/section-form-modal.component.ts:70` (hijo)
- `/courses/:cohortId/general/sections/:sectionId/settings`: formulario: `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:114` (hijo)
- `/courses/:cohortId/sections/:sectionId`: filtros: `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:174` (hijo); formulario: `src/app/features/courses/ui/section-form-modal/section-form-modal.component.ts:70` (hijo)
- `/courses/:cohortId/participants`: tabla: `src/app/features/courses/ui/cohort-participants-table/cohort-participants-table.component.html:6` (hijo); filtros: `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:78`; paginación: `src/app/features/courses/ui/cohort-participants-table/cohort-participants-table.component.html:268` (hijo); formulario: `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:236`
- `/courses/:cohortId/invitations`: tabla: `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:139`; paginación: `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:204`; formulario: `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:83`
- `/courses/:cohortId/attendance`: formulario: `src/app/features/courses/pages/attendance/attendance-start-page/attendance-start-page.component.ts:125`
- `/courses/:cohortId/attendance/manual`: tabla: `src/app/features/courses/ui/attendance/attendance-manual-table/attendance-manual-table.component.ts:82` (hijo)
- `/courses/:cohortId/attendance/qr/:classId`: tabla: `src/app/features/courses/ui/attendance/attendance-manual-table/attendance-manual-table.component.ts:82` (hijo); filtros: `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:151`
- `/courses/:cohortId/attendance/history`: tabla: `src/app/features/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:156`; filtros: `src/app/features/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:197`; formulario: `src/app/features/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:198`
- `/courses/:cohortId/attendance/settings`: tabla: `src/app/features/courses/ui/attendance/attendance-statuses-editor/attendance-statuses-editor.component.ts:70` (hijo); formulario: `src/app/features/courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts:138`
- `/courses/:cohortId/groups`: filtros: `src/app/features/courses/ui/cohort-group-members-manager/cohort-group-members-manager.component.ts:64` (hijo); paginación: `src/app/features/courses/ui/cohort-group-members-manager/cohort-group-members-manager.component.ts:154` (hijo); formulario: `src/app/features/courses/ui/cohort-group-create-modal/cohort-group-create-modal.component.ts:23` (hijo)
- `/courses/:cohortId/settings/calibration`: tabla: `src/app/features/course-calibration/pages/course-calibration-page/rubric-versions-tab/rubric-versions-tab.component.html:50` (hijo); formulario: `src/app/features/course-calibration/pages/course-calibration-page/rubric-versions-tab/rubric-versions-tab.component.html:108` (hijo)
- `/courses/:cohortId/settings/calibration/history`: tabla: `src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:71`; paginación: `src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:90`
- `/courses/:cohortId/settings/calibration/assignments`: tabla: `src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:53`
- `/courses/:cohortId/settings/calibration/skills`: filtros: `src/app/features/course-calibration/pages/skill-catalog-page/skill-catalog-page.component.html:8`
- `/courses/:cohortId/settings/calibration/presets`: filtros: `src/app/features/course-calibration/pages/presets-page/presets-page.component.html:8`; paginación: `src/app/features/course-calibration/pages/presets-page/presets-page.component.html:116`
- `/courses/:cohortId/settings/calibration/rubric-packs`: formulario: `src/app/features/course-calibration/pages/rubric-packs-page/rubric-packs-page.component.html:12`
- `/courses/:cohortId/settings/calibration/rubric-packs/:versionId`: formulario: `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:46`
- `/courses/:cohortId/settings/calibration/shadow-runs`: formulario: `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.html:43`
- `/courses/:cohortId/settings/calibration/runs/:runId`: tabla: `src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:111`; formulario: `src/app/features/course-calibration/ui/score-review-modal/score-review-modal.component.html:57` (hijo)
- `/courses/:cohortId/settings/calibration/rubrics/:versionId`: formulario: `src/app/features/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.html:43`
- `/courses/:cohortId/settings/calibration/golden-sets/:versionId`: tabla: `src/app/features/course-calibration/ui/golden-set-import-modal/golden-set-import-modal.component.html:72` (hijo); formulario: `src/app/features/course-calibration/ui/golden-set-import-modal/golden-set-import-modal.component.html:38` (hijo)
- `/courses/:cohortId/settings/calibration/golden-sets/:versionId/cases/:caseId`: formulario: `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html:69`
- `/courses/:cohortId/settings/ai`: paginación: `src/app/features/admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component.html:89` (hijo); formulario: `src/app/features/admin/slices/09-llm-providers/ui/llm-provider-drawer/llm-provider-drawer.component.html:9` (hijo)
- `/courses/:cohortId/settings`: tabla: `src/app/features/courses/ui/cohort-parameters-editor/cohort-parameters-editor.component.ts:95` (hijo); formulario: `src/app/features/courses/ui/cohort-settings-form/cohort-settings-form.component.ts:62` (hijo)
- `/challenges`: tabla: `src/app/features/challenges/ui/teacher-catalog-table/teacher-catalog-table.component.html:86` (hijo); filtros: `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:33`; paginación: `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:291`; formulario: `src/app/features/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:59` (hijo)
- `/challenges/new`: formulario: `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:41`
- `/challenges/library`: tabla: `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:101`; filtros: `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:15`; paginación: `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:161`
- `/challenges/marketplace`: tabla: `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:157`; filtros: `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:19`; paginación: `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:255`
- `/challenges/:challengeId/edit`: formulario: `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:41`
- `/challenges/:challengeId/view`: formulario: `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:41`
- `/challenges/:challengeId/tracking`: tabla: `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:100`; formulario: `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:198`
- `/challenges/:challengeId/attempts`: tabla: `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:148`; filtros: `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:63`; paginación: `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:229`
- `/challenges/:challengeId/courses/:courseId/attempts`: tabla: `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:148`; filtros: `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:63`; paginación: `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:229`
- `/challenges/courses/:courseId/challenges/:challengeId/attempts`: tabla: `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:148`; filtros: `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:63`; paginación: `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:229`
- `/challenges/:challengeId`: formulario: `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:43`
- `/challenges/practical/attempts/:attemptId`: formulario: `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:197`
- `/challenges/practical/attempts/:intentoId/evidence`: paginación: `src/app/features/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-panel-page.component.ts:170`; formulario: `src/app/features/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-telemetry.component.html:38` (hijo)
- `/challenges/practical/edit/:challengeId`: formulario: `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:293`
- `/challenges/practical/setup/:challengeId`: formulario: `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:414`
- `/challenges/theoretical/bank`: tabla: `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:221`; filtros: `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:152`; formulario: `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:154`
- `/challenges/theoretical/generator`: formulario: `src/app/features/challenges/theoretical-challenges/ui/generation-request-form/generation-request-form.component.ts:78` (hijo)
- `/challenges/theoretical/generator/:cohortId/requests/:requestId`: formulario: `src/app/features/challenges/theoretical-challenges/ui/draft-question-card/draft-question-card.component.ts:121` (hijo)
- `/challenges/theoretical/questions/new`: formulario: `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:57`
- `/challenges/theoretical/questions/:itemId/edit`: formulario: `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:57`
- `/challenges/theoretical/quizzes`: tabla: `src/app/features/challenges/theoretical-challenges/pages/my-quizzes-page/my-quizzes-page.component.ts:70`; paginación: `src/app/features/challenges/theoretical-challenges/pages/my-quizzes-page/my-quizzes-page.component.ts:105`
- `/challenges/theoretical/authoring/:challengeId`: filtros: `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:2` (hijo); paginación: `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:133` (hijo); formulario: `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:236`
- `/challenges/theoretical/attempts/:attemptId`: formulario: `src/app/features/challenges/theoretical-challenges/ui/theory-question-answer/theory-question-answer.component.ts:138` (hijo)
- `/challenges/theoretical/corrections`: formulario: `src/app/features/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:275`
- `/challenges/theoretical/quizzes/:contentId/preview`: formulario: `src/app/features/challenges/theoretical-challenges/ui/theory-question-view/theory-question-view.component.ts:87` (hijo)
- `/attempts`: tabla: `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:92`; filtros: `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:12`; paginación: `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:189`
- `/accounting`: filtros: `src/app/features/accounting/ui/economy-inventory/economy-inventory.component.html:200` (hijo); paginación: `src/app/features/accounting/ui/economy-inventory/economy-inventory.component.html:269` (hijo); formulario: `src/app/features/accounting/ui/wallet-movements/wallet-movements.component.html:37` (hijo)
- `/accounting/inventory`: filtros: `src/app/features/accounting/ui/economy-inventory/economy-inventory.component.html:200` (hijo); paginación: `src/app/features/accounting/ui/economy-inventory/economy-inventory.component.html:269` (hijo); formulario: `src/app/features/accounting/ui/wallet-movements/wallet-movements.component.html:37` (hijo)
- `/marketplace (modo gestión)`: paginación: `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts:204`
- `/marketplace (modo entrar)`: paginación: `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts:204`
- `/marketplace/course/:courseId`: filtros: `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:283` (hijo); paginación: `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:435` (hijo); formulario: `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:284` (hijo)
- `/marketplace/course/:courseId/catalog`: filtros: `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:283`; paginación: `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:435`; formulario: `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:284`
- `/marketplace/course/:courseId/offers/:offerId`: formulario: `src/app/features/marketplace/pages/dev-god-mode-panel/dev-god-mode-panel.component.ts:84` (hijo)
- `/marketplace/course/:courseId/orders`: filtros: `src/app/features/marketplace/pages/student-orders-page/student-orders-page.component.ts:156`; paginación: `src/app/features/marketplace/pages/student-orders-page/student-orders-page.component.ts:263`; formulario: `src/app/features/marketplace/pages/student-orders-page/student-orders-page.component.ts:129`
- `/marketplace/manage`: paginación: `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts:204`
- `/marketplace/manage/:courseId`: filtros: `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:208`; paginación: `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:248`
- `/marketplace/manage/:courseId/publish`: formulario: `src/app/features/marketplace/ui/offer-form/offer-form.component.ts:207` (hijo)
- `/marketplace/manage/:courseId/edit/:offerId`: formulario: `src/app/features/marketplace/ui/offer-form/offer-form.component.ts:207` (hijo)
- `/marketplace/manage/:courseId/sales`: tabla: `src/app/features/marketplace/ui/sales-offers-table/sales-offers-table.component.ts:34` (hijo); filtros: `src/app/features/marketplace/ui/sales-offers-table/sales-offers-table.component.ts:26` (hijo); paginación: `src/app/features/marketplace/ui/sales-offers-table/sales-offers-table.component.ts:43` (hijo); formulario: `src/app/features/marketplace/pages/sales-summary-page/sales-summary-page.component.ts:74`
- `/marketplace/manage/:courseId/goals`: tabla: `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:200`; paginación: `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:269`
- `/marketplace/manage/:courseId/goals/publish`: formulario: `src/app/features/marketplace/ui/goal-form/goal-form.component.ts:83` (hijo)
- `/marketplace/manage/:courseId/goals/:goalId`: tabla: `src/app/features/marketplace/ui/goal-contributors-table/goal-contributors-table.component.ts:46` (hijo)
- `/marketplace/manage/:courseId/goals/:goalId/edit`: formulario: `src/app/features/marketplace/ui/goal-form/goal-form.component.ts:83` (hijo)
- `/roadmap/teacher/course/:id (layout)`: formulario: `src/app/features/roadmap/ui/mentor-editor/mentor-editor.component.html:13` (hijo)
- `/roadmap/teacher/course/:id/map`: filtros: `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:174` (hijo); formulario: `src/app/features/roadmap/ui/rules-wizard/rules-wizard.component.ts:220` (hijo)
- `/roadmap/teacher/progress/:id`: tabla: `src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts:145`
- `/roadmap/badges/:id`: formulario: `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:27`
- `/ranking`: tabla: `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:76`; paginación: `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:289`
- `/ranking/:courseId`: tabla: `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:76`; paginación: `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:289`
- `/notifications`: filtros: `src/app/features/notifications/pages/notifications-page/notifications-page.component.html:19`; paginación: `src/app/features/notifications/pages/notifications-page/notifications-page.component.html:95`; formulario: `src/app/features/notifications/ui/notification-filters/notification-filters.component.html:51` (hijo)
- `/surveys/:surveyId`: formulario: `src/app/features/surveys/pages/survey-respond-page/survey-respond-page.component.ts:12`
- `/admin/ia-governance/alerts`: filtros: `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:51`
- `/admin/notification-triggers`: tabla: `src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:113`; formulario: `src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:91` (hijo)
- `/admin/parameters`: tabla: `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html:42`; filtros: `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html:5`; formulario: `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-edit-modal/parameter-edit-modal.component.ts:88` (hijo)
- `/admin/settings`: formulario: `src/app/features/admin/slices/18-system-settings/ui/system-settings-form/system-settings-form.component.html:1` (hijo)
- `/admin/audit`: tabla: `src/app/features/admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component.html:20`; filtros: `src/app/features/admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component.html:7`; paginación: `src/app/features/admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component.html:73`
- `/admin/llm/providers`: paginación: `src/app/features/admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component.html:89` (hijo); formulario: `src/app/features/admin/slices/09-llm-providers/ui/llm-provider-drawer/llm-provider-drawer.component.html:9` (hijo)
- `/admin/llm/models`: formulario: `src/app/features/admin/slices/10-llm-models/ui/llm-course-setup-drawer/llm-course-setup-drawer.component.html:9` (hijo)
- `/admin/llm/golden-set/runs`: tabla: `src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:58`
- `/admin/llm/golden-set/governance`: tabla: `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:63`; filtros: `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:23`; paginación: `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:71`; formulario: `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:24`
- `/admin/ai-consumption`: filtros: `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-summary/ai-consumption-summary.component.ts:57`
- `/admin/ai-consumption/providers`: tabla: `src/app/features/admin/slices/17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component.ts:113`; filtros: `src/app/features/admin/slices/17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component.ts:90`; formulario: `src/app/features/admin/slices/17-ai-consumption/ui/provider-funds-drawer/provider-funds-drawer.component.ts:86` (hijo)
- `/admin/ai-consumption/domains/:domain`: tabla: `src/app/features/admin/slices/17-ai-consumption/ui/domain-models-table/domain-models-table.component.ts:49` (hijo)
- `/admin/ai-consumption/domains`: tabla: `src/app/features/admin/slices/17-ai-consumption/ui/domain-cost-share-chart/domain-cost-share-chart.component.ts:57` (hijo); filtros: `src/app/features/admin/slices/17-ai-consumption/pages/domains-ranking-page/domains-ranking-page.component.ts:63`
- `/admin/ai-consumption/timeseries`: filtros: `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.html:14`; paginación: `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.html:93`; formulario: `src/app/features/admin/slices/17-ai-consumption/ui/timeseries-filters/timeseries-filters.component.ts:49` (hijo)
- `/admin/ai-consumption/users`: tabla: `src/app/features/admin/slices/17-ai-consumption/ui/users-table/users-table.component.ts:36` (hijo); filtros: `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.ts:82`; paginación: `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.ts:121`; formulario: `src/app/features/admin/slices/17-ai-consumption/ui/set-course-budget-drawer/set-course-budget-drawer.component.ts:60` (hijo)
- `/admin/ingestion`: tabla: `src/app/features/admin/slices/06-ingestion-monitor/ui/ingestion-events-table/ingestion-events-table.component.ts:58` (hijo)
- `/admin/reports/teacher`: tabla: `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:149`; filtros: `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:100`; formulario: `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:101`
- `/admin/reports/teacher/:courseId`: tabla: `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:149`; filtros: `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:100`; formulario: `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:101`
- `/admin/reports/kpis`: filtros: `src/app/features/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.html:14`; formulario: `src/app/features/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.html:26`
- `/admin/reports/builder`: tabla: `src/app/features/admin/slices/15-report-builder/ui/report-results/report-results.component.html:18` (hijo); formulario: `src/app/features/admin/slices/15-report-builder/ui/report-config-form/report-config-form.component.html:1` (hijo)
- `/admin/alerts`: tabla: `src/app/features/admin/slices/14-alerts/ui/alert-threshold-table/alert-threshold-table.component.html:7` (hijo); filtros: `src/app/features/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html:7` (hijo); formulario: `src/app/features/admin/slices/14-alerts/ui/alert-threshold-modal/alert-threshold-modal.component.html:2` (hijo)
- `/admin/legal/terms`: formulario: `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:135`
- `/admin/users`: tabla: `src/app/features/admin/pages/users-list-page/users-list-page.component.html:63`; filtros: `src/app/features/admin/pages/users-list-page/users-list-page.component.html:7`; paginación: `src/app/features/admin/pages/users-list-page/users-list-page.component.html:221`; formulario: `src/app/features/admin/pages/user-create-page/user-create-page.component.html:2` (hijo)
- `/admin/users/new`: formulario: `src/app/features/admin/pages/user-create-page/user-create-page.component.html:2`
- `/admin/whitelist`: tabla: `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:56`; filtros: `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:7`; paginación: `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:182`; formulario: `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:381`
- `/dashboard`: filtros: `src/app/features/dashboard/ui/home-timeline/home-timeline.component.ts:72` (hijo)
