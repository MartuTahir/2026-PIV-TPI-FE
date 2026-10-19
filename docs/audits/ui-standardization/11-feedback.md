# 11. Feedback de acciones

Auditoría de estandarización de UI sobre qué ve (y qué escucha) la persona después de guardar, borrar, fallar una acción o terminar un proceso largo. Complementa el mapa de pantallas [`00-screen-map.md`](./00-screen-map.md) y aplica `docs/skills/nielsen-heuristics/SKILL.md` (heurísticas 1, 3 y 9, líneas 14, 16 y 22), `docs/skills/accessibility/SKILL.md:40` (contenido dinámico anunciado) y la decisión 2 de `docs/skills/ui-review/rules.md:87-89` (H-03: error de campo o de carga en callout `danger`; fallo puntual de una acción en toast `danger`).

- Base analizada: worktree `wt-ui-audit` (`develop`, commit `aa5f9614f`). `@2026-p4-fe/ui` `^0.10.0` (`package.json:38`). API y valores por defecto verificados en `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` y en el bundle `fesm2022/2026-p4-fe-ui.mjs` de la versión 0.10.0.
- Análisis estático (grep, lectura y dos scripts de conteo de etiquetas) de `src/app/features/**`, `src/app/core/layout/**`, más las piezas globales que deciden el feedback (`src/app/core/interceptors/auth.interceptor.ts`, `src/app/core/services/toast.service.ts`, `src/app/core/error-handling/global-error-handler.ts`, `src/app/app.component.ts`, `src/app/shared/ui/copy-button`). No se ejecutó la app ni los tests.
- Todas las rutas son relativas a la raíz del repo. Los conteos excluyen `*.spec.ts`.

## 0. Qué ofrece el kit (0.10.0)

| Pieza | API verificada | Valores por defecto (bundle) | Anuncio a lector |
| --- | --- | --- | --- |
| `ToastService` | `toasts` (signal), `show(message, { tone?, duration? })`, `dismiss(id)`, `pause()`, `resume()`, `clear()` (`2026-p4-fe-ui.d.ts:848-883`). Tonos `GenericToastKind = GenericStatusTone \| 'neutral'` y los legacy `cyan`, `gold`, `green`, `red`, `neutral` mapeados por `toToastKind` (`d.ts:819-824`). | `tone='neutral'`, `duration=4000` ms (`fesm2022:2706`, `2733-2738`); `0` = no se cierra solo. Legacy: `cyan→info`, `gold→warning`, `green→success`, `red→danger` (`fesm2022:2692-2698`). | El contenedor es `role="region"` con `aria-live="polite"`; cada toast `danger` agrega `role="alert"` (plantilla de `GenericToast`, `fesm2022:2820-2900`). Pausa la cuenta con hover o foco (WCAG 2.2.1). |
| `GenericToast` (`generic-toast`) | Outlet único en el shell. Inputs `regionLabel`, `dismissLabel` (`d.ts:895-911`). | `regionLabel='Notificaciones'`, `dismissLabel='Cerrar aviso'` (fijos en español). | Ver fila anterior. No admite acción (por ejemplo "Deshacer"): solo mensaje y botón de cerrar. |
| `GenericCallout` (`generic-callout`) | Inputs `tone`, `title`, `density`, `live`; slots por defecto y `[action]` (`d.ts:1867-1887`). Tonos `GenericStatusTone = 'info' \| 'success' \| 'warning' \| 'danger'` más legacy (`d.ts:802-806`). | `tone='info'`, `density='comfortable'`, `live=true` (`fesm2022:4473-4490`). Legacy: `cyan→info`, `gold→warning`, `green→success`, `red→danger`, `neutral→info` (`fesm2022:4457-4463`). | Con `live=true` es su propia región: `role="alert"` si es `danger`, `role="status"` si no. El propio `.d.ts` pide `[live]="false"` dentro de una región viva del host "so the message is announced once instead of twice" (`d.ts:1878-1884`). |
| Errores de campo | Input `error` en `GenericInput`, `GenericSelect`, `GenericTextarea`, `GenericCheckbox`, `GenericRadioGroup`, `GenericOtpInput`, `GenericTimeField`, `GenericDateTimeField`, `GenericColorField` (`d.ts:1431`, `1653`, `1788`, `1749`, `1819`, `1581`, `1499`, `1542`, `1719`). | `''` (sin error). | Lo resuelve cada campo. |
| `GenericStatusLabel` | `label`, `tone`, `detail` (`d.ts:3498-3509`). | - | "This component is not a live region" (`d.ts:3503`). Sirve para estados persistentes, no para resultados de acciones. |
| `GenericConfirmModal` | `open`, `title`, `message`, `confirmLabel`, `cancelLabel`, `destructive`, salidas `confirmed`/`cancelled` (`d.ts:372-399`). | - | Diálogo. Es la confirmación previa al borrado; el resultado del borrado sigue siendo un toast o un callout. |
| `GenericButton` | Inputs `variant`, `size`, `type`, `disabled`, `iconOnly`, `block`, `ariaLabel`, `ariaExpanded`, `ariaControls`, `destructive` (`d.ts`, declaración de `GenericButton`). | - | **No tiene estado `loading`/`busy`**: el progreso de una acción se resuelve deshabilitando y cambiando el texto. |

Piezas propias del repo que deciden el feedback antes que cualquier pantalla:

| Pieza | Qué hace | Archivo:línea |
| --- | --- | --- |
| `ToastService` de la app (envoltorio) | Delega en el `ToastService` del kit. API `show(kind, title, detail?, timeoutMs = 6000)`, `success/info/warning` a 6000 ms y `error` a 8000 ms. Concatena `title: detail` en un único `message`. | `src/app/core/services/toast.service.ts:25-47` |
| Outlet de toasts | `<generic-toast />` sin `regionLabel` ni `dismissLabel`: la UI en inglés anuncia "Notificaciones" y "Cerrar aviso". | `src/app/app.component.ts:13` |
| `authInterceptor` | Ante cualquier `ProblemDetails` muestra `toast.error(apiError.message)` salvo que el slug esté en `INLINE_HANDLED` o la petición lleve `SKIP_ERROR_TOAST`. También tras el reintento de un 503. | `src/app/core/interceptors/auth.interceptor.ts:24-60`, `99`, `186-191`, `207-211` |
| `adminErrorInterceptor` | Toda mutación (`POST/PUT/PATCH/DELETE`) a `/api/backoffice/**` que falla empuja una notificación al banner del Backoffice, sin mirar `SKIP_ERROR_TOAST`. | `src/app/features/admin/slices/08-resilience-error-api/admin-error.interceptor.ts:14`, `41-53`; registrado en `src/app/app.config.ts:38-43` |
| Banner del Backoffice | `GenericCallout` por notificación dentro de un `<div aria-live="polite" role="region">`, con botón "Descartar" y etiquetas en español sin `t`. | `src/app/features/admin/slices/08-resilience-error-api/ui/admin-error-banner.component.ts:23-45`; montado en `.../backoffice-shell.component.ts:79` |
| `GlobalErrorHandler` | Error no controlado: `toast.error('errors.unexpected')` con enfriamiento. | `src/app/core/error-handling/global-error-handler.ts:44-58` |
| `SaveFeedbackService` (roadmap) | Único lugar que deduplica: cierra el toast de éxito anterior y no repite un error idéntico ya visible. | `src/app/features/roadmap/data-access/feedback/save-feedback.service.ts:25-38` |

`SKIP_ERROR_TOAST` se usa en 26 archivos de `features/**` (por ejemplo `accounting-api.service.ts:224`, `ai-consumption.service.ts:245`, `course-calibration-api.ts:64`, `courses.service.ts:67`, `invitation.service.ts:30`). No aparece en ningún archivo de `marketplace`, `chat`, `profile`, `notifications` ni en los servicios de `admin/pages` (usuarios, lista blanca) ni de `admin/slices/18-legal-terms`. `LiveAnnouncer` de `@angular/cdk/a11y` (dependencia `package.json:40`, ya usada para otras piezas de `cdk/a11y` en 4 archivos) **no se usa en ningún archivo**.

## 1. Resumen

- **8 formas distintas** de comunicar el resultado de una acción conviven hoy:
  1. **Toast por el envoltorio de la app** (`core/services/toast.service.ts`): **133 llamadas en 60 archivos** (70 `success`, 51 `error`, 10 `info`, 2 `warning`). Es la forma más común para el éxito.
  2. **Toast por el `ToastService` del kit directo, con tonos legacy** (`green`/`red`) y 4000 ms: **12 llamadas en 1 archivo** (`cohort-participants-page.component.ts:815-1089`).
  3. **`GenericCallout` en la pantalla**: **484 instancias en 204 archivos**. Por tono: `danger` 190 + `red` 77 = **267 de error** (la forma más común para el error), `warning` 86 + `gold` 15, `info` 54 + `neutral` 7 + `cyan` 1, `success` 19 + `green` 11 = **30 de éxito**, y 24 con tono calculado.
  4. **Mensaje propio que duplica el callout o el error de campo del kit**: 12 bloques `.alert`/`.alert-danger` y **104 elementos de error propios** (`field-error`, `error-message`, `tpi-err`, `form-error`, `error`...) **en 61 archivos**, contra 224 enlaces al input `error` del kit en 81 archivos.
  5. **Banner del Backoffice** (callouts apilados por interceptor) para mutaciones de `/api/backoffice/**`.
  6. **Toast global automático** del `authInterceptor` y del `GlobalErrorHandler`, que se suma a lo que haga la pantalla.
  7. **Modal como aviso** de resultado: 1 caso (`whitelist-request-page.component.html:39-52`).
  8. **Nada**: la acción termina sin mensaje (la lista se recarga o el panel se cierra). Al menos 5 acciones verificadas (sección 3, D5).
- **Anuncio a lector de pantalla**: 4 mecanismos (región `polite` del toast del kit, rol propio del callout, regiones `aria-live`/`role` escritas a mano: 341 atributos en 16 features, y 56 regiones ocultas con 4 clases distintas: `visually-hidden`, `sr-only`, `tpi-sr-only`, `channel__sr-only`). **56 callouts** quedan dentro de una región viva del host sin `[live]="false"` y **9** llevan además `role` en el host: el mensaje se anuncia dos o tres veces.
- **Duraciones de toast**: 3 valores (6000 ms éxito/info/aviso y 8000 ms error del envoltorio; 4000 ms del kit en participantes). Ninguna pantalla pasa una duración propia.
- **Estándar propuesto**: *éxito de una acción* en **toast** (`ToastService` de la app, `success`, 6000 ms, texto con `t`, una sola vez); *fallo de un formulario o de una carga* en **`GenericCallout` `danger`** junto a lo que falló (con reintento en el slot `action`), y el error de campo en el **input `error`** del componente del kit; *fallo puntual de una acción sin formulario* en **toast `danger`**; *proceso largo* con estado visible en la pantalla (`GenericProgress` o callout `info`) y **un único aviso al terminar**. Cada mensaje sale por un solo canal: la petición que la pantalla explica en línea lleva `SKIP_ERROR_TOAST`. **Motivo**: es la combinación más usada (toast para el éxito: 80 llamadas `success`/`info` contra 30 callouts de éxito; callout para el error: 267 contra 51 toasts), coincide con la decisión 2 de `ui-review/rules.md:87-89`, con `nielsen-heuristics/SKILL.md:33` ("success is a toast; failure is an inline callout with Retry") y usa solo piezas del kit.
- **3 desvíos principales**:
  1. **Feedback doble o triple por los canales globales**: el `authInterceptor` muestra un toast por cada error `ProblemDetails` que la pantalla no excluye, y el `adminErrorInterceptor` agrega el banner del Backoffice. Pantallas que además muestran su propio callout o toast repiten el error (ejemplos verificados: `system-settings-page`, `parameter-catalog-page`, `goal-detail-manage-page`, `user-delete-dialog`, `legal-terms-page`).
  2. **El mismo mensaje en toast y callout a la vez** (`cohort-roster-page.component.ts:434-435` y `72-76`; `report-export-tracker.service.ts:149-151` y `report-export-panel.component.html:10-11`; `cohort-participants-page.component.ts:832-834` con tres canales; `whitelist-admin-page.component.ts:414-415`) y **56 callouts anidados en regiones vivas** que los lectores anuncian dos veces.
  3. **Dos convenciones de éxito según el equipo**: `courses` y parte de `challenges` confirman con callout verde (30 instancias, 11 con el tono legacy `green`), el resto con toast; además hay acciones sin ningún aviso de éxito (`parameter-catalog-page.component.ts:336-340`, `legal-terms-page.component.ts:773-777` y `806-810`, `section-resources-container.component.ts:189-191`, `accounting-page.component.ts:297-303`).

## 2. Matriz por pantalla

Leyenda:
- **Éxito / Error**: componente + clave i18n o texto. `toast` = `ToastService` de la app; `toast kit` = `ToastService` del kit directo; `callout` = `GenericCallout` (tono entre paréntesis); `propio` = elemento escrito a mano; `banner BO` = banner del Backoffice; `interceptor` = toast automático del `authInterceptor`; `-` = sin feedback.
- **Anuncio a lector**: `región toast` (polite, `role="alert"` si es `danger`); `callout` (rol propio); `doble` = el mismo texto se anuncia por dos regiones anidadas; `ninguno`.
- Los textos entre comillas están fijos en el código (sin `t`).

### 2.1 Acceso público y autenticación (`auth`, `onboarding`)

| Pantalla | Acción | Éxito (componente + texto) | Error (componente + texto) | Anuncio a lector | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/login` | Ingresar | Navega | callout (`danger`) con el error de credenciales | callout (`alert`) | - | `src/app/features/auth/pages/login-page/login-page.component.html:51` |
| `/login` (Google) | Ingresar con Google | Navega | toast `error` `ERROR_KEYS[...]` + tiempo de espera | región toast | Error de una acción de formulario en toast (aceptable: no hay formulario) | `src/app/features/auth/ui/google-login/google-login.component.ts:67`, `81` |
| `/verify-code` | Verificar código / enviar al email secundario | toast `success` `auth.verify.sentToSecondary` | callout (`danger`) en el formulario; toast `error` `auth.verify.errors.secondaryNotVerified` | callout + región toast | Dos canales de error en la misma pantalla | `src/app/features/auth/pages/verify-2fa-page/verify-2fa-page.component.ts:108`, `126`; `.html:66` |
| `/register` | Registrarse (3 pasos) | Navega a confirmación | propio `.alert.alert-danger` `errorMessage()` | `role="alert"` propio | Duplica `GenericCallout` | `src/app/features/auth/pages/register-page/register-page.component.html:115`, `205`, `295` |
| `/forgot-password` | Pedir enlace | callout (`success`) "Revisá tu email" | callout (`danger`) "No pudimos enviar el enlace"; rama secundaria: toast `error` `auth.passwordReset.httpError` | callout + región toast | Error del mismo formulario por dos canales; títulos fijos en español | `src/app/features/auth/pages/forgot-password-page/forgot-password-page.component.html:10`, `43`; `.ts:101-103` |
| `/reset` | Restablecer contraseña | callout (`success`) "Contraseña actualizada" | callout (`danger`) "No pudimos restablecer la contraseña" | callout | Títulos fijos | `src/app/features/auth/pages/reset-password-page/reset-password-page.component.html:9`, `66` |
| `/change-password` | Cambiar contraseña | Navega | callout (`danger`) "No pudimos cambiar la contraseña" con `role="alert"` en el host | doble (`alert` del host + `alert` interno) | Rol duplicado; título fijo | `src/app/features/auth/ui/change-password-form/change-password-form.component.html:65` |
| `/resend-activation` | Reenviar activación | `.notice` propio | propio `.alert.alert-danger` sin rol | ninguno para el error | Duplica callout y no anuncia | `src/app/features/auth/pages/resend-activation-page/resend-activation-page.component.html:3`, `24` |
| `/invitation/register` | Registrarse por invitación | Navega | propio `.alert.alert-danger` (foto y envío) | `role="alert"` propio | Duplica callout | `src/app/features/auth/pages/invitation-register-page/invitation-register-page.component.html:114`, `132` |
| `/invitation/verify`, `/invitation/redeem` | Verificar / canjear | Navega | propio `.alert` | `role="alert"` propio | Duplica callout | `src/app/features/auth/pages/invitation-verify-page/invitation-verify-page.component.ts:53`; `invitation-redeem-page.component.ts:49` |
| `/secondary-email` | Validar enlace | propio `.notice` `role="status"` | propio `.notice-error` `role="alert"` | rol propio | Duplica callout | `src/app/features/auth/pages/secondary-email-page/secondary-email-page.component.html:5`, `11` |
| `/staff-invitation` | Aceptar invitación | Navega | callout (`danger`) | callout | - | `src/app/features/auth/pages/staff-invitation-page/staff-invitation.component.html:93` |
| Onboarding GitHub | Vincular cuenta | Aviso guardado y mostrado luego como toast por `linked-providers` ("Listo, vinculamos tu cuenta de ...") | propio `.alert.alert-danger` | `role="alert"` propio | Texto fijo en español; duplica callout | `src/app/features/onboarding/pages/git-link-callback-page/git-link-callback-page.component.ts:105-107`, `145`; `github-link-page.component.html:22` |

### 2.2 Administración (`admin`)

| Pantalla | Acción | Éxito (componente + texto) | Error (componente + texto) | Anuncio a lector | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/admin/users/new` | Invitar usuario | toast `success` `admin.userCreate.invitationSentTitle` + `admin.whitelist.invitationCreated` | propio `.alert.alert-danger` `errorMessage()`; además interceptor para slugs fuera de `INLINE_HANDLED` | región toast + `role="alert"` propio | Duplica callout; error doble posible | `src/app/features/admin/pages/user-create-page/user-create-page.component.ts:116-119`, `127-130`; `.html:80` |
| Eliminar usuario (diálogo) | Eliminar | toast `success` "Usuario eliminado" | propio `.alert` "No pudimos eliminar el usuario. Probá de nuevo." + interceptor | región toast + `role="alert"` | Textos fijos; error doble para fallos genéricos | `src/app/features/admin/pages/user-delete-dialog/user-delete-dialog.component.ts:130`, `142`; `.html:50` |
| `/admin/users/:id/role` | Cambiar rol | toast `success` "Rol actualizado" | propio `.alert.alert-danger` + interceptor | región toast + `role="alert"` | Textos fijos; error doble posible | `src/app/features/admin/pages/user-role-page/user-role-page.component.ts:110`, `126`; `.html:50` |
| `/admin/whitelist` | Habilitar / quitar email, aprobar / rechazar solicitud | toast `success` "Email habilitado en la lista blanca", "Email quitado de la lista blanca", "Solicitud aprobada/rechazada"; toast `info` "La lista cambió..." | toast `error` (5 textos fijos); motivo vacío: error de campo **y** toast "El rechazo exige un motivo" | región toast + región oculta `page-status` | 9 toasts sin `t`; validación de campo repetida en toast | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.ts:244-464`, `414-415`; `.html:165` |
| `/admin` parámetros | Editar parámetro | **-** (cierra el panel y recarga) | En el panel `requestError` "No se pudo guardar el cambio." + banner BO (PUT `/backoffice/parameters`) + interceptor | ninguno para el éxito | Éxito silencioso; error doble o triple | `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.ts:336-344`; `.html:83-89` |
| `/admin/system-settings` | Guardar ajustes | toast `success` `admin.settings.messages.saved` + foco a la nota de estado | Errores por campo + toast `error`/`warning` + banner BO por cada PUT fallido + interceptor | región toast + `role="status"` oculto | Error por cuatro canales | `src/app/features/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.ts:453-481`; `src/app/core/config/system-settings/system-settings.service.ts:74` |
| `/admin/llm` proveedores | Agregar, rotar, quitar, probar | toast `success` `admin.llm.providers.toast.*` | toast `error` `admin.llm.common.failedTitle` (+ callout en el drawer) | región toast | - | `src/app/features/admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component.ts:295-371`, `502-503` |
| `/admin/llm` funciones | Guardar función, candidato | toast `success` `admin.llm.functions.toast.*` | toast `error` | región toast | - | `src/app/features/admin/slices/10-llm-models/pages/llm-functions-panel/llm-functions-panel.component.ts:375-562`, `769` |
| `/admin/kpi` | Descargar CSV | toast `success` "Reporte descargado" | toast `error` "Error al descargar" (3 variantes) | región toast | 5 toasts sin `t` | `src/app/features/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.ts:229-256` |
| `/admin` exportar reportes (proceso largo) | Generar y descargar | toast `success` "Tu {formato} está listo" **y** callout (`success`) "Tu archivo está listo" dentro de `role="status" aria-live="polite"` | toast `error` "No se pudo generar el {formato}" | triple (región toast + región del host + callout) | Mismo aviso por dos componentes; textos fijos | `src/app/features/admin/slices/07-admin-dashboard-shell/services/report-export-tracker.service.ts:147-154`; `ui/report-export-panel/report-export-panel.component.html:10-11` |
| `/admin/report-builder` | Guardar plantilla | callout (`success`) "Plantilla guardada" en `aria-live` | callout (`danger`) | doble | Callout anidado en región viva | `src/app/features/admin/slices/15-report-builder/pages/report-builder-page/report-builder-page.component.html:50-52` |
| `/admin/alerts` | Notificar, umbrales | callout (`success`) `{{ success }}` | callout (`danger`) en modal; banner BO | callout | Éxito en callout (resto de admin usa toast) | `src/app/features/admin/slices/14-alerts/pages/alerts-page/alerts-page.component.html:18` |
| `/admin/golden-set-runs` | Lanzar corrida | callout (`success`) `admin.calibration.runs.successTitle` | callout (`danger`) | callout | Éxito en callout | `src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:20` |
| `/admin/teacher-panel` | Enviar aviso | toast `success` `admin.teacherPanel.notice.sent` | toast `error` `admin.teacherPanel.notice.failed` | región toast | - | `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.ts:605`, `609` |
| `/admin/ai-consumption` | Guardar tope, fondos | toast `success` `admin.aiConsumption.users.saved`, `provider-funds-drawer` | propio `.submission-error` en el drawer de presupuesto; callout (`danger`) en fondos | región toast | Error propio | `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.ts:383`; `ui/provider-funds-drawer/provider-funds-drawer.component.ts:338`; `ui/set-course-budget-drawer/set-course-budget-drawer.component.ts:94` |
| `/admin/calibration-governance` | Guardar política | toast `success` `admin.calibrationGovernance.policy.saved` | callout (`danger`) | región toast + callout | - (estándar) | `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.ts:341` |
| `/admin/legal-terms` | Borrar borrador, cancelar programación | **-** (cierra el diálogo y recarga) | callout (`danger`) con `ApiError.message` + interceptor | ninguno para el éxito | Éxito silencioso; error doble | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.ts:772-787`, `805-820` |
| Triggers (catálogo y modales) | Crear, cambiar estado | Cierra el modal | callout (`red`) dentro de `<div role="alert" aria-live="assertive">`; errores de campo propios `.error-message` | doble | Tono legacy; anidado; errores de campo propios | `src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:56-57`, `73-74`; `src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:84-85`, `117-255` |
| Backoffice (todas) | Cualquier mutación fallida | - | banner BO "Descartar" (fijo) | doble (región `polite` + callout `alert`) | Callouts anidados; etiquetas sin `t` | `src/app/features/admin/slices/08-resilience-error-api/ui/admin-error-banner.component.ts:23-45` |

### 2.3 Cursos y comisiones (`courses`)

| Pantalla | Acción | Éxito (componente + texto) | Error (componente + texto) | Anuncio a lector | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/courses` (tablero) | Crear materia / curso, borrar curso | callout (`success`) `courses.list.subjectCreatedTitle`, `courseCreatedTitle`, `courseDeletedTitle` dentro de `<main aria-live="polite">` | toast `error` (`notifyError`) | doble | Éxito en callout; región viva en todo el `main` | `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:156`, `162`, `180`, `222`, `633-639` |
| Participantes | Dar de baja, cambiar rol, mover de grupo, exportar, importar CSV | toast kit `{ tone: 'green' }` `courses.participants.toasts.*` | toast kit `{ tone: 'red' }` **y** callout (`danger`) `actionError()` **y** callout del modal `statusModalError()` | región toast + callouts | Saltea el envoltorio; tonos legacy; 4000 ms; error triple | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.ts:815-1089`, `832-834`, `955-956`; `.html:155`, `230` |
| Padrón (`roster`) | Subir padrón (manual o CSV) | callout (`success`) en el modal **y** al cerrar toast `success` **y** callout (`success`) `courses.roster.updatedTitle` con el mismo texto; si no se agregó nada, toast `info` + callout `success` | callout (`red`) | triple (región toast + `<main aria-live>` + callout) | Mismo mensaje en dos componentes; tono `success` para "no se agregó nada" | `src/app/features/courses/pages/cohort-roster-page/cohort-roster-page.component.ts:71-76`, `425-447`; `src/app/features/courses/ui/roster-upload-modal/roster-upload-modal.component.ts:96`, `147`, `180` |
| Ajustes de la comisión | Guardar, clonar, activar, IA, archivar, borrar | callout (`green`) `courses.settings.*Title` (5) | callout (`red`) `courses.settings.*ErrorTitle` (6) | callout | Éxito en callout; tonos legacy | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:179-245` |
| General / secciones | Guardar, reordenar, borrar sección | callout (`green`) `courses.general.savedTitle`; región oculta `sectionStatus()` | callout (`red`) `reorderErrorTitle`, `actionErrorTitle` | callout + región oculta | Tonos legacy | `src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts:160`, `203`, `211`, `216`; `cohort-sections-page.component.ts:103-115` |
| Recursos de la sección | Quitar material | **-** (recarga la lista) | callout (`danger`) `courses.resources.removeError` (vía `fileOpenError`) | ninguno para el éxito | Éxito silencioso | `src/app/features/courses/pages/cohort-general-page/section-resources-container.component.ts:189-191` |
| Grupos | Crear, editar | callout (`green`) `courses.general.savedTitle` | callout (`red`) | callout | Tonos legacy | `src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:87`, `92` |
| Ajustes de sección | Guardar | callout (`green`) `courses.sectionSettings.savedTitle` dentro de `<main aria-live>` | callout (`red`) | doble | Anidado; tono legacy | `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:115`, `120` |
| Asistencia manual / historial / ajustes | Guardar asistencia | callout (`success`/`danger` según `feedbackIsError()`) dentro de `<div aria-live="polite">` | mismo callout | doble | Callout anidado | `src/app/features/courses/pages/attendance/attendance-manual-page/attendance-manual-page.component.ts:157-159`; `attendance-history-page.component.ts:215-217`; `attendance-settings-page.component.ts:97-99` |
| `/attendance/scan` | Registrar asistencia por QR | callout (`success`) `courses.attendance.scan.registered` | callout (`danger`/`warning`) | doble (host `aria-live` línea 47) | Callout anidado | `src/app/features/courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts:47`, `77-87` |
| Importar CSV | Importar | callout (`green`) `csvImport.importedTitle` | callout (`red`) | doble (host `aria-live`) | Anidado; legacy | `src/app/features/courses/ui/csv-import-panel/csv-import-panel.component.ts:114-128` |
| Solicitudes pendientes | Aprobar / rechazar | callout (`success`) `courses.enrollments.decisionTitle` | callout (`danger`) en el modal | callout | Éxito en callout | `src/app/features/courses/pages/pending-requests-page/pending-requests-page.component.ts:76`; `ui/enrollment-decision-modal/enrollment-decision-modal.component.ts:48` |
| Layout de la comisión | Asignar docentes | toast `success` `courses.professorAssignment.successMultiple` | callout (`red`) en el modal | región toast | Mezcla toast (éxito) y callout dentro del mismo feature | `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:337`; `ui/professor-assignment-modal/professor-assignment-modal.component.ts:71` |
| Enlaces generales | Guardar enlace | - | propio `.form-error` `role="alert"` | rol propio | Duplica callout | `src/app/features/courses/ui/cohort-general-links/cohort-general-links.component.html:29` |
| Invitaciones | Regenerar código | callout `[tone]="message.tone"` dentro de `<main aria-live>` | propio `.invitation-error` (participantes) | doble | Anidado; error propio | `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:37`, `97`; `cohort-participants-page.component.html:72` |

### 2.4 Desafíos (`challenges`)

| Pantalla | Acción | Éxito (componente + texto) | Error (componente + texto) | Anuncio a lector | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| Crear desafío | Guardar | Navega | callout (`danger`) `challengeForm.createError`/`editError` con `role="alert"` en el host | doble | Rol duplicado en el host | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:48-51` |
| Detalle / edición | Guardar, publicar | callout (`success`) `challengeForm.saved`, `challengeForm.published` con `role="status"` en el host | callout (`danger`) `challengeForm.saveError`, `publishError` con `role="alert"` | doble | Rol duplicado (4 callouts) | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:50`, `60`, `70`, `234` |
| Mis desafíos | Compartir, publicar | callout `[tone]` dentro de `<div role="status" aria-live="polite">`, uno con `[attr.role]` extra | mismo callout | triple | Anidado + rol extra | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:122-131` |
| Marketplace de desafíos | Copiar desafío (proceso) | callout (`success`) `challengeMarketplace.copy.completed` dentro de `role="status"` | callout (`danger`) | doble | Anidado | `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:64-92` |
| Borrar desafío (modal) | Borrar | Cierra el modal | callout (`danger`) `challengeForm.delete.error` con `role="alert"` | doble | Rol duplicado | `src/app/features/challenges/components/challenge-delete-modal/challenge-delete-modal.component.html:12` |
| Seguimiento de entregas | Anular entrega | toast `success` `submissionTracking.annulled` | callout (`danger`) | región toast | - (estándar) | `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.ts:304` |
| Rúbrica práctica | Guardar | toast `success` `rubricAuthoring.saved`; conflicto toast `warning` | toast `error` `rubricAuthoring.saveError` | región toast | Error de formulario en toast | `src/app/features/challenges/practical-challenges/pages/rubric-authoring-tab/rubric-authoring-tab.component.ts:126-140` |
| Autoría v2 | Borrador desactualizado / requisitos | toast `info` `practicalAuthoringV2.draftOutdated`, `setupRequired` | callout (`red`) | región toast | Tono legacy | `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:804`, `823` |
| Workspace del intento | Guardar, entregar, reiniciar | callout (`gold`→ se ve como **advertencia**) `attemptWorkspace.savedTitle`, `evaluationRegisteredTitle` | callout (`red`) `saveFailedTitle`, `submitFailedTitle`, `resetFailedTitle` | callout | Éxito pintado como advertencia; 10 callouts legacy | `src/app/features/challenges/practical-challenges/pages/attempt-workspace-page/attempt-workspace-page.component.ts:207`, `219-234`, `249` |
| Intento práctico | Resultado fallido | - | callout (`warning`) `inlineAttempt.result.failed` con `role="alert"` en el host | doble | Rol duplicado y tono distinto al rol | `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:226` |
| Generador de preguntas (proceso largo con IA) | Pedir generación y seguirla | callout `[tone]="followedTone()"` con `<p aria-live="polite">` dentro; regiones ocultas de estado | callout (`danger`) `theoretical.generator.submitError` `[live]="true"` | doble (callout + `p` viva) | Región anidada | `src/app/features/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:116`, `155`, `175`, `199-201`, `217` |
| Editor de preguntas | Guardar | callout (`green`) `theoryBankUi.editor.success` | callout (`red`) | callout | Éxito en callout; legacy | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:50` |
| Corrección manual | Cerrar corrección | callout (`green`) `manualCorrection.settledTitle` | callout (`danger`) | callout | Legacy | `src/app/features/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:181` |
| Composición de quiz | Publicar | - | propio `.submit-error` `role="alert"` | rol propio | Duplica callout | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-review-step.component.html:110`; `quiz-score-footer.component.html:44` |

### 2.5 Calibración del curso (`course-calibration`)

| Pantalla | Acción | Éxito (componente + texto) | Error (componente + texto) | Anuncio a lector | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| Editor de rúbrica | Guardar, publicar, nueva versión | toast `success` `courses.calibration.rubricEditor.toast.saved`, `.published` | callouts (`warning`/`danger`) dentro de `<div aria-live="polite">`; nueva versión: toast `error` | doble | 4 callouts anidados | `src/app/features/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.ts:264`, `315`, `358`; `.html:146-175` |
| Editor de golden set | Importar, guardar, publicar | toast `success` `courses.calibration.import.done`, `goldenSetEditor.toast.published` | callout (`danger`) dentro de `aria-live` | doble | Anidado | `src/app/features/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.ts:158`, `195`, `248`; `.html:140-142` |
| Caso del golden set | Guardar | toast `success` | callout (`danger`) `caseEditor.errors.generic` dentro de `aria-live`; error de campo propio `.field-error` | doble | Anidado; error de campo propio | `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.ts:247`; `.html:56`, `189-191` |
| Presets | Aplicar preset | toast `success` | toast `error` | región toast | - | `src/app/features/course-calibration/pages/presets-page/presets-page.component.ts:174`, `194` |
| Packs de rúbrica | Guardar, publicar, quitar | toast `success` `courses.calibration.packs.editor.*` | callout (`danger`) | región toast | - (estándar) | `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.ts:267-382` |
| Corridas de calibración (proceso largo) | Iniciar corrida, activar | toast `success` `courses.calibration.start.started` + `startedBody`; `GenericProgress` en la tabla; región oculta `announcement()` | callout (`danger`) `[live]="true"` | región toast + región oculta | Posible doble anuncio al iniciar | `src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.ts:236`, `333-336`, `530`; `.html:1`, `88` |
| Detalle de corrida | Publicar versión | toast `success` `courses.calibration.runDetail.published` y navega | callout (`danger`) `[live]="true"` | región toast | - (estándar) | `src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.ts:441`; `.html:161` |
| Corridas en sombra | Iniciar | toast `success` `courses.calibration.shadow.started` | callout (`danger`) | región toast | - | `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.ts:249`; `.html:71` |
| Panel de contexto | Guardar habilidades | toast `success` `courses.calibration.context.skills.saved` | callout (`danger`) | región toast | - | `src/app/features/course-calibration/ui/calibration-context-panel/calibration-context-panel.component.ts:171` |

### 2.6 Tienda y metas (`marketplace`)

| Pantalla | Acción | Éxito (componente + texto) | Error (componente + texto) | Anuncio a lector | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| Publicar / editar oferta | Guardar | toast `success` (`marketplace.manage.saved`) y navega | callout (`danger`) en el formulario; pie propio `.footer-err` | región toast + callout | Error propio en el pie; sin `SKIP_ERROR_TOAST` (interceptor) | `src/app/features/marketplace/pages/publish-offer-page/publish-offer-page.component.ts:246`; `edit-offer-page.component.ts:259`; `src/app/features/marketplace/ui/offer-form/offer-form.component.ts:599` |
| Publicar / editar meta | Guardar | toast `success` `marketplace.goals.manage.toasts.saved` | callout (`danger`); errores de campo propios `.field-error` | región toast | 4 errores de campo propios | `src/app/features/marketplace/pages/publish-goal-page/publish-goal-page.component.ts:265`; `edit-goal-page.component.ts:294`; `src/app/features/marketplace/ui/goal-form/goal-form.component.ts:151-436` |
| Gestión de metas | Publicar, cancelar, descartar | toast `success` `marketplace.goals.manage.toasts.*` | toast `error` (`marketErrorMessage`) **+ interceptor** | región toast (dos toasts de error) | Error doble | `src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:499-546`; `course-goals-manage-page.component.ts:551-617` |
| Catálogo (gestión) | Volver a tienda, pausar | toast `success`/`info`/`error` | toast `error` + propio `.error` en el toggle | región toast | Error doble | `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:508-519`; `src/app/features/marketplace/ui/offer-status-toggle/offer-status-toggle.component.ts:88` |
| Catálogo (alumno) | Comprar | toast `success` `confirmation.title` + `detail`; estado del pedido en callout | callout (`danger`) en `offer-purchase` | región toast + callout | - | `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:772`; `src/app/features/marketplace/ui/order-status/order-status.component.ts:26`, `52` |

### 2.7 Perfil (`profile`)

| Pantalla | Acción | Éxito (componente + texto) | Error (componente + texto) | Anuncio a lector | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/profile` | Color, banner, preferencias | toast `success` `profile.appearance.saved`, `profile.banner.updated`, `.removed`; toast `info` `resetDone` | callout (`danger`); propio `<p role="alert">` en preferencias; propios en `profile-identity` | región toast | Errores propios | `src/app/features/profile/pages/profile-page/profile-page.component.ts:460-594`; `.html:269`; `src/app/features/profile/ui/profile-identity/profile-identity.component.ts:83`, `105` |
| Datos del perfil | Guardar | - | callout (`danger`) dentro de `<div role="alert">`; errores de campo propios `.error` | doble | Anidado; errores propios | `src/app/features/profile/ui/profile-details-card/profile-details-card.component.html:44-121` |
| Cuenta Google / proveedores | Vincular, desvincular | toast `success` `profile.googleAccount.linkedToast`, `unlinkedToast` | toast `error` | región toast | - | `src/app/features/profile/ui/google-account-card/google-account-panel.component.ts:91-160`; `linked-providers.component.ts:95-161` |
| Email secundario | Guardar, quitar | toast `success` + callout (`success`) `sentNoticeTitle` | toast `error` | región toast + callout | Dos componentes de éxito en la misma tarjeta (acciones distintas) | `src/app/features/profile/ui/secondary-email-card/secondary-email-panel.component.ts:109-165`; `secondary-email-card.component.html:4` |
| 2FA (TOTP) | Desactivar | toast `success` `profile.totp.disabled` | callout (`danger`) | región toast | - (estándar) | `src/app/features/profile/ui/totp-card/totp-panel.component.ts:96`; `totp-card.component.html:57` |
| Sesiones activas | Cerrar sesión(es) | toast `success` `profile.sessions.closedOneTitle`/`closedAllTitle` | toast `error` | región toast | - | `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.ts:220`, `231` |
| Solicitud de lista blanca | Enviar | **`GenericModal`** con `profile.whitelistRequest.sentTitle` | mismo modal con el error | diálogo | Modal como aviso de resultado | `src/app/features/profile/pages/whitelist-request-page/whitelist-request-page.component.ts:59-95`; `.html:39-52` |

### 2.8 Chat, roadmap, notificaciones, economía y resto

| Pantalla | Acción | Éxito (componente + texto) | Error (componente + texto) | Anuncio a lector | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| Chat (escritorio) | Abrir conversación | Abre | toast `error` "Esa conversación todavía no está habilitada.", "No se pudo abrir la conversación." | región toast | Textos fijos; sin `SKIP_ERROR_TOAST` | `src/app/features/chat/pages/chat-desk/chat-desk.component.ts:534`, `537` |
| Canal del curso / directo | Silenciar | - | toast `error` `chat.mute.error` | región toast | Éxito sin aviso (el estado del botón cambia) | `src/app/features/chat/pages/course-channel-page/course-channel-page.component.ts:288`; `direct-conversation-page.component.ts:232` |
| Apelaciones | Apelar, resolver | toast `success` `chat.appeal.successToast` | callout (`red`) "Error al enviar el dictamen"; propio `.resolution-modal__error-msg` | región toast | Títulos fijos; legacy | `src/app/features/chat/ui/chat-appeal-dock/chat-appeal-dock.component.ts:81`; `appeal-resolution-modal.component.ts:40`, `92` |
| Roadmap (editor y mundo) | Mover/crear nodos (autoguardado) | toast `success` deduplicado (`SaveFeedbackService`); `mentorEditor.saved` | toast `error` deduplicado; propio `.mentor-error` | región toast | Referencia de buena práctica (dedup) | `src/app/features/roadmap/data-access/feedback/save-feedback.service.ts:25-38`; `src/app/features/roadmap/pages/course-editor-page/course-editor-page.component.ts:144`; `src/app/features/roadmap/ui/mentor-editor/mentor-editor.component.html:68` |
| Asistente de nodos / diálogo de entidad | Crear | - | callouts dentro de `<div aria-live="polite">` | doble | Anidado | `src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:387-403`; `entity-editor-dialog.component.html:139-155` |
| Abrir desafío desde el roadmap | Abrir intento | - | toast `error`/`info` `attemptGate.*` | región toast | Fallo como `info` (`attemptGate.openFailed`) | `src/app/features/roadmap/data-access/challenge-attempt/challenge-attempt.service.ts:87-152` |
| Notificaciones | Llega mensaje de chat | toast `info` con título y cuerpo | propio `.bell-error`, `.panel__alert`, `.filters-error` | región toast + roles propios | Errores propios | `src/app/features/notifications/data-access/services/notifications.service.ts:382`; `ui/notification-bell/notification-bell.component.html:51`; `ui/external-groups-panel/external-groups-panel.component.ts:55` |
| Economía (inventario) | Equipar ítems | **-** (cambia el inventario) | propio `<p class="status error" role="alert">`; "Guardando" en `<p role="status">` propio | rol propio | Éxito silencioso; duplica callout | `src/app/features/accounting/pages/accounting-page/accounting-page.component.ts:291-307`; `src/app/features/accounting/ui/economy-inventory/economy-inventory.component.html:179-182` |
| Gobernanza IA | Operar alertas | - | callout (`red`) "Error en la operación" dentro de `<div role="alert" aria-live="assertive">` | doble | Anidado; título fijo; legacy | `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:67-80` |
| Encuestas / tutor IA | Cargar, chatear | - | callout (`red`) title "Error" | callout | Título fijo; legacy | `src/app/features/surveys/pages/survey-list-page/survey-list-page.component.ts:22`; `src/app/features/ai-tutor/pages/ai-chat-page/ai-chat-page.component.ts:26` |
| Botón copiar (compartido) | Copiar | toast `success` `copiedMessage()` | toast `error` "No se pudo copiar" | región toast | Texto fijo | `src/app/shared/ui/copy-button/copy-button.component.ts:43`, `45` |
| Shell (`core/layout`) | Cerrar sesión | Navega a `/login` | Navega a `/login` (sin mensaje) | ninguno | Aceptable: el resultado es la navegación | `src/app/core/layout/main-layout/main-layout.component.ts:376-381` |
| Shell (`core/layout`) | Aviso de términos ("Entendido", aceptar) | Cierra el aviso | `[error]="termsNoticeError()"` hacia el banner | callout del banner | - | `src/app/core/layout/main-layout/main-layout.component.ts:69-74`, `384-416` |
| App (global) | Cualquier error `ProblemDetails` | - | toast `error` `apiError.message` | región toast | Se suma al feedback de la pantalla (D1) | `src/app/core/interceptors/auth.interceptor.ts:207-211` |

## 3. Desvíos ordenados por impacto

Impacto = pantallas afectadas y si lo ve la persona (V = visible, L = solo lector de pantalla).

| # | Desvío | Alcance | V/L | Evidencia |
| --- | --- | --- | --- | --- |
| D1 | **Error duplicado por canales globales.** El `authInterceptor` muestra un toast por cada `ProblemDetails` salvo `INLINE_HANDLED`/`SKIP_ERROR_TOAST`, y el `adminErrorInterceptor` suma el banner del Backoffice a toda mutación fallida de `/api/backoffice/**`. Las pantallas que explican el error en línea o con su propio toast lo repiten. | Todas las pantallas de `marketplace`, `chat`, `profile`, `admin/pages` (usuarios, lista blanca), `admin/slices/18-legal-terms` (sin `SKIP_ERROR_TOAST`), y todas las mutaciones del Backoffice (`parameters`, `system-settings`, `reports/exports`, `alerts`). | V + L | `src/app/core/interceptors/auth.interceptor.ts:207-211`; `admin-error.interceptor.ts:41-53`; ejemplos: `system-settings-page.component.ts:476-480` (campo + toast + banner + interceptor), `parameter-catalog-page.component.ts:341-344` (modal + banner + interceptor), `goal-detail-manage-page.component.ts:505-509` (toast + interceptor), `user-delete-dialog.component.ts:142` (inline + interceptor), `legal-terms-page.component.ts:812-818` |
| D2 | **Mismo resultado por dos o tres componentes a la vez** (toast + callout, o toast + error de campo). | 5 flujos verificados. | V + L | `cohort-roster-page.component.ts:434-435` y `72-76` (y `447` con `success` para "nada agregado"); `report-export-tracker.service.ts:149-151` y `report-export-panel.component.html:10-11`; `cohort-participants-page.component.ts:832-834` (modal + callout + toast); `whitelist-admin-page.component.ts:414-415`; `forgot-password-page.component.ts:103` vs `.html:43` |
| D3 | **Callouts anidados en regiones vivas** (sin `[live]="false"`) y callouts con `role` en el host: el lector anuncia dos o tres veces. Incluye 6 `<main aria-live="polite">` en `courses` que convierten toda la sección en región viva. | 56 callouts anidados en 34 archivos + 9 con rol en el host + el banner del Backoffice. | L | Detector propio (sección 0): por ejemplo `golden-set-editor-page.component.html:140-142`, `attendance-manual-page.component.ts:157-159`, `challenge-list-page.component.html:122-131`, `governance-alerts-page.component.ts:67-68`, `admin-error-banner.component.ts:23-30`; host con rol: `challenge-detail-page.component.html:50`, `60`, `70`, `234`, `change-password-form.component.html:65`; `<main aria-live>`: `course-list-page.component.ts:222`, `cohort-roster-page.component.ts:71`, `cohort-sections-page.component.ts:110`, `cohort-section-detail-page.component.ts:96`, `section-settings-page.component.ts:120`, `cohort-invitations-page.component.html:97` |
| D4 | **Dos convenciones de éxito**: toast (80 llamadas `success`/`info`, 9 features) contra callout de éxito (30 instancias, concentradas en `courses` y `challenges`). Dentro de `courses` conviven las dos (`cohort-layout-page.component.ts:337` usa toast). | ~25 pantallas con callout de éxito. | V | Sección 2.3 y 2.4; `cohort-settings-page.component.ts:179-233`, `course-list-page.component.ts:156-180`, `question-editor-page.component.html:50` |
| D5 | **Acciones sin aviso de éxito** (solo recarga, cierre o navegación implícita) y sin anuncio. | 5 acciones verificadas. | V + L | `parameter-catalog-page.component.ts:336-340`; `legal-terms-page.component.ts:773-777`, `806-810`; `section-resources-container.component.ts:189-191`; `accounting-page.component.ts:297-303` |
| D6 | **Tonos legacy y tono equivocado**: 111 callouts (23 %) y 12 toasts con `red`/`green`/`gold`/`neutral`/`cyan`. `gold` se ve como advertencia: el éxito "Guardado" del workspace y la "evaluación registrada" aparecen en amarillo, y un error de archivo también. | 8 features (`courses` 49, `challenges` 34, `chat` 14, `admin` 6, `ia-governance` 4, `notifications` 2, `surveys` 1, `ai-tutor` 1). | V | `attempt-workspace-page.component.ts:207`, `234`; `roster-upload-modal.component.ts:180`; `cohort-participants-page.component.ts:815-1089`; mapeo en `fesm2022:4457-4463` |
| D7 | **Textos fijos en español**: 20 llamadas de toast en 7 archivos, 51 callouts con `title="..."` literal (33 en `admin`), el outlet `<generic-toast />` sin etiquetas traducidas y el banner del Backoffice ("Notificaciones administrativas", "Descartar"). | 9 features + shell. | V + L | `app.component.ts:13`; `whitelist-admin-page.component.ts:244-464`; `kpi-dashboard-page.component.ts:229-256`; `report-export-tracker.service.ts:151-153`; `chat-desk.component.ts:534-537`; `copy-button.component.ts:45`; `admin-error-banner.component.ts:27`, `39-41` |
| D8 | **Implementaciones propias que duplican el kit**: 12 bloques `.alert`/`.alert-danger` (callout), 104 errores de campo propios en 61 archivos (input `error`), 56 regiones ocultas con 4 clases distintas y 67 redefiniciones locales de `.sr-only`/`.visually-hidden` aunque `kit.css` ya trae `tpi-sr-only`; 0 usos de `LiveAnnouncer`. | 15 features. | V (estilo distinto) + L | Sección 2; `register-page.component.html:115`, `user-create-page.component.html:80`, `goal-form.component.ts:151`, `trigger-form-modal.component.ts:117-255`, `profile-details-card.component.html:44-109` |
| D9 | **Validación o error de formulario en toast** (el toast desaparece y no queda junto al campo). | 3 pantallas. | V | `whitelist-admin-page.component.ts:415`; `rubric-authoring-tab.component.ts:140`; `forgot-password-page.component.ts:103` |
| D10 | **Duraciones y forma del mensaje del toast**: 6000/8000 ms en el envoltorio y 4000 ms en participantes; el envoltorio concatena `título: detalle` en una sola línea. | 1 pantalla con duración distinta; todas con el formato concatenado. | V | `core/services/toast.service.ts:25-47`; `cohort-participants-page.component.ts:139` |

## 4. Propuesta de estándar

### 4.1 Reglas: cuándo toast, cuándo callout, cuándo inline

| Situación | Componente | Tono | Duración / vida | Anuncio |
| --- | --- | --- | --- | --- |
| La acción salió bien (guardar, borrar, publicar, enviar, copiar) | **Toast** por `ToastService` de `core/services/toast.service.ts` | `success` | 6000 ms (valor del envoltorio) | Región `polite` del kit. Nada más. |
| La acción salió bien y el resultado necesita una acción o un dato que hay que leer con calma (descargar el archivo, código generado, "siguiente paso") | **`GenericCallout`** en la pantalla, con la acción en el slot `[action]` | `success` | Hasta que se cierra o se cambia de pantalla | `live` por defecto. **Sin toast adicional.** |
| Error de un campo | Input **`error`** del componente del kit (`GenericInput`, `GenericSelect`, ...) | - | Mientras siga inválido | Lo resuelve el campo; foco al primer campo inválido al enviar. |
| Fallo al enviar un formulario, o fallo al cargar la pantalla | **`GenericCallout`** junto a lo que falló, con "Reintentar" en `[action]` (o `GenericEmptyState` si no hay contenido) | `danger` | Hasta corregir o reintentar | `live` por defecto (`role="alert"`). La petición lleva `SKIP_ERROR_TOAST`. |
| Fallo puntual de una acción sin formulario (acción de fila, toggle, abrir, red, 403) | **Toast** | `danger` | 8000 ms (envoltorio) | `role="alert"` del kit. Si lo muestra el interceptor, la pantalla no agrega otro. |
| Aviso que no bloquea (cambió la lista, sesión por vencer) | Toast `info`/`warning` si es pasajero; callout `info`/`warning` si es un estado de la pantalla | `info` / `warning` | 6000 ms / persistente | Región del toast o del callout. |
| Proceso largo (exportar, calibrar, importar, generar con IA) | Al iniciar: toast `info` "Empezó, te avisamos". Durante: `GenericProgress` o callout `info` con el estado en la pantalla. Al terminar: **un** aviso: callout `success`/`danger` si la persona sigue en la pantalla, toast si pudo haberse ido. | `info` → `success` / `danger` | - | Un único canal por evento; estados intermedios solo en hitos (no cada segundo). |
| Destructiva | Confirmación previa con `GenericConfirmModal` (`destructive`), resultado como cualquier acción (toast `success` / `danger`) | - | - | - |
| Anuncio sin elemento visible (contador de resultados, posición, paginado) | `LiveAnnouncer` de `@angular/cdk/a11y` detrás de un servicio de `core/` | - | - | `polite`; reemplaza las regiones ocultas propias. |

Reglas transversales:

1. **Un mensaje, un canal.** Nunca toast y callout para el mismo evento. Un callout dentro de una región viva del host lleva `[live]="false"`, y ningún callout lleva `role` en el host.
2. **El interceptor es dueño del toast de error genérico.** Toda petición cuyo error explica la pantalla (formulario, carga, banner) se marca con `SKIP_ERROR_TOAST` en su servicio de `data-access`. La pantalla nunca hace `toast.error` para un error que el interceptor ya mostró.
3. **Solo tonos actuales**: `info`, `success`, `warning`, `danger` (y `neutral` solo en toast). Nada de `red`, `green`, `gold`, `cyan`.
4. **Todo texto pasa por `t`**, incluidos los títulos de callout y las etiquetas del outlet de toasts.
5. **Siempre por el envoltorio** `core/services/toast.service.ts` (no inyectar el `ToastService` del kit en features), sin duraciones propias.
6. Los botones muestran el progreso deshabilitándose y cambiando el texto ("Guardando…"), porque `GenericButton` no tiene `loading`.

### 4.2 Snippet de referencia

Outlet en el shell (claves nuevas `common.toast.region` y `common.toast.dismiss`):

```html
<!-- src/app/app.component.ts -->
<generic-toast
  [regionLabel]="'common.toast.region' | t"
  [dismissLabel]="'common.toast.dismiss' | t"
/>
```

Servicio de `data-access` cuyo error se explica en la pantalla:

```ts
import { HttpContext } from '@angular/common/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';

const inlineErrors = { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };

update(id: string, body: ThingUpdate) {
  return this.http.put<Thing, ThingUpdate>(`/v1/things/${id}`, body, inlineErrors);
}
```

Página (container):

```ts
private readonly toast = inject(ToastService); // core/services/toast.service.ts
protected readonly saving = signal(false);
protected readonly submitError = signal<string | null>(null);

save(): void {
  this.saving.set(true);
  this.submitError.set(null);
  this.things.update(this.id(), this.form.getRawValue()).subscribe({
    next: () => {
      this.saving.set(false);
      this.toast.success(this.i18n.t('things.edit.saved'));       // éxito: solo toast
    },
    error: (error: unknown) => {
      this.saving.set(false);
      this.submitError.set(thingErrorMessage(this.i18n, error));  // error: solo callout
    },
  });
}

remove(row: Thing): void {
  this.things.remove(row.id).subscribe({
    next: () => this.toast.success(this.i18n.t('things.list.removed', { name: row.name })),
    // sin `error`: el toast `danger` lo muestra el interceptor
  });
}
```

```html
<generic-input
  [label]="'things.edit.name' | t"
  [error]="nameError() | t"
  formControlName="name"
/>

@if (submitError(); as message) {
  <generic-callout tone="danger" [title]="'things.edit.errorTitle' | t">
    <p>{{ message }}</p>
    <generic-button action variant="ghost" size="sm" (click)="save()">
      {{ 'common.retry' | t }}
    </generic-button>
  </generic-callout>
}

<generic-button variant="primary" type="submit" [disabled]="saving()">
  {{ (saving() ? 'common.saving' : 'common.save') | t }}
</generic-button>
```

Callout dentro de una región viva que ya existe (caso de los paneles de asistencia o del banner del Backoffice):

```html
<div class="feedback" aria-live="polite">
  @if (feedback(); as message) {
    <generic-callout [live]="false" [tone]="feedbackIsError() ? 'danger' : 'success'">
      <p>{{ message }}</p>
    </generic-callout>
  }
</div>
```

## 5. Faltantes del kit: borrador de issue para `2026-P4-FE/2026-PIV-TPI-UI-KIT` (no publicado)

> **Título**: `feat(ui): toast actions, title/detail, dedupe key and callout dismiss`
>
> **Labels**: `enhancement`
>
> **1. Componente / cambio**
>
> - `ToastService.show`: opciones nuevas `title?`, `action?: { label: string; run: () => void }` y `key?: string`.
> - `GenericToast`: render del título en negrita, del botón de acción y de la región con etiquetas ya provistas por input (sin cambios de API).
> - `GenericCallout`: inputs `dismissible` y `dismissLabel`, output `dismissed`.
> - `GenericButton`: input `busy` (deshabilita, pone `aria-busy="true"` y conserva el ancho).
>
> **2. Caso de uso**
>
> - Deshacer o reintentar desde el toast: `docs/skills/nielsen-heuristics/SKILL.md:16` pide "toast with Undo" para acciones destructivas y hoy `show(message, { tone, duration })` no lo permite (`2026-p4-fe-ui.d.ts:861-864`). Pantallas: baja de participantes (`cohort-participants-page`), quitar email de la lista blanca, quitar material de una sección, descartar metas.
> - Título y detalle: el frontend concatena `título: detalle` en un único `message` (`src/app/core/services/toast.service.ts:25-31`); varias pantallas pasan título y detalle por separado (por ejemplo `system-settings-page.component.ts:462-465`, `llm-providers-panel.component.ts:295-298`, `report-export-tracker.service.ts:151`).
> - Deduplicar: el roadmap tuvo que escribir su propio servicio para no apilar toasts iguales en el autoguardado (`src/app/features/roadmap/data-access/feedback/save-feedback.service.ts:25-38`). Con `key`, un toast nuevo con la misma clave reemplaza al anterior.
> - Callout descartable: el banner de errores del Backoffice compone un botón "Descartar" dentro del cuerpo del callout (`admin-error-banner.component.ts:30-43`); el aviso "archivo listo" de exportaciones hace lo mismo (`report-export-panel.component.html:27-28`).
> - Botón ocupado: 0.10 sigue sin `loading` (`GenericButton`: `variant`, `size`, `type`, `disabled`, `iconOnly`, `block`, `ariaLabel`, `ariaExpanded`, `ariaControls`, `destructive`); cada pantalla cambia el texto a mano.
>
> **3. API propuesta**
>
> ```ts
> show(message: string, options?: {
>   tone?: GenericToastTone;
>   duration?: number;           // 4000 por defecto; con `action`, 0 o >= 8000 recomendado
>   title?: string;
>   action?: { label: string; run: () => void };
>   key?: string;                // reemplaza el toast vivo con la misma clave
> }): string;
> ```
>
> ```html
> <generic-callout tone="success" dismissible [dismissLabel]="'Cerrar aviso'" (dismissed)="...">
> <generic-button variant="primary" [busy]="saving()">Guardar</generic-button>
> ```
>
> **4. Estados**: default, hover, focus (acción del toast y botón de cerrar del callout), active, disabled, busy (botón), toast con acción pausado mientras tiene foco.
>
> **5. Accesibilidad**
>
> - La acción del toast es un `<button>` alcanzable con Tab; con acción, el toast no se cierra solo mientras el foco o el puntero estén dentro (ya existe `pause()`), y la duración mínima respeta WCAG 2.2.1.
> - A verificar en el kit: hoy cada toast `danger` lleva `role="alert"` dentro de un contenedor `aria-live="polite"` (plantilla de `GenericToast`); algunos lectores pueden anunciarlo dos veces. Proponer una sola región por tono.
> - `dismissed` del callout devuelve el foco a un elemento lógico (lo decide el consumidor) y el botón tiene nombre accesible por `dismissLabel`.
> - `busy` expone `aria-busy="true"` y mantiene `disabled`.
>
> **6. Por qué no alcanza lo actual**: `ToastService` solo recibe texto, tono y duración; `GenericCallout` solo proyecta contenido y una acción; `GenericButton` no tiene estado de carga. Las pantallas lo resuelven con piezas propias que divergen (sección 2 de `docs/audits/ui-standardization/11-feedback.md`).

No es un faltante del kit: el anuncio sin elemento visible ya lo cubre `LiveAnnouncer` de `@angular/cdk/a11y` (dependencia del repo), y las etiquetas del outlet ya son inputs de `GenericToast`.

## 6. Tareas de migración por feature

Tamaño: **S** = menos de 1 día, cambios mecánicos en pocos archivos; **M** = 1 a 3 días o lógica de varias pantallas; **L** = más de 3 días o cambia un contrato compartido.

| # | Feature / ámbito | Tarea | Tamaño | Archivos principales |
| --- | --- | --- | --- | --- |
| 1 | `core` | Traducir las etiquetas del outlet de toasts; crear `AnnouncerService` sobre `LiveAnnouncer`; documentar en `AGENTS.md` las reglas de 4.1. | S | `src/app/app.component.ts:13`; `src/app/core/services/` |
| 2 | `core` + `admin/08` | Decidir un solo canal global de error: que el `adminErrorInterceptor` respete `SKIP_ERROR_TOAST` y que el `authInterceptor` no toastee las rutas `/api/backoffice/**` que ya van al banner (o retirar el banner y quedarse con el toast). Pasar el banner a `[live]="false"` y a `t`. | M | `auth.interceptor.ts:207-211`; `admin-error.interceptor.ts:41-53`; `admin-error-banner.component.ts:23-45` |
| 3 | `admin` | Marcar `SKIP_ERROR_TOAST` en usuarios, lista blanca, legal-terms y parámetros; mensaje de éxito en guardar parámetro y en borrar/cancelar términos; quitar el toast de validación de `whitelist-admin-page:415`; pasar a `t` los 9 toasts de lista blanca, 5 de KPI, 2 de exportaciones y los 33 títulos fijos; reemplazar los `.alert` de usuarios por callout; unificar el aviso de exportación (callout o toast, no ambos). | L | Filas de la sección 2.2 |
| 4 | `courses` | Pasar los callouts de éxito a toast (salvo los que llevan acción); quitar `aria-live` de los 6 `<main>`; `[live]="false"` en los callouts de asistencia, CSV y escaneo; en participantes usar el envoltorio, tonos actuales y un solo canal de error; en padrón quitar el toast o el callout duplicado y usar `info` para "nada agregado"; aviso al quitar material; 49 tonos legacy. | L | Filas de la sección 2.3 |
| 5 | `challenges` | Quitar `role` del host en 8 callouts; `[live]="false"` en los anidados de lista y marketplace; `gold` → `success` en el workspace (`207`, `234`) y resto de tonos legacy (34); errores propios de quiz y borrador a callout o input `error`. | M | Filas de la sección 2.4 |
| 6 | `course-calibration` | `[live]="false"` en los 6 callouts dentro de `.feedback`; revisar el doble anuncio al iniciar corridas; error de campo propio de `golden-set-case`. | S | Filas de la sección 2.5 |
| 7 | `marketplace` | `SKIP_ERROR_TOAST` en los servicios de metas y catálogo (o quitar el `toast.error` de la página); errores de campo de `goal-form` y pie de `offer-form` al input `error`/callout. | M | Filas de la sección 2.6 |
| 8 | `auth` + `onboarding` | Reemplazar 10 `.alert`/`.notice-error` por callout; quitar `role` del host en `change-password-form`; un solo canal de error en `forgot-password` y `verify-2fa`; títulos a `t`; texto del aviso de vinculación GitHub a `t`. | M | Filas de la sección 2.1 |
| 9 | `profile` | Callout de datos del perfil fuera del `role="alert"`; errores propios de `profile-identity` y preferencias a callout; reemplazar el modal de solicitud de lista blanca por callout o toast; `SKIP_ERROR_TOAST` en los servicios que muestran el error en línea. | M | Filas de la sección 2.7 |
| 10 | `chat` | Textos fijos de `chat-desk` y apelaciones a `t`; 14 tonos legacy; error propio del modal de dictamen al callout. | S | Filas de la sección 2.8 |
| 11 | `roadmap` | `[live]="false"` en asistente de nodos y diálogo de entidad; `attemptGate.openFailed` como `danger` o `warning`, no `info`; error propio del editor de mentor. Mantener `SaveFeedbackService` como referencia (y migrarlo a `key` cuando exista en el kit). | S | Filas de la sección 2.8 |
| 12 | `notifications`, `accounting`, `ia-governance`, `surveys`, `ai-tutor`, `shared` | Errores propios a callout; aviso de éxito al equipar; anidados de gobernanza; tonos legacy y títulos "Error" fijos; texto de `copy-button` a `t`. | S | Filas de la sección 2.8 |
| 13 | Todas | Reemplazar las 56 regiones ocultas y las 67 clases `sr-only`/`visually-hidden` locales por `AnnouncerService` o `tpi-sr-only` del kit, empezando por las que repiten un toast. | M | Sección 1 y D8 |
