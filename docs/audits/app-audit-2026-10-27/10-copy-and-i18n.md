# 10. Textos e i18n

Parte de la auditoría del 2026-10-27 sobre `develop` (`dccf82ba5`). Informe completo: [`../app-audit-2026-10-27.md`](../app-audit-2026-10-27.md). Índice de temas: [`README.md`](README.md).

Todo texto visible pasa por el pipe `t` y existe en los tres diccionarios (`src/assets/i18n/es.json`, `en.json` y `pt.json`). La UI no muestra enums crudos, IDs internos ni textos en otro idioma.

## La regla

- Ningún texto visible fijo en la plantilla o en el TS, ni en `label`, `placeholder`, `title`, `ariaLabel` o toasts.
- Los textos compartidos van en `common.*` (`common.actions`, `common.states`, `common.forms`, `common.filters`, `common.pagination`).
- Las fechas pasan por el formateador compartido, que lee el locale de `I18nPort`. Nunca `'es-AR'` literal ni `date: 'dd/MM…'` armado a mano.
- Estados y enums se traducen (`ACTIVO` → "Activo").

## Estado de los diccionarios en el commit auditado

`es.json` y `en.json` tienen las mismas 22.668 claves. A `pt.json` le faltan 2: `courses.parameters.saveSuccessToast` y `courses.parameters.restoreSuccessToast`. Con eso falla `src/app/core/i18n/dictionaries.spec.ts` ("define the same keys in every language").

## Arreglo de raíz

1. Agregar las 2 claves que faltan en `pt.json`.
2. Pasar a i18n los textos fijos marcados abajo, y agregar a `es.json` las claves que se usan pero no existen (hoy se ve la clave sin traducir).

## Resumen

**32 hallazgos**: 0 de severidad Alta, 3 Media y 29 Baja.

| Módulo                                                    | Alta | Media | Baja | Total |
| --------------------------------------------------------- | ---- | ----- | ---- | ----- |
| Auth, Perfil, Calibración de cursos y Shell/Core          | 0    | 0     | 1    | 1     |
| Cursos                                                    | 0    | 1     | 13   | 14    |
| Desafíos teóricos y catálogo                              | 0    | 0     | 3    | 3     |
| Roadmap y Onboarding                                      | 0    | 1     | 4    | 5     |
| Mercado, Economía, Harbor, Ranking, Dashboard y Encuestas | 0    | 0     | 2    | 2     |
| Comunidad, Chat y Notificaciones                          | 0    | 1     | 3    | 4     |
| Backoffice (Admin) y Gobernanza de IA                     | 0    | 0     | 3    | 3     |

## Hallazgos por módulo y pantalla

### Auth, Perfil, Calibración de cursos y Shell/Core

#### Invitación de staff · `/staff-invitation` (`src/app/features/auth/pages/staff-invitation-page/staff-invitation.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                | Evidencia                                                                                 | Sugerencia                                  | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------ |
| 1   | Baja      | `expiryText()` arma el locale a mano (`'es-AR'`, `'pt-BR'`, `'en-US'`) con `toLocaleString`; el estándar prohíbe el literal `'es-AR'` y pide el formateador compartido. | `src/app/features/auth/pages/staff-invitation-page/staff-invitation.component.ts:262-266` | Usar `core/format` con `I18nPort.locale()`. | Otro               |

### Cursos

#### Mis cursos (alumno y docente) · `/courses` (`src/app/features/courses/pages/course-list-page/course-list-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                | Evidencia                                                                                                                                                                                                                                                                                                                            | Sugerencia                                  | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- | ------------------ |
| 1   | Baja      | Textos visibles fuera de i18n: abreviaturas de la escala (E, MB, B, R, M, N/C, S, MV, AV, CN), el fallback 'Profesor' y "XP" en el HUD.                                 | `src/app/features/courses/ui/survey-matrix/survey-matrix.component.ts:21-26`, `src/app/features/courses/ui/survey-frequency-matrix/survey-frequency-matrix.component.ts:21-26`, `src/app/features/courses/data-access/courses.service.ts:262`, `src/app/features/courses/ui/student-course-hud/student-course-hud.component.html:33` | Pasarlos a claves `t`.                      | Otro               |
| 2   | Baja      | Modal de encuesta: `closeLabel` usa la clave `common.close`, que no existe en es.json; Enviar queda deshabilitado mientras falten respuestas (decisión 6 del estándar). | `src/app/features/courses/ui/survey-modal/survey-modal.component.ts:73`, `src/app/features/courses/ui/survey-modal/survey-modal.component.ts:212`                                                                                                                                                                                    | `common.actions.close` y validar al enviar. | Otro               |

#### Shell de cohorte · `/courses/:cohortId` (`src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                  | Evidencia                                                                                                                                                                                        | Sugerencia                                 | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ | ------------------ |
| 1   | Baja      | Las chips del equipo muestran el enum crudo del rol, por ejemplo "(PROFESSOR_READ_ONLY)". | `src/app/features/courses/ui/course-team-chips/course-team-chips.component.html:20`, `src/app/features/courses/data-access/cohort-tutors.util.ts:117`                                            | Traducir con las claves de rol existentes. | Otro               |
| 2   | Baja      | Texto hardcodeado "Profesor" como nombre de respaldo de candidatos y del equipo docente.  | `src/app/features/courses/data-access/courses.service.ts:262`, `src/app/features/courses/data-access/cohort-tutors.util.ts:71`, `src/app/features/courses/data-access/cohort-tutors.util.ts:111` | Clave i18n.                                | Otro               |

#### Contenido General · `/courses/:cohortId/general` (`src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                 | Evidencia                                                                                                                                                                                                                                                                                       | Sugerencia                                 | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------ |
| 1   | Media     | Panel "Subir contenido": el `accept` hardcodeado no coincide con `CONTENT_FILE_ACCEPT` (ofrece .doc/.xls/.ppt que luego se rechazan y oculta .md, que la ayuda promete). | `src/app/features/courses/ui/section-content-uploader/section-content-uploader.component.html:44`, `src/app/features/courses/data-access/course-content.models.ts:123-149`                                                                                                                      | `[accept]` con `CONTENT_FILE_ACCEPT`.      | Otro               |
| 2   | Baja      | Drawer "Editar sección": inputs nativos prohibidos (`datetime-local`, `color`) y placeholder "book" en inglés.                                                           | `src/app/features/courses/pages/cohort-general-page/section-editor-drawer.component.html:51-64`, `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:227`, `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:234` | Controles del kit y placeholder traducido. | Otro               |

#### Nuevo material de cohorte · `/courses/:cohortId/general/resources/new` (`src/app/features/courses/pages/cohort-material-create-page/cohort-material-create-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                   | Evidencia                                                                                                                                                                                          | Sugerencia                              | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------ |
| 1   | Baja      | Texto hardcodeado `label="URL"` y `placeholder="https://..."` aunque existen claves i18n.                                                  | `src/app/features/courses/ui/section-resources-editor/section-resources-editor.component.ts:124`, `src/app/features/courses/ui/section-resources-editor/section-resources-editor.component.ts:126` | Usar las claves.                        | Otro               |
| 2   | Baja      | Textos que no corresponden: publica un material de cohorte pero dice "Recursos de la sección" / "El archivo se publicará en esta sección". | `src/app/features/courses/ui/section-resources-editor/section-resources-editor.component.ts:73`, `src/app/features/courses/ui/section-resources-editor/section-resources-editor.component.ts:140`  | Textos propios del material de cohorte. | Otro               |

#### Configuración de sección · `/courses/:cohortId/general/sections/:sectionId/settings` (`src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts`)

| #   | Severidad | Hallazgo                                                        | Evidencia                                                                                                                                                                                     | Sugerencia             | Categoría original |
| --- | --------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------ |
| 1   | Baja      | Placeholder hardcodeado `"book"` en "Ícono" y `<main>` anidado. | `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:234`, `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:123` | Clave i18n y un `div`. | Otro               |

#### Calificaciones · `/courses/:cohortId/grades` (`src/app/features/courses/pages/cohort-grades-page/cohort-grades-page.component.ts`)

| #   | Severidad | Hallazgo                            | Evidencia                                                                                                               | Sugerencia              | Categoría original |
| --- | --------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------ |
| 1   | Baja      | "{{ count }} pendiente" sin plural. | `src/assets/i18n/es.json:16549`, `src/app/features/courses/ui/cohort-grades-table/cohort-grades-table.component.ts:228` | Claves singular/plural. | Otro               |

#### Progreso del alumno (staff) · `/courses/:cohortId/students/:studentId/progress` (`src/app/features/courses/pages/staff-student-progress-page/staff-student-progress-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                   | Evidencia                                                                                                                                                     | Sugerencia                | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------ |
| 1   | Baja      | Riesgo académico: un factor no mapeado se muestra con el código interno crudo del backend. | `src/app/features/courses/ui/student-staff-risk/student-staff-risk.component.html:41-45`, `src/app/features/courses/data-access/student-progress.view.ts:325` | Texto genérico traducido. | Otro               |

#### Participantes · `/courses/:cohortId/participants` (`src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                          | Evidencia                                                                                            | Sugerencia | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------- | ------------------ |
| 1   | Baja      | Texto hardcodeado en el toast de grupo: `Agregado a ${group.name}` / `Removido de ${group.name}`. | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.ts:1060` | i18n.      | Otro               |

#### Grupos · `/courses/:cohortId/groups` (`src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                        | Evidencia                                                                                                                                                                                         | Sugerencia                     | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------ |
| 1   | Baja      | Modal "Asignar roadmap": sin indicador de carga ni de error de sus resources (cuerpo vacío) y nombre por defecto `Roadmap ${name}` hardcodeado. | `src/app/features/roadmap/ui/group-roadmap-assignment/group-roadmap-assignment.component.ts:51`, `src/app/features/roadmap/ui/group-roadmap-assignment/group-roadmap-assignment.component.ts:171` | Estados de carga/error e i18n. | Otro               |

#### Configuración del curso · `/courses/:cohortId/settings` (`src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                           | Evidencia                                                                                                                                                                               | Sugerencia            | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------ |
| 1   | Baja      | Institución hardcodeada ('Universidad Tecnológica Nacional') para buscar las materias del clonado. | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:61`, `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:959` | Tomarla del contexto. | Otro               |

### Desafíos teóricos y catálogo

#### Edición de desafío (detalle) · `/challenges/:challengeId` (2026-11-22: pantalla eliminada; el desafío se edita en el asistente del nodo del curso) (`src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                            | Evidencia                                                                                                                                                                                     | Sugerencia                      | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ------------------ |
| 1   | Baja      | La fecha de apertura programada se formatea con `new Date(...).toLocaleString(lang)`, que incluye segundos, en lugar del formateador compartido `dd/MM/yyyy HH:mm`. | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.ts:165-168` (2026-11-22: pantalla eliminada; el desafío se edita en el asistente del nodo del curso) | Usar el formateador compartido. | Otro               |

#### Catálogo compartido (marketplace) · `/challenges/marketplace` (`src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                          | Evidencia                                                                                                                                                                                                                                                                                                                                  | Sugerencia                                           | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- | ------------------ |
| 1   | Baja      | [Drawer Vista previa] `GenericDrawer` nuevo (deprecado) y fechas con el locale literal `'es-AR'`. | `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:274-317`, `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.ts:321`, `src/app/features/challenges/ui/challenge-marketplace-preview/challenge-marketplace-preview.component.ts:97` | `GenericTableRowDetail` y el formateador compartido. | Otro               |

#### Revisión de integridad · `/challenges/theoretical/integrity` (`src/app/features/challenges/theoretical-challenges/pages/integrity-review-page/integrity-review-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                 | Evidencia                                                                                                                             | Sugerencia                                                                 | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------ |
| 1   | Baja      | "Ver detalle" es un `<a class="detail-link">` con estilo a mano, no `<a genericButton>`. La fecha usa `toLocaleString()` en lugar de `dd/MM/yyyy HH:mm`. | `src/app/features/challenges/theoretical-challenges/pages/integrity-review-page/integrity-review-page.component.ts:94-96`, `:200-202` | `<a genericButton variant="ghost" size="sm">` y el formateador compartido. | Otro               |

### Roadmap y Onboarding

#### Mapa del curso - `/roadmap/teacher/course/:id/map` (`src/app/features/roadmap/pages/course-map-page/course-map-page.component.ts`) - incluye panel lateral, formularios de zona, RulesWizard, modal de atajos y confirmaciones

| #   | Severidad | Hallazgo                                                                                                                             | Evidencia                                                                                                                                                                    | Sugerencia                                                        | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------ |
| 1   | Baja      | Si fallan los grupos, el selector de comisión queda solo con "Todas" y la etiqueta de comisión muestra el id crudo (UUID) del grupo. | `src/app/features/roadmap/pages/course-map-page/course-map-page.component.ts:715-721`, `src/app/features/roadmap/pages/course-map-page/course-map-page.component.ts:758-767` | Mostrar un texto traducido ("Comisión no disponible") y el error. | Otro               |

#### Configurar roadmaps - `/roadmap/teacher/course/:id/roadmaps/setup` (`src/app/features/roadmap/pages/roadmap-setup-page/roadmap-setup-page.component.ts`) - incluye confirmación

| #   | Severidad | Hallazgo                                                         | Evidencia                                                                               | Sugerencia                    | Categoría original |
| --- | --------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------- | ------------------ |
| 1   | Baja      | Nombre por defecto hardcodeado `Roadmap ${group.name}` sin i18n. | `src/app/features/roadmap/pages/roadmap-setup-page/roadmap-setup-page.component.ts:106` | Usar una clave con parámetro. | Otro               |

#### Archipiélago del curso - `/roadmap/play/:id` (`src/app/features/roadmap/pages/worlds-page/worlds-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                         | Evidencia                                                                                                            | Sugerencia                                                         | Categoría original |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------ |
| 1   | Media     | Claves i18n inexistentes: `courses.general.noRoadmapTitle` y `courses.general.noRoadmapDescription` no están en `es.json` (existen como `courseEditor.noRoadmap*`); el estudiante sin roadmap ve la clave cruda. | `src/app/features/roadmap/pages/worlds-page/worlds-page.component.ts:277-278`, `src/assets/i18n/es.json:20310-20311` | Usar `courseEditor.noRoadmapTitle/Description` o crear las claves. | Otro               |

#### Mundo de la unidad - `/roadmap/play/:id/:sectionId` y `/roadmap/student/play/:sectionId` (`src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.ts`) - incluye paneles HUD, lista de contenidos, devolución, diálogo NPC, tienda y visor de material

| #   | Severidad | Hallazgo                                                                                       | Evidencia                                                                         | Sugerencia                            | Categoría original |
| --- | --------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------- | ------------------ |
| 1   | Baja      | En la devolución se muestra la severidad cruda del enum (`{{ item.severity }}`), sin traducir. | `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:460` | Mapear la severidad a una clave i18n. | Otro               |

#### Asignar roadmap a comisión (modal `app-group-roadmap-assignment`) - desde `/courses/:id/groups` (`src/app/features/roadmap/ui/group-roadmap-assignment/group-roadmap-assignment.component.ts`)

| #   | Severidad | Hallazgo                                                         | Evidencia                                                                                        | Sugerencia           | Categoría original |
| --- | --------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------- | ------------------ |
| 1   | Baja      | Nombre por defecto hardcodeado `Roadmap ${group.name}` sin i18n. | `src/app/features/roadmap/ui/group-roadmap-assignment/group-roadmap-assignment.component.ts:171` | Clave con parámetro. | Otro               |

### Mercado, Economía, Harbor, Ranking, Dashboard y Encuestas

#### Subastas del curso · `/marketplace/course/:courseId/auctions` (`src/app/features/marketplace/pages/course-auctions-student-page/course-auctions-student-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                               | Evidencia                                                                                        | Sugerencia                                              | Categoría original |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ------------------ |
| 1   | Baja      | Mientras se envía la puja, el botón "Pujar" se deshabilita pero no cambia el label ("Enviando…"), así que no hay feedback en el botón. | `src/app/features/marketplace/ui/student-auction-card/student-auction-card.component.ts:208-221` | Cambiar a un label traducido mientras `isSubmitting()`. | Otro               |

#### Encuestas · `/surveys` (`src/app/features/surveys/pages/survey-list-page/survey-list-page.component.ts`)

| #   | Severidad | Hallazgo                                                  | Evidencia                                                                          | Sugerencia  | Categoría original |
| --- | --------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------- | ------------------ |
| 1   | Baja      | Texto visible hardcodeado sin `t`: "Elemento sin nombre". | `src/app/features/surveys/pages/survey-list-page/survey-list-page.component.ts:88` | Clave i18n. | Otro               |

### Comunidad, Chat y Notificaciones

#### Editor de pregunta o resolución · `/courses/:cohortId/community/new` y `/courses/:cohortId/community/posts/new` (`src/app/features/community/pages/post-editor-page/post-editor-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                        | Evidencia                                                                                                                                                                            | Sugerencia                                                      | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- | ------------------ |
| 1   | Baja      | El selector de desafío muestra el `challengeId` (UUID interno) como título cuando la ruta no trae `desafioTitulo` o el intento no tiene título. | `src/app/features/community/pages/post-editor-page/post-editor-page.component.ts:186-187`, `src/app/features/community/pages/post-editor-page/post-editor-page.component.ts:203-204` | Usar un texto traducido ("Desafío sin nombre") en lugar del id. | Otro               |

#### Panel flotante de chat (topbar) · sin ruta propia; `/chat/**` y `/courses/:cohortId/chat` redirigen a `/dashboard` (`src/app/features/chat/pages/chat-panel-page/chat-panel-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                | Evidencia                                                                        | Sugerencia                                        | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------ |
| 1   | Media     | Texto visible sin traducir: placeholder "Buscar por nombre, apellido o inicial" hardcodeado en la búsqueda de Difusión. | `src/app/features/chat/pages/chat-panel-page/chat-panel-page.component.html:209` | Mover a `chat.difusion.*` en `es.json`/`en.json`. | Otro               |

#### Sala de grupo del curso (dentro del panel) · se abre desde el panel (`src/app/features/chat/pages/course-channel-page/course-channel-page.component.ts`)

| #   | Severidad | Hallazgo                                                    | Evidencia                                                                             | Sugerencia             | Categoría original |
| --- | --------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------- | ------------------ |
| 1   | Baja      | Texto "Vos" hardcodeado como encabezado del mensaje propio. | `src/app/features/chat/ui/channel-message-item/channel-message-item.component.ts:817` | Usar `chat.reply.you`. | Otro               |

#### Centro de notificaciones: Historial · `/notifications` (`src/app/features/notifications/pages/notifications-page/notifications-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                                | Evidencia                                                                                    | Sugerencia                                             | Categoría original |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------ |
| 1   | Baja      | "Vencimiento final" vs "preaviso" se decide buscando palabras en español en título y cuerpo ('preaviso', '90 d', 'vencimiento', '5 años'); un aviso redactado distinto o en otro idioma muestra la etiqueta equivocada. | `src/app/features/notifications/ui/notification-card/notification-card.component.ts:408-415` | Decidir por `notificationType` o un campo del backend. | Otro               |

### Backoffice (Admin) y Gobernanza de IA

#### Disparadores de notificación · `/admin/notification-triggers` (`src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                     | Evidencia                                                                                                                                                   | Sugerencia                                           | Categoría original |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------ |
| 1   | Baja      | [Modal Crear/Editar] El formulario pide un ID técnico de plantilla: etiqueta "Plantilla Asignada (Template ID)" (mezcla inglés) con placeholder "Ej: TPL_DESAFIO_PUBLICADO". | `src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:135-150`; `src/assets/i18n/es.json` `admin.triggers.form.templateLabelCreate` | Elegir la plantilla de una lista por nombre.         | Otro               |
| 2   | Baja      | La página tiene su propio encabezado con `font-size` literales y colores hex de respaldo (`#111827`, `#6b7280`) en lugar de `<app-page>` y tokens.                           | `src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:45-60`, `:251-262`, `:281-294`                                         | `<app-page>`, `--fs-*` y `--tpi-*` sin respaldo hex. | Otro               |

#### Catálogo de parámetros · `/admin/parameters` (`src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.ts`)

| #   | Severidad | Hallazgo                                                                                                                                                                                                                  | Evidencia                                                                                                                                                                                                                                                                                                                                                                                | Sugerencia        | Categoría original |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------------ |
| 1   | Baja      | Textos sin i18n: encabezados de columna `'Clave'`, `'Parámetro'`, `'Valor vigente'`, `'Acciones'`, acciones de fila `'Editar'`, `'Historial'`, la ayuda `'Opcional.'` del motivo y las opciones de PAR-15 (`'Mensual'`…). | `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.ts:80-85`, `:144-147`; `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-edit-modal/parameter-edit-modal.component.ts:255`; `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-value-editor/parameter-value-editor.component.ts:26-32` | Pasarlos por `t`. | Otro               |
