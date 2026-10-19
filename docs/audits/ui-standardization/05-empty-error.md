# 05. Estados vacío y de error

Auditoría de cómo la aplicación muestra "no hay datos", "no hay resultados para estos filtros" y "algo falló". Agrupada según el mapa de pantallas [`00-screen-map.md`](./00-screen-map.md).

- Base analizada: worktree `wt-ui-audit` (`develop`). `@2026-p4-fe/ui` declarado como `^0.10.0` (`package.json:38`); la API se verificó en `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` de la versión 0.10.0 instalada.
- Alcance: `src/app/features/**` y `src/app/core/layout/**`, más el manejo global de errores en `src/app/core/interceptors/auth.interceptor.ts`, `src/app/core/error-handling/global-error-handler.ts`, `src/app/core/http/http-generic.service.ts` y `src/app/core/models/problem-details.model.ts`, porque deciden si un error llega como toast o en la página.
- Análisis estático (lectura y grep, con un script de conteo). No se ejecutó la app ni los tests. Todas las rutas son relativas a la raíz del repo.
- Reglas del proyecto consultadas: `AGENTS.md:158` y `AGENTS.md:207` (reusar `GenericEmptyState` para vacío y error), `docs/skills/list-views/SKILL.md:86-88` (vacío, filtrado y error), `docs/skills/ui-review/rules.md:74` y `:87-89` (H-03: error de carga en callout `danger`, falla puntual en toast), `docs/skills/accessibility/SKILL.md:40` y `:100` (regiones vivas y copia en voseo desde `core/i18n`), `docs/skills/nielsen-heuristics/SKILL.md:22` (heurística 9).

## API del kit relevante (0.10.0, verificada)

| Componente | Inputs | Proyección | Comportamiento | Archivo:línea |
| --- | --- | --- | --- | --- |
| `GenericEmptyState` | `title: string`, `description: string` | solo `[icon]` y `[action]`; no hay slot por defecto | caja punteada; el título se dibuja como `<b>` dentro del mismo `<p>` que la descripción; sin `role`, sin tono | `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts:1857-1866`; plantilla en `node_modules/@2026-p4-fe/ui/fesm2022/2026-p4-fe-ui.mjs:4450` |
| `GenericCallout` | `density: 'comfortable' \| 'compact'`, `tone: 'info' \| 'success' \| 'warning' \| 'danger'` (acepta los legacy `cyan`, `gold`, `green`, `red`, `neutral`), `title?: string`, `live: boolean` (por defecto `true`) | contenido por defecto y `[action]` | `role="alert"` si `tone` es `danger` y `role="status"` en otro caso; sin título por defecto | `2026-p4-fe-ui.d.ts:803-805`, `:1868-1889`; `2026-p4-fe-ui.mjs:4480-4490` |
| `ToastService` + `<generic-toast />` | `show(message, { tone, duration })` | no aplica | cola global; el proyecto lo envuelve en `src/app/core/services/toast.service.ts:20-56` (`error()` dura 8000 ms, `:45-47`) y el outlet está en `src/app/app.component.ts:13` | `2026-p4-fe-ui.d.ts:848-883`, `:895-907` |

No existe en el kit un componente de estado de error ni un input de tono o de reintento en `GenericEmptyState`. `AGENTS.md:158` lo reconoce y manda reusar `GenericEmptyState` para los dos casos.

## 1. Resumen

**Se encontraron 20 formas distintas de resolver los tres estados**, más 5 tratamientos distintos para 403/404:

| Estado | Variantes | Cuál es la más común |
| --- | --- | --- |
| Vacío | 6: (1) `GenericEmptyState` con título y descripción; (2) `GenericEmptyState` con solo descripción o solo título (21 usos); (3) `GenericEmptyState` con la acción fuera del slot `[action]` (3); (4) `<p>`/`<div>` propio con clase `*empty*` (37); (5) `GenericCallout tone="info"` usado como vacío (5); (6) clase `tpi-empty` del kit escrita a mano (1) | (1): 237 `<generic-empty-state>` en 140 archivos; 230 con `title`, 223 con `description`, 82 con `[action]`, 7 con `[icon]` |
| Vacío por filtro | 4: (1) `GenericEmptyState` propio del filtrado con "Limpiar filtros"; (2) igual pero sin acción; (3) el mismo `GenericEmptyState` del vacío con texto condicional; (4) no se distingue del vacío | (1) y (2) casi empatan: 12 y 13 pantallas. 19 pantallas con filtros no distinguen |
| Error de carga | 6: (1) `GenericEmptyState`; (2) `GenericCallout tone="danger"`; (3) `GenericCallout tone="red"` (nombre legacy de `danger`); (4) `GenericCallout tone="warning"`; (5) un wrapper local por feature (`app-accounting-load-error`, `app-consumption-state`, `app-manage-forbidden-state`); (6) marcado propio | Sobre 121 ramas `@if` de error de carga: `GenericEmptyState` 42, callout `danger` 35, `red` 22, `warning` 10, dinámico 1, propio 4, otros 7 |
| Botón "Reintentar" | 4 ubicaciones: slot `[action]` de `GenericEmptyState` (50), slot por defecto de `GenericCallout` (96), slot `[action]` de `GenericCallout` (18), fuera de todo componente del kit (25) | Dentro del callout, en el slot por defecto. Variante `ghost` en 147 de 189 botones y tamaño `sm` en 167 |

**Estándar propuesto** (detalle y snippets en la sección 4):

- **Vacío**: `GenericEmptyState` con `title` y `description` desde i18n, y `[action]` solo cuando hay un próximo paso. Es la forma usada en el 97 % de los vacíos con componente del kit.
- **Vacío por filtro**: un `GenericEmptyState` distinto del vacío, con texto propio y un `GenericButton` `ghost` `sm` "Limpiar filtros" en `[action]`. Lo pide `docs/skills/list-views/SKILL.md:87` y es el único que deja salir al usuario sin buscar el control del filtro.
- **Error de carga sin datos que mostrar**: `GenericEmptyState` con texto de error, dentro de un contenedor `role="alert"`, y `GenericButton` `ghost` `sm` "Reintentar" en `[action]` que llama a `resource.reload()`. Motivo: lo exige `AGENTS.md:158` y `:207` (que tiene prioridad sobre las skills, `docs/design/SKILL.md:115`), lo repite `list-views` (`:88`) y es la forma exacta más repetida para errores de carga (42 de 121) y la que casi siempre trae reintento (41 de 42, contra 40 de 57 en los callouts `danger`/`red`).
- **Error parcial** (falla una sección o un refresco y la pantalla sigue mostrando datos): `GenericCallout` `danger` (o `warning` si se muestran datos viejos) con "Reintentar" en `[action]`, junto a lo que falló. Así se respeta también H-03 (`docs/skills/ui-review/rules.md:74`).
- **Falla de una acción puntual** (guardar, borrar): un solo toast `danger`, el del interceptor; el componente no agrega otro.
- **403 / 404**: `GenericEmptyState` con el texto acordado de `errors.byType.<slug>` y un enlace de salida (`a genericButton action`), sin "Reintentar".

**Los 3 desvíos principales** (sección 3):

1. **El error de carga se resuelve con dos componentes y tres tonos**: 39 pantallas mezclan `GenericEmptyState` y `GenericCallout` para errores, y los callouts de error usan `danger`, `red` (83 usos legacy en 51 archivos) o `warning`. El usuario ve el mismo problema con aspecto distinto según la pantalla.
2. **Toast y error en la página a la vez en las cargas**: `HttpGenericService.resource()` no marca `SKIP_ERROR_TOAST` (`src/app/core/http/http-generic.service.ts:66-83`), así que todo `problem+json` que no esté en `INLINE_HANDLED` (`src/app/core/interceptors/auth.interceptor.ts:24-81`), por ejemplo `resource-not-found` o `service-unavailable` después del reintento automático, dispara un toast (`:190`, `:209`) además del bloque de error de la pantalla. Solo 25 archivos de `features/` piden silenciarlo. En cambio, una caída de red (sin cuerpo `problem+json`) no genera toast (`:127-129`): red, 403 y 404 terminan tratados distinto sin que la pantalla lo decida.
3. **Texto fuera de i18n y claves duplicadas**: 19 pantallas tienen texto de vacío o error escrito en la plantilla (26 `GenericEmptyState` con `title`/`description` literal, más de 30 títulos de callout literales, "Reintentar" literal en 17 archivos y 13 líneas de toast literal). En i18n hay 79 claves `retry` (75 dicen "Reintentar") y 7 claves `unexpected`; no existe una clave común.

Hallazgo puntual de corrección rápida: en `/admin/notification-triggers` el botón "Crear el primer disparador" está en un `<div class="empty-actions">` sin el atributo `action`, y como `GenericEmptyState` no tiene slot por defecto, el botón no se proyecta (`src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:90-94`).

## 2. Matriz por funcionalidad

### Leyenda

- **Vacío**: componente y primera clave i18n del estado vacío (página y componentes hijos hasta 5 niveles). "y N más" indica otros vacíos en la misma pantalla. "clave i18n dinámica" = el texto sale de `| t` sobre una clave calculada. "texto literal" = `title`/`description` escritos a mano.
- **Vacío por filtro**: `GenericEmptyState + limpiar filtros`, `GenericEmptyState sin acción`, `no distingue` (la pantalla tiene filtros según el mapa 00 pero no hay un estado propio para "sin resultados"), `n/a` (sin filtros).
- **Error (componente)**: lo que se muestra cuando falla algo en la pantalla. `GenericCallout danger` incluye `tone="red"`. `propio` = marcado sin componente del kit (`alert alert-danger`, `notice-error`, `<p role="alert">`, etc.).
- **Reintentar**: solo para errores de carga (rama `@if` sobre `.error()`, `loadError`, `failure()`, etc.). `parcial (a/b)` = a de b ramas de error de carga ofrecen reintento. `n/a (reenvío del formulario o acción)` = los errores de la pantalla son de envío o de acción y se reintentan repitiendo la acción.
- **Desvío del estándar**: `vacío propio xN`, `error propio xN`, `filtro sin vacío propio`, `error de carga sin reintentar xN`, `texto fuera de i18n xN`, `tono legacy xN` (`tone="red"` u otro nombre previo a 0.5.0), `error con 2 componentes` (la misma pantalla usa `GenericEmptyState` y `GenericCallout` para errores).
- **Archivo:línea**: primeras evidencias. Las celdas se generaron con un escaneo estático y se revisaron a mano por muestreo; las filas corregidas a mano lo dicen en la columna de desvío.

### 2.1 Acceso público y autenticación (`auth`, `courses/attendance-scan`)

| Pantalla | Vacío (componente + texto) | Vacío por filtro | Error (componente) | Reintentar | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/login` | - | n/a | GenericCallout danger | n/a (reenvío del formulario o acción) | - | `src/app/features/auth/pages/login-page/login-page.component.html:51` |
| `/verify-code` | - | n/a | GenericCallout danger | n/a (reenvío del formulario o acción) | - | `src/app/features/auth/pages/verify-2fa-page/verify-2fa-page.component.html:66` |
| `/staff-invitation` | - | n/a | GenericCallout danger | no | error de carga sin reintentar x1 (términos) | `src/app/features/auth/ui/terms-acceptance/terms-acceptance.component.html:4` |
| `/register` | - | n/a | GenericCallout danger + propio | no | error propio x3 (`alert alert-danger`); error de carga sin reintentar x1 | `src/app/features/auth/pages/register-page/register-page.component.html:115`, `src/app/features/auth/ui/terms-acceptance/terms-acceptance.component.html:4` |
| `/register/confirmation` | - | n/a | n/a | n/a | - | `src/app/features/auth/pages/register-confirmation-page/register-confirmation-page.component.ts` |
| `/resend-activation` | - | n/a | propio | n/a (reenvío del formulario o acción) | error propio x1 (sin `role`) | `src/app/features/auth/pages/resend-activation-page/resend-activation-page.component.html:24` |
| `/forgot-password` | - | n/a | GenericCallout danger | n/a (reenvío del formulario o acción) | título del callout literal | `src/app/features/auth/pages/forgot-password-page/forgot-password-page.component.html:43` |
| `/activate` | - | n/a | propio | n/a (reenvío del formulario o acción) | error propio x1 (`notice-error`) | `src/app/features/auth/pages/activate-page/activate-page.component.html:15` |
| `/reset` | - | n/a | GenericCallout danger | n/a (reenvío del formulario o acción) | título del callout literal | `src/app/features/auth/pages/reset-password-page/reset-password-page.component.html:66` |
| `/invitation` | - | n/a | propio | n/a (reenvío del formulario o acción) | error propio x1 (`notice-error`) | `src/app/features/auth/pages/invitation-page/invitation-page.component.html:50` |
| `/invitation/register` | - | n/a | GenericCallout danger + propio | no | error propio x2; error de carga sin reintentar x1 | `src/app/features/auth/pages/invitation-register-page/invitation-register-page.component.html:114`, `src/app/features/auth/ui/terms-acceptance/terms-acceptance.component.html:4` |
| `/invitation/verify` | - | n/a | propio | n/a (reenvío del formulario o acción) | error propio x1 (`<div class="alert">`) | `src/app/features/auth/pages/invitation-verify-page/invitation-verify-page.component.ts:53` |
| `/invitation/redeem` | - | n/a | propio | n/a (reenvío del formulario o acción) | error propio x1 (`<div class="alert">`) | `src/app/features/auth/pages/invitation-redeem-page/invitation-redeem-page.component.ts:49` |
| `/secondary-email` | - | n/a | propio | n/a (reenvío del formulario o acción) | error propio x1 (`notice-error`) | `src/app/features/auth/pages/secondary-email-page/secondary-email-page.component.html:11` |
| `/account-pending` | - | n/a | n/a | n/a | - | `src/app/features/auth/pages/account-pending-page/account-pending-page.component.ts` |
| `/change-password` | - | n/a | GenericCallout danger | n/a (reenvío del formulario o acción) | título del callout literal | `src/app/features/auth/ui/change-password-form/change-password-form.component.html:65` |
| `/accept-terms` | - | n/a | GenericCallout danger | no | error de carga sin reintentar x1 | `src/app/features/auth/pages/accept-terms-page/accept-terms-page.component.html:16`, `src/app/features/auth/ui/terms-acceptance/terms-acceptance.component.html:4` |
| `/attendance/scan` | - | n/a | n/a | n/a | - | `src/app/features/courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts` |

### 2.2 Onboarding (`onboarding`)

| Pantalla | Vacío (componente + texto) | Vacío por filtro | Error (componente) | Reintentar | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/onboarding/github` | - | n/a | propio | n/a (reenvío del formulario o acción) | error propio x1 (`alert alert-danger`) | `src/app/features/onboarding/pages/github-link-page/github-link-page.component.html:22` |
| `/onboarding/github/callback` | - | n/a | n/a | sí (texto literal) | "Reintentar"/"Reintentando…" literal | `src/app/features/onboarding/pages/git-link-callback-page/git-link-callback-page.component.html:5` |
| `/vinculacion/callback` | - | n/a | n/a | sí (texto literal) | igual que `/onboarding/github/callback` | `src/app/features/onboarding/pages/git-link-callback-page/git-link-callback-page.component.ts` |
| `/onboarding/avatar` | - | n/a | n/a | n/a | - | `src/app/features/onboarding/pages/avatar-selection-page/avatar-selection-page.component.ts` |
| `/onboarding/tour` | - | n/a | n/a | n/a | - | `src/app/features/onboarding/pages/guided-tour-page/guided-tour-page.component.ts` |

### 2.3 Inicio (`dashboard`)

| Pantalla | Vacío (componente + texto) | Vacío por filtro | Error (componente) | Reintentar | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/dashboard` | GenericEmptyState (`dashboard.emptyTitle`) y 2 más | GenericEmptyState sin acción | GenericCallout danger | sí | vacío por filtro sin "Limpiar filtros" | `src/app/features/dashboard/pages/dashboard-page/dashboard-page.component.ts:70`, `src/app/features/dashboard/ui/home-timeline/home-timeline.component.ts:89` |

### 2.4 Cursos y comisiones (`courses`, `course-calibration`)

| Pantalla | Vacío (componente + texto) | Vacío por filtro | Error (componente) | Reintentar | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/courses` | GenericEmptyState (`courses.student.emptyTitle`) | mismo GenericEmptyState con texto condicional | GenericCallout danger | parcial (listado sí; panel de grupos externos no) | vacío propio x3; error de carga sin reintentar x1; tono legacy x1 (fila revisada a mano) | `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:105`, `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:241` |
| `/courses/access-denied` | - | n/a | propio (página 403 con `<h1>`, `GenericIcon` y `GenericButton`) | n/a | 403 propio; botón `variant="cyan"` legacy (fila revisada a mano) | `src/app/features/courses/pages/access-denied-page/access-denied-page.component.ts:26-38` |
| `/courses/:cohortId (layout)` | - | n/a | GenericCallout danger + propio | sí | error propio x3; tono legacy x4; "Reintentar" dentro de un `div.error-actions` propio en el slot por defecto | `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:74`, `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:76` |
| `/courses/:cohortId/general` | GenericEmptyState (`courses.general.emptyTitle`) | no distingue | GenericCallout danger + propio | sí | vacío propio x2; filtro sin vacío propio; error propio x2; tono legacy x6 | `src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts:224`, `src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts:232` |
| `/courses/:cohortId/general/sections/:sectionId/settings` | GenericEmptyState (`courses.resourcesEditor.emptyTitle`) | n/a | GenericCallout danger | parcial (1/2) | vacío propio x1; error de carga sin reintentar x1 (solo ofrece "Cerrar"); tono legacy x7 | `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:185`, `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:126` |
| `/courses/:cohortId/sections/:sectionId` | propio (`<p>`/`<div>` con clase) | no distingue | GenericCallout danger + propio | sí | vacío propio x2; filtro sin vacío propio; error propio x1; tono legacy x3 | `src/app/features/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts:106`, `src/app/features/courses/pages/cohort-general-page/section-resources-container.component.html:2` |
| `/courses/:cohortId/participants` | GenericEmptyState (clave i18n dinámica) | GenericEmptyState sin acción | GenericEmptyState + GenericCallout danger + propio | sí | vacío propio x1; error propio x1; tono legacy x3; error con 2 componentes | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:176`, `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:155` |
| `/courses/:cohortId/invitations` | mismo GenericEmptyState con texto condicional | mismo GenericEmptyState con texto condicional | GenericCallout danger | sí | tono legacy x1; acción del vacío fuera del slot `[action]` (fila revisada a mano) | `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:116`, `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:130` |
| `/courses/:cohortId/attendance (layout)` | - | n/a | GenericCallout danger | n/a (reenvío del formulario o acción) | - | `src/app/features/courses/pages/attendance/attendance-layout-page/attendance-layout-page.component.ts:73` |
| `/courses/:cohortId/attendance` | - | n/a | GenericCallout danger | n/a (reenvío del formulario o acción) | - | `src/app/features/courses/pages/attendance/attendance-start-page/attendance-start-page.component.ts:74` |
| `/courses/:cohortId/attendance/manual` | GenericEmptyState (`courses.attendance.manual.noClassTitle`) | n/a | GenericCallout danger | sí | - | `src/app/features/courses/pages/attendance/attendance-manual-page/attendance-manual-page.component.ts:79`, `src/app/features/courses/pages/attendance/attendance-manual-page/attendance-manual-page.component.ts:90` |
| `/courses/:cohortId/attendance/qr/:classId` | GenericEmptyState (`courses.attendance.qr.alerts.emptyTitle`) y 1 más | no distingue | GenericEmptyState | no | filtro sin vacío propio; error de carga sin reintentar x1; la misma rama junta error y "no existe" (`detail.error() \|\| !detail.value()`) | `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:87-95`, `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:189` |
| `/courses/:cohortId/attendance/history` | GenericEmptyState (`courses.attendance.history.alerts.emptyTitle`) y 1 más | GenericEmptyState sin acción | GenericCallout danger | sí | vacío propio x1 | `src/app/features/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:104`, `src/app/features/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:228` |
| `/courses/:cohortId/attendance/settings` | - | n/a | GenericCallout con tono dinámico (`danger`/`success`) | n/a | sin estado de error de carga en página | `src/app/features/courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts:99` |
| `/courses/:cohortId/grades` | GenericEmptyState (clave i18n dinámica) | n/a | n/a | n/a | placeholder "próximamente" | `src/app/features/courses/pages/cohort-submodule-page/cohort-submodule-page.component.ts:19` |
| `/courses/:cohortId/groups` | GenericEmptyState (`courses.groups.emptyTitle`) y 2 más | no distingue | GenericEmptyState + GenericCallout danger | sí | filtro sin vacío propio; tono legacy x3; error con 2 componentes | `src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:100`, `src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:92` |
| `/courses/:cohortId/settings/ai` | GenericEmptyState (clave i18n dinámica) | n/a | GenericEmptyState + GenericCallout danger + propio | sí | error propio x1; error con 2 componentes | `src/app/features/admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component.html:59`, `src/app/features/admin/slices/09-llm-providers/ui/llm-provider-drawer/llm-provider-drawer.component.html:150` |
| `/courses/:cohortId/settings` | propio (`<p>`/`<div>` con clase) | n/a | GenericEmptyState + GenericCallout danger + propio | parcial | vacío propio x4; error propio x1; error de carga sin reintentar x1; tono legacy x14; error con 2 componentes | `src/app/features/courses/ui/cohort-parameters-editor/cohort-parameters-editor.component.ts:89`, `src/app/features/notifications/ui/external-groups-panel/external-groups-panel.component.ts:33` |
| `/courses/:cohortId/settings/calibration` | GenericEmptyState (`courses.calibration.groups.empty`) y 3 más | n/a | GenericEmptyState + GenericCallout danger | sí | error con 2 componentes | `src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:166`, `src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:8` |
| `/courses/:cohortId/settings/calibration/history` | GenericEmptyState (`courses.calibration.history.emptyTitle`) | GenericEmptyState sin acción | GenericEmptyState | sí | - | `src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:24`, `src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:61` |
| `/courses/:cohortId/settings/calibration/assignments` | GenericEmptyState (`courses.calibration.assignments.emptyTitle`) y 1 más | n/a | GenericCallout warning | sí | error de carga en tono `warning` (fila revisada a mano) | `src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:41`, `src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:48` |
| `/courses/:cohortId/settings/calibration/skills` | - | GenericEmptyState sin acción | GenericEmptyState | sí | - | `src/app/features/course-calibration/pages/skill-catalog-page/skill-catalog-page.component.html:20`, `src/app/features/course-calibration/pages/skill-catalog-page/skill-catalog-page.component.html:29` |
| `/courses/:cohortId/settings/calibration/presets` | - | GenericEmptyState + limpiar filtros | GenericEmptyState | sí | - | `src/app/features/course-calibration/pages/presets-page/presets-page.component.html:20`, `src/app/features/course-calibration/pages/presets-page/presets-page.component.html:29` |
| `/courses/:cohortId/settings/calibration/rubric-packs` | GenericEmptyState (`courses.calibration.packs.empty`) | n/a | GenericEmptyState + GenericCallout danger | sí | error con 2 componentes | `src/app/features/course-calibration/pages/rubric-packs-page/rubric-packs-page.component.html:40`, `src/app/features/course-calibration/pages/rubric-packs-page/rubric-packs-page.component.html:30` |
| `/courses/:cohortId/settings/calibration/rubric-packs/:versionId` | - | n/a | GenericEmptyState + GenericCallout danger | sí | error con 2 componentes | `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:21`, `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:39` |
| `/courses/:cohortId/settings/calibration/shadow-runs` | GenericEmptyState (`courses.calibration.shadow.empty`) | n/a | GenericEmptyState + GenericCallout danger | sí | error con 2 componentes | `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.html:92`, `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.html:68` |
| `/courses/:cohortId/settings/calibration/runs/:runId` | - | n/a | GenericEmptyState | sí | - | `src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:19` |
| `/courses/:cohortId/settings/calibration/rubrics/:versionId` | - | n/a | GenericEmptyState + GenericCallout danger | sí | error con 2 componentes | `src/app/features/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.html:22`, `src/app/features/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.html:167` |
| `/courses/:cohortId/settings/calibration/golden-sets/:versionId` | GenericEmptyState (`courses.calibration.goldenSetEditor.emptyTitle`) | n/a | GenericEmptyState + GenericCallout danger | parcial (1/3) | error de carga sin reintentar x2; error con 2 componentes | `src/app/features/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.html:142`, `src/app/features/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.html:27` |
| `/courses/:cohortId/settings/calibration/golden-sets/:versionId/cases/:caseId` | - | n/a | GenericEmptyState + GenericCallout danger | sí | error con 2 componentes | `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html:24`, `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html:191` |
| `/courses/:courseId/trades/:tradeItemId` | GenericEmptyState (`marketplace.misc.offerPage.unavailableTitle`) | n/a | GenericCallout danger + propio | sí | error propio x2 | `src/app/features/marketplace/pages/offer-detail-page/offer-detail-page.component.ts:57`, `src/app/features/marketplace/pages/offer-detail-page/offer-detail-page.component.ts:79` |

### 2.5 Desafíos e intentos (`challenges`)

| Pantalla | Vacío (componente + texto) | Vacío por filtro | Error (componente) | Reintentar | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/challenges` | GenericEmptyState (`teacherCatalog.tracking.empty`) | mismo GenericEmptyState con texto condicional + limpiar filtros | GenericEmptyState + GenericCallout danger + propio | sí | error propio x1; error con 2 componentes | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:173`, `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:183` |
| `/challenges/new` | - | n/a | GenericEmptyState + GenericCallout danger + propio | n/a (reenvío del formulario o acción) | error propio x1; error con 2 componentes | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:27`, `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:48` |
| `/challenges/library` | - | GenericEmptyState + limpiar búsqueda | GenericCallout danger | sí (botón fuera del callout) | "Reintentar" fuera del slot `[action]` | `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:55-60`, `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:138` |
| `/challenges/marketplace` | GenericEmptyState (`challengeMarketplace.preview.noQuestions`) | GenericEmptyState sin acción | GenericEmptyState + GenericCallout danger + propio | sí | error propio x1; error con 2 componentes | `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:119`, `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:314` |
| `/challenges/:challengeId/edit` | - | n/a | GenericEmptyState + GenericCallout danger + propio | n/a (reenvío del formulario o acción) | igual que `/challenges/new` | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.ts` |
| `/challenges/:challengeId/view` | - | n/a | GenericEmptyState + GenericCallout danger + propio | n/a (reenvío del formulario o acción) | igual que `/challenges/new` | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.ts` |
| `/challenges/:challengeId/tracking` | GenericEmptyState (`submissionTracking.empty`) | n/a | GenericCallout danger | sí | - | `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:43`, `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:181` |
| `/challenges/:challengeId/attempts` | GenericEmptyState (`studentAttempts.noCoursesAssignedTitle`) y 2 más | no distingue | GenericCallout danger dentro de `div.error-container` | no | vacío propio x3 (`div.empty-container`); filtro sin vacío propio; error de carga sin reintentar x1 (fila revisada a mano) | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:105-109`, `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:113` |
| `/challenges/:challengeId/courses/:courseId/attempts` | GenericEmptyState (`studentAttempts.noCoursesAssignedTitle`) y 2 más | no distingue | GenericCallout danger | no | igual que `/challenges/:challengeId/attempts` | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.ts` |
| `/challenges/courses/:courseId/challenges/:challengeId/attempts` | GenericEmptyState (`studentAttempts.noCoursesAssignedTitle`) y 2 más | no distingue | GenericCallout danger | no | igual que `/challenges/:challengeId/attempts` | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.ts` |
| `/challenges/:challengeId` | - | n/a | GenericEmptyState + GenericCallout danger + propio | n/a (reenvío del formulario o acción) | error propio x1; error con 2 componentes | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:34`, `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:50` |
| `/challenges/practical/attempts/:attemptId` | - | n/a | GenericCallout danger | parcial (1/2) | error de carga sin reintentar x1; tono legacy x2 | `src/app/features/challenges/practical-challenges/pages/attempt-launch-page/attempt-launch-page.component.ts:135`, `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:116` |
| `/challenges/practical/attempts/:intentoId/evidence` | GenericEmptyState (`evidencePanel.states.empty.title`) y 2 más | n/a | GenericEmptyState + GenericCallout danger | sí | vacío propio x2 (`summary__empty`, `timeline__empty`); error con 2 componentes | `src/app/features/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-panel-page.component.ts:99`, `src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts:357` |
| `/challenges/practical/sokoban/:challengeId` | GenericEmptyState (`sokoban.notConfigured.title`) y 1 más | n/a | GenericCallout danger + propio | sí | error propio x2; texto fuera de i18n x1 | `src/app/features/challenges/practical-challenges/pages/sokoban-play-page/sokoban-play-page.component.html:14`, `src/app/features/challenges/practical-challenges/pages/sokoban-play-page/sokoban-play-page.component.html:38` |
| `/challenges/practical/edit/:challengeId` | GenericEmptyState (`autoGrading.emptyTitle`) y 2 más | n/a | GenericEmptyState + GenericCallout danger + propio | sí | vacío propio x1; error propio x2; texto fuera de i18n x1; tono legacy x3; error con 2 componentes | `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:193`, `src/app/features/challenges/practical-challenges/auto-grading/pages/auto-grading-page/auto-grading-page.component.html:48` |
| `/challenges/practical/setup/:challengeId` | GenericEmptyState (`contentPage.noFilesTitle`) y 3 más | n/a | GenericEmptyState + GenericCallout danger + propio | sí | error propio x1; texto fuera de i18n x1; error con 2 componentes | `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:480`, `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:745` |
| `/challenges/theoretical/bank` | - | GenericEmptyState + limpiar búsqueda | GenericCallout danger | sí | tono legacy x2 | `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:192`, `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:199` |
| `/challenges/theoretical/generator` | GenericEmptyState (`theoretical.generator.cohortsEmpty`) y 2 más | n/a | GenericEmptyState + GenericCallout danger | sí | error con 2 componentes | `src/app/features/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:121`, `src/app/features/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:175` |
| `/challenges/theoretical/generator/:cohortId/requests/:requestId` | - | GenericEmptyState sin acción | GenericEmptyState + GenericCallout danger | sí | error con 2 componentes | `src/app/features/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:110`, `src/app/features/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:259` |
| `/challenges/theoretical/questions/new` | - | n/a | GenericCallout danger | n/a (reenvío del formulario o acción) | tono legacy x2 | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:42` |
| `/challenges/theoretical/questions/:itemId/edit` | - | n/a | GenericCallout danger | n/a (reenvío del formulario o acción) | igual que `/challenges/theoretical/questions/new` | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.ts` |
| `/challenges/theoretical/quizzes` | GenericEmptyState (`myQuizzes.emptyTitle`) | n/a | GenericCallout danger | sí | tono legacy x1 | `src/app/features/challenges/theoretical-challenges/pages/my-quizzes-page/my-quizzes-page.component.ts:56`, `src/app/features/challenges/theoretical-challenges/pages/my-quizzes-page/my-quizzes-page.component.ts:63` |
| `/challenges/theoretical/authoring/:challengeId` | GenericEmptyState (`myQuiz.empty.title`) y 1 más | GenericEmptyState + limpiar filtros | GenericCallout danger + propio | sí | error propio x2 | `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:93`, `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:44` |
| `/challenges/theoretical/attempts/:attemptId` | - | n/a | GenericCallout danger | no | error de carga sin reintentar x1; tono legacy x4 | `src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:328-331` |
| `/challenges/theoretical/attempts/:attemptId/review` | - | n/a | GenericCallout danger | n/a (reenvío del formulario o acción) | tono legacy x3 | `src/app/features/challenges/theoretical-challenges/pages/attempt-review-page/attempt-review-page.component.ts:126` |
| `/challenges/theoretical/corrections` | GenericEmptyState (`manualCorrection.emptyTitle`) y 1 más | n/a | GenericEmptyState + GenericCallout danger | sí | vacío propio x1; tono legacy x3; error con 2 componentes | `src/app/features/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:201`, `src/app/features/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:324` |
| `/challenges/theoretical/quizzes/:contentId/preview` | - | n/a | GenericCallout danger | no | error de carga sin reintentar x1; tono legacy x1; título y cuerpo literales; 403 y 404 en un mismo texto ("no existe o no es tuyo") | `src/app/features/challenges/theoretical-challenges/pages/quiz-preview-page/quiz-preview-page.component.ts:39-42` |
| `/attempts` | GenericEmptyState (`myAttempts.outOfRangeTitle`) | GenericEmptyState + limpiar filtros | GenericEmptyState | sí | - | `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:53`, `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:71` |
| `/attempts/:attemptId/review` | GenericEmptyState (`practicalReview.states.unavailable.title`) y 2 más | n/a | GenericEmptyState + GenericCallout danger | n/a (reenvío del formulario o acción) | error con 2 componentes | `src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:58`, `src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:155` |

### 2.6 Economía y marketplace (`accounting`, `marketplace`)

| Pantalla | Vacío (componente + texto) | Vacío por filtro | Error (componente) | Reintentar | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/accounting` | GenericEmptyState (`accounting.page.noCoursesTitle`) | GenericEmptyState + limpiar filtros | `app-accounting-load-error` (GenericEmptyState) + propio | sí | vacío propio x1; error propio x1; wrapper local en lugar de uno compartido | `src/app/features/accounting/ui/accounting-load-error/accounting-load-error.component.ts:39-46`, `src/app/features/accounting/ui/wallet-movements/wallet-movements.component.html:110` |
| `/accounting/inventory` | GenericEmptyState (`accounting.page.noCoursesTitle`) | GenericEmptyState + limpiar filtros | `app-accounting-load-error` + propio | sí | igual que `/accounting` | `src/app/features/accounting/pages/accounting-page/accounting-page.component.ts` |
| `/marketplace (modo gestión)` | GenericEmptyState (`marketplace.misc.list.noCoursesTitle`) y 2 más | n/a | GenericEmptyState | sí | - | `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts:140`, `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts:150` |
| `/marketplace (modo entrar)` | GenericEmptyState (`marketplace.misc.list.noCoursesTitle`) y 2 más | n/a | GenericEmptyState | sí | igual que `/marketplace (modo gestión)` | `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts` |
| `/marketplace/course/:courseId` | GenericEmptyState (`marketplace.catalog.chooseCourseTitle`) y 1 más | GenericEmptyState + limpiar filtros | GenericEmptyState + GenericCallout danger + propio | sí | error propio x2; error con 2 componentes; vista previa con clase `tpi-empty` a mano | `src/app/features/marketplace/pages/market-dashboard-page/market-dashboard-page.component.ts:46`, `src/app/features/marketplace/ui/offer-preview/offer-preview.component.ts:155` |
| `/marketplace/course/:courseId/catalog` | GenericEmptyState (`marketplace.catalog.chooseCourseTitle`) y 1 más | GenericEmptyState + limpiar filtros (solo `description`, con `[icon]`) | GenericEmptyState + GenericCallout danger + propio | n/a (reenvío del formulario o acción) | error propio x2; error con 2 componentes | `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:384`, `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:402` |
| `/marketplace/course/:courseId/offers/:offerId` | GenericEmptyState (`marketplace.misc.offerPage.unavailableTitle`) | n/a | GenericCallout danger + propio | sí | igual que `/courses/:courseId/trades/:tradeItemId` | `src/app/features/marketplace/pages/offer-detail-page/offer-detail-page.component.ts` |
| `/marketplace/course/:courseId/orders` | GenericEmptyState (`marketplace.purchases.unavailableTitle`) y 1 más | GenericEmptyState sin acción | GenericEmptyState | sí | - | `src/app/features/marketplace/pages/student-orders-page/student-orders-page.component.ts:122`, `src/app/features/marketplace/pages/student-orders-page/student-orders-page.component.ts:257` |
| `/marketplace/course/:courseId/inventory` | GenericEmptyState (`marketplace.misc.inventory.unavailableTitle`) y 1 más | n/a | GenericEmptyState | sí | - | `src/app/features/marketplace/pages/course-inventory-page/course-inventory-page.component.ts:45`, `src/app/features/marketplace/pages/course-inventory-page/course-inventory-page.component.ts:65` |
| `/marketplace/course/:courseId/auctions` | GenericEmptyState (clave i18n dinámica) | n/a | n/a | n/a | placeholder "próximamente" | `src/app/features/marketplace/pages/course-market-coming-soon-page/course-market-coming-soon-page.component.ts:30` |
| `/marketplace/course/:courseId/goals` | GenericEmptyState (clave i18n dinámica) | n/a | n/a | n/a | igual que `/marketplace/course/:courseId/auctions` | `src/app/features/marketplace/pages/course-market-coming-soon-page/course-market-coming-soon-page.component.ts` |
| `/marketplace/course/:courseId/chests` | GenericEmptyState (clave i18n dinámica) | n/a | n/a | n/a | igual que `/marketplace/course/:courseId/auctions` | `src/app/features/marketplace/pages/course-market-coming-soon-page/course-market-coming-soon-page.component.ts` |
| `/marketplace/manage` | GenericEmptyState (`marketplace.misc.list.noCoursesTitle`) y 2 más | n/a | GenericEmptyState | sí | igual que `/marketplace (modo gestión)` | `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts` |
| `/marketplace/manage/:courseId` | GenericEmptyState (`marketplace.manage.emptyTitle`) | GenericEmptyState + limpiar filtros | `app-manage-forbidden-state` (403) + GenericCallout danger | n/a (reenvío del formulario o acción) | error con 2 componentes | `src/app/features/marketplace/ui/manage-forbidden-state/manage-forbidden-state.component.ts:19`, `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:239` |
| `/marketplace/manage/:courseId/publish` | propio (`<p>`/`<div>` con clase) | n/a | `app-manage-forbidden-state` + GenericCallout danger + propio | n/a (reenvío del formulario o acción) | vacío propio x1; error propio x1; error con 2 componentes | `src/app/features/marketplace/ui/manage-forbidden-state/manage-forbidden-state.component.ts:19`, `src/app/features/marketplace/pages/publish-offer-page/publish-offer-page.component.ts:70` |
| `/marketplace/manage/:courseId/edit/:offerId` | GenericEmptyState (`marketplace.manage.offerNotFoundTitle`) | n/a | `app-manage-forbidden-state` + GenericCallout danger + propio | sí | vacío propio x1; error propio x1; error con 2 componentes | `src/app/features/marketplace/pages/edit-offer-page/edit-offer-page.component.ts:74`, `src/app/features/marketplace/pages/edit-offer-page/edit-offer-page.component.ts:115` |
| `/marketplace/manage/:courseId/sales` | - | no distingue | `app-manage-forbidden-state` + GenericCallout danger | n/a (reenvío del formulario o acción) | filtro sin vacío propio; error con 2 componentes | `src/app/features/marketplace/ui/manage-forbidden-state/manage-forbidden-state.component.ts:19`, `src/app/features/marketplace/pages/sales-summary-page/sales-summary-page.component.ts:98` |
| `/marketplace/manage/:courseId/goals` | GenericEmptyState (`marketplace.goals.manage.emptyTitle`) | GenericEmptyState + limpiar filtros | `app-manage-forbidden-state` + GenericCallout danger | n/a (reenvío del formulario o acción) | error con 2 componentes | `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:148`, `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:156` |
| `/marketplace/manage/:courseId/goals/publish` | - | n/a | `app-manage-forbidden-state` + GenericCallout danger | n/a (reenvío del formulario o acción) | error con 2 componentes | `src/app/features/marketplace/ui/manage-forbidden-state/manage-forbidden-state.component.ts:19`, `src/app/features/marketplace/pages/publish-goal-page/publish-goal-page.component.ts:70` |
| `/marketplace/manage/:courseId/goals/:goalId` | GenericEmptyState (`marketplace.goals.manage.detail.noContributors`) y 1 más | n/a | `app-manage-forbidden-state` + GenericCallout danger | n/a (reenvío del formulario o acción) | error con 2 componentes | `src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:124`, `src/app/features/marketplace/ui/goal-contributors-table/goal-contributors-table.component.ts:44` |
| `/marketplace/manage/:courseId/goals/:goalId/edit` | - | n/a | `app-manage-forbidden-state` + GenericCallout danger | sí | error con 2 componentes | `src/app/features/marketplace/pages/edit-goal-page/edit-goal-page.component.ts:71`, `src/app/features/marketplace/pages/edit-goal-page/edit-goal-page.component.ts:131` |

### 2.7 Roadmap, mundos y gamificación (`roadmap`, `harbor`, `ranking`)

| Pantalla | Vacío (componente + texto) | Vacío por filtro | Error (componente) | Reintentar | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/roadmap (layout)` | - | n/a | n/a | n/a | - | `src/app/features/roadmap/pages/roadmap-shell/roadmap-shell.component.ts` |
| `/roadmap/teacher` | GenericEmptyState (`teacherHome.emptyTitle`) | n/a | n/a | n/a | - | `src/app/features/roadmap/pages/teacher-home-page/teacher-home-page.component.html:85` |
| `/roadmap/teacher/course/:id (layout)` | - | n/a | GenericCallout danger + propio | n/a (reenvío del formulario o acción) | error propio x2 | `src/app/features/roadmap/embeds/course-status/roadmap-course-status.component.ts:27` |
| `/roadmap/teacher/course/:id/map` | propio (`<li class="empty">`, `dropdown-empty`) | no distingue | GenericEmptyState | n/a (reenvío del formulario o acción) | vacío propio x1; filtro sin vacío propio | `src/app/features/roadmap/embeds/section-nodes/roadmap-section-nodes.component.html:134`, `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:199` |
| `/roadmap/teacher/progress/:id` | GenericEmptyState (`groupProgress.noGroupsTitle`) y 1 más | n/a | GenericEmptyState | sí | - | `src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts:85`, `src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts:94` |
| `/roadmap/student/avatar` | - | n/a | n/a | n/a | - | `src/app/features/roadmap/pages/avatar-editor-page/avatar-editor-page.component.ts` |
| `/roadmap/play/:id` | GenericEmptyState (`worldsPage.no3d`) | n/a | GenericEmptyState | n/a (reenvío del formulario o acción) | - | `src/app/features/roadmap/pages/worlds-page/worlds-page.component.ts:136`, `src/app/features/roadmap/pages/worlds-page/worlds-page.component.ts:164` |
| `/roadmap/play/:id/:sectionId` | GenericEmptyState (`hexWorld.unitLockedTitle`) y 1 más | n/a | GenericEmptyState + GenericCallout danger + propio | parcial (1/2) | error propio x2; error de carga sin reintentar x1 (detalle del nodo); error con 2 componentes | `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:303-306`, `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:8` |
| `/roadmap/student/play/:sectionId` | GenericEmptyState (`hexWorld.unitLockedTitle`) y 1 más | n/a | GenericEmptyState + GenericCallout danger + propio | parcial (1/2) | igual que `/roadmap/play/:id/:sectionId` | `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.ts` |
| `/roadmap/badges/:id` | GenericEmptyState (`badges.catalog.emptyTitle`) y 1 más | n/a | GenericEmptyState + GenericCallout danger | sí | error con 2 componentes | `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:33`, `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:154` |
| `/roadmap/student/inventory` | GenericEmptyState (`inventoryRm.emptyTitle`) | n/a | GenericCallout danger | n/a (reenvío del formulario o acción) | clave `inventoryRm.retry` en minúscula ("volver a intentar") | `src/app/features/roadmap/pages/my-inventory-page/my-inventory-page.component.html:11`, `src/app/features/roadmap/ui/inventory-hud/inventory-hud.component.html:38` |
| `/harbor` | GenericEmptyState (`courses.harbor.sidebar.emptyTitle`) | n/a | GenericCallout danger + propio | n/a (reenvío del formulario o acción) | error propio x1 | `src/app/features/harbor/pages/harbor-page/harbor-page.component.ts:118`, `src/app/features/harbor/ui/harbor-course-sidebar/harbor-course-sidebar.component.ts:121` |
| `/harbor/:cohortId` | GenericEmptyState (`courses.harbor.sidebar.emptyTitle`) | n/a | GenericCallout danger + propio | n/a (reenvío del formulario o acción) | igual que `/harbor` | `src/app/features/harbor/pages/harbor-page/harbor-page.component.ts` |
| `/ranking` | GenericEmptyState (`ranking.picker.emptyTitle`) y 1 más | n/a | GenericEmptyState | sí | - | `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:40`, `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:49` |
| `/ranking/:courseId` | GenericEmptyState (`ranking.picker.emptyTitle`) y 1 más | n/a | GenericEmptyState | sí | igual que `/ranking` | `src/app/features/ranking/pages/ranking-page/ranking-page.component.ts` |

### 2.8 Social, tutor IA y encuestas (`notifications`, `chat`, `ai-tutor`, `surveys`)

| Pantalla | Vacío (componente + texto) | Vacío por filtro | Error (componente) | Reintentar | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/notifications` | GenericEmptyState (`notifications.empty.title`) | GenericEmptyState + limpiar filtros | GenericEmptyState + propio | sí | error propio x1; tono legacy x1 | `src/app/features/notifications/pages/notifications-page/notifications-page.component.html:42`, `src/app/features/notifications/pages/notifications-page/notifications-page.component.html:62` |
| `/ai-tutor` | GenericEmptyState (texto literal) | n/a | GenericCallout danger | sí | texto fuera de i18n x2 (título "Error", cuerpo y "Reintentar"); tono legacy x1 | `src/app/features/ai-tutor/pages/ai-chat-page/ai-chat-page.component.ts:26-30`, `src/app/features/ai-tutor/pages/ai-chat-page/ai-chat-page.component.ts:33` |
| `/ai-tutor/:challengeId/chat` | GenericEmptyState (texto literal) | n/a | GenericCallout danger | sí | igual que `/ai-tutor` | `src/app/features/ai-tutor/pages/ai-chat-page/ai-chat-page.component.ts` |
| `/surveys` | GenericEmptyState (texto literal) | n/a | GenericCallout danger | sí | texto fuera de i18n x2 (mismo andamiaje que `/ai-tutor`); tono legacy x1 | `src/app/features/surveys/pages/survey-list-page/survey-list-page.component.ts:22-26`, `src/app/features/surveys/pages/survey-list-page/survey-list-page.component.ts:29` |
| `/surveys/:surveyId` | - | n/a | n/a | n/a | - | `src/app/features/surveys/pages/survey-respond-page/survey-respond-page.component.ts` |

### 2.9 Perfil (`profile`)

| Pantalla | Vacío (componente + texto) | Vacío por filtro | Error (componente) | Reintentar | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/profile` | GenericEmptyState (`myTermsHistory.empty`) y 3 más | no distingue (panel de alumnos con búsqueda) | GenericEmptyState + GenericCallout danger + propio | parcial (1/6) | vacío propio x3; filtro sin vacío propio; error propio x8; error de carga sin reintentar x5 (historial de términos, términos próximos); texto fuera de i18n x1 (`linked-providers`); error con 2 componentes; error de historial de accesos con "Reintentar" fuera del componente | `src/app/features/profile/pages/profile-page/profile-page.component.html:445`, `src/app/features/auth/ui/my-terms-history/my-terms-history.component.html:4` |
| `/profile/sessions` | GenericEmptyState (`profile.sessions.emptyTitle`) | n/a | GenericCallout danger | sí | - | `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.html:34`, `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.html:41` |
| `/profile/public/:id` | - | n/a | propio (`GenericCard` con texto) | n/a | 404 resuelto con `GenericCard` y texto literal "No encontramos este perfil." | `src/app/features/profile/pages/public-profile-page/public-profile-page.component.html:145-147` |
| `/profile/whitelist-request` | - | n/a | n/a | n/a | - | `src/app/features/profile/pages/whitelist-request-page/whitelist-request-page.component.ts` |

### 2.10 Backoffice y gobierno de IA (`admin`, `ia-governance`)

| Pantalla | Vacío (componente + texto) | Vacío por filtro | Error (componente) | Reintentar | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/admin/ia-governance/alerts` | GenericEmptyState (texto literal) | no distingue | GenericCallout danger + propio | sí | filtro sin vacío propio; error propio x1; texto fuera de i18n (títulos de callout y "Reintentar"); tono legacy x2 | `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:80-89`, `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:96` |
| `/admin/ia-governance/calibration/:courseId` | GenericEmptyState (texto literal) | n/a | GenericCallout danger | sí | texto fuera de i18n; tono legacy x2; 403 en callout "Consola restringida" | `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:85`, `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:101` |
| `/admin/notification-triggers` | GenericEmptyState (texto literal) | n/a | GenericCallout danger + propio | sí | **botón del vacío descartado** (sin `action`); error propio x3; texto fuera de i18n; tono legacy x4 | `src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:90-94`, `src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:72-85` |
| `/admin (layout)` | - | n/a | `app-admin-error-banner` (GenericCallout por notificación) | n/a | "Descartar" y `aria-label` literales | `src/app/features/admin/slices/08-resilience-error-api/ui/admin-error-banner.component.ts:27`, `src/app/features/admin/slices/08-resilience-error-api/ui/admin-error-banner.component.ts:39-41` |
| `/admin` | GenericEmptyState (`admin.backoffice.home.riskChart.emptyTitle`) y 2 más | n/a | GenericEmptyState | sí | vacío propio x1; GenericEmptyState de error sin `title` | `src/app/features/admin/slices/07-admin-dashboard-shell/admin-dashboard-home.component.html:156`, `src/app/features/admin/slices/07-admin-dashboard-shell/admin-dashboard-home.component.html:334` |
| `/admin/parameters/:key/history` | GenericCallout info como vacío | n/a | GenericCallout danger | sí | vacío con callout `info` y título literal "Sin historial"; título "Error" y "Reintentar" literales | `src/app/features/admin/slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component.html:20-23`, `src/app/features/admin/slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component.html:27` |
| `/admin/parameters` | - | no distingue | GenericCallout danger + propio | sí | filtro sin vacío propio; error propio x1 (`div.error-state`) | `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html:30`, `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html:36` |
| `/admin/settings` | - | n/a | GenericEmptyState + GenericCallout danger | sí | error con 2 componentes | `src/app/features/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.html:70`, `src/app/features/admin/slices/18-system-settings/ui/system-settings-form/system-settings-form.component.html:125` |
| `/admin/audit` | GenericEmptyState (`admin.backoffice.audit.table.emptyTitle`) | no distingue | GenericCallout danger | sí (solo si `retryable`) | filtro sin vacío propio; título y "Reintentar" literales (fila revisada a mano) | `src/app/features/admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component.html:44-50`, `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-table/admin-audit-table.component.ts:61` |
| `/admin/llm/providers` | GenericEmptyState (clave i18n dinámica) | n/a | GenericEmptyState + GenericCallout danger | sí | error con 2 componentes | `src/app/features/admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component.html:59`, `src/app/features/admin/slices/09-llm-providers/ui/llm-provider-drawer/llm-provider-drawer.component.html:150` |
| `/admin/llm/models` | - | n/a | GenericEmptyState + GenericCallout danger + propio | sí | error propio x1; error con 2 componentes | `src/app/features/admin/slices/10-llm-models/pages/llm-functions-panel/llm-functions-panel.component.html:36`, `src/app/features/admin/slices/10-llm-models/ui/llm-course-setup-drawer/llm-course-setup-drawer.component.html:57` |
| `/admin/llm/golden-set/cases` | GenericEmptyState (texto literal) | n/a | n/a | n/a | placeholder con texto literal | `src/app/features/admin/slices/08-resilience-error-api/ui/admin-route-placeholder.component.ts:19` |
| `/admin/llm/golden-set/profile` | GenericEmptyState (`admin.calibration.profile.emptyTitle`) | n/a | GenericCallout con tono dinámico | no | error de carga sin reintentar x1 | `src/app/features/admin/slices/12-golden-set-profile/pages/golden-set-profile-page/golden-set-profile-page.component.html:9`, `src/app/features/admin/slices/12-golden-set-profile/pages/golden-set-profile-page/golden-set-profile-page.component.html:28` |
| `/admin/llm/golden-set/runs` | GenericEmptyState (`admin.calibration.runs.emptyTitle`) | n/a | GenericCallout danger | sí | - | `src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:14`, `src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:53` |
| `/admin/llm/golden-set/governance` | GenericEmptyState (`admin.calibrationGovernance.audit.emptyTitle`) y 1 más | no distingue | GenericCallout danger | n/a (reenvío del formulario o acción) | filtro sin vacío propio | `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:52`, `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:58` |
| `/admin/ai-consumption` | GenericEmptyState (clave i18n dinámica) | no distingue | `app-consumption-state` (GenericEmptyState en `role="alert"`) | sí (bloqueado mientras corre `retryAfterSeconds`) | filtro sin vacío propio; wrapper local | `src/app/features/admin/slices/17-ai-consumption/ui/consumption-state/consumption-state.component.ts:59-80`, `src/app/features/admin/slices/17-ai-consumption/ui/consumption-state/consumption-state.component.ts:89` |
| `/admin/ai-consumption/providers` | GenericEmptyState (clave i18n dinámica) | no distingue | `app-consumption-state` + GenericCallout danger | sí | filtro sin vacío propio; error con 2 componentes | `src/app/features/admin/slices/17-ai-consumption/ui/consumption-state/consumption-state.component.ts:60`, `src/app/features/admin/slices/17-ai-consumption/ui/provider-funds-drawer/provider-funds-drawer.component.ts:88` |
| `/admin/ai-consumption/domains/:domain` | GenericEmptyState (clave i18n dinámica) | n/a | `app-consumption-state` | sí | vacío propio x1 | `src/app/features/admin/slices/17-ai-consumption/pages/domain-detail-page/domain-detail-page.component.ts:51`, `src/app/features/admin/slices/17-ai-consumption/ui/domain-cost-share-chart/domain-cost-share-chart.component.ts:76` |
| `/admin/ai-consumption/domains` | GenericEmptyState (clave i18n dinámica) | no distingue | `app-consumption-state` | sí | vacío propio x1; filtro sin vacío propio | `src/app/features/admin/slices/17-ai-consumption/ui/consumption-state/consumption-state.component.ts:89`, `src/app/features/admin/slices/17-ai-consumption/ui/domain-models-table/domain-models-table.component.ts:83` |
| `/admin/ai-consumption/timeseries` | GenericEmptyState (clave i18n dinámica) | no distingue | `app-consumption-state` | sí | filtro sin vacío propio | `src/app/features/admin/slices/17-ai-consumption/ui/consumption-state/consumption-state.component.ts:60`, `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.html:63` |
| `/admin/ai-consumption/users` | GenericEmptyState (clave i18n dinámica) | no distingue | `app-consumption-state` + propio | sí | vacío propio x2 (`pools-empty`); filtro sin vacío propio; error propio x1 | `src/app/features/admin/slices/17-ai-consumption/ui/consumption-state/consumption-state.component.ts:60`, `src/app/features/admin/slices/17-ai-consumption/ui/course-pools/course-pools.component.ts:26` |
| `/admin/ingestion` | GenericEmptyState (texto literal) y 1 más | n/a | GenericCallout danger | sí | texto fuera de i18n x4 (títulos "Error", cuerpos y "Reintentar") | `src/app/features/admin/slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component.ts:97-100`, `src/app/features/admin/slices/06-ingestion-monitor/ui/ingestion-events-table/ingestion-events-table.component.ts:53` |
| `/admin/reports/teacher` | GenericEmptyState (texto literal) y 2 más | GenericEmptyState sin acción | GenericCallout danger | sí | vacío propio x1; texto fuera de i18n x4; `title=""` como parche de contraste ya innecesario | `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:44-52`, `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:37` |
| `/admin/reports/teacher/:courseId` | GenericEmptyState (texto literal) y 2 más | GenericEmptyState sin acción | GenericCallout danger | sí | igual que `/admin/reports/teacher` | `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.ts` |
| `/admin/reports/kpis` | GenericEmptyState (texto literal) | no distingue | GenericCallout danger | sí | vacío propio x1; filtro sin vacío propio; texto fuera de i18n; 4 toasts de error literales | `src/app/features/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.html:60`, `src/app/features/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.ts:229` |
| `/admin/reports/builder` | GenericEmptyState (texto literal) y 1 más | n/a | GenericCallout danger + propio | sí | vacío propio x1; error propio x2; texto fuera de i18n x5; "Reintentar" fuera del callout | `src/app/features/admin/slices/15-report-builder/pages/report-builder-page/report-builder-page.component.html:21-24`, `src/app/features/admin/slices/15-report-builder/ui/report-config-form/report-config-form.component.html:22-30` |
| `/admin/alerts` | GenericEmptyState (texto literal) y 2 más | GenericEmptyState sin acción (texto literal "Sin resultados") | GenericCallout danger | n/a (reenvío del formulario o acción) | texto fuera de i18n x3; tono legacy x1 | `src/app/features/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html:2`, `src/app/features/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html:30` |
| `/admin/legal/terms` | GenericEmptyState (`admin.legalTerms.noDrafts`, solo `description`) y 1 más | n/a | GenericCallout danger | no | error de carga sin reintentar x1 | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:33-34`, `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:45` |
| `/admin/users` | GenericEmptyState (texto literal) | GenericEmptyState + limpiar filtros (texto literal) | GenericCallout danger | sí | texto fuera de i18n (vacío, filtro, error y "Reintentar") | `src/app/features/admin/pages/users-list-page/users-list-page.component.html:55-58`, `src/app/features/admin/pages/users-list-page/users-list-page.component.html:90-104` |
| `/admin/users/new` | - | n/a | propio | n/a (reenvío del formulario o acción) | error propio x1 (`alert alert-danger`) | `src/app/features/admin/pages/user-create-page/user-create-page.component.html:80` |
| `/admin/users/:id/role` | - | n/a | propio | n/a (reenvío del formulario o acción) | error propio x1 (`alert alert-danger`) | `src/app/features/admin/pages/user-role-page/user-role-page.component.html:50` |
| `/admin/whitelist` | GenericEmptyState (texto literal) y 1 más | GenericEmptyState sin acción | GenericCallout danger | sí | texto fuera de i18n (vacíos, títulos de error, "Reintentar" y 5 toasts) | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:151-160`, `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:212-216` |

### 2.11 Shell de la aplicación (`core/layout`)

Los componentes de `core/layout` no tienen estados vacíos ni de error propios (grep de `empty`, `error`, `retry` en `src/app/core/layout/**`). Los que muestran estos estados son componentes de `features/` montados en el shell:

| Componente | Dónde se monta | Vacío | Vacío por filtro | Error | Reintentar | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `NotificationBellComponent` | `src/app/core/layout/topbar/topbar.component.html` | GenericEmptyState (`notifications.empty.title`) | GenericEmptyState + "Limpiar filtros" fuera del slot `[action]` | propio `<p class="bell-error" role="alert">` | no | error propio; acción fuera del slot | `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:51`, `:58-69` |
| `ChatPanelPageComponent` (lista) | `src/app/core/layout/topbar/topbar.component.html:26` | GenericEmptyState (clave dinámica) | n/a | GenericCallout danger | sí, en `[action]` con `variant="secondary"` | - | `src/app/features/chat/ui/chat-panel-list/chat-panel-list.component.html:27-32` |
| `ProfessorAppealsInboxComponent` | panel de chat | - | n/a | GenericCallout `red` con título y cuerpo literales; 403 como callout "Acceso Denegado (BR-01)" | sí (literal) | texto fuera de i18n; tono legacy | `src/app/features/chat/pages/professor-appeals-inbox/professor-appeals-inbox.component.ts:79`, `:102-114` |
| `TermsNoticeBannerComponent` | `src/app/core/layout/main-layout/main-layout.component.ts:66` | - | n/a | propio `<p class="error">` sin `role` | n/a (acción) | error propio, no se anuncia | `src/app/features/auth/ui/terms-notice-banner/terms-notice-banner.component.html:16` |

### 2.12 Componentes sin ruta (código muerto según el mapa 00, sección 5)

| Componente | Desvío | Archivo:línea |
| --- | --- | --- |
| `ChatDeskComponent` | vacíos como `<p class="rail__empty">` con texto literal; error de apertura 403 como toast literal | `src/app/features/chat/pages/chat-desk/chat-desk.component.ts:137`, `:146`, `:533-537` |
| `CohortRosterPageComponent` | acciones del vacío fuera del slot `[action]` | `src/app/features/courses/pages/cohort-roster-page/cohort-roster-page.component.ts:108` |
| `CourseParametersEditorComponent` | `GenericCallout tone="info"` como vacío | `src/app/features/admin/slices/19-course-parameters/pages/course-parameters-editor/course-parameters-editor.component.ts:129` |

## 3. Desvíos ordenados por impacto

Ordenados por cantidad de pantallas afectadas y por si el usuario lo nota.

| # | Desvío | Pantallas afectadas | Lo ve el usuario | Evidencia |
| --- | --- | --- | --- | --- |
| 1 | Error de carga resuelto con dos componentes (`GenericEmptyState` / `GenericCallout`) y tres tonos (`danger`, `red`, `warning`). En 121 ramas de error de carga: `GenericEmptyState` 42, `danger` 35, `red` 22, `warning` 10. | 39 pantallas mezclan ambos componentes; 21 usan solo `GenericEmptyState` y 56 solo callout | Sí: el mismo fallo es una caja punteada gris en una pantalla y un aviso rojo con `role="alert"` en otra | `src/app/features/course-calibration/pages/rubric-packs-page/rubric-packs-page.component.html:30`, `:40`; `src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:41` (`warning`) |
| 2 | Toast más error en página para la misma carga. `resource()` no pide `SKIP_ERROR_TOAST`, así que el interceptor muestra toast para todo `problem+json` fuera de `INLINE_HANDLED` (incluye `resource-not-found`, `challenge-not-found`, `attempt-not-found` y `service-unavailable` tras el reintento). Una caída de red no da toast porque no hay cuerpo `problem+json`. | Toda pantalla que carga con `httpResource`/`resource()` (88 archivos con 202 usos) salvo las de los 25 archivos que silencian el toast | Sí: aviso duplicado en 404/503; en red, solo el de la página | `src/app/core/http/http-generic.service.ts:66-83`; `src/app/core/interceptors/auth.interceptor.ts:24-81`, `:127-129`, `:187-205`, `:207-211` |
| 3 | Vacío por filtro: 19 pantallas con filtros no distinguen "sin datos" de "sin resultados"; de las 25 que sí, 13 no ofrecen "Limpiar filtros" y 4 reutilizan el mismo `GenericEmptyState` con texto condicional. | 19 + 13 | Sí: el usuario no sabe si hay datos ni cómo volver | `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-table/admin-audit-table.component.ts:61`; `src/app/features/dashboard/ui/home-timeline/home-timeline.component.ts:89`; `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:241-247` |
| 4 | Texto fuera de i18n: 26 `GenericEmptyState` con `title`/`description` literal, más de 30 títulos de callout literales, "Reintentar" literal en 17 archivos y 13 líneas de toast de error literal. Rompe `AGENTS.md:161-163` y el cambio de idioma. | 19 pantallas (todo el backoffice de `admin`, `ia-governance`, `ai-tutor`, `surveys`, `/profile/public/:id`) | Sí: quedan en español con la app en inglés | `src/app/features/admin/pages/users-list-page/users-list-page.component.html:90-104`; `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.ts:251-255`; `src/app/features/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.ts:229` |
| 5 | Marcado propio para errores (`alert alert-danger`, `notice-error`, `bell-error`, `error-container`, `<p role="alert">`), 62 apariciones. Duplica `GenericCallout`. | 44 pantallas, concentradas en `auth` (todas las de formulario) y `admin` | Sí: estilos y anuncio por lector distintos (algunos sin `role`) | `src/app/features/auth/pages/register-page/register-page.component.html:115`; `src/app/features/auth/pages/resend-activation-page/resend-activation-page.component.html:24`; `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:51` |
| 6 | Tono legacy `tone="red"` (deprecado desde 0.5.0, `2026-p4-fe-ui.d.ts:804-805`): 83 usos en 51 archivos, sobre todo `courses` (18 archivos) y `challenges` (15). | 25 pantallas | No (se dibuja igual que `danger`) | `src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts:224`; `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:74` |
| 7 | Error de carga sin "Reintentar" (verificado a mano): el usuario solo puede recargar el navegador. | 16 pantallas | Sí | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:34`; `src/app/features/auth/ui/terms-history/terms-history.component.html:5`; `src/app/features/auth/ui/my-terms-history/my-terms-history.component.html:4`; `src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:329`; `src/app/features/challenges/theoretical-challenges/pages/quiz-preview-page/quiz-preview-page.component.ts:40`; `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:106`; `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:88`; `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:185`; `src/app/features/notifications/ui/external-groups-panel/external-groups-panel.component.ts:33`; `src/app/features/profile/pages/profile-page/profile-page.component.html:445`; `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:304` |
| 8 | 403 y 404 resueltos de cinco formas: página propia (`access-denied-page`), `GenericEmptyState` (`manage-forbidden-state`), callout literal ("Acceso Denegado (BR-01)", "Consola restringida"), toast (`chat-desk`) y `GenericCard` ("No encontramos este perfil."). Además 72 de las 108 pantallas que cargan datos no miran el tipo de error y muestran el mismo mensaje para red, 403, 404 y 500; hay 16 clasificadores de error locales y solo 3 reutilizan `errors.byType`. | 8 pantallas con 403/404 explícito; 72 sin distinción | Sí | `src/app/features/courses/pages/access-denied-page/access-denied-page.component.ts:26-38`; `src/app/features/marketplace/ui/manage-forbidden-state/manage-forbidden-state.component.ts:19`; `src/app/features/chat/pages/professor-appeals-inbox/professor-appeals-inbox.component.ts:79`; `src/app/features/profile/pages/public-profile-page/public-profile-page.component.html:145-147`; reuso de `errors.byType` solo en `src/app/features/accounting/data-access/accounting-error.ts:210`, `src/app/features/auth/data-access/invitation-errors.ts:8`, `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.ts:392` |
| 9 | "Reintentar" en 4 ubicaciones (slot `[action]` de `GenericEmptyState` 50, slot por defecto de `GenericCallout` 96, slot `[action]` de `GenericCallout` 18, fuera 25), 3 variantes (`ghost` 147, `secondary` 33, `primary` 6) y 79 claves `retry` repetidas por feature (75 dicen "Reintentar"; otras: "Volver a consultar", "Estimar de nuevo", "volver a intentar", "Intentarlo de nuevo" con emoji en `src/assets/i18n/es.json:11673`). | Todas las pantallas con reintento (aprox. 90) | Sí (posición y peso visual distintos) | `src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts:224-229`; `src/app/features/admin/pages/users-list-page/users-list-page.component.html:57`; `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:58` |
| 10 | Vacío con marcado propio (37 `class="*empty*"`), `GenericCallout tone="info"` usado como vacío (5) y la clase del kit `tpi-empty` escrita a mano (1). | 12 pantallas | Sí (se ve distinto del vacío del kit) | `src/app/features/profile/pages/profile-students-panel/profile-students-panel.component.ts:110`; `src/app/features/admin/slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component.html:27`; `src/app/features/marketplace/ui/offer-preview/offer-preview.component.ts:155` |
| 11 | Wrappers locales que resuelven lo mismo con APIs distintas: `app-accounting-load-error` (copia por tipo, reintento por tipo, referencia `requestId`), `app-consumption-state` (carga, error, vacío y bloqueo por `retryAfterSeconds`) y `app-manage-forbidden-state` (403). | 16 pantallas (accounting 2, ai-consumption 6, marketplace manage 8) | No directamente | `src/app/features/accounting/ui/accounting-load-error/accounting-load-error.component.ts:36-57`; `src/app/features/admin/slices/17-ai-consumption/ui/consumption-state/consumption-state.component.ts:50-95`; `src/app/features/marketplace/ui/manage-forbidden-state/manage-forbidden-state.component.ts:15-26` |
| 12 | Acción del vacío fuera del slot `[action]` (botón debajo de la caja en lugar de dentro). | 3 (invitaciones, campana, roster sin ruta) | Sí | `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:130`; `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:62-69`; `src/app/features/courses/pages/cohort-roster-page/cohort-roster-page.component.ts:108` |
| 13 | Contenido del `GenericEmptyState` descartado: un hijo sin `action` ni `icon` no se proyecta porque el componente no tiene slot por defecto (`2026-p4-fe-ui.d.ts:1863`). | 1 (`/admin/notification-triggers`) | Sí: falta el botón "Crear el primer disparador" | `src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:90-94` |
| 14 | `GenericEmptyState` de error envuelto en `role="alert"`/`role="status"` a mano en unos sitios y sin región viva en el resto: el lector de pantalla no anuncia la mayoría de los errores dibujados con `GenericEmptyState`. | 34 de 42 ramas de error con `GenericEmptyState` no tienen `role` ni `aria-live` a 3 líneas o menos | Sí, para usuarios de lector de pantalla | `src/app/features/admin/slices/17-ai-consumption/ui/consumption-state/consumption-state.component.ts:59`; `src/app/features/profile/pages/access-history-panel/access-history-panel.component.ts:83` |
| 15 | `title=""` en callouts como parche de contraste: el comentario dice que el título por defecto es "Error", pero en 0.10.0 `title` no tiene valor por defecto. | 6 callouts en `admin` | No | `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:44-46`; `node_modules/@2026-p4-fe/ui/fesm2022/2026-p4-fe-ui.mjs:4480` |

### Cómo se tratan red, 403 y 404 hoy

| Caso | Interceptor | Toast | Página | Archivo:línea |
| --- | --- | --- | --- | --- |
| Red caída (sin cuerpo `problem+json`) | relanza el error sin tocarlo | no | lo que haga la pantalla; casi siempre el mensaje genérico de carga | `src/app/core/interceptors/auth.interceptor.ts:127-129` |
| 401 (`not-authenticated`, `session-closed`, `session-superseded`) | limpia la sesión y navega a `/login?reason=<slug>` | no | `/login` | `src/app/core/interceptors/auth.interceptor.ts:135-151` |
| 403 `access-denied` / `invalid-audience` | `INLINE_HANDLED` | no | debe mostrarlo la pantalla; 72 pantallas no lo distinguen | `src/app/core/interceptors/auth.interceptor.ts:41-42` |
| 404 `route-not-found` | `INLINE_HANDLED` | no | igual que 403 | `src/app/core/interceptors/auth.interceptor.ts:43` |
| 404 `resource-not-found`, `challenge-not-found`, `attempt-not-found` | rama `default` | sí, con el texto acordado | además el error de la pantalla | `src/app/core/interceptors/auth.interceptor.ts:207-211`; textos en `src/app/core/models/problem-details.model.ts:151`, `:158-159` |
| 503 `service-unavailable` | reintenta una vez tras `Retry-After`, después toast | sí | además el error de la pantalla | `src/app/core/interceptors/auth.interceptor.ts:187-205` |
| Error de render o no HTTP | `GlobalErrorHandler` | sí, `errors.unexpected`, como mucho uno cada 2 s | no | `src/app/core/error-handling/global-error-handler.ts:48-58` |

## 4. Propuesta de estándar

Un patrón por estado. Todos los textos salen de `core/i18n` (`| t` en plantilla, `I18nPort` en código). Se propone agregar un bloque común en `src/assets/i18n/{es,en}.json`, bajo `common` (hoy solo tiene `pagination`), para dejar de repetir 79 claves `retry`:

```json
"common": {
  "states": {
    "retry": "Reintentar",
    "clearFilters": "Limpiar filtros",
    "filtered": { "title": "Nada coincide con los filtros", "description": "Probá con otra búsqueda o quitá algún filtro." },
    "loadError": { "title": "No pudimos cargar esta sección", "description": "Probá de nuevo en unos segundos." },
    "network": { "description": "Revisá tu conexión y volvé a intentar." },
    "back": "Volver"
  }
}
```

Los textos de 403/404 ya existen y se reutilizan: `errors.byType.access-denied`, `errors.byType.invalid-audience`, `errors.byType.route-not-found` y `errors.byType.resource-not-found` (`src/assets/i18n/es.json:39-94`, generados desde `src/app/core/models/problem-details.model.ts:106-109`).

| Estado | Componente | Inputs / valores por defecto | Acción | Notas |
| --- | --- | --- | --- | --- |
| Vacío | `GenericEmptyState` | `title` y `description` siempre desde i18n; `[icon]` opcional | `GenericButton` `variant="primary"` `size="sm"` en `[action]`, solo si el usuario puede crear o tiene un próximo paso; si no, sin acción | Nunca `<p class="empty">` ni `GenericCallout info` |
| Vacío por filtro | `GenericEmptyState` en una rama propia (no el mismo con texto condicional) | `common.states.filtered.*` o una clave propia del dominio con el mismo sentido | `GenericButton` `variant="ghost"` `size="sm"` `common.states.clearFilters` en `[action]` | La rama se evalúa después de "hay datos pero el filtro no deja ninguno" |
| Error de carga sin datos (la región no puede mostrar nada) | `GenericEmptyState` dentro de `<div role="alert">` | `title` = `common.states.loadError.title` o el del dominio; `description` = mensaje del `ApiError` (`errors.byType`) o `common.states.network.description` si no hay cuerpo | `GenericButton` `variant="ghost"` `size="sm"` `common.states.retry` en `[action]`, que llama a `resource.reload()` | Cumple `AGENTS.md:158`. Mientras exista el issue del kit (sección 5), el `role="alert"` lo pone el contenedor |
| Error parcial (falla una sección o un refresco y siguen visibles otros datos) | `GenericCallout` | `tone="danger"`; `tone="warning"` si se muestran datos anteriores; `density="compact"` dentro de paneles; `title` desde i18n | `GenericButton` `variant="ghost"` `size="sm"` en `[action]` | Nunca `tone="red"`; el botón va en `[action]`, no en el contenido |
| 403 / 404 | `GenericEmptyState` (sin `role="alert"`: no es un fallo transitorio) | `title`/`description` desde `errors.byType.<slug>` | `<a genericButton action variant="secondary" size="sm" [routerLink]>` a la pantalla anterior | Sin "Reintentar" |
| Falla de una acción puntual | toast `danger` del interceptor | sin texto propio si el `slug` tiene mensaje acordado | ninguna | El componente no llama a `toast.error` si el interceptor ya lo hizo; para errores de formulario, callout `danger` junto al formulario (H-03) |

Cambio de core que acompaña al estándar: que las cargas de pantalla no generen toast, porque el error ya se muestra en la página. `HttpResourceRequest` admite `context` (Angular 22.1.7, `node_modules/@angular/common/types/http.d.ts:2274`), así que `HttpGenericService.resource()` puede marcar `SKIP_ERROR_TOAST` por defecto (`src/app/core/http/http-generic.service.ts:66-83`), como ya hacen a mano 25 archivos (por ejemplo `src/app/features/admin/data-access/admin-course-catalog.service.ts:148`).

Para no repetir el `@if` en cada pantalla se sugiere un componente de presentación compartido en `src/app/core/ui/` que solo componga `GenericEmptyState` + `GenericButton` y reemplace a `app-accounting-load-error`, `app-consumption-state` (parte de error) y `app-manage-forbidden-state`, con un `// TODO(ui-kit#<n>)` hacia el issue de la sección 5 (`docs/design/SKILL.md:98`).

### Snippet de referencia (listado con `httpResource`)

```html
@if (items.isLoading() && !items.hasValue()) {
  <generic-skeleton variant="card" />
} @else if (items.error(); as error) {
  @if (isForbiddenOrMissing(error)) {
    <generic-empty-state
      [title]="errorTitleKey(error) | t"
      [description]="errorDescriptionKey(error) | t"
    >
      <a genericButton action variant="secondary" size="sm" routerLink="/courses">
        {{ 'common.states.back' | t }}
      </a>
    </generic-empty-state>
  } @else {
    <div role="alert">
      <generic-empty-state
        [title]="'common.states.loadError.title' | t"
        [description]="loadErrorMessage(error)"
      >
        <generic-button action variant="ghost" size="sm" (click)="items.reload()">
          {{ 'common.states.retry' | t }}
        </generic-button>
      </generic-empty-state>
    </div>
  }
} @else if (allItems().length === 0) {
  <generic-empty-state
    [title]="'courses.list.emptyTitle' | t"
    [description]="'courses.list.emptyDescription' | t"
  >
    @if (canCreate()) {
      <generic-button action variant="primary" size="sm" (click)="create()">
        {{ 'courses.list.create' | t }}
      </generic-button>
    }
  </generic-empty-state>
} @else if (visibleItems().length === 0) {
  <generic-empty-state
    [title]="'common.states.filtered.title' | t"
    [description]="'common.states.filtered.description' | t"
  >
    <generic-button action variant="ghost" size="sm" (click)="clearFilters()">
      {{ 'common.states.clearFilters' | t }}
    </generic-button>
  </generic-empty-state>
} @else {
  <!-- list -->
}
```

```ts
// Container: maps the ApiError to copy, reusing the agreed messages (errors.byType).
private readonly i18n = inject(I18nPort);

protected isForbiddenOrMissing(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    ['access-denied', 'invalid-audience', 'route-not-found', 'resource-not-found'].includes(
      error.slug ?? '',
    )
  );
}

protected loadErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message; // already translated by the interceptor
  return this.i18n.t('common.states.network.description');
}
```

### Snippet de error parcial (sección dentro de una pantalla con datos)

```html
@if (history.error()) {
  <generic-callout tone="danger" density="compact" [title]="'termsHistory.loadError' | t">
    <generic-button action variant="ghost" size="sm" (click)="history.reload()">
      {{ 'common.states.retry' | t }}
    </generic-button>
  </generic-callout>
}
```

Documentación a alinear: `docs/skills/ui-review/rules.md:87-89` dice que el error de carga de pantalla va en callout `danger`; con esta propuesta queda para errores parciales y de formulario, y el error de carga de una región vacía va en `GenericEmptyState` como piden `AGENTS.md:158` y `docs/skills/list-views/SKILL.md:88`.

## 5. Faltantes del kit: borrador de issue (no publicado)

Repositorio: `2026-P4-FE/2026-PIV-TPI-UI-KIT`. Título propuesto: `feat(ui): error tone, live region and retry action for GenericEmptyState`.

```markdown
## Component / change

Extend `GenericEmptyState` (0.10.0) so it can render an error placeholder, not only an empty one:

- `tone: 'neutral' | 'danger' | 'warning'` (default `neutral`).
- `live: boolean` (default `true` when `tone` is `danger` or `warning`), mirroring `GenericCallout.live`.
- Optional `headingLevel: 2 | 3 | 4 | null` so the title can be a real heading instead of `<b>` inside the paragraph.
- A default content slot, or a dev-mode warning when projected content has neither `icon` nor `action`.

## Use case

TPI frontend, every collection screen. `AGENTS.md` asks teams to reuse `GenericEmptyState` for error placeholders because the kit has no error state. Today 42 load-error branches use `GenericEmptyState` and 68 use `GenericCallout` with three different tones, and 39 screens mix both. Examples: `/courses/:cohortId/settings/calibration/rubric-packs`, `/admin/ai-consumption`, `/accounting`.

## Proposed API

```ts
readonly title = input<string>('');
readonly description = input<string>('');
readonly tone = input<'neutral' | 'danger' | 'warning'>('neutral');
readonly live = input<boolean | undefined>(undefined); // undefined = derived from tone
readonly headingLevel = input<2 | 3 | 4 | null>(null);
// slots: [icon], [action], and default content (new)
```

`tone="danger"` uses the same icon (`GenericStatusIcon`) and border tokens as `GenericCallout tone="danger"`.

## States

default (neutral, empty), danger (load error), warning (stale data), with and without action. Focus and hover come from the projected `GenericButton`.

## Accessibility

- `role="alert"` for `danger`, `role="status"` for `warning` and for `neutral` when `live` is true; no role otherwise. Same rule as `GenericCallout`.
- The tone must not rely on colour alone: the status icon and the title carry the meaning (WCAG 1.4.1).
- Optional heading level so screen-reader users can jump to the message.

## Why existing components don't cover it

- `GenericEmptyState` has only `title` and `description`, no tone and no live region, and drops any child without `[icon]`/`[action]` (`ngContentSelectors: ["[icon]", "[action]"]`). Teams wrap it in `<div role="alert">` by hand, and one screen lost its action button this way.
- `GenericCallout` is an inline notice; using it as the placeholder of an empty region makes errors look different from the empty state of the same list, and the repo rules ask for `GenericEmptyState` there.
```

## 6. Tareas de migración por feature

Tamaño: S (menos de medio día, cambios mecánicos), M (uno o dos días, varias pantallas), L (más de dos días o cambios de comportamiento).

| # | Feature | Tareas | Pantallas | Tamaño |
| --- | --- | --- | --- | --- |
| 0 | `core` (transversal) | Agregar `common.states.*` en `es.json` y `en.json`; `HttpGenericService.resource()` con `SKIP_ERROR_TOAST` por defecto; componente compartido de estado de error en `src/app/core/ui/`; alinear `docs/skills/ui-review/rules.md:87-89` con `AGENTS.md:158`; abrir el issue de la sección 5 | todas | M |
| 1 | `admin` | Corregir el botón descartado (`trigger-catalog-page.component.ts:94`, agregar `action`); pasar a i18n vacíos, títulos de error, "Reintentar" y toasts literales de `users-list`, `whitelist-admin`, `trigger-catalog`, `trigger-form-modal`, `trigger-status-dialog`, `parameter-history`, `ingestion-monitor`, `report-builder`, `report-config-form`, `kpi-dashboard`, `teacher-panel`, `active-alerts-list`, `alert-threshold-table`, `admin-error-banner`, `admin-route-placeholder`; reemplazar `alert alert-danger` en `user-create` y `user-role`; vacío por filtro en `admin-audit`, `parameters`, `calibration-governance`, `ai-consumption`, `alerts`; "Reintentar" en `legal-terms`; quitar los `title=""` | 30 | L |
| 2 | `courses` | Reemplazar 49 `tone="red"` por `danger`; "Reintentar" en `attendance-qr-page` (y separar "no existe" del error) y en `section-settings-page` (restricciones); vacío por filtro en `general`, `sections/:id`, `groups`, `attendance/qr`; mover la acción del vacío al slot en `cohort-invitations-page:130`; vacíos propios a `GenericEmptyState`; decidir si `access-denied-page` pasa al patrón 403 | 25 | L |
| 3 | `challenges` | Reemplazar 34 `tone="red"`; "Reintentar" en `attempt-page`, `quiz-preview-page` (más i18n y separar 403/404), `attempt-launch-page` y `challenge-student-attempts-page`; vacío por filtro en los 3 accesos a intentos de alumnos; unificar el error de carga de `challenge-create`, `challenge-detail`, `challenge-marketplace`, `draft-review`, `question-generator`, `manual-correction` en un solo componente | 31 | L |
| 4 | `course-calibration` | Unificar error de carga (hoy `GenericEmptyState` en unas pantallas, callout `danger` en otras y `warning` en `calibration-assignments` y `presets`); "Reintentar" en `golden-set-editor-page:142` | 13 | M |
| 5 | `auth` | Reemplazar `alert alert-danger`, `notice-error` y `<div class="alert">` por `GenericCallout danger` en registro, invitación, verificación, reenvío, activación y email secundario; títulos de callout a i18n en `forgot-password`, `reset-password`, `change-password-form`; "Reintentar" en `terms-history`, `my-terms-history` y `terms-acceptance`; `role` en `terms-notice-banner:16` | 15 | M |
| 6 | `profile` | Errores propios de `profile/ui` (8) a callout; "Reintentar" en términos próximos (`profile-page.component.html:445`) e historiales; mover el "Reintentar" de `access-history-panel` al slot; 404 de `public-profile-page` al patrón 403/404; i18n en `linked-providers` | 3 | M |
| 7 | `marketplace` | Reemplazar `app-manage-forbidden-state` por el componente compartido; `tpi-empty` a mano en `offer-preview:155`; vacío por filtro en `sales-summary` | 21 | M |
| 8 | `chat` | Reemplazar 14 `tone="red"`; i18n en `professor-appeals-inbox` (incluido el 403 "Acceso Denegado (BR-01)"); borrar o migrar `chat-desk` (sin ruta) | panel del topbar | M |
| 9 | `notifications` | `bell-error` a callout con "Reintentar"; "Limpiar filtros" de la campana dentro del slot `[action]`; `external-groups-panel`: i18n, `danger` y "Reintentar" | 2 + campana | S |
| 10 | `accounting` | Migrar `app-accounting-load-error` al componente compartido conservando la referencia `requestId` | 2 | S |
| 11 | `roadmap` | "Reintentar" en el detalle de nodo de `hex-world-page:304`; vacíos propios de `roadmap-section-nodes:134` y `entity-editor-dialog:199` | 4 | S |
| 12 | `ia-governance` | i18n de títulos, cuerpos y "Reintentar"; `red` a `danger`; 403 "Consola restringida" al patrón 403 | 2 | S |
| 13 | `dashboard` | "Limpiar filtros" en el vacío filtrado del timeline (`home-timeline.component.ts:89`) | 1 | S |
| 14 | `ai-tutor`, `surveys` | Andamiajes con texto literal y `tone="red"`: pasar a i18n o reemplazar cuando exista el contrato real | 3 | S |
| 15 | `onboarding` | `alert alert-danger` de `github-link-page:22` a callout; "Reintentar"/"Reintentando…" literal de `git-link-callback-page:5` a i18n | 3 | S |
| 16 | `ranking`, `harbor` | Sin cambios de componente; solo adoptar las claves comunes cuando se toquen | 4 | S |
