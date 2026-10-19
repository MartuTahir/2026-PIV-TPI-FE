# 01. Layout de página, márgenes y espaciado

Auditoría de cómo cada pantalla arma su contenedor, sus márgenes, su ancho, la separación entre secciones, el encabezado y la agrupación en tarjetas. Usa el mapa de pantallas [`00-screen-map.md`](./00-screen-map.md) para agrupar por funcionalidad.

- Base analizada: worktree `wt-ui-audit`, `develop` en el commit `aa5f9614f`. `@2026-p4-fe/ui` declarado `^0.10.0` (`package.json:38`); API verificada en `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` y tokens en `node_modules/@2026-p4-fe/ui/theme.css` de una instalación 0.10.0.
- Análisis estático (lectura y grep, más un script de conteo sobre los `.css` y los `styles` inline). No se ejecutó la app ni los tests.
- Alcance: los 144 componentes de página de las 161 rutas del mapa (`src/app/features/**`) y el shell `src/app/core/layout/**`. Rutas relativas a la raíz del repo; en la matriz se omite el prefijo `src/app/features/`.
- Lectura de la matriz: "Contenedor" es el primer bloque de la plantilla que tiene regla CSS propia y hace de envoltorio de página; "Padding", "max-width" y "Gap" salen de ese bloque o de `:host`; "Valores literales" cuenta declaraciones de `padding`/`margin`/`gap` con `px`/`rem` frente a las que usan `var(--space-*)` en todo el CSS del componente. Si el título vive en un componente hijo (`app-*`), la columna lo indica como "sin título en la plantilla".

## 1. Resumen

**Punto de partida: el shell ya pone el margen.** `MainLayoutComponent` envuelve todas las rutas protegidas en `<main class="content">` con `max-width: 1600px` y `padding: 22px 32px 32px`, que pasa a `18px 16px 84px` por debajo de `820px` (`src/app/core/layout/main-layout/main-layout.component.ts:108-110`, `:187-193`, `:218-227`). Encima de eso cada pantalla resuelve su layout por su cuenta.

**Formas distintas de resolver lo mismo** (125 páginas dentro del shell, 19 fuera):

| Aspecto | Formas distintas | La más común | Evidencia |
| --- | --- | --- | --- |
| Contenedor de página | 6: sin padding propio (76), padding en `:host` (35), padding en el contenedor raíz (14), clase global de feature `.rm-page` (2), layout intermedio con padding propio (cohort, asistencia, roadmap, backoffice), salidas del shell (`data-shell-mode="fullbleed"`, `data-market-viewport`, márgenes negativos) | sin padding propio, deja el del shell (76 de 125, 61%) | sección 2; `src/app/features/roadmap/ui/roadmap-theme/roadmap-theme.component.css:52`; `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:167-170` |
| Padding propio de página | 15 valores (`1.5rem` x18, `var(--space-5)` x12, `var(--space-2) var(--space-5)` x3, `2rem`, `24px`, `0 1.5rem`...) | ninguno (76) | sección 2, columna Padding |
| Ancho máximo | 15 valores (`64rem` x11, `75rem` x7, `32rem` x4, `80rem` x3, `56rem` x3, `60rem`, `50rem`, `600px`, `76rem`, `1400px`, `72rem`, `48rem`, `85rem`, `55rem`, `100%`) | sin ancho propio (85 de 125); entre los que lo fijan, `64rem` | sección 2, columna max-width; regla UI-071 pide `75rem` (`docs/skills/ui-review/rules.md:62`) |
| Gap entre secciones | 12 valores | `var(--space-4)` o `1rem` (47 páginas: 27 con token, 19 literal, 1 con fallback) | sección 2, columna Gap |
| Título de página | 5: `<h2>` nativo (35), `<h1>` nativo (28), `GenericTitle` nivel 1 (25), `GenericTitle` nivel 2 (21) o 3 (1), sin título en la plantilla (15); 7 de los `GenericTitle` están ocultos con `visually-hidden` | `GenericTitle` en 47 páginas frente a 63 con `<h1>`/`<h2>` nativo | sección 2, columna Encabezado |
| Clase del encabezado | 23 nombres distintos para el `<header>` de la página en 87 páginas (`header` x28, `page-header` x21, `page-head` x13, `head`, `attempt-header`, `editor-head`...) | `<header>` con `display: flex` (38 reglas, frente a 14 en grid), `justify-content: space-between` (32) y `flex-wrap: wrap` (23) | grep de las reglas `.page-header`, `.page-head`, `.header`, `.head` de las páginas |
| Volver atrás | 4: `GenericBackLink` con `href` sin más (16 páginas), `GenericBackLink` con `(click)` que intercepta la navegación (4 páginas y 1 componente `ui/`), botón `genericButton`/`generic-button` "Volver" (12), `<a class="back">` propio (12) | `GenericBackLink`, pero los 21 usos pasan `href`, que hace navegación completa (`2026-p4-fe-ui.d.ts:3233`), y 16 no la interceptan | sección 3, D6 y D7 |
| Agrupar secciones | `GenericCard` (97 usos en 69 archivos), "tarjeta" hecha en CSS (160 reglas con borde + radio + fondo + padding), `GenericSectionCard` (0 usos) | `GenericCard` | grep de `<generic-card`, `<generic-section-card` |
| Espaciado | 2070 declaraciones con literales frente a 1534 con `var(--space-*)` (57% literal) | literal | script de conteo; `node_modules/@2026-p4-fe/ui/theme.css:433-439` |
| Mobile | 82 breakpoints de ancho distintos en 175 `@media`; 108 de 144 páginas sin ninguno | `40rem` / `640px` (46 usos entre sus variantes) | sección 3, D12 |

**Estándar propuesto: el patrón "sin padding propio + contenedor centrado + encabezado del kit"**, que ya es el más común y el que siguen, sin desvíos, `challenge-library-page`, `challenge-marketplace-page`, `submission-tracking-page` y `my-attempts-page`:

1. La página no agrega padding: lo pone el shell (y ningún layout intermedio lo repite).
2. Un solo contenedor `<section class="page">` en grid, `gap: var(--space-4)`, centrado con `margin-inline: auto` y uno de tres anchos: `75rem` (listados y tableros, como pide UI-071), `64rem` (detalle y editores, el valor fijo más usado hoy) o `32rem` (formularios cortos).
3. Encabezado `<header class="page-header">` en flex con `justify-content: space-between` y `flex-wrap: wrap`: `GenericBackLink [link]` o `GenericBreadcrumb` arriba, `GenericTitle` (nivel 1, o 2 si un layout padre ya tiene el `h1`), `GenericSubtitle` opcional y acciones a la derecha.
4. Secciones con `GenericSectionCard` (con título) o `GenericCard`; nunca una tarjeta hecha en CSS.
5. Solo tokens `--space-*`; un único breakpoint de página en `40rem`; el encabezado se acomoda con `flex-wrap` sin media query.

Motivo: es la variante mayoritaria (61% no agrega padding y 47 páginas usan `--space-4` de gap), no duplica lo que ya hace el shell, usa solo componentes del kit y cumple las reglas que el repo ya tiene (UI-071 de ancho centrado y UI-003 de espaciado con tokens, `docs/skills/ui-review/rules.md:28` y `:62`). Conviene encapsularlo en un componente de layout compartido en `core/layout/page/` (sección 4) mientras el kit no tenga un `GenericPageHeader`/`GenericPage` (sección 5).

**Los tres desvíos principales** (detalle en la sección 3):

1. **Padding duplicado o triplicado** (D1/D2): 50 páginas suman su propio padding al del shell, y las 27 rutas hijas de `/courses/:cohortId` heredan además `padding: 1.5rem 2rem` del layout de la comisión, sin media query. En un teléfono de 360px, `/courses/:cohortId/participants` queda con 16 + 32 + 24 = 72px por lado.
2. **Ancho sin criterio** (D3): 15 anchos máximos distintos en 22 páginas y 56 listados, formularios o detalles sin ancho, que se estiran hasta 1600px.
3. **Encabezado armado a mano** (D5/D6/D7/D11): 65 páginas con `<h1>`/`<h2>` nativo, 24 con un "Volver" propio, 16 con un `GenericBackLink` que recarga la app entera y 23 con jerarquía de títulos incoherente (dos `h1` bajo la comisión, páginas del backoffice que arrancan en nivel 2 sin `h1`, títulos ocultos).

## 2. Matriz por pantalla

Códigos de desvío (detallados en la sección 3): **D1** padding propio sobre el del shell; **D2** triple padding bajo el layout de la comisión; **D3** ancho no estándar o ausente en listado/formulario/detalle; **D4** gap de página con literal; **D5** título con `<h1>`/`<h2>` nativo; **D6** "Volver" propio; **D7** `GenericBackLink` con `[href]` (recarga completa); **D8** `<main>` anidado dentro del `<main>` del shell; **D9** más literales que tokens de espaciado; **D10** tarjeta hecha en CSS; **D11** jerarquía o visibilidad del título incoherente con el layout.

### 2.1 Acceso público y autenticación (fuera del shell)

Estas pantallas no pasan por `MainLayoutComponent`. Conviven cuatro layouts: `AuthStage` (3 pantallas, `padding: 72px 16px 56px` y tarjeta de `440px`, `src/app/features/auth/ui/auth-stage/auth-stage.css:13`, `:63`), `AuthShell` (9 pantallas, mismos valores, `src/app/features/auth/ui/auth-shell/auth-shell.css:8`, `:20`), `main.auth-page` + `GenericCard` (3 pantallas, `width: min(100% - 2rem, 30rem)`, `src/app/features/auth/pages/forgot-password-page/forgot-password-page.component.css:5-8`) y tarjetas propias (`account-pending`, `accept-terms`, `attendance/scan`).

| Pantalla | Contenedor | Padding | max-width | Gap de secciones | Encabezado (componentes) | Uso de cards | Valores literales (lit / token) | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/login` login-page | AuthStage (`main.stage`, 440px) | - (layout de auth) | - | var(--space-3) | título en el layout de auth (hijo) | - | 0 / 3 | - | `auth/pages/login-page/login-page.component.css:21` |
| `/verify-code` verify-2fa-page | AuthStage (`main.stage`, 440px) | - (layout de auth) | - | var(--space-2) | `<h1>` propio | - | 0 / 5 | D5 | `auth/pages/verify-2fa-page/verify-2fa-page.component.css:35` |
| `/staff-invitation` staff-invitation | AuthStage (`main.stage`, 440px) | - (layout de auth) | - | var(--space-3) | título en el layout de auth (hijo) | - | 0 / 2 | - | `auth/pages/staff-invitation-page/staff-invitation.component.css:7` |
| `/register` register-page | AuthShell (`main.stage`, 440px) | - (layout de auth) | - | var(--space-4) | título en el layout de auth (hijo) | - | 0 / 7 | - | `auth/pages/register-page/register-page.component.css:6` |
| `/register/confirmation` register-confirmation-page | AuthShell (`main.stage`, 440px) | - (layout de auth) | - | - | título en el layout de auth (hijo) | - | 0 / 4 | - | `auth/pages/register-confirmation-page/register-confirmation-page.component.css:1` |
| `/resend-activation` resend-activation-page | AuthShell (`main.stage`, 440px) | - (layout de auth) | - | var(--space-4) | título en el layout de auth (hijo) | - | 0 / 4 | - | `auth/pages/resend-activation-page/resend-activation-page.component.css:15` |
| `/forgot-password` forgot-password-page | `main.auth-page` | - | - | - | GenericTitle nivel 1 + GenericSubtitle + `<header>` | GenericCard x1 | 0 / 5 | - | `auth/pages/forgot-password-page/forgot-password-page.component.css:5` |
| `/activate` activate-page | AuthShell (`main.stage`, 440px) | - (layout de auth) | - | - | título en el layout de auth (hijo) | - | 0 / 2 | - | `auth/pages/activate-page/activate-page.component.css:1` |
| `/reset` reset-password-page | `main.auth-page` | - | - | - | GenericTitle nivel 1 + `<header>` | GenericCard x1 | 0 / 5 | - | `auth/pages/reset-password-page/reset-password-page.component.css:5` |
| `/invitation` invitation-page | AuthShell (`main.stage`, 440px) | - (layout de auth) | - | var(--space-3) | título en el layout de auth (hijo) | - | 0 / 6 | - | `auth/pages/invitation-page/invitation-page.component.css:26` |
| `/invitation/register` invitation-register-page | AuthShell (`main.stage`, 440px) | - (layout de auth) | - | var(--space-4) | título en el layout de auth (hijo) | - | 0 / 10 | - | `auth/pages/invitation-register-page/invitation-register-page.component.css:1` |
| `/invitation/verify` invitation-verify-page | AuthShell (`main.stage`, 440px) | - (layout de auth) | - | var(--space-3) | título en el layout de auth (hijo) | - | 0 / 6 | - | `auth/pages/invitation-verify-page/invitation-verify-page.component.css:20` |
| `/invitation/redeem` invitation-redeem-page | AuthShell (`main.stage`, 440px) | - (layout de auth) | - | var(--space-1) | título en el layout de auth (hijo) | - | 0 / 4 | - | `auth/pages/invitation-redeem-page/invitation-redeem-page.component.css:1` |
| `/secondary-email` secondary-email-page | AuthShell (`main.stage`, 440px) | - (layout de auth) | - | var(--space-4) | título en el layout de auth (hijo) | - | 0 / 1 | - | `auth/pages/secondary-email-page/secondary-email-page.component.css:5` |
| `/account-pending` account-pending-page | `div.account-pending` | var(--space-6) (.account-pending) | - | - | GenericTitle nivel 1 | tarjeta CSS propia | 1 / 9 | D10 | `auth/pages/account-pending-page/account-pending-page.component.css:1` |
| `/change-password` change-password-page | `main.auth-page` | - | - | - | GenericTitle nivel 1 + GenericSubtitle + `<header>` | GenericCard x1 | 0 / 3 | - | `auth/pages/change-password-page/change-password-page.component.css:5` |
| `/accept-terms` accept-terms-page | `div.accept-terms` | var(--space-6) (.accept-terms) | - | - | GenericTitle nivel 1 | tarjeta CSS propia | 0 / 7 | D10 | `auth/pages/accept-terms-page/accept-terms-page.component.css:1` |
| `/attendance/scan` attendance-scan-page | `main.scan` | 1rem (.scan) | 28rem | - | `<h1>` propio | GenericCard x1 | 2 / 0 | D5, D9 | `courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts:108` |

### 2.2 Onboarding

| Pantalla | Contenedor | Padding | max-width | Gap de secciones | Encabezado (componentes) | Uso de cards | Valores literales (lit / token) | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/onboarding/github` github-link-page | `div.onboarding-step` | clamp(1.25rem, 4vw, 2rem) (.onboarding-step) | width: min(100% - 2rem, 38rem) | 0.75rem | GenericTitle nivel 1 | tarjeta CSS propia | 14 / 0 | D4, D9, D10 | `onboarding/pages/github-link-page/github-link-page.component.css:19` |
| `/onboarding/github/callback (+1)` git-link-callback-page | `div.mismatch` | 2rem 1rem (:host) | - | 1rem | sin título en la plantilla | - | 2 / 0 | D1, D4, D9 | `onboarding/pages/git-link-callback-page/git-link-callback-page.component.css:12` |
| `/onboarding/avatar` avatar-selection-page | `div.onboarding-step` | 2rem (.onboarding-step) | 500px | 1rem | `<h2>` propio | tarjeta CSS propia | 6 / 0 | D1, D3, D5, D9, D10 | `onboarding/pages/avatar-selection-page/avatar-selection-page.component.ts:43` |
| `/onboarding/tour` guided-tour-page | `div.tour-container` | 2rem (.tour-container) | 600px | - | `<h2>` propio | tarjeta CSS propia | 5 / 0 | D1, D3, D5, D9, D10 | `onboarding/pages/guided-tour-page/guided-tour-page.component.ts:31` |

### 2.3 Inicio

| Pantalla | Contenedor | Padding | max-width | Gap de secciones | Encabezado (componentes) | Uso de cards | Valores literales (lit / token) | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/dashboard` dashboard-page | `div.home` | - (shell) | - | 1.5rem | GenericTitle nivel 1 + `<header>` | - | 5 / 0 | D4, D9 | `dashboard/pages/dashboard-page/dashboard-page.component.ts:98` |

### 2.4 Cursos y comisiones

Todo lo que cuelga de `/courses/:cohortId` se dibuja dentro de `CohortLayoutPageComponent`, que ya tiene el `h1` de la comisión (`src/app/features/courses/ui/cohort-professor-header/cohort-professor-header.component.html:31`) y envuelve el `router-outlet` en un `<main class="cohort-main-body">` con `padding: 1.5rem 2rem` (`src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:108`, `:167-170`). Ese padding se suma al del shell en las 27 rutas hijas aunque la fila diga "- (shell)".

| Pantalla | Contenedor | Padding | max-width | Gap de secciones | Encabezado (componentes) | Uso de cards | Valores literales (lit / token) | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/courses` course-list-page | `section.course-page` | - (shell) | - | 1.75rem | `<h1>` propio + `<header>` | tarjeta CSS propia | 15 / 0 | D3, D4, D5, D8, D9, D10 | `courses/pages/course-list-page/course-list-page.component.ts:320` |
| `/courses/access-denied` access-denied-page | `section.access-denied` | 2rem (.access-denied) | 32rem | 1rem | `<h1>` propio | - | 4 / 0 | D1, D3, D4, D5, D9 | `courses/pages/access-denied-page/access-denied-page.component.ts:48` |
| `/courses/:cohortId (layout)` cohort-layout-page | `section.cohort-layout-wrapper` | 1.5rem 2rem en `.cohort-main-body` | - | - | `<h1>` en `app-cohort-professor-header` (hijo) | - | 4 / 0 | D1, D8, D9 | `courses/pages/cohort-layout-page/cohort-layout-page.component.ts:167` |
| `/courses/:cohortId/general` cohort-general-page | `section.general-page-container` | - (shell + comisión) | 80rem | 1rem | `<h2>` propio + `<header>` | tarjeta CSS propia | 15 / 0 | D3, D4, D5, D9, D10 | `courses/pages/cohort-general-page/cohort-general-page.component.ts:330` |
| `/courses/:cohortId/general/sections/:sectionId/settings` section-settings-page | `section.settings-page` | - (shell + comisión) | - | 1.25rem | `<h1>` propio + GenericBreadcrumb + botón "Volver" propio + `<header>` | tarjeta CSS propia | 11 / 0 | D3, D4, D5, D6, D8, D9, D10, D11 | `courses/pages/section-settings-page/section-settings-page.component.ts:218` |
| `/courses/:cohortId/sections/:sectionId` cohort-section-detail-page | `section.detail-page` | - (shell + comisión) | - | 1.25rem | `<h1>` propio + GenericBreadcrumb + botón "Volver" propio + `<header>` | tarjeta CSS propia | 21 / 0 | D3, D4, D5, D6, D8, D9, D10, D11 | `courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts:225` |
| `/courses/:cohortId/participants` cohort-participants-page | `div.participants-page` | 1.5rem (.participants-page) | 80rem | 1.5rem | `<h1>` propio + `<header>` | tarjeta CSS propia | 16 / 5 | D1, D2, D3, D4, D5, D9, D10, D11 | `courses/pages/cohort-participants-page/cohort-participants-page.component.css:5` |
| `/courses/:cohortId/invitations` cohort-invitations-page | `section.invitations-page` | 1.5rem (:host) | 76rem | 1.25rem | `<h1>` propio + `<header>` | tarjeta CSS propia | 18 / 0 | D1, D2, D3, D4, D5, D8, D9, D10, D11 | `courses/pages/cohort-invitations-page/cohort-invitations-page.component.css:6` |
| `/courses/:cohortId/attendance (layout)` attendance-layout-page | sin contenedor (bloques sueltos en `:host`) | 1rem 0 (:host) | - | - | `<h1>` propio + `<header>` | - | 4 / 0 | D1, D2, D5, D9, D11 | `courses/pages/attendance/attendance-layout-page/attendance-layout-page.component.ts:82` |
| `/courses/:cohortId/attendance` attendance-start-page | `div.start` | - (shell + comisión) | - | 1rem | `<h2>` propio | GenericCard x2 | 7 / 0 | D3, D4, D5, D9 | `courses/pages/attendance/attendance-start-page/attendance-start-page.component.ts:142` |
| `/courses/:cohortId/attendance/manual` attendance-manual-page | `div.manual` | - (shell + comisión) | - | 1rem | `<h2>` propio + `<header>` | - | 6 / 0 | D3, D4, D5, D9 | `courses/pages/attendance/attendance-manual-page/attendance-manual-page.component.ts:186` |
| `/courses/:cohortId/attendance/qr/:classId` attendance-qr-page | `section.panel` | - (shell + comisión) | - | 1.5rem | `<h2>` propio + `<header>` | - | 15 / 0 | D4, D5, D9 | `courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:319` |
| `/courses/:cohortId/attendance/history` attendance-history-page | `section.block` | - (shell + comisión) | - | 0.75rem | `<h2>` propio | - | 8 / 0 | D3, D4, D5, D9 | `courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:379` |
| `/courses/:cohortId/attendance/settings` attendance-settings-page | `div.settings` | - (shell + comisión) | - | 1rem | `<h2>` propio | GenericCard x4 | 12 / 0 | D3, D4, D5, D9 | `courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts:265` |
| `/courses/:cohortId/grades` cohort-submodule-page | `section.submodule-container` | 1rem 0 (:host) | - | 1.5rem | sin título en la plantilla + botón "Volver" propio | - | 2 / 0 | D1, D2, D4, D6, D9 | `courses/pages/cohort-submodule-page/cohort-submodule-page.component.ts:39` |
| `/courses/:cohortId/groups` cohort-groups-page | `section.groups-page` | - (shell + comisión) | - | 1.5rem | `<h1>` propio + `<header>` | GenericCard x1 | 10 / 0 | D3, D4, D5, D9, D11 | `courses/pages/cohort-groups-page/cohort-groups-page.component.ts:308` |
| `/courses/:cohortId/settings/ai` cohort-ai-settings-page | `section.page` | var(--space-2) var(--space-5) (.page) | - | var(--space-6) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 4 | D1, D2, D3, D5, D7 | `courses/pages/cohort-ai-settings-page/cohort-ai-settings-page.component.css:1` |
| `/courses/:cohortId/settings` cohort-settings-page | `section.settings-page` | - (shell + comisión) | 100% | 1.25rem | `<h2>` propio + `<header>` | tarjeta CSS propia | 19 / 0 | D4, D5, D9, D10 | `courses/pages/cohort-settings-page/cohort-settings-page.component.ts:521` |
| `/courses/:cohortId/settings/calibration` course-calibration-page | `section.page` | - (shell + comisión) | - | var(--space-4, 1rem) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 4 | D5, D7 | `course-calibration/pages/course-calibration-page/course-calibration-page.component.css:5` |
| `/courses/:cohortId/settings/calibration/history` calibration-history-page | `section.page` | - (shell + comisión) | 64rem | var(--space-4) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 3 | D5, D7 | `course-calibration/pages/calibration-history-page/calibration-history-page.component.css:5` |
| `/courses/:cohortId/settings/calibration/assignments` calibration-assignments-page | `section.page` | - (shell + comisión) | 64rem | var(--space-4) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 4 | D5, D7 | `course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.css:5` |
| `/courses/:cohortId/settings/calibration/skills` skill-catalog-page | `section.page` | - (shell + comisión) | 64rem | var(--space-4) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 7 | D5, D7 | `course-calibration/pages/skill-catalog-page/skill-catalog-page.component.css:5` |
| `/courses/:cohortId/settings/calibration/presets` presets-page | `section.page` | - (shell + comisión) | 64rem | var(--space-4) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 6 | D5, D7 | `course-calibration/pages/presets-page/presets-page.component.css:5` |
| `/courses/:cohortId/settings/calibration/rubric-packs` rubric-packs-page | `section.page` | - (shell + comisión) | 64rem | var(--space-4) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 5 | D5, D7 | `course-calibration/pages/rubric-packs-page/rubric-packs-page.component.css:5` |
| `/courses/:cohortId/settings/calibration/rubric-packs/:versionId` rubric-pack-editor-page | `section.page` | - (shell + comisión) | 64rem | var(--space-4) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 6 | D5, D7 | `course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.css:5` |
| `/courses/:cohortId/settings/calibration/shadow-runs` shadow-runs-page | `section.page` | - (shell + comisión) | 64rem | var(--space-4) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 8 | D5, D7 | `course-calibration/pages/shadow-runs-page/shadow-runs-page.component.css:5` |
| `/courses/:cohortId/settings/calibration/runs/:runId` calibration-run-page | `section.page` | - (shell + comisión) | 64rem | var(--space-4) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 5 | D5, D7 | `course-calibration/pages/calibration-run-page/calibration-run-page.component.css:5` |
| `/courses/:cohortId/settings/calibration/rubrics/:versionId` rubric-editor-page | `section.page` | - (shell + comisión) | 56rem | var(--space-4) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 8 | D3, D5, D7 | `course-calibration/pages/rubric-editor-page/rubric-editor-page.component.css:5` |
| `/courses/:cohortId/settings/calibration/golden-sets/:versionId` golden-set-editor-page | `section.page` | - (shell + comisión) | 56rem | var(--space-4) | `<h2>` propio + GenericBackLink [href] + `<header>` | tarjeta CSS propia | 0 / 9 | D3, D5, D7, D10 | `course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.css:5` |
| `/courses/:cohortId/settings/calibration/golden-sets/:versionId/cases/:caseId` golden-set-case-page | `section.page` | - (shell + comisión) | 56rem | var(--space-4) | `<h2>` propio + GenericBackLink [href] + `<header>` | - | 0 / 7 | D3, D5, D7 | `course-calibration/pages/golden-set-case-page/golden-set-case-page.component.css:5` |
| `/courses/:courseId/trades/:tradeItemId (+1)` offer-detail-page | sin contenedor (bloques sueltos en `:host`) | - (shell) | - | var(--space-4) | sin título en la plantilla (`app-market-header`) | - | 0 / 1 | D3 | `marketplace/pages/offer-detail-page/offer-detail-page.component.css:1` |

### 2.5 Desafíos e intentos

| Pantalla | Contenedor | Padding | max-width | Gap de secciones | Encabezado (componentes) | Uso de cards | Valores literales (lit / token) | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/challenges` challenge-list-page | sin contenedor (bloques sueltos en `:host`) | - (shell) | - | - | GenericTitle nivel 1 + `<header>` | tarjeta CSS propia | 0 / 13 | D3, D10 | `challenges/pages/challenge-list-page/challenge-list-page.component.css:1` |
| `/challenges/new (+2)` challenge-create-page | `section.create-page` | - (shell) | - | var(--space-3) | GenericTitle nivel 1 + GenericBreadcrumb + `<header>` | - | 0 / 17 | D3 | `challenges/pages/challenge-create-page/challenge-create-page.component.css:6` |
| `/challenges/library` challenge-library-page | `section.library` | - (shell) | 75rem | var(--space-3) | GenericTitle nivel 1 + GenericBreadcrumb + `<header>` | GenericCard x1 | 0 / 18 | - | `challenges/pages/challenge-library-page/challenge-library-page.component.css:6` |
| `/challenges/marketplace` challenge-marketplace-page | `section.marketplace` | - (shell) | 75rem | var(--space-3) | GenericTitle nivel 1 + GenericBreadcrumb + `<header>` | - | 0 / 14 | - | `challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.css:6` |
| `/challenges/:challengeId/tracking` submission-tracking-page | `section.tracking` | - (shell) | 75rem | var(--space-5) | GenericTitle nivel 1 + GenericBreadcrumb + GenericBackLink (href + click) + `<header>` | - | 0 / 10 | - | `challenges/pages/submission-tracking-page/submission-tracking-page.component.css:9` |
| `/challenges/:challengeId/attempts (+2)` challenge-student-attempts-page | `section.attempts-page` | 24px (.attempts-page) | 1400px | 24px | GenericTitle nivel 1 + GenericBackLink (href + click) | tarjeta CSS propia | 18 / 1 | D1, D3, D4, D9, D10 | `challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.css:1` |
| `/challenges/:challengeId` challenge-detail-page | `section.challenge-edit-page` | - (shell) | 64rem | var(--space-4) | GenericTitle nivel 1 + botón "Volver" propio + `<header>` | - | 0 / 18 | D6 | `challenges/pages/challenge-detail-page/challenge-detail-page.component.css:6` |
| `/challenges/practical/attempts/:attemptId` practical-attempt-page | `section.attempt` | var(--space-5) var(--space-4) (.attempt) | 72rem | var(--space-5) | `<h1>` propio + `<header>` | tarjeta CSS propia | 0 / 12 | D1, D3, D5, D10 | `challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.css:1` |
| `/challenges/practical/attempts/:intentoId/evidence` evidence-panel-page | `div.evidence-page` | - (shell) | - | 0.75rem | `<h2>` propio | GenericCard x1 | 4 / 0 | D3, D4, D5, D9 | `challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-panel-page.component.ts:189` |
| `/challenges/practical/sokoban/:challengeId` sokoban-play-page | `section.play` | - (shell) | - | - | `<h1>` propio | - | 1 / 5 | D5 | `challenges/practical-challenges/pages/sokoban-play-page/sokoban-play-page.component.css:23` |
| `/challenges/practical/edit/:challengeId` template-authoring-v2-page | `div.ide-shell` | - (shell) | - | - | `<h1>` propio + `<header>` | - | 17 / 1 | D3, D5, D9 | `challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.css:6` |
| `/challenges/practical/setup/:challengeId` challenge-content-page | `section.content` | 1.5rem (:host) | - | 1.5rem | `<h1>` propio + `<header>` | tarjeta CSS propia | 18 / 0 | D1, D3, D4, D5, D9, D10 | `challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:759` |
| `/challenges/theoretical/bank` theory-bank-page | `section.bank-page` | var(--space-4) var(--space-5) (:host) | - | var(--space-3) | GenericTitle nivel 2 + `<header>` | GenericCard x1 | 0 / 10 | D1, D3 | `challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:256` |
| `/challenges/theoretical/generator` question-generator-page | `main.generator-page` | - (shell) | 60rem | 1.5rem | GenericTitle nivel 1 + GenericSubtitle + GenericBackLink [href] + `<header>` | - | 3 / 0 | D3, D4, D7, D8, D9 | `challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:249` |
| `/challenges/theoretical/generator/:cohortId/requests/:requestId` draft-review-page | `main.review-page` | - (shell) | 60rem | 1.5rem | GenericTitle nivel 1 + GenericSubtitle + GenericBackLink [href] + `<header>` | - | 4 / 0 | D3, D4, D7, D8, D9 | `challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:284` |
| `/challenges/theoretical/questions/new (+1)` question-editor-page | `section.question-editor-container` | 0 1.5rem (:host) | 80rem | 0.75rem | `<h1>` propio + `<a>` "Volver" propio + `<header>` | - | 13 / 0 | D1, D3, D4, D5, D6, D9 | `challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.css:9` |
| `/challenges/theoretical/quizzes` my-quizzes-page | `section.quizzes-page` | var(--space-4) var(--space-5) (:host) | - | var(--space-3) | GenericTitle nivel 2 + `<header>` | GenericCard x1 | 0 / 4 | D1, D3 | `challenges/theoretical-challenges/pages/my-quizzes-page/my-quizzes-page.component.ts:131` |
| `/challenges/theoretical/authoring/:challengeId` compose-quiz-page | `section.quiz-page` | - (shell) | - | 0.75rem | GenericTitle nivel 1 + botón "Volver" propio + `<header>` | - | 16 / 0 | D3, D4, D6, D9 | `challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.css:6` |
| `/challenges/theoretical/attempts/:attemptId` attempt-page | `section.attempt-page` | var(--page-pad-block) 1rem (:host) | - | 2rem | GenericTitle nivel 1 + botón "Volver" propio + `<header>` | - | 20 / 0 | D1, D4, D6, D9 | `challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:634` |
| `/challenges/theoretical/attempts/:attemptId/review` attempt-review-page | `main.review-page` | 1.5rem (:host) | 48rem | 1rem | GenericTitle nivel 1 + GenericSubtitle + GenericBackLink [href] + `<header>` | GenericCard x1 | 10 / 0 | D1, D3, D4, D7, D8, D9 | `challenges/theoretical-challenges/pages/attempt-review-page/attempt-review-page.component.ts:240` |
| `/challenges/theoretical/corrections` manual-correction-page | `section.correction-page` | 1.5rem (:host) | - | 1.25rem | GenericTitle nivel 2 + GenericSubtitle + `<header>` | GenericCard x1, tarjeta CSS propia | 20 / 0 | D1, D3, D4, D9, D10 | `challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:388` |
| `/challenges/theoretical/quizzes/:contentId/preview` quiz-preview-page | `section.preview-page` | 1.5rem (:host) | - | 1.25rem | GenericTitle nivel 2 + GenericSubtitle + `<a>` "Volver" propio + `<header>` | - | 4 / 0 | D1, D3, D4, D6, D9 | `challenges/theoretical-challenges/pages/quiz-preview-page/quiz-preview-page.component.ts:65` |
| `/attempts` my-attempts-page | `section.attempts` | - (shell) | 75rem | var(--space-5) | GenericTitle nivel 1 | GenericCard x1 | 0 / 11 | - | `challenges/pages/my-attempts-page/my-attempts-page.component.css:6` |
| `/attempts/:attemptId/review` practical-review-page | `main.review` | - (shell) | - | var(--space-5) | GenericTitle nivel 1 + GenericSubtitle + botón "Volver" propio + `<header>` | GenericCard x6 | 1 / 9 | D3, D6, D8 | `challenges/practical-review/pages/practical-review-page/practical-review-page.component.css:6` |

### 2.6 Economía y marketplace

| Pantalla | Contenedor | Padding | max-width | Gap de secciones | Encabezado (componentes) | Uso de cards | Valores literales (lit / token) | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/accounting (+1)` accounting-page | `section.page` | var(--space-5) var(--space-6) var(--space-7) (:host) | 85rem | var(--space-4) | GenericTitle nivel 1 + GenericSubtitle + app-economy-breadcrumb + `<header>` | - | 0 / 6 | D1, D3 | `accounting/pages/accounting-page/accounting-page.component.css:6` |
| `/marketplace (modo gestión) (+2)` catalog-manage-list-page | `section.catalog-manage-page` | var(--space-5) (:host) | 75rem | var(--space-5) | `<h1>` propio + app-economy-breadcrumb + `<header>` | - | 1 / 9 | D1, D5, D8 | `marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.css:15` |
| `/marketplace/course/:courseId` market-dashboard-page | `section.showcase` | `var(--space-4) var(--space-5)` (shell, modo `data-market-viewport`) | - | var(--space-4) | sin título en la plantilla (`app-market-header`) | GenericCard x1 | 0 / 3 | - | `marketplace/pages/market-dashboard-page/market-dashboard-page.component.css:5` |
| `/marketplace/course/:courseId/catalog` catalog-page | `section.shop` | - (shell) | - | var(--space-3) | `<h2>` propio + `<header>` | GenericCard x1 | 0 / 16 | D3, D5 | `marketplace/pages/catalog-page/catalog-page.component.css:6` |
| `/marketplace/course/:courseId/orders` student-orders-page | `section.orders-page` | `var(--space-4) var(--space-5)` (shell, modo `data-market-viewport`) | - | var(--space-3) | sin título en la plantilla | GenericCard x1, `tpi-card` x1 | 0 / 18 | D3 | `marketplace/pages/student-orders-page/student-orders-page.component.css:6` |
| `/marketplace/course/:courseId/inventory` course-inventory-page | `section.course-market-page` | - (shell) | - | var(--space-4) | sin título en la plantilla | tarjeta CSS propia | 0 / 7 | D3, D10 | `marketplace/pages/course-inventory-page/course-inventory-page.component.css:7` |
| `/marketplace/course/:courseId/auctions (+2)` course-market-coming-soon-page | `section.course-market-page` | `var(--space-4) var(--space-5)` (shell, modo `data-market-viewport`) | - | var(--space-3) | sin título en la plantilla | - | 0 / 1 | - | `marketplace/pages/course-market-coming-soon-page/course-market-coming-soon-page.component.css:6` |
| `/marketplace/manage/:courseId` catalog-manage-page | sin contenedor (bloques sueltos en `:host`) | var(--space-5) (:host) | - | - | `<h1>` propio + `<a>` "Volver" propio + `<header>` | - | 1 / 11 | D1, D3, D5, D6 | `marketplace/pages/catalog-manage-page/catalog-manage-page.component.css:1` |
| `/marketplace/manage/:courseId/publish` publish-offer-page | `section.editor-page` | var(--space-5) (:host) | - | var(--space-4) | sin título en la plantilla (`app-offer-editor-head`) | - | 0 / 3 | D1, D3 | `marketplace/pages/publish-offer-page/publish-offer-page.component.css:14` |
| `/marketplace/manage/:courseId/edit/:offerId` edit-offer-page | `section.editor-page` | var(--space-5) (:host) | - | var(--space-4) | sin título en la plantilla (`app-offer-editor-head`) | - | 0 / 3 | D1, D3 | `marketplace/pages/edit-offer-page/edit-offer-page.component.css:14` |
| `/marketplace/manage/:courseId/sales` sales-summary-page | `section.sales` | var(--space-5) (:host) | - | var(--space-4) | `<h1>` propio + `<a>` "Volver" propio + `<header>` | - | 0 / 11 | D1, D5, D6 | `marketplace/pages/sales-summary-page/sales-summary-page.component.css:13` |
| `/marketplace/manage/:courseId/goals` course-goals-manage-page | `section.goals-page` | var(--space-5) (:host) | 75rem | var(--space-4) | `<h1>` propio + `<a>` "Volver" propio + `<header>` | - | 0 / 13 | D1, D5, D6 | `marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.css:12` |
| `/marketplace/manage/:courseId/goals/publish` publish-goal-page | `section.editor-page` | var(--space-5) (:host) | 50rem | var(--space-4) | `<h1>` propio + `<a>` "Volver" propio + `<header>` | - | 0 / 6 | D1, D3, D5, D6 | `marketplace/pages/publish-goal-page/publish-goal-page.component.css:12` |
| `/marketplace/manage/:courseId/goals/:goalId` goal-detail-manage-page | `section.detail-page` | var(--space-5) (:host) | 55rem | var(--space-4) | `<h1>` propio + `<a>` "Volver" propio + `<header>` | GenericCard x1 | 0 / 22 | D1, D3, D5, D6 | `marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.css:12` |
| `/marketplace/manage/:courseId/goals/:goalId/edit` edit-goal-page | `section.editor-page` | var(--space-5) (:host) | 50rem | var(--space-4) | `<h1>` propio + `<a>` "Volver" propio + `<header>` | - | 0 / 6 | D1, D3, D5, D6 | `marketplace/pages/edit-goal-page/edit-goal-page.component.css:12` |

### 2.7 Roadmap, mundos y gamificación

| Pantalla | Contenedor | Padding | max-width | Gap de secciones | Encabezado (componentes) | Uso de cards | Valores literales (lit / token) | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/roadmap (layout)` roadmap-shell | `div.desktop-gate` | var(--space-6) (.desktop-gate) | - | var(--space-4) | sin título en la plantilla | - | 0 / 2 | D1 | `roadmap/pages/roadmap-shell/roadmap-shell.component.css:23` |
| `/roadmap/teacher` teacher-home-page | `div.rm-page` (clase global de `roadmap-theme`) | var(--space-5) (.rm-page) | - | - | `<h1>` propio | GenericCard x1 | 1 / 2 | D1, D3, D5 | `roadmap/ui/roadmap-theme/roadmap-theme.component.css:52` |
| `/roadmap/teacher/course/:id (layout)` course-editor-page | `div.rm-page` (clase global de `roadmap-theme`) | var(--space-5) (.rm-page) | - | - | GenericTitle nivel 1 + `<header>` | - | 0 / 7 | D1 | `roadmap/ui/roadmap-theme/roadmap-theme.component.css:52` |
| `/roadmap/teacher/course/:id/map` course-map-page | `div.map-body` | - (shell) | - | - | GenericTitle nivel 2 | - | 4 / 16 | - | `roadmap/pages/course-map-page/course-map-page.component.css:71` |
| `/roadmap/teacher/progress/:id` group-progress-page | `div.detail-container` | 1.5rem (:host) | - | 1.25rem | `<h1>` propio + `<header>` | - | 5 / 0 | D1, D3, D4, D5, D9 | `roadmap/pages/group-progress-page/group-progress-page.component.ts:206` |
| `/roadmap/student/avatar` avatar-editor-page | sin contenedor (bloques sueltos en `:host`) | var(--space-5) (:host) | - | - | `<h2>` propio + botón "Volver" propio | - | 1 / 2 | D1, D5, D6 | `roadmap/pages/avatar-editor-page/avatar-editor-page.component.css:1` |
| `/roadmap/play/:id` worlds-page | `main.worlds-stage` | 0 (`data-shell-mode="fullbleed"`) | - | - | `<h1>` propio + `<a>` "Volver" propio + `<header>` | - | 2 / 7 | D5, D6, D8 | `roadmap/pages/worlds-page/worlds-page.component.ts:262` |
| `/roadmap/play/:id/:sectionId (+1)` hex-world-page | `div.hex` | 0 (`data-shell-mode="fullbleed"`) | - | - | GenericTitle nivel 1 (oculto) | - | 2 / 21 | - (título oculto justificado: vista 3D a pantalla completa) | `roadmap/pages/hex-world-page/hex-world-page.component.css:9` |
| `/roadmap/badges/:id` badges-catalog-page | `form.catalog-form` | var(--space-5) (:host) | - | - | GenericTitle nivel 1 + GenericSubtitle + botón "Volver" propio + `<header>` | GenericCard x2 | 0 / 17 | D1, D3, D6 | `roadmap/pages/badges-catalog-page/badges-catalog-page.component.css:22` |
| `/roadmap/student/inventory` my-inventory-page | sin contenedor (bloques sueltos en `:host`) | var(--space-5) (:host) | - | - | `<h2>` propio + botón "Volver" propio | - | 0 / 3 | D1, D3, D5, D6 | `roadmap/pages/my-inventory-page/my-inventory-page.component.css:1` |
| `/harbor (+1)` harbor-page | `section.harbor` | - (fuera del shell) | - | - | GenericTitle nivel 1 + botón "Volver" propio + `<header>` | - | 0 / 0 | D6 | `harbor/pages/harbor-page/harbor-page.component.ts:178` |
| `/ranking (+1)` ranking-page | `section.ranking-page` | - (shell) | - | 1.25rem | GenericTitle nivel 1 + `<header>` | GenericContentCard x1 | 5 / 11 | D3, D4 | `ranking/pages/ranking-page/ranking-page.component.css:6` |

### 2.8 Social, tutor IA y encuestas

| Pantalla | Contenedor | Padding | max-width | Gap de secciones | Encabezado (componentes) | Uso de cards | Valores literales (lit / token) | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/notifications` notifications-page | `section.history` | 1.5rem (:host) | 64rem | 1rem | `<h2>` propio + `<header>` | - | 6 / 0 | D1, D4, D5, D9 | `notifications/pages/notifications-page/notifications-page.component.css:6` |
| `/ai-tutor (+1)` ai-chat-page | `section.placeholder-page` | 1.5rem (:host) | - | 1rem | `<h2>` propio + `<header>` | tarjeta CSS propia | 4 / 0 | D1, D4, D5, D9, D10 | `ai-tutor/pages/ai-chat-page/ai-chat-page.component.ts:56` |
| `/surveys` survey-list-page | `section.placeholder-page` | 1.5rem (:host) | - | 1rem | `<h2>` propio + `<header>` | tarjeta CSS propia | 4 / 0 | D1, D3, D4, D5, D9, D10 | `surveys/pages/survey-list-page/survey-list-page.component.ts:52` |
| `/surveys/:surveyId` survey-respond-page | sin contenedor (bloques sueltos en `:host`) | - (shell) | - | - | `<h2>` propio | - | 0 / 0 | D3, D5 | `surveys/pages/survey-respond-page/survey-respond-page.component.ts` |

### 2.9 Perfil

| Pantalla | Contenedor | Padding | max-width | Gap de secciones | Encabezado (componentes) | Uso de cards | Valores literales (lit / token) | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/profile` profile-page | `section.pane` | - (shell) | - | var(--space-5) | `<h2>` propio + GenericBreadcrumb | GenericCard x8 | 0 / 13 | D3, D5 | `profile/pages/profile-page/profile-page.component.css:33` |
| `/profile/sessions` active-sessions-page | `div.page` | var(--space-3) 1rem 4rem (.page) | 64rem | - | GenericTitle nivel 1 + GenericBackLink (href + click) + `<header>` | GenericCard x1 | 2 / 12 | D1 | `profile/pages/active-sessions-page/active-sessions-page.component.css:5` |
| `/profile/public/:id` public-profile-page | `div.page` | - (shell) | - | - | GenericTitle nivel 3 + GenericBreadcrumb + `<header>` | GenericCard x4 | 2 / 25 | D3 | `profile/pages/public-profile-page/public-profile-page.component.css:5` |
| `/profile/whitelist-request` whitelist-request-page | `div.page` | - (shell) | 32rem | - | GenericTitle nivel 2 | GenericCard x1 | 0 / 2 | D3 | `profile/pages/whitelist-request-page/whitelist-request-page.component.css:1` |

### 2.10 Backoffice y gobierno de IA

Las hijas de `/admin` se dibujan dentro de `BackofficeShellComponent`, que pone `GenericBreadcrumb` y `GenericTabs` pero ningún `h1` (`src/app/features/admin/slices/08-resilience-error-api/backoffice-shell.component.ts:59-77`). `/admin/ia-governance/**` y `/admin/notification-triggers` quedan fuera de ese layout.

| Pantalla | Contenedor | Padding | max-width | Gap de secciones | Encabezado (componentes) | Uso de cards | Valores literales (lit / token) | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/admin/ia-governance/alerts` governance-alerts-page | `main.alerts-page` | 1.5rem (:host) | - | 1.5rem | `<h1>` propio + `<header>` | tarjeta CSS propia | 18 / 0 | D1, D3, D4, D5, D8, D9, D10 | `ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:189` |
| `/admin/ia-governance/calibration/:courseId` course-calibration-page | `main.calibration-page` | 1.5rem (:host) | - | 1.5rem | `<h1>` propio + `<header>` | tarjeta CSS propia | 13 / 0 | D1, D3, D4, D5, D8, D9, D10 | `ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:189` |
| `/admin/notification-triggers` trigger-catalog-page | `main.catalog-page` | 1.5rem (:host) | - | 1.5rem | `<h1>` propio + `<header>` | - | 10 / 0 | D1, D3, D4, D5, D8, D9 | `admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:268` |
| `/admin (layout)` backoffice-shell | sin contenedor (bloques sueltos en `:host`) | - (shell) | - | - | GenericBreadcrumb + GenericTabs + `<header>`, sin título | - | 2 / 0 | D9, D11 | `admin/slices/08-resilience-error-api/backoffice-shell.component.ts:89` |
| `/admin` admin-dashboard-home | `section.overview` | - (shell) | - | 0.75rem | `<h2>` propio + `<header>` | GenericCard x4 | 25 / 0 | D4, D5, D9 | `admin/slices/07-admin-dashboard-shell/admin-dashboard-home.component.css:5` |
| `/admin/parameters/:key/history` parameter-history-page | `section.history-page` | 1.5rem (.history-page) | - | 1rem | GenericTitle nivel 2 + `<a>` "Volver" propio + `<header>` | - | 6 / 0 | D1, D3, D4, D6, D9, D11 | `admin/slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component.css:5` |
| `/admin/parameters` parameter-catalog-page | sin contenedor (bloques sueltos en `:host`) | - (shell) | - | - | GenericTitle nivel 2 (oculto) + `<header>` | - | 8 / 0 | D3, D9, D11 | `admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.css:1` |
| `/admin/settings` system-settings-page | `section.settings-page` | - (shell) | - | var(--space-5) | GenericTitle nivel 2 + `<header>` | - | 0 / 9 | D3, D11 | `admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.css:1` |
| `/admin/audit` admin-audit-page | `section.admin-audit-page` | - (shell) | - | 1rem | GenericTitle nivel 2 (oculto) | - | 3 / 0 | D3, D4, D9, D11 | `admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component.css:8` |
| `/admin/llm/providers` llm-providers-page | `div.page` | var(--space-2) var(--space-5) (.page) | - | - | sin título en la plantilla (`app-llm-providers-panel`) | - | 0 / 1 | D1, D3 | `admin/slices/09-llm-providers/pages/llm-providers-page/llm-providers-page.component.css:1` |
| `/admin/llm/models` llm-models-page | `div.page` | var(--space-2) var(--space-5) (.page) | - | - | sin título en la plantilla (`app-llm-functions-panel`) | - | 0 / 1 | D1, D3 | `admin/slices/10-llm-models/pages/llm-models-page/llm-models-page.component.css:1` |
| `/admin/llm/golden-set/cases` admin-route-placeholder | `section.admin-route-placeholder` | 1.5rem (:host) | - | - | sin título (solo `GenericEmptyState`) | - | 1 / 0 | D1, D9 | `admin/slices/08-resilience-error-api/ui/admin-route-placeholder.component.ts:32` |
| `/admin/llm/golden-set/profile` golden-set-profile-page | `section.golden-set-profile-page` | 1.5rem (:host) | - | 1rem | GenericTitle nivel 2 + `<header>` | - | 7 / 0 | D1, D3, D4, D9, D11 | `admin/slices/12-golden-set-profile/pages/golden-set-profile-page/golden-set-profile-page.component.css:6` |
| `/admin/llm/golden-set/runs` golden-set-runs-page | `section.golden-set-runs-page` | - (shell) | 75rem | var(--space-4) | GenericTitle nivel 2 + `<header>` | - | 1 / 8 | D11 | `admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.css:5` |
| `/admin/llm/golden-set/governance` calibration-governance-page | `section.page` | - (shell) | - | var(--space-4) | `<h2>` propio + `<header>` | - | 0 / 4 | D3, D5 | `admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.css:5` |
| `/admin/ai-consumption` ai-consumption-summary | `section.summary` | - (shell) | - | 1.5rem | GenericTitle nivel 1 + `<header>` | - | 3 / 0 | D4, D9 | `admin/slices/17-ai-consumption/pages/ai-consumption-summary/ai-consumption-summary.component.ts:101` |
| `/admin/ai-consumption/providers` consumption-providers-page | `section.providers-page` | - (shell) | - | 1.25rem | `<h1>` propio + `<header>` | GenericCard x1, tarjeta CSS propia | 16 / 0 | D3, D4, D5, D9, D10 | `admin/slices/17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component.ts:239` |
| `/admin/ai-consumption/domains/:domain` domain-detail-page | `article.domain-detail-page` | - (shell) | - | 1.25rem | `<h2>` propio + GenericBackLink (href + click) + `<header>` | tarjeta CSS propia | 15 / 0 | D3, D4, D5, D9, D10 | `admin/slices/17-ai-consumption/pages/domain-detail-page/domain-detail-page.component.ts:154` |
| `/admin/ai-consumption/domains` domains-ranking-page | `section.domains-ranking-page` | - (shell) | - | 1.25rem | `<h2>` propio + `<header>` | tarjeta CSS propia | 9 / 0 | D3, D4, D5, D9, D10 | `admin/slices/17-ai-consumption/pages/domains-ranking-page/domains-ranking-page.component.ts:136` |
| `/admin/ai-consumption/timeseries` ai-consumption-timeseries-page | `section.timeseries-page` | - (shell) | - | 1.5rem | GenericTitle nivel 2 + `<header>` | - | 6 / 0 | D4, D9, D11 | `admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.css:11` |
| `/admin/ai-consumption/users` ai-consumption-users-page | sin contenedor (`:host` en grid) | - (shell) | - | 1rem | GenericTitle nivel 2 | - | 4 / 0 | D3, D4, D9, D11 | `admin/slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.ts:173` |
| `/admin/ingestion` ingestion-monitor-page | `section.ingestion-monitor-page` | - (shell) | - | 1rem | GenericTitle nivel 2 (oculto) + botón "Volver" propio | - | 2 / 0 | D4, D6, D9, D11 | `admin/slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component.ts:145` |
| `/admin/reports/teacher (+1)` teacher-panel-page | `section.teacher-panel-page` | 1.5rem (.teacher-panel-page) | - | 1.5rem | GenericTitle nivel 2 + `<header>` | - | 8 / 0 | D1, D4, D9, D11 | `admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.css:5` |
| `/admin/reports/kpis` kpi-dashboard-page | `section.kpi-dashboard-page` | 1.5rem (:host) | - | 1rem | GenericTitle nivel 2 + `<header>` | tarjeta CSS propia | 11 / 0 | D1, D4, D9, D10, D11 | `admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.css:6` |
| `/admin/reports/builder` report-builder-page | `section.report-builder-page` | - (shell) | - | 1rem | GenericTitle nivel 2 (oculto) | GenericCard x2 | 3 / 0 | D3, D4, D9, D11 | `admin/slices/15-report-builder/pages/report-builder-page/report-builder-page.component.css:5` |
| `/admin/alerts` alerts-page | `div.alerts-page` | - (shell) | - | 1.25rem | GenericTitle nivel 2 + `<header>` | - | 7 / 0 | D3, D4, D9, D11 | `admin/slices/14-alerts/pages/alerts-page/alerts-page.component.css:6` |
| `/admin/legal/terms` legal-terms-page | `section.legal-terms` | - (shell) | - | var(--space-4) | `<h1>` propio | - | 1 / 15 | D3, D5 | `admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.css:1` |
| `/admin/users` users-list-page | `div.page` sin regla CSS (contenido en `div.users-layout`) | - (shell) | - | 1.25rem | GenericTitle nivel 1 (oculto) | - | 7 / 0 | D3, D4, D9, D11 | `admin/pages/users-list-page/users-list-page.component.css:56` |
| `/admin/users/new` user-create-page | `div.page` | - (shell) | 32rem | - | GenericTitle nivel 2 + `<a>` "Volver" propio | GenericCard x1 | 6 / 0 | D3, D6, D9, D11 | `admin/pages/user-create-page/user-create-page.component.css:7` |
| `/admin/users/:id/role` user-role-page | `div.page` | - (shell) | 32rem | - | GenericTitle nivel 2 + `<a>` "Volver" propio | GenericCard x1, tarjeta CSS propia | 7 / 0 | D3, D6, D9, D10, D11 | `admin/pages/user-role-page/user-role-page.component.css:7` |
| `/admin/whitelist` whitelist-admin-page | `div.page` sin regla CSS | - (shell) | - | - | GenericTitle nivel 1 (oculto) | - | 11 / 0 | D3, D9, D11 | `admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:1` |

### 2.11 Shell de la aplicación (`core/layout`)

| Componente | Contenedor | Padding | max-width | Gap | Encabezado | Uso de cards | Valores literales (lit / token) | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `MainLayoutComponent` | `main.content` | `22px 32px 32px`; `18px 16px 84px` por debajo de 820px | 1600px | - | - | - | literales en variables `--shell-pad-*` (22px no está en la escala) | D9 | `src/app/core/layout/main-layout/main-layout.component.ts:108-110`, `:187-193`, `:225-227` |
| `MainLayoutComponent` (modo mercado) | `main.content` con `data-market-viewport` | `var(--space-4) var(--space-5)` | - | - | - | - | tokens | - | `src/app/core/layout/main-layout/main-layout.component.ts:247` |
| `EconomyBreadcrumbComponent` | - | - | - | - | compone `GenericBreadcrumb` | - | - | - (ejemplo de composición correcta en `core/layout`) | `src/app/core/layout/economy-breadcrumb/economy-breadcrumb.component.ts:17` |
| `core/layout` (total) | - | - | - | - | - | - | 30 literales / 1 token en `padding`/`margin`/`gap` | D9 | `src/app/core/layout/topbar/topbar.component.css:38`, `src/app/core/layout/sidebar/sidebar.component.css:16` |

## 3. Desvíos ordenados por impacto

Orden: cantidad de pantallas afectadas y si el usuario lo nota.

| # | Desvío | Pantallas afectadas | Lo ve el usuario | Evidencia |
| --- | --- | --- | --- | --- |
| 1 | **D1/D2. Padding propio sobre el del shell.** La página vuelve a poner margen (`1.5rem` en 18, `var(--space-5)` en 12, otros 13 valores). Bajo `/courses/:cohortId` se suma además el `.cohort-main-body` (`1.5rem 2rem`, sin media query), así que 5 páginas llegan a tres capas de padding. En móvil: 16px (shell) + 32px (comisión) + 24px (página) = 72px por lado en participantes. | 50 páginas con D1 (lista en la matriz) + las 27 rutas hijas de la comisión vía `.cohort-main-body`; D2 en `cohort-participants`, `cohort-invitations`, `attendance-layout`, `cohort-submodule`, `cohort-ai-settings` | Sí: contenido más angosto y desalineado entre pantallas, muy visible en el teléfono | `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:167-170`; `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.css:11`; `src/app/features/notifications/pages/notifications-page/notifications-page.component.css:1-4`; `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.css:1-3`; `src/app/features/roadmap/ui/roadmap-theme/roadmap-theme.component.css:52-54` |
| 2 | **D3. Ancho de lectura sin criterio.** 15 valores de `max-width` distintos dentro del shell (`32rem` a `1400px`) y 56 listados, formularios o detalles sin ancho, que se estiran hasta los 1600px del shell. Solo 7 páginas usan los `75rem` centrados de UI-071. | 22 con ancho ad hoc + 56 sin ancho (78) | Sí, en pantallas anchas: tablas y formularios de distinto ancho al navegar | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.css:1-7`; `src/app/features/accounting/pages/accounting-page/accounting-page.component.css:6-10`; `src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.css:12`; `docs/skills/ui-review/rules.md:62` |
| 3 | **D5. Título con `<h1>`/`<h2>` nativo** en lugar de `GenericTitle`. Con el kit se resuelve en 47 páginas; a mano en 63 dentro del shell (35 `<h2>`, 28 `<h1>`) y 2 fuera. Cada una define su tamaño, peso y margen. | 65 | Sí: tamaño y espaciado del título cambian entre pantallas | `src/app/features/course-calibration/pages/presets-page/presets-page.component.html:4`; `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:102`; `src/app/features/marketplace/pages/` (7 páginas de gestión); `2026-p4-fe-ui.d.ts:212-214` |
| 4 | **D4/D9. Espaciado con literales.** 2070 declaraciones de `padding`/`margin`/`gap` con `px`/`rem` frente a 1534 con `var(--space-*)`. El 69% de esos literales tiene un token exacto (`0.75rem` = `--space-3` x475, `0.5rem` = `--space-2` x432, `1rem` = `--space-4` x369); el 31% no está en la escala (`1.25rem` x133, `0.35rem` x92, `0.375rem` x66). Por feature: `courses` 618/36, `challenges` 608/364, `admin` 444/108. `check-tokens` no controla espaciado (solo UI-003 lo sugiere). | 53 páginas con gap de página literal; 64 con más literales que tokens | Poco: ritmo vertical irregular | `docs/skills/ui-review/rules.md:28`; `node_modules/@2026-p4-fe/ui/theme.css:433-439`; `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:320-322` |
| 5 | **D6/D7. Volver atrás.** 24 páginas arman su propio "Volver" (12 con `genericButton`/`generic-button` ghost, 12 con `<a class="back">`). Los 21 `GenericBackLink` pasan `href`, que según el kit hace navegación completa; 16 páginas lo dejan así y solo 5 usos interceptan el clic para navegar con el router. Ningún uso pasa `link`, el input para rutas internas (`2026-p4-fe-ui.d.ts:3235`). Los comentarios `ui-kit#104: GenericBackLink has no routerLink` quedaron obsoletos en 0.10.0. | 24 (D6) + 16 páginas (D7) | Sí: el "Volver" cambia de lugar y estilo; con `[href]` la app se recarga entera | `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:99-100`; `src/app/features/marketplace/pages/sales-summary-page/sales-summary-page.component.ts:57`; `src/app/features/admin/pages/user-role-page/user-role-page.component.html:19`; `src/app/features/course-calibration/pages/presets-page/presets-page.component.html:3`; `2026-p4-fe-ui.d.ts:3233` |
| 6 | **D10. Tarjetas hechas en CSS.** 160 reglas con borde + radio + fondo de superficie + padding en features (51 en `pages/`). `GenericSectionCard`, que existe para "sección con título", tiene 0 usos. | 27 páginas | Sí: radios, bordes y paddings de tarjeta distintos | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:565`, `:582`; `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:264`; `2026-p4-fe-ui.d.ts:3510` |
| 7 | **D11. Jerarquía del título incoherente.** Bajo la comisión, 6 páginas ponen un segundo `h1` además del de `app-cohort-professor-header`. En el backoffice, que no tiene `h1`, 19 páginas arrancan en nivel 2 (15 con `GenericTitle`, 4 con `<h2>`), 3 en nivel 1 con `GenericTitle` y 2 con `<h1>` propio. 6 páginas del backoffice esconden el título con `visually-hidden` (no se ve en pantalla). | 23 (sin contar `hex-world`, donde el título oculto está justificado) | Parcial: lector de pantalla y pantallas sin título visible | `src/app/features/courses/ui/cohort-professor-header/cohort-professor-header.component.html:31`; `src/app/features/admin/slices/08-resilience-error-api/backoffice-shell.component.ts:59-77`; `src/app/features/admin/pages/users-list-page/users-list-page.component.html:2-3` |
| 8 | **D8. `<main>` anidado** dentro del `<main id="main">` del shell (`src/app/core/layout/main-layout/main-layout.component.ts:75`). | 14 páginas, entre ellas el layout de la comisión (lo hereda toda la comisión) | Lector de pantalla: dos landmarks principales | `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:108`; `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:120`; `src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:35` |
| 9 | **D12. Mobile sin criterio común.** 82 breakpoints de ancho distintos en 175 `@media`; 108 de 144 páginas no tienen ninguno y dependen del shell. El más usado es `40rem`/`640px` (46 usos entre `width <= 40rem`, `max-width: 40rem`, `width <= 640px`, `min-width: 640px`, `width >= 640px`...); el shell y el kit cortan en `820px` (`main-layout.component.ts:218`) y el kit además en 600/860px. Mezcla de sintaxis `max-width:` y `width <=`. | Transversal | Sí, en tamaños intermedios: cada pantalla se reacomoda en un punto distinto | script de conteo; `node_modules/@2026-p4-fe/ui/kit.css` (`@media (max-width: 600px)`, `820px`, `860px`) |
| 10 | **Cuatro layouts de autenticación** (`AuthStage`, `AuthShell`, `main.auth-page` + `GenericCard`, tarjeta propia) con anchos de 440px, `30rem` y libres. | 18 pantallas públicas | Sí: el ancho de la tarjeta cambia entre login, recuperar contraseña y aceptar términos | `src/app/features/auth/ui/auth-shell/auth-shell.css:20`; `src/app/features/auth/pages/forgot-password-page/forgot-password-page.component.css:5-8`; `src/app/features/auth/pages/accept-terms-page/accept-terms-page.component.css:8` |

## 4. Propuesta de estándar

### 4.1 Reglas

| Aspecto | Estándar | Por qué |
| --- | --- | --- |
| Margen exterior | Lo pone solo el shell (`main.content`). Ninguna página ni layout intermedio agrega padding horizontal. El `:host` de la página es `display: block` y nada más. | 76 de 125 páginas ya lo hacen; evita D1/D2. |
| Contenedor | Un `<section class="page">` (nunca `<main>`), `display: grid`, `grid-template-columns: minmax(0, 1fr)`, `gap: var(--space-4)`, `margin-inline: auto`, `width: 100%`. | `var(--space-4)`/`1rem` es el gap más usado (47 páginas). |
| Ancho | `wide` = `75rem` (listados, tableros), `narrow` = `64rem` (detalle, editores), `form` = `32rem` (formularios cortos de una columna), `full` = sin límite (editores de mapa, IDE, vistas 3D, que además usan `data-shell-mode="fullbleed"`). Por defecto `wide`. | `75rem` es la regla UI-071; `64rem` y `32rem` son los valores fijos más repetidos hoy (11 y 4 páginas). |
| Encabezado | `<header class="page-header">` en flex, `justify-content: space-between`, `align-items: flex-end`, `flex-wrap: wrap`, `gap: var(--space-3)`. Arriba `GenericBackLink [link]` (detalle o editor con un único padre) o `GenericBreadcrumb` (rutas de 3 niveles o más), nunca los dos. Título con `GenericTitle [level]="1"`, o `2` si el layout padre ya tiene el `h1` (comisión). `GenericSubtitle` opcional. Acciones a la derecha con `GenericButton`/`genericButton`. | De 52 reglas de encabezado, 38 son flex y 32 usan `space-between`; con `flex-wrap` las acciones bajan solas en móvil. |
| Secciones | `GenericSectionCard` cuando la sección tiene título; `GenericCard` (`padding="md"`, el valor más usado: 47 de 64 usos con `padding`) para agrupar sin título. Prohibido el combo borde + radio + fondo + padding en CSS de página. | Elimina D10. |
| Espaciado | Solo `var(--space-1)` a `var(--space-7)`. Los literales sin token (`1.25rem`, `0.35rem`, `0.375rem`) se redondean al token más cercano o se piden al kit (sección 5). | UI-003. |
| Mobile | Sin media queries de página para el contenedor. Si hace falta reacomodar contenido: un único breakpoint `40rem`, escrito `@media (width <= 40rem)`. | 40rem es el más usado; la sintaxis de rango es la que ya usa el shell. |
| Backoffice | `BackofficeShellComponent` no pone `h1`: cada página usa `GenericTitle [level]="1"` visible. | Elimina los títulos ocultos y los `h2` sin `h1`. |

### 4.2 Componente de layout compartido en `core/`

Conviene: el patrón se repite en 125 páginas y hoy hay 6 componentes de encabezado por feature (`app-cohort-professor-header`, `app-market-header`, `app-course-market-header`, `app-offer-editor-head`, `app-challenge-history-heading`, `app-auth-card-head`). Propuesta: `src/app/core/layout/page/page.component.ts`, selector `app-page`, que solo **compone** componentes del kit (como ya hace `EconomyBreadcrumbComponent`) y queda marcado con `// TODO(ui-kit#N): replace with GenericPageHeader` hasta que el kit lo publique (sección 5).

API propuesta (`input()`/`output()` con signals, sin decoradores, `OnPush`):

| Input | Tipo | Por defecto | Nota |
| --- | --- | --- | --- |
| `title` | `string` | requerido | Texto de `GenericTitle`. |
| `subtitle` | `string` | `''` | Si no está vacío, `GenericSubtitle`. |
| `level` | `1 \| 2` | `1` | `2` solo bajo un layout que ya tiene el `h1`. Coincide con `GenericTitle.level` (`2026-p4-fe-ui.d.ts:214`). |
| `width` | `'wide' \| 'narrow' \| 'form' \| 'full'` | `'wide'` | 75rem / 64rem / 32rem / sin límite. |
| `backLink` | `string \| readonly unknown[] \| undefined` | `undefined` | Se pasa a `GenericBackLink [link]` (`2026-p4-fe-ui.d.ts:3235`), navegación interna sin recarga. |
| `backLabel` | `string` | `''` | `GenericBackLink [label]` es requerido (`2026-p4-fe-ui.d.ts:3231-3245`); debe nombrar el destino ("Volver a Cursos"). |
| `breadcrumb` | `GenericBreadcrumbItem[]` | `[]` | Si no está vacío, `GenericBreadcrumb [items]` y se ignora `backLink`. |

| Output | Nota |
| --- | --- |
| `breadcrumbClick` | Reemite `GenericBreadcrumb.itemClick` para que la página navegue. |

Slots: `[actions]` (botones a la derecha del título), `[meta]` (badges o datos bajo el título) y el contenido por defecto (las secciones).

```ts
// src/app/core/layout/page/page.component.ts (propuesta, no implementado)
// TODO(ui-kit#N): replace with GenericPageHeader / GenericPage
let nextId = 0;

@Component({
  selector: 'app-page',
  imports: [GenericTitle, GenericSubtitle, GenericBackLink, GenericBreadcrumb],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-width]': 'width()' },
  template: `
    <section class="page" [attr.aria-labelledby]="headingId">
      <header class="page-header">
        <div class="page-heading">
          @if (breadcrumb().length) {
            <generic-breadcrumb [items]="breadcrumb()" (itemClick)="breadcrumbClick.emit($event)" />
          } @else if (backLink()) {
            <generic-back-link [link]="backLink()" [label]="backLabel()" />
          }
          <generic-title [attr.id]="headingId" [level]="level()" tabindex="-1">{{ title() }}</generic-title>
          @if (subtitle()) {
            <generic-subtitle>{{ subtitle() }}</generic-subtitle>
          }
          <ng-content select="[meta]" />
        </div>
        <div class="page-actions"><ng-content select="[actions]" /></div>
      </header>
      <ng-content />
    </section>
  `,
  styles: `
    :host { display: block; }
    .page {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-4);
      width: 100%;
      max-width: 75rem;
      margin-inline: auto;
    }
    :host([data-width='narrow']) .page { max-width: 64rem; }
    :host([data-width='form']) .page { max-width: 32rem; }
    :host([data-width='full']) .page { max-width: none; }
    .page-header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-3);
    }
    .page-heading { display: grid; gap: var(--space-2); min-width: 0; }
    .page-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
    .page-actions:empty { display: none; }
  `,
})
export class PageComponent {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly level = input<1 | 2>(1);
  readonly width = input<'wide' | 'narrow' | 'form' | 'full'>('wide');
  readonly backLink = input<string | readonly unknown[] | undefined>(undefined);
  readonly backLabel = input('');
  readonly breadcrumb = input<GenericBreadcrumbItem[]>([]);
  readonly breadcrumbClick = output<GenericBreadcrumbItem>();
  protected readonly headingId = `page-title-${nextId++}`;
}
```

Uso en una página (ejemplo con `presets-page`, hoy `<h2>` propio + `GenericBackLink [href]`):

```html
<app-page
  width="narrow"
  [level]="2"
  [title]="'courses.calibration.presets.title' | t"
  [subtitle]="'courses.calibration.presets.intro' | t"
  [backLink]="['/courses', courseId(), 'settings', 'calibration']"
  [backLabel]="'courses.calibration.history.back' | t"
>
  <div actions><!-- botones de la página (GenericButton) --></div>

  <generic-section-card [title]="sectionTitle()" [headingLevel]="3">
    <!-- búsqueda, lista y GenericPagination -->
  </generic-section-card>
</app-page>
```

Nota: hoy `backHref` de esa página agrega `?tab=rubric` (`src/app/features/course-calibration/pages/presets-page/presets-page.component.ts:87-89`). `GenericBackLink` solo tiene `href`, `link` y `label` (`2026-p4-fe-ui.d.ts:3231-3245`), sin `queryParams`, así que con `link` se pierde la pestaña. Está incluido como faltante en la sección 5.

Ajustes de layout que acompañan al componente:

- `MainLayoutComponent`: pasar `--shell-pad-top/inline/bottom` a `var(--space-5)`/`var(--space-6)`/`var(--space-6)` (24/32/32px en lugar de 22/32/32px) y en móvil a `var(--space-4)` (`main-layout.component.ts:108-110`, `:225-227`).
- `CohortLayoutPageComponent`: cambiar `<main class="cohort-main-body">` por `<div>` y quitarle el `padding: 1.5rem 2rem` (`cohort-layout-page.component.ts:108`, `:167-170`).
- `RoadmapThemeComponent`: quitar el `padding` de `.rm-page` (`roadmap-theme.component.css:52-54`) cuando sus dos páginas pasen a `app-page`.
- `BackofficeShellComponent`: dejar el `h1` a cada página (sin `visually-hidden`).

## 5. Faltantes del kit (borrador de issue, no publicado)

**Repositorio:** `2026-P4-FE/2026-PIV-TPI-UI-KIT`

**Título:** `feat(ui): add GenericPageHeader, page width tokens and an actions slot in GenericSectionCard`

**Labels:** `enhancement`

```md
## Component / change

1. New `GenericPageHeader` (or `GenericPage` with the same header plus the content column).
2. New layout tokens: page widths and the shell padding.
3. `GenericSectionCard`: an `[actions]` projection slot next to the title.
4. Spacing scale: decide whether 1.25rem gets a token.
5. Documented breakpoints.
6. `GenericBackLink`: a `queryParams` input to go with `link`.

## Use case

Audit of the TPI frontend (`docs/audits/ui-standardization/01-layout-spacing.md`), 144 page components:
- The page header is built by hand in 87 pages with 23 different class names; 63 pages use a native
  `<h1>`/`<h2>` instead of `GenericTitle`, and 24 pages build their own "Back" link.
- 15 different page `max-width` values (28rem to 1400px), 15 different page paddings, 12 section gaps.
- `GenericSectionCard` is unused (0 uses) because teams need a button next to the section title;
  160 card-like rules (border + radius + surface + padding) were written in feature CSS instead.
- 31% of the literal spacing values have no token; `1.25rem` alone appears 133 times.

## Proposed API

GenericPageHeader (`generic-page-header`):
- `title: string` (required), `subtitle: string = ''`, `level: 1 | 2 = 1`
- `backLink: string | readonly unknown[] | undefined`, `backLabel: string` (same contract as GenericBackLink `link`/`label`)
- `breadcrumb: GenericBreadcrumbItem[] = []`, output `breadcrumbClick: GenericBreadcrumbItem`
- Slots: `[actions]` (right side, wraps under the title on narrow containers), `[meta]` (badges under the title)
- Optional `GenericPage` wrapper: `width: 'wide' | 'narrow' | 'form' | 'full' = 'wide'`

Tokens (theme.css, next to `--space-*`):
- `--page-width-wide: 75rem; --page-width-narrow: 64rem; --page-width-form: 32rem;`
- `--page-gap: var(--space-4);`
- `--shell-pad-block: var(--space-5); --shell-pad-inline: var(--space-6);` (and their compact values)

GenericSectionCard:
- New projection slot `[actions]` rendered at the end of the heading row.
- Optional `padding: 'sm' | 'md' | 'none'`, aligned with GenericCard.

Breakpoints (CSS custom properties do not work inside `@media`): document the official ones in the
README (`compact: 40rem`, `shell: 820px`) and use the same values inside kit.css (today 600px, 820px and 860px).

GenericBackLink:
- `queryParams: Record<string, string> | null = null`, applied with `link` (same meaning as RouterLink
  `queryParams`). Today a back link to a tab (`/courses/12/settings/calibration?tab=rubric`) can only be
  written with `href`, which reloads the whole app; all 21 uses in the app pass `href`.

## States

Header: default, with back link, with breadcrumb, with actions, with long title (wraps), narrow container
(actions move under the title). The title must accept programmatic focus (`tabindex="-1"`) after navigation.

## Accessibility requirements

- The title renders the real heading level (`h1`/`h2`), never a styled div.
- Back link and breadcrumb keep their current names and landmarks (`nav` with `navLabel`).
- No `main` landmark inside the component (the app shell owns it).
- Actions keep DOM order title then actions, so reading and tab order match the visual order.

## Why existing components don't cover it

`GenericTitle`, `GenericSubtitle`, `GenericBackLink` and `GenericBreadcrumb` exist, but nothing lays them
out with actions, so each team composes them differently. `GenericLessonHeader` is lesson specific
(progress, badge) and `GenericEditView` only covers editing one record. `GenericDashboard` has no inputs
and no header. `GenericSectionCard` only projects its body.
```

Lo que **no** es un faltante (aparece como tal en comentarios del código):

- `GenericBackLink` ya acepta rutas internas con `link` en 0.10.0 (`2026-p4-fe-ui.d.ts:3235`); solo le faltan los `queryParams`. Los comentarios `ui-kit#104` de `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:99` y `src/app/features/marketplace/pages/sales-summary-page/sales-summary-page.component.ts:57` se pueden cerrar.
- `GenericSectionCard` existe (`2026-p4-fe-ui.d.ts:3510-3523`) aunque nadie lo usa; solo le falta el slot de acciones.

## 6. Tareas de migración por feature

Tamaño: **S** hasta 4 páginas o cambios mecánicos; **M** de 5 a 15 páginas; **L** más de 15 páginas o con decisiones de layout. Orden sugerido: primero `core/layout`, después las features con más rutas afectadas.

| # | Feature | Tareas | Páginas | Tamaño |
| --- | --- | --- | --- | --- |
| 1 | `core/layout` | Crear `app-page` (sección 4.2) con spec; pasar `--shell-pad-*` a tokens; documentar `40rem` como breakpoint de página en `AGENTS.md`/`docs/design/SKILL.md`; abrir el issue de la sección 5 y referenciarlo en el TODO. | - | M |
| 2 | `courses` | Quitar el `padding` y el `<main>` de `.cohort-main-body`; quitar el padding propio de `participants`, `invitations`, `attendance-layout`, `grades`, `settings/ai`; `<h1>` de las hijas de la comisión a `GenericTitle [level]="2"` (6 páginas) y `<h2>` nativos a `GenericTitle` (8); los "Volver" de `section-settings`, `section-detail` y `grades` a `GenericBackLink [link]`; anchos `80rem`/`76rem` a `wide`; reemplazar 618 literales de espaciado (36 tokens hoy); tarjetas CSS de `cohort-settings`, `cohort-general`, `section-detail` a `GenericSectionCard`. | 19 | L |
| 3 | `course-calibration` | 12 páginas ya siguen el patrón (`section.page`, `var(--space-4)`, `64rem`): pasar `<h2>` a `GenericTitle [level]="2"`, `GenericBackLink [href]` a `[link]` y `56rem` a `narrow`. Buen piloto para `app-page`. | 12 | M |
| 4 | `challenges` | Padding propio en 10 páginas (`1.5rem`, `24px`, `var(--space-4) var(--space-5)`); `<main>` en `generator`, `draft-review`, `attempt-review`, `practical-review`; 6 "Volver" propios; `GenericBackLink [href]` en 3; `<h1>` nativo en 5 páginas de prácticos y editor; anchos `60rem`, `72rem`, `80rem`, `1400px`, `48rem`; 608 literales. Mantener `attempt-page` como excepción documentada (usa márgenes negativos para pantalla completa, `attempt-page.component.ts:601-603`) o pasarlo a `data-shell-mode="fullbleed"`. | 24 | L |
| 5 | `marketplace` | Quitar `padding: var(--space-5)` del `:host` en 9 páginas de gestión; `<h1>` a `GenericTitle` en 7; los 6 `<a class="back">` a `GenericBackLink [link]` y borrar los comentarios `ui-kit#104`; anchos `50rem`/`55rem` a `narrow`/`form`. Ya usa tokens (284 contra 16). | 15 | M |
| 6 | `admin` | Decidir el `h1` del backoffice (sección 4.1) y aplicarlo a las 19 páginas que arrancan en nivel 2 y a las 6 con título oculto; quitar el padding propio en 8 páginas (`1.5rem` en 6); `<main>` en `notification-triggers`; 3 `<a class="back">` (`parameter-history`, `user-create`, `user-role`) y el botón "← Temas" de `ingestion`; 444 literales (108 tokens); tarjetas CSS de `ai-consumption` y `kpi-dashboard`. | 29 | L |
| 7 | `ia-governance` | Quitar `padding: 1.5rem` y `<main>` en las 2 páginas; `<h1>` a `GenericTitle`; `.alert-card`/`.calibration-card` a `GenericCard`; 31 literales. | 2 | S |
| 8 | `roadmap` | Quitar el padding de `.rm-page` y del `:host` en `avatar`, `badges`, `inventory`; `group-progress` (`1.5rem`); 4 "Volver" propios; `<h1>`/`<h2>` nativos en 5 páginas. `worlds`, `hex-world` y `course-map` quedan como `width="full"`. | 10 | M |
| 9 | `auth` | Unificar `AuthStage`, `AuthShell`, `main.auth-page` y las tarjetas de `account-pending`/`accept-terms` en un solo layout (fuera del shell, ancho único); `<h1>` de `verify-2fa` a `GenericTitle`. | 17 | M |
| 10 | `onboarding` | Las 4 páginas: un solo contenedor (`form` o `narrow`) en lugar de `.onboarding-step` (`38rem`), `500px` y `600px`; `<h2>` a `GenericTitle`; tarjetas CSS a `GenericCard`; 27 literales. | 4 | S |
| 11 | `profile` | `active-sessions`: quitar `var(--space-3) 1rem 4rem`; `profile` y `public-profile`: `<h2>`/nivel 3 a nivel 1 y ancho `narrow`. | 4 | S |
| 12 | `notifications`, `ai-tutor`, `surveys` | Quitar `padding: 1.5rem` del `:host` (3 páginas); `<h2>` a `GenericTitle`; `.item-card` a `GenericCard`. | 4 | S |
| 13 | `dashboard`, `ranking`, `accounting`, `harbor` | `dashboard`: gap `1.5rem` a token; `ranking`: gap `1.25rem` y ancho `wide`; `accounting`: quitar el padding del `:host` y `85rem` a `wide`; `harbor`: el "Volver" con `←` a `GenericBackLink [link]`. | 4 | S |

Verificación sugerida por PR de migración: `npm run ui:review -- <feature>` (reglas UI-003, UI-051 y UI-071) y bajar el baseline de `npm run check:tokens:update` cuando corresponda.
