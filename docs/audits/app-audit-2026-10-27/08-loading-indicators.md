# 08. Indicadores de carga

Parte de la auditoría del 2026-10-27 sobre `develop` (`dccf82ba5`). Informe completo: [`../app-audit-2026-10-27.md`](../app-audit-2026-10-27.md). Índice de temas: [`README.md`](README.md).

Hoy no hay un solo spinner: conviven varios componentes de carga, tamaños distintos, spinners dentro de botones, cargas que son solo texto y animaciones propias. Este documento junta el inventario, la propuesta para dejar un único spinner y los hallazgos ligados a la carga (pantallas que no muestran que están cargando, cargas que nunca terminan, recargas que borran el contenido).

## Inventario y propuesta

### Qué hay hoy (conteo en todo `src/app`, sin specs)

| Indicador                               | Usos                   | Archivos    | Observación                                                                                                                                                                                                                              |
| --------------------------------------- | ---------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `generic-spinner`                       | 142                    | 111         | Se usa en 4 variantes: `size="sm"` (80), sin `size` (44), `size="lg"` (12) y `size="md"` (6).                                                                                                                                            |
| `generic-page-loading`                  | 40                     | 35          | Primera carga de páginas de detalle o formulario.                                                                                                                                                                                        |
| `generic-skeleton`                      | 283                    | 156         | Listas, tablas y secciones.                                                                                                                                                                                                              |
| `generic-progress` usado como cargador  | ver tabla por pantalla |             | En algunas pantallas es una barra de progreso real y en otras se usa como indicador de carga.                                                                                                                                            |
| Solo texto ("Cargando…") sin componente | 62                     | ver Anexo A | Detectados pantalla por pantalla; no anuncian carga a lectores de pantalla ni reservan el espacio.                                                                                                                                       |
| Animaciones propias                     | 2                      | 2           | `rig-spin` en `src/app/features/auth/ui/auth-stage/auth-stage.css:87`, `:94` y `veil-spin` en `src/app/features/roadmap/ui/shop-interior/shop-interior.component.css:148`, `:171` (el roadmap queda fuera de la estandarización visual). |
| Spinner dentro de un botón              | 20                     | 12          | El estándar no lo admite (ver la lista abajo).                                                                                                                                                                                           |
| `generic-spinner` sin `label`           | 5                      | 5           | Un lector de pantalla no anuncia qué se está cargando (ver la lista abajo).                                                                                                                                                              |

**Conclusión:** no hay un solo spinner. Conviven 4 componentes de carga, el spinner aparece en 4 tamaños distintos (44 veces sin tamaño), hay spinners dentro de botones, 62 cargas que son solo texto y animaciones propias (2 keyframes de giro; el recorrido pantalla por pantalla encontró 4 indicadores con CSS propio en total).

### Propuesta para estandarizar en uno solo

Según `docs/skills/ui-standardization/references/standards.md` (sección 4. Loading), cada situación lleva un solo indicador, y el único spinner admitido es el del kit en tamaño `sm`:

| Situación                                                            | Usar                                                                                         | Sacar                                                              |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Primera carga de una página de detalle, un formulario o un workspace | `generic-page-loading` siempre montado, con `[loading]="res.isLoading() && !res.hasValue()"` | spinners sueltos `md`, `lg` o sin tamaño en el centro de la página |
| Primera carga de una lista, una tabla o una sección                  | `generic-skeleton` con la forma de la vista, tantos como el tamaño de página                 | spinners en listas                                                 |
| Acción de un botón (guardar, enviar, comprar)                        | `[disabled]="saving()"` más el texto cambiado ("Guardando…")                                 | **todo** spinner dentro de un botón (los 20 de abajo)              |
| Carga chica en línea (un panel, un contador)                         | `generic-spinner size="sm"` con `label` traducido                                            | tamaños `md`, `lg` y sin `size`, y animaciones propias             |

Con esto queda **un único spinner** en toda la app: `generic-spinner size="sm"` con `label`, el mismo que usa `generic-page-loading` adentro. Hay que migrar 62 spinners que no son `sm` (44 sin tamaño, 12 `lg` y 6 `md`), sacar los 20 que están dentro de botones, agregar el `label` a 5, reemplazar las 62 cargas de solo texto por `generic-skeleton` o `generic-page-loading` según el caso, y reemplazar los indicadores con CSS propio fuera del roadmap.

**Spinners dentro de botones (sacar):**
`src/app/features/admin/slices/10-llm-models/ui/chat-moderation-card/chat-moderation-card.component.html:178`, `:250` ·
`src/app/features/admin/slices/10-llm-models/ui/llm-function-card/llm-function-card.component.html:184`, `:338`, `:431` ·
`src/app/features/community/pages/thread-page/thread-page.component.html:230`, `:445`, `:604`, `:763` ·
`src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:503` ·
`src/app/features/courses/ui/cohort-archive-card/cohort-archive-card.component.ts:115` ·
`src/app/features/marketplace/ui/purchase-button/purchase-button.component.ts:17` ·
`src/app/features/notifications/ui/course-alert-rules/course-alert-rules.component.html:73`, `:85` ·
`src/app/features/notifications/ui/discord-return-drawer/discord-return-drawer.component.ts:60` ·
`src/app/features/notifications/ui/external-groups-form/external-groups-form.component.html:60`, `:107` ·
`src/app/features/notifications/ui/notification-bell/notification-bell.component.html:133` ·
`src/app/features/notifications/ui/notification-card/notification-card.component.ts:119` ·
`src/app/features/roadmap/ui/island-card/island-dock-card.component.ts:98` (roadmap).

**Spinners sin `label` (agregar el texto):**
`src/app/features/admin/slices/09-llm-providers/ui/llm-provider-status/llm-provider-status.component.ts:27` ·
`src/app/features/notifications/pages/discord-bot-callback-page/discord-bot-callback-page.component.ts:20` ·
`src/app/features/notifications/pages/discord-user-callback-page/discord-user-callback-page.component.ts:20` ·
`src/app/features/notifications/ui/discord-return-drawer/discord-return-drawer.component.ts:67` ·
`src/app/features/notifications/ui/external-groups-form/external-groups-form.component.html:68`.

**Spinners por módulo (conteo del componente):**

| Módulo             | `sm` | sin `size` | `md` | `lg` | `generic-page-loading` | `generic-skeleton` |
| ------------------ | ---- | ---------- | ---- | ---- | ---------------------- | ------------------ |
| accounting         | 0    | 0          | 0    | 0    | 2                      | 3                  |
| admin              | 14   | 0          | 0    | 1    | 2                      | 52                 |
| auth               | 4    | 1          | 0    | 0    | 1                      | 0                  |
| challenges         | 29   | 19         | 1    | 0    | 17                     | 49                 |
| chat               | 2    | 6          | 0    | 0    | 0                      | 4                  |
| community          | 7    | 0          | 1    | 0    | 1                      | 15                 |
| course-calibration | 0    | 0          | 0    | 0    | 0                      | 40                 |
| courses            | 7    | 11         | 0    | 0    | 7                      | 59                 |
| dashboard          | 0    | 0          | 0    | 0    | 0                      | 7                  |
| harbor             | 0    | 1          | 0    | 1    | 0                      | 0                  |
| ia-governance      | 0    | 2          | 0    | 0    | 0                      | 0                  |
| marketplace        | 3    | 0          | 0    | 0    | 2                      | 25                 |
| notifications      | 7    | 3          | 1    | 2    | 0                      | 13                 |
| onboarding         | 0    | 0          | 1    | 0    | 0                      | 0                  |
| profile            | 6    | 0          | 1    | 0    | 2                      | 0                  |
| ranking            | 0    | 0          | 0    | 0    | 0                      | 14                 |
| roadmap            | 15   | 0          | 1    | 8    | 6                      | 2                  |
| shared             | 0    | 1          | 0    | 0    | 0                      | 0                  |
| surveys            | 0    | 1          | 0    | 0    | 0                      | 0                  |

## Resumen

**36 hallazgos**: 0 de severidad Alta, 3 Media y 33 Baja.

| Módulo                                                    | Alta | Media | Baja | Total |
| --------------------------------------------------------- | ---- | ----- | ---- | ----- |
| Cursos                                                    | 0    | 2     | 10   | 12    |
| Desafíos teóricos y catálogo                              | 0    | 0     | 3    | 3     |
| Desafíos prácticos, evidencia y revisión                  | 0    | 1     | 0    | 1     |
| Roadmap y Onboarding                                      | 0    | 0     | 1    | 1     |
| Mercado, Economía, Harbor, Ranking, Dashboard y Encuestas | 0    | 0     | 5    | 5     |
| Comunidad, Chat y Notificaciones                          | 0    | 0     | 9    | 9     |
| Backoffice (Admin) y Gobernanza de IA                     | 0    | 0     | 5    | 5     |

## Hallazgos por módulo y pantalla

### Cursos

#### Mis cursos (alumno y docente) · `/courses` (`src/app/features/courses/pages/course-list-page/course-list-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                                                                                                       | Evidencia                                                                                                                                                                                                                                                                 | Sugerencia                                                                                  | Categoría original |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------ |
| 1   | Baja      | Estados fuera del estándar: la carga es un `generic-spinner` sin size que reemplaza el contenido en cada recarga (pestaña, página, reload); el error que vacía la región es un callout y no `app-error-state`; los éxitos de crear materia o curso quedan como callouts fijos y no como toast. | `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:123-139`, `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:196-224`, `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:264-280` | Skeleton en la primera carga, `aria-busy` en recargas, `app-error-state` y `toast.success`. | Otro               |

#### Responder encuesta · `/courses/:cohortId/survey` (`src/app/features/courses/pages/survey-respond-page/survey-respond-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                       | Evidencia                                                                                                                                                                                  | Sugerencia                                | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | ------------------ |
| 1   | Baja      | Primera carga con skeleton en vez de `GenericPageLoading`; error que vacía la página con callout en vez de `app-error-state`; Enviar deshabilitado mientras falten respuestas. | `src/app/features/courses/pages/survey-respond-page/survey-respond-page.component.ts:65-76`, `src/app/features/courses/pages/survey-respond-page/survey-respond-page.component.ts:200-203` | Secciones 4, 5 y decisión 6 del estándar. | Otro               |

#### Shell de cohorte · `/courses/:cohortId` (`src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                             | Evidencia                                                                                                                                                                                        | Sugerencia                              | Categoría original |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- | ------------------ |
| 1   | Media     | Datos de otra cohorte: el facade es root y `loadCohort` no limpia la anterior, así que `initialLoading` da false y header, nav y página hija muestran la cohorte previa hasta que llega la nueva.    | `src/app/features/courses/data-access/cohort-context.facade.ts:157-166`, `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:68`                                  | Resetear `cohort` al cambiar de id.     | Otro               |
| 2   | Media     | Drawer "Asignar profesores": no hay estado de carga ni de error de candidatos; mientras GET `/users` está en vuelo (o tras un error) la tabla dice "No hay usuarios que coincidan con la búsqueda.". | `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:352-367`, `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:83` | Skeleton mientras carga y error propio. | Otro               |

#### Contenido General · `/courses/:cohortId/general` (`src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                      | Evidencia                                                                                                                                                                                          | Sugerencia                                    | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------ |
| 1   | Baja      | Drawer "Editar sección": sin indicador mientras cargan restricciones y grupos (campos vacíos y editables); `saveError` es un `<p role="alert">` hecho a mano. | `src/app/features/courses/pages/cohort-general-page/section-editor-drawer.component.ts:293-314`, `src/app/features/courses/pages/cohort-general-page/section-editor-drawer.component.html:138-140` | Skeleton o disabled; `GenericCallout danger`. | Otro               |

#### Configuración del curso · `/courses/:cohortId/settings` (`src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                         | Evidencia                                                                                      | Sugerencia                                  | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------ |
| 1   | Baja      | Integración Git: el callout de error repite el mismo texto en título y cuerpo; spinner sin size. | `src/app/features/courses/ui/cohort-git-integration/cohort-git-integration.component.html:5-8` | Cuerpo con el paso siguiente; spinner `sm`. | Otro               |

#### Parámetros del curso · `/courses/:cohortId/parameters` (`src/app/features/courses/pages/cohort-parameters-page/cohort-parameters-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                        | Evidencia                                                                                          | Sugerencia              | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------- | ------------------ |
| 1   | Baja      | Carga con spinner y texto en vez de skeleton; en recargas la tabla se reemplaza por el spinner. | `src/app/features/courses/ui/cohort-parameters-editor/cohort-parameters-editor.component.ts:81-85` | Skeleton y `aria-busy`. | Otro               |

#### IA del curso · `/courses/:cohortId/settings/ai` (`src/app/features/courses/pages/cohort-ai-settings-page/cohort-ai-settings-page.component.ts`)

| #   | Severidad | Hallazgo                                                                   | Evidencia                                                                                                                                                                                                                                                                                 | Sugerencia                         | Categoría original |
| --- | --------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------ |
| 1   | Baja      | Skeletons sin el patrón accesible (sin `aria-busy` o sin texto de estado). | `src/app/features/courses/pages/cohort-ai-settings-page/cohort-ai-settings-page.component.html:43-46`, `src/app/features/courses/ui/course-ai-models/course-ai-models.component.html:14-17`, `src/app/features/courses/pages/my-keys-consumption/my-keys-consumption.component.html:8-10` | `aria-busy` y texto `tpi-sr-only`. | Otro               |

#### Consumo de IA · `/courses/:cohortId/ai-consumption` (`src/app/features/courses/pages/cohort-ai-consumption-page/cohort-ai-consumption-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                            | Evidencia                                                                                   | Sugerencia             | Categoría original |
| --- | --------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------- | ------------------ |
| 1   | Baja      | El skeleton de "Evolución" lleva `aria-hidden` sobre `generic-skeleton` y no tiene texto de estado. | `src/app/features/courses/pages/course-ai-activity/course-ai-activity.component.html:27-28` | Texto `role="status"`. | Otro               |

#### Créditos de IA · `/courses/:cohortId/ai-consumption/credits` (`src/app/features/courses/pages/cohort-ai-credits-page/cohort-ai-credits-page.component.ts`)

| #   | Severidad | Hallazgo                                                              | Evidencia                                                                                           | Sugerencia                | Categoría original |
| --- | --------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------- | ------------------ |
| 1   | Baja      | Cada `pool.reload()` reemplaza los montos por "Cargando créditos…".   | `src/app/features/courses/pages/cohort-ai-credits-page/cohort-ai-credits-page.component.html:31-33` | Indicador solo sin valor. | Otro               |
| 2   | Baja      | El skeleton del balance lleva `aria-hidden` sobre `generic-skeleton`. | `src/app/features/courses/pages/cohort-ai-credits-page/cohort-ai-credits-page.component.html:121`   | Quitar `aria-hidden`.     | Otro               |

#### Créditos del alumno · `/courses/:cohortId/ai-consumption/credits/students/:studentId` (`src/app/features/courses/pages/course-student-ai-credits-page/course-student-ai-credits-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                  | Evidencia                                                                                                                                                                                                      | Sugerencia                            | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------ |
| 1   | Baja      | Skeletons con `aria-hidden` sobre `generic-skeleton` y sin texto de estado en el detalle. | `src/app/features/courses/pages/course-student-ai-credits-page/course-student-ai-credits-page.component.html:122`, `src/app/features/courses/ui/course-credit-history/course-credit-history.component.html:30` | Quitar `aria-hidden` y agregar texto. | Otro               |

### Desafíos teóricos y catálogo

#### Catálogo de desafíos (docente) · `/challenges` (`src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                                                | Evidencia                                                                                                                                                                                                 | Sugerencia                                                          | Categoría original |
| --- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------ |
| 1   | Baja      | La carga se anuncia dos veces: un `<p role="status">` visible ("Cargando desafíos…") junto al skeleton y otra región `role="status"` oculta con el mismo texto. Además usa la clase local `.visually-hidden` en lugar de `tpi-sr-only`. | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:161-165`, `:169`; `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.css:262` | Una sola región `role="status"` siempre montada, con `tpi-sr-only`. | Otro               |

#### Catálogo compartido (marketplace) · `/challenges/marketplace` (`src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                              | Evidencia                                                                                                                | Sugerencia                                       | Categoría original |
| --- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ | ------------------ |
| 1   | Baja      | La clase `visually-hidden` no está definida en este componente (ni globalmente ni en el kit), así que el "Cargando…" que debería ser solo para lectores queda visible y se anuncia dos veces junto a `.announcement`. | `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:95-99`, `:51-57` | Borrar el bloque duplicado o usar `tpi-sr-only`. | Otro               |

#### Detalle de integridad · `/challenges/theoretical/integrity/:evaluationId` (`src/app/features/challenges/theoretical-challenges/pages/integrity-review-detail-page/integrity-review-detail-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                        | Evidencia                                                                                                                      | Sugerencia                       | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- | ------------------ |
| 1   | Baja      | [Formulario de contacto] `[attr.aria-expanded]` y `[attr.aria-busy]` van en el host `generic-button` y no llegan al botón real. | `src/app/features/challenges/theoretical-challenges/ui/integrity-contact-form/integrity-contact-form.component.html:12`, `:42` | Inputs `[ariaExpanded]` del kit. | Otro               |

### Desafíos prácticos, evidencia y revisión

#### Intento inline (Encontrá el bug / Completar código) · `/challenges/practical/attempts/:attemptId` (`src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                 | Evidencia                                                                                                                                           | Sugerencia                                                                                           | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------ |
| 1   | Media     | Si falla la lectura del intento, `generic-page-loading` queda con `[loading]` en `true` para siempre, porque `!attemptDetail()` nunca cambia. Se ve "Cargando…" al mismo tiempo que el callout de error. | `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:125-128`, `:129-135`, `:442-445` | Usar `attemptResource.isLoading() && !attemptDetail()`, o excluir el caso `attemptResource.error()`. | Otro               |

### Roadmap y Onboarding

#### Vincular proveedores y tour de bienvenida - `/onboarding` -> `/onboarding/github` (`src/app/features/onboarding/pages/github-link-page/github-link-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                 | Evidencia                                                                                | Sugerencia                                                                                     | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------ |
| 1   | Baja      | Estado "comprobando/entrando": `GenericSpinner size="md"` fuera de `GenericPageLoading` y el mismo texto se anuncia dos veces (label del spinner + `<p role="status">`). | `src/app/features/onboarding/pages/github-link-page/github-link-page.component.html:1-5` | Usar `GenericPageLoading` con `[loading]` o spinner `sm` sin el `<p role="status">` duplicado. | Otro               |

### Mercado, Economía, Harbor, Ranking, Dashboard y Encuestas

#### Tienda del curso · `/marketplace/course/:courseId/catalog` (`src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                       | Evidencia                                                                                   | Sugerencia                                                                                     | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------ |
| 1   | Baja      | El botón de compra muestra un `generic-spinner` adentro mientras procesa, contra el estándar (botón deshabilitado más un label que cambia). Además el label por defecto `'Comprar'` está hardcodeado, sin `t`. | `src/app/features/marketplace/ui/purchase-button/purchase-button.component.ts:39-41`, `:65` | Quitar el spinner y cambiar el label a "Comprando…" (traducido); sacar el default hardcodeado. | Otro               |

#### Detalle de oferta · `/marketplace/course/:courseId/offers/:offerId` (`src/app/features/marketplace/pages/offer-detail-page/offer-detail-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                                                         | Evidencia                                                                                    | Sugerencia                                                                                             | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------ |
| 1   | Baja      | Los estados no siguen el estándar: la primera carga del detalle usa `generic-skeleton` (debería ser `GenericPageLoading`); los estados "sin acceso" y "falló" son callouts en vez de `app-error-state`, y "sin acceso" no ofrece ninguna salida. | `src/app/features/marketplace/pages/offer-detail-page/offer-detail-page.component.ts:66-104` | `generic-page-loading` y `app-error-state` (403 sin retry, con un link a la vitrina en `stateAction`). | Otro               |

#### Subastas del curso · `/marketplace/course/:courseId/auctions` (`src/app/features/marketplace/pages/course-auctions-student-page/course-auctions-student-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                                                                                 | Evidencia                                                                                                                           | Sugerencia                                                           | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------ |
| 1   | Baja      | Las suscripciones no se limpian: `placeBid` y `withdrawBid` hacen `subscribe` sin `takeUntilDestroyed`, y el polling de la puja pendiente (`setTimeout` recursivo) sigue después de salir de la página, mostrando toasts y recargando recursos del componente destruido. | `src/app/features/marketplace/pages/course-auctions-student-page/course-auctions-student-page.component.ts:553`, `:584-634`, `:651` | `takeUntilDestroyed(destroyRef)` y cancelar el timer en `onDestroy`. | Otro               |

#### Detalle de meta · `/marketplace/course/:courseId/goals/:goalId` (`src/app/features/marketplace/pages/goal-detail-student-page/goal-detail-student-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                                         | Evidencia                                                                                                   | Sugerencia                                                                                       | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------ |
| 1   | Baja      | Los estados no siguen el estándar: "Meta no encontrada" no tiene salida (falta un link a las metas); la primera carga usa skeletons en vez de `GenericPageLoading`; el error de carga es un callout en vez de `app-error-state`. | `src/app/features/marketplace/pages/goal-detail-student-page/goal-detail-student-page.component.ts:101-125` | `generic-page-loading`, `app-error-state` y un link de vuelta a `/marketplace/course/:id/goals`. | Otro               |

#### Ranking · `/ranking` y `/ranking/:courseId` (`src/app/features/ranking/pages/ranking-page/ranking-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                       | Evidencia                                                                                                                                                        | Sugerencia                                      | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------ |
| 1   | Baja      | Drawer de detalle: mientras cargan las insignias se muestra "Todavía no hay insignias obtenidas en este curso", porque `badgesLoading` se calcula pero la plantilla no lo usa. | `src/app/features/ranking/ui/ranking-detail/ranking-detail.component.ts:241`, `src/app/features/ranking/ui/ranking-detail/ranking-detail.component.html:205-218` | Mostrar un skeleton mientras `badgesLoading()`. | Otro               |

### Comunidad, Chat y Notificaciones

#### Panel flotante de chat (topbar) · sin ruta propia; `/chat/**` y `/courses/:cohortId/chat` redirigen a `/dashboard` (`src/app/features/chat/pages/chat-panel-page/chat-panel-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                         | Evidencia                                                                                                    | Sugerencia                | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------- | ------------------ |
| 1   | Baja      | Difusión: paginador de mensajes hecho a mano (anterior/siguiente) en vez de `GenericPagination`, y estados vacío/carga como `<p class="difusion-empty">` en vez de `GenericEmptyState`/skeleton. | `src/app/features/chat/pages/chat-panel-page/chat-panel-page.component.html:519-548`, `:498-500`, `:606-608` | Usar componentes del kit. | Otro               |

#### Sala de grupo del curso (dentro del panel) · se abre desde el panel (`src/app/features/chat/pages/course-channel-page/course-channel-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                              | Evidencia                                                                               | Sugerencia                                                               | Categoría original |
| --- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------ |
| 1   | Baja      | Spinner sin `size` que reemplaza feed y compositor en cada recarga (reintentar, vaciar, saltar a un mensaje); el estándar pide mantener el contenido con `aria-busy`. | `src/app/features/chat/ui/course-channel-view/course-channel-view.component.ts:235-236` | Spinner solo en la primera carga (o skeleton) y `aria-busy` en recargas. | Otro               |

#### Conversación directa o grupo de amigos (dentro del panel) · se abre desde el panel (`src/app/features/chat/pages/direct-conversation-page/direct-conversation-page.component.ts`)

| #   | Severidad | Hallazgo                                                                   | Evidencia                                                                                         | Sugerencia                     | Categoría original |
| --- | --------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------ |
| 1   | Baja      | Spinner sin `size` que reemplaza la conversación completa en cada recarga. | `src/app/features/chat/ui/direct-conversation-view/direct-conversation-view.component.ts:158-159` | Igual que en la sala de grupo. | Otro               |

#### Componentes de chat sin ruta (no alcanzables) · sin ruta (`src/app/features/chat/chat.routes.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                                                                                                 | Evidencia                                                                                                 | Sugerencia                        | Categoría original |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------ |
| 1   | Baja      | `AdminSupportPageComponent`, `ChannelListPageComponent`, `ChatDeskComponent`, `TeacherDirectPageComponent` y `ChatNewGroupComponent` no se montan en ninguna ruta ni plantilla (las rutas de chat redirigen a `/dashboard`); son código muerto con spinners y manejo de errores propios. | `src/app/features/chat/chat.routes.ts:8-20`, `src/app/features/chat/data-access/redirect-chat.guard.ts:8` | Eliminarlos o volver a montarlos. | Otro               |

#### Campanita (topbar, todas las pantallas) · sin ruta (`src/app/features/notifications/ui/notification-bell/notification-bell.component.ts`)

| #   | Severidad | Hallazgo                                                                                                     | Evidencia                                                                                                                                                                                    | Sugerencia                                      | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------ |
| 1   | Baja      | Spinner sin `size` como carga inicial de la lista (estándar: skeleton) y spinner dentro del botón de acción. | `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:94-95`, `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:140-142` | Skeleton por fila; quitar el spinner del botón. | Otro               |

#### Centro de notificaciones: Historial · `/notifications` (`src/app/features/notifications/pages/notifications-page/notifications-page.component.ts`)

| #   | Severidad | Hallazgo                                          | Evidencia                                                                                    | Sugerencia                | Categoría original |
| --- | --------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------- | ------------------ |
| 1   | Baja      | Spinner dentro del botón de acción de la tarjeta. | `src/app/features/notifications/ui/notification-card/notification-card.component.ts:126-128` | Solo cambiar la etiqueta. | Otro               |

#### Centro de notificaciones: Invitaciones · `/notifications?tab=invitations` (`src/app/features/notifications/pages/notifications-page/notifications-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                       | Evidencia                                                                                                                                                                                               | Sugerencia                                        | Categoría original |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------ |
| 1   | Baja      | La carga de grupos no ofrece Reintentar, usa spinner sin `size` y el aviso de convocatoria cerrada usa el tono legacy `neutral` en un callout. | `src/app/features/notifications/ui/external-groups-panel/external-groups-panel.component.html:52`, `src/app/features/notifications/ui/external-groups-panel/external-groups-panel.component.html:57-62` | Callout con Reintentar, skeleton y `tone="info"`. | Otro               |

#### Callback de Discord (usuario) · `/notifications/discord/callback` (`src/app/features/notifications/pages/discord-user-callback-page/discord-user-callback-page.component.ts`)

| #   | Severidad | Hallazgo                                                                       | Evidencia                                                                                                    | Sugerencia            | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | --------------------- | ------------------ |
| 1   | Baja      | Carga con `generic-spinner size="lg"` suelto (estándar: `GenericPageLoading`). | `src/app/features/notifications/pages/discord-user-callback-page/discord-user-callback-page.component.ts:20` | `GenericPageLoading`. | Otro               |

#### Callback de Discord (bot) · `/notifications/discord/bot-callback` (`src/app/features/notifications/pages/discord-bot-callback-page/discord-bot-callback-page.component.ts`)

| #   | Severidad | Hallazgo                                      | Evidencia                                                                                                  | Sugerencia            | Categoría original |
| --- | --------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------- | ------------------ |
| 1   | Baja      | Carga con `generic-spinner size="lg"` suelto. | `src/app/features/notifications/pages/discord-bot-callback-page/discord-bot-callback-page.component.ts:20` | `GenericPageLoading`. | Otro               |

### Backoffice (Admin) y Gobernanza de IA

#### Catálogo de parámetros · `/admin/parameters` (`src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                  | Evidencia                                                                                                                                | Sugerencia                                              | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------ |
| 1   | Baja      | La primera carga de la lista usa un `generic-spinner size="lg"` en lugar del skeleton de filas; el botón "Nuevo" lleva un `+` como texto. | `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html:37-40`, `:20-22` | `GenericSkeleton` por fila; `generic-icon name="plus"`. | Otro               |

#### Modelos LLM por función · `/admin/llm/models` (`src/app/features/admin/slices/10-llm-models/pages/llm-functions-panel/llm-functions-panel.component.ts`)

| #   | Severidad | Hallazgo                                                                                                  | Evidencia                                                                                                                                                                                                                                                          | Sugerencia                             | Categoría original |
| --- | --------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | ------------------ |
| 1   | Baja      | Los botones "Probar" meten un `generic-spinner` dentro del botón (el estándar pide solo cambio de texto). | `src/app/features/admin/slices/10-llm-models/ui/llm-function-card/llm-function-card.component.html:194-201`, `:348-355`, `:441-448`; `src/app/features/admin/slices/10-llm-models/ui/chat-moderation-card/chat-moderation-card.component.html:191-198`, `:263-270` | Solo `[disabled]` y texto "Probando…". | Otro               |

#### Constructor de reportes y Exportación · `/admin/reports/builder` (`src/app/features/admin/slices/15-report-builder/pages/report-builder-page/report-builder-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                        | Evidencia                                                                                                             | Sugerencia                              | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------ |
| 1   | Baja      | Mientras se genera o se cambia de página, los resultados se reemplazan por un spinner (el estándar pide mantener el contenido con `aria-busy`). | `src/app/features/admin/slices/15-report-builder/pages/report-builder-page/report-builder-page.component.html:97-108` | Mantener la tabla y marcar `aria-busy`. | Otro               |

#### Alertas de gobernanza · `/admin/ia-governance/alerts` (`src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                            | Evidencia                                                                                                             | Sugerencia                                                                | Categoría original |
| --- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------ |
| 1   | Baja      | La lista se reemplaza por un `generic-spinner` sin `size` en cada carga, incluido el cambio de página; el punto "no leída" es un `<span>` con `aria-label` y sin rol, que los lectores no anuncian. | `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:105-108`, `:148-152` | Skeleton solo en la primera carga; `tpi-sr-only` con el texto "No leída". | Otro               |

#### Estado de calibración del curso · `/admin/ia-governance/calibration/:courseId` (`src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                                                                                                   | Evidencia                                                                                                                              | Sugerencia                                                  | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------ |
| 1   | Baja      | Página fuera de estándar: `<main>` dentro de la feature, tarjeta armada a mano (borde + radio + superficie + padding), `font-size` literales y colores hex de respaldo, `generic-button` con `routerLink` en lugar de `<a genericButton>` y un spinner sin `size` que reemplaza la página. | `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:78`, `:86-93`, `:96-99`, `:232-295` | `<app-page>`, `GenericCard`, tokens y `GenericPageLoading`. | Otro               |

## Anexo. Cada indicador de carga con su ubicación

Formato: `SPINNER | archivo:línea | tipo | contexto`.

### Auth, Perfil, Calibración de cursos y Shell/Core

```text
SPINNER | src/app/features/auth/pages/staff-invitation-page/staff-invitation.component.html:18 | generic-page-loading | invitación de staff: lectura de la invitación (peek)
SPINNER | src/app/features/auth/pages/verify-2fa-page/verify-2fa-page.component.html:13 | css-propio | barra .progress con @keyframes fill (css:105-126) mientras redirige tras verificar el código
SPINNER | src/app/features/auth/ui/invitation-enrollment-status/invitation-enrollment-status.component.html:15 | generic-spinner (sin size) | canje de invitación: esperando la matrícula
SPINNER | src/app/features/auth/ui/invitation-enrollment-status/invitation-enrollment-status.component.html:19 | progress-como-loader | canje de invitación: tiempo transcurrido de la espera (20 s)
SPINNER | src/app/features/auth/ui/terms-acceptance/terms-acceptance.component.html:2 | generic-spinner sm | términos vigentes (gate /accept-terms, registros por invitación)
SPINNER | src/app/features/auth/ui/terms-history/terms-history.component.html:22 | generic-spinner sm | perfil: lista de versiones de términos
SPINNER | src/app/features/auth/ui/terms-history/terms-history.component.html:123 | generic-spinner sm | perfil: texto de una versión retirada (drawer)
SPINNER | src/app/features/auth/ui/my-terms-history/my-terms-history.component.html:4 | generic-spinner sm | perfil: mi historial de aceptaciones
SPINNER | src/app/features/profile/pages/profile-page/profile-page.component.html:1 | generic-page-loading | perfil: carga de /me
SPINNER | src/app/features/profile/pages/profile-page/profile-page.component.html:477 | generic-spinner sm | perfil: texto de la próxima versión de términos (drawer)
SPINNER | src/app/features/profile/ui/profile-courses-panel/profile-courses-panel.component.ts:43 | generic-spinner sm | perfil: mis cursos activos
SPINNER | src/app/features/profile/ui/linked-providers/linked-providers-list.component.html:9 | generic-spinner sm | perfil: proveedores Git vinculados
SPINNER | src/app/features/profile/ui/totp-card/totp-card.component.html:25 | generic-spinner sm | perfil: estado de la app autenticadora
SPINNER | src/app/features/profile/ui/trusted-devices-card/trusted-devices-card.component.html:28 | generic-spinner sm | perfil: dispositivos de confianza
SPINNER | src/app/features/profile/pages/access-history-panel/access-history-panel.component.ts:74 | generic-spinner sm | perfil: historial de accesos (panel oculto, accessHistoryVisible=false)
SPINNER | src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.html:27 | generic-spinner md | sesiones activas: primera carga
SPINNER | src/app/features/profile/pages/public-profile-page/public-profile-page.component.html:2 | generic-page-loading | perfil público: carga de la cuenta
SPINNER | src/app/shared/ui/user-mini-profile/user-mini-profile.component.html:114 | generic-spinner (sin size) | tarjeta de mini perfil (popover)
SPINNER | src/app/features/course-calibration/pages/course-calibration-page/course-calibration-page.component.html:62 | generic-skeleton | calibración: esperando la cohorte (variant=card x2, líneas 62-63)
SPINNER | src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:13 | generic-skeleton | calibración: calibración activa (text 2 líneas)
SPINNER | src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:182 | generic-skeleton | calibración: grupos de estabilidad (variant=card x2, líneas 182-183)
SPINNER | src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:239 | progress-como-loader | calibración: progreso de cada corrida en curso o en cola
SPINNER | src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:300 | generic-skeleton | calibración: métricas de una corrida (disclosure)
SPINNER | src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:339 | generic-skeleton | calibración: vista previa de activación
SPINNER | src/app/features/course-calibration/pages/course-calibration-page/rubric-versions-tab/rubric-versions-tab.component.html:40 | generic-skeleton | pestaña rúbrica: versiones (text 4 líneas)
SPINNER | src/app/features/course-calibration/pages/course-calibration-page/rubric-versions-tab/rubric-versions-tab.component.html:111 | generic-skeleton | pestaña rúbrica: plantillas
SPINNER | src/app/features/course-calibration/pages/course-calibration-page/golden-set-versions-tab/golden-set-versions-tab.component.html:25 | generic-skeleton | pestaña Golden Set: versiones (text 4 líneas)
SPINNER | src/app/features/course-calibration/pages/course-calibration-page/golden-set-versions-tab/golden-set-versions-tab.component.html:119 | generic-skeleton | pestaña Golden Set: versiones base
SPINNER | src/app/features/course-calibration/ui/calibration-context-panel/calibration-context-panel.component.html:11 | generic-skeleton | contexto del Evaluador: skills del curso
SPINNER | src/app/features/course-calibration/ui/calibration-context-panel/calibration-context-panel.component.html:63 | generic-skeleton | contexto del Evaluador: estimación de tokens
SPINNER | src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:29 | generic-skeleton | historial: primera carga (text 2 líneas + card, líneas 29-30)
SPINNER | src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:20 | generic-skeleton | detalle de corrida: primera carga (text + card, líneas 20-21)
SPINNER | src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:36 | progress-como-loader | detalle de corrida: progreso de la corrida
SPINNER | src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:121 | generic-skeleton | detalle de corrida: métricas
SPINNER | src/app/features/course-calibration/pages/calibration-wizard-page/calibration-wizard-page.component.html:13 | generic-skeleton | asistente: versiones de rúbrica y Golden Set
SPINNER | src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:50 | generic-skeleton | asignaciones: asignaciones por desafío
SPINNER | src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:95 | generic-skeleton | asignaciones: evaluaciones pendientes
SPINNER | src/app/features/course-calibration/pages/challenge-calibration-panel/challenge-calibration-panel.component.html:14 | generic-skeleton | calibración del desafío: estado (text 3 líneas)
SPINNER | src/app/features/course-calibration/pages/challenge-calibration-panel/challenge-calibration-panel.component.html:223 | progress-como-loader | calibración del desafío: progreso de la corrida
SPINNER | src/app/features/course-calibration/pages/challenge-rubric-overlays-page/challenge-rubric-overlays-page.component.html:12 | generic-skeleton | overlays: rúbricas del curso
SPINNER | src/app/features/course-calibration/pages/challenge-rubric-overlays-page/challenge-rubric-overlays-page.component.html:59 | generic-skeleton | overlays: versiones del desafío
SPINNER | src/app/features/course-calibration/pages/challenge-rubric-overlay-editor-page/challenge-rubric-overlay-editor-page.component.html:19 | generic-skeleton | editor de overlay: carga (variant=card)
SPINNER | src/app/features/course-calibration/pages/challenge-rubric-overlay-editor-page/challenge-rubric-overlay-editor-page.component.html:104 | generic-skeleton | editor de overlay: perfil efectivo
SPINNER | src/app/features/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.html:25 | generic-skeleton | editor de Golden Set: carga (text + card, líneas 25-26)
SPINNER | src/app/features/course-calibration/pages/golden-set-runs-panel/golden-set-runs-panel.component.html:20 | generic-skeleton | editor de Golden Set: corridas que lo usaron
SPINNER | src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html:21 | generic-skeleton | caso de Golden Set: carga (text + card, líneas 21-22)
SPINNER | src/app/features/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.html:23 | generic-skeleton | editor de rúbrica: carga (text + card, líneas 23-24)
SPINNER | src/app/features/course-calibration/pages/rubric-packs-page/rubric-packs-page.component.html:43 | generic-skeleton | packs de rúbrica: lista
SPINNER | src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:23 | generic-skeleton | editor de pack: carga (variant=card)
SPINNER | src/app/features/course-calibration/pages/presets-page/presets-page.component.html:23 | generic-skeleton | presets: lista (variant=card)
SPINNER | src/app/features/course-calibration/pages/presets-page/presets-page.component.html:104 | generic-skeleton | presets: detalle de un preset (disclosure)
SPINNER | src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.html:99 | generic-skeleton | corridas en sombra: lista (variant=card)
SPINNER | src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.html:146 | progress-como-loader | corridas en sombra: progreso de cada corrida
SPINNER | src/app/features/course-calibration/pages/skill-catalog-page/skill-catalog-page.component.html:22 | generic-skeleton | catálogo de skills: lista (text 4 líneas)
SPINNER | src/app/features/course-calibration/pages/skill-catalog-page/skill-catalog-page.component.html:81 | generic-skeleton | catálogo de skills: instrucciones de una skill
```

### Cursos

```text
SPINNER | src/app/features/courses/pages/course-list-page/course-list-page.component.ts:129 | generic-spinner (sin size) | lista de cursos del alumno; reemplaza el contenido en cada recarga
SPINNER | src/app/features/courses/pages/course-list-page/course-list-page.component.ts:270 | generic-spinner (sin size) | tablero docente; reemplaza el contenido al cambiar pestaña o página
SPINNER | src/app/features/courses/ui/survey-modal/survey-modal.component.ts:79 | generic-skeleton | carga del formulario en el modal de encuesta obligatoria
SPINNER | src/app/features/courses/pages/survey-list-page/survey-list-page.component.ts:46 | generic-skeleton | lista de encuestas pendientes (card 1)
SPINNER | src/app/features/courses/pages/survey-list-page/survey-list-page.component.ts:47 | generic-skeleton | lista de encuestas pendientes (card 2)
SPINNER | src/app/features/courses/pages/survey-respond-page/survey-respond-page.component.ts:67 | generic-skeleton | primera carga del formulario de encuesta (title; estándar pide page-loading)
SPINNER | src/app/features/courses/pages/survey-respond-page/survey-respond-page.component.ts:68 | generic-skeleton | primera carga del formulario de encuesta (card)
SPINNER | src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:69 | generic-page-loading | primera carga de la cohorte (no aparece al cambiar de cohorte)
SPINNER | src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts:237 | generic-spinner (sin size) | primera carga de secciones/unidades (lista)
SPINNER | src/app/features/courses/ui/section-resource-list/section-resource-list.component.ts:72 | generic-spinner (sin size) | recursos de una sección (alumno); recibe isLoading crudo, incluye recargas
SPINNER | src/app/features/courses/ui/repository-folder-tree/repository-folder-tree.component.ts:34 | generic-skeleton | carpeta de repositorio dentro de una sección
SPINNER | src/app/features/courses/ui/section-content-uploader/section-content-uploader.component.html:21 | generic-spinner sm | publicando contenido en el asistente de nodo
SPINNER | src/app/features/courses/pages/cohort-general-page/section-resources-container.component.html:125 | texto | "Abriendo el desafío…" en role=status
SPINNER | src/app/features/courses/pages/cohort-general-page/general-section-card.component.ts:295 | texto | "Actualizando completitud…" como descripción del checkbox
SPINNER | src/app/features/courses/pages/cohort-general-page/general-subsection-card.component.ts:468 | texto | "Actualizando completitud…" en subsección
SPINNER | src/app/features/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts:91 | generic-page-loading | primera carga del detalle de sección (queda colgado si falla la lista)
SPINNER | src/app/features/courses/ui/section-resources-editor/section-resources-editor.component.ts:85 | progress-como-loader | GenericProgress fijo en 1/3 mientras se publica un material
SPINNER | src/app/features/courses/ui/section-resources-editor/section-resources-editor.component.ts:182 | generic-spinner (sin size) | lista de recursos publicados (rama sin uso con creationOnly=true)
SPINNER | src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:126 | generic-spinner (sin size) | primera carga de configuración de sección (estándar pide page-loading)
SPINNER | src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:177 | generic-spinner sm | carga de restricciones del panel
SPINNER | src/app/features/courses/ui/section-restriction-editor/section-restriction-editor.component.ts:190 | texto | "Cargando grupos disponibles…" bajo el select
SPINNER | src/app/features/courses/ui/section-restriction-editor/section-restriction-editor.component.ts:208 | texto | "Cargando secciones disponibles…" bajo el select
SPINNER | src/app/features/courses/pages/section-html-page-editor-page/section-html-page-editor-page.component.html:16 | generic-page-loading | carga de la sección o de la página a editar
SPINNER | src/app/features/courses/pages/section-html-page-editor-page/section-html-page-editor-page.component.html:95 | generic-spinner sm | placeholder del @defer del editor Monaco
SPINNER | src/app/features/courses/pages/repository-selection-page/repository-selection-page.component.html:6 | generic-page-loading | carga de la sección o del repositorio a editar
SPINNER | src/app/features/courses/pages/repository-selection-page/repository-selection-page.component.html:117 | texto | "Cargando árbol…" solo sr-only en role=status (el botón cambia su label)
SPINNER | src/app/features/courses/pages/course-html-page-view-page/course-html-page-view-page.component.ts:50 | generic-skeleton | página HTML en lectura (title)
SPINNER | src/app/features/courses/pages/course-html-page-view-page/course-html-page-view-page.component.ts:51 | generic-skeleton | página HTML en lectura (8 líneas)
SPINNER | src/app/features/courses/pages/content-preview-page/content-preview-page.component.ts:147 | generic-skeleton | vista previa del archivo
SPINNER | src/app/features/courses/pages/content-preview-page/content-preview-page.component.ts:151 | generic-page-loading | primera carga de la lista de materiales
SPINNER | src/app/features/courses/pages/repository-viewer-page/repository-viewer-page.component.ts:182 | generic-page-loading | primera carga del repositorio
SPINNER | src/app/features/courses/ui/repository-browser/repository-browser.component.ts:69 | generic-skeleton | carpeta del repositorio (6 líneas)
SPINNER | src/app/features/courses/ui/repository-browser/repository-browser.component.ts:121 | generic-skeleton | archivo o README del repositorio
SPINNER | src/app/features/courses/pages/repository-file-page/repository-file-page.component.ts:61 | generic-skeleton | archivo de repositorio
SPINNER | src/app/features/courses/pages/repository-file-page/repository-file-page.component.ts:65 | generic-page-loading | primera carga del repositorio del archivo
SPINNER | src/app/features/courses/ui/cohort-courses-summary/cohort-courses-summary.component.html:71 | generic-skeleton | dashboard: Matrícula (sección cerrada)
SPINNER | src/app/features/courses/ui/cohort-courses-summary/cohort-courses-summary.component.html:109 | generic-skeleton | dashboard: Asistencia (sección cerrada)
SPINNER | src/app/features/courses/ui/cohort-courses-summary/cohort-courses-summary.component.ts:114 | texto | "Cargando…" visible en el resumen cerrado de Matrícula
SPINNER | src/app/features/courses/ui/cohort-courses-summary/cohort-courses-summary.component.ts:127 | texto | "Cargando…" visible en el resumen cerrado de Asistencia
SPINNER | src/app/features/courses/ui/cohort-progress-summary/cohort-progress-summary.component.html:52 | generic-skeleton | dashboard: Avance (sección cerrada)
SPINNER | src/app/features/courses/ui/cohort-progress-summary/cohort-progress-summary.component.ts:115 | texto | "Cargando…" visible en el resumen cerrado de Avance
SPINNER | src/app/features/courses/ui/cohort-xp-timeline/cohort-xp-timeline.component.html:41 | generic-skeleton | dashboard: XP semanal (sección cerrada)
SPINNER | src/app/features/courses/ui/cohort-xp-timeline/cohort-xp-timeline.component.ts:164 | texto | "Cargando…" visible en el resumen cerrado de XP
SPINNER | src/app/features/courses/pages/cohort-grades-page/cohort-grades-page.component.html:26 | generic-skeleton | primera carga de calificaciones (title)
SPINNER | src/app/features/courses/pages/cohort-grades-page/cohort-grades-page.component.html:27 | generic-skeleton | primera carga de calificaciones (6 líneas)
SPINNER | src/app/features/courses/ui/cohort-grade-breakdown/cohort-grade-breakdown.component.html:5 | generic-skeleton | desglose (title), en drawer de calificaciones y en /my-attempts
SPINNER | src/app/features/courses/ui/cohort-grade-breakdown/cohort-grade-breakdown.component.html:8 | generic-skeleton | desglose (cards de desafío)
SPINNER | src/app/features/courses/ui/student-progress-view/student-progress-view.component.html:27 | generic-skeleton | progreso: Roadmap (dentro de disclosure cerrado)
SPINNER | src/app/features/courses/ui/student-progress-view/student-progress-view.component.html:104 | generic-skeleton | progreso: Nivel (cerrado)
SPINNER | src/app/features/courses/ui/student-progress-view/student-progress-view.component.html:163 | generic-skeleton | progreso: Economía (cerrado)
SPINNER | src/app/features/courses/ui/student-progress-view/student-progress-view.component.html:205 | generic-skeleton | progreso: Calificación (cerrado)
SPINNER | src/app/features/courses/ui/student-progress-view/student-progress-view.component.html:275 | generic-skeleton | progreso: Asistencia (cerrado)
SPINNER | src/app/features/courses/ui/student-progress-view/student-progress-view.component.html:340 | generic-skeleton | progreso: Ranking (cerrado)
SPINNER | src/app/features/courses/ui/student-staff-attendance/student-staff-attendance.component.html:9 | generic-skeleton | staff: Asistencia por clase (cerrado)
SPINNER | src/app/features/courses/ui/student-staff-practical/student-staff-practical.component.html:9 | generic-skeleton | staff: Entregas prácticas (cerrado)
SPINNER | src/app/features/courses/ui/student-staff-risk/student-staff-risk.component.html:9 | generic-skeleton | staff: Riesgo académico (cerrado)
SPINNER | src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:186 | generic-skeleton | primera carga de participantes (title)
SPINNER | src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:187 | generic-skeleton | primera carga de participantes (6 líneas)
SPINNER | src/app/features/courses/ui/roster-upload-modal/roster-upload-modal.component.ts:214 | generic-spinner sm | procesando el CSV en el modal "Cargar padrón"
SPINNER | src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:110 | generic-skeleton | invitaciones (title); reemplaza la tabla en cada recarga
SPINNER | src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:111 | generic-skeleton | invitaciones (6 líneas); reemplaza la tabla en cada recarga
SPINNER | src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:145 | generic-skeleton | grupos (title); reemplaza todo el layout en recargas
SPINNER | src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:146 | generic-skeleton | grupos (6 líneas); reemplaza todo el layout en recargas
SPINNER | src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:191 | generic-skeleton | estudiantes del grupo (title)
SPINNER | src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:192 | generic-skeleton | estudiantes del grupo (4 líneas)
SPINNER | src/app/features/courses/pages/attendance/attendance-layout-page/attendance-layout-page.component.ts:105 | generic-skeleton | configuración de asistencia del layout docente
SPINNER | src/app/features/courses/pages/attendance/attendance-manual-page/attendance-manual-page.component.ts:110 | generic-skeleton | primera carga de la clase (toma manual)
SPINNER | src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:113 | generic-skeleton | primera carga del panel QR (workspace; estándar pide page-loading)
SPINNER | src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-projector.component.ts:48 | otro (countdown) | GenericProgress de vencimiento del QR; no es loader y el primer token no tiene indicador
SPINNER | src/app/features/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:106 | generic-skeleton | primera carga del historial
SPINNER | src/app/features/courses/pages/attendance/attendance-ranking-page/attendance-ranking-page.component.ts:66 | generic-skeleton | primera carga del ranking
SPINNER | src/app/features/courses/pages/attendance/attendance-student-page/attendance-student-page.component.ts:73 | generic-skeleton | primera carga de mis asistencias
SPINNER | src/app/features/courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts:51 | generic-skeleton | escaneo: estado "claiming"
SPINNER | src/app/features/courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts:55 | generic-skeleton | escaneo: estado "loading"
SPINNER | src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:510 | spinner-en-boton | generic-spinner sm dentro de "Confirmar activación"
SPINNER | src/app/features/courses/ui/cohort-archive-card/cohort-archive-card.component.ts:123 | spinner-en-boton | generic-spinner sm dentro de "Confirmar archivado"
SPINNER | src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:458 | texto | "Verificando…" del requisito de padrón (modal Activar)
SPINNER | src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:478 | texto | "Verificando…" del requisito de calibración (modal Activar)
SPINNER | src/app/features/courses/ui/cohort-git-integration/cohort-git-integration.component.html:5 | generic-spinner (sin size) | primera carga de la organización Git
SPINNER | src/app/features/courses/ui/cohort-parameters-editor/cohort-parameters-editor.component.ts:83 | generic-spinner sm | carga y recarga de la tabla de parámetros (reemplaza la tabla)
SPINNER | src/app/features/courses/ui/cohort-parameters-editor/cohort-parameters-editor.component.ts:84 | texto | "Cargando parámetros…" visible junto al spinner
SPINNER | src/app/features/courses/pages/cohort-ai-settings-page/cohort-ai-settings-page.component.html:44 | generic-skeleton | IA del curso: carga de la cohorte (card 1)
SPINNER | src/app/features/courses/pages/cohort-ai-settings-page/cohort-ai-settings-page.component.html:45 | generic-skeleton | IA del curso: carga de la cohorte (card 2)
SPINNER | src/app/features/courses/ui/course-ai-models/course-ai-models.component.html:15 | generic-skeleton | Modelos del curso (card 1)
SPINNER | src/app/features/courses/ui/course-ai-models/course-ai-models.component.html:16 | generic-skeleton | Modelos del curso (card 2)
SPINNER | src/app/features/courses/ui/personal-key-use/personal-key-use.component.html:49 | generic-skeleton | selector de modelo mientras corre el test de la key
SPINNER | src/app/features/courses/pages/my-keys-consumption/my-keys-consumption.component.html:9 | generic-skeleton | Mi consumo con mis keys
SPINNER | src/app/features/courses/pages/cohort-ai-consumption-page/cohort-ai-consumption-page.component.html:49 | generic-skeleton | costo/uso del período
SPINNER | src/app/features/courses/pages/course-ai-activity/course-ai-activity.component.html:28 | generic-skeleton | evolución del consumo (aria-hidden, sin texto de estado)
SPINNER | src/app/features/courses/pages/course-ai-activity/course-ai-activity.component.html:69 | generic-skeleton | gasto por alumno hasta leer todas las páginas
SPINNER | src/app/features/courses/pages/cohort-ai-credits-page/cohort-ai-credits-page.component.html:32 | texto | "Cargando créditos…" visible; reemplaza los montos en cada reload
SPINNER | src/app/features/courses/pages/cohort-ai-credits-page/cohort-ai-credits-page.component.html:121 | generic-skeleton | balance del curso (aria-hidden en el skeleton)
SPINNER | src/app/features/courses/pages/cohort-ai-credits-page/cohort-ai-credits-page.component.html:204 | generic-skeleton | tabla de alumnos de créditos
SPINNER | src/app/features/courses/pages/course-student-ai-credits-page/course-student-ai-credits-page.component.html:122 | generic-skeleton | primera carga del detalle del alumno (estándar pide page-loading)
SPINNER | src/app/features/courses/ui/course-credit-history/course-credit-history.component.html:30 | generic-skeleton | historial de movimientos/reservas
SPINNER | src/app/features/courses/pages/cohort-roster-page/cohort-roster-page.component.ts:88 | generic-spinner (sin size) | página no alcanzable (sin ruta)
SPINNER | src/app/features/courses/pages/cohort-sections-page/cohort-sections-page.component.ts:138 | generic-spinner (sin size) | página no alcanzable (sin ruta)
SPINNER | src/app/features/courses/pages/cohort-sections-page/cohort-sections-page.component.ts:163 | generic-spinner (sin size) | página no alcanzable (sin ruta)
SPINNER | src/app/features/courses/pages/pending-requests-page/pending-requests-page.component.ts:80 | generic-spinner (sin size) | página no alcanzable (sin ruta)
SPINNER | src/app/features/courses/pages/course-agent-panel/course-agent-panel.component.html:6 | generic-skeleton | componente no alcanzable (sin uso)
```

### Desafíos teóricos y catálogo

```text
SPINNER | src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:169 | texto | "Cargando desafíos…" visible junto al skeleton (además del status oculto de la línea 163)
SPINNER | src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:172 | generic-skeleton | primera carga y búsqueda del catálogo (4 placeholders card/text)
SPINNER | src/app/features/challenges/pages/challenge-detail-page (2026-11-22: pantalla eliminada; el desafío se edita en el asistente del nodo del curso)/challenge-detail-page.component.html:32 | generic-skeleton | carga del desafío (catálogo, versiones, apertura)
SPINNER | src/app/features/challenges/pages/challenge-detail-page (2026-11-22: pantalla eliminada; el desafío se edita en el asistente del nodo del curso)/challenge-detail-page.component.html:242 | texto | "Estamos consultando la fecha de apertura…" en el pie (saveBlockedKey)
SPINNER | src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:14 | generic-skeleton | carga del desafío a editar/ver
SPINNER | src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:143 | texto | "Estamos consultando la fecha de apertura…" en el pie (openingDateBlockedKey)
SPINNER | src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:32 | generic-spinner sm | recarga con datos previos
SPINNER | src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:45 | generic-skeleton | primera carga de la biblioteca
SPINNER | src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:47 | generic-spinner sm | recarga con datos previos
SPINNER | src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:97 | texto | "Cargando…" visible porque la clase visually-hidden no está definida
SPINNER | src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:109 | generic-skeleton | primera carga del catálogo compartido
SPINNER | src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:187 | generic-spinner sm | copia de desafío en curso (fila de tabla)
SPINNER | src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:290 | generic-skeleton | carga de la vista previa en el drawer
SPINNER | src/app/features/challenges/ui/challenge-marketplace-card/challenge-marketplace-card.component.html:32 | generic-spinner sm | copia de desafío en curso (tarjeta)
SPINNER | src/app/features/challenges/pages/challenge-preview-page/challenge-preview-page.component.ts:60 | generic-page-loading | primera carga de la vista previa staff
SPINNER | src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:5 | generic-skeleton | título del desafío
SPINNER | src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:32 | generic-skeleton | nombre del curso
SPINNER | src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:151 | generic-skeleton | tabla de intentos (5 filas)
SPINNER | src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:49 | generic-skeleton | primera carga de Mis intentos
SPINNER | src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:32 | generic-skeleton | carga y cada recarga del seguimiento (reemplaza la tabla)
SPINNER | src/app/features/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:206 | generic-spinner sm | versiones del desafío en el panel lateral
SPINNER | src/app/features/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:224 | generic-spinner sm | comisiones de "Seguimiento de intentos"
SPINNER | src/app/features/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:275 | generic-spinner sm | historial de versiones
SPINNER | src/app/features/challenges/theoretical-challenges/pages/submission-tracking-page/submission-tracking-page.component.html:32 | generic-skeleton | carga y cada recarga del seguimiento teórico
SPINNER | src/app/features/challenges/theoretical-challenges/pages/my-quizzes (2026-11-22: ruta redirigida al curso; la pantalla de Mis cuestionarios fue eliminada)-page/my-quizzes-page.component.ts:65 | generic-skeleton | primera carga de la tabla de cuestionarios
SPINNER | src/app/features/challenges/theoretical-challenges/pages/quiz-preview-page/quiz-preview-page.component.ts:32 | generic-page-loading | carga de la vista previa del cuestionario
SPINNER | src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:29 | generic-spinner (sin size) | carga del cuestionario en edición (primera carga de página)
SPINNER | src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:269 | generic-spinner (sin size) | vista previa de una pregunta en el compositor
SPINNER | src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:32 | generic-skeleton | carga del banco en el cajón del compositor (sin variant)
SPINNER | src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:110 | generic-spinner (sin size) | vista previa de una fila del banco
SPINNER | src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-review-step.component.html:65 | generic-spinner (sin size) | detalle de pregunta en el paso de revisión
SPINNER | src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:254 | otro (generic-badge de texto) | badge "Guardando…" del autosave
SPINNER | src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:313 | css-propio | avión de papel SVG animado (@keyframes fly, :945) mientras se entrega el intento
SPINNER | src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:352 | generic-page-loading | primera carga del intento
SPINNER | src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:383 | generic-page-loading | espera de la escena arcade (mundo y mascota), dentro de @if
SPINNER | src/app/features/challenges/theoretical-challenges/pages/attempt-review-page/attempt-review-page.component.ts:191 | generic-page-loading | primera carga de la revisión del intento
SPINNER | src/app/features/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:166 | generic-spinner (sin size) | primera carga de la cola de corrección
SPINNER | src/app/features/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:626 | generic-spinner (sin size) | historial de una corrección (modal)
SPINNER | src/app/features/challenges/theoretical-challenges/pages/appeal-queue-page/appeal-queue-page.component.html:29 | generic-spinner (sin size) | primera carga de la cola de apelaciones
SPINNER | src/app/features/challenges/theoretical-challenges/pages/rectify-answers-page/rectify-answers-page.component.html:30 | generic-spinner (sin size) | carga del desafío y sus versiones
SPINNER | src/app/features/challenges/theoretical-challenges/pages/rectify-answers-page/rectify-answers-page.component.html:44 | generic-spinner (sin size) | carga de las respuestas a rectificar
SPINNER | src/app/features/challenges/theoretical-challenges/pages/rectify-answers-page/rectify-answers-page.component.html:167 | generic-spinner (sin size) | historial de la corrección (drawer)
SPINNER | src/app/features/challenges/theoretical-challenges/pages/rectify-answers-page/rectify-answers-page.component.html:301 | generic-spinner (sin size) | progreso de la rectificación masiva (spinner con aria-hidden)
SPINNER | src/app/features/challenges/theoretical-challenges/pages/rectify-answers-page/rectify-answers-page.component.html:308 | texto | texto de progreso que repite el label del spinner de la línea 301
SPINNER | src/app/features/challenges/theoretical-challenges/pages/integrity-review-page/integrity-review-page.component.ts:51 | generic-spinner (sin size) | primera carga de la revisión de integridad
SPINNER | src/app/features/challenges/theoretical-challenges/pages/integrity-review-detail-page/integrity-review-detail-page.component.ts:82 | generic-spinner (sin size) | primera carga del detalle de integridad
SPINNER | src/app/features/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:166 | generic-skeleton | carga de cursos del generador
SPINNER | src/app/features/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:256 | progress-como-loader | avance del pedido de generación (en cola, generando, listo)
SPINNER | src/app/features/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:316 | generic-skeleton | carga del material del curso
SPINNER | src/app/features/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:394 | generic-skeleton | carga del historial de pedidos
SPINNER | src/app/features/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:146 | generic-skeleton | primera carga del borrador
SPINNER | src/app/features/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:253 | texto | progreso de importación al banco ("importProgress" en <p role="status">)
SPINNER | src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:348 | generic-skeleton | carga del banco de preguntas
SPINNER | src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:452 | generic-spinner (sin size) | vista previa de la pregunta (vista alumno)
SPINNER | src/app/features/challenges/theoretical-challenges/ui/item-categories-manager/item-categories-manager.component.ts:89 | generic-skeleton | carga de categorías en el drawer
SPINNER | src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:3 | generic-page-loading | carga de la pregunta a editar
SPINNER | src/app/features/challenges/theoretical-challenges/ui/open-answer-criterion/open-answer-criterion.component.html:30 | generic-spinner sm | sugerencia de IA para el criterio de respuesta abierta
```

### Desafíos prácticos, evidencia y revisión

```text
SPINNER | src/app/features/challenges/practical-challenges/pages/attempt-preparing-page/attempt-preparing-page.component.ts:76 | generic-page-loading | Preparación del intento: abriendo el intento inline ([loading]="true")
SPINNER | src/app/features/challenges/practical-challenges/ui/launch-preparing/launch-preparing.component.ts:19 | generic-spinner sm | Preparación: "preparando el comando" junto al estado
SPINNER | src/app/features/challenges/practical-challenges/ui/launch-preparing/launch-preparing.component.ts:28 | generic-skeleton | Preparación: lugar del comando (text, 2 líneas)
SPINNER | src/app/features/challenges/practical-challenges/ui/launch-hero/launch-hero.component.ts:93 | generic-skeleton | Preparación/lanzamiento: título del desafío (variant title)
SPINNER | src/app/features/challenges/practical-challenges/ui/launch-hero/launch-hero.component.ts:104 | generic-skeleton | Preparación/lanzamiento: chips de datos del desafío
SPINNER | src/app/features/challenges/practical-challenges/ui/attempt-launch-brief/attempt-launch-brief.component.ts:25 | generic-skeleton | Preparación/lanzamiento: consigna (text, 4 líneas)
SPINNER | src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:125 | generic-page-loading | Intento: primera carga del intento (queda en true si la lectura falla)
SPINNER | src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:337 | generic-page-loading | Intento inline: esperando el resultado tras entregar (level 2)
SPINNER | src/app/features/challenges/practical-challenges/pages/attempt-entry/attempt-entry.component.ts:47 | generic-page-loading | Intento: resolviendo destino (lanzamiento o Sokoban), [loading]="true"
SPINNER | src/app/features/challenges/practical-challenges/pages/sql-attempt/sql-attempt.component.html:1 | generic-page-loading | Intento SQL: primera carga de la vista
SPINNER | src/app/features/challenges/practical-challenges/pages/sql-attempt/sql-attempt.component.html:256 | generic-spinner sm | Intento SQL: ejecutando el script (panel de resultado)
SPINNER | src/app/features/challenges/practical-challenges/pages/sql-attempt/sql-attempt.component.html:367 | generic-page-loading | Intento SQL: esperando el resultado tras entregar (level 2)
SPINNER | src/app/features/challenges/practical-challenges/pages/sokoban-play-page/sokoban-play-page.component.html:30 | generic-page-loading | Sokoban: carga del nivel (level 2)
SPINNER | src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:617 | generic-page-loading | Editor de plantilla: primera carga de archivos (level 2)
SPINNER | src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:637 | generic-spinner (sin size) | Editor de plantilla: archivos sin valor después de cargar (más texto en :638)
SPINNER | src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:638 | texto | Editor de plantilla: "Cargando…" junto al spinner anterior
SPINNER | src/app/features/challenges/practical-challenges/ui/authoring-copilot/practical-authoring-panel.component.html:68 | generic-spinner sm | Copiloto: iniciando la generación (más texto pendingStatus)
SPINNER | src/app/features/challenges/practical-challenges/ui/authoring-copilot/practical-authoring-panel.component.html:78 | generic-spinner sm | Copiloto: generando la propuesta (más texto generatingStatus en :83)
SPINNER | src/app/features/challenges/practical-challenges/auto-grading/pages/auto-grading-page/auto-grading-page.component.html:11 | texto | Corrección automática: "Cargando…" de perfiles (role=status) sobre los skeletons
SPINNER | src/app/features/challenges/practical-challenges/auto-grading/pages/auto-grading-page/auto-grading-page.component.html:15 | generic-skeleton | Corrección automática: formulario de perfil (8 skeletons de texto en :15-31)
SPINNER | src/app/features/challenges/practical-challenges/auto-grading/ui/save-bar/save-bar.component.html:22 | texto | Corrección automática: barra inferior "Guardando…"
SPINNER | src/app/features/challenges/practical-challenges/auto-grading/ui/grading-yaml-panel/grading-yaml-panel.component.html:109 | generic-spinner sm | Drawer YAML: @defer placeholder del editor de diff
SPINNER | src/app/features/challenges/practical-challenges/auto-grading/ui/grading-yaml-panel/grading-yaml-panel.component.html:113 | generic-spinner sm | Drawer YAML: @defer loading del editor de diff
SPINNER | src/app/features/challenges/practical-challenges/pages/rubric-authoring-tab/rubric-authoring-tab.component.ts:119 | texto | Rúbrica (flag=false): "cargando evaluador" en p role=status
SPINNER | src/app/features/challenges/practical-challenges/pages/rubric-authoring-tab/rubric-authoring-tab.component.ts:168 | generic-spinner (sin size) | Rúbrica: esperando el evaluador antes de mostrar un editor
SPINNER | src/app/features/challenges/practical-challenges/pages/rubric-authoring-tab/rubric-authoring-tab.component.ts:201 | generic-spinner (sin size) | Rúbrica: carga inicial de la pestaña (más texto en :202)
SPINNER | src/app/features/challenges/practical-challenges/pages/rubric-authoring-tab/rubric-authoring-tab.component.ts:202 | texto | Rúbrica: "Cargando…" junto al spinner anterior
SPINNER | src/app/features/challenges/practical-challenges/pages/grading-plan-tab/grading-plan-tab.component.html:3 | generic-skeleton | Plan de corrección: carga del plan (card, 6 líneas)
SPINNER | src/app/features/challenges/practical-challenges/ui/grading-plan-prompt/grading-plan-prompt.component.ts:34 | generic-skeleton | Plan de corrección: prompts del plan (card, 3 líneas)
SPINNER | src/app/features/challenges/practical-challenges/pages/llm-grading-rubric-tab/llm-grading-rubric-tab.component.ts:134 | generic-skeleton | Rúbrica LLM (flag=false): carga (card, 6 líneas)
SPINNER | src/app/features/challenges/practical-challenges/pages/llm-prompt-approval-modal/llm-prompt-approval-modal.component.ts:83 | generic-skeleton | Modal de aprobación del prompt (flag=false): carga (card, 6 líneas)
SPINNER | src/app/features/challenges/practical-challenges/pages/rubric-library-panel/rubric-library-panel.component.ts:82 | texto | Biblioteca de rúbricas (flag=false): estado de carga solo para lectores (tpi-sr-only)
SPINNER | src/app/features/challenges/practical-challenges/pages/rubric-library-panel/rubric-library-panel.component.ts:104 | generic-skeleton | Biblioteca de rúbricas: lista (2 skeletons de texto en :104-105)
SPINNER | src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:290 | generic-page-loading | Configuración del contenido: preparando el desafío o el repositorio
SPINNER | src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:598 | generic-spinner sm | Configuración: @defer placeholder del editor Monaco (archivos)
SPINNER | src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:602 | generic-spinner sm | Configuración: @defer loading del editor Monaco (archivos)
SPINNER | src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:705 | generic-spinner sm | Configuración: @defer placeholder del editor Monaco (bloque de proyecto)
SPINNER | src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:709 | generic-spinner sm | Configuración: @defer loading del editor Monaco (bloque de proyecto)
SPINNER | src/app/features/challenges/practical-challenges/ui/inline-key-editor/inline-key-editor.component.ts:98 | generic-spinner sm | Clave inline: @defer placeholder del editor
SPINNER | src/app/features/challenges/practical-challenges/ui/inline-key-editor/inline-key-editor.component.ts:102 | generic-spinner sm | Clave inline: @defer loading del editor
SPINNER | src/app/features/challenges/practical-challenges/ui/sql-code-field/sql-code-field.component.ts:94 | generic-spinner sm | Asistente SQL: @defer placeholder del campo de código
SPINNER | src/app/features/challenges/practical-challenges/ui/teaching-destination-picker/teaching-destination-picker.component.ts:18 | generic-spinner (sin size) | Configuración: carga de comisiones del selector de destino
SPINNER | src/app/features/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-panel-page.component.ts:135 | generic-page-loading | Panel de evidencia: primera carga (level 2)
SPINNER | src/app/features/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-telemetry.component.html:134 | generic-spinner (sin size) | Panel de evidencia: carga de los gráficos de telemetría
SPINNER | src/app/features/challenges/practical-challenges/evidence/pages/evidence-challenge-info/evidence-challenge-info.component.ts:47 | generic-skeleton | Evidencia, info del desafío: corrección o entrega (text, 2 líneas)
SPINNER | src/app/features/challenges/practical-challenges/evidence/pages/evidence-challenge-info/evidence-challenge-info.component.ts:80 | generic-skeleton | Evidencia, info del desafío: contexto (text, 3 líneas)
SPINNER | src/app/features/challenges/practical-challenges/evidence/pages/evidence-challenge-info/evidence-challenge-info.component.ts:124 | generic-skeleton | Evidencia, info del desafío: entrega (text, 2 líneas)
SPINNER | src/app/features/challenges/practical-challenges/evidence/pages/evidence-challenge-info/evidence-challenge-info.component.ts:183 | generic-skeleton | Evidencia, info del desafío: corrección (text, 3 líneas)
SPINNER | src/app/features/challenges/practical-challenges/evidence/pages/evidence-review-marks/evidence-review-marks.component.ts:172 | generic-spinner sm | Marcas de revisión: guardando, al lado del botón Enviar (no dentro)
SPINNER | src/app/features/challenges/practical-challenges/evidence/pages/evidence-review-marks/evidence-review-marks.component.ts:268 | generic-spinner sm | Marcas de revisión: carga de la lista
SPINNER | src/app/features/challenges/practical-challenges/evidence/ui/evidence-event-detail/evidence-event-detail.component.ts:179 | generic-spinner sm | Evidencia: detalle del evento
SPINNER | src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts:494 | generic-spinner sm | Evidencia: paginación de la línea de tiempo ("cargando más")
SPINNER | src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:189 | generic-skeleton | Revisión: primera carga de la revisión (card, 4 líneas)
SPINNER | src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:274 | generic-skeleton | Revisión: feedback técnico mientras carga la corrección (text, 4 líneas)
SPINNER | src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:368 | generic-skeleton | Revisión: metadatos del desafío antes del código (text, 4 líneas)
SPINNER | src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:372 | texto | Revisión SQL: "cargando la consulta entregada" (p role=status)
SPINNER | src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:373 | generic-skeleton | Revisión SQL: consulta entregada (text, 4 líneas)
SPINNER | src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:472 | texto | Revisión: "Cargando el desglose…" (p role=status)
SPINNER | src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:473 | generic-skeleton | Revisión: desglose del resultado (text, 3 líneas)
SPINNER | src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:485 | texto | Revisión: "Cargando el desglose…" mientras cargan los nombres de criterios
SPINNER | src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:506 | texto | Revisión: "Cargando la evaluación del uso de IA…"
SPINNER | src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:507 | generic-skeleton | Revisión: evaluación del uso de IA (text, 3 líneas)
SPINNER | src/app/features/challenges/practical-review/ui/review-metrics/review-metrics.component.ts:145 | texto | Revisión: valor de la métrica de calidad técnica como "Cargando" en un generic-stat
SPINNER | src/app/features/challenges/practical-review/ui/submission-code-viewer/submission-code-viewer.component.html:88 | texto | Revisión, visor de código: "cargando cambios/archivos" (p role=status)
SPINNER | src/app/features/challenges/practical-review/ui/refactoring-evidence/refactoring-evidence.component.html:8 | generic-skeleton | Revisión (docente): evidencia de refactoring (text, 3 líneas)
SPINNER | src/app/features/challenges/practical-challenges/pages/attempt-workspace-page/attempt-workspace-page.component.ts:117 | generic-page-loading | No ruteado: workspace web deprecado, primera carga
SPINNER | src/app/features/challenges/practical-challenges/ui/evaluation-result-panel/evaluation-result-panel.component.ts:23 | generic-spinner md | No ruteado: evaluando el intento (md fuera de page-loading)
SPINNER | src/app/features/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts:123 | generic-spinner sm | No ruteado: @defer placeholder del editor
SPINNER | src/app/features/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts:127 | generic-spinner sm | No ruteado: @defer loading del editor
SPINNER | src/app/features/challenges/practical-challenges/ui/workspace-diff-viewer/workspace-diff-viewer.component.ts:68 | generic-spinner sm | No ruteado: @defer placeholder del diff
SPINNER | src/app/features/challenges/practical-challenges/ui/workspace-diff-viewer/workspace-diff-viewer.component.ts:72 | generic-spinner sm | No ruteado: @defer loading del diff
SPINNER | src/app/features/challenges/practical-challenges/ui/attempt-tutor-panel/attempt-tutor-panel.component.ts:65 | css-propio | No ruteado: indicador "escribiendo" del tutor (3 puntos con @keyframes tutor-bounce, :214-225)
```

### Roadmap y Onboarding

```text
SPINNER | src/app/features/onboarding/pages/github-link-page/github-link-page.component.html:3 | generic-spinner md | Onboarding: comprobando vínculos / entrando al dashboard
SPINNER | src/app/features/onboarding/pages/git-link-callback-page/git-link-callback-page.component.html:9 | texto | Retorno OAuth: "Vinculando..." mientras se completa el callback
SPINNER | src/app/features/roadmap/pages/teacher-home-page/teacher-home-page.component.html:13 | generic-spinner lg | Inicio docente: carga de cursos
SPINNER | src/app/features/roadmap/pages/course-editor-page/course-editor-page.component.html:8 | generic-spinner sm | Editor del curso: nombre del curso en el título
SPINNER | src/app/features/roadmap/pages/course-editor-page/course-editor-page.component.html:107 | generic-spinner lg | Editor del curso: pestaña Guía cargando el mentor
SPINNER | src/app/features/roadmap/pages/course-map-page/course-map-page.component.html:1213 | generic-page-loading | Mapa del curso: carga del roadmap
SPINNER | src/app/features/roadmap/pages/graph-editor-page/graph-editor-page.component.html:5 | generic-page-loading | Editor de grafo: carga del roadmap
SPINNER | src/app/features/roadmap/ui/node-inspector/node-inspector.component.html:301 | texto | Editor de grafo: pie "Guardando..." del inspector de nodo
SPINNER | src/app/features/roadmap/pages/course-roadmaps-page/course-roadmaps-page.component.html:44 | generic-spinner sm | Roadmaps del curso: ajuste "múltiples roadmaps"
SPINNER | src/app/features/roadmap/pages/course-roadmaps-page/course-roadmaps-page.component.html:146 | generic-spinner lg | Roadmaps del curso: lista de roadmaps
SPINNER | src/app/features/roadmap/pages/course-roadmaps-page/course-roadmaps-page.component.html:226 | generic-spinner sm | Drawer Editar: comisiones del curso
SPINNER | src/app/features/roadmap/pages/course-roadmaps-page/course-roadmaps-page.component.html:262 | generic-spinner sm | Drawer Clonar: cursos destino
SPINNER | src/app/features/roadmap/pages/roadmap-setup-page/roadmap-setup-page.component.html:24 | generic-spinner sm | Configurar roadmaps: carga inicial de roadmaps y comisiones
SPINNER | src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:212 | generic-spinner sm | Catálogo de insignias: opciones de nodos
SPINNER | src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:219 | generic-spinner lg | Catálogo de insignias: carga del catálogo
SPINNER | src/app/features/roadmap/ui/student-badges/student-badges.component.html:3 | generic-spinner lg | Mis insignias (estudiante)
SPINNER | src/app/features/roadmap/pages/requirements-picker-page/requirements-picker-page.component.html:8 | generic-page-loading | Requisitos: carga del roadmap
SPINNER | src/app/features/roadmap/pages/requirements-picker-page/requirements-picker-page.component.html:312 | texto | Requisitos: pie "Guardando..."
SPINNER | src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts:84 | generic-page-loading | Progreso del grupo: comisiones
SPINNER | src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts:124 | generic-page-loading | Progreso del grupo: progreso de la comisión elegida
SPINNER | src/app/features/roadmap/pages/worlds-page/worlds-page.component.ts:314 | generic-page-loading | Archipiélago: carga del roadmap
SPINNER | src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:157 | texto | Mundo: "Abriendo desafío..." mientras se prepara el intento
SPINNER | src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:258 | generic-spinner sm | Mundo: lista de contenidos de la unidad
SPINNER | src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:443 | generic-skeleton | Mundo: panel de devolución del desafío
SPINNER | src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:558 | generic-spinner md | Mundo: detalle del contenido del cofre
SPINNER | src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:853 | generic-spinner lg | Mundo: overlay de carga del mundo 3D
SPINNER | src/app/features/roadmap/pages/my-inventory-page/my-inventory-page.component.html:21 | generic-spinner lg | Mi inventario: carga del inventario
SPINNER | src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:72 | generic-spinner sm | Editor de nodo: cargando la fuente HTML/Markdown
SPINNER | src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:93 | generic-spinner sm | Editor de nodo: placeholder del @defer del editor Monaco
SPINNER | src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:346 | generic-spinner sm | Editor de nodo: modal Subir archivo, publicando
SPINNER | src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:395 | generic-spinner sm | Editor de nodo: modal Enlace/Video, publicando
SPINNER | src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:491 | generic-spinner sm | Editor de nodo: catálogo de desafíos
SPINNER | src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:449 | generic-spinner sm | Asistente de nodo: materiales de la unidad
SPINNER | src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:522 | generic-spinner sm | Asistente de nodo: catálogo de desafíos
SPINNER | src/app/features/roadmap/ui/island-card/island-dock-card.component.ts:105 | spinner-en-boton | Archipiélago: botón "Entrar" mientras el barco atraca
SPINNER | src/app/features/roadmap/ui/material-access/material-access.component.ts:168 | generic-skeleton | Visor de material (drawer): página HTML
SPINNER | src/app/features/roadmap/ui/material-access/material-access.component.ts:181 | generic-spinner lg | Visor de material (drawer): vista previa de archivo
SPINNER | src/app/features/roadmap/ui/shop-interior/shop-interior.component.ts:90 | css-propio | Tienda: velo de transición con icono girando (keyframes veil-spin en shop-interior.component.css:148,171)
```

### Mercado, Economía, Harbor, Ranking, Dashboard y Encuestas

```text
SPINNER | src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts:136 | generic-skeleton | Primera carga y cada cambio de página de la lista de cursos (3 cards)
SPINNER | src/app/features/marketplace/pages/market-dashboard-page/market-dashboard-page.component.ts:43 | generic-skeleton | Bloque de recursos (vidas/escudos/ítems) del dashboard, text 2 líneas
SPINNER | src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:426 | generic-skeleton | Primera carga de la tienda/vitrina (6 cards)
SPINNER | src/app/features/marketplace/pages/offer-detail-page/offer-detail-page.component.ts:101 | generic-skeleton | Primera carga del detalle de oferta (debería ser generic-page-loading)
SPINNER | src/app/features/marketplace/pages/student-orders-page/student-orders-page.component.ts:179 | generic-skeleton | Historial de compras (3 cards), también en cada recarga
SPINNER | src/app/features/marketplace/pages/course-inventory-page/course-inventory-page.component.ts:61 | generic-skeleton | Inventario del curso, text 4 líneas
SPINNER | src/app/features/marketplace/pages/course-auctions-student-page/course-auctions-student-page.component.ts:216 | generic-skeleton | Listado de subastas (3 cards), también en cada recarga
SPINNER | src/app/features/marketplace/pages/course-goals-student-page/course-goals-student-page.component.ts:211 | generic-skeleton | Primera carga de metas (3 cards)
SPINNER | src/app/features/marketplace/pages/goal-detail-student-page/goal-detail-student-page.component.ts:104 | generic-skeleton | Primera carga del detalle de meta (card; debería ser generic-page-loading)
SPINNER | src/app/features/marketplace/pages/goal-detail-student-page/goal-detail-student-page.component.ts:105 | generic-skeleton | Primera carga del detalle de meta (text 6 líneas)
SPINNER | src/app/features/marketplace/ui/order-status/order-status.component.ts:48 | generic-spinner sm | Estado inline del pedido en el encabezado de la vitrina (con label kit.loading)
SPINNER | src/app/features/marketplace/ui/order-status/order-status.component.ts:62 | generic-spinner sm | Barra de seguimiento del pedido en /catalog (con label kit.loading)
SPINNER | src/app/features/marketplace/ui/purchase-button/purchase-button.component.ts:40 | spinner-en-boton | Botón "Comprar por N" del modal mientras el pedido procesa
SPINNER | src/app/features/marketplace/ui/purchase-button/purchase-button.component.ts:48 | texto | Texto "procesando" solo para lector de pantalla junto al botón de compra
SPINNER | src/app/features/marketplace/ui/purchase-confirm-modal/purchase-confirm-modal.component.ts:77 | texto | Paso "procesando" del modal de compra (marketplace.shop.processing)
SPINNER | src/app/features/marketplace/ui/cancel-order/cancel-order.component.ts:30 | texto | Label "Cancelando…" del botón deshabilitado de cancelar compra
SPINNER | src/app/features/marketplace/ui/goal-contribution-form/goal-contribution-form.component.ts:83 | texto | Label "Aportando..." del botón de aportar mientras está ocupado
SPINNER | src/app/features/marketplace/ui/goal-contribution-status/goal-contribution-status.component.ts:35 | otro (callout info de progreso) | "Enviando tu aporte" / "Aporte en proceso" mientras se envía y se confirma la retención
SPINNER | src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:161 | generic-skeleton | Primera carga de la tienda (gestión), vista lista (8 x text 2 líneas)
SPINNER | src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:163 | generic-skeleton | Primera carga de la tienda (gestión), vista cards (8 cards)
SPINNER | src/app/features/marketplace/pages/publish-offer-page/publish-offer-page.component.ts:103 | generic-skeleton | Carga de plantillas y del contexto del curso antes del editor (debería ser generic-page-loading)
SPINNER | src/app/features/marketplace/ui/offer-form/offer-form.component.ts:724 | texto | Botón final del editor de ofertas cambia a "Publicando…/Guardando…"
SPINNER | src/app/features/marketplace/pages/edit-offer-page/edit-offer-page.component.ts:108 | generic-skeleton | Carga de la oferta y del contexto antes del editor (debería ser generic-page-loading)
SPINNER | src/app/features/marketplace/pages/sales-summary-page/sales-summary-page.component.ts:203 | generic-skeleton | Primera carga del resumen de ventas (card)
SPINNER | src/app/features/marketplace/pages/sales-summary-page/sales-summary-page.component.ts:204 | generic-skeleton | Primera carga del resumen de ventas (text 5 líneas)
SPINNER | src/app/features/marketplace/pages/sales-summary-page/sales-summary-page.component.ts:435 | otro (guion "—" como placeholder) | Estadísticas del catálogo mientras carga (`catalogStat`)
SPINNER | src/app/features/marketplace/pages/auctions-manage-page/auctions-manage-page.component.ts:139 | generic-skeleton | Primera carga de subastas (gestión), vista lista
SPINNER | src/app/features/marketplace/pages/auctions-manage-page/auctions-manage-page.component.ts:141 | generic-skeleton | Primera carga de subastas (gestión), vista cards
SPINNER | src/app/features/marketplace/pages/auctions-manage-page/auctions-manage-page.component.ts:362 | texto | Botón del modal "Programar" cambia a "Programando…"
SPINNER | src/app/features/marketplace/pages/auction-form-page/auction-form-page.component.ts:92 | generic-page-loading | Carga de plantillas y de la subasta del formulario
SPINNER | src/app/features/marketplace/ui/auction-form/auction-form.component.ts:361 | texto | Botón final del formulario de subasta cambia a "Guardando…"
SPINNER | src/app/features/marketplace/pages/auction-detail-manage-page/auction-detail-manage-page.component.ts:105 | generic-page-loading | Primera carga del detalle de subasta
SPINNER | src/app/features/marketplace/pages/auction-detail-manage-page/auction-detail-manage-page.component.ts:152 | texto | Botón "Cerrar subasta" cambia a "Cerrando…"
SPINNER | src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:189 | generic-skeleton | Primera carga de metas (gestión), vista lista
SPINNER | src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:191 | generic-skeleton | Primera carga de metas (gestión), vista cards
SPINNER | src/app/features/marketplace/pages/publish-goal-page/publish-goal-page.component.ts:106 | generic-skeleton | Carga de catálogo, plantillas y contexto antes del formulario de meta (debería ser generic-page-loading)
SPINNER | src/app/features/marketplace/ui/goal-form/goal-form.component.ts:511 | texto | Botón "Guardar borrador" cambia a "Guardando borrador…"
SPINNER | src/app/features/marketplace/ui/goal-form/goal-form.component.ts:520 | texto | Botón "Publicar meta" cambia a "Publicando…"
SPINNER | src/app/features/marketplace/ui/goal-form/goal-form.component.ts:539 | texto | Botón "Guardar cambios" cambia a "Guardando cambios…"
SPINNER | src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:109 | texto | Botón "Publicar" cambia a "Publicando…"
SPINNER | src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:124 | texto | Botón "Descartar" cambia a "Descartando…"
SPINNER | src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:140 | texto | Botón "Cancelar meta" cambia a "Cancelando…"
SPINNER | src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:158 | generic-skeleton | Primera carga del detalle de meta (card; debería ser generic-page-loading)
SPINNER | src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:159 | generic-skeleton | Primera carga del detalle de meta (text 6 líneas)
SPINNER | src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:331 | generic-skeleton | Carga de la tabla de aportantes
SPINNER | src/app/features/marketplace/pages/edit-goal-page/edit-goal-page.component.ts:110 | generic-skeleton | Carga de meta, catálogo, plantillas y contexto antes del formulario (debería ser generic-page-loading)
SPINNER | src/app/features/accounting/pages/accounting-page/accounting-page.component.html:54 | generic-page-loading | Carga de los cursos de Economía (las tres vistas)
SPINNER | src/app/features/accounting/pages/accounting-page/accounting-page.component.html:107 | generic-skeleton | Últimas subastas y últimos movimientos de la billetera (text 5 líneas)
SPINNER | src/app/features/accounting/pages/accounting-page/accounting-page.component.html:244 | generic-page-loading | Carga de la economía del curso (cuenta, ítems y XP)
SPINNER | src/app/features/accounting/ui/wallet-movements/wallet-movements.component.html:98 | generic-skeleton | Lista completa de movimientos (text 5 líneas)
SPINNER | src/app/features/accounting/ui/wallet-movements/wallet-movements.component.html:180 | generic-skeleton | Ítem de la compra en el detalle de un movimiento (text 1 línea)
SPINNER | src/app/features/harbor/pages/harbor-page/harbor-page.component.ts:85 | generic-spinner lg | Overlay de carga del muelle 3D (debería ser generic-page-loading; spinner solo sm)
SPINNER | src/app/features/harbor/pages/harbor-page/harbor-page.component.ts:86 | texto | Label visible "Cargando…" debajo del spinner del muelle (aria-hidden, repite el label)
SPINNER | src/app/features/harbor/ui/harbor-course-sidebar/harbor-course-sidebar.component.ts:108 | generic-spinner (sin size) | Carga de la lista de cursos del panel lateral (lista: debería ser skeleton)
SPINNER | src/app/features/ranking/pages/ranking-page/ranking-page.component.html:147 | generic-skeleton | Carga de cursos para el selector de /ranking (1 card)
SPINNER | src/app/features/ranking/pages/ranking-page/ranking-page.component.html:182 | generic-skeleton | Encabezado esqueleto de la tabla del ranking
SPINNER | src/app/features/ranking/pages/ranking-page/ranking-page.component.html:193 | generic-skeleton | Filas esqueleto del ranking (10 filas con avatar y nombre)
SPINNER | src/app/features/ranking/ui/ranking-detail/ranking-detail.component.html:89 | texto | "Cargando racha" en el drawer de detalle
SPINNER | src/app/features/dashboard/pages/dashboard-page/dashboard-page.component.ts:53 | generic-skeleton | Primera carga de cursos del inicio (2 cards)
SPINNER | src/app/features/dashboard/ui/student-home/student-home.component.ts:106 | generic-skeleton | Resultados recientes del alumno (text 3 líneas)
SPINNER | src/app/features/dashboard/ui/home-attendance-row/home-attendance-row.component.ts:46 | generic-skeleton | Asistencia por curso (text 1 línea por fila)
SPINNER | src/app/features/dashboard/ui/professor-home/professor-home.component.ts:43 | otro (guion "—" como placeholder) | Stat "Alumnos con alerta" mientras carga (queda fijo, ver hallazgo)
SPINNER | src/app/features/dashboard/ui/professor-home/professor-home.component.ts:49 | otro (guion "—" como placeholder) | Stat "Solicitudes pendientes" mientras carga
SPINNER | src/app/features/dashboard/ui/manager-home/manager-home.component.ts:52 | otro (guion "—" como placeholder) | Stat "Solicitudes de acceso" mientras carga o si falla
SPINNER | src/app/features/dashboard/ui/manager-home/manager-home.component.ts:57 | otro (guion "—" como placeholder) | Stat "Cuentas pendientes" mientras carga o si falla
SPINNER | src/app/features/dashboard/ui/manager-home/manager-home.component.ts:63 | otro (guion "—" como placeholder) | Stat "Cursos activos" mientras carga o si falla
SPINNER | src/app/features/dashboard/ui/manager-home/manager-home.component.ts:83 | generic-skeleton | Solicitudes de acceso (text 3 líneas)
SPINNER | src/app/features/dashboard/ui/manager-home/manager-home.component.ts:122 | generic-skeleton | Cuentas pendientes (text 2 líneas)
SPINNER | src/app/features/dashboard/ui/manager-home/manager-home.component.ts:165 | generic-skeleton | Cursos activos (text 2 líneas)
SPINNER | src/app/features/surveys/pages/survey-list-page/survey-list-page.component.ts:20 | generic-spinner (sin size) | Primera carga de encuestas (lista: debería ser skeleton)
```

### Comunidad, Chat y Notificaciones

```text
SPINNER | src/app/features/community/pages/community-page/community-page.component.html:194 | generic-skeleton | carga inicial de foros y feed (lines=4, dentro de generic-card)
SPINNER | src/app/features/community/pages/moderation-page/moderation-page.component.ts:102 | generic-skeleton | bandeja de moderación: espera de permisos (lines=6)
SPINNER | src/app/features/community/pages/moderators-page/moderators-page.component.ts:97 | generic-skeleton | moderadores: espera de permisos (lines=6)
SPINNER | src/app/features/community/pages/post-editor-page/post-editor-page.component.html:12 | generic-page-loading | editor de pregunta: carga de la comunidad
SPINNER | src/app/features/community/pages/thread-page/thread-page.component.html:6 | generic-skeleton | hilo: carga inicial (5 skeletons, líneas 6-12)
SPINNER | src/app/features/community/pages/thread-page/thread-page.component.html:239 | spinner-en-boton | hilo: guardar edición de la pregunta
SPINNER | src/app/features/community/pages/thread-page/thread-page.component.html:454 | spinner-en-boton | hilo: publicar respuesta
SPINNER | src/app/features/community/pages/thread-page/thread-page.component.html:613 | spinner-en-boton | hilo: guardar edición de respuesta
SPINNER | src/app/features/community/pages/thread-page/thread-page.component.html:772 | spinner-en-boton | hilo: cargar más respuestas
SPINNER | src/app/features/community/ui/agent-note/agent-note.component.html:13 | generic-spinner sm | nota del agente pendiente (con aria-hidden en el host)
SPINNER | src/app/features/community/ui/attachment-text-preview/attachment-text-preview.component.html:3 | generic-spinner sm | preview de adjunto de texto
SPINNER | src/app/features/community/ui/community-about/community-about.component.html:9 | generic-skeleton | estadísticas de la comunidad (lines=3)
SPINNER | src/app/features/community/ui/community-discovery/community-discovery.component.html:30 | generic-skeleton | secciones de Descubrimiento (variant=card)
SPINNER | src/app/features/community/ui/community-discovery/community-discovery.component.html:77 | generic-skeleton | tendencias de Descubrimiento (lines=2)
SPINNER | src/app/features/community/ui/community-feed/community-feed.component.html:64 | generic-skeleton | feed de publicaciones (variant=card)
SPINNER | src/app/features/community/ui/image-lightbox/image-lightbox.component.html:41 | generic-spinner md | lightbox: imagen cargando (md fuera de page-loading)
SPINNER | src/app/features/community/ui/moderation-audit-table/moderation-audit-table.component.html:35 | generic-skeleton | tabla de auditoría (lines=6)
SPINNER | src/app/features/community/ui/moderation-table/moderation-table.component.ts:99 | generic-skeleton | tabla de reportes (lines=8)
SPINNER | src/app/features/community/ui/moderators-history-table/moderators-history-table.component.html:5 | generic-skeleton | historial de moderadores (lines=4)
SPINNER | src/app/features/community/ui/post-attachment-upload/post-attachment-upload.component.html:31 | otro (generic-progress determinado) | progreso de subida de adjunto con porcentaje
SPINNER | src/app/features/community/ui/post-moderation-panel/post-moderation-panel.component.ts:99 | generic-spinner sm | búsqueda de pregunta original al marcar duplicado
SPINNER | src/app/features/community/ui/community-tag-input/community-tag-input.component.html:73 | texto | sugerencias de etiquetas cargando
SPINNER | src/app/features/community/ui/post-editor/post-editor.component.html:67 | texto | editor: carga de desafíos resueltos
SPINNER | src/app/features/community/pages/moderation-page/moderation-page.component.ts:394 | texto | bandeja: "buscando" solo para lector de pantalla
SPINNER | src/app/features/chat/pages/admin-support-page/admin-support-page.component.ts:46 | generic-spinner (sin size) | soporte admin: directorio (componente sin ruta)
SPINNER | src/app/features/chat/pages/chat-desk/chat-desk.component.ts:71 | generic-spinner (sin size) | chat desk: personas (componente sin ruta)
SPINNER | src/app/features/chat/pages/chat-desk/chat-desk.component.ts:128 | generic-spinner (sin size) | chat desk: administradores (componente sin ruta)
SPINNER | src/app/features/chat/ui/teacher-student-picker/teacher-student-picker.component.ts:69 | generic-spinner (sin size) | chat docente: alumnos (componente sin ruta)
SPINNER | src/app/features/chat/pages/chat-notes/chat-notes.component.html:113 | generic-spinner sm | notas: guardando o borrando nota
SPINNER | src/app/features/chat/ui/notes-strip/notes-strip.component.html:53 | generic-spinner sm | notas: carga de la tira
SPINNER | src/app/features/chat/ui/chat-panel-list/chat-panel-list.component.html:7 | generic-skeleton | panel de chat: lista de conversaciones (avatar + text por fila)
SPINNER | src/app/features/chat/ui/chat-panel-search-results/chat-panel-search-results.component.html:13 | generic-skeleton | panel de chat: resultados de búsqueda (avatar + text)
SPINNER | src/app/features/chat/ui/course-channel-view/course-channel-view.component.ts:236 | generic-spinner (sin size) | sala de grupo: carga y recargas (reemplaza el feed)
SPINNER | src/app/features/chat/ui/direct-conversation-view/direct-conversation-view.component.ts:159 | generic-spinner (sin size) | conversación directa: carga y recargas (reemplaza el feed)
SPINNER | src/app/features/chat/pages/chat-panel-page/chat-panel-page.component.html:498 | texto | difusión: mensajes de la campaña cargando
SPINNER | src/app/features/chat/pages/chat-panel-page/chat-panel-page.component.html:606 | texto | difusión: lista de campañas cargando
SPINNER | src/app/features/chat/ui/channel-message-item/channel-message-item.component.ts:234 | texto | mensaje propio "enviando"
SPINNER | src/app/features/chat/ui/chat-audio-message/chat-audio-message.component.ts:39 | texto | nota de voz cargando
SPINNER | src/app/features/notifications/ui/notification-bell/notification-bell.component.html:95 | generic-spinner (sin size) | campanita: carga inicial de la lista
SPINNER | src/app/features/notifications/ui/notification-bell/notification-bell.component.html:141 | spinner-en-boton | campanita: ejecutar acción de la notificación
SPINNER | src/app/features/notifications/ui/notification-card/notification-card.component.ts:127 | spinner-en-boton | historial: ejecutar acción de la tarjeta
SPINNER | src/app/features/notifications/pages/notifications-page/notifications-page.component.html:63 | generic-skeleton | historial: carga inicial (variant=card x4)
SPINNER | src/app/features/notifications/ui/notification-channels/notification-channels.component.html:3 | generic-spinner md | canales: carga inicial (md fuera de page-loading)
SPINNER | src/app/features/notifications/ui/discord-return-drawer/discord-return-drawer.component.ts:67 | spinner-en-boton | drawer Discord: confirmar (sin label)
SPINNER | src/app/features/notifications/ui/invitation-list/invitation-list.component.ts:43 | generic-skeleton | invitaciones del alumno (variant=card)
SPINNER | src/app/features/notifications/ui/invitation-manager/invitation-manager.component.ts:66 | generic-skeleton | invitaciones del docente: cursos (variant=card x2)
SPINNER | src/app/features/notifications/ui/external-groups-panel/external-groups-panel.component.html:58 | generic-spinner (sin size) | grupos externos del curso (reemplaza el formulario en recargas)
SPINNER | src/app/features/notifications/ui/external-groups-form/external-groups-form.component.html:68 | spinner-en-boton | invitar bot de Discord (sin label)
SPINNER | src/app/features/notifications/ui/external-groups-form/external-groups-form.component.html:109 | spinner-en-boton | guardar grupos
SPINNER | src/app/features/notifications/ui/course-alert-rules/course-alert-rules.component.html:21 | generic-spinner (sin size) | reglas de alerta: carga
SPINNER | src/app/features/notifications/ui/course-alert-rules/course-alert-rules.component.html:80 | spinner-en-boton | reglas de alerta: guardar regla
SPINNER | src/app/features/notifications/ui/course-alert-rules/course-alert-rules.component.html:93 | spinner-en-boton | reglas de alerta: probar alerta
SPINNER | src/app/features/notifications/pages/discord-user-callback-page/discord-user-callback-page.component.ts:20 | generic-spinner lg | callback Discord usuario (sin label propio)
SPINNER | src/app/features/notifications/pages/discord-bot-callback-page/discord-bot-callback-page.component.ts:20 | generic-spinner lg | callback Discord bot (sin label propio)
SPINNER | src/app/features/notifications/wellbeing/pages/wellbeing-page/wellbeing-page.component.ts:74 | generic-skeleton | bienestar: carga inicial (variant=card x9, líneas 74-87)
```

### Backoffice (Admin) y Gobernanza de IA

```text
SPINNER | src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:73 | generic-skeleton | primera carga del catálogo de disparadores
SPINNER | src/app/features/admin/pages/users-list-page/users-list-page.component.html:82 | generic-skeleton | filas de la tabla de usuarios en la primera carga (5 celdas por fila)
SPINNER | src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:74 | generic-skeleton | lista blanca, vista Habilitados
SPINNER | src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:170 | generic-skeleton | lista blanca, vista Pendientes
SPINNER | src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:217 | generic-skeleton | lista blanca, vista Resueltas
SPINNER | src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html:39 | generic-spinner lg | primera carga del catálogo de parámetros (lista)
SPINNER | src/app/features/admin/slices/01-parameters-catalog/ui/parameter-create-drawer/parameter-create-drawer.component.html:71 | generic-spinner sm | capacidades del microservicio en el drawer Nuevo parámetro
SPINNER | src/app/features/admin/slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component.html:14 | generic-skeleton | historial de un parámetro (página)
SPINNER | src/app/features/admin/slices/04-parameter-history/ui/parameter-history-panel/parameter-history-panel.component.ts:43 | generic-skeleton | historial de un parámetro (drawer del catálogo)
SPINNER | src/app/features/admin/slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component.ts:113 | generic-skeleton | eventos de una fuente de ingesta
SPINNER | src/app/features/admin/slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component.ts:149 | generic-skeleton | frescura por tema de ingesta
SPINNER | src/app/features/admin/slices/07-admin-dashboard-shell/admin-dashboard-home.component.html:572 | generic-skeleton | bloque de carga compartido del inicio (atención, cambios, vistas previas, riesgo, satisfacción, frescura)
SPINNER | src/app/features/admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component.html:73 | generic-skeleton | tarjetas de proveedores LLM (2 cards)
SPINNER | src/app/features/admin/slices/09-llm-providers/ui/llm-provider-drawer/llm-provider-drawer.component.html:131 | generic-spinner sm | prueba de conexión en el drawer de proveedor
SPINNER | src/app/features/admin/slices/09-llm-providers/ui/llm-provider-status/llm-provider-status.component.ts:27 | generic-spinner sm | prueba en curso en la tarjeta/detalle del proveedor
SPINNER | src/app/features/admin/slices/10-llm-models/pages/llm-functions-panel/llm-functions-panel.component.html:39 | generic-skeleton | tarjetas de funciones LLM (2 cards)
SPINNER | src/app/features/admin/slices/10-llm-models/ui/chat-moderation-card/chat-moderation-card.component.html:43 | generic-skeleton | tarjeta de moderación del chat
SPINNER | src/app/features/admin/slices/10-llm-models/ui/chat-moderation-card/chat-moderation-card.component.html:125 | generic-skeleton | drawer de moderación del chat
SPINNER | src/app/features/admin/slices/10-llm-models/ui/chat-moderation-card/chat-moderation-card.component.html:192 | spinner-en-boton | botón Probar del clasificador principal
SPINNER | src/app/features/admin/slices/10-llm-models/ui/chat-moderation-card/chat-moderation-card.component.html:264 | spinner-en-boton | botón Probar del clasificador de respaldo
SPINNER | src/app/features/admin/slices/10-llm-models/ui/llm-chat-probe/llm-chat-probe.component.html:18 | generic-spinner sm | respuesta del chat de prueba de un modelo
SPINNER | src/app/features/admin/slices/10-llm-models/ui/llm-function-card/llm-function-card.component.html:195 | spinner-en-boton | botón Probar del modelo activo de la función
SPINNER | src/app/features/admin/slices/10-llm-models/ui/llm-function-card/llm-function-card.component.html:349 | spinner-en-boton | botón Probar de un respaldo
SPINNER | src/app/features/admin/slices/10-llm-models/ui/llm-function-card/llm-function-card.component.html:442 | spinner-en-boton | botón Probar en el selector de modelo
SPINNER | src/app/features/admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component.html:36 | generic-skeleton | filas de la tabla de auditoría
SPINNER | src/app/features/admin/slices/12-golden-set-cases/pages/golden-set-case-page/golden-set-case-page.component.html:22 | generic-skeleton | caso del golden set (text + card)
SPINNER | src/app/features/admin/slices/12-golden-set-cases/pages/golden-set-cases-page/golden-set-cases-page.component.html:65 | generic-skeleton | versiones del golden set (2 cards)
SPINNER | src/app/features/admin/slices/12-golden-set-cases/pages/golden-set-version-page/golden-set-version-page.component.html:25 | generic-skeleton | versión del golden set (text + card)
SPINNER | src/app/features/admin/slices/12-golden-set-profile/pages/golden-set-profile-page/golden-set-profile-page.component.html:11 | generic-page-loading | primera carga del perfil de calibración
SPINNER | src/app/features/admin/slices/12-golden-set-profile/pages/golden-set-profile-page/golden-set-profile-page.component.html:63 | texto | listas de plantillas y golden sets del formulario de perfil
SPINNER | src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:49 | texto | evaluador activo (dato "Cargando…")
SPINNER | src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:59 | texto | candidato a calibrar (dato "Cargando…")
SPINNER | src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:73 | generic-skeleton | tabla de candidatos
SPINNER | src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:129 | generic-skeleton | tabla de corridas (también en cada recarga)
SPINNER | src/app/features/admin/slices/14-alerts/pages/alerts-page/alerts-page.component.html:52 | generic-skeleton | pestaña Umbrales
SPINNER | src/app/features/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html:42 | generic-skeleton | pestaña Alertas activas
SPINNER | src/app/features/admin/slices/14-alerts/ui/alert-notify-modal/alert-notify-modal.component.html:42 | generic-spinner sm | alumnos afectados en el modal Notificar
SPINNER | src/app/features/admin/slices/14-alerts/ui/manual-alert-drawer/manual-alert-drawer.component.html:79 | generic-skeleton | alumnos del curso en el drawer Alerta manual
SPINNER | src/app/features/admin/slices/15-admin-dashboards/pages/admin-dashboards-page/admin-dashboards-page.component.html:75 | generic-skeleton | pestaña Cursos de dashboards (2 cards)
SPINNER | src/app/features/admin/slices/15-admin-dashboards/pages/admin-dashboards-page/admin-dashboards-page.component.html:136 | generic-skeleton | pestaña Usuarios de dashboards (2 cards)
SPINNER | src/app/features/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.html:55 | generic-skeleton | KPIs de satisfacción (4 cards)
SPINNER | src/app/features/admin/slices/15-report-builder/pages/report-builder-page/report-builder-page.component.html:32 | generic-skeleton | catálogo de métricas del constructor
SPINNER | src/app/features/admin/slices/15-report-builder/pages/report-builder-page/report-builder-page.component.html:98 | generic-spinner sm | generación del reporte y cambio de página (reemplaza los resultados)
SPINNER | src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:52 | generic-skeleton | primera carga del panel docente
SPINNER | src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.html:48 | generic-spinner sm | recarga de la evolución del costo al cambiar filtros
SPINNER | src/app/features/admin/slices/17-ai-consumption/ui/consumption-state/consumption-state.component.ts:57 | generic-skeleton | estado de carga compartido de todas las pantallas de Consumo de IA
SPINNER | src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:67 | generic-skeleton | versiones de términos
SPINNER | src/app/features/admin/slices/18-legal-terms/ui/terms-audit/terms-audit.component.html:49 | generic-spinner sm | auditoría de términos (lista)
SPINNER | src/app/features/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.html:95 | generic-skeleton | carga de ajustes del sistema (title + text por grupo)
SPINNER | src/app/features/admin/slices/18-system-settings/ui/system-settings-form/system-settings-form.component.html:205 | generic-spinner sm | integración Git global
SPINNER | src/app/features/admin/slices/18-system-settings/ui/system-settings-form/system-settings-form.component.html:333 | generic-skeleton | ajuste de vinculación Git
SPINNER | src/app/features/admin/slices/18-system-settings/ui/system-settings-form/system-settings-form.component.html:388 | generic-skeleton | máximo de dispositivos de confianza
SPINNER | src/app/features/admin/slices/19-course-parameters/pages/course-parameters-editor/course-parameters-editor.component.ts:123 | generic-page-loading | editor de parámetros del curso (componente no montado)
SPINNER | src/app/features/admin/slices/21-rubric-templates/pages/rubric-template-editor-page/rubric-template-editor-page.component.html:20 | generic-skeleton | editor de plantilla de rúbrica (text + card)
SPINNER | src/app/features/admin/slices/21-rubric-templates/pages/rubric-templates-page/rubric-templates-page.component.html:59 | generic-skeleton | lista de plantillas de rúbrica (2 cards)
SPINNER | src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:98 | generic-spinner (sin size) | estado de calibración del curso (reemplaza la página)
SPINNER | src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:107 | generic-spinner (sin size) | lista de alertas de gobernanza (también al paginar)
```
