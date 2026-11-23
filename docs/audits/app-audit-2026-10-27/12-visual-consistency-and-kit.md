# 12. Consistencia visual y uso del kit

Parte de la auditoría del 2026-10-27 sobre `develop` (`dccf82ba5`). Informe completo: [`../app-audit-2026-10-27.md`](../app-audit-2026-10-27.md). Índice de temas: [`README.md`](README.md).

Tema agregado a los 11 pedidos. Junta los hallazgos que no son de datos ni de lógica, sino de **estándar visual y uso del kit**: tonos legacy, componentes del kit reemplazados por HTML propio o usados con la API deprecada, anchos y paddings de página propios, y servicios del kit usados directo en lugar de los del core. Ponerlos en otro tema hubiera mezclado arreglos de distinta naturaleza.

## La regla

`docs/skills/ui-standardization/references/standards.md` (una forma por problema):

- Tonos: solo `info`, `success`, `warning` y `danger` (`neutral` en toasts). Nunca `cyan`, `magenta`, `green`, `red` ni `appearance="solid"`. `gold` solo en economía y recompensas.
- Estados: `GenericBadge` con el mapa común `core/ui/status/status-tone.ts`.
- Página: `section.page` sin padding ni `max-width`; `GenericTitle` nivel 1.
- Overlays: no se agregan `GenericDrawer` nuevos (deprecado en 0.10), salvo en las listas del Backoffice según AGENTS.md.
- Toasts: `core/services/toast.service.ts`, nunca `ToastService` del kit directo.
- Campos: solo `Generic*` (`GenericTimeField`, `GenericDateTimeField`…), nunca `type="time"` ni `datetime-local` nativos.

## Arreglo de raíz

1. Un reemplazo global de los tonos legacy. El harness ya detecta parte con `check:ui-kit` y `check:tokens`.
2. Pasar cada pantalla marcada a los componentes del kit que corresponden, una por pantalla, siguiendo la skill `ui-standardization`.

## Resumen

**46 hallazgos**: 0 de severidad Alta, 2 Media y 44 Baja.

| Módulo                                                    | Alta | Media | Baja | Total |
| --------------------------------------------------------- | ---- | ----- | ---- | ----- |
| Auth, Perfil, Calibración de cursos y Shell/Core          | 0    | 0     | 5    | 5     |
| Cursos                                                    | 0    | 0     | 17   | 17    |
| Desafíos teóricos y catálogo                              | 0    | 0     | 8    | 8     |
| Desafíos prácticos, evidencia y revisión                  | 0    | 0     | 2    | 2     |
| Roadmap y Onboarding                                      | 0    | 0     | 1    | 1     |
| Mercado, Economía, Harbor, Ranking, Dashboard y Encuestas | 0    | 0     | 2    | 2     |
| Comunidad, Chat y Notificaciones                          | 0    | 0     | 6    | 6     |
| Backoffice (Admin) y Gobernanza de IA                     | 0    | 2     | 3    | 5     |

## Hallazgos por módulo y pantalla

### Auth, Perfil, Calibración de cursos y Shell/Core

#### Registro por invitación · `/invitation/register` (`src/app/features/auth/pages/invitation-register-page/invitation-register-page.component.ts`)

| #   | Severidad | Hallazgo                                                                       | Evidencia                                                                                                                                                                                              | Sugerencia                      | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- | ------------------ |
| 1   | Baja      | Errores con `div.alert.alert-danger` hechos a mano en vez de `GenericCallout`. | `src/app/features/auth/pages/invitation-register-page/invitation-register-page.component.html:126`, `src/app/features/auth/pages/invitation-register-page/invitation-register-page.component.html:144` | `GenericCallout tone="danger"`. | Otro               |

#### Verificación de invitación · `/invitation/verify` (`src/app/features/auth/pages/invitation-verify-page/invitation-verify-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                          | Evidencia                                                                                      | Sugerencia                           | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------ |
| 1   | Baja      | Código con `GenericInput type="tel"` en vez de `GenericOtpInput` y sin `<form>` (Enter no envía). | `src/app/features/auth/pages/invitation-verify-page/invitation-verify-page.component.ts:45-54` | `GenericOtpInput` dentro de un form. | Otro               |

#### Perfil › Cuenta de Google (`src/app/features/profile/ui/google-account-card/google-account-panel.component.ts`)

| #   | Severidad | Hallazgo                                                                | Evidencia                                                                                  | Sugerencia         | Categoría original |
| --- | --------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------ | ------------------ |
| 1   | Baja      | El código institucional usa `GenericInput` en vez de `GenericOtpInput`. | `src/app/features/profile/ui/google-account-card/google-account-card.component.html:24-32` | `GenericOtpInput`. | Otro               |

#### Caso de Golden Set · `/courses/:cohortId/settings/calibration/golden-sets/:versionId/cases/:caseId` (`src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.ts`)

| #   | Severidad | Hallazgo                                                                           | Evidencia                                                                                                                                                                                                              | Sugerencia                                       | Categoría original |
| --- | --------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------ |
| 1   | Baja      | Error de campo hecho a mano (`p.field-error`) y estado "no encontrado" sin salida. | `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html:57-59`, `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html:34-38` | `[error]` del campo y `stateAction` para volver. | Otro               |

#### Topbar y menú de cuenta (`src/app/core/layout/topbar/topbar.component.ts`, `src/app/core/layout/account-preferences/account-preferences.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                              | Evidencia                                                                                                       | Sugerencia                                   | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------ |
| 1   | Baja      | El disparador del chat lleva clases `tpi-btn` escritas a mano (prohibido) y el menú de cuenta es un `<button class="me-chip">` nativo con menú propio en vez de `GenericAccountMenu`. | `src/app/core/layout/topbar/topbar.component.html:29`, `src/app/core/layout/topbar/topbar.component.html:46-79` | `GenericButtonStyle` y `GenericAccountMenu`. | Otro               |

### Cursos

#### Mis cursos (alumno y docente) · `/courses` (`src/app/features/courses/pages/course-list-page/course-list-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                  | Evidencia                                                                                                                                                                                                                                                                                                                                                                                                                           | Sugerencia                              | Categoría original |
| --- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------ |
| 1   | Baja      | Tonos y variantes legacy: `green` en `STATUS_CONFIGS`, badges `appearance="solid"` (cohort-card, student-course-card y chip de docente del drawer), botón "Crear curso" en `gold` (reservado a economía). | `src/app/features/courses/ui/cohort-card/cohort-card.component.ts:18`, `src/app/features/courses/ui/cohort-card/cohort-card.component.html:30`, `src/app/features/courses/ui/student-course-card/student-course-card.component.html:143`, `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:605`, `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:182-191` | `success`, `soft`/`outline`, `primary`. | Otro               |

#### Shell de cohorte · `/courses/:cohortId` (`src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                              | Evidencia                                                                                                                                                                                                                                                                                                        | Sugerencia                       | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------ |
| 1   | Baja      | Drawer "Asignar profesores": tonos y variantes legacy (badge `green`/`cyan`, botón `variant="cyan"`). | `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:101`, `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:105`, `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:144` | `success`/`neutral` y `primary`. | Otro               |

#### Contenido General · `/courses/:cohortId/general` (`src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                          | Evidencia                                                                                                                                                          | Sugerencia                                            | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- | ------------------ |
| 1   | Baja      | Éxitos en un `GenericCallout tone="green"` (legacy) que nunca se limpia y convive con errores posteriores; en roadmap propio se suma el toast de éxito del store. | `src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts:139-143`, `src/app/features/roadmap/data-access/roadmap/roadmap.store.ts:777` | Toast `success` vía `core/services/toast.service.ts`. | Otro               |
| 2   | Baja      | Tonos y variantes legacy: badge de visibilidad `'green'`, submit del modal de sección `variant="cyan"`.                                                           | `src/app/features/courses/data-access/section.models.ts:213`, `src/app/features/courses/ui/section-form-modal/section-form-modal.component.ts:112`                 | `success` y `primary`.                                | Otro               |

#### Detalle de sección · `/courses/:cohortId/sections/:sectionId` (`src/app/features/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts`)

| #   | Severidad | Hallazgo                                                              | Evidencia                                                                                                                                                                                                        | Sugerencia                    | Categoría original |
| --- | --------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------ |
| 1   | Baja      | Tonos legacy: callout `tone="gold"` y badge de visibilidad `'green'`. | `src/app/features/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts:114`, `src/app/features/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts:203` | `warning`/`info` y `success`. | Otro               |

#### Configuración de sección · `/courses/:cohortId/general/sections/:sectionId/settings` (`src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts`)

| #   | Severidad | Hallazgo                                                                        | Evidencia                                                                                                                                                                                                                                                                                              | Sugerencia                          | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- | ------------------ |
| 1   | Baja      | Tonos legacy: callout `green` y `neutral`; badges `cyan`/`gold` en condiciones. | `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:118`, `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:151`, `src/app/features/courses/ui/section-restriction-editor/section-restriction-editor.component.ts:530-533` | `success`, `info` y tonos actuales. | Otro               |

#### Código HTML de la sección · `/courses/:cohortId/general/sections/:sectionId/html-page` (`src/app/features/courses/pages/section-html-page-editor-page/section-html-page-editor-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                  | Evidencia                                                                                                                                                                                                                       | Sugerencia        | Categoría original |
| --- | --------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------------ |
| 1   | Baja      | Usa `ToastService` del kit directamente; el estándar es `core/services/toast.service.ts` (que deduplica). | `src/app/features/courses/pages/section-html-page-editor-page/section-html-page-editor-page.component.ts:30`, `src/app/features/courses/pages/section-html-page-editor-page/section-html-page-editor-page.component.ts:346-352` | Servicio de core. | Otro               |

#### Calificaciones · `/courses/:cohortId/grades` (`src/app/features/courses/pages/cohort-grades-page/cohort-grades-page.component.ts`)

| #   | Severidad | Hallazgo                                                                       | Evidencia                                                                                   | Sugerencia                      | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------- | ------------------ |
| 1   | Baja      | Toast de exportación con tono legacy `green` y `ToastService` del kit directo. | `src/app/features/courses/pages/cohort-grades-page/cohort-grades-page.component.ts:469-471` | `success` vía servicio de core. | Otro               |

#### Participantes · `/courses/:cohortId/participants` (`src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                       | Evidencia                                                                                                                                                                                                                                                                                                                                                                  | Sugerencia                         | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------ |
| 1   | Baja      | Tonos legacy (toasts `green`/`red`/`gold`, badges `cyan`/`green`, callouts `gold`) y `ToastService` del kit en vez del de core.                                                | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.ts:26`, `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.ts:855`, `src/app/features/courses/data-access/cohort-participant.models.ts:440-479`, `src/app/features/courses/ui/csv-import-summary/csv-import-summary.component.ts:211` | Tonos actuales y servicio de core. | Otro               |
| 2   | Baja      | Una fila sin acciones muestra "—" con un `[title]` nativo "Participante dado de baja" como única información; para solo lectura aparece también en filas activas (dato falso). | `src/app/features/courses/ui/participant-row-actions/participant-row-actions.component.html:12`, `src/app/features/courses/ui/participant-row-actions/participant-row-actions.component.ts:41-47`                                                                                                                                                                          | Texto o tooltip correcto por caso. | Otro               |

#### Invitaciones · `/courses/:cohortId/invitations` y pestaña Invitaciones de Participantes (`src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.ts`)

| #   | Severidad | Hallazgo                                                              | Evidencia                                                                  | Sugerencia             | Categoría original |
| --- | --------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------- | ------------------ |
| 1   | Baja      | Tonos legacy en badges de estado (`cyan`, `red`, `green`, `magenta`). | `src/app/features/courses/data-access/cohort-invitations.models.ts:99-108` | Mapa de `status-tone`. | Otro               |

#### Asistencia: configuración · `/courses/:cohortId/attendance/settings` (`src/app/features/courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                     | Evidencia                                                                                                                                                                                                                               | Sugerencia              | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------ |
| 1   | Baja      | Las etiquetas de `GenericInput` se ocultan con `::ng-deep` (TODO) aunque el kit 0.13 ya tiene `labelHidden`. | `src/app/features/courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts:357-366`, `src/app/features/courses/ui/attendance/attendance-statuses-editor/attendance-statuses-editor.component.ts:125-134` | `[labelHidden]="true"`. | Otro               |

#### Asistencia: componentes compartidos · varias rutas (`src/app/features/courses/ui/attendance/`, `src/app/features/courses/data-access/attendance/`)

| #   | Severidad | Hallazgo                                                                                                                         | Evidencia                                                                                   | Sugerencia       | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------- | ------------------ |
| 1   | Baja      | `app-attendance-help` es un botón de ayuda propio con el carácter "?" en lugar de `app-help-hint` o un botón `iconOnly` del kit. | `src/app/features/courses/ui/attendance/attendance-help/attendance-help.component.ts:15-20` | `app-help-hint`. | Otro               |

#### Configuración del curso · `/courses/:cohortId/settings` (`src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                             | Evidencia                                                                                                                                                                                                                                                                              | Sugerencia                   | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------ |
| 1   | Baja      | "Horario desde/hasta" con `generic-input type="time"` (input nativo prohibido).                                                                                      | `src/app/features/courses/ui/cohort-settings-form/cohort-settings-form.component.ts:288-300`                                                                                                                                                                                           | `GenericTimeField`.          | Otro               |
| 2   | Baja      | El cuentagotas de Apariencia es un `<input type="color">` nativo.                                                                                                    | `src/app/features/courses/ui/cohort-color-picker/cohort-color-picker.component.html:88-95`                                                                                                                                                                                             | `GenericColorField`.         | Otro               |
| 3   | Baja      | Tonos legacy: callouts `green` (activado, archivado, clonado), callout `gold` y `tone="danger"` en `generic-modal` (deprecado); éxitos como callout en vez de toast. | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:244`, `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:742-747`, `src/app/features/courses/ui/cohort-archive-card/cohort-archive-card.component.ts:90-96` | `success`/`warning` y toast. | Otro               |

#### Créditos del alumno · `/courses/:cohortId/ai-consumption/credits/students/:studentId` (`src/app/features/courses/pages/course-student-ai-credits-page/course-student-ai-credits-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                      | Evidencia                                                                                                                                                                                                                            | Sugerencia              | Categoría original |
| --- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- | ------------------ |
| 1   | Baja      | El fallo del padrón se muestra con `tone="info"` sin reintento y el encabezado dice "Nombre del alumno no disponible" también mientras carga. | `src/app/features/courses/pages/course-student-ai-credits-page/course-student-ai-credits-page.component.html:6`, `src/app/features/courses/pages/course-student-ai-credits-page/course-student-ai-credits-page.component.html:89-93` | `danger` con reintento. | Otro               |

### Desafíos teóricos y catálogo

#### Catálogo de desafíos (docente) · `/challenges` (`src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                         | Evidencia                                                                                                                                                                                     | Sugerencia                        | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------ |
| 1   | Baja      | El detalle y el historial abren en un `GenericDrawer`, deprecado desde el kit 0.10.                                                              | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:238-292`                                                                                            | `GenericTableRowDetail` o página. | Otro               |
| 2   | Baja      | El filtro booleano "Solo obligatorios" usa `GenericSwitch` (el estándar pide `GenericCheckbox`) y el catálogo pagina de a 5 (el estándar es 10). | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:88-93`, `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.ts:90` | `GenericCheckbox` y página de 10. | Otro               |

#### Biblioteca de desafíos · `/challenges/library` (`src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.ts`)

| #   | Severidad | Hallazgo                                                                   | Evidencia                                                                                                | Sugerencia                        | Categoría original |
| --- | --------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------ |
| 1   | Baja      | La vista previa usa un `GenericDrawer` nuevo, deprecado desde el kit 0.10. | `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:177-208` | `GenericTableRowDetail` o página. | Otro               |

#### Vista previa de desafío (staff) · `/challenges/:challengeId/preview` (`src/app/features/challenges/pages/challenge-preview-page/challenge-preview-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                | Evidencia                                                                                              | Sugerencia              | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------- | ------------------ |
| 1   | Baja      | La página fija su ancho con `max-width: 72rem; margin-inline: auto`, que el estándar de layout prohíbe. | `src/app/features/challenges/pages/challenge-preview-page/challenge-preview-page.component.ts:144-145` | Quitar el ancho máximo. | Otro               |

#### Mis intentos · `/attempts` (`src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                        | Evidencia                                                                                        | Sugerencia                                 | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------ | ------------------ |
| 1   | Baja      | El badge de estado es siempre `tone="neutral"`: aprobado, pendiente y reprobado se ven iguales. | `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:113`, `:149` | Mapear a las familias de `status-tone.ts`. | Otro               |

#### Componentes del hub sin uso · `(sin ruta)` (`src/app/features/challenges/ui/challenge-history-heading/`, `src/app/features/challenges/ui/challenge-history-table/`)

| #   | Severidad | Hallazgo                                                                                                                                                                   | Evidencia                                                                                                                                                                                                | Sugerencia                       | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------ |
| 1   | Baja      | `app-challenge-history-heading` y `app-challenge-history-table` no se usan en ningún template ni ruta (código muerto). La tabla además usa la apariencia legacy `'solid'`. | `src/app/features/challenges/ui/challenge-history-heading/challenge-history-heading.component.ts:8-38`, `src/app/features/challenges/ui/challenge-history-table/challenge-history-table.component.ts:39` | Eliminarlos o corregir a `soft`. | Otro               |

#### Intento teórico · `/challenges/theoretical/attempts/:attemptId` (`src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                         | Evidencia                                                                                                                                                                                                                                                                                                                                                             | Sugerencia                                           | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------ |
| 1   | Baja      | [Arcade] Controles con `<button>` nativo y estilo propio (`.pixel-button`/`.btn`) en el diálogo, las máquinas, el HUD, el cartel final y los pads (AGENTS #11, hoy en baseline). | `src/app/features/challenges/theoretical-challenges/ui/arcade-walkway/arcade-walkway.component.html:441`, `:501`, `:510`, `:514`; `src/app/features/challenges/theoretical-challenges/ui/arcade-walkway/arcade-hud.component.html:3`, `:22`; `src/app/features/challenges/theoretical-challenges/ui/arcade-mechanics/calculator-pad/calculator-pad.component.html:72` | `GenericButton` o pedir al kit una variante "pixel". | Otro               |

#### Revisión de borrador · `/challenges/theoretical/generator/:cohortId/requests/:requestId` (`src/app/features/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                            | Evidencia                                                                                                           | Sugerencia          | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------ |
| 1   | Baja      | Usa `GenericTabs` para filtrar la lista (Todas/Pendientes/Aprobadas/Descartadas). El estándar pide `GenericSegmented` para filtros. | `src/app/features/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:328-339` | `GenericSegmented`. | Otro               |

### Desafíos prácticos, evidencia y revisión

#### Sokoban (bloques de código) · `/challenges/practical/sokoban/:challengeId` (`src/app/features/challenges/practical-challenges/pages/sokoban-play-page/sokoban-play-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                          | Evidencia                                                                                                                   | Sugerencia                                                         | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------ |
| 1   | Baja      | El panel usa `GenericDrawer` (deprecado para overlays nuevos) y Cancelar va como `secondary` en lugar de `ghost`. | `src/app/features/challenges/practical-challenges/ui/sokoban-gate-dialog/sokoban-gate-dialog.component.html:1-10`, `:45-52` | Migrar según la sección 10 de los estándares; Cancelar en `ghost`. | Otro               |

#### Configuración del contenido del desafío (inline / SQL) · `/challenges/practical/setup/:challengeId` (`src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                                                                                                                  | Evidencia                                                                                                                                           | Sugerencia                                                          | Categoría original |
| --- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------ |
| 1   | Baja      | El formulario "¿En qué curso se dicta este desafío?" usa `<input>` y `<select>` nativos en lugar de `GenericInput`/`GenericSelect`; en modo manual pide tipear "los identificadores del destino" (IDs internos), y el submit queda deshabilitado con el formulario inválido sin mostrar errores de campo. | `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:313-325`, `:347-354`, `:364-372` | Campos `Generic*` con `[error]`, submit habilitado, sin tipear IDs. | Otro               |

### Roadmap y Onboarding

#### Retorno OAuth del proveedor - `/onboarding/github/callback` y alias `/vinculacion/callback` (`src/app/features/onboarding/pages/git-link-callback-page/git-link-callback-page.component.ts`)

| #   | Severidad | Hallazgo                                                        | Evidencia                                                                                          | Sugerencia           | Categoría original |
| --- | --------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------- | ------------------ |
| 1   | Baja      | Botón con variante legacy `cyan` (prohibida para código nuevo). | `src/app/features/onboarding/pages/git-link-callback-page/git-link-callback-page.component.html:4` | `variant="primary"`. | Otro               |

### Mercado, Economía, Harbor, Ranking, Dashboard y Encuestas

#### Tienda del curso · `/marketplace/course/:courseId/catalog` (`src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                              | Evidencia                                                                                           | Sugerencia            | Categoría original |
| --- | --------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------- | ------------------ |
| 1   | Baja      | El callout de inscripción usa los tonos legacy `'red'` y `'gold'` (el kit solo acepta `info/success/warning/danger`). | `src/app/features/marketplace/ui/course-enrollment-notice/course-enrollment-notice.component.ts:79` | `danger` / `warning`. | Otro               |

#### Inventario del curso · `/marketplace/course/:courseId/inventory` (`src/app/features/marketplace/pages/course-inventory-page/course-inventory-page.component.ts`)

| #   | Severidad | Hallazgo                                               | Evidencia                                                                                                                                                                      | Sugerencia                                                        | Categoría original |
| --- | --------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- | ------------------ |
| 1   | Baja      | Los badges de estado usan tonos legacy `green`/`cyan`. | `src/app/features/marketplace/data-access/course-inventory.models.ts:11-12`, `src/app/features/marketplace/pages/course-inventory-page/course-inventory-page.component.ts:101` | Mapear con `core/ui/status/status-tone.ts` (`success`/`primary`). | Otro               |

### Comunidad, Chat y Notificaciones

#### Editor de pregunta o resolución · `/courses/:cohortId/community/new` y `/courses/:cohortId/community/posts/new` (`src/app/features/community/pages/post-editor-page/post-editor-page.component.ts`)

| #   | Severidad | Hallazgo                                                            | Evidencia                                                                      | Sugerencia   | Categoría original |
| --- | --------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------ | ------------------ |
| 1   | Baja      | Cancelar y Publicar usan `size="lg"` (lg solo en auth, estándar 9). | `src/app/features/community/ui/post-editor/post-editor.component.html:255-279` | `size="md"`. | Otro               |

#### Sala de grupo del curso (dentro del panel) · se abre desde el panel (`src/app/features/chat/pages/course-channel-page/course-channel-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                               | Evidencia                                                                                                                                                                       | Sugerencia                   | Categoría original |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------ |
| 1   | Baja      | Tonos legacy: callouts `tone="gold"` y `tone="red"` en el modal de reporte; badge `appearance="solid"` en la encuesta. | `src/app/features/chat/ui/chat-message-report-modal/chat-message-report-modal.component.ts:63`, `:66`, `src/app/features/chat/ui/chat-poll-card/chat-poll-card.component.ts:69` | `warning`/`danger` y `soft`. | Otro               |

#### Campanita (topbar, todas las pantallas) · sin ruta (`src/app/features/notifications/ui/notification-bell/notification-bell.component.ts`)

| #   | Severidad | Hallazgo                                                                                   | Evidencia                                                                                 | Sugerencia                                                          | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------ |
| 1   | Baja      | El disparador usa clases `tpi-btn tpi-btn-ghost tpi-btn-icon` escritas a mano (prohibido). | `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:13` | Estilar el disparador sin clases `tpi-btn` (o con el slot del kit). | Otro               |

#### Centro de notificaciones: Historial · `/notifications` (`src/app/features/notifications/pages/notifications-page/notifications-page.component.ts`)

| #   | Severidad | Hallazgo                                                          | Evidencia                                                                                                                                                                         | Sugerencia          | Categoría original |
| --- | --------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------ |
| 1   | Baja      | Tonos legacy: badge `appearance="solid"` y callout `tone="gold"`. | `src/app/features/notifications/ui/notification-card/notification-card.component.ts:95`, `src/app/features/notifications/ui/notification-card/notification-card.component.ts:110` | `soft` y `warning`. | Otro               |

#### Centro de notificaciones: Canales · `/notifications?tab=channels` (`src/app/features/notifications/ui/notification-channels/notification-channels.component.ts`)

| #   | Severidad | Hallazgo                        | Evidencia                                                                                              | Sugerencia        | Categoría original |
| --- | --------- | ------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------- | ------------------ |
| 1   | Baja      | Callout con tono legacy `gold`. | `src/app/features/notifications/ui/notification-channels/notification-channels.component.html:141-144` | `tone="warning"`. | Otro               |

#### Bienestar · `/courses/:cohortId/wellbeing` (`src/app/features/notifications/wellbeing/pages/wellbeing-page/wellbeing-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                     | Evidencia                                                                                           | Sugerencia       | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------- | ------------------ |
| 1   | Baja      | Ancho de página propio `max-width: 90rem; margin: 0 auto` (estándar 1: sin ancho de página). | `src/app/features/notifications/wellbeing/pages/wellbeing-page/wellbeing-page.component.ts:174-175` | Quitar el ancho. | Otro               |

### Backoffice (Admin) y Gobernanza de IA

#### Dashboards · `/admin/dashboards` (`src/app/features/admin/slices/15-admin-dashboards/pages/admin-dashboards-page/admin-dashboards-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                        | Evidencia                                                                                                                             | Sugerencia                           | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------ |
| 1   | Baja      | La página usa `<main>` dentro de la feature y la clase estilo Tailwind `space-y-4` (prohibida). | `src/app/features/admin/slices/15-admin-dashboards/pages/admin-dashboards-page/admin-dashboards-page.component.html:1`, `:74`, `:135` | `<app-page>`/`section` y CSS propio. | Otro               |

#### Auditoría · `/admin/audit` (`src/app/features/admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                      | Evidencia                                                                                                        | Sugerencia                  | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------ |
| 1   | Baja      | El rango personalizado usa `<input type="date">` nativos y un `<span class="range-error">` hecho a mano en lugar de `GenericInput type="date"` con `[error]`. | `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-filters/admin-audit-filters.component.html:116-155` | `GenericInput type="date"`. | Otro               |

#### KPIs de satisfacción · `/admin/reports/kpis` (`src/app/features/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.ts`)

| #   | Severidad | Hallazgo                                                                        | Evidencia                                                                                                           | Sugerencia                 | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------ |
| 1   | Baja      | "Muestra insuficiente" se muestra como callout `danger`, aunque no es un error. | `src/app/features/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.html:116-120` | `tone="warning"` o `info`. | Otro               |

#### Alertas de gobernanza · `/admin/ia-governance/alerts` (`src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                     | Evidencia                                                                                                                                                                              | Sugerencia                                    | Categoría original |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------ |
| 1   | Media     | El filtro por curso es un `<input>` nativo que pide el "Identificador del curso" (un id interno que el admin no conoce) y dispara una consulta por cada tecla, sin debounce. | `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:75-89`, `:478-482`; `src/assets/i18n/es.json` `iaGovernance.alerts.filterPlaceholder` | Usar `app-course-picker` (buscar por nombre). | Otro               |

#### Estado de calibración del curso · `/admin/ia-governance/calibration/:courseId` (`src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                         | Evidencia                                                                                                                             | Sugerencia                                                                  | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------ |
| 1   | Media     | Usa tonos legacy prohibidos: callouts `tone="red"` y badge con `STATUS_TONES` `'red' / 'gold' / 'green'` y `appearance="solid"`. | `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:38-42`, `:102`, `:119`, `:140-148` | `danger` / `gold` / `success` con `appearance="soft"` (mapa `status-tone`). | Otro               |
